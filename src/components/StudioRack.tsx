import {
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  ListMusic,
  Play,
  Repeat,
  RotateCcw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {EQ_BANDS, EQ_PRESETS, formatRelativeDate, formatTime} from '../audio/presets';
import type {AudioSettings, RackTab, Track, TrackNote} from '../types';
import {SpectrumVisualizer} from './SpectrumVisualizer';
import {TrackArtwork} from './TrackArtwork';

interface StudioRackProps {
  open: boolean;
  onClose: () => void;
  tab: RackTab;
  onTabChange: (tab: RackTab) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  audioSettings: AudioSettings;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onApplyPreset: (presetId: string) => void;
  onEqBandChange: (index: number, gain: number) => void;
  onResetEq: () => void;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  onSetLoopA: (time: number | null) => void;
  onSetLoopB: (time: number | null) => void;
  onToggleLoop: () => void;
  onSeek: (time: number) => void;
  sleepMinutes: number | 'track' | null;
  sleepRemainingSec: number | null;
  onSetSleepTimer: (value: number | 'track' | null) => void;
  trackNote: TrackNote | undefined;
  onSaveTrackNote: (trackId: string, note: TrackNote) => void;
  queueTracks: Track[];
  onPlayTrack: (track: Track) => void;
  onMoveQueueItem: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueItem: (trackId: string) => void;
  onClearQueue: () => void;
}

const SPEED_OPTIONS = [0.75, 0.85, 1, 1.15, 1.25, 1.5, 2];

export function StudioRack({
  open,
  onClose,
  tab,
  onTabChange,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  audioSettings,
  onUpdateAudio,
  onApplyPreset,
  onEqBandChange,
  onResetEq,
  loopA,
  loopB,
  loopEnabled,
  onSetLoopA,
  onSetLoopB,
  onToggleLoop,
  onSeek,
  sleepMinutes,
  sleepRemainingSec,
  onSetSleepTimer,
  trackNote,
  onSaveTrackNote,
  queueTracks,
  onPlayTrack,
  onMoveQueueItem,
  onRemoveQueueItem,
  onClearQueue,
}: StudioRackProps) {
  if (!open) return null;

  const tabs: Array<{id: RackTab; label: string}> = [
    {id: 'eq', label: 'EQ & DSP'},
    {id: 'loop', label: 'Rehearsal'},
    {id: 'notes', label: 'Notes'},
    {id: 'queue', label: `Queue (${queueTracks.length})`},
  ];

  const handleNoteChange = (patch: Partial<TrackNote>) => {
    if (!currentTrack) return;
    onSaveTrackNote(currentTrack.id, {
      keySignature: trackNote?.keySignature ?? '',
      bpm: trackNote?.bpm ?? '',
      notes: trackNote?.notes ?? '',
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <aside
      aria-label="Studio Rack"
      className="fixed inset-y-0 right-0 z-40 w-full sm:w-[390px] xl:static xl:w-[372px] bg-surface border-l border-line flex flex-col shrink-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 h-16 border-b border-line shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sliders className="w-4 h-4 text-brass shrink-0" />
          <h2 className="font-display font-semibold text-base text-ink truncate">Studio Rack</h2>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-md text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors"
          aria-label="Close Studio Rack"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="px-4 pt-3 pb-2 border-b border-line shrink-0">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-canvas">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`py-1.5 px-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                tab === item.id
                  ? 'bg-surface-raised text-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-6 pb-28 xl:pb-6">
        {tab === 'eq' && (
          <>
            <SpectrumVisualizer isPlaying={isPlaying} height={116} />

            {/* EQ Header + Bypass */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">10-Band Equalizer</h3>
                  <p className="text-xs text-ink-muted">Adjust ±12 dB per frequency band</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={onResetEq}
                    title="Reset EQ to flat"
                    className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onUpdateAudio({eqEnabled: !audioSettings.eqEnabled})}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      audioSettings.eqEnabled
                        ? 'bg-brass text-canvas'
                        : 'bg-surface-raised text-ink-muted hover:text-ink border border-line'
                    }`}
                  >
                    {audioSettings.eqEnabled ? 'On' : 'Bypassed'}
                  </button>
                </div>
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-1.5">
                {EQ_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => onApplyPreset(preset.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      audioSettings.presetId === preset.id
                        ? 'bg-brass-soft text-brass border border-brass/40'
                        : 'bg-canvas text-ink-muted hover:text-ink border border-line'
                    }`}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>

              {/* Vertical Fader Bank */}
              <div className="rounded-lg bg-canvas border border-line px-2.5 py-4">
                <div className="grid grid-cols-10 gap-0.5 items-end justify-items-center">
                  {EQ_BANDS.map((band, idx) => {
                    const value = audioSettings.eqGains[idx] ?? 0;
                    return (
                      <div key={band.freq} className="flex flex-col items-center gap-2">
                        <span className="font-mono tabular-nums text-[10px] text-ink-muted">
                          {value > 0 ? `+${value.toFixed(0)}` : value.toFixed(0)}
                        </span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          value={value}
                          aria-label={`${band.label} Hz gain`}
                          onChange={(e) => onEqBandChange(idx, parseFloat(e.target.value))}
                          className="eq-fader"
                        />
                        <span className="font-mono text-[10px] text-ink-dim">{band.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Dynamics Compressor */}
            <div className="pt-4 border-t border-line space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Dynamics Compressor</h3>
                  <p className="text-xs text-ink-muted">Evens out live worship peaks</p>
                </div>
                <button
                  onClick={() => onUpdateAudio({compressorEnabled: !audioSettings.compressorEnabled})}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    audioSettings.compressorEnabled
                      ? 'bg-brass text-canvas'
                      : 'bg-surface-raised text-ink-muted hover:text-ink border border-line'
                  }`}
                >
                  {audioSettings.compressorEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-muted">Threshold</span>
                    <span className="font-mono tabular-nums text-ink">{audioSettings.compressorThreshold} dB</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={-4}
                    step={1}
                    value={audioSettings.compressorThreshold}
                    onChange={(e) => onUpdateAudio({compressorThreshold: Number(e.target.value)})}
                    className="studio-slider w-full"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-muted">Ratio</span>
                    <span className="font-mono tabular-nums text-ink">{audioSettings.compressorRatio.toFixed(1)}:1</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={0.5}
                    value={audioSettings.compressorRatio}
                    onChange={(e) => onUpdateAudio({compressorRatio: Number(e.target.value)})}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>

            {/* Stereo Balance */}
            <div className="pt-4 border-t border-line space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-sm font-semibold text-ink">Stereo Balance</span>
                <span className="font-mono tabular-nums text-ink-muted">
                  {audioSettings.pan === 0
                    ? 'Center'
                    : audioSettings.pan < 0
                    ? `L ${Math.round(Math.abs(audioSettings.pan) * 100)}%`
                    : `R ${Math.round(audioSettings.pan * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={audioSettings.pan}
                onChange={(e) => onUpdateAudio({pan: parseFloat(e.target.value)})}
                className="studio-slider w-full"
              />
              <div className="flex justify-between text-[11px] font-mono text-ink-dim">
                <span>L</span>
                <button
                  onClick={() => onUpdateAudio({pan: 0})}
                  className="hover:text-ink transition-colors"
                >
                  Reset C
                </button>
                <span>R</span>
              </div>
            </div>
          </>
        )}

        {tab === 'loop' && (
          <>
            {/* A-B Rehearsal Loop */}
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">A–B Section Looper</h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Isolate a chorus, vamp, or solo section for rehearsal.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onSetLoopA(currentTime)}
                  disabled={!currentTrack}
                  className="p-3 rounded-lg bg-canvas border border-line hover:border-brass/60 transition-colors text-left disabled:opacity-40"
                >
                  <div className="text-xs text-ink-muted">Point A</div>
                  <div className="font-mono tabular-nums text-base font-medium text-ink mt-1">
                    {loopA !== null ? formatTime(loopA) : 'Not set'}
                  </div>
                  <div className="text-[11px] text-brass mt-1">Click to mark</div>
                </button>
                <button
                  onClick={() => onSetLoopB(currentTime)}
                  disabled={!currentTrack}
                  className="p-3 rounded-lg bg-canvas border border-line hover:border-brass/60 transition-colors text-left disabled:opacity-40"
                >
                  <div className="text-xs text-ink-muted">Point B</div>
                  <div className="font-mono tabular-nums text-base font-medium text-ink mt-1">
                    {loopB !== null ? formatTime(loopB) : 'Not set'}
                  </div>
                  <div className="text-[11px] text-brass mt-1">Click to mark</div>
                </button>
              </div>

              {loopA !== null && loopB !== null && duration > 0 && (
                <div className="space-y-2 p-3 rounded-lg bg-canvas border border-line">
                  <div className="relative h-2 rounded-full bg-surface-raised overflow-hidden">
                    <div
                      className="absolute inset-y-0 bg-brass/60"
                      style={{
                        left: `${(Math.min(loopA, loopB) / duration) * 100}%`,
                        width: `${Math.max(1, (Math.abs(loopB - loopA) / duration) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-ink-muted font-mono tabular-nums">
                    <span>Span {formatTime(Math.abs(loopB - loopA))}</span>
                    <button
                      onClick={() => onSeek(Math.min(loopA, loopB))}
                      className="text-brass hover:underline font-sans"
                    >
                      Jump to A
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={onToggleLoop}
                  disabled={loopA === null || loopB === null}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs font-semibold transition-colors disabled:opacity-40 ${
                    loopEnabled
                      ? 'bg-brass text-canvas'
                      : 'bg-surface-raised text-ink hover:bg-surface-hover border border-line'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  {loopEnabled ? 'Loop Active' : 'Enable Loop'}
                </button>
                <button
                  onClick={() => {
                    onSetLoopA(null);
                    onSetLoopB(null);
                  }}
                  disabled={loopA === null && loopB === null}
                  className="py-2.5 px-4 rounded-md text-xs font-medium bg-canvas border border-line text-ink-muted hover:text-ink disabled:opacity-40"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Playback Speed & Pitch */}
            <div className="pt-5 border-t border-line space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Tempo & Speed</h3>
                  <p className="text-xs text-ink-muted mt-0.5">Practice parts slower or faster</p>
                </div>
                <span className="font-mono tabular-nums text-sm text-brass font-medium">
                  {audioSettings.playbackRate.toFixed(2)}x
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    onClick={() => onUpdateAudio({playbackRate: rate})}
                    className={`py-1.5 rounded-md font-mono text-xs tabular-nums transition-colors ${
                      Math.abs(audioSettings.playbackRate - rate) < 0.01
                        ? 'bg-brass-soft text-brass border border-brass/40'
                        : 'bg-canvas text-ink-muted hover:text-ink border border-line'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-1">
                <span className="text-xs text-ink">Preserve original vocal pitch</span>
                <input
                  type="checkbox"
                  checked={audioSettings.preservePitch}
                  onChange={(e) => onUpdateAudio({preservePitch: e.target.checked})}
                  className="w-4 h-4 accent-[#d99b43]"
                />
              </label>
            </div>

            {/* Sleep Timer */}
            <div className="pt-5 border-t border-line space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Sleep Timer</h3>
                  <p className="text-xs text-ink-muted mt-0.5">Auto-pause playback after timer</p>
                </div>
                {sleepRemainingSec !== null && (
                  <span className="font-mono tabular-nums text-xs text-brass">
                    {formatTime(sleepRemainingSec)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  {value: null, label: 'Off'},
                  {value: 15, label: '15 min'},
                  {value: 30, label: '30 min'},
                  {value: 45, label: '45 min'},
                  {value: 60, label: '60 min'},
                  {value: 'track', label: 'End track'},
                ] as const).map((opt) => (
                  <button
                    key={String(opt.value)}
                    onClick={() => onSetSleepTimer(opt.value)}
                    className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      sleepMinutes === opt.value
                        ? 'bg-brass-soft text-brass border border-brass/40'
                        : 'bg-canvas text-ink-muted hover:text-ink border border-line'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'notes' && (
          <>
            {!currentTrack ? (
              <div className="py-12 text-center text-sm text-ink-muted">
                Select a track to inspect release notes and save rehearsal cues.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex gap-3.5 items-start">
                  <TrackArtwork track={currentTrack} className="w-16 h-16 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display font-semibold text-base text-ink leading-snug">
                      {currentTrack.title}
                    </h3>
                    <p className="text-sm text-ink-muted mt-0.5 truncate">{currentTrack.artist}</p>
                    <p className="text-xs text-ink-dim mt-1">
                      {currentTrack.series ? `${currentTrack.series} · ` : ''}
                      {formatRelativeDate(currentTrack.publishedAt)}
                    </p>
                  </div>
                </div>

                {currentTrack.excerpt && (
                  <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-1.5">
                    <div className="text-xs font-medium text-ink-muted">From mitchmusic.com.ng</div>
                    <p className="text-sm text-ink/90 leading-relaxed">{currentTrack.excerpt}</p>
                  </div>
                )}

                {!currentTrack.isLocal && (
                  <div className="flex gap-2">
                    <a
                      href={currentTrack.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-canvas border border-line text-xs font-medium text-ink hover:border-brass/60 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Post
                    </a>
                    {currentTrack.downloadUrl && (
                      <a
                        href={currentTrack.downloadUrl}
                        download
                        className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-brass text-canvas text-xs font-semibold hover:bg-brass-hover transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download MP3
                      </a>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-line space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-ink">Personal Rehearsal Notes</h4>
                    <p className="text-xs text-ink-muted mt-0.5">Saved locally for this track</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-xs text-ink-muted">Song Key</span>
                      <input
                        type="text"
                        placeholder="e.g. G Major"
                        value={trackNote?.keySignature ?? ''}
                        onChange={(e) => handleNoteChange({keySignature: e.target.value})}
                        className="w-full px-3 py-2 rounded-md bg-canvas border border-line text-sm text-ink placeholder:text-ink-dim focus:border-brass focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-ink-muted">Tempo (BPM)</span>
                      <input
                        type="text"
                        placeholder="e.g. 72"
                        value={trackNote?.bpm ?? ''}
                        onChange={(e) => handleNoteChange({bpm: e.target.value})}
                        className="w-full px-3 py-2 rounded-md bg-canvas border border-line text-sm font-mono tabular-nums text-ink placeholder:text-ink-dim focus:border-brass focus:outline-none"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs text-ink-muted">Lyrics, chords, or cues</span>
                    <textarea
                      rows={6}
                      placeholder="Jot down vocal harmonies, modulation cues, or arrangement notes..."
                      value={trackNote?.notes ?? ''}
                      onChange={(e) => handleNoteChange({notes: e.target.value})}
                      className="w-full px-3 py-2.5 rounded-md bg-canvas border border-line text-sm text-ink placeholder:text-ink-dim focus:border-brass focus:outline-none resize-y leading-relaxed"
                    />
                  </label>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'queue' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListMusic className="w-4 h-4 text-ink-muted" />
                <h3 className="text-sm font-semibold text-ink">Up Next</h3>
              </div>
              {queueTracks.length > 0 && (
                <button
                  onClick={onClearQueue}
                  className="text-xs text-ink-muted hover:text-ink transition-colors"
                >
                  Clear queue
                </button>
              )}
            </div>

            {queueTracks.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-muted">
                Queue is empty. Add tracks from the catalog or start playing a playlist.
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {queueTracks.map((track, index) => {
                  const active = currentTrack?.id === track.id;
                  return (
                    <li
                      key={`${track.id}-${index}`}
                      className={`group flex items-center gap-3 py-2.5 ${active ? 'text-brass' : ''}`}
                    >
                      <button
                        onClick={() => onPlayTrack(track)}
                        className="relative shrink-0 rounded-md overflow-hidden"
                        aria-label={`Play ${track.title}`}
                      >
                        <TrackArtwork track={track} className="w-10 h-10 rounded-md" />
                        <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-3.5 h-3.5 fill-white text-white" />
                        </span>
                      </button>
                      <button
                        onClick={() => onPlayTrack(track)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className={`text-sm font-medium truncate ${active ? 'text-brass' : 'text-ink'}`}>
                          {track.title}
                        </div>
                        <div className="text-xs text-ink-muted truncate">{track.artist}</div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0 opacity-70 group-hover:opacity-100">
                        <button
                          onClick={() => onMoveQueueItem(index, index - 1)}
                          disabled={index === 0}
                          className="p-1 text-ink-muted hover:text-ink disabled:opacity-30"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onMoveQueueItem(index, index + 1)}
                          disabled={index === queueTracks.length - 1}
                          className="p-1 text-ink-muted hover:text-ink disabled:opacity-30"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onRemoveQueueItem(track.id)}
                          className="p-1 text-ink-muted hover:text-ink"
                          aria-label="Remove from queue"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
