import { TILE, WORLD_H, WORLD_W } from './const';
import type { SideWorld } from './world';

export interface NavNode {
  id: number;
  x: number;
  y: number;
  climb: boolean;
}

export class NavGraph {
  nodes: NavNode[] = [];
  private at = new Int32Array(WORLD_W * WORLD_H).fill(-1);
  private adj: number[][] = [];
  blocked = new Set<number>();

  constructor(private world: SideWorld) {
    this.rebuild();
  }

  rebuild(): void {
    this.nodes = [];
    this.at.fill(-1);
    this.adj = [];
    for (let y = 1; y < WORLD_H - 1; y++) {
      for (let x = 1; x < WORLD_W - 1; x++) {
        if (!this.world.standable(x, y) && !this.world.climb(x, y)) continue;
        const id = this.nodes.length;
        this.nodes.push({ id, x, y, climb: this.world.climb(x, y) });
        this.at[y * WORLD_W + x] = id;
        this.adj.push([]);
      }
    }
    for (const n of this.nodes) {
      this.link(n, n.x + 1, n.y);
      this.link(n, n.x - 1, n.y);
      this.link(n, n.x, n.y + 1);
      this.link(n, n.x, n.y - 1);
      for (const dy of [-3, -2, -1, 1, 2, 3, 4]) {
        this.link(n, n.x + 1, n.y + dy);
        this.link(n, n.x - 1, n.y + dy);
      }
      this.link(n, n.x + 2, n.y);
      this.link(n, n.x - 2, n.y);
      this.link(n, n.x + 2, n.y - 1);
      this.link(n, n.x - 2, n.y - 1);
      this.link(n, n.x + 2, n.y + 1);
      this.link(n, n.x - 2, n.y + 1);
    }
  }

  private link(n: NavNode, x: number, y: number): void {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    const id = this.at[y * WORLD_W + x]!;
    if (id < 0 || id === n.id) return;
    if (!this.adj[n.id]!.includes(id)) this.adj[n.id]!.push(id);
  }

  nodeAt(tx: number, ty: number): NavNode | null {
    if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return null;
    const id = this.at[ty * WORLD_W + tx]!;
    return id >= 0 ? this.nodes[id]! : null;
  }

  nearest(px: number, py: number): NavNode | null {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    let best: NavNode | null = null;
    let bestD = 1e9;
    for (let r = 0; r < 18; r++) {
      for (let y = ty - r; y <= ty + r; y++) {
        for (let x = tx - r; x <= tx + r; x++) {
          const n = this.nodeAt(x, y);
          if (!n) continue;
          const d = Math.abs(n.x - tx) + Math.abs(n.y - ty);
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
      }
      if (best) return best;
    }
    return best;
  }

  find(sx: number, sy: number, tx: number, ty: number, team: number, walls: { x: number; y: number; team: number; gate: boolean; alive: boolean }[]): { x: number; y: number }[] {
    const start = this.nearest(sx, sy);
    const goal = this.nearest(tx, ty);
    if (!start || !goal) return [];
    const blocked = new Set<number>();
    for (const w of walls) {
      if (!w.alive) continue;
      const n = this.nearest(w.x, w.y);
      if (!n) continue;
      if (w.gate && w.team === team) continue;
      blocked.add(n.id);
      const left = this.nodeAt(n.x - 1, n.y);
      const right = this.nodeAt(n.x + 1, n.y);
      if (left) blocked.add(left.id);
      if (right) blocked.add(right.id);
    }
    const prev = new Int32Array(this.nodes.length).fill(-1);
    const dist = new Float32Array(this.nodes.length).fill(1e9);
    const heap: number[] = [];
    const push = (id: number) => {
      heap.push(id);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (dist[heap[p]!]! <= dist[heap[i]!]!) break;
        const tmp = heap[p]!;
        heap[p] = heap[i]!;
        heap[i] = tmp;
        i = p;
      }
    };
    const pop = (): number => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let s = i;
          if (l < heap.length && dist[heap[l]!]! < dist[heap[s]!]!) s = l;
          if (r < heap.length && dist[heap[r]!]! < dist[heap[s]!]!) s = r;
          if (s === i) break;
          const tmp = heap[s]!;
          heap[s] = heap[i]!;
          heap[i] = tmp;
          i = s;
        }
      }
      return top;
    };
    dist[start.id] = 0;
    push(start.id);
    const seen = new Uint8Array(this.nodes.length);
    while (heap.length) {
      const id = pop();
      if (seen[id]) continue;
      seen[id] = 1;
      if (id === goal.id) break;
      for (const nb of this.adj[id]!) {
        if (blocked.has(nb) && nb !== goal.id) continue;
        const a = this.nodes[id]!;
        const b = this.nodes[nb]!;
        const step = Math.hypot(b.x - a.x, b.y - a.y) + (b.climb ? 0.15 : 0);
        const nd = dist[id]! + step;
        if (nd < dist[nb]!) {
          dist[nb] = nd;
          prev[nb] = id;
          push(nb);
        }
      }
    }
    if (prev[goal.id] < 0 && start.id !== goal.id) return [];
    const path: { x: number; y: number }[] = [];
    let cur = goal.id;
    while (cur >= 0) {
      const n = this.nodes[cur]!;
      path.push({ x: n.x * TILE + TILE / 2, y: (n.y + 1) * TILE });
      if (cur === start.id) break;
      cur = prev[cur]!;
    }
    path.reverse();
    return path;
  }
}
