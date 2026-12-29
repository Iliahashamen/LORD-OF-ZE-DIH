import { Rng } from '../sim/rng';
import {
  DEEP_Y,
  ENEMY_TOWN_X,
  PLAYER_TOWN_X,
  RIVER_X0,
  RIVER_X1,
  TUNNEL_Y,
  Tile,
  WORLD_H,
  WORLD_W,
  isClimb,
  isPlatform,
  isSolid,
  type TileId,
} from './const';

export interface Plot {
  id: number;
  x: number;
  y: number;
  team: 0 | 1 | -1;
  cave: boolean;
  nearTrees: boolean;
}

export interface Vein {
  x: number;
  y: number;
  kind: 'gold' | 'gem';
}

export class SideWorld {
  readonly tiles: Uint8Array;
  readonly surface: Int16Array;
  plots: Plot[] = [];
  trees: { x: number; y: number; h: number }[] = [];
  torches: { x: number; y: number }[] = [];
  decor: { x: number; y: number; kind: 'shroom' | 'stalag' }[] = [];
  veins: Vein[] = [];
  seed: number;

  constructor(seed: number) {
    this.seed = seed;
    this.tiles = new Uint8Array(WORLD_W * WORLD_H);
    this.surface = new Int16Array(WORLD_W);
    this.generate();
  }

  idx(x: number, y: number): number {
    return y * WORLD_W + x;
  }

  in(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
  }

  get(x: number, y: number): number {
    if (!this.in(x, y)) return Tile.Bedrock;
    return this.tiles[this.idx(x, y)]!;
  }

  set(x: number, y: number, t: TileId | number): void {
    if (!this.in(x, y)) return;
    this.tiles[this.idx(x, y)] = t;
  }

  solid(x: number, y: number): boolean {
    return isSolid(this.get(x, y));
  }

  climb(x: number, y: number): boolean {
    return isClimb(this.get(x, y));
  }

  standable(x: number, y: number): boolean {
    if (!this.in(x, y) || this.solid(x, y)) return false;
    if (this.climb(x, y) || isPlatform(this.get(x, y))) return true;
    const below = this.get(x, y + 1);
    return isSolid(below) || isPlatform(below);
  }

  surfaceY(x: number): number {
    const cx = Math.max(0, Math.min(WORLD_W - 1, Math.floor(x)));
    return this.surface[cx]!;
  }

  generate(): void {
    const rng = new Rng(this.seed || 7);
    this.tiles.fill(Tile.Air);
    for (let x = 0; x < WORLD_W; x++) {
      this.surface[x] = this.heightAt(x);
    }
    this.smoothSurface();
    for (let x = 0; x < WORLD_W; x++) {
      const sy = this.surface[x]!;
      for (let y = sy; y < WORLD_H; y++) {
        if (y >= WORLD_H - 3) this.set(x, y, Tile.Bedrock);
        else if (y === sy) this.set(x, y, Tile.Grass);
        else if (y < sy + 7) this.set(x, y, rng.next() < 0.08 ? Tile.Root : Tile.Dirt);
        else if (y < sy + 11 && rng.next() < 0.18) this.set(x, y, Tile.Dirt);
        else this.set(x, y, rng.next() < 0.04 ? Tile.Moss : Tile.Stone);
      }
    }
    this.limitSlopes();
    this.carveRiver();
    this.carveCaves(rng);
    this.carveTunnel();
    this.ensureFloors();
    this.placeVeins(rng);
    this.placeTrees(rng);
    this.placePlots();
    this.placeTownPads();
  }

  private limitSlopes(): void {
    for (let pass = 0; pass < 6; pass++) {
      for (let x = 1; x < WORLD_W; x++) {
        const d = this.surface[x]! - this.surface[x - 1]!;
        if (d > 1) this.surface[x] = this.surface[x - 1]! + 1;
        if (d < -1) this.surface[x] = this.surface[x - 1]! - 1;
      }
      for (let x = WORLD_W - 2; x >= 0; x--) {
        const d = this.surface[x]! - this.surface[x + 1]!;
        if (d > 1) this.surface[x] = this.surface[x + 1]! + 1;
        if (d < -1) this.surface[x] = this.surface[x + 1]! - 1;
      }
    }
    for (let x = 0; x < WORLD_W; x++) {
      const sy = this.surface[x]!;
      for (let y = 0; y < WORLD_H; y++) {
        if (y < sy) this.set(x, y, Tile.Air);
        else if (y === sy) this.set(x, y, Tile.Grass);
        else if (this.get(x, y) === Tile.Air || this.get(x, y) === Tile.Grass) this.set(x, y, y < sy + 7 ? Tile.Dirt : Tile.Stone);
      }
    }
  }

