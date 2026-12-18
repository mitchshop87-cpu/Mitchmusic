import {Download, ExternalLink, FolderUp, RefreshCw, Upload} from 'lucide-react';
import {useRef} from 'react';
import {formatSyncTimestamp} from '../audio/presets';
import type {Playlist, SyncStatus, Track} from '../types';

interface SyncHubViewProps {
  syncStatus: SyncStatus;
  autoSyncMinutes: number;
  onChangeAutoSync: (mins: number) => void;
  onSyncNow: () => void;
  tracks: Track[];
  localTracks: Track[];
  onImportLocalFiles: (files: FileList) => void;
  playlists: Playlist[];
  onExportLibrary: () => void;
  onImportLibrary: (file: File) => void;
  onFilterByCategory: (catId: number) => void;
}

export function SyncHubView({
  syncStatus,
  autoSyncMinutes,
  onChangeAutoSync,
  onSyncNow,
  tracks,
  localTracks,
  onImportLocalFiles,
  playlists,
  onExportLibrary,
  onImportLibrary,
  onFilterByCategory,
}: SyncHubViewProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const remoteCount = tracks.filter((t) => !t.isLocal).length;
  const maxCatCount = Math.max(1, ...syncStatus.categories.map((c) => c.count));

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
        <div>
          <p className="text-xs text-brass font-medium mb-1.5">Connected Source</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            mitchmusic.com.ng Sync Hub
          </h2>
          <p className="text-sm text-ink-muted mt-1.5 max-w-xl">
            Pulls live gospel releases, Praise Night sessions, medleys, and categories directly from the mitchmusic.com.ng catalog and streams them through the studio EQ graph.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="https://www.mitchmusic.com.ng"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 px-4 py-2 rounded-md border border-line text-sm text-ink-muted hover:text-ink hover:border-line-strong transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            Visit Site
          </a>
          <button
            onClick={onSyncNow}
            disabled={syncStatus.isSyncing}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-brass text-canvas text-sm font-semibold hover:bg-brass-hover transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
            {syncStatus.isSyncing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>

      {/* Sync Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="text-xs text-ink-muted">Live Streamable</div>
          <div className="font-mono tabular-nums text-2xl font-medium text-ink mt-1.5">
            {syncStatus.playableTracks || remoteCount}
          </div>
          <div className="text-xs text-ink-dim mt-1">
            Of {remoteCount} posts with audio links
          </div>
        </div>
        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="text-xs text-ink-muted">Categories Synced</div>
          <div className="font-mono tabular-nums text-2xl font-medium text-ink mt-1.5">
            {syncStatus.categories.length}
          </div>
          <div className="text-xs text-ink-dim mt-1">{syncStatus.pagesFetched} API pages indexed</div>
        </div>
        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="text-xs text-ink-muted">Last Synced</div>
          <div className="font-mono tabular-nums text-xl font-medium text-ink mt-2">
            {formatSyncTimestamp(syncStatus.syncedAt)}
          </div>
          <div className="text-xs text-ink-dim mt-1">
            {syncStatus.newTracksAdded > 0
              ? `${syncStatus.newTracksAdded} new release${syncStatus.newTracksAdded === 1 ? '' : 's'} found`
              : 'Up to date'}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="text-xs text-ink-muted">Local Studio Files</div>
          <div className="font-mono tabular-nums text-2xl font-medium text-ink mt-1.5">
            {localTracks.length}
          </div>
          <div className="text-xs text-ink-dim mt-1">{playlists.length} saved playlists</div>
        </div>
      </div>

      {syncStatus.error && (
        <div className="p-4 rounded-lg bg-surface border border-amber-500/40 text-sm text-amber-200">
          {syncStatus.error}
        </div>
      )}

      {/* Auto-Sync & Categories Split */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Category Breakdown */}
        <div className="lg:col-span-3 p-5 rounded-lg bg-surface border border-line space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-ink">Synced Categories</h3>
            <span className="text-xs text-ink-muted">Click a category to browse</span>
          </div>
          {syncStatus.categories.length === 0 ? (
            <p className="text-sm text-ink-muted py-6">No categories loaded yet. Run Sync Now to fetch the catalog.</p>
          ) : (
            <div className="space-y-3">
              {syncStatus.categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => onFilterByCategory(cat.id)}
                  className="w-full text-left group"
                >
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="text-ink group-hover:text-brass transition-colors font-medium">
                      {cat.name}
                    </span>
                    <span className="font-mono tabular-nums text-xs text-ink-muted">
                      {cat.count} posts
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-canvas overflow-hidden">
                    <div
                      className="h-full bg-brass/80 group-hover:bg-brass transition-all"
                      style={{width: `${Math.max(4, (cat.count / maxCatCount) * 100)}%`}}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Auto-sync, Local Audio, Backup */}
        <div className="lg:col-span-2 space-y-5">
          <div className="p-5 rounded-lg bg-surface border border-line space-y-3">
            <h3 className="font-display text-base font-semibold text-ink">Auto-Sync Schedule</h3>
            <p className="text-xs text-ink-muted">
              Check mitchmusic.com.ng automatically while the app is open.
            </p>
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {[
                {mins: 0, label: 'Manual'},
                {mins: 15, label: '15 min'},
                {mins: 60, label: '1 hour'},
              ].map((opt) => (
                <button
                  key={opt.mins}
                  onClick={() => onChangeAutoSync(opt.mins)}
                  className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    autoSyncMinutes === opt.mins
                      ? 'bg-brass-soft text-brass border border-brass/40'
                      : 'bg-canvas text-ink-muted hover:text-ink border border-line'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-lg bg-surface border border-line space-y-3">
            <h3 className="font-display text-base font-semibold text-ink">Import Local Audio</h3>
            <p className="text-xs text-ink-muted">
              Load MP3, WAV, M4A, or OGG files from your device to audition with the 10-band EQ and A–B looper.
            </p>
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportLocalFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              onClick={() => audioInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-canvas border border-line hover:border-brass/60 text-sm font-medium text-ink transition-colors"
            >
              <FolderUp className="w-4 h-4 text-brass" />
              Choose Audio Files
            </button>
          </div>

          <div className="p-5 rounded-lg bg-surface border border-line space-y-3">
            <h3 className="font-display text-base font-semibold text-ink">Library Backup</h3>
            <p className="text-xs text-ink-muted">
              Export or restore your custom playlists, favorites, and rehearsal notes as JSON.
            </p>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportLibrary(file);
                  e.target.value = '';
                }
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onExportLibrary}
                className="flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-canvas border border-line hover:border-line-strong text-xs font-medium text-ink transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                onClick={() => backupInputRef.current?.click()}
                className="flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-canvas border border-line hover:border-line-strong text-xs font-medium text-ink transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Restore JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
