import {
  Clock,
  Compass,
  FolderUp,
  Heart,
  Library,
  ListMusic,
  Menu,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {audioEngine} from './audio/audioEngine';
import {DEFAULT_AUDIO_SETTINGS, EQ_PRESETS, HERO_ARTWORK, formatRelativeDate, formatSyncTimestamp} from './audio/presets';
import {PlayerBar} from './components/PlayerBar';
import {StudioRack} from './components/StudioRack';
import {SyncHubView} from './components/SyncHubView';
import {TrackArtwork} from './components/TrackArtwork';
import {TrackTable} from './components/TrackTable';
import {useLocalStorage} from './hooks/useLocalStorage';
import type {
  AudioSettings,
  MitchCategory,
  PlayHistoryEntry,
  Playlist,
  RackTab,
  RepeatMode,
  SyncStatus,
  Track,
  TrackNote,
  ViewMode,
} from './types';

interface CatalogApiResponse {
  source: string;
  syncedAt: string | null;
  totalPosts: number;
  audioTracks: number;
  playableTracks?: number;
  newTracksAdded?: number;
  pagesFetched: number;
  categories: MitchCategory[];
  tracks: Track[];
  warning?: string;
}

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sidebarFileRef = useRef<HTMLInputElement | null>(null);
  const usedDirectFallbackRef = useRef<string | null>(null);

  // Remote synced catalog + local imported tracks
  const [remoteTracks, setRemoteTracks] = useState<Track[]>([]);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    source: 'https://www.mitchmusic.com.ng',
    syncedAt: null,
    totalPosts: 0,
    audioTracks: 0,
    playableTracks: 0,
    newTracksAdded: 0,
    pagesFetched: 0,
    categories: [],
    isSyncing: false,
    error: null,
  });

  // Persisted user library & audio settings
  const [favoriteIdsList, setFavoriteIdsList] = useLocalStorage<string[]>('mm_favorites_v1', []);
  const [playlists, setPlaylists] = useLocalStorage<Playlist[]>('mm_playlists_v1', [
    {
      id: 'pl-sunday-worship',
      name: 'Sunday Setlist',
      description: 'Curated praise and worship tracks synced from MitchMusic.',
      trackIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ]);
  const [trackNotes, setTrackNotes] = useLocalStorage<Record<string, TrackNote>>('mm_notes_v1', {});
  const [history, setHistory] = useLocalStorage<PlayHistoryEntry[]>('mm_history_v1', []);
  const [audioSettings, setAudioSettings] = useLocalStorage<AudioSettings>(
    'mm_audio_settings_v1',
    DEFAULT_AUDIO_SETTINGS
  );
  const [autoSyncMinutes, setAutoSyncMinutes] = useLocalStorage<number>('mm_autosync_mins_v1', 15);

  // Navigation & UI state
  const [view, setView] = useState<ViewMode>('discover');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'title' | 'artist'>('newest');
  const [playableOnly, setPlayableOnly] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [rackOpen, setRackOpen] = useState(true);
  const [rackTab, setRackTab] = useState<RackTab>('eq');
  const [toast, setToast] = useState<string | null>(null);

  // New playlist modal
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [pendingTrackForPlaylist, setPendingTrackForPlaylist] = useState<string | null>(null);

  // Playback state
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  // A-B Rehearsal Looper & Sleep timer
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number | 'track' | null>(null);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Combined tracks catalog
  const allTracks = useMemo(() => [...localTracks, ...remoteTracks], [localTracks, remoteTracks]);
  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of allTracks) map.set(t.id, t);
    return map;
  }, [allTracks]);
  const favoriteIds = useMemo(() => new Set(favoriteIdsList), [favoriteIdsList]);

  // Collapse Studio Rack by default on smaller viewports
  useEffect(() => {
    if (window.innerWidth < 1280) {
      setRackOpen(false);
    }
  }, []);

  // Load initial catalog from Express server
  const fetchCatalog = useCallback(
    async (forceSync: boolean) => {
      setSyncStatus((prev) => ({...prev, isSyncing: true, error: null}));
      try {
        const res = await fetch(forceSync ? '/api/mitchmusic/sync' : '/api/mitchmusic/catalog', {
          method: forceSync ? 'POST' : 'GET',
        });
        const data = (await res.json()) as CatalogApiResponse & {error?: string};
        if (!res.ok) {
          throw new Error(data.error || `Sync failed (${res.status})`);
        }
        setRemoteTracks(data.tracks || []);
        setSyncStatus({
          source: data.source || 'https://www.mitchmusic.com.ng',
          syncedAt: data.syncedAt || new Date().toISOString(),
          totalPosts: data.totalPosts || 0,
          audioTracks: data.audioTracks || (data.tracks?.length ?? 0),
          playableTracks:
            data.playableTracks ??
            (data.tracks || []).filter((t) => t.streamStatus !== 'offline').length,
          newTracksAdded: data.newTracksAdded ?? 0,
          pagesFetched: data.pagesFetched || 1,
          categories: data.categories || [],
          isSyncing: false,
          error: data.warning || null,
        });
        if (forceSync) {
          const added = data.newTracksAdded ?? 0;
          showToast(
            added > 0
              ? `Synced ${added} new track${added === 1 ? '' : 's'} from mitchmusic.com.ng`
              : `Catalog up to date (${data.audioTracks} streamable tracks)`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach mitchmusic.com.ng';
        setSyncStatus((prev) => ({...prev, isSyncing: false, error: msg}));
        if (forceSync) {
          showToast(msg);
        }
      } finally {
        setIsInitialLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchCatalog(false);
  }, [fetchCatalog]);

  // Auto-sync interval
  useEffect(() => {
    if (!autoSyncMinutes || autoSyncMinutes <= 0) return;
    const id = setInterval(() => {
      fetchCatalog(true);
    }, autoSyncMinutes * 60 * 1000);
    return () => clearInterval(id);
  }, [autoSyncMinutes, fetchCatalog]);

  // Apply Web Audio API settings whenever changed
  useEffect(() => {
    audioEngine.applySettings(audioSettings);
    if (audioRef.current && !audioEngine.isReady()) {
      audioRef.current.volume = audioSettings.muted ? 0 : audioSettings.volume;
    }
  }, [audioSettings]);

  // Record play history
  const recordPlay = useCallback(
    (trackId: string) => {
      setHistory((prev) => {
        const existing = prev.find((e) => e.trackId === trackId);
        const now = new Date().toISOString();
        const filtered = prev.filter((e) => e.trackId !== trackId);
        return [{trackId, playedAt: now, playCount: (existing?.playCount ?? 0) + 1}, ...filtered].slice(0, 60);
      });
    },
    [setHistory]
  );

  // Play track helper
  const playTrack = useCallback(
    async (track: Track, contextList?: Track[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      setPlaybackError(null);
      usedDirectFallbackRef.current = null;
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(0);
      setLoopA(null);
      setLoopB(null);
      setLoopEnabled(false);

      if (contextList && contextList.length > 0) {
        setQueueIds(contextList.map((t) => t.id));
      } else {
        setQueueIds((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
      }

      audioEngine.attach(audio, audioSettings);
      await audioEngine.resume();

      audio.src = track.streamUrl;
      audio.load();
      audioEngine.applySettings(audioSettings);
      setIsBuffering(true);
      try {
        await audio.play();
        setIsPlaying(true);
        recordPlay(track.id);
      } catch {
        setIsPlaying(false);
        setIsBuffering(false);
      }
    },
    [audioSettings, recordPlay]
  );

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    audioEngine.attach(audio, audioSettings);
    await audioEngine.resume();

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setPlaybackError('Press play again to unlock audio');
      }
    }
  }, [audioSettings, currentTrack, isPlaying]);

  const queueTracks = useMemo(
    () => queueIds.map((id) => trackById.get(id)).filter((t): t is Track => Boolean(t)),
    [queueIds, trackById]
  );

  const playNext = useCallback(() => {
    if (queueTracks.length === 0) return;
    if (shuffle && queueTracks.length > 1) {
      const candidates = queueTracks.filter((t) => t.id !== currentTrack?.id);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) playTrack(next);
      return;
    }
    const idx = queueTracks.findIndex((t) => t.id === currentTrack?.id);
    if (idx === -1) {
      playTrack(queueTracks[0]);
      return;
    }
    if (idx < queueTracks.length - 1) {
      playTrack(queueTracks[idx + 1]);
    } else if (repeat === 'all') {
      playTrack(queueTracks[0]);
    } else {
      setIsPlaying(false);
    }
  }, [currentTrack, playTrack, queueTracks, repeat, shuffle]);

  const playPrev = useCallback(() => {
    if (currentTime > 3 && audioRef.current) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queueTracks.length === 0) return;
    const idx = queueTracks.findIndex((t) => t.id === currentTrack?.id);
    const prevIdx = idx <= 0 ? queueTracks.length - 1 : idx - 1;
    playTrack(queueTracks[prevIdx]);
  }, [currentTime, currentTrack, playTrack, queueTracks]);

  const handleSeek = useCallback((time: number) => {
    if (!audioRef.current) return;
    const clamped = Math.max(0, Math.min(duration || time, time));
    audioRef.current.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  // Sleep timer countdown
  const handleSetSleepTimer = useCallback((value: number | 'track' | null) => {
    setSleepMinutes(value);
    if (typeof value === 'number') {
      setSleepEndAt(Date.now() + value * 60 * 1000);
      setSleepRemainingSec(value * 60);
      showToast(`Sleep timer set for ${value} min`);
    } else if (value === 'track') {
      setSleepEndAt(null);
      setSleepRemainingSec(null);
      showToast('Playback will pause after this track');
    } else {
      setSleepEndAt(null);
      setSleepRemainingSec(null);
    }
  }, [showToast]);

  useEffect(() => {
    if (sleepEndAt === null) return;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000));
      setSleepRemainingSec(remaining);
      if (remaining === 0) {
        audioRef.current?.pause();
        setIsPlaying(false);
        setSleepMinutes(null);
        setSleepEndAt(null);
        setSleepRemainingSec(null);
        showToast('Sleep timer paused playback');
      }
    }, 1000);
    return () => clearInterval(id);
  }, [showToast, sleepEndAt]);

  // Handle HTMLAudioElement events
  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const t = audio.currentTime;
    if (loopEnabled && loopA !== null && loopB !== null) {
      const start = Math.min(loopA, loopB);
      const end = Math.max(loopA, loopB);
      if (end - start > 0.25 && t >= end) {
        audio.currentTime = start;
        setCurrentTime(start);
        return;
      }
    }
    setCurrentTime(t);
  };

  const handleAudioEnded = () => {
    if (sleepMinutes === 'track') {
      setIsPlaying(false);
      setSleepMinutes(null);
      showToast('Paused at end of track');
      return;
    }
    if (repeat === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }
    playNext();
  };

  const handleAudioError = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    // Try direct audio URL once if proxy stream fails
    if (
      !currentTrack.isLocal &&
      currentTrack.directAudioUrl &&
      usedDirectFallbackRef.current !== currentTrack.id
    ) {
      usedDirectFallbackRef.current = currentTrack.id;
      audio.src = currentTrack.directAudioUrl;
      audio.load();
      audio.play().catch(() => {
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackError('Audio host unavailable for this track');
      });
      return;
    }
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError('Stream unavailable for this track');
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' && e.shiftKey) {
        playNext();
      } else if (e.key === 'ArrowLeft' && e.shiftKey) {
        playPrev();
      } else if (e.key === 'ArrowRight') {
        handleSeek(currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        handleSeek(currentTime - 5);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAudioSettings((prev) => ({...prev, muted: false, volume: Math.min(1, +(prev.volume + 0.05).toFixed(2))}));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAudioSettings((prev) => ({...prev, volume: Math.max(0, +(prev.volume - 0.05).toFixed(2))}));
      } else if (e.key.toLowerCase() === 'm') {
        setAudioSettings((prev) => ({...prev, muted: !prev.muted}));
      } else if (e.key.toLowerCase() === 'e') {
        setRackOpen((prev) => !prev);
        setRackTab('eq');
      } else if (e.key.toLowerCase() === 's') {
        setShuffle((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, handleSeek, playNext, playPrev, setAudioSettings, togglePlay]);

  // Audio DSP helpers
  const updateAudio = (patch: Partial<AudioSettings>) => {
    setAudioSettings((prev) => ({...prev, ...patch}));
  };

  const applyPreset = (presetId: string) => {
    const preset = EQ_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setAudioSettings((prev) => ({
      ...prev,
      presetId: preset.id,
      eqEnabled: true,
      eqGains: [...preset.gains],
      compressorEnabled: preset.compressor.enabled,
      compressorThreshold: preset.compressor.threshold,
      compressorRatio: preset.compressor.ratio,
    }));
  };

  const handleEqBandChange = (index: number, gain: number) => {
    setAudioSettings((prev) => {
      const next = [...prev.eqGains];
      next[index] = gain;
      return {...prev, eqEnabled: true, presetId: 'custom', eqGains: next};
    });
  };

  const handleResetEq = () => applyPreset('flat');

  // Favorites, Queue & Playlists handlers
  const toggleFavorite = (trackId: string) => {
    setFavoriteIdsList((prev) => {
      const exists = prev.includes(trackId);
      showToast(exists ? 'Removed from favorites' : 'Saved to favorites');
      return exists ? prev.filter((id) => id !== trackId) : [trackId, ...prev];
    });
  };

  const addToQueue = (track: Track) => {
    setQueueIds((prev) => {
      if (prev.includes(track.id)) {
        showToast('Already in queue');
        return prev;
      }
      showToast(`Added "${track.title}" to queue`);
      return [...prev, track.id];
    });
  };

  const moveQueueItem = (from: number, to: number) => {
    setQueueIds((prev) => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const openNewPlaylistModal = (trackId?: string) => {
    setPendingTrackForPlaylist(trackId ?? null);
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setPlaylistModalOpen(true);
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const created: Playlist = {
      id: `pl-${Date.now()}`,
      name: trimmed,
      description: newPlaylistDesc.trim(),
      trackIds: pendingTrackForPlaylist ? [pendingTrackForPlaylist] : [],
      createdAt: now,
      updatedAt: now,
    };
    setPlaylists((prev) => [created, ...prev]);
    setPlaylistModalOpen(false);
    setPendingTrackForPlaylist(null);
    setView('playlists');
    setSelectedPlaylistId(created.id);
    showToast(`Created playlist "${trimmed}"`);
  };

  const addToPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.trackIds.includes(trackId)) {
          showToast(`Already in "${pl.name}"`);
          return pl;
        }
        showToast(`Added to "${pl.name}"`);
        return {...pl, trackIds: [...pl.trackIds, trackId], updatedAt: new Date().toISOString()};
      })
    );
  };

  const removeFromPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? {...pl, trackIds: pl.trackIds.filter((id) => id !== trackId), updatedAt: new Date().toISOString()}
          : pl
      )
    );
  };

  const deletePlaylist = (playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
    if (selectedPlaylistId === playlistId) setSelectedPlaylistId(null);
    showToast('Playlist deleted');
  };

  // Local audio file import
  const handleImportLocalFiles = (files: FileList) => {
    const imported: Track[] = [];
    Array.from(files).forEach((file, idx) => {
      if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|flac)$/i.test(file.name)) return;
      const objUrl = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const parts = cleanName.split(' - ');
      const artist = parts.length >= 2 ? parts[0].trim() : 'Local Import';
      const title = parts.length >= 2 ? parts.slice(1).join(' - ').trim() : cleanName;
      imported.push({
        id: `local-${Date.now()}-${idx}`,
        title: title || 'Imported Track',
        artist,
        rawTitle: cleanName,
        slug: `local-${idx}`,
        sourceUrl: '',
        streamUrl: objUrl,
        artworkFallbackKey: 'studio',
        excerpt: `Local audio file (${file.name}) loaded into MitchMusic Studio.`,
        categories: [],
        categoryNames: ['Local Import'],
        publishedAt: new Date(file.lastModified || Date.now()).toISOString(),
        isLocal: true,
        localFileName: file.name,
      });
    });
    if (imported.length > 0) {
      setLocalTracks((prev) => [...imported, ...prev]);
      showToast(`Imported ${imported.length} local audio file${imported.length === 1 ? '' : 's'}`);
      playTrack(imported[0], [...imported, ...remoteTracks]);
    }
  };

  // Export & Import library JSON
  const handleExportLibrary = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      favorites: favoriteIdsList,
      playlists,
      notes: trackNotes,
      audioSettings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mitchmusic-studio-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Library backup exported');
  };

  const handleImportLibrary = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        favorites?: string[];
        playlists?: Playlist[];
        notes?: Record<string, TrackNote>;
        audioSettings?: AudioSettings;
      };
      if (Array.isArray(parsed.favorites)) setFavoriteIdsList(parsed.favorites);
      if (Array.isArray(parsed.playlists)) setPlaylists(parsed.playlists);
      if (parsed.notes && typeof parsed.notes === 'object') setTrackNotes(parsed.notes);
      if (parsed.audioSettings) setAudioSettings({...DEFAULT_AUDIO_SETTINGS, ...parsed.audioSettings});
      showToast('Library backup restored');
    } catch {
      showToast('Invalid backup JSON file');
    }
  };

  // Filtered & sorted catalog
  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allTracks.filter((track) => {
      if (playableOnly && !track.isLocal && track.streamStatus === 'offline') {
        return false;
      }
      if (selectedCategoryId !== 'all' && !track.categories.includes(selectedCategoryId)) {
        return false;
      }
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        track.artist.toLowerCase().includes(q) ||
        (track.series || '').toLowerCase().includes(q) ||
        track.categoryNames.some((c) => c.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'artist') {
      return [...list].sort((a, b) => a.artist.localeCompare(b.artist));
    }
    return [...list].sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }, [allTracks, playableOnly, searchQuery, selectedCategoryId, sortBy]);

  const liveRemoteTracks = useMemo(
    () => remoteTracks.filter((t) => t.streamStatus !== 'offline'),
    [remoteTracks]
  );
  const heroTrack = liveRemoteTracks[0] ?? remoteTracks[0] ?? null;
  const featuredShelf = useMemo(
    () => (liveRemoteTracks.length >= 5 ? liveRemoteTracks.slice(1, 5) : remoteTracks.slice(1, 5)),
    [liveRemoteTracks, remoteTracks]
  );
  const favoriteTracks = useMemo(
    () => favoriteIdsList.map((id) => trackById.get(id)).filter((t): t is Track => Boolean(t)),
    [favoriteIdsList, trackById]
  );
  const historyTracks = useMemo(
    () => history.map((h) => trackById.get(h.trackId)).filter((t): t is Track => Boolean(t)),
    [history, trackById]
  );
  const activePlaylist = useMemo(
    () => playlists.find((pl) => pl.id === selectedPlaylistId) || playlists[0] || null,
    [playlists, selectedPlaylistId]
  );
  const activePlaylistTracks = useMemo(
    () =>
      activePlaylist
        ? activePlaylist.trackIds.map((id) => trackById.get(id)).filter((t): t is Track => Boolean(t))
        : [],
    [activePlaylist, trackById]
  );

  const visibleCategories = useMemo(
    () => syncStatus.categories.filter((c) => c.count >= 2 && c.slug !== 'news' && c.slug !== 'videos' && c.slug !== 'editorial').slice(0, 6),
    [syncStatus.categories]
  );

  const openRackTab = (tab: RackTab) => {
    if (rackOpen && rackTab === tab) {
      setRackOpen(false);
    } else {
      setRackTab(tab);
      setRackOpen(true);
    }
  };

  const navItems: Array<{id: ViewMode; label: string; icon: typeof Compass}> = [
    {id: 'discover', label: 'Discover', icon: Compass},
    {id: 'catalog', label: 'Catalog', icon: Library},
    {id: 'playlists', label: 'Playlists', icon: ListMusic},
    {id: 'favorites', label: 'Favorites', icon: Heart},
    {id: 'history', label: 'History', icon: Clock},
    {id: 'sync', label: 'Sync Hub', icon: RefreshCw},
  ];

  const handleNavSelect = (nextView: ViewMode) => {
    setView(nextView);
    setMobileNavOpen(false);
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-canvas text-ink">
      {/* Hidden native audio element wired into StudioAudioEngine */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        preload="metadata"
        onTimeUpdate={handleAudioTimeUpdate}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {/* Main Workspace Row */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile Nav Backdrop */}
        {mobileNavOpen && (
          <div
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          />
        )}

        {/* Left Sidebar Navigation */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-60 bg-surface border-r border-line flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="h-16 px-5 flex items-center justify-between border-b border-line shrink-0">
            <button
              onClick={() => handleNavSelect('discover')}
              className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap"
            >
              MitchMusic
            </button>
            <button
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 text-ink-muted hover:text-ink"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto studio-scroll px-3 py-4 space-y-6">
            <nav className="space-y-0.5" aria-label="Primary">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-brass-soft text-brass'
                        : 'text-ink-muted hover:text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Playlists Section */}
            <div className="pt-4 border-t border-line space-y-2">
              <div className="flex items-center justify-between px-3">
                <span className="text-xs font-medium text-ink-dim">Playlists</span>
                <button
                  onClick={() => openNewPlaylistModal()}
                  aria-label="Create playlist"
                  className="p-1 text-ink-muted hover:text-brass transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-0.5">
                {playlists.map((pl) => {
                  const active = view === 'playlists' && activePlaylist?.id === pl.id;
                  return (
                    <button
                      key={pl.id}
                      onClick={() => {
                        setSelectedPlaylistId(pl.id);
                        handleNavSelect('playlists');
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm transition-colors text-left ${
                        active
                          ? 'bg-surface-raised text-ink font-medium'
                          : 'text-ink-muted hover:text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <span className="truncate">{pl.name}</span>
                      <span className="font-mono tabular-nums text-[11px] text-ink-dim ml-2">
                        {pl.trackIds.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Sidebar Utility */}
          <div className="p-3 border-t border-line shrink-0">
            <input
              ref={sidebarFileRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleImportLocalFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              onClick={() => sidebarFileRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-canvas border border-line hover:border-brass/50 text-xs font-medium text-ink transition-colors whitespace-nowrap"
            >
              <FolderUp className="w-3.5 h-3.5 text-brass" />
              Import Audio File
            </button>
          </div>
        </aside>

        {/* Center Content Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Bar */}
          <header className="h-16 px-4 sm:px-6 border-b border-line bg-canvas/95 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0 flex-1 max-w-xl">
              <button
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-md text-ink-muted hover:text-ink hover:bg-surface-hover"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-ink-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (view === 'sync' || view === 'playlists') {
                      setView('catalog');
                    }
                  }}
                  placeholder="Search songs, artists, Praise Night... (/)"
                  className="w-full pl-9 pr-3 py-2 rounded-md bg-surface border border-line text-sm text-ink placeholder:text-ink-dim focus:border-brass focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => openRackTab('eq')}
                className="hidden sm:flex xl:hidden items-center gap-2 px-3 py-2 rounded-md border border-line text-xs font-medium text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                Studio Rack
              </button>
              <button
                onClick={() => fetchCatalog(true)}
                disabled={syncStatus.isSyncing}
                className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-brass text-canvas text-xs font-semibold hover:bg-brass-hover transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{syncStatus.isSyncing ? 'Syncing' : 'Sync Site'}</span>
              </button>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="flex-1 overflow-y-auto studio-scroll px-4 sm:px-7 py-6 space-y-8">
            {/* Inline Sync Toast */}
            {toast && (
              <div
                role="status"
                className="fixed bottom-24 right-6 z-50 px-4 py-2.5 rounded-lg bg-surface-raised border border-brass/50 text-xs font-medium text-ink shadow-xl"
              >
                {toast}
              </div>
            )}

            {/* DISCOVER VIEW */}
            {view === 'discover' && (
              <div className="space-y-9 max-w-[1180px] mx-auto">
                {/* Cinematic Hero Banner */}
                <section className="relative rounded-xl overflow-hidden border border-line bg-surface min-h-[260px] sm:min-h-[300px] flex items-end">
                  <img
                    src={HERO_ARTWORK}
                    alt="Warm lit live worship concert stage"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0b0c0f] via-[#0b0c0f]/70 to-[#0b0c0f]/25" />
                  <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6 w-full">
                    <div className="max-w-2xl space-y-2.5">
                      <p className="text-xs font-medium text-brass">
                        Synced from mitchmusic.com.ng · {formatSyncTimestamp(syncStatus.syncedAt)}
                      </p>
                      <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink tracking-tight leading-tight">
                        {heroTrack ? heroTrack.title : 'Live Worship & Gospel Studio'}
                      </h1>
                      <p className="text-sm text-ink-muted line-clamp-2 max-w-xl">
                        {heroTrack
                          ? `${heroTrack.artist}${heroTrack.series ? ` · ${heroTrack.series}` : ''} · Stream with 10-band EQ, dynamics control, and A–B rehearsal loops.`
                          : 'Connecting directly to mitchmusic.com.ng to stream the latest gospel releases, Praise Night sessions, and medleys.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {heroTrack && (
                        <button
                          onClick={() => playTrack(heroTrack, allTracks)}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-md bg-brass text-canvas text-sm font-semibold hover:bg-brass-hover transition-colors whitespace-nowrap"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          Play Latest
                        </button>
                      )}
                      <button
                        onClick={() => setView('catalog')}
                        className="px-4 py-2.5 rounded-md bg-surface/85 border border-line-strong text-sm font-medium text-ink hover:bg-surface-raised transition-colors whitespace-nowrap"
                      >
                        Browse All
                      </button>
                    </div>
                  </div>
                </section>

                {/* Error Notice */}
                {syncStatus.error && remoteTracks.length === 0 && (
                  <div className="p-5 rounded-lg bg-surface border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-sm text-amber-200">{syncStatus.error}</div>
                    <button
                      onClick={() => fetchCatalog(true)}
                      className="px-4 py-2 rounded-md bg-brass text-canvas text-xs font-semibold whitespace-nowrap"
                    >
                      Retry Sync
                    </button>
                  </div>
                )}

                {/* Featured Releases Shelf */}
                <section className="space-y-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 className="font-display text-xl font-semibold text-ink">Featured Releases</h2>
                    <button
                      onClick={() => setView('catalog')}
                      className="text-xs font-medium text-ink-muted hover:text-brass transition-colors"
                    >
                      View full catalog
                    </button>
                  </div>

                  {isInitialLoading ? (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="space-y-2.5 animate-pulse">
                          <div className="aspect-square rounded-lg bg-surface-raised" />
                          <div className="h-4 w-3/4 rounded bg-surface-raised" />
                          <div className="h-3 w-1/2 rounded bg-surface" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                      {featuredShelf.map((track) => {
                        const active = currentTrack?.id === track.id;
                        return (
                          <button
                            key={track.id}
                            onClick={() => playTrack(track, allTracks)}
                            className="group text-left space-y-2.5 focus-visible:outline-none"
                          >
                            <div className="relative aspect-square rounded-lg overflow-hidden bg-surface-raised border border-line">
                              <TrackArtwork
                                track={track}
                                className="w-full h-full"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-3">
                                <span className="w-10 h-10 rounded-full bg-brass text-canvas flex items-center justify-center shadow-lg">
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                </span>
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className={`text-sm font-medium truncate ${active ? 'text-brass' : 'text-ink group-hover:text-brass transition-colors'}`}>
                                {track.title}
                              </div>
                              <div className="text-xs text-ink-muted truncate mt-0.5">
                                {track.artist}
                              </div>
                              <div className="text-[11px] text-ink-dim mt-0.5 truncate">
                                {track.series || formatRelativeDate(track.publishedAt)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Category Filter + Latest Tracks */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-semibold text-ink">Latest from MitchMusic</h2>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                      <button
                        onClick={() => setSelectedCategoryId('all')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          selectedCategoryId === 'all'
                            ? 'bg-brass-soft text-brass'
                            : 'text-ink-muted hover:text-ink hover:bg-surface-raised'
                        }`}
                      >
                        All ({playableOnly ? liveRemoteTracks.length + localTracks.length : allTracks.length})
                      </button>
                      {visibleCategories.map((cat) => (
                        <button
                          key={cat.id}
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            selectedCategoryId === cat.id
                              ? 'bg-brass-soft text-brass'
                              : 'text-ink-muted hover:text-ink hover:bg-surface-raised'
                          }`}
                        >
                          {cat.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {isInitialLoading ? (
                    <div className="space-y-2 animate-pulse">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="h-14 rounded-md bg-surface" />
                      ))}
                    </div>
                  ) : (
                    <TrackTable
                      tracks={filteredTracks.slice(0, 20)}
                      currentTrackId={currentTrack?.id ?? null}
                      isPlaying={isPlaying}
                      favoriteIds={favoriteIds}
                      playlists={playlists}
                      onPlayTrack={playTrack}
                      onTogglePlay={togglePlay}
                      onToggleFavorite={toggleFavorite}
                      onAddToQueue={addToQueue}
                      onAddToPlaylist={addToPlaylist}
                      onCreatePlaylistWithTrack={(tid) => openNewPlaylistModal(tid)}
                    />
                  )}
                </section>
              </div>
            )}

            {/* CATALOG VIEW */}
            {view === 'catalog' && (
              <div className="space-y-6 max-w-[1180px] mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                      Full Catalog
                    </h1>
                    <p className="text-sm text-ink-muted mt-1 tabular-nums">
                      {filteredTracks.length} streamable tracks · mitchmusic.com.ng
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      onClick={() => setPlayableOnly((prev) => !prev)}
                      className={`px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                        playableOnly
                          ? 'bg-brass-soft border-brass/40 text-brass'
                          : 'bg-surface border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      {playableOnly ? 'Playable Only' : 'Show All Posts'}
                    </button>
                    <select
                      aria-label="Sort catalog"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'newest' | 'title' | 'artist')}
                      className="px-3 py-2 rounded-md bg-surface border border-line text-xs font-medium text-ink focus:border-brass focus:outline-none"
                    >
                      <option value="newest">Newest first</option>
                      <option value="title">Title A–Z</option>
                      <option value="artist">Artist A–Z</option>
                    </select>
                    {filteredTracks.length > 0 && (
                      <button
                        onClick={() => playTrack(filteredTracks[0], filteredTracks)}
                        className="flex items-center gap-2 px-4 py-2 rounded-md bg-surface-raised border border-line hover:border-brass/60 text-xs font-semibold text-ink transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play All
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    onClick={() => setSelectedCategoryId('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategoryId === 'all'
                        ? 'bg-brass-soft text-brass'
                        : 'bg-surface text-ink-muted hover:text-ink border border-line'
                    }`}
                  >
                    All Categories
                  </button>
                  {syncStatus.categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategoryId === cat.id
                          ? 'bg-brass-soft text-brass'
                          : 'bg-surface text-ink-muted hover:text-ink border border-line'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <TrackTable
                  tracks={filteredTracks}
                  currentTrackId={currentTrack?.id ?? null}
                  isPlaying={isPlaying}
                  favoriteIds={favoriteIds}
                  playlists={playlists}
                  onPlayTrack={playTrack}
                  onTogglePlay={togglePlay}
                  onToggleFavorite={toggleFavorite}
                  onAddToQueue={addToQueue}
                  onAddToPlaylist={addToPlaylist}
                  onCreatePlaylistWithTrack={(tid) => openNewPlaylistModal(tid)}
                />
              </div>
            )}

            {/* PLAYLISTS VIEW */}
            {view === 'playlists' && (
              <div className="space-y-6 max-w-[1180px] mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
                  <div>
                    <p className="text-xs text-brass font-medium mb-1">Saved Playlist</p>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                      {activePlaylist ? activePlaylist.name : 'Your Playlists'}
                    </h1>
                    {activePlaylist?.description && (
                      <p className="text-sm text-ink-muted mt-1">{activePlaylist.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activePlaylist && activePlaylistTracks.length > 0 && (
                      <button
                        onClick={() => playTrack(activePlaylistTracks[0], activePlaylistTracks)}
                        className="flex items-center gap-2 px-4 py-2 rounded-md bg-brass text-canvas text-xs font-semibold hover:bg-brass-hover transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play Playlist
                      </button>
                    )}
                    <button
                      onClick={() => openNewPlaylistModal()}
                      className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-surface border border-line hover:border-line-strong text-xs font-medium text-ink transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Playlist
                    </button>
                    {activePlaylist && (
                      <button
                        onClick={() => deletePlaylist(activePlaylist.id)}
                        aria-label="Delete playlist"
                        className="p-2 rounded-md bg-surface border border-line text-ink-muted hover:text-amber-300 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {activePlaylist ? (
                  <TrackTable
                    tracks={activePlaylistTracks}
                    currentTrackId={currentTrack?.id ?? null}
                    isPlaying={isPlaying}
                    favoriteIds={favoriteIds}
                    playlists={playlists}
                    onPlayTrack={playTrack}
                    onTogglePlay={togglePlay}
                    onToggleFavorite={toggleFavorite}
                    onAddToQueue={addToQueue}
                    onAddToPlaylist={addToPlaylist}
                    onCreatePlaylistWithTrack={(tid) => openNewPlaylistModal(tid)}
                    onRemoveFromContext={(tid) => removeFromPlaylist(activePlaylist.id, tid)}
                    removeContextLabel="Remove from playlist"
                    emptyMessage="This playlist is empty. Click the ··· menu on any track to add it here."
                  />
                ) : (
                  <div className="py-16 text-center rounded-lg border border-line bg-surface/50 space-y-3">
                    <p className="text-sm text-ink-muted">No playlists yet.</p>
                    <button
                      onClick={() => openNewPlaylistModal()}
                      className="px-4 py-2 rounded-md bg-brass text-canvas text-xs font-semibold"
                    >
                      Create First Playlist
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* FAVORITES VIEW */}
            {view === 'favorites' && (
              <div className="space-y-6 max-w-[1180px] mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                      Favorites
                    </h1>
                    <p className="text-sm text-ink-muted mt-1 tabular-nums">
                      {favoriteTracks.length} saved track{favoriteTracks.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  {favoriteTracks.length > 0 && (
                    <button
                      onClick={() => playTrack(favoriteTracks[0], favoriteTracks)}
                      className="flex items-center gap-2 px-4 py-2 rounded-md bg-brass text-canvas text-xs font-semibold hover:bg-brass-hover transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Play Favorites
                    </button>
                  )}
                </div>
                <TrackTable
                  tracks={favoriteTracks}
                  currentTrackId={currentTrack?.id ?? null}
                  isPlaying={isPlaying}
                  favoriteIds={favoriteIds}
                  playlists={playlists}
                  onPlayTrack={playTrack}
                  onTogglePlay={togglePlay}
                  onToggleFavorite={toggleFavorite}
                  onAddToQueue={addToQueue}
                  onAddToPlaylist={addToPlaylist}
                  onCreatePlaylistWithTrack={(tid) => openNewPlaylistModal(tid)}
                  emptyMessage="Tap the heart icon on any track to keep it in your favorites."
                />
              </div>
            )}

            {/* HISTORY VIEW */}
            {view === 'history' && (
              <div className="space-y-6 max-w-[1180px] mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                      Recently Played
                    </h1>
                    <p className="text-sm text-ink-muted mt-1 tabular-nums">
                      {historyTracks.length} track{historyTracks.length === 1 ? '' : 's'} in history
                    </p>
                  </div>
                  {history.length > 0 && (
                    <button
                      onClick={() => setHistory([])}
                      className="px-3.5 py-2 rounded-md bg-surface border border-line text-xs font-medium text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
                    >
                      Clear History
                    </button>
                  )}
                </div>
                <TrackTable
                  tracks={historyTracks}
                  currentTrackId={currentTrack?.id ?? null}
                  isPlaying={isPlaying}
                  favoriteIds={favoriteIds}
                  playlists={playlists}
                  onPlayTrack={playTrack}
                  onTogglePlay={togglePlay}
                  onToggleFavorite={toggleFavorite}
                  onAddToQueue={addToQueue}
                  onAddToPlaylist={addToPlaylist}
                  onCreatePlaylistWithTrack={(tid) => openNewPlaylistModal(tid)}
                  emptyMessage="Tracks you listen to will appear here."
                />
              </div>
            )}

            {/* SYNC HUB VIEW */}
            {view === 'sync' && (
              <SyncHubView
                syncStatus={syncStatus}
                autoSyncMinutes={autoSyncMinutes}
                onChangeAutoSync={setAutoSyncMinutes}
                onSyncNow={() => fetchCatalog(true)}
                tracks={allTracks}
                localTracks={localTracks}
                onImportLocalFiles={handleImportLocalFiles}
                playlists={playlists}
                onExportLibrary={handleExportLibrary}
                onImportLibrary={handleImportLibrary}
                onFilterByCategory={(catId) => {
                  setSelectedCategoryId(catId);
                  setView('catalog');
                }}
              />
            )}
          </main>
        </div>

        {/* Right Docked / Slide-over Studio Rack */}
        <StudioRack
          open={rackOpen}
          onClose={() => setRackOpen(false)}
          tab={rackTab}
          onTabChange={setRackTab}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          audioSettings={audioSettings}
          onUpdateAudio={updateAudio}
          onApplyPreset={applyPreset}
          onEqBandChange={handleEqBandChange}
          onResetEq={handleResetEq}
          loopA={loopA}
          loopB={loopB}
          loopEnabled={loopEnabled}
          onSetLoopA={(t) => {
            setLoopA(t);
            if (t === null) setLoopEnabled(false);
          }}
          onSetLoopB={(t) => {
            setLoopB(t);
            if (t === null) setLoopEnabled(false);
          }}
          onToggleLoop={() => setLoopEnabled((prev) => !prev)}
          onSeek={handleSeek}
          sleepMinutes={sleepMinutes}
          sleepRemainingSec={sleepRemainingSec}
          onSetSleepTimer={handleSetSleepTimer}
          trackNote={currentTrack ? trackNotes[currentTrack.id] : undefined}
          onSaveTrackNote={(tid, note) =>
            setTrackNotes((prev) => ({...prev, [tid]: note}))
          }
          queueTracks={queueTracks}
          onPlayTrack={(t) => playTrack(t)}
          onMoveQueueItem={moveQueueItem}
          onRemoveQueueItem={(tid) => setQueueIds((prev) => prev.filter((id) => id !== tid))}
          onClearQueue={() => setQueueIds([])}
        />
      </div>

      {/* Persistent Transport Player Bar */}
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        isFavorite={currentTrack ? favoriteIds.has(currentTrack.id) : false}
        shuffle={shuffle}
        repeat={repeat}
        audioSettings={audioSettings}
        loopA={loopA}
        loopB={loopB}
        loopEnabled={loopEnabled}
        rackOpen={rackOpen}
        rackTab={rackTab}
        playbackError={playbackError}
        onTogglePlay={togglePlay}
        onPrev={playPrev}
        onNext={playNext}
        onSeek={handleSeek}
        onToggleFavorite={() => currentTrack && toggleFavorite(currentTrack.id)}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={() =>
          setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'))
        }
        onVolumeChange={(vol) => updateAudio({volume: vol, muted: vol === 0})}
        onToggleMute={() => updateAudio({muted: !audioSettings.muted})}
        onOpenRackTab={openRackTab}
      />

      {/* Create Playlist Modal */}
      {playlistModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePlaylist}
            className="w-full max-w-md rounded-xl bg-surface-raised border border-line-strong p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-ink">New Playlist</h2>
              <button
                type="button"
                onClick={() => setPlaylistModalOpen(false)}
                className="p-1 text-ink-muted hover:text-ink"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-ink-muted">Name</span>
              <input
                type="text"
                required
                autoFocus
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="e.g. Praise Night 28 Favorites"
                className="w-full px-3 py-2 rounded-md bg-canvas border border-line text-sm text-ink placeholder:text-ink-dim focus:border-brass focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-ink-muted">Description (optional)</span>
              <input
                type="text"
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder="Notes for your setlist or worship mix"
                className="w-full px-3 py-2 rounded-md bg-canvas border border-line text-sm text-ink placeholder:text-ink-dim focus:border-brass focus:outline-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPlaylistModalOpen(false)}
                className="px-4 py-2 rounded-md text-xs font-medium text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-brass text-canvas text-xs font-semibold hover:bg-brass-hover transition-colors"
              >
                Create Playlist
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