  private ensureFloors(): void {
    for (let x = 1; x < WORLD_W - 1; x++) {
      const floorMin = this.surface[x]! + 3;
      for (let y = floorMin; y < WORLD_H - 2; y++) {
        if (this.get(x, y) !== Tile.Air) continue;
        if (this.solid(x, y + 1) || this.climb(x, y) || this.get(x, y + 1) === Tile.Platform) continue;
        const left = this.get(x - 1, y + 1);
        const right = this.get(x + 1, y + 1);
        if (this.get(x, y + 1) === Tile.Air && this.solid(x, y + 2) && (isSolid(left) || isSolid(right))) {
          this.set(x, y + 1, y > 50 ? Tile.Stone : Tile.Dirt);
        }
      }
    }
  }

  private heightAt(x: number): number {
    const n = Math.sin(x * 0.07) * 2.2 + Math.sin(x * 0.19) * 1.3 + Math.sin(x * 0.41) * 0.6;
    let y = 24 + n;
    if (x < 52) y = 21 + Math.sin(x * 0.11) * 0.8;
    if (x > 188) y = 21 + Math.sin(x * 0.13) * 0.8;
    if (x > 70 && x < 96) y = 18 + Math.sin(x * 0.2) * 0.5;
    if (x > 148 && x < 172) y = 18 + Math.sin(x * 0.17) * 0.5;
    if (x >= RIVER_X0 - 3 && x <= RIVER_X1 + 3) y = 28;
    if (x > 100 && x < 114) y = 25 + (x - 100) * 0.22;
    if (x > 126 && x < 142) y = 28 - (x - 126) * 0.2;
    return Math.max(14, Math.min(32, Math.round(y)));
  }

  private smoothSurface(): void {
    const copy = Int16Array.from(this.surface);
    for (let x = 1; x < WORLD_W - 1; x++) {
      const a = copy[x - 1]!;
      const b = copy[x]!;
      const c = copy[x + 1]!;
      if (Math.abs(b - a) > 2) this.surface[x] = (a + b) >> 1;
      else if (Math.abs(c - b) > 2) this.surface[x] = (b + c) >> 1;
    }
  }

  private carveRiver(): void {
    const leftBank = this.surface[RIVER_X0 - 1]!;
    const rightBank = this.surface[RIVER_X1 + 1]!;
    const bed = Math.max(leftBank, rightBank) + 3;
    for (let x = RIVER_X0; x <= RIVER_X1; x++) {
      for (let y = bed - 2; y <= bed; y++) this.set(x, y, Tile.Water);
      this.set(x, bed + 1, Tile.Dirt);
      for (let y = bed + 2; y < WORLD_H - 3; y++) if (this.get(x, y) === Tile.Air) this.set(x, y, Tile.Dirt);
      this.surface[x] = bed;
    }
    const left = leftBank;
    const right = rightBank;
    const by = Math.min(left, right);
    this.surface[RIVER_X0 - 1] = by;
    this.surface[RIVER_X1 + 1] = by;
    for (let x = RIVER_X0 - 1; x <= RIVER_X1 + 1; x++) {
      this.set(x, by, Tile.Bridge);
      for (let y = by + 1; y <= by + 2; y++) {
        if (this.get(x, y) === Tile.Air) this.set(x, y, Tile.Air);
      }
    }
  }

