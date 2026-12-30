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
  return nearestOnPath(path, x, y).dist;
}

export function nearestOnPath(path: [number, number][], x: number, y: number): Point & { dist: number } {
  let best = Infinity;
  let hit: Point = { x: path[0]?.[0] ?? x, y: path[0]?.[1] ?? y };
  for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1][0];
    const ay = path[i - 1][1];
    const bx = path[i][0];
    const by = path[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const span = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / span));
    const px = ax + dx * t;
    const py = ay + dy * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best) {
      best = dist;
      hit = { x: px, y: py };
    }
  }
  return { ...hit, dist: best };
}

function inRect(x: number, y: number, rect: { x: number; y: number; w: number; h: number }, pad = 0): boolean {
  return x >= rect.x - pad && y >= rect.y - pad && x <= rect.x + rect.w + pad && y <= rect.y + rect.h + pad;
}

export type PlaceReason = 'ok' | 'road' | 'far' | 'blocked';

const TILE = 64;
/** Half-width of the tower sprite base, so the building stays off the road tiles. */
const TOWER_FOOT = 64;
const BUILD_PAD = 40;

function tileCenter(value: number): number {
  return Math.floor(value / TILE) * TILE + TILE / 2;
}

export function onRoadTile(map: BattleMap, x: number, y: number): boolean {
  if (distanceToPath(map.path, x, y) < map.roadWidth / 2) return true;
  return distanceToPath(map.path, tileCenter(x), tileCenter(y)) < map.roadWidth / 2;
}

function footprintOnRoad(map: BattleMap, x: number, y: number): boolean {
  for (let dy = -16; dy <= 24; dy += 8) {
    for (let dx = -TOWER_FOOT; dx <= TOWER_FOOT; dx += 8) {
      if (onRoadTile(map, x + dx, y + dy)) return true;
    }
  }
  return false;
}

function buildLimit(map: BattleMap): number {
  return Math.max(map.buildMargin, map.roadWidth / 2 + TOWER_FOOT + BUILD_PAD);
}

export function placeCheck(map: BattleMap, x: number, y: number, towers: Point[]): { ok: boolean; reason: PlaceReason } {
  const road = distanceToPath(map.path, x, y);
  if (road < map.roadWidth / 2 + 8 || footprintOnRoad(map, x, y)) return { ok: false, reason: 'road' };
  if (road > buildLimit(map)) return { ok: false, reason: 'far' };
  if (map.noBuild.some((rect) => inRect(x, y, rect, 18)) || map.water.some((rect) => inRect(x, y, rect, 18))) return { ok: false, reason: 'blocked' };
  if (Math.hypot(x - map.mine.x, y - map.mine.y) < 36) return { ok: false, reason: 'blocked' };
  if (towers.some((tower) => Math.hypot(tower.x - x, tower.y - y) < 44)) return { ok: false, reason: 'blocked' };
  return { ok: true, reason: 'ok' };
}
