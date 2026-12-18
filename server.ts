import express, {type Request, type Response} from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MITCH_BASE = 'https://www.mitchmusic.com.ng';
const MITCH_API = `${MITCH_BASE}/wp-json/wp/v2`;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PAGES = 5;
const PER_PAGE = 50;
const MAX_REDIRECTS = 4;

interface MitchCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
}

interface SyncedTrack {
  id: string;
  wpPostId: number;
  title: string;
  artist: string;
  series?: string;
  rawTitle: string;
  slug: string;
  sourceUrl: string;
  streamUrl: string;
  directAudioUrl: string;
  downloadUrl: string;
  artworkUrl?: string;
  artworkFallbackKey: 'praise' | 'choir' | 'medley' | 'studio';
  excerpt: string;
  categories: number[];
  categoryNames: string[];
  publishedAt: string;
  audioHost: string;
  streamStatus: 'live' | 'offline' | 'unknown';
}

interface WpCategoryRaw {
  id: number;
  name: string;
  slug: string;
  count: number;
}

interface WpPostRaw {
  id: number;
  date: string;
  slug: string;
  link: string;
  title?: {rendered?: string};
  excerpt?: {rendered?: string};
  content?: {rendered?: string};
  categories?: number[];
  _embedded?: {
    'wp:featuredmedia'?: Array<{
      source_url?: string;
      media_details?: {
        sizes?: Record<string, {source_url?: string}>;
      };
    }>;
  };
}

interface CatalogCache {
  tracks: SyncedTrack[];
  categories: MitchCategory[];
  totalPosts: number;
  pagesFetched: number;
  syncedAt: string | null;
  syncedAtMs: number;
  audioMap: Map<number, string>;
  artworkMap: Map<number, string>;
  slugMap: Map<number, string>;
}

const catalog: CatalogCache = {
  tracks: [],
  categories: [],
  totalPosts: 0,
  pagesFetched: 0,
  syncedAt: null,
  syncedAtMs: 0,
  audioMap: new Map(),
  artworkMap: new Map(),
  slugMap: new Map(),
};

let activeSyncPromise: Promise<{
  newTracksAdded: number;
  totalPosts: number;
  audioTracks: number;
  playableTracks: number;
  pagesFetched: number;
  categories: MitchCategory[];
  syncedAt: string;
}> | null = null;

function inferAudioMimeType(url: string, upstreamType: string | null): string {
  if (upstreamType && upstreamType.toLowerCase().startsWith('audio/')) {
    return upstreamType;
  }
  const lower = url.split('?')[0].toLowerCase();
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  return 'audio/mpeg';
}

async function probeAudioUrl(url: string): Promise<'live' | 'offline'> {
  try {
    const res = await safeFetchWithRedirects(
      url,
      {
        'User-Agent': 'Mozilla/5.0 (compatible; MitchMusicStudio/1.0)',
        Range: 'bytes=0-1',
        Accept: 'audio/*,*/*;q=0.5',
      },
      4500
    );
    if (res.body) {
      res.body.cancel().catch(() => {});
    }
    if (res.status === 200 || res.status === 206) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('text/html')) return 'live';
    }
    return 'offline';
  } catch {
    return 'offline';
  }
}