  private carveCaves(rng: Rng): void {
    const blobs: [number, number, number, number][] = [
      [34, 42, 16, 7],
      [58, 46, 12, 6],
      [86, 44, 11, 5],
      [120, 48, 14, 6],
      [154, 44, 11, 5],
      [182, 46, 12, 6],
      [206, 42, 16, 7],
      [70, DEEP_Y, 18, 6],
      [120, DEEP_Y + 1, 22, 7],
      [170, DEEP_Y, 18, 6],
      [46, 58, 12, 5],
      [100, 60, 10, 5],
      [140, 60, 10, 5],
      [194, 58, 12, 5],
      [120, 36, 8, 4],
    ];
    for (const [cx, cy, rx, ry] of blobs) {
      for (let y = cy - ry; y <= cy + ry; y++) {
        for (let x = cx - rx; x <= cx + rx; x++) {
          if (!this.in(x, y) || y < this.surface[x]! + 3) continue;
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          if (nx * nx + ny * ny <= 1 + rng.next() * 0.12) {
            if (this.get(x, y) !== Tile.Bedrock && this.get(x, y) !== Tile.Water) this.set(x, y, Tile.Air);
          }
        }
      }
    }
    this.shaft(PLAYER_TOWN_X + 10, this.surface[PLAYER_TOWN_X + 10]! + 1, 42);
    this.shaft(ENEMY_TOWN_X - 10, this.surface[ENEMY_TOWN_X - 10]! + 1, 42);
    this.shaft(78, this.surface[78]! + 1, 44);
    this.shaft(162, this.surface[162]! + 1, 44);
    this.shaft(120, 50, DEEP_Y);
  }

  private shaft(x: number, y0: number, y1: number): void {
    for (let y = y0; y <= y1; y++) {
      this.set(x, y, Tile.Ladder);
      this.set(x - 1, y, this.solid(x - 1, y) ? Tile.Air : this.get(x - 1, y));
      if (this.get(x + 1, y) === Tile.Air || this.solid(x + 1, y)) {
        if (this.get(x + 1, y) !== Tile.Water) this.set(x + 1, y, this.solid(x + 1, y) ? Tile.Air : this.get(x + 1, y));
      }
    }
    this.torches.push({ x: x + 1, y: y0 + 2 });
  }

  private carveTunnel(): void {
    for (let x = 30; x <= 210; x++) {
      if (x >= RIVER_X0 - 1 && x <= RIVER_X1 + 1) {
        for (let y = TUNNEL_Y + 3; y <= TUNNEL_Y + 6; y++) {
          this.set(x, y, Tile.Air);
          if (y === TUNNEL_Y + 6) this.set(x, y + 1, Tile.Stone);
        }
        continue;
      }
      for (let y = TUNNEL_Y; y <= TUNNEL_Y + 3; y++) this.set(x, y, Tile.Air);
      this.set(x, TUNNEL_Y + 4, Tile.Stone);
      if (x % 18 === 0) this.torches.push({ x, y: TUNNEL_Y + 1 });
    }
    for (let x = 64; x <= 176; x++) {
      for (let y = DEEP_Y; y <= DEEP_Y + 3; y++) this.set(x, y, Tile.Air);
      this.set(x, DEEP_Y + 4, Tile.Stone);
    }
    this.shaft(48, 42, TUNNEL_Y);
    this.shaft(192, 42, TUNNEL_Y);
    this.shaft(90, TUNNEL_Y + 3, DEEP_Y);
    this.shaft(150, TUNNEL_Y + 3, DEEP_Y);
    for (let x = 36; x <= 204; x++) {
      if (x >= RIVER_X0 - 2 && x <= RIVER_X1 + 2) continue;
      for (let y = 60; y <= 62; y++) this.set(x, y, Tile.Air);
      this.set(x, 63, Tile.Stone);
      if (x % 14 === 0) this.torches.push({ x, y: 60 });
    }
    this.shaft(60, TUNNEL_Y + 3, 60);
    this.shaft(180, TUNNEL_Y + 3, 60);
    this.dressCaves();
  }

  private dressCaves(): void {
    for (let x = 8; x < WORLD_W - 8; x += 3) {
      for (let y = this.surface[x]! + 4; y < WORLD_H - 5; y++) {
        if (this.get(x, y) !== Tile.Air) continue;
        if (this.solid(x, y + 1) && (x + y) % 7 === 0) this.decor.push({ x, y, kind: 'shroom' });
        if (this.solid(x, y - 1) && (x * 3 + y) % 11 === 0) this.decor.push({ x, y: y - 1, kind: 'stalag' });
      }
    }
  }

