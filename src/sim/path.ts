import { CELL, MAP_CELLS } from '../data/balance';
import { generateValley, isWalkableTerrain, worldToCell, type ValleyMap } from '../data/map';

export class NavGrid {
  readonly blocked: Uint8Array;
  readonly map: ValleyMap;

  constructor(map: ValleyMap = generateValley()) {
    this.map = map;
    this.blocked = new Uint8Array(MAP_CELLS * MAP_CELLS);
    for (let i = 0; i < map.cells.length; i++) {
      if (!isWalkableTerrain(map.cells[i])) this.blocked[i] = 1;
    }
  }

  index(cx: number, cz: number): number {
    return cz * MAP_CELLS + cx;
  }

  /** Gate cells store owner team + 1. Friendly units may path through their own gates. */
  readonly gates: Int8Array = new Int8Array(MAP_CELLS * MAP_CELLS);

  walkable(cx: number, cz: number, team = -1): boolean {
    if (cx < 0 || cz < 0 || cx >= MAP_CELLS || cz >= MAP_CELLS) return false;
    const i = this.index(cx, cz);
    if (this.blocked[i] === 0) return true;
    const gate = this.gates[i];
    return gate > 0 && team >= 0 && gate === team + 1;
  }

  stamp(x: number, z: number, radius: number, value: number): void {
    const r = Math.ceil(radius / CELL) + 1;
    const c = worldToCell(x, z);
    for (let cz = c.cz - r; cz <= c.cz + r; cz++) {
      for (let cx = c.cx - r; cx <= c.cx + r; cx++) {
        if (cx < 0 || cz < 0 || cx >= MAP_CELLS || cz >= MAP_CELLS) continue;
        const wx = (cx + 0.5) * CELL;
        const wz = (cz + 0.5) * CELL;
        if ((wx - x) ** 2 + (wz - z) ** 2 <= radius * radius) {
          if (value) this.blocked[this.index(cx, cz)] = 1;
          else if (isWalkableTerrain(this.map.cells[this.index(cx, cz)])) {
            this.blocked[this.index(cx, cz)] = 0;
            this.gates[this.index(cx, cz)] = 0;
          }
        }
      }
    }
  }

  stampGate(x: number, z: number, radius: number, team: number): void {
    this.stamp(x, z, radius, 1);
    const r = Math.ceil(radius / CELL) + 1;
    const c = worldToCell(x, z);
    for (let cz = c.cz - r; cz <= c.cz + r; cz++) {
      for (let cx = c.cx - r; cx <= c.cx + r; cx++) {
        if (cx < 0 || cz < 0 || cx >= MAP_CELLS || cz >= MAP_CELLS) continue;
        const wx = (cx + 0.5) * CELL;
        const wz = (cz + 0.5) * CELL;
        if ((wx - x) ** 2 + (wz - z) ** 2 <= radius * radius) this.gates[this.index(cx, cz)] = team + 1;
      }
    }
  }

  nearestWalkable(x: number, z: number, team = -1): { x: number; z: number } {
    const start = worldToCell(x, z);
    if (this.walkable(start.cx, start.cz, team)) return { x, z };
    for (let r = 1; r < 12; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const cx = start.cx + dx;
          const cz = start.cz + dz;
          if (this.walkable(cx, cz, team)) return { x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL };
        }
      }
    }
    return { x, z };
  }

  findPath(sx: number, sz: number, tx: number, tz: number, team = -1): { x: number; z: number }[] {
    const startW = this.nearestWalkable(sx, sz, team);
    const goalW = this.nearestWalkable(tx, tz, team);
    const start = worldToCell(startW.x, startW.z);
    const goal = worldToCell(goalW.x, goalW.z);
    if (start.cx === goal.cx && start.cz === goal.cz) return [{ x: goalW.x, z: goalW.z }];

    const n = MAP_CELLS * MAP_CELLS;
    const came = new Int32Array(n).fill(-1);
    const gScore = new Float32Array(n).fill(Infinity);
    const closed = new Uint8Array(n);
    const open = new MinHeap();
    const fScore = new Float32Array(n).fill(Infinity);
    const startI = this.index(start.cx, start.cz);
    const goalI = this.index(goal.cx, goal.cz);
    gScore[startI] = 0;
    fScore[startI] = heuristic(start.cx, start.cz, goal.cx, goal.cz);
    open.push(startI, fScore[startI]);

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41],
    ];

    let guard = 0;
    while (open.size && guard++ < 6000) {
      const current = open.pop();
      if (current === goalI) break;
      if (closed[current]) continue;
      closed[current] = 1;
      const cx = current % MAP_CELLS;
      const cz = Math.floor(current / MAP_CELLS);
      for (const [dx, dz, cost] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!this.walkable(nx, nz, team)) continue;
        if (dx !== 0 && dz !== 0 && (!this.walkable(cx + dx, cz, team) || !this.walkable(cx, cz + dz, team))) continue;
        const ni = this.index(nx, nz);
        if (closed[ni]) continue;
        const tentative = gScore[current] + cost;
        if (tentative < gScore[ni]) {
          came[ni] = current;
          gScore[ni] = tentative;
          fScore[ni] = tentative + heuristic(nx, nz, goal.cx, goal.cz);
          open.push(ni, fScore[ni]);
        }
      }
    }

    if (came[goalI] < 0 && goalI !== startI) return [{ x: goalW.x, z: goalW.z }];
    const cells: number[] = [];
    let cur = goalI;
    cells.push(cur);
    while (cur !== startI && came[cur] >= 0) {
      cur = came[cur];
      cells.push(cur);
    }
    cells.reverse();
    const points: { x: number; z: number }[] = [];
    for (let i = 1; i < cells.length; i++) {
      const cx = cells[i] % MAP_CELLS;
      const cz = Math.floor(cells[i] / MAP_CELLS);
      points.push({ x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL });
    }
    if (!points.length) points.push({ x: goalW.x, z: goalW.z });
    else points[points.length - 1] = { x: goalW.x, z: goalW.z };
    return simplify(points);
  }
}

class MinHeap {
  private ids: number[] = [];
  private scores: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, score: number): void {
    this.ids.push(id);
    this.scores.push(score);
    let i = this.ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.scores[p] <= this.scores[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const id = this.ids[0];
    const lastId = this.ids.pop()!;
    const lastScore = this.scores.pop()!;
    if (this.ids.length) {
      this.ids[0] = lastId;
      this.scores[0] = lastScore;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < this.ids.length && this.scores[l] < this.scores[best]) best = l;
        if (r < this.ids.length && this.scores[r] < this.scores[best]) best = r;
        if (best === i) break;
        this.swap(i, best);
        i = best;
      }
    }
    return id;
  }
  private swap(a: number, b: number): void {
    const id = this.ids[a];
    const score = this.scores[a];
    this.ids[a] = this.ids[b];
    this.scores[a] = this.scores[b];
    this.ids[b] = id;
    this.scores[b] = score;
  }
}

function heuristic(ax: number, az: number, bx: number, bz: number): number {
  const dx = Math.abs(ax - bx);
  const dz = Math.abs(az - bz);
  return Math.max(dx, dz) + 0.41 * Math.min(dx, dz);
}

function simplify(points: { x: number; z: number }[]): { x: number; z: number }[] {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = out[out.length - 1];
    const b = points[i];
    const c = points[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const bcx = c.x - b.x;
    const bcz = c.z - b.z;
    if (Math.abs(abx * bcz - abz * bcx) > 0.4) out.push(b);
  }
  out.push(points[points.length - 1]);
  return out;
}
