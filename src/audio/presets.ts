import type {AudioSettings, EqPreset, Track} from '../types';

export const HERO_ARTWORK = '/src/assets/images/hero_worship_stage_1797622861447.jpg';

export const FALLBACK_ARTWORK: Record<Track['artworkFallbackKey'], string> = {
  praise: '/src/assets/images/cover_praise_night_1797622862146.jpg',
  choir: '/src/assets/images/cover_choir_worship_1797622863471.jpg',
  medley: '/src/assets/images/cover_medley_vinyl_1797622862298.jpg',
  studio: '/src/assets/images/cover_session_studio_1797622863108.jpg',
};

export const EQ_BANDS = [
  {freq: 32, label: '32'},
  {freq: 64, label: '64'},
  {freq: 125, label: '125'},
  {freq: 250, label: '250'},
  {freq: 500, label: '500'},
  {freq: 1000, label: '1k'},
  {freq: 2000, label: '2k'},
  {freq: 4000, label: '4k'},
  {freq: 8000, label: '8k'},
  {freq: 16000, label: '16k'},
] as const;

export const EQ_PRESETS: EqPreset[] = [
  {
    id: 'flat',
    name: 'Flat',
    gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    compressor: {enabled: false, threshold: -18, ratio: 3},
  },
  {
    id: 'warm-gospel',
    name: 'Warm Gospel',
    gains: [2.5, 3, 2, 0.5, -0.5, 1.5, 2.5, 2, 1.5, 1],
    compressor: {enabled: true, threshold: -20, ratio: 3.5},
  },
  {
    id: 'vocal-lift',
    name: 'Vocal Lift',
    gains: [-2, -1.5, -1, 0, 2, 4, 4.5, 3, 1.5, 0.5],
    compressor: {enabled: true, threshold: -22, ratio: 4},
  },
  {
    id: 'live-hall',
    name: 'Live Hall',
    gains: [3, 2.5, 1.5, 0, -1, 0.5, 2, 3, 3.5, 2.5],
    compressor: {enabled: true, threshold: -16, ratio: 2.5},
  },
  {
    id: 'bass-boost',
    name: 'Deep Bass',
    gains: [6, 5.5, 4, 2, 0, -0.5, 0, 1, 1.5, 1],
    compressor: {enabled: true, threshold: -18, ratio: 4},
  },
  {
    id: 'acoustic',
    name: 'Acoustic',
    gains: [1, 1.5, 1, 0, 0.5, 1.5, 2.5, 2, 2.5, 2],
    compressor: {enabled: false, threshold: -20, ratio: 2.5},
  },
  {
    id: 'late-night',
    name: 'Late Night',
    gains: [3, 2, 1, 0, -1, -1, 0, 0.5, -0.5, -1.5],
    compressor: {enabled: true, threshold: -26, ratio: 5},
  },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  eqEnabled: true,
  eqGains: [2.5, 3, 2, 0.5, -0.5, 1.5, 2.5, 2, 1.5, 1],
  presetId: 'warm-gospel',
  compressorEnabled: true,
  compressorThreshold: -20,
  compressorRatio: 3.5,
  pan: 0,
  playbackRate: 1,
  preservePitch: true,
  volume: 0.85,
  muted: false,
};

export function getTrackArtwork(track: Track): string {
  return track.artworkUrl || FALLBACK_ARTWORK[track.artworkFallbackKey] || FALLBACK_ARTWORK.praise;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}
