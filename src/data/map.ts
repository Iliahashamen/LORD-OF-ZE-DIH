import { CELL, MAP_CELLS } from './balance';
import type { BuildingKind, TerrainKind } from './ids';

export interface MapNode {
  kind: 'mine' | 'crystal';
  x: number;
  z: number;
}

export interface BuildPlot {
  id: number;
  team: 0 | 1;
  x: number;
  z: number;
  expansion: boolean;
  role: 'field' | 'fortress';
}

export interface ValleyMap {
  cells: TerrainKind[];
  height: Float32Array;
  splat: Float32Array;
  playerTown: { x: number; z: number };
  enemyTown: { x: number; z: number };
  nodes: MapNode[];
  plots: BuildPlot[];
  trees: { x: number; z: number; s: number; kind: number; alive: boolean }[];
  props: { x: number; z: number; kind: 'rock' | 'bush' | 'reed'; s: number }[];
}

function idx(cx: number, cz: number): number {
  return cz * MAP_CELLS + cx;
}

function inBounds(cx: number, cz: number): boolean {
  return cx >= 0 && cz >= 0 && cx < MAP_CELLS && cz < MAP_CELLS;
}

export function cellCenter(cx: number, cz: number): { x: number; z: number } {
  return { x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL };
}

export function worldToCell(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(x / CELL))),
    cz: Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(z / CELL))),
  };
}

function riverZ(cx: number): number {
  return 39 + Math.sin(cx * 0.18) * 3.2 + Math.sin(cx * 0.07) * 1.6;
}

