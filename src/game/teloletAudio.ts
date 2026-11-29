export interface TeloletPreset {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  notes: Array<{ freq: number; dur: number; gap?: number }>;
}

// 6 iconic procedural Indonesian Bus Telolet Basuri melodies
export const TELOLET_PRESETS: TeloletPreset[] = [
  {
    id: 'basuri_v3',
    name: 'Basuri V3 Viral',
    shortLabel: 'Basuri V3',
    color: '#ef4444',
    notes: [
      { freq: 523.25, dur: 0.14 },
      { freq: 587.33, dur: 0.14 },
      { freq: 659.25, dur: 0.22 },
      { freq: 523.25, dur: 0.12 },
      { freq: 659.25, dur: 0.16 },
      { freq: 783.99, dur: 0.28 },
      { freq: 659.25, dur: 0.14 },
      { freq: 587.33, dur: 0.14 },
      { freq: 523.25, dur: 0.34 },
    ],
  },
  {
    id: 'alzifa',
    name: 'Alzifa X3 Pianika',
    shortLabel: 'Alzifa X3',
    color: '#f59e0b',
    notes: [
      { freq: 659.25, dur: 0.13 },
      { freq: 659.25, dur: 0.13 },
      { freq: 783.99, dur: 0.2 },
      { freq: 659.25, dur: 0.13 },
      { freq: 880.0, dur: 0.22 },
      { freq: 783.99, dur: 0.16 },
      { freq: 659.25, dur: 0.15 },
      { freq: 587.33, dur: 0.15 },
      { freq: 659.25, dur: 0.32 },
    ],
  },
  {
    id: 'banyumas',
    name: 'Cingciripit Banyumas',
    shortLabel: 'Banyumas',
    color: '#10b981',
    notes: [
      { freq: 440.0, dur: 0.15 },
      { freq: 523.25, dur: 0.15 },
      { freq: 587.33, dur: 0.15 },
      { freq: 659.25, dur: 0.24 },
      { freq: 587.33, dur: 0.14 },
      { freq: 523.25, dur: 0.14 },
      { freq: 440.0, dur: 0.18 },
      { freq: 523.25, dur: 0.3 },
    ],
  },
  {
    id: 'pinguin',
    name: 'Pinguin Ceria',
    shortLabel: 'Pinguin',
    color: '#06b6d4',
    notes: [
      { freq: 587.33, dur: 0.12 },
      { freq: 739.99, dur: 0.12 },
      { freq: 880.0, dur: 0.18 },
      { freq: 739.99, dur: 0.12 },
      { freq: 880.0, dur: 0.12 },
      { freq: 987.77, dur: 0.28 },
      { freq: 880.0, dur: 0.14 },
      { freq: 739.99, dur: 0.26 },
    ],
  },
  {
    id: 'konvoi',
    name: 'Klakson Konvoi',
    shortLabel: 'Konvoi',
    color: '#8b5cf6',
    notes: [
      { freq: 493.88, dur: 0.18 },
      { freq: 493.88, dur: 0.12 },
      { freq: 659.25, dur: 0.24 },
      { freq: 493.88, dur: 0.12 },
      { freq: 659.25, dur: 0.38 },
    ],
  },
  {
    id: 'klakson_bus',
    name: 'Klakson Angin Klasik',
    shortLabel: 'Tin-Tin!',
    color: '#ec4899',
    notes: [
      { freq: 392.0, dur: 0.22 },
      { freq: 392.0, dur: 0.12, gap: 0.08 },
      { freq: 493.88, dur: 0.36 },
    ],
  },
];

export class TeloletAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private activeHornUntil = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateEngineHum(speedKmh: number, isDriving: boolean, isPaused: boolean): void {
    if (this.muted || isPaused || !this.ctx || this.ctx.state !== 'running') {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }

    if (!this.engineOsc || !this.engineGain) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 54;
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      gain.gain.value = 0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.engineOsc = osc;
      this.engineGain = gain;
    }

    const now = this.ctx.currentTime;
    const baseFreq = isDriving ? 50 + Math.min(85, Math.abs(speedKmh) * 0.95) : 44;
    const targetGain = isDriving ? 0.028 + Math.min(0.032, Math.abs(speedKmh) * 0.0004) : 0.008;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.1);
  }

  public playTelolet(presetId: string, volumeScale = 1): number {
    const preset = TELOLET_PRESETS.find((p) => p.id === presetId) ?? TELOLET_PRESETS[0];
    const ctx = this.ensureContext();
    let totalDur = 0;
    for (const n of preset.notes) {
      totalDur += n.dur + (n.gap ?? 0.035);
    }
    this.activeHornUntil = performance.now() + totalDur * 1000;

    if (!ctx) return totalDur;

    let t = ctx.currentTime + 0.01;
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.22 * Math.max(0.15, Math.min(1, volumeScale));
    masterGain.connect(ctx.destination);

    for (const note of preset.notes) {
      // Air horn brassy timbre: detuned pair of sawtooth + square oscillators through bandpass
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const noteGain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(note.freq, t);
      osc2.frequency.setValueAtTime(note.freq * 1.006, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);
      filter.Q.value = 2.4;

      noteGain.gain.setValueAtTime(0.001, t);
      noteGain.gain.linearRampToValueAtTime(0.95, t + 0.018);
      noteGain.gain.setValueAtTime(0.85, t + Math.max(0.025, note.dur - 0.03));
      noteGain.gain.exponentialRampToValueAtTime(0.001, t + note.dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(masterGain);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + note.dur + 0.02);
      osc2.stop(t + note.dur + 0.02);

      t += note.dur + (note.gap ?? 0.035);
    }

    return totalDur;
  }

  public playCoinChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [784, 1046.5, 1318.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.06 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.2);
    });
  }

  public playRadioBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.setValueAtTime(1120, now + 0.05);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public isHornPlaying(): boolean {
    return performance.now() < this.activeHornUntil;
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
    } catch {
      // ignore
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
  }
}
