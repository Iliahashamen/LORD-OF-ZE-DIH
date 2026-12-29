export interface Listener2D {
  x: number;
  z: number;
}

export interface PositionalResult {
  gain: number;
  pan: number;
}

export interface PositionalConfig {
  refDistance: number;
  maxDistance: number;
  /** World units that map to full left/right pan. */
  panWidth: number;
}

export const DEFAULT_POSITIONAL: PositionalConfig = {
  refDistance: 28,
  maxDistance: 90,
  panWidth: 36,
};

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/**
 * Cheap 2D RTS attenuation on the XZ plane.
 * Distance 0 => gain 1. Distance >= maxDistance => gain 0.
 */
export function attenuate2D(
  sourceX: number,
  sourceZ: number,
  listener: Listener2D,
  config: PositionalConfig = DEFAULT_POSITIONAL,
): PositionalResult {
  const dx = sourceX - listener.x;
  const dz = sourceZ - listener.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= config.maxDistance) {
    return { gain: 0, pan: clamp(dx / config.panWidth, -1, 1) };
  }
  const ref = Math.max(0.001, config.refDistance);
  const gain = 1 / (1 + (dist / ref) * (dist / ref));
  const pan = clamp(dx / config.panWidth, -1, 1);
  return { gain, pan };
}

export function vary(base: number, spread: number, random: () => number = Math.random): number {
  if (spread <= 0) return base;
  const delta = (random() * 2 - 1) * spread;
  return base * (1 + delta);
}