export function generateValley(): ValleyMap {
  const cells: TerrainKind[] = new Array(MAP_CELLS * MAP_CELLS).fill('grass');
  const height = new Float32Array(MAP_CELLS * MAP_CELLS);
  const splat = new Float32Array(MAP_CELLS * MAP_CELLS * 4);

  for (let cz = 0; cz < MAP_CELLS; cz++) {
    for (let cx = 0; cx < MAP_CELLS; cx++) {
      const edge = Math.min(cx, cz, MAP_CELLS - 1 - cx, MAP_CELLS - 1 - cz);
      let h = 1.15 + Math.sin(cx * 0.21) * 0.38 + Math.cos(cz * 0.17) * 0.32;
      h += Math.sin(cx * 0.51 + cz * 0.33) * 0.12;
      if (edge < 5) h += (5 - edge) * 1.45;
      const rz = riverZ(cx);
      const distRiver = Math.abs(cz - rz);
      if (distRiver < 2.15) {
        cells[idx(cx, cz)] = 'water';
        h = 0.12;
      } else if (distRiver < 3.4) {
        h = 0.42 + distRiver * 0.08;
      }
      const mountainBand =
        edge < 4 ||
        (cx > 6 && cx < 16 && cz > 8 && cz < 18) ||
        (cx > 62 && cx < 74 && cz > 60 && cz < 72);
      if (mountainBand && cells[idx(cx, cz)] !== 'water') {
        cells[idx(cx, cz)] = 'mountain';
        h += 3.6 + (edge < 4 ? 1.8 : 0.4);
      }
      height[idx(cx, cz)] = h;
    }
  }

  const paintBridge = (cx: number) => {
    const rz = Math.round(riverZ(cx));
    for (let z = rz - 3; z <= rz + 3; z++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        if (!inBounds(x, z)) continue;
        cells[idx(x, z)] = 'bridge';
        height[idx(x, z)] = 0.78;
      }
    }
  };
  paintBridge(22);
  paintBridge(58);

  const fordX = 40;
  const fordZ = Math.round(riverZ(fordX));
  for (let z = fordZ - 2; z <= fordZ + 2; z++) {
    for (let x = fordX - 2; x <= fordX + 2; x++) {
      if (!inBounds(x, z)) continue;
      cells[idx(x, z)] = 'ford';
      height[idx(x, z)] = 0.36;
    }
  }

  const forestBlobs = [
    [14, 58, 6], [26, 66, 5], [10, 68, 4],
    [64, 18, 6], [54, 12, 5], [70, 26, 4],
    [34, 28, 4], [48, 54, 4], [60, 48, 3],
    [8, 48, 3], [72, 34, 3],
  ];
  for (const [fx, fz, r] of forestBlobs) {
    for (let cz = fz - r; cz <= fz + r; cz++) {
      for (let cx = fx - r; cx <= fx + r; cx++) {
        if (!inBounds(cx, cz)) continue;
        if ((cx - fx) ** 2 + (cz - fz) ** 2 > r * r) continue;
        const i = idx(cx, cz);
        if (cells[i] === 'grass') cells[i] = 'forest';
      }
    }
  }

  const playerTown = cellCenter(16, 64);
  const enemyTown = cellCenter(63, 15);
  clearPad(cells, height, 16, 64, 6);
  clearPad(cells, height, 63, 15, 6);
  paintRoad(cells, height, 16, 64, 22, Math.round(riverZ(22)));
  paintRoad(cells, height, 63, 15, 58, Math.round(riverZ(58)));

  for (let cz = 0; cz < MAP_CELLS; cz++) {
    for (let cx = 0; cx < MAP_CELLS; cx++) {
      const i = idx(cx, cz);
      const kind = cells[i];
      const h = height[i];
      const rz = riverZ(cx);
      const distRiver = Math.abs(cz - rz);
      let grass = 1;
      let dirt = 0;
      let rock = 0;
      let sand = 0;
      if (kind === 'forest') {
        grass = 0.72;
        dirt = 0.28;
      }
      if (kind === 'mountain' || h > 3.2) {
        rock = Math.min(1, (h - 2.4) / 2.2);
        grass = 1 - rock;
        dirt = 0;
      }
      if (distRiver < 4.2 && kind !== 'water' && kind !== 'mountain') {
        sand = Math.max(0, 1 - distRiver / 4.2);
        grass *= 1 - sand * 0.85;
        dirt *= 1 - sand * 0.5;
      }
      if (kind === 'bridge' || kind === 'ford') {
        dirt = 0.55;
        sand = 0.35;
        grass = 0.1;
        rock = 0;
      }
      const sum = grass + dirt + rock + sand || 1;
      splat[i * 4] = grass / sum;
      splat[i * 4 + 1] = dirt / sum;
      splat[i * 4 + 2] = rock / sum;
      splat[i * 4 + 3] = sand / sum;
    }
  }

  const nodes: MapNode[] = [
    { kind: 'mine', ...cellCenter(20, 60) },
    { kind: 'mine', ...cellCenter(12, 68) },
    { kind: 'mine', ...cellCenter(59, 19) },
    { kind: 'mine', ...cellCenter(68, 12) },
    { kind: 'mine', ...cellCenter(40, 32) },
    { kind: 'mine', ...cellCenter(40, 48) },
    { kind: 'crystal', ...cellCenter(30, 28) },
    { kind: 'crystal', ...cellCenter(50, 52) },
    { kind: 'crystal', ...cellCenter(46, 40) },
  ];

  const plots: BuildPlot[] = [];
  let plotId = 1;
  const addRing = (team: 0 | 1, town: { x: number; z: number }, radius: number, count: number, expansion: boolean, role: 'field' | 'fortress' = 'field') => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (team === 0 ? 0.35 : 0.9);
      plots.push({
        id: plotId++,
        team,
        x: town.x + Math.cos(a) * radius,
        z: town.z + Math.sin(a) * radius,
        expansion,
        role,
      });
    }
  };
  addRing(0, playerTown, 11.5, 8, false, 'field');
  addRing(1, enemyTown, 11.5, 8, false, 'field');
  addRing(0, playerTown, 7.2, 4, false, 'fortress');
  addRing(1, enemyTown, 7.2, 4, false, 'fortress');
  plots.push({ id: plotId++, team: 0, ...cellCenter(28, 56), expansion: true, role: 'field' });
  plots.push({ id: plotId++, team: 0, ...cellCenter(34, 50), expansion: true, role: 'field' });
  plots.push({ id: plotId++, team: 1, ...cellCenter(52, 24), expansion: true, role: 'field' });
  plots.push({ id: plotId++, team: 1, ...cellCenter(46, 30), expansion: true, role: 'field' });

  const trees: ValleyMap['trees'] = [];
  const props: ValleyMap['props'] = [];
  for (let cz = 0; cz < MAP_CELLS; cz++) {
    for (let cx = 0; cx < MAP_CELLS; cx++) {
      const kind = cells[idx(cx, cz)];
      const c = cellCenter(cx, cz);
      if (kind === 'forest') {
        const n = 1 + ((cx * 13 + cz * 7) % 2);
        for (let k = 0; k < n; k++) {
          trees.push({
            x: c.x + (((cx * 17 + k * 9) % 10) - 5) * 0.14,
            z: c.z + (((cz * 11 + k * 5) % 10) - 5) * 0.14,
            s: 0.9 + ((cx + cz + k) % 5) * 0.1,
            kind: (cx + cz + k) % 3,
            alive: true,
          });
        }
      } else if (kind === 'grass' && (cx * 19 + cz * 7) % 23 === 0) {
        props.push({ x: c.x, z: c.z, kind: 'bush', s: 0.7 + ((cx + cz) % 4) * 0.08 });
      } else if (kind === 'mountain' && (cx + cz) % 3 === 0) {
        props.push({ x: c.x, z: c.z, kind: 'rock', s: 0.8 + ((cx * cz) % 5) * 0.12 });
      } else if ((kind === 'ford' || Math.abs(cz - riverZ(cx)) < 3.2) && kind !== 'water' && (cx + cz) % 4 === 0) {
        props.push({ x: c.x, z: c.z, kind: 'reed', s: 0.8 });
      }
    }
  }

  return { cells, height, splat, playerTown, enemyTown, nodes, plots, trees, props };
}

