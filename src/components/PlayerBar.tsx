import {
  Heart,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {formatTime} from '../audio/presets';
import type {AudioSettings, RackTab, RepeatMode, Track} from '../types';
import {TrackArtwork} from './TrackArtwork';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  isFavorite: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  audioSettings: AudioSettings;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  rackOpen: boolean;
  rackTab: RackTab;
  playbackError: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleFavorite: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onOpenRackTab: (tab: RackTab) => void;
}

export function PlayerBar({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  isFavorite,
  shuffle,
  repeat,
  audioSettings,
  loopA,
  loopB,
  loopEnabled,
  rackOpen,
  rackTab,
  playbackError,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleFavorite,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onOpenRackTab,
}: PlayerBarProps) {
  const safeDuration = duration > 0 ? duration : 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const loopLeftPct =
    safeDuration > 0 && loopA !== null && loopB !== null
      ? (Math.min(loopA, loopB) / safeDuration) * 100
      : 0;
  const loopWidthPct =
    safeDuration > 0 && loopA !== null && loopB !== null
      ? Math.max(0.8, (Math.abs(loopB - loopA) / safeDuration) * 100)
      : 0;

  return (
    <footer className="relative z-30 h-[76px] sm:h-[84px] bg-surface border-t border-line px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-6 shrink-0">
      {/* Left: Track Info */}
      <div className="flex items-center gap-3 min-w-0 w-[44%] sm:w-[28%]">
        {currentTrack ? (
          <>
            <button
              onClick={() => onOpenRackTab('notes')}
              className="shrink-0 rounded-md overflow-hidden"
              aria-label="View track details"
            >
              <TrackArtwork track={currentTrack} className="w-11 h-11 sm:w-12 sm:h-12 rounded-md" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink truncate leading-tight">
                {currentTrack.title}
              </div>
              <div className="text-xs text-ink-muted truncate mt-0.5">
                {playbackError ? (
                  <span className="text-amber-400">{playbackError}</span>
                ) : (
                  currentTrack.artist
                )}
              </div>
            </div>
            <button
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
              className={`hidden sm:flex p-2 rounded-md transition-colors shrink-0 ${
                isFavorite ? 'text-brass' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          </>
        ) : (
          <div className="text-xs text-ink-dim truncate">Select a track from MitchMusic to begin</div>
        )}
      </div>

      {/* Center: Transport & Scrubber */}
      <div className="flex flex-col items-center justify-center gap-1.5 flex-1 max-w-[560px]">
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            className={`hidden sm:flex p-1.5 rounded-md transition-colors ${
              shuffle ? 'text-brass' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            onClick={onPrev}
            disabled={!currentTrack}
            aria-label="Previous track"
            className="p-1.5 rounded-md text-ink-muted hover:text-ink transition-colors disabled:opacity-35"
          >
            <SkipBack className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>
          <button
            onClick={onTogglePlay}
            disabled={!currentTrack}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-ink text-canvas hover:bg-brass transition-colors flex items-center justify-center disabled:opacity-35 shrink-0"
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          <button
            onClick={onNext}
            disabled={!currentTrack}
            aria-label="Next track"
            className="p-1.5 rounded-md text-ink-muted hover:text-ink transition-colors disabled:opacity-35"
          >
            <SkipForward className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>
          <button
            onClick={onCycleRepeat}
            aria-label={`Repeat mode: ${repeat}`}
            className={`hidden sm:flex p-1.5 rounded-md transition-colors ${
              repeat !== 'off' ? 'text-brass' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
        </div>

        {/* Scrubber */}
        <div className="hidden sm:flex items-center gap-2.5 w-full">
          <span className="font-mono tabular-nums text-[11px] text-ink-muted w-9 text-right">
            {formatTime(currentTime)}
          </span>
          <div className="relative flex-1 flex items-center h-4">
            <div className="w-full h-1 rounded-full bg-white/12 overflow-hidden pointer-events-none">
              <div
                className="h-full bg-brass transition-[width] duration-100"
                style={{width: `${progressPct}%`}}
              />
            </div>
            {loopEnabled && loopWidthPct > 0 && (
              <div
                className="absolute h-1.5 rounded-full bg-ink/80 pointer-events-none"
                style={{left: `${loopLeftPct}%`, width: `${loopWidthPct}%`}}
              />
            )}
            <input
              type="range"
              min={0}
              max={safeDuration || 100}
              step={0.1}
              value={safeDuration > 0 ? Math.min(currentTime, safeDuration) : 0}
              disabled={!currentTrack || safeDuration === 0}
              aria-label="Seek position"
              onChange={(e) => onSeek(parseFloat(e.target.value))}
              className="studio-slider absolute inset-0 w-full opacity-0 hover:opacity-100 focus:opacity-100"
            />
          </div>
          <span className="font-mono tabular-nums text-[11px] text-ink-muted w-9">
            {formatTime(safeDuration)}
          </span>
        </div>
      </div>

      {/* Right: Studio Rack & Volume */}
      <div className="flex items-center justify-end gap-1.5 sm:gap-2 w-auto sm:w-[28%]">
        <button
          onClick={() => onOpenRackTab('eq')}
          title="Open 10-Band EQ & Studio Rack (E)"
          aria-label="Toggle EQ Studio Rack"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            rackOpen && rackTab === 'eq'
              ? 'bg-brass-soft text-brass'
              : 'text-ink-muted hover:text-ink hover:bg-surface-hover'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span className="hidden lg:inline">EQ</span>
        </button>

        <button
          onClick={() => onOpenRackTab('queue')}
          title="Toggle Queue"
          aria-label="Toggle Queue"
          className={`p-2 rounded-md transition-colors ${
            rackOpen && rackTab === 'queue'
              ? 'bg-brass-soft text-brass'
              : 'text-ink-muted hover:text-ink hover:bg-surface-hover'
          }`}
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <div className="hidden md:flex items-center gap-2 ml-1 w-28">
          <button
            onClick={onToggleMute}
            aria-label={audioSettings.muted ? 'Unmute' : 'Mute'}
            className="text-ink-muted hover:text-ink transition-colors"
          >
            {audioSettings.muted || audioSettings.volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={audioSettings.muted ? 0 : audioSettings.volume}
            aria-label="Volume"
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            className="studio-slider w-full"
          />
        </div>
      </div>

      {/* Mobile top hairline progress bar */}
      <div className="sm:hidden absolute inset-x-0 top-0 h-[2px] bg-white/10">
        <div className="h-full bg-brass" style={{width: `${progressPct}%`}} />
      </div>
    </footer>
  );
}
