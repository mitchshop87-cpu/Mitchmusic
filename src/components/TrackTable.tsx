import {Download, Heart, ListPlus, MoreHorizontal, Pause, Play, Plus, Trash2} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {formatRelativeDate} from '../audio/presets';
import type {Playlist, Track} from '../types';
import {TrackArtwork} from './TrackArtwork';

interface TrackTableProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  favoriteIds: Set<string>;
  playlists: Playlist[];
  onPlayTrack: (track: Track, list: Track[]) => void;
  onTogglePlay: () => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylistWithTrack: (trackId: string) => void;
  onRemoveFromContext?: (trackId: string) => void;
  removeContextLabel?: string;
  emptyMessage?: string;
  compact?: boolean;
}

export function TrackTable({
  tracks,
  currentTrackId,
  isPlaying,
  favoriteIds,
  playlists,
  onPlayTrack,
  onTogglePlay,
  onToggleFavorite,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveFromContext,
  removeContextLabel = 'Remove',
  emptyMessage = 'No tracks match your current filter.',
  compact = false,
}: TrackTableProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [openMenuId]);

  if (tracks.length === 0) {
    return (
      <div className="py-16 text-center rounded-lg border border-line bg-surface/50 px-6">
        <p className="text-sm text-ink-muted">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-left min-w-[600px]">
        <thead>
          <tr className="border-b border-line text-xs text-ink-dim font-medium">
            <th className="py-2.5 pl-3 pr-2 w-11 text-right">#</th>
            <th className="py-2.5 px-3">Title</th>
            {!compact && <th className="py-2.5 px-3 hidden md:table-cell">Collection</th>}
            <th className="py-2.5 px-3 hidden sm:table-cell w-32">Released</th>
            <th className="py-2.5 pl-2 pr-3 w-36 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {tracks.map((track, idx) => {
            const isCurrent = currentTrackId === track.id;
            const isFav = favoriteIds.has(track.id);
            const menuOpen = openMenuId === track.id;
            const collectionText = track.series || track.categoryNames.filter((n) => n !== 'Music')[0] || (track.isLocal ? 'Local File' : 'Single');

            return (
              <tr
                key={track.id}
                className={`group transition-colors ${
                  isCurrent ? 'bg-brass-soft/45' : 'hover:bg-surface-raised/70'
                }`}
              >
                {/* Index / Play toggle */}
                <td className="py-2.5 pl-3 pr-2 text-right align-middle">
                  <button
                    onClick={() => (isCurrent ? onTogglePlay() : onPlayTrack(track, tracks))}
                    aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                    className="w-7 h-7 ml-auto flex items-center justify-center rounded-md text-ink-muted hover:text-brass transition-colors"
                  >
                    {isCurrent && isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-brass text-brass" />
                    ) : (
                      <>
                        <span className={`font-mono tabular-nums text-xs group-hover:hidden ${isCurrent ? 'text-brass' : ''}`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <Play className="w-3.5 h-3.5 fill-current hidden group-hover:block text-ink" />
                      </>
                    )}
                  </button>
                </td>

                {/* Artwork + Title/Artist */}
                <td className="py-2.5 px-3 align-middle">
                  <button
                    onClick={() => (isCurrent ? onTogglePlay() : onPlayTrack(track, tracks))}
                    className="flex items-center gap-3 min-w-0 w-full text-left"
                  >
                    <TrackArtwork track={track} className="w-10 h-10 rounded-md" />
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-medium truncate ${isCurrent ? 'text-brass' : 'text-ink'}`}>
                        {track.title}
                      </div>
                      <div className="text-xs text-ink-muted truncate mt-0.5">
                        {track.artist}
                      </div>
                    </div>
                  </button>
                </td>

                {/* Collection */}
                {!compact && (
                  <td className="py-2.5 px-3 hidden md:table-cell align-middle">
                    <span className="text-xs text-ink-muted truncate block max-w-[210px]">
                      {collectionText}
                      {track.streamStatus === 'offline' && (
                        <span className="text-ink-dim"> · External link unavailable</span>
                      )}
                    </span>
                  </td>
                )}

                {/* Date */}
                <td className="py-2.5 px-3 hidden sm:table-cell align-middle">
                  <span className="font-mono tabular-nums text-xs text-ink-dim whitespace-nowrap">
                    {formatRelativeDate(track.publishedAt)}
                  </span>
                </td>

                {/* Actions */}
                <td className="py-2.5 pl-2 pr-3 align-middle text-right">
                  <div className="inline-flex items-center justify-end gap-1 relative">
                    <button
                      onClick={() => onToggleFavorite(track.id)}
                      aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
                      className={`p-1.5 rounded-md transition-colors ${
                        isFav ? 'text-brass' : 'text-ink-dim hover:text-ink'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      onClick={() => onAddToQueue(track)}
                      title="Add to queue"
                      aria-label={`Add ${track.title} to queue`}
                      className="p-1.5 rounded-md text-ink-dim hover:text-ink transition-colors"
                    >
                      <ListPlus className="w-4 h-4" />
                    </button>

                    <div className="relative" ref={menuOpen ? menuRef : undefined}>
                      <button
                        onClick={() => setOpenMenuId(menuOpen ? null : track.id)}
                        aria-label="More options"
                        className="p-1.5 rounded-md text-ink-dim hover:text-ink transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {menuOpen && (
                        <div className="absolute right-0 mt-1.5 w-52 rounded-lg bg-surface-raised border border-line-strong shadow-xl py-1.5 z-50 text-left">
                          <div className="px-3 py-1 text-[11px] font-medium text-ink-dim">
                            Add to playlist
                          </div>
                          {playlists.map((pl) => (
                            <button
                              key={pl.id}
                              onClick={() => {
                                onAddToPlaylist(pl.id, track.id);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-1.5 text-xs text-ink hover:bg-surface-hover text-left truncate transition-colors"
                            >
                              {pl.name}
                            </button>
                          ))}
                          <button
                            onClick={() => {
                              onCreatePlaylistWithTrack(track.id);
                              setOpenMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-brass hover:bg-surface-hover text-left transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            New playlist
                          </button>

                          {track.downloadUrl && !track.isLocal && (
                            <a
                              href={track.downloadUrl}
                              download
                              onClick={() => setOpenMenuId(null)}
                              className="w-full flex items-center gap-2 px-3 py-1.5 mt-1 border-t border-line pt-2 text-xs text-ink hover:bg-surface-hover transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download MP3
                            </a>
                          )}

                          {onRemoveFromContext && (
                            <button
                              onClick={() => {
                                onRemoveFromContext(track.id);
                                setOpenMenuId(null);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-1.5 mt-1 border-t border-line pt-2 text-xs text-amber-300 hover:bg-surface-hover transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {removeContextLabel}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
