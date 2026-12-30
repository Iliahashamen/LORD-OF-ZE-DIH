export interface Peasant {
  x: number;
  y: number;
  path: { x: number; y: number }[];
  leg: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

const PATHS: { x: number; y: number }[][] = [
  [{ x: 3.55, y: 7.5 }, { x: 5.65, y: 7.52 }, { x: 7.15, y: 6.72 }, { x: 7.32, y: 5.95 }],
  [{ x: 2.35, y: 8.55 }, { x: 3.45, y: 7.62 }, { x: 5.65, y: 7.52 }, { x: 7.15, y: 7.15 }],
  [{ x: 8.55, y: 8.85 }, { x: 8.35, y: 7.55 }, { x: 10.45, y: 6.95 }, { x: 11.12, y: 5.15 }, { x: 11.15, y: 4.05 }],
];

export function spawnPeasants(): Peasant[] {
  return PATHS.map((path, index) => ({
    x: path[0].x,
    y: path[0].y,
    path,
    leg: 0,
    dir: 1,
    speed: 0.38 + index * 0.06,
    phase: index * 0.7,
  }));
}

export function tickPeasants(peasants: Peasant[], dt: number): void {
  for (const peasant of peasants) {
    peasant.phase += dt;
    const nextIndex = peasant.leg + peasant.dir;
    const target = peasant.path[Math.max(0, Math.min(peasant.path.length - 1, nextIndex))];
    const dx = target.x - peasant.x;
    const dy = target.y - peasant.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.04) {
      peasant.leg = nextIndex;
      if (peasant.leg <= 0) peasant.dir = 1;
      if (peasant.leg >= peasant.path.length - 1) peasant.dir = -1;
      continue;
    }
    const step = Math.min(dist, peasant.speed * dt);
    peasant.x += (dx / dist) * step;
    peasant.y += (dy / dist) * step;
  }
}

export function peasantFacing(peasant: Peasant): 'n' | 'e' | 's' | 'w' {
  const nextIndex = peasant.leg + peasant.dir;
  const target = peasant.path[Math.max(0, Math.min(peasant.path.length - 1, nextIndex))];
  const dx = target.x - peasant.x;
  const dy = target.y - peasant.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? 'e' : 'w';
  return dy >= 0 ? 's' : 'n';
}

export function peasantFrame(peasant: Peasant, frames = 8): number {
  return Math.floor(peasant.phase * 10) % frames;
}

export const CHIMNEYS: { x: number; y: number; lift: number }[] = [
  { x: 1.15, y: 8.65, lift: 0.85 },
  { x: 10.3, y: 9.35, lift: 0.82 },
  { x: 0.85, y: 4.35, lift: 0.8 },
  { x: 12.65, y: 5.35, lift: 0.84 },
  { x: 3.05, y: 7.15, lift: 1.15 },
  { x: 3.45, y: 7.15, lift: 1.15 },
];
