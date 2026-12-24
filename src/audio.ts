import type { WeaponId } from './core/catalog';
import { Rng } from './core/rng';

type Wave = OscillatorType;

/** Efeitos e trilha gerados na hora pela Web Audio API: nenhum arquivo de som. */
class GameAudio {
  muted = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private nextNote = 0;
  private step = 0;
  private song: { bpm: number; riff: number[]; root: number } | null = null;

  /** Navegadores só liberam som depois de um toque ou tecla. */
  unlock(): void {
    if (!this.ctx) {
      if (!('AudioContext' in window)) return;
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      const limiter = this.ctx.createDynamicsCompressor();
      this.master.connect(limiter).connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = 0.32;
      this.music.connect(this.master);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      const rng = new Rng(4);
      for (let i = 0; i < data.length; i++) data[i] = rng.next() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  private tone(wave: Wave, from: number, to: number, time: number, volume: number, delay = 0, out: AudioNode = this.master): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + time);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + time);
  }

  private burst(cutoff: number, time: number, volume: number, delay = 0, type: BiquadFilterType = 'lowpass', out: AudioNode = this.master): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.setValueAtTime(cutoff, t);
    if (type === 'lowpass') filter.frequency.exponentialRampToValueAtTime(120, t + time);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + time);
    src.connect(filter).connect(gain).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + time);
  }

  shoot(weapon: WeaponId): void {
    switch (weapon) {
      case 'pistol': this.burst(3800, 0.13, 0.4); this.tone('square', 320, 70, 0.09, 0.14); break;
      case 'shotgun': this.burst(2600, 0.32, 0.7); this.tone('triangle', 180, 40, 0.2, 0.4); this.burst(5000, 0.05, 0.14, 0.27, 'highpass'); break;
      case 'chaingun': this.burst(3200, 0.08, 0.3); this.tone('square', 240, 80, 0.05, 0.08); break;
      case 'plasma': this.tone('sawtooth', 1300, 260, 0.13, 0.12); this.tone('sine', 700, 180, 0.13, 0.14); break;
      case 'rocket': this.burst(1500, 0.45, 0.55); this.tone('sawtooth', 130, 50, 0.32, 0.2); break;
      case 'cannon': this.tone('sawtooth', 520, 60, 0.22, 0.2); this.burst(1800, 0.2, 0.34); break;
    }
  }

  jump(): void { this.tone('triangle', 170, 340, 0.13, 0.22); }
  duck(): void { this.burst(1300, 0.24, 0.2); }
  turn(): void { this.burst(2300, 0.12, 0.14, 0, 'highpass'); }
  soul(): void { this.tone('square', 880, 1320, 0.07, 0.07); this.tone('square', 1320, 1760, 0.09, 0.06, 0.06); }
  pain(): void { this.tone('sawtooth', 260, 150, 0.09, 0.12); }
  fireball(): void { this.burst(1000, 0.34, 0.26); this.tone('sawtooth', 200, 420, 0.24, 0.06); }
  weapon(): void { [330, 440, 660].forEach((f, i) => this.tone('square', f, f, 0.11, 0.13, i * 0.08)); }
  click(): void { this.tone('square', 220, 160, 0.06, 0.15); }

  kill(): void { this.tone('sawtooth', 230, 45, 0.38, 0.24); this.burst(900, 0.28, 0.4); }
  growl(): void { this.tone('sawtooth', 92, 44, 0.75, 0.36); this.tone('square', 67, 38, 0.75, 0.2, 0.05); this.burst(480, 0.6, 0.3); }
  stumble(): void { this.burst(700, 0.22, 0.7); this.tone('triangle', 140, 45, 0.2, 0.5); this.growl(); }
  caught(): void { this.growl(); this.tone('sawtooth', 400, 60, 0.9, 0.24, 0.1); this.burst(1400, 0.8, 0.5, 0.15); }
  bossDead(): void { for (let i = 0; i < 6; i++) this.burst(1400, 0.5, 0.6, i * 0.2); this.tone('sawtooth', 180, 28, 1.5, 0.36); }
  win(): void { [262, 330, 392, 523].forEach((f, i) => this.tone('square', f, f, 0.24, 0.13, i * 0.13)); }

  /** Riff em semicolcheias; a semente muda a música de cada fase. */
  play(seed: number, bpm: number): void {
    const rng = new Rng(seed * 31 + 5);
    const scale = [0, 0, 0, 1, 3, 5, 6, 7, 8, 10];
    const cell = Array.from({ length: 8 }, (_, i) => (i % 2 === 0 && rng.next() < 0.7 ? 0 : rng.next() < 0.18 ? -1 : rng.pick(scale)));
    const tail = Array.from({ length: 8 }, () => rng.pick(scale));
    this.song = { bpm, root: 41.2 * 2 ** (rng.int(0, 4) / 12), riff: [...cell, ...cell, ...cell, ...tail] };
    this.step = 0;
    this.nextNote = 0;
    if (!this.timer) this.timer = window.setInterval(() => this.schedule(), 60);
  }

  stop(): void {
    this.song = null;
  }

  private schedule(): void {
    if (!this.ctx || !this.song || this.ctx.state !== 'running' || document.hidden) return;
    const now = this.ctx.currentTime;
    if (this.nextNote < now) this.nextNote = now + 0.05;
    const sixteenth = 60 / this.song.bpm / 4;
    while (this.nextNote < now + 0.2) {
      const delay = this.nextNote - now, { riff, root } = this.song, i = this.step % riff.length;
      const bar = Math.floor(this.step / riff.length) % 4;
      const note = riff[i];
      if (note >= 0) {
        const f = root * 2 ** ((note + (bar === 3 ? 3 : 0)) / 12);
        this.tone('sawtooth', f * 2, f * 2, sixteenth * 1.5, 0.3, delay, this.music);
        this.tone('square', f * 3, f * 3, sixteenth * 1.2, 0.1, delay, this.music);
        this.tone('triangle', f, f, sixteenth * 1.6, 0.42, delay, this.music);
      }
      if (i % 8 === 0) this.tone('sine', 130, 40, 0.13, 0.95, delay, this.music);
      if (i % 8 === 4) this.burst(2600, 0.13, 0.5, delay, 'lowpass', this.music);
      if (i % 2 === 0) this.burst(7000, 0.03, 0.14, delay, 'highpass', this.music);
      this.step++;
      this.nextNote += sixteenth;
    }
  }
}

export const audio = new GameAudio();