function clearPad(cells: TerrainKind[], height: Float32Array, cx: number, cz: number, r: number): void {
  for (let z = cz - r; z <= cz + r; z++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!inBounds(x, z)) continue;
      const i = idx(x, z);
      if (cells[i] === 'water') continue;
      cells[i] = 'grass';
      height[i] = 1.18;
    }
  }
}

function paintRoad(cells: TerrainKind[], height: Float32Array, x0: number, z0: number, x1: number, z1: number): void {
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.round(x0 + (x1 - x0) * t);
    const cz = Math.round(z0 + (z1 - z0) * t);
    for (let z = cz - 1; z <= cz + 1; z++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        if (!inBounds(x, z)) continue;
        const id = idx(x, z);
        if (cells[id] === 'water' || cells[id] === 'mountain' || cells[id] === 'bridge') continue;
        if (cells[id] === 'forest') cells[id] = 'grass';
        height[id] = Math.max(0.7, height[id] - 0.05);
      }
    }
  }
}

export function terrainAt(map: ValleyMap, x: number, z: number): TerrainKind {
  const { cx, cz } = worldToCell(x, z);
  return map.cells[cz * MAP_CELLS + cx];
}

export function heightAt(map: ValleyMap, x: number, z: number): number {
  const fx = Math.max(0, Math.min(MAP_CELLS - 1.001, x / CELL - 0.5));
  const fz = Math.max(0, Math.min(MAP_CELLS - 1.001, z / CELL - 0.5));
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const tz = fz - z0;
  const h00 = map.height[z0 * MAP_CELLS + x0];
  const h10 = map.height[z0 * MAP_CELLS + Math.min(MAP_CELLS - 1, x0 + 1)];
  const h01 = map.height[Math.min(MAP_CELLS - 1, z0 + 1) * MAP_CELLS + x0];
  const h11 = map.height[Math.min(MAP_CELLS - 1, z0 + 1) * MAP_CELLS + Math.min(MAP_CELLS - 1, x0 + 1)];
  const a = h00 + (h10 - h00) * tx;
  const b = h01 + (h11 - h01) * tx;
  return a + (b - a) * tz;
}

export function isWalkableTerrain(kind: TerrainKind): boolean {
  return kind !== 'water' && kind !== 'mountain';
}

export function plotBuildingKinds(): BuildingKind[] {
  return ['house', 'sawmill', 'barracks', 'archery', 'heavy', 'tower'];
}
