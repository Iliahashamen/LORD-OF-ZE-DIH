export const TILE_W = 64;
export const TILE_H = 32;

export function toIso(x: number, y: number): { x: number; y: number } {
  return { x: (x - y) * (TILE_W / 2), y: (x + y) * (TILE_H / 2) };
}

export function fromIso(sx: number, sy: number): { x: number; y: number } {
  return {
    x: sy / TILE_H + sx / TILE_W,
    y: sy / TILE_H - sx / TILE_W,
  };
}

export function facing8(dx: number, dy: number, fallback = 2): number {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallback;
  const dir = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return (dir + 8) % 8;
}
