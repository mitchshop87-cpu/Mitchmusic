import {useEffect, useRef, useState} from 'react';
import {audioEngine} from '../audio/audioEngine';

interface SpectrumVisualizerProps {
  isPlaying: boolean;
  height?: number;
  compact?: boolean;
}

const BAR_COUNT = 32;

export function SpectrumVisualizer({isPlaying, height = 104, compact = false}: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peaksRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const [rmsDb, setRmsDb] = useState<number>(-60);

  useEffect(() => {
    let rafId = 0;
    let lastDbUpdate = 0;

    const draw = (timestamp: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      const h = Math.max(40, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== h * dpr) {
        canvas.width = width * dpr;
        canvas.height = h * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);

      // Subtle reference lines
      if (!compact) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 3; i++) {
          const y = Math.round((h / 4) * i) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      }

      const data = audioEngine.getFrequencyData();
      const gap = compact ? 2 : 3;
      const barWidth = (width - gap * (BAR_COUNT - 1)) / BAR_COUNT;

      for (let i = 0; i < BAR_COUNT; i++) {
        let normalized = 0;
        if (data && isPlaying) {
          // Logarithmic bin grouping for balanced musical display
          const ratio = i / BAR_COUNT;
          const start = Math.floor(Math.pow(ratio, 1.4) * (data.length * 0.72));
          const end = Math.max(start + 1, Math.floor(Math.pow((i + 1) / BAR_COUNT, 1.4) * (data.length * 0.72)));
          let sum = 0;
          let count = 0;
          for (let b = start; b < end && b < data.length; b++) {
            sum += data[b];
            count++;
          }
          normalized = count > 0 ? sum / count / 255 : 0;
        } else {
          // Quiet ambient decay when paused
          peaksRef.current[i] = Math.max(0, peaksRef.current[i] - 0.02);
        }

        if (normalized > peaksRef.current[i]) {
          peaksRef.current[i] = normalized;
        } else {
          peaksRef.current[i] = Math.max(normalized, peaksRef.current[i] - 0.009);
        }

        const barHeight = Math.max(2, normalized * (h - 8));
        const x = i * (barWidth + gap);
        const y = h - barHeight;

        const gradient = ctx.createLinearGradient(0, y, 0, h);
        if (isPlaying && normalized > 0.04) {
          gradient.addColorStop(0, '#f0bf73');
          gradient.addColorStop(0.55, '#d99b43');
          gradient.addColorStop(1, 'rgba(217, 155, 67, 0.35)');
        } else {
          gradient.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
          gradient.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
        }

        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, barWidth, barHeight);

        // Peak hold cap
        const peakY = h - Math.max(3, peaksRef.current[i] * (h - 8)) - 2;
        if (peaksRef.current[i] > 0.03) {
          ctx.fillStyle = '#f3f1ed';
          ctx.globalAlpha = 0.75;
          ctx.fillRect(x, peakY, barWidth, 2);
          ctx.globalAlpha = 1;
        }
      }

      if (!compact && timestamp - lastDbUpdate > 140) {
        setRmsDb(isPlaying ? audioEngine.getRmsDb() : -60);
        lastDbUpdate = timestamp;
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, compact]);

  return (
    <div className="w-full">
      {!compact && (
        <div className="flex items-center justify-between mb-2 text-xs text-ink-muted">
          <span>Output spectrum</span>
          <span className="font-mono tabular-nums text-ink">
            {rmsDb <= -59 ? '-∞ dB' : `${rmsDb.toFixed(1)} dB RMS`}
          </span>
        </div>
      )}
      <div
        className={`w-full overflow-hidden rounded-md ${compact ? '' : 'bg-canvas border border-line p-2.5'}`}
        style={{height}}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
    </div>
  );
}
