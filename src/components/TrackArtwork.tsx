import {useEffect, useState} from 'react';
import {FALLBACK_ARTWORK, getTrackArtwork} from '../audio/presets';
import type {Track} from '../types';

interface TrackArtworkProps {
  track: Track;
  className?: string;
  alt?: string;
}

export function TrackArtwork({track, className = 'w-11 h-11 rounded-md', alt}: TrackArtworkProps) {
  const initialSrc = getTrackArtwork(track);
  const fallbackSrc = FALLBACK_ARTWORK[track.artworkFallbackKey] || FALLBACK_ARTWORK.praise;
  const [src, setSrc] = useState(initialSrc);

  useEffect(() => {
    setSrc(getTrackArtwork(track));
  }, [track]);

  return (
    <div className={`relative overflow-hidden bg-surface-raised shrink-0 ${className}`}>
      <img
        src={src}
        alt={alt || `${track.title} by ${track.artist}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (src !== fallbackSrc) {
            setSrc(fallbackSrc);
          }
        }}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