async function verifyTracksAvailability(tracks: SyncedTrack[]): Promise<void> {
  const hostStatus = new Map<string, boolean>();
  const concurrency = 14;
  let index = 0;

  async function worker() {
    while (index < tracks.length) {
      const current = tracks[index++];
      const host = current.audioHost;
      if (hostStatus.get(host) === false) {
        current.streamStatus = 'offline';
        continue;
      }
      const status = await probeAudioUrl(current.directAudioUrl);
      current.streamStatus = status;
      if (status === 'live') {
        hostStatus.set(host, true);
      } else if (!hostStatus.has(host)) {
        // Double-check one more sample before skipping an entire host; leave uncached for now
        hostStatus.set(host, true);
      }
    }
  }

  await Promise.all(Array.from({length: Math.min(concurrency, tracks.length)}, () => worker()));
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#8217;|&rsquo;/gi, '\u2019')
    .replace(/&#8216;|&lsquo;/gi, '\u2018')
    .replace(/&#8220;|&ldquo;/gi, '\u201C')
    .replace(/&#8221;|&rdquo;/gi, '\u201D')
    .replace(/&#8211;|&ndash;/gi, '\u2013')
    .replace(/&#8212;|&mdash;/gi, '\u2014')
    .replace(/&#038;|&amp;/gi, '&')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '));
}

function smartTitleCase(str: string): string {
  const clean = str.trim();
  if (!clean) return clean;
  const letters = clean.replace(/[^a-zA-Z]/g, '');
  if (letters.length < 4) return clean;
  const upperCount = (letters.match(/[A-Z]/g) || []).length;
  if (upperCount / letters.length < 0.75) return clean;

  const keepLower = new Set(['of', 'the', 'and', 'in', 'on', 'at', 'to', 'for', 'by', 'a', 'an', 'with']);
  const keepUpper = new Set(['EP', 'LP', 'FT', 'DJ', 'DCN', 'DCNS', 'II', 'III', 'IV', 'OK']);
  return clean
    .toLowerCase()
    .split(/(\s+|\(|\[|\-)/)
    .map((token, idx) => {
      if (!/[a-z]/.test(token)) return token;
      const upper = token.toUpperCase();
      if (keepUpper.has(upper)) {
        if (upper === 'DCN') return 'Dcn';
        if (upper === 'DCNS') return 'Dcns';
        if (upper === 'FT') return 'ft.';
        return upper;
      }
      if (idx > 0 && keepLower.has(token)) return token;
      if (token.includes('-')) {
        return token
          .split('-')
          .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
          .join('-');
      }
      return token[0].toUpperCase() + token.slice(1);
    })
    .join('');
}

function parseTrackMeta(rawTitleHtml: string): {
  title: string;
  artist: string;
  series?: string;
  rawTitle: string;
} {
  const rawTitle = decodeHtmlEntities(rawTitleHtml).replace(/\|+\s*$/, '').trim();
  let main = rawTitle;
  let series: string | undefined;

  if (rawTitle.includes('|')) {
    const parts = rawTitle.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      main = parts[0];
      series = parts.slice(1).join(' · ');
    }
  }

  // Pattern: "SONG TITLE by ARTIST"
  const byMatch = main.match(/^(.+?)\s+by\s+(.+)$/i);
  if (byMatch) {
    return {
      title: smartTitleCase(byMatch[1].replace(/^[\u201C"']+|[\u201D"']+$/g, '')),
      artist: smartTitleCase(byMatch[2].replace(/\s+mp3\s*download.*$/i, '')),
      series: series ? smartTitleCase(series) : undefined,
      rawTitle,
    };
  }

  // Pattern: "ARTIST – SONG TITLE" or "ARTIST - SONG TITLE"
  const dashMatch = main.match(/^(.+?)\s+[\u2013\u2014\-]\s+(.+)$/);
  if (dashMatch) {
    return {
      artist: smartTitleCase(dashMatch[1]),
      title: smartTitleCase(dashMatch[2].replace(/\s*\(mp3\s*download\)/i, '').replace(/\s+mp3\s*download.*$/i, '')),
      series: series ? smartTitleCase(series) : undefined,
      rawTitle,
    };
  }

  return {
    title: smartTitleCase(main.replace(/\s*\(mp3\s*download\)/i, '')),
    artist: 'MitchMusic Artist',
    series: series ? smartTitleCase(series) : undefined,
    rawTitle,
  };
}

function pickFallbackKey(title: string, categoryNames: string[], index: number): 'praise' | 'choir' | 'medley' | 'studio' {
  const haystack = `${title} ${categoryNames.join(' ')}`.toLowerCase();
  if (haystack.includes('medley') || haystack.includes('album') || haystack.includes('ep')) return 'medley';
  if (haystack.includes('praise night') || haystack.includes('live')) return 'praise';
  if (haystack.includes('worship') || haystack.includes('loveworld') || haystack.includes('choir')) return 'choir';
  if (haystack.includes('session') || haystack.includes('studio')) return 'studio';
  const keys: Array<'praise' | 'choir' | 'medley' | 'studio'> = ['praise', 'choir', 'medley', 'studio'];
  return keys[index % keys.length];
}

function extractAudioUrl(contentHtml: string): string | null {
  const regex = /https?:\/\/[^\s"'<>]+\.(?:mp3|m4a|wav|ogg)(?:\?[^\s"'<>]*)?/gi;
  const matches = contentHtml.match(regex);
  if (!matches || matches.length === 0) return null;
  for (const candidate of matches) {
    const cleaned = decodeHtmlEntities(candidate).replace(/[.,;)]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // ignore invalid URL
    }
  }
  return null;
}

function extractArtworkUrl(post: WpPostRaw): string | undefined {
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const sized = media?.media_details?.sizes;
  const preferred =
    sized?.medium_large?.source_url ||
    sized?.large?.source_url ||
    sized?.medium?.source_url ||
    media?.source_url;
  if (preferred && /^https?:\/\//i.test(preferred)) {
    return preferred;
  }

  const content = post.content?.rendered || '';
  const imgMatch = content.match(/<img[^>]+src=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)(?:\?[^"']*)?)["']/i);
  if (imgMatch?.[1] && !/emoji|gravatar|avatar|icon|logo|badge/i.test(imgMatch[1])) {
    return imgMatch[1];
  }
  return undefined;
}

function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80:')) return true;
  const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const target = v4Mapped ? v4Mapped[1] : normalized;

  if (!net.isIPv4(target)) return false;
  const octets = target.split('.').map(Number);
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Blocked URL scheme');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Blocked host');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Blocked private IP');
  }
  const records = await dns.lookup(hostname, {all: true});
  if (records.length === 0) {
    throw new Error('Host lookup failed');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Blocked private DNS target');
    }
  }
  return parsed;
}

async function safeFetchWithRedirects(rawUrl: string, headers: Record<string, string>, timeoutMs = 15000): Promise<globalThis.Response> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertPublicHttpUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: globalThis.Response;
    try {
      response = await fetch(validated.toString(), {
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return response;
      }
      currentUrl = new URL(location, validated).toString();
      continue;
    }
    return response;
  }
  throw new Error('Too many redirects');
}

async function syncFromMitchMusic(): Promise<{
  newTracksAdded: number;
  totalPosts: number;
  audioTracks: number;
  playableTracks: number;
  pagesFetched: number;
  categories: MitchCategory[];
  syncedAt: string;
}> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const prevIds = new Set(catalog.tracks.map((t) => t.id));
    const userAgent = 'MitchMusicStudio/1.0 (+https://www.mitchmusic.com.ng)';

    const catRes = await fetch(`${MITCH_API}/categories?per_page=100`, {
      headers: {'User-Agent': userAgent, Accept: 'application/json'},
      signal: AbortSignal.timeout(12000),
    });
    if (!catRes.ok) {
      throw new Error(`Category sync failed (${catRes.status})`);
    }
    const rawCats = (await catRes.json()) as WpCategoryRaw[];
    const categories: MitchCategory[] = rawCats
      .filter((c) => c.slug !== 'uncategorized' && c.count > 0)
      .map((c) => ({
        id: c.id,
        name: smartTitleCase(decodeHtmlEntities(c.name)),
        slug: c.slug,
        count: c.count,
      }))
      .sort((a, b) => b.count - a.count);

    const catNameById = new Map<number, string>();
    for (const c of categories) {
      catNameById.set(c.id, c.name);
    }

    const firstRes = await fetch(`${MITCH_API}/posts?per_page=${PER_PAGE}&page=1&_embed`, {
      headers: {'User-Agent': userAgent, Accept: 'application/json'},
      signal: AbortSignal.timeout(15000),
    });
    if (!firstRes.ok) {
      throw new Error(`Posts sync failed (${firstRes.status})`);
    }

    const totalPagesHeader = Number(firstRes.headers.get('x-wp-totalpages') || '1');
    const totalPostsHeader = Number(firstRes.headers.get('x-wp-total') || '0');
    const pagesToFetch = Math.min(MAX_PAGES, Math.max(1, totalPagesHeader));

    const firstPosts = (await firstRes.json()) as WpPostRaw[];
    const allPosts: WpPostRaw[] = [...firstPosts];

    if (pagesToFetch > 1) {
      const restPromises: Array<Promise<WpPostRaw[]>> = [];
      for (let page = 2; page <= pagesToFetch; page++) {
        restPromises.push(
          fetch(`${MITCH_API}/posts?per_page=${PER_PAGE}&page=${page}&_embed`, {
            headers: {'User-Agent': userAgent, Accept: 'application/json'},
            signal: AbortSignal.timeout(15000),
          })
            .then(async (res) => (res.ok ? ((await res.json()) as WpPostRaw[]) : []))
            .catch(() => [])
        );
      }
      const restPages = await Promise.all(restPromises);
      for (const pagePosts of restPages) {
        allPosts.push(...pagePosts);
      }
    }

    const newTracks: SyncedTrack[] = [];
    const newAudioMap = new Map<number, string>();
    const newArtworkMap = new Map<number, string>();
    const newSlugMap = new Map<number, string>();

    let trackIdx = 0;
    const seenPostIds = new Set<number>();

    for (const post of allPosts) {
      if (!post || !post.id || seenPostIds.has(post.id)) continue;
      seenPostIds.add(post.id);

      const audioUrl = extractAudioUrl(post.content?.rendered || '');
      if (!audioUrl) continue;

      const parsed = parseTrackMeta(post.title?.rendered || 'Untitled Track');
      const categoryIds = Array.isArray(post.categories) ? post.categories : [];
      const categoryNames = categoryIds
        .map((id) => catNameById.get(id))
        .filter((name): name is string => Boolean(name));

      const rawExcerpt = stripTags(post.excerpt?.rendered || post.content?.rendered || '');
      const excerpt = rawExcerpt.slice(0, 320).trim();

      const externalArt = extractArtworkUrl(post);
      newAudioMap.set(post.id, audioUrl);
      newSlugMap.set(post.id, (post.slug || `track-${post.id}`).replace(/[^a-zA-Z0-9_-]/g, '-'));
      if (externalArt) {
        newArtworkMap.set(post.id, externalArt);
      }

      const safeSourceUrl = post.link && /^https?:\/\//i.test(post.link) ? post.link : MITCH_BASE;
      let audioHost = 'unknown';
      try {
        audioHost = new URL(audioUrl).hostname;
      } catch {
        // ignore
      }

      newTracks.push({
        id: `mm-${post.id}`,
        wpPostId: post.id,
        title: parsed.title || 'Untitled Track',
        artist: parsed.artist || 'MitchMusic Artist',
        series: parsed.series,
        rawTitle: parsed.rawTitle,
        slug: post.slug || `track-${post.id}`,
        sourceUrl: safeSourceUrl,
        streamUrl: `/api/stream/${post.id}`,
        directAudioUrl: audioUrl,
        downloadUrl: `/api/stream/${post.id}?download=1`,
        artworkUrl: externalArt ? `/api/artwork/${post.id}` : undefined,
        artworkFallbackKey: pickFallbackKey(parsed.rawTitle, categoryNames, trackIdx),
        excerpt,
        categories: categoryIds,
        categoryNames,
        publishedAt: post.date || new Date().toISOString(),
        audioHost,
        streamStatus: 'unknown',
      });
      trackIdx++;
    }

    await verifyTracksAvailability(newTracks);
    const playableTracks = newTracks.filter((t) => t.streamStatus === 'live').length;

    // Sort live playable tracks first while preserving release order within each group
    newTracks.sort((a, b) => {
      const aLive = a.streamStatus === 'live' ? 0 : 1;
      const bLive = b.streamStatus === 'live' ? 0 : 1;
      if (aLive !== bLive) return aLive - bLive;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    const newTracksAdded = prevIds.size === 0 ? 0 : newTracks.filter((t) => !prevIds.has(t.id)).length;
    const syncedAt = new Date().toISOString();

    catalog.tracks = newTracks;
    catalog.categories = categories;
    catalog.totalPosts = totalPostsHeader || allPosts.length;
    catalog.pagesFetched = pagesToFetch;
    catalog.syncedAt = syncedAt;
    catalog.syncedAtMs = Date.now();
    catalog.audioMap = newAudioMap;
    catalog.artworkMap = newArtworkMap;
    catalog.slugMap = newSlugMap;

    return {
      newTracksAdded,
      totalPosts: catalog.totalPosts,
      audioTracks: newTracks.length,
      playableTracks,
      pagesFetched: pagesToFetch,
      categories,
      syncedAt,
    };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({limit: '1mb'}));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ok: true, syncedTracks: catalog.tracks.length, syncedAt: catalog.syncedAt});
});

app.get('/api/mitchmusic/catalog', async (_req: Request, res: Response) => {
  try {
    const isStale = !catalog.syncedAt || Date.now() - catalog.syncedAtMs > CACHE_TTL_MS;
    if (isStale) {
      await syncFromMitchMusic();
    }
    res.json({
      source: MITCH_BASE,
      syncedAt: catalog.syncedAt,
      totalPosts: catalog.totalPosts,
      audioTracks: catalog.tracks.length,
      playableTracks: catalog.tracks.filter((t) => t.streamStatus === 'live').length,
      pagesFetched: catalog.pagesFetched,
      categories: catalog.categories,
      tracks: catalog.tracks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed';
    if (catalog.tracks.length > 0) {
      res.json({
        source: MITCH_BASE,
        syncedAt: catalog.syncedAt,
        totalPosts: catalog.totalPosts,
        audioTracks: catalog.tracks.length,
        playableTracks: catalog.tracks.filter((t) => t.streamStatus === 'live').length,
        pagesFetched: catalog.pagesFetched,
        categories: catalog.categories,
        tracks: catalog.tracks,
        warning: message,
      });
      return;
    }
    res.status(502).json({error: `Could not reach mitchmusic.com.ng: ${message}`});
  }
});

app.post('/api/mitchmusic/sync', async (_req: Request, res: Response) => {
  try {
    const result = await syncFromMitchMusic();
    res.json({
      source: MITCH_BASE,
      ...result,
      tracks: catalog.tracks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed';
    res.status(502).json({error: `Sync failed: ${message}`});
  }
});

app.get('/api/stream/:postId', async (req: Request, res: Response) => {
  const postId = Number(req.params.postId);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({error: 'Invalid track identifier'});
    return;
  }

  let audioUrl = catalog.audioMap.get(postId);
  if (!audioUrl && !catalog.syncedAt) {
    try {
      await syncFromMitchMusic();
      audioUrl = catalog.audioMap.get(postId);
    } catch {
      // fall through
    }
  }
  if (!audioUrl) {
    res.status(404).json({error: 'Track not found in synced catalog'});
    return;
  }

  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (compatible; MitchMusicStudio/1.0)',
    Accept: 'audio/*,*/*;q=0.8',
  };
  if (typeof req.headers.range === 'string') {
    headers.Range = req.headers.range;
  }

  try {
    const upstream = await safeFetchWithRedirects(audioUrl, headers, 20000);
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status === 404 ? 404 : 502).json({
        error: `Upstream audio unavailable (${upstream.status})`,
      });
      return;
    }

    const contentType = inferAudioMimeType(audioUrl, upstream.headers.get('content-type'));
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    const acceptRanges = upstream.headers.get('accept-ranges') || 'bytes';

    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', acceptRanges);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (req.query.download === '1') {
      const safeSlug = catalog.slugMap.get(postId) || `mitchmusic-${postId}`;
      res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.mp3"`);
    }

    if (!upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as import('stream/web').ReadableStream<Uint8Array>);
    req.on('close', () => {
      nodeStream.destroy();
    });
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Stream proxy error';
    if (!res.headersSent) {
      res.status(502).json({error: message});
    } else {
      res.end();
    }
  }
});

app.get('/api/artwork/:postId', async (req: Request, res: Response) => {
  const postId = Number(req.params.postId);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).end();
    return;
  }
  const artUrl = catalog.artworkMap.get(postId);
  if (!artUrl) {
    res.status(404).end();
    return;
  }

  try {
    const upstream = await safeFetchWithRedirects(
      artUrl,
      {
        'User-Agent': 'Mozilla/5.0 (compatible; MitchMusicStudio/1.0)',
        Accept: 'image/*',
      },
      10000
    );
    const contentType = upstream.headers.get('content-type') || '';
    if (!upstream.ok || !contentType.startsWith('image/')) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (!upstream.body) {
      res.end();
      return;
    }
    const nodeStream = Readable.fromWeb(upstream.body as import('stream/web').ReadableStream<Uint8Array>);
    req.on('close', () => nodeStream.destroy());
    nodeStream.pipe(res);
  } catch {
    if (!res.headersSent) res.status(404).end();
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MitchMusic Studio listening on http://localhost:${PORT}`);
    // Pre-warm catalog in background without blocking startup
    syncFromMitchMusic().catch((err) => {
      console.warn('Initial mitchmusic.com.ng sync deferred:', err instanceof Error ? err.message : err);
    });
  });
}

startServer();
