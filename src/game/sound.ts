// Lightweight Web Audio API retro chiptune sound effect synthesizer

const MUTE_KEY = 'startup_ichidaiki_mute_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'square', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  click() {
    this.tone(580, 0.045, 'square', 0.05);
  }

  confirm() {
    this.tone(523, 0.06, 'square', 0.06, 0);
    this.tone(784, 0.09, 'square', 0.06, 0.05);
  }

  coin() {
    this.tone(988, 0.07, 'square', 0.06, 0);
    this.tone(1318, 0.16, 'square', 0.07, 0.065);
  }

  release() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => this.tone(n, 0.12, 'triangle', 0.09, idx * 0.075));
  }

  alert() {
    this.tone(440, 0.08, 'sawtooth', 0.05, 0);
    this.tone(554, 0.11, 'sawtooth', 0.05, 0.09);
  }

  fanfare() {
    const notes = [523, 659, 784, 659, 1046];
    const delays = [0, 0.09, 0.18, 0.27, 0.36];
    notes.forEach((n, idx) => this.tone(n, 0.18, 'square', 0.07, delays[idx]));
  }

  gameover() {
    const notes = [392, 349, 311, 261];
    notes.forEach((n, idx) => this.tone(n, 0.22, 'sawtooth', 0.06, idx * 0.16));
  }
}

export const sound = new SoundEngine();