  private placeVeins(rng: Rng): void {
    for (let i = 0; i < 80; i++) {
      const x = rng.int(8, WORLD_W - 9);
      const y = rng.int(this.surface[x]! + 4, TUNNEL_Y + 2);
      if (this.solid(x, y) && this.get(x, y) !== Tile.Bedrock) {
        this.set(x, y, Tile.Gold);
        this.veins.push({ x, y, kind: 'gold' });
      }
    }
    for (let i = 0; i < 46; i++) {
      const x = rng.int(50, WORLD_W - 50);
      const y = rng.int(DEEP_Y - 4, WORLD_H - 6);
      if (this.solid(x, y) && this.get(x, y) !== Tile.Bedrock) {
        this.set(x, y, Tile.Gem);
        this.veins.push({ x, y, kind: 'gem' });
      }
    }
  }

  private placeTrees(rng: Rng): void {
    for (let x = 6; x < WORLD_W - 6; x++) {
      if (x >= RIVER_X0 - 2 && x <= RIVER_X1 + 2) continue;
      if (Math.abs(x - PLAYER_TOWN_X) < 8 || Math.abs(x - ENEMY_TOWN_X) < 8) continue;
      if (rng.next() < 0.16) {
        const y = this.surface[x]!;
        this.trees.push({ x, y, h: rng.int(4, 8) });
      }
    }
  }

  private placePlots(): void {
    const spots: [number, 0 | 1 | -1, boolean][] = [
      [12, 0, false], [18, 0, false], [28, 0, false], [36, 0, false], [44, 0, false],
      [32, 0, true], [40, 0, true],
      [78, -1, false], [88, -1, false], [152, -1, false], [162, -1, false],
      [120, -1, true],
      [196, 1, false], [204, 1, false], [212, 1, false], [222, 1, false], [228, 1, false],
      [200, 1, true], [208, 1, true],
    ];
    let id = 1;
    for (const [x, team, cave] of spots) {
      const y = cave ? this.floorY(x, caveYGuess(x)) : this.surface[x]!;
      this.plots.push({
        id: id++,
        x,
        y,
        team,
        cave,
        nearTrees: this.trees.some((t) => Math.abs(t.x - x) < 8),
      });
    }
  }

  private placeTownPads(): void {
    for (const x of [PLAYER_TOWN_X, ENEMY_TOWN_X]) {
      const y = this.surface[x]!;
      for (let i = -4; i <= 4; i++) {
        this.set(x + i, y, Tile.Grass);
      }
    }
  }

  floorY(x: number, fromY: number): number {
    for (let y = fromY; y < WORLD_H - 2; y++) {
      if (this.standable(x, y)) return y + 1;
    }
    return this.surface[x]!;
  }

  digMine(cx: number, surfaceY: number, level: number): void {
    const depth = 5 + level * 4;
    const x = cx;
    for (let y = surfaceY + 1; y <= Math.min(WORLD_H - 4, surfaceY + depth); y++) {
      this.set(x, y, Tile.Ladder);
      this.set(x - 1, y, y % 3 === 0 ? Tile.Wood : Tile.Air);
      this.set(x + 1, y, Tile.Air);
      if (y > surfaceY + 3 && y % 2 === 0) {
        this.set(x + 2, y, Tile.Gold);
        this.veins.push({ x: x + 2, y, kind: 'gold' });
      }
    }
    const floor = Math.min(WORLD_H - 4, surfaceY + depth);
    for (let dx = -3; dx <= 3; dx++) {
      this.set(x + dx, floor + 1, Tile.Stone);
      this.set(x + dx, floor, Tile.Air);
    }
    this.torches.push({ x: x + 1, y: surfaceY + 3 });
  }

  cloneTiles(): Uint8Array {
    return Uint8Array.from(this.tiles);
  }
}

function caveYGuess(x: number): number {
  if (x > 110 && x < 130) return DEEP_Y - 2;
  return 38;
}

export function tileWalkable(world: SideWorld, x: number, y: number): boolean {
  return world.standable(x, y) || world.climb(x, y);
}
