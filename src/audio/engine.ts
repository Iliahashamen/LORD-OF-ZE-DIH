import type { Settings } from '../save/storage';

type SfxName =
  | 'click'
  | 'place'
  | 'built'
  | 'train'
  | 'sword'
  | 'arrow'
  | 'level'
  | 'gold'
  | 'alert'
  | 'victory'
  | 'defeat';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private musicTimer = 0;
  private last: Partial<Record<SfxName, number>> = {};
  private settings: Settings;
  private unlocked = false;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  apply(settings: Settings): void {
    this.settings = settings;
    if (!this.master || !this.music || !this.sfx || !this.ctx) return;
    const mute = settings.mute ? 0 : 1;
    this.master.gain.setTargetAtTime(settings.master * mute, this.ctx.currentTime, 0.03);
    this.music.gain.setTargetAtTime(settings.music, this.ctx.currentTime, 0.03);
    this.sfx.gain.setTargetAtTime(settings.sfx, this.ctx.currentTime, 0.03);
  }

  unlock(): void {
    if (this.unlocked) {
      void this.ctx?.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.music = this.ctx.createGain();
    this.sfx = this.ctx.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.unlocked = true;
    this.apply(this.settings);
    void this.ctx.resume();
    this.startMusic();
  }

  play(name: SfxName, x?: number, listenerX?: number): void {
    if (!this.ctx || !this.sfx || this.settings.mute) return;
    const now = this.ctx.currentTime;
    const gap = name === 'gold' ? 0.45 : name === 'sword' || name === 'arrow' ? 0.08 : 0.04;
    if ((this.last[name] ?? 0) + gap > now) return;
    this.last[name] = now;
    let atten = 1;
    if (x !== undefined && listenerX !== undefined) {
      atten = Math.max(0.12, 1 - Math.abs(x - listenerX) / 90);
    }
    const tone = (freq: number, dur: number, type: OscillatorType, gain: number, slide = 0) => {
      if (!this.ctx || !this.sfx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gain * atten, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.sfx);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    };
    if (name === 'click') tone(520, 0.06, 'triangle', 0.05);
    else if (name === 'place') tone(180, 0.12, 'square', 0.04);
    else if (name === 'built') { tone(320, 0.18, 'triangle', 0.06); tone(480, 0.22, 'sine', 0.04); }
    else if (name === 'train') tone(260, 0.14, 'sawtooth', 0.035, 80);
    else if (name === 'sword') tone(140, 0.08, 'square', 0.03, -40);
    else if (name === 'arrow') tone(880, 0.07, 'triangle', 0.025, -300);
    else if (name === 'level') { tone(440, 0.2, 'sine', 0.06); tone(660, 0.28, 'sine', 0.05); }
    else if (name === 'gold') tone(740, 0.08, 'sine', 0.025);
    else if (name === 'alert') { tone(220, 0.25, 'sawtooth', 0.05); tone(180, 0.3, 'square', 0.03); }
    else if (name === 'victory') { tone(392, 0.25, 'triangle', 0.06); tone(523, 0.35, 'triangle', 0.05); tone(659, 0.45, 'sine', 0.05); }
    else if (name === 'defeat') { tone(196, 0.4, 'sine', 0.06, -40); tone(146, 0.5, 'triangle', 0.04); }
  }

  private startMusic(): void {
    if (!this.ctx) return;
    const step = () => {
      if (!this.ctx || !this.music) return;
      const now = this.ctx.currentTime;
      const notes = [196, 233, 262, 294, 262, 233, 220, 196];
      const freq = notes[this.musicTimer % notes.length];
      this.musicTimer += 1;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.035, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      osc.connect(g);
      g.connect(this.music);
      osc.start(now);
      osc.stop(now + 1.7);
      window.setTimeout(step, 1400);
    };
    step();
  }
}
