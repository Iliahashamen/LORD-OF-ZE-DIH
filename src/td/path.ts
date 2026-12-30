export interface Point {
  x: number;
  y: number;
}

export interface BattleMap {
  id: string;
  town: string;
  spot: string;
  background: string;
  width: number;
  height: number;
  path: [number, number][];
  roadWidth: number;
  buildMargin: number;
  noBuild: { x: number; y: number; w: number; h: number }[];
  water: { x: number; y: number; w: number; h: number }[];
  mine: Point;
  entrance: Point;
  exit: Point;
  waves: number;
}

export function pathLength(path: [number, number][]): number {
  let length = 0;
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return length;
}

export function pointOnPath(path: [number, number][], distance: number): Point & { angle: number } {
  let left = Math.max(0, distance);
  for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1][0];
    const ay = path[i - 1][1];
    const bx = path[i][0];
    const by = path[i][1];
    const span = Math.hypot(bx - ax, by - ay) || 1;
    if (left <= span || i === path.length - 1) {
      const t = Math.min(1, left / span);
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, angle: Math.atan2(by - ay, bx - ax) };
    }
    left -= span;
  }
  const last = path[path.length - 1];
  return { x: last[0], y: last[1], angle: 0 };
}

export function distanceToPath(path: [number, number][], x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1][0];
    const ay = path[i - 1][1];
    const bx = path[i][0];
    const by = path[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const span = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / span));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return best;
}

function inRect(x: number, y: number, rect: { x: number; y: number; w: number; h: number }, pad = 0): boolean {
  return x >= rect.x - pad && y >= rect.y - pad && x <= rect.x + rect.w + pad && y <= rect.y + rect.h + pad;
}

export type PlaceReason = 'ok' | 'road' | 'far' | 'blocked';

export function placeCheck(map: BattleMap, x: number, y: number, towers: Point[]): { ok: boolean; reason: PlaceReason } {
  const road = distanceToPath(map.path, x, y);
  if (road < map.roadWidth / 2 + 8) return { ok: false, reason: 'road' };
  if (road > map.buildMargin) return { ok: false, reason: 'far' };
  if (map.noBuild.some((rect) => inRect(x, y, rect, 18)) || map.water.some((rect) => inRect(x, y, rect, 18))) return { ok: false, reason: 'blocked' };
  if (Math.hypot(x - map.mine.x, y - map.mine.y) < 36) return { ok: false, reason: 'blocked' };
  if (towers.some((tower) => Math.hypot(tower.x - x, tower.y - y) < 44)) return { ok: false, reason: 'blocked' };
  return { ok: true, reason: 'ok' };
}
