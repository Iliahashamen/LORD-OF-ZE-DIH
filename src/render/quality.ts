export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityPreset {
  id: QualityLevel;
  dprCap: number;
  shadows: boolean;
  shadowMap: number;
  bloom: boolean;
  bloomStrength: number;
  waterSegments: number;
  propBudget: number;
  treeBudget: number;
  squadCap: number;
  particles: number;
  sway: number;
  fog: number;
  anisotropy: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    id: 'low',
    dprCap: 1,
    shadows: false,
    shadowMap: 512,
    bloom: false,
    bloomStrength: 0,
    waterSegments: 24,
    propBudget: 90,
    treeBudget: 280,
    squadCap: 8,
    particles: 48,
    sway: 0.02,
    fog: 0.009,
    anisotropy: 1,
  },
  medium: {
    id: 'medium',
    dprCap: 1.25,
    shadows: true,
    shadowMap: 1024,
    bloom: true,
    bloomStrength: 0.18,
    waterSegments: 40,
    propBudget: 220,
    treeBudget: 720,
    squadCap: 12,
    particles: 140,
    sway: 0.045,
    fog: 0.0072,
    anisotropy: 4,
  },
  high: {
    id: 'high',
    dprCap: 1.5,
    shadows: true,
    shadowMap: 2048,
    bloom: true,
    bloomStrength: 0.26,
    waterSegments: 56,
    propBudget: 360,
    treeBudget: 1100,
    squadCap: 15,
    particles: 220,
    sway: 0.055,
    fog: 0.0064,
    anisotropy: 8,
  },
};

export interface PerfSample {
  fps: number;
  quality: QualityLevel;
  adaptive: boolean;
  units: number;
}

export class QualityController {
  level: QualityLevel = 'medium';
  adaptive = true;
  fps = 60;
  units = 0;
  private frames = 0;
  private elapsed = 0;
  private lowFor = 0;
  private highFor = 0;
  onChange: ((level: QualityLevel) => void) | null = null;

  setLevel(level: QualityLevel): void {
    this.level = level;
    this.lowFor = 0;
    this.highFor = 0;
  }

  setAdaptive(on: boolean): void {
    this.adaptive = on;
  }

  preset(): QualityPreset {
    return QUALITY_PRESETS[this.level];
  }

  sample(): PerfSample {
    return { fps: this.fps, quality: this.level, adaptive: this.adaptive, units: this.units };
  }

  tick(dt: number, units: number): QualityLevel | null {
    this.units = units;
    this.frames += 1;
    this.elapsed += dt;
    if (this.elapsed < 0.5) return null;
    this.fps = this.frames / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    if (!this.adaptive) return null;
    if (this.fps < 48) {
      this.lowFor += 0.5;
      this.highFor = 0;
    } else if (this.fps > 57) {
      this.highFor += 0.5;
      this.lowFor = 0;
    } else {
      this.lowFor = 0;
      this.highFor = 0;
    }
    if (this.lowFor >= 1.5) {
      const next = this.level === 'high' ? 'medium' : this.level === 'medium' ? 'low' : null;
      this.lowFor = 0;
      if (next) {
        this.level = next;
        this.onChange?.(next);
        return next;
      }
    }
    return null;
  }
}

export interface QualityApi {
  getQuality: () => QualityLevel;
  setQuality: (level: QualityLevel) => void;
  setAdaptive: (on: boolean) => void;
  getPerf: () => PerfSample;
  presets: typeof QUALITY_PRESETS;
}

declare global {
  interface Window {
    lozdQuality?: QualityApi;
  }
}

export function exposeQualityApi(api: QualityApi): void {
  window.lozdQuality = api;
}
