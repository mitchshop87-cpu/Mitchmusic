export interface MitchCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface Track {
  id: string;
  wpPostId?: number;
  title: string;
  artist: string;
  series?: string;
  rawTitle: string;
  slug: string;
  sourceUrl: string;
  streamUrl: string;
  directAudioUrl?: string;
  downloadUrl?: string;
  artworkUrl?: string;
  artworkFallbackKey: 'praise' | 'choir' | 'medley' | 'studio';
  excerpt: string;
  categories: number[];
  categoryNames: string[];
  publishedAt: string;
  audioHost?: string;
  streamStatus?: 'live' | 'offline' | 'unknown';
  isLocal?: boolean;
  localFileName?: string;
  durationSec?: number;
}

export interface SyncStatus {
  source: string;
  syncedAt: string | null;
  totalPosts: number;
  audioTracks: number;
  playableTracks: number;
  newTracksAdded: number;
  pagesFetched: number;
  categories: MitchCategory[];
  isSyncing: boolean;
  error: string | null;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TrackNote {
  keySignature?: string;
  bpm?: string;
  notes: string;
  updatedAt: string;
}

export interface PlayHistoryEntry {
  trackId: string;
  playedAt: string;
  playCount: number;
}

export type ViewMode =
  | 'discover'
  | 'catalog'
  | 'playlists'
  | 'favorites'
  | 'history'
  | 'sync';

export type RepeatMode = 'off' | 'all' | 'one';

export type RackTab = 'eq' | 'loop' | 'notes' | 'queue';

export interface EqPreset {
  id: string;
  name: string;
  gains: number[];
  compressor: {
    enabled: boolean;
    threshold: number;
    ratio: number;
  };
}

export interface AudioSettings {
  eqEnabled: boolean;
  eqGains: number[];
  presetId: string;
  compressorEnabled: boolean;
  compressorThreshold: number;
  compressorRatio: number;
  pan: number;
  playbackRate: number;
  preservePitch: boolean;
  volume: number;
  muted: boolean;
}
