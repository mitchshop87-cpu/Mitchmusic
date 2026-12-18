import type {AudioSettings} from '../types';
import {EQ_BANDS} from './presets';

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private attachedElement: HTMLAudioElement | null = null;
  private filters: BiquadFilterNode[] = [];
  private compressor: DynamicsCompressorNode | null = null;
  private panner: StereoPannerNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;
  private initialized = false;

  public attach(audioEl: HTMLAudioElement, settings: AudioSettings): void {
    if (this.initialized && this.attachedElement === audioEl) {
      this.applySettings(settings);
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.attachedElement = audioEl;
      this.sourceNode = this.ctx.createMediaElementSource(audioEl);

      this.filters = EQ_BANDS.map((band, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        if (idx === 0) {
          filter.type = 'lowshelf';
        } else if (idx === EQ_BANDS.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
          filter.Q.value = 1.1;
        }
        filter.frequency.value = band.freq;
        filter.gain.value = settings.eqEnabled ? (settings.eqGains[idx] ?? 0) : 0;
        return filter;
      });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.knee.value = 18;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.18;

      this.panner = this.ctx.createStereoPanner();
      this.masterGain = this.ctx.createGain();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

      // Chain: source -> filters[0..9] -> compressor -> panner -> gain -> analyser -> destination
      let prev: AudioNode = this.sourceNode;
      for (const filter of this.filters) {
        prev.connect(filter);
        prev = filter;
      }
      prev.connect(this.compressor);
      this.compressor.connect(this.panner);
      this.panner.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.initialized = true;
      this.applySettings(settings);
    } catch {
      // If attaching fails (e.g. strict browser policy), HTMLAudioElement still plays directly.
    }
  }

  public async resume(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume rejection
      }
    }
  }

  public applySettings(settings: AudioSettings): void {
    if (this.attachedElement) {
      this.attachedElement.playbackRate = Math.max(0.5, Math.min(2, settings.playbackRate));
      const el = this.attachedElement as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in el) el.preservesPitch = settings.preservePitch;
      if ('mozPreservesPitch' in el) el.mozPreservesPitch = settings.preservePitch;
      if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = settings.preservePitch;
    }

    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    this.filters.forEach((filter, idx) => {
      const targetGain = settings.eqEnabled ? (settings.eqGains[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(Math.max(-12, Math.min(12, targetGain)), now, 0.025);
    });

    if (this.compressor) {
      this.compressor.threshold.setTargetAtTime(
        settings.compressorEnabled ? settings.compressorThreshold : 0,
        now,
        0.04
      );
      this.compressor.ratio.setTargetAtTime(
        settings.compressorEnabled ? settings.compressorRatio : 1,
        now,
        0.04
      );
    }

    if (this.panner) {
      this.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, settings.pan)), now, 0.025);
    }

    if (this.masterGain) {
      const targetVolume = settings.muted ? 0 : Math.max(0, Math.min(1, settings.volume));
      this.masterGain.gain.setTargetAtTime(targetVolume, now, 0.02);
    }
  }

  public getFrequencyData(): Uint8Array<ArrayBuffer> | null {
    if (!this.analyser || !this.freqData) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  public getRmsDb(): number {
    if (!this.analyser || !this.timeData) return -60;
    this.analyser.getByteTimeDomainData(this.timeData);
    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const sample = (this.timeData[i] - 128) / 128;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / this.timeData.length);
    if (rms < 0.001) return -60;
    return Math.max(-60, Math.min(0, 20 * Math.log10(rms)));
  }

  public isReady(): boolean {
    return this.initialized;
  }
}

export const audioEngine = new StudioAudioEngine();
