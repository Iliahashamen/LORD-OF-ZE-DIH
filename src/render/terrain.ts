import * as THREE from 'three';
import { CELL, MAP_CELLS, WORLD } from '../data/balance';
import { heightAt, type ValleyMap } from '../data/map';
import { billboard, propArt, repeatTex, treeArt } from './sprites';
import type { QualityPreset } from './quality';

export interface WorldBuild {
  root: THREE.Group;
  waterMat: THREE.ShaderMaterial;
  treeMeshes: THREE.InstancedMesh[];
  treeIndex: Int32Array[];
  treeScale: Float32Array[];
  stumps: THREE.InstancedMesh;
  sway: { mesh: THREE.InstancedMesh; phases: Float32Array; bases: Float32Array; scales: Float32Array }[];
  ambient: THREE.Group;
  birds: { mesh: THREE.Object3D; radius: number; speed: number; phase: number; y: number }[];
  leaves: THREE.Points;
  terrainReady: Promise<void>;
}

const TILE = 0.058;

export function buildWorld(map: ValleyMap, preset: QualityPreset): WorldBuild {
  const root = new THREE.Group();
  root.add(makeSky());
  root.add(makeMountains());
  const terrain = makeTerrain(map, preset);
  root.add(terrain.mesh);
  const water = makeWater(map, preset);
  root.add(water.mesh);
  root.add(makeBridges(map));
  root.add(makeFords(map));
  const border = makeBorder(map, preset);
  root.add(border.group);

  const trees = makeTrees(map, preset);
  for (const mesh of trees.meshes) root.add(mesh);
  root.add(trees.stumps);
  const props = makeProps(map, preset);
  for (const mesh of props.meshes) root.add(mesh);

  const ambient = makeAmbient(map, preset);
  root.add(ambient.group);

  return {
    root,
    waterMat: water.mat,
    treeMeshes: trees.meshes,
    treeIndex: trees.index,
    treeScale: trees.scale,
    stumps: trees.stumps,
    sway: [...trees.sway, ...props.sway, ...border.sway],
    ambient: ambient.group,
    birds: ambient.birds,
    leaves: ambient.leaves,
    terrainReady: terrain.ready,
  };
}

function makeSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {},
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vP;
      void main(){
        float h = normalize(vP).y;
        vec3 top = vec3(0.42, 0.60, 0.86);
        vec3 mid = vec3(0.98, 0.74, 0.48);
        vec3 bot = vec3(0.88, 0.54, 0.36);
        vec3 col = mix(bot, mid, smoothstep(-0.05, 0.25, h));
        col = mix(col, top, smoothstep(0.2, 0.85, h));
        float sun = pow(max(0.0, dot(normalize(vP), normalize(vec3(-0.42, 0.32, 0.18)))), 90.0);
        col += vec3(1.0, 0.84, 0.52) * sun;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(320, 24, 16), mat);
}

function makeMountains(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, 'rgba(186,214,232,0)');
  sky.addColorStop(0.35, 'rgba(232,196,150,0.15)');
  sky.addColorStop(1, 'rgba(120,92,70,0.0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 256);
  const ridge = (base: number, amp: number, color: string, seed: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 8) {
      const y = base + Math.sin(x * 0.012 + seed) * amp + Math.sin(x * 0.031 + seed * 1.7) * amp * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(1024, 256);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ridge(118, 28, 'rgba(92,108,128,0.72)', 0.4);
  ridge(148, 22, 'rgba(78,96,86,0.78)', 1.8);
  ridge(176, 16, 'rgba(70,86,64,0.7)', 3.1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false, depthWrite: false, transparent: true, side: THREE.BackSide });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(210, 210, 78, 48, 1, true), mat);
  mesh.position.set(WORLD / 2, 22, WORLD / 2);
  return mesh;
}

const bakeCache = new Map<number, HTMLCanvasElement>();

function makeTerrain(map: ValleyMap, preset: QualityPreset): { mesh: THREE.Mesh; ready: Promise<void> } {
  const segs = MAP_CELLS * 2 - 1;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + WORLD / 2;
    const z = pos.getZ(i) + WORLD / 2;
    pos.setY(i, heightAt(map, x, z));
  }
  geo.computeVertexNormals();

  const grass = repeatTex('./assets/ground/grass.webp', preset.anisotropy);
  const mat = new THREE.MeshStandardMaterial({
    map: grass,
    roughness: 0.94,
    metalness: 0.02,
    color: 0xffffff,
  });
  grass.repeat.set(WORLD * TILE, WORLD * TILE);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(WORLD / 2, 0, WORLD / 2);
  mesh.receiveShadow = true;
  mesh.userData.baked = false;

  const size = preset.id === 'low' ? 512 : preset.id === 'high' ? 768 : 640;
  const ready = new Promise<void>((resolve, reject) => {
    window.setTimeout(() => {
      bakeTerrain(map, size).then((canvas) => {
        const baked = new THREE.CanvasTexture(canvas);
        baked.colorSpace = THREE.SRGBColorSpace;
        baked.anisotropy = preset.anisotropy;
        baked.wrapS = THREE.ClampToEdgeWrapping;
        baked.wrapT = THREE.ClampToEdgeWrapping;
        baked.needsUpdate = true;
        mat.map = baked;
        mat.needsUpdate = true;
        mesh.userData.baked = true;
        resolve();
      }).catch(reject);
    }, 400);
  });
  return { mesh, ready };
}

interface Tile {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

async function bakeTerrain(map: ValleyMap, size: number): Promise<HTMLCanvasElement> {
  const cached = bakeCache.get(size);
  if (cached) return cached;
  const [grassImg, dirtImg, rockImg, sandImg, mudImg, forestImg] = await Promise.all([
    loadPixels('./assets/ground/grass.webp'),
    loadPixels('./assets/ground/dirt.webp'),
    loadPixels('./assets/ground/rock.webp'),
    loadPixels('./assets/ground/sand.webp'),
    loadPixels('./assets/ground/mud.webp'),
    loadPixels('./assets/ground/forest.webp'),
  ]);
  const grass = toTile(grassImg);
  const dirt = toTile(dirtImg);
  const rock = toTile(rockImg);
  const sand = toTile(sandImg);
  const mud = toTile(mudImg);
  const forest = toTile(forestImg);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const out = image.data;

  const grid = 160;
  const weights = buildWeightGrid(map, grid);
  const rivers = buildRiverGrid(map, grid);
  const roads = roadPolylines(map);
  const roadGrid = buildRoadGrid(roads, grid);
  const shadeGrid = buildShadeGrid(map, grid);
  const fields = fieldRects(map);
  const plots = map.plots;

  const gA: [number, number, number] = [0, 0, 0];
  const gB: [number, number, number] = [0, 0, 0];
  const dC: [number, number, number] = [0, 0, 0];
  const rC: [number, number, number] = [0, 0, 0];
  const sC: [number, number, number] = [0, 0, 0];
  const mC: [number, number, number] = [0, 0, 0];
  const fC: [number, number, number] = [0, 0, 0];
  const wts = new Float32Array(6);

  for (let py = 0; py < size; py++) {
    const z = ((py + 0.5) / size) * WORLD;
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * WORLD;
      const u = (px + 0.5) / size;
      sampleWeights(weights, grid, u, v, wts);
      applyLocalWeights(map, x, z, sampleGrid(rivers, grid, u, v), sampleGrid(roadGrid, grid, u, v), wts);

      let cr = 0;
      let cg = 0;
      let cb = 0;
      if (wts[0] > 0.015) {
        sampleNearest(grass, x * TILE, z * TILE, gA);
        sampleNearest(grass, x * TILE * 1.37 + 0.31, z * TILE * 1.37 + 0.17, gB);
        cr += (gA[0] * 0.62 + gB[0] * 0.38) * wts[0];
        cg += (gA[1] * 0.62 + gB[1] * 0.38) * wts[0];
        cb += (gA[2] * 0.62 + gB[2] * 0.38) * wts[0];
      }
      if (wts[1] > 0.015) {
        sampleNearest(dirt, x * TILE * 1.12, z * TILE * 1.12, dC);
        cr += dC[0] * wts[1];
        cg += dC[1] * wts[1];
        cb += dC[2] * wts[1];
      }
      if (wts[2] > 0.015) {
        sampleNearest(rock, x * TILE * 0.62, z * TILE * 0.62, rC);
        cr += rC[0] * wts[2];
        cg += rC[1] * wts[2];
        cb += rC[2] * wts[2];
      }
      if (wts[3] > 0.015) {
        sampleNearest(sand, x * TILE * 1.04, z * TILE * 1.04, sC);
        cr += sC[0] * wts[3];
        cg += sC[1] * wts[3];
        cb += sC[2] * wts[3];
      }
      if (wts[4] > 0.015) {
        sampleNearest(mud, x * TILE * 0.98, z * TILE * 0.98, mC);
        cr += mC[0] * wts[4];
        cg += mC[1] * wts[4];
        cb += mC[2] * wts[4];
      }
      if (wts[5] > 0.015) {
        sampleNearest(forest, x * TILE * 1.08, z * TILE * 1.08, fC);
        cr += fC[0] * wts[5];
        cg += fC[1] * wts[5];
        cb += fC[2] * wts[5];
      }

      const field = fieldMaskFast(fields, x, z);
      if (field > 0) {
        const stripe = 0.5 + 0.5 * Math.sin((x * 1.7 + z * 0.35) * 1.8);
        cr = cr * (1 - field) + (168 + stripe * 28) * field;
        cg = cg * (1 - field) + (138 + stripe * 22) * field;
        cb = cb * (1 - field) + (62 + stripe * 10) * field;
      }

      const shade = sampleGrid(shadeGrid, grid, u, v) * (0.96 + hash2(px, py) * 0.08);
      cr = cr * shade * 1.03 + 3;
      cg = cg * shade * 1.01 + 1;
      cb = cb * shade * 0.94;

      const plot = plotMaskFast(plots, x, z);
      if (plot > 0) {
        cr = cr * (1 - plot) + 214 * plot;
        cg = cg * (1 - plot) + 176 * plot;
        cb = cb * (1 - plot) + 92 * plot;
      }

      const rim = Math.min(x, z, WORLD - x, WORLD - z);
      if (rim < 16) {
        sampleNearest(rock, x * TILE * 0.7, z * TILE * 0.7, rC);
        sampleNearest(forest, x * TILE * 1.05, z * TILE * 1.05, fC);
        const t = 1 - rim / 16;
        const mixR = rC[0] * 0.55 + fC[0] * 0.45;
        const mixG = rC[1] * 0.55 + fC[1] * 0.45;
        const mixB = rC[2] * 0.55 + fC[2] * 0.45;
        cr = cr * (1 - t * 0.82) + mixR * t * 0.82;
        cg = cg * (1 - t * 0.82) + mixG * t * 0.82;
        cb = cb * (1 - t * 0.82) + mixB * t * 0.82;
      }

      const i = (py * size + px) * 4;
      out[i] = clampByte(cr);
      out[i + 1] = clampByte(cg);
      out[i + 2] = clampByte(cb);
      out[i + 3] = 255;
    }
    if ((py & 15) === 15) await yieldFrame();
  }
  ctx.putImageData(image, 0, 0);
  paintDecals(ctx, map, size);
  bakeCache.set(size, canvas);
  return canvas;
}

function paintDecals(ctx: CanvasRenderingContext2D, map: ValleyMap, size: number): void {
  const toPx = (v: number) => (v / WORLD) * size;
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = '#6a4a28';
  ctx.lineWidth = Math.max(2, size / 420);
  for (const road of roadPolylines(map)) {
    ctx.beginPath();
    ctx.moveTo(toPx(road[0].x), toPx(road[0].z));
    for (let i = 1; i < road.length; i++) ctx.lineTo(toPx(road[i].x), toPx(road[i].z));
    ctx.stroke();
  }
  ctx.restore();

  for (const plot of map.plots) {
    const x = toPx(plot.x);
    const z = toPx(plot.z);
    const r = toPx(2.15);
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.strokeStyle = plot.expansion ? 'rgba(196, 154, 78, 0.55)' : 'rgba(186, 154, 92, 0.5)';
    ctx.lineWidth = Math.max(2, size / 380);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, z, r * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(90, 62, 32, 0.35)';
    ctx.lineWidth = Math.max(1, size / 700);
    ctx.stroke();
  }
}

interface Weights {
  grass: number;
  dirt: number;
  rock: number;
  sand: number;
  mud: number;
  forest: number;
}

function buildWeightGrid(map: ValleyMap, grid: number): Float32Array {
  const out = new Float32Array(grid * grid * 6);
  for (let gy = 0; gy < grid; gy++) {
    const z = ((gy + 0.5) / grid) * WORLD;
    for (let gx = 0; gx < grid; gx++) {
      const x = ((gx + 0.5) / grid) * WORLD;
      const w = baseWeights(map, x, z);
      const i = (gy * grid + gx) * 6;
      out[i] = w[0];
      out[i + 1] = w[1];
      out[i + 2] = w[2];
      out[i + 3] = w[3];
      out[i + 4] = w[4];
      out[i + 5] = w[5];
    }
  }
  return out;
}

function buildRiverGrid(map: ValleyMap, grid: number): Float32Array {
  const out = new Float32Array(grid * grid);
  for (let gy = 0; gy < grid; gy++) {
    const z = ((gy + 0.5) / grid) * WORLD;
    for (let gx = 0; gx < grid; gx++) {
      const x = ((gx + 0.5) / grid) * WORLD;
      out[gy * grid + gx] = riverDist(map, x, z);
    }
  }
  return out;
}

function buildRoadGrid(roads: { x: number; z: number }[][], grid: number): Float32Array {
  const out = new Float32Array(grid * grid);
  for (let gy = 0; gy < grid; gy++) {
    const z = ((gy + 0.5) / grid) * WORLD;
    for (let gx = 0; gx < grid; gx++) {
      const x = ((gx + 0.5) / grid) * WORLD;
      out[gy * grid + gx] = roadDistance(roads, x, z);
    }
  }
  return out;
}

function sampleWeights(gridData: Float32Array, grid: number, u: number, v: number, out: Float32Array): void {
  const fx = Math.max(0, Math.min(grid - 1.001, u * grid - 0.5));
  const fy = Math.max(0, Math.min(grid - 1.001, v * grid - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const x1 = Math.min(grid - 1, x0 + 1);
  const y1 = Math.min(grid - 1, y0 + 1);
  for (let c = 0; c < 6; c++) {
    const a = gridData[(y0 * grid + x0) * 6 + c];
    const b = gridData[(y0 * grid + x1) * 6 + c];
    const d = gridData[(y1 * grid + x0) * 6 + c];
    const e = gridData[(y1 * grid + x1) * 6 + c];
    out[c] = lerp(lerp(a, b, tx), lerp(d, e, tx), ty);
  }
}

function sampleGrid(data: Float32Array, grid: number, u: number, v: number): number {
  const fx = Math.max(0, Math.min(grid - 1.001, u * grid - 0.5));
  const fy = Math.max(0, Math.min(grid - 1.001, v * grid - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const x1 = Math.min(grid - 1, x0 + 1);
  const y1 = Math.min(grid - 1, y0 + 1);
  const a = data[y0 * grid + x0];
  const b = data[y0 * grid + x1];
  const c = data[y1 * grid + x0];
  const d = data[y1 * grid + x1];
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

function baseWeights(map: ValleyMap, x: number, z: number): Float32Array {
  const splat = sampleSplat(map, x, z);
  let grass = splat[0];
  let dirt = splat[1];
  let rock = splat[2];
  let sand = splat[3];
  let mud = 0;
  let forest = 0;
  const cx = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(x / CELL)));
  const cz = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(z / CELL)));
  const i = cz * MAP_CELLS + cx;
  const kind = map.cells[i];
  const n = hash2(cx * 13, cz * 7);
  grass *= 0.78 + n * 0.22;
  dirt += 0.1 + hash2(cx + 3, cz + 9) * 0.16;
  if (kind === 'forest') {
    forest = 0.7;
    grass *= 0.38;
    dirt += 0.14;
  }
  if (kind === 'mountain' || map.height[i] > 3.1) {
    rock = Math.max(rock, 0.62 + Math.min(0.35, (map.height[i] - 2.6) * 0.2));
    grass *= 0.22;
  }
  if (kind === 'water') {
    mud = 0.7;
    sand = 0.3;
    grass = 0;
    dirt = 0;
    rock = 0;
    forest = 0;
  }
  if (kind === 'bridge' || kind === 'ford') {
    dirt = 0.45;
    sand = 0.25;
    mud = 0.25;
    grass = 0.05;
    rock = 0;
  }
  const town = Math.min(dist(x, z, map.playerTown.x, map.playerTown.z), dist(x, z, map.enemyTown.x, map.enemyTown.z));
  if (town < 10.5) {
    const t = 1 - town / 10.5;
    dirt = Math.max(dirt, 0.42 + t * 0.48);
    grass *= 1 - t * 0.58;
  }
  const patch = hash2(Math.floor(x * 0.37), Math.floor(z * 0.41));
  if (patch > 0.72 && kind === 'grass') dirt += 0.22;
  if (patch < 0.18 && kind === 'grass') rock += 0.08;
  return normalizeWeights(grass, dirt, rock, sand, mud, forest);
}

function applyLocalWeights(
  map: ValleyMap,
  x: number,
  z: number,
  river: number,
  road: number,
  wts: Float32Array,
): void {
  const cx = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(x / CELL)));
  const cz = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(z / CELL)));
  const kind = map.cells[cz * MAP_CELLS + cx];
  let grass = wts[0];
  let dirt = wts[1];
  let rock = wts[2];
  let sand = wts[3];
  let mud = wts[4];
  let forest = wts[5];
  if (kind !== 'water' && river < 5.8) {
    const shore = 1 - river / 5.8;
    sand = Math.max(sand, shore * 0.58);
    mud = Math.max(mud, shore * 0.52);
    grass *= 1 - shore * 0.72;
  }
  if (road < 3.6 && kind !== 'water') {
    const t = 1 - road / 3.6;
    dirt = Math.max(dirt, 0.38 + t * 0.58);
    grass *= 1 - t * 0.86;
    forest *= 1 - t;
  }
  const sum = grass + dirt + rock + sand + mud + forest || 1;
  wts[0] = grass / sum;
  wts[1] = dirt / sum;
  wts[2] = rock / sum;
  wts[3] = sand / sum;
  wts[4] = mud / sum;
  wts[5] = forest / sum;
}

function buildShadeGrid(map: ValleyMap, grid: number): Float32Array {
  const out = new Float32Array(grid * grid);
  for (let gy = 0; gy < grid; gy++) {
    const z = ((gy + 0.5) / grid) * WORLD;
    for (let gx = 0; gx < grid; gx++) {
      const x = ((gx + 0.5) / grid) * WORLD;
      const h = heightAt(map, x, z);
      const hx = heightAt(map, x + 1.1, z) - heightAt(map, x - 1.1, z);
      const hz = heightAt(map, x, z + 1.1) - heightAt(map, x, z - 1.1);
      const slope = Math.hypot(hx, hz);
      out[gy * grid + gx] = 0.76 + h * 0.042 - slope * 0.085 + hx * 0.04 - hz * 0.022;
    }
  }
  return out;
}

function plotMaskFast(plots: ValleyMap['plots'], x: number, z: number): number {
  let best = 0;
  for (const plot of plots) {
    const dx = x - plot.x;
    const dz = z - plot.z;
    if (dx > 2.4 || dx < -2.4 || dz > 2.4 || dz < -2.4) continue;
    const d = Math.hypot(dx, dz);
    if (d > 1.7 && d < 2.35) best = Math.max(best, 0.55);
  }
  return best;
}

function fieldRects(map: ValleyMap): { x: number; z: number; rx: number; rz: number }[] {
  return [
    { x: map.playerTown.x + 8.5, z: map.playerTown.z + 7.2, rx: 5.4, rz: 3.6 },
    { x: map.playerTown.x - 9.2, z: map.playerTown.z + 4.4, rx: 4.6, rz: 3.2 },
    { x: map.enemyTown.x - 8.2, z: map.enemyTown.z - 6.6, rx: 5.2, rz: 3.4 },
    { x: map.enemyTown.x + 7.6, z: map.enemyTown.z - 4.8, rx: 4.4, rz: 3.0 },
  ];
}

function fieldMaskFast(fields: { x: number; z: number; rx: number; rz: number }[], x: number, z: number): number {
  let best = 0;
  for (const f of fields) {
    const dx = (x - f.x) / f.rx;
    const dz = (z - f.z) / f.rz;
    const d = dx * dx + dz * dz;
    if (d < 1) best = Math.max(best, (1 - d) * 0.72);
  }
  return best;
}

function sampleSplat(map: ValleyMap, x: number, z: number): [number, number, number, number] {
  const fx = Math.max(0, Math.min(MAP_CELLS - 1.001, x / CELL - 0.5));
  const fz = Math.max(0, Math.min(MAP_CELLS - 1.001, z / CELL - 0.5));
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const tz = fz - z0;
  const x1 = Math.min(MAP_CELLS - 1, x0 + 1);
  const z1 = Math.min(MAP_CELLS - 1, z0 + 1);
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const a = map.splat[(z0 * MAP_CELLS + x0) * 4 + c];
    const b = map.splat[(z0 * MAP_CELLS + x1) * 4 + c];
    const d = map.splat[(z1 * MAP_CELLS + x0) * 4 + c];
    const e = map.splat[(z1 * MAP_CELLS + x1) * 4 + c];
    out[c] = lerp(lerp(a, b, tx), lerp(d, e, tx), tz);
  }
  return out;
}

function normalizeWeights(grass: number, dirt: number, rock: number, sand: number, mud: number, forest: number): Float32Array {
  const sum = grass + dirt + rock + sand + mud + forest || 1;
  return new Float32Array([grass / sum, dirt / sum, rock / sum, sand / sum, mud / sum, forest / sum]);
}

function fieldMask(map: ValleyMap, x: number, z: number): number {
  const fields = [
    { x: map.playerTown.x + 8.5, z: map.playerTown.z + 7.2, rx: 5.4, rz: 3.6 },
    { x: map.playerTown.x - 9.2, z: map.playerTown.z + 4.4, rx: 4.6, rz: 3.2 },
    { x: map.enemyTown.x - 8.2, z: map.enemyTown.z - 6.6, rx: 5.2, rz: 3.4 },
    { x: map.enemyTown.x + 7.6, z: map.enemyTown.z - 4.8, rx: 4.4, rz: 3.0 },
  ];
  let best = 0;
  for (const f of fields) {
    const dx = (x - f.x) / f.rx;
    const dz = (z - f.z) / f.rz;
    const d = dx * dx + dz * dz;
    if (d < 1) best = Math.max(best, (1 - d) * 0.72);
  }
  return best;
}

function plotMask(map: ValleyMap, x: number, z: number): number {
  let best = 0;
  for (const plot of map.plots) {
    const d = dist(x, z, plot.x, plot.z);
    if (d > 1.7 && d < 2.35) best = Math.max(best, 0.55);
  }
  return best;
}

function roadPolylines(map: ValleyMap): { x: number; z: number }[][] {
  return [
    [map.playerTown, { x: 22.5 * CELL, z: 39 * CELL }, { x: 40.5 * CELL, z: 39 * CELL }],
    [map.enemyTown, { x: 58.5 * CELL, z: 39 * CELL }, { x: 40.5 * CELL, z: 39 * CELL }],
    [map.playerTown, map.enemyTown],
  ];
}

function roadDistance(roads: { x: number; z: number }[][], x: number, z: number): number {
  let best = 999;
  for (const road of roads) {
    for (let i = 0; i < road.length - 1; i++) {
      best = Math.min(best, distToSeg(x, z, road[i].x, road[i].z, road[i + 1].x, road[i + 1].z));
    }
  }
  return best;
}

function distToSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function riverDist(map: ValleyMap, x: number, z: number): number {
  const cx = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(x / CELL)));
  let best = 99;
  for (let dz = -6; dz <= 6; dz++) {
    const cz = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(z / CELL) + dz));
    if (map.cells[cz * MAP_CELLS + cx] === 'water') {
      best = Math.min(best, Math.abs(z - (cz + 0.5) * CELL));
    }
  }
  return best;
}

function riverCenterZ(x: number): number {
  const cx = x / CELL;
  return (39 + Math.sin(cx * 0.18) * 3.2 + Math.sin(cx * 0.07) * 1.6) * CELL;
}

function bakeWaterMask(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const out = image.data;
  for (let py = 0; py < size; py++) {
    const z = ((py + 0.5) / size) * WORLD;
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * WORLD;
      const dist = Math.abs(z - riverCenterZ(x));
      const edge = 1 - smoothstep(CELL * 2.05, CELL * 3.25, dist);
      const i = (py * size + px) * 4;
      const v = Math.round(edge * 255);
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texMask = new THREE.CanvasTexture(canvas);
  texMask.colorSpace = THREE.NoColorSpace;
  texMask.flipY = false;
  texMask.wrapS = THREE.ClampToEdgeWrapping;
  texMask.wrapT = THREE.ClampToEdgeWrapping;
  texMask.minFilter = THREE.LinearFilter;
  texMask.magFilter = THREE.LinearFilter;
  texMask.needsUpdate = true;
  return texMask;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function makeWater(_map: ValleyMap, preset: QualityPreset): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const z0 = 30 * CELL;
  const z1 = 48 * CELL;
  const segsX = preset.id === 'low' ? 64 : 112;
  const segsZ = preset.id === 'low' ? 18 : 32;
  const geo = new THREE.PlaneGeometry(WORLD, z1 - z0, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);

  const foam = repeatTex('./assets/ground/foam.webp', preset.anisotropy);
  const mask = bakeWaterMask();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x1b5f78) },
      uShallow: { value: new THREE.Color(0x6eb8ae) },
      uFoam: { value: foam },
      uMask: { value: mask },
      uSun: { value: new THREE.Vector3(-0.42, 0.55, 0.2) },
      uWorld: { value: WORLD },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv; varying float vWave; varying vec3 vWorld;
      void main(){
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 0.18 + uTime * 1.15) * 0.06 + cos(p.z * 0.16 + uTime * 0.85) * 0.045;
        p.y += w; vWave = w;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 uDeep; uniform vec3 uShallow; uniform float uTime; uniform sampler2D uFoam; uniform sampler2D uMask; uniform vec3 uSun; uniform float uWorld;
      varying vec2 vUv; varying float vWave; varying vec3 vWorld;
      void main(){
        float mask = texture2D(uMask, vec2(vWorld.x / uWorld, vWorld.z / uWorld)).r;
        if (mask < 0.04) discard;
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(0.0, viewDir.y), 2.2);
        float shore = 1.0 - smoothstep(0.42, 0.92, mask);
        vec3 col = mix(uDeep, uShallow, 0.34 + vWave * 2.2 + shore * 0.28);
        float spark = pow(max(0.0, dot(reflect(-uSun, vec3(0.0,1.0,0.0)), viewDir)), 42.0);
        col += vec3(1.0, 0.92, 0.72) * spark * 0.5;
        col += fres * 0.14;
        float foamTex = texture2D(uFoam, vWorld.xz * 0.045 + vec2(uTime * 0.025, -uTime * 0.018)).a;
        float foam = shore * (0.28 + foamTex * 0.85);
        col = mix(col, vec3(0.93, 0.96, 0.94), foam);
        gl_FragColor = vec4(col, mask * 0.9);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(WORLD / 2, 0.48, (z0 + z1) / 2);
  mesh.renderOrder = 1;
  return { mesh, mat };
}

function makeWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8a5a32';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#7a4e2a' : '#946338';
    ctx.fillRect(0, y, 128, 15);
    ctx.fillStyle = 'rgba(60, 36, 18, 0.35)';
    ctx.fillRect(0, y + 14, 128, 2);
    for (let x = 8; x < 128; x += 28) {
      ctx.fillStyle = 'rgba(48, 28, 14, 0.28)';
      ctx.fillRect(x, y + 3, 2, 10);
    }
  }
  const texWood = new THREE.CanvasTexture(canvas);
  texWood.colorSpace = THREE.SRGBColorSpace;
  texWood.wrapS = THREE.RepeatWrapping;
  texWood.wrapT = THREE.RepeatWrapping;
  texWood.repeat.set(2, 6);
  return texWood;
}

function makeBridges(map: ValleyMap): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.78, metalness: 0.02 });
  const rail = new THREE.MeshStandardMaterial({ color: 0x6a4324, roughness: 0.74 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.9 });
  for (const cx of [22, 58]) {
    let minZ = MAP_CELLS;
    let maxZ = 0;
    for (let cz = 0; cz < MAP_CELLS; cz++) {
      if (map.cells[cz * MAP_CELLS + cx] === 'bridge') {
        minZ = Math.min(minZ, cz);
        maxZ = Math.max(maxZ, cz);
      }
    }
    if (maxZ < minZ) continue;
    const x = (cx + 0.5) * CELL;
    const z = ((minZ + maxZ + 1) / 2) * CELL;
    const len = (maxZ - minZ + 1) * CELL + 0.6;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(CELL * 1.85, 0.2, len), wood);
    deck.position.set(x, 0.92, z);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    for (const side of [-1.05, 1.05]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, len), rail);
      r.position.set(x + side, 1.42, z);
      r.castShadow = true;
      g.add(r);
      const posts = Math.max(4, Math.round(len / 2.2));
      for (let i = 0; i <= posts; i++) {
        const pz = z - len / 2 + (i / posts) * len;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.12), rail);
        post.position.set(x + side, 1.18, pz);
        post.castShadow = true;
        g.add(post);
      }
    }
    for (const end of [-1, 1]) {
      const abutment = new THREE.Mesh(new THREE.BoxGeometry(CELL * 2.15, 0.55, 1.15), stone);
      abutment.position.set(x, 0.62, z + end * (len / 2 - 0.2));
      abutment.receiveShadow = true;
      abutment.castShadow = true;
      g.add(abutment);
    }
  }
  return g;
}

const BORDER_PAD = 22;

function skirtHeight(map: ValleyMap, x: number, z: number): number {
  const cx = THREE.MathUtils.clamp(x, 0.2, WORLD - 0.2);
  const cz = THREE.MathUtils.clamp(z, 0.2, WORLD - 0.2);
  const edgeH = heightAt(map, cx, cz);
  const dx = x < 0 ? -x : x > WORLD ? x - WORLD : 0;
  const dz = z < 0 ? -z : z > WORLD ? z - WORLD : 0;
  const d = Math.hypot(dx, dz);
  if (d <= 0.001) return edgeH;
  const t = Math.min(1, d / BORDER_PAD);
  const ridge = Math.sin(x * 0.19 + z * 0.13) * 0.85 + Math.cos(x * 0.07 - z * 0.11) * 0.45;
  return edgeH * (1 - t * 0.42) + ridge * (1 - t * 0.3) - t * 3.1;
}

function makeBorder(map: ValleyMap, preset: QualityPreset): { group: THREE.Group; sway: WorldBuild['sway'] } {
  const group = new THREE.Group();
  const size = WORLD + BORDER_PAD * 2;
  const segs = preset.id === 'low' ? 36 : 56;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + WORLD / 2;
    const z = pos.getZ(i) + WORLD / 2;
    const inside = x > 0.4 && x < WORLD - 0.4 && z > 0.4 && z < WORLD - 0.4;
    const y = inside
      ? heightAt(map, THREE.MathUtils.clamp(x, 0.2, WORLD - 0.2), THREE.MathUtils.clamp(z, 0.2, WORLD - 0.2)) - 0.45
      : skirtHeight(map, x, z);
    pos.setY(i, y);
    const dx = x < 0 ? -x : x > WORLD ? x - WORLD : 0;
    const dz = z < 0 ? -z : z > WORLD ? z - WORLD : 0;
    const fade = inside ? 0 : Math.min(1, Math.hypot(dx, dz) / BORDER_PAD);
    const shade = 0.62 - fade * 0.28;
    colors[i * 3] = shade * 0.78;
    colors[i * 3 + 1] = shade * 0.92;
    colors[i * 3 + 2] = shade * 0.62;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const forest = repeatTex('./assets/ground/forest.webp', preset.anisotropy);
  forest.repeat.set(18, 18);
  const skirt = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: forest,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );
  skirt.position.set(WORLD / 2, 0, WORLD / 2);
  skirt.receiveShadow = true;
  group.add(skirt);

  const treeCount = preset.id === 'low' ? 160 : 260;
  const treeSprite = billboard(treeArt(1), 1);
  const treeGeo = new THREE.PlaneGeometry(1, 1);
  treeGeo.translate(0, 0.5, 0);
  const trees = new THREE.InstancedMesh(
    treeGeo,
    new THREE.MeshBasicMaterial({
      map: (treeSprite.material as THREE.SpriteMaterial).map,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    treeCount,
  );
  const dummy = new THREE.Object3D();
  const phases = new Float32Array(treeCount);
  const bases = new Float32Array(treeCount * 3);
  const scales = new Float32Array(treeCount * 2);
  let n = 0;
  for (let i = 0; i < treeCount; i++) {
    const side = i % 4;
    const along = ((i * 17 + (i % 7) * 9) % 1000) / 1000;
    const outward = i % 5 === 0;
    const depth = outward ? 0.8 + (i % 5) * 1.7 + hash2(i, side) * 1.6 : 1.6 + (i % 7) * 1.35;
    const x = side === 0 ? (outward ? -depth : depth) : side === 1 ? (outward ? WORLD + depth : WORLD - depth) : along * WORLD;
    const z = side === 2 ? (outward ? -depth : depth) : side === 3 ? (outward ? WORLD + depth : WORLD - depth) : along * WORLD;
    const px = side <= 1 ? x : THREE.MathUtils.clamp(x + (hash2(i, 3) - 0.5) * 3.2, -BORDER_PAD + 1, WORLD + BORDER_PAD - 1);
    const pz = side >= 2 ? z : THREE.MathUtils.clamp(z + (hash2(i, 5) - 0.5) * 3.2, -BORDER_PAD + 1, WORLD + BORDER_PAD - 1);
    const h = 5.4 + (i % 6) * 0.42;
    const y = px < 0 || pz < 0 || px > WORLD || pz > WORLD
      ? skirtHeight(map, px, pz)
      : heightAt(map, THREE.MathUtils.clamp(px, 0.3, WORLD - 0.3), THREE.MathUtils.clamp(pz, 0.3, WORLD - 0.3));
    dummy.position.set(px, y, pz);
    dummy.scale.set(h * 0.82, h, 1);
    dummy.rotation.set(0, 0.4, 0);
    dummy.updateMatrix();
    trees.setMatrixAt(n, dummy.matrix);
    phases[n] = px * 0.3 + pz;
    bases[n * 3] = px;
    bases[n * 3 + 1] = y;
    bases[n * 3 + 2] = pz;
    scales[n * 2] = h * 0.82;
    scales[n * 2 + 1] = h;
    n += 1;
  }
  trees.count = n;
  trees.frustumCulled = false;
  group.add(trees);

  const rockSprite = billboard(propArt('rock', 0), 1);
  const rockGeo = new THREE.PlaneGeometry(1, 1);
  rockGeo.translate(0, 0.5, 0);
  const rocks = new THREE.InstancedMesh(
    rockGeo,
    new THREE.MeshBasicMaterial({
      map: (rockSprite.material as THREE.SpriteMaterial).map,
      transparent: true,
      alphaTest: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    48,
  );
  let r = 0;
  for (let i = 0; i < 48; i++) {
    const side = i % 4;
    const along = ((i * 23) % 100) / 100;
    const depth = 1.4 + (i % 4) * 1.8;
    const x = side === 0 ? -depth : side === 1 ? WORLD + depth : along * WORLD;
    const z = side === 2 ? -depth : side === 3 ? WORLD + depth : along * WORLD;
    const h = 1.3 + (i % 3) * 0.35;
    dummy.position.set(x, skirtHeight(map, x, z), z);
    dummy.scale.set(h * 1.15, h, 1);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.updateMatrix();
    rocks.setMatrixAt(r++, dummy.matrix);
  }
  rocks.count = r;
  rocks.frustumCulled = false;
  group.add(rocks);

  return {
    group,
    sway: [{ mesh: trees, phases, bases, scales }],
  };
}

function makeFords(map: ValleyMap): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xc2b08a, roughness: 0.95 });
  for (let cz = 0; cz < MAP_CELLS; cz++) {
    for (let cx = 0; cx < MAP_CELLS; cx++) {
      if (map.cells[cz * MAP_CELLS + cx] !== 'ford') continue;
      if ((cx + cz) % 2 !== 0) continue;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), mat);
      stone.position.set((cx + 0.5) * CELL, 0.42, (cz + 0.5) * CELL);
      stone.scale.set(1.2, 0.45, 1.0);
      stone.receiveShadow = true;
      g.add(stone);
    }
  }
  return g;
}

function makeTrees(map: ValleyMap, preset: QualityPreset): {
  meshes: THREE.InstancedMesh[];
  index: Int32Array[];
  scale: Float32Array[];
  stumps: THREE.InstancedMesh;
  sway: WorldBuild['sway'];
} {
  const buckets: { tree: ValleyMap['trees'][number]; index: number }[][] = [[], [], []];
  const limit = Math.min(map.trees.length, preset.treeBudget);
  for (let i = 0; i < limit; i++) buckets[map.trees[i].kind % 3].push({ tree: map.trees[i], index: i });
  const meshes: THREE.InstancedMesh[] = [];
  const index: Int32Array[] = [];
  const scale: Float32Array[] = [];
  const sway: WorldBuild['sway'] = [];
  const dummy = new THREE.Object3D();
  buckets.forEach((list, kind) => {
    if (!list.length) return;
    const sprite = billboard(treeArt(kind), 1);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: (sprite.material as THREE.SpriteMaterial).map,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.castShadow = preset.shadows;
    mesh.frustumCulled = true;
    const phases = new Float32Array(list.length);
    const bases = new Float32Array(list.length * 3);
    const scales = new Float32Array(list.length * 2);
    const ids = new Int32Array(list.length);
    list.forEach((entry, i) => {
      const tree = entry.tree;
      const h = 4.3 * tree.s;
      dummy.position.set(tree.x, heightAt(map, tree.x, tree.z), tree.z);
      dummy.scale.set(h * 0.85, h, 1);
      dummy.rotation.set(0, (tree.x + tree.z) * 0.15, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      phases[i] = tree.x * 0.3 + tree.z;
      bases[i * 3] = tree.x;
      bases[i * 3 + 1] = dummy.position.y;
      bases[i * 3 + 2] = tree.z;
      scales[i * 2] = h * 0.85;
      scales[i * 2 + 1] = h;
      ids[i] = entry.index;
    });
    mesh.instanceMatrix.needsUpdate = true;
    meshes.push(mesh);
    index.push(ids);
    scale.push(scales.slice());
    sway.push({ mesh, phases, bases, scales });
  });

  const stumpSprite = billboard('./assets/world/stump.webp', 1);
  const stumpGeo = new THREE.PlaneGeometry(1, 1);
  stumpGeo.translate(0, 0.5, 0);
  const stumps = new THREE.InstancedMesh(
    stumpGeo,
    new THREE.MeshBasicMaterial({
      map: (stumpSprite.material as THREE.SpriteMaterial).map,
      transparent: true,
      alphaTest: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    Math.max(1, limit),
  );
  stumps.count = 0;
  stumps.frustumCulled = false;
  return { meshes, index, scale, stumps, sway };
}

export function syncTrees(world: WorldBuild, map: ValleyMap): void {
  const dummy = new THREE.Object3D();
  let stumpCount = 0;
  for (let m = 0; m < world.treeMeshes.length; m++) {
    const ids = world.treeIndex[m];
    const base = world.treeScale[m];
    const sway = world.sway.find((group) => group.mesh === world.treeMeshes[m]);
    if (!sway) continue;
    for (let i = 0; i < ids.length; i++) {
      const tree = map.trees[ids[i]] as ValleyMap['trees'][number] & { alive?: boolean };
      const alive = tree?.alive !== false;
      sway.scales[i * 2] = alive ? base[i * 2] : 0;
      sway.scales[i * 2 + 1] = alive ? base[i * 2 + 1] : 0;
      if (!alive && tree && stumpCount < world.stumps.instanceMatrix.count) {
        dummy.position.set(tree.x, heightAt(map, tree.x, tree.z), tree.z);
        dummy.scale.set(1.15 * tree.s, 1.05 * tree.s, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        world.stumps.setMatrixAt(stumpCount, dummy.matrix);
        stumpCount += 1;
      }
    }
  }
  world.stumps.count = stumpCount;
  world.stumps.instanceMatrix.needsUpdate = true;
}

function makeProps(map: ValleyMap, preset: QualityPreset): {
  meshes: THREE.InstancedMesh[];
  sway: WorldBuild['sway'];
} {
  type Item = { x: number; z: number; path: string; h: number; sway: boolean };
  const items: Item[] = [];
  map.props.slice(0, preset.propBudget).forEach((prop, i) => {
    const path = propArt(prop.kind, i);
    const h = prop.kind === 'rock' ? 1.25 * prop.s : 1.55 * prop.s;
    items.push({ x: prop.x, z: prop.z, path, h, sway: prop.kind !== 'rock' });
  });

  const extras: { kind: string; x: number; z: number; h: number }[] = [
    { kind: 'campfire', x: map.playerTown.x - 3.2, z: map.playerTown.z - 5.8, h: 1.4 },
    { kind: 'fence', x: map.playerTown.x + 6.4, z: map.playerTown.z - 3.4, h: 1.5 },
    { kind: 'wheat', x: map.playerTown.x + 8.6, z: map.playerTown.z + 7.0, h: 1.7 },
    { kind: 'wheat', x: map.playerTown.x + 10.1, z: map.playerTown.z + 6.2, h: 1.6 },
    { kind: 'wheat', x: map.playerTown.x - 9.0, z: map.playerTown.z + 4.6, h: 1.55 },
    { kind: 'flowers', x: map.playerTown.x + 3.4, z: map.playerTown.z + 6.2, h: 1.2 },
    { kind: 'flowers', x: map.playerTown.x - 4.6, z: map.playerTown.z + 3.1, h: 1.15 },
    { kind: 'ruin', x: 34 * CELL, z: 52 * CELL, h: 2.8 },
    { kind: 'ruin', x: 48 * CELL, z: 28 * CELL, h: 2.6 },
    { kind: 'campfire', x: map.enemyTown.x + 3.6, z: map.enemyTown.z + 5.0, h: 1.4 },
    { kind: 'fence', x: map.enemyTown.x - 6.1, z: map.enemyTown.z + 3.2, h: 1.5 },
    { kind: 'wheat', x: map.enemyTown.x - 8.0, z: map.enemyTown.z - 6.4, h: 1.65 },
    { kind: 'wheat', x: map.enemyTown.x + 7.4, z: map.enemyTown.z - 4.6, h: 1.55 },
    { kind: 'flowers', x: map.enemyTown.x - 3.2, z: map.enemyTown.z - 5.4, h: 1.15 },
  ];
  extras.forEach((e, i) => items.push({ x: e.x, z: e.z, path: propArt(e.kind, i), h: e.h, sway: e.kind === 'wheat' || e.kind === 'flowers' }));

  for (let i = 0; i < 28; i++) {
    const x = 18 + ((i * 17) % 150);
    const z = 18 + ((i * 29) % 150);
    if (Math.abs(z - 39 * CELL) < 8) continue;
    items.push({
      x,
      z,
      path: propArt(i % 3 === 0 ? 'flowers' : i % 3 === 1 ? 'bush' : 'rock', i),
      h: i % 3 === 2 ? 1.1 : 1.25,
      sway: i % 3 !== 2,
    });
  }

  const byPath = new Map<string, Item[]>();
  for (const item of items) {
    const list = byPath.get(item.path) ?? [];
    list.push(item);
    byPath.set(item.path, list);
  }
  const meshes: THREE.InstancedMesh[] = [];
  const sway: WorldBuild['sway'] = [];
  const dummy = new THREE.Object3D();
  for (const [path, list] of byPath) {
    const sprite = billboard(path, 1);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: (sprite.material as THREE.SpriteMaterial).map,
      transparent: true,
      alphaTest: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.frustumCulled = true;
    const phases = new Float32Array(list.length);
    const bases = new Float32Array(list.length * 3);
    const scales = new Float32Array(list.length * 2);
    let anySway = false;
    list.forEach((item, i) => {
      dummy.position.set(item.x, heightAt(map, item.x, item.z), item.z);
      dummy.scale.set(item.h * 0.9, item.h, 1);
      dummy.rotation.set(0, item.x * 0.2, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      phases[i] = item.x + item.z;
      bases[i * 3] = item.x;
      bases[i * 3 + 1] = dummy.position.y;
      bases[i * 3 + 2] = item.z;
      scales[i * 2] = item.h * 0.9;
      scales[i * 2 + 1] = item.h;
      if (item.sway) anySway = true;
    });
    mesh.instanceMatrix.needsUpdate = true;
    meshes.push(mesh);
    if (anySway) sway.push({ mesh, phases, bases, scales });
  }
  return { meshes, sway };
}

function makeAmbient(map: ValleyMap, preset: QualityPreset): {
  group: THREE.Group;
  birds: WorldBuild['birds'];
  leaves: THREE.Points;
} {
  const group = new THREE.Group();
  const birds: WorldBuild['birds'] = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a241c, side: THREE.DoubleSide });
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.28, 0, 0, 0, 0.04, 0.08, 0.28, 0, 0], 3));
  const count = preset.id === 'low' ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(birdGeo, birdMat);
    group.add(mesh);
    birds.push({
      mesh,
      radius: 18 + (i % 4) * 7,
      speed: 0.18 + (i % 3) * 0.05,
      phase: i * 0.8,
      y: 8 + (i % 3) * 1.4,
    });
  }

  const leafCount = preset.id === 'low' ? 40 : 90;
  const positions = new Float32Array(leafCount * 3);
  for (let i = 0; i < leafCount; i++) {
    const tree = map.trees[i % Math.max(1, map.trees.length)];
    positions[i * 3] = tree?.x ?? WORLD * 0.5;
    positions[i * 3 + 1] = 3 + (i % 5);
    positions[i * 3 + 2] = tree?.z ?? WORLD * 0.5;
  }
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const leaves = new THREE.Points(
    leafGeo,
    new THREE.PointsMaterial({ color: 0xc4a24a, size: 0.18, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  group.add(leaves);
  return { group, birds, leaves };
}

export function swayInstances(
  sway: WorldBuild['sway'],
  time: number,
  amount: number,
  camera: THREE.Camera,
): void {
  const dummy = new THREE.Object3D();
  const cam = camera.position;
  for (const group of sway) {
    const count = group.mesh.count;
    for (let i = 0; i < count; i++) {
      const x = group.bases[i * 3];
      const y = group.bases[i * 3 + 1];
      const z = group.bases[i * 3 + 2];
      dummy.position.set(x, y, z);
      dummy.scale.set(group.scales[i * 2], group.scales[i * 2 + 1], 1);
      dummy.rotation.set(0, Math.atan2(cam.x - x, cam.z - z), Math.sin(time * 1.25 + group.phases[i]) * amount);
      dummy.updateMatrix();
      group.mesh.setMatrixAt(i, dummy.matrix);
    }
    group.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function tickAmbient(world: WorldBuild, time: number): void {
  const cx = WORLD * 0.5;
  const cz = WORLD * 0.5;
  for (const bird of world.birds) {
    const a = time * bird.speed + bird.phase;
    bird.mesh.position.set(cx + Math.cos(a) * bird.radius, bird.y + Math.sin(time * 2 + bird.phase) * 0.35, cz + Math.sin(a * 0.85) * bird.radius);
    bird.mesh.rotation.y = -a;
    bird.mesh.scale.y = 0.7 + Math.abs(Math.sin(time * 10 + bird.phase)) * 0.6;
  }
  const pos = world.leaves.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i) - 0.012;
    let x = pos.getX(i) + Math.sin(time * 1.4 + i) * 0.01;
    if (y < 0.4) y = 4.2 + (i % 4) * 0.3;
    pos.setXYZ(i, x, y, pos.getZ(i));
  }
  pos.needsUpdate = true;
}

async function loadPixels(src: string): Promise<ImageData> {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`failed to load ${src}`);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function toTile(data: ImageData): Tile {
  return { w: data.width, h: data.height, data: data.data };
}

function sampleNearest(tile: Tile, u: number, v: number, out: [number, number, number]): void {
  const fu = u - Math.floor(u);
  const fv = v - Math.floor(v);
  const x = Math.min(tile.w - 1, (fu * tile.w) | 0);
  const y = Math.min(tile.h - 1, (fv * tile.h) | 0);
  const i = (y * tile.w + x) * 4;
  out[0] = tile.data[i];
  out[1] = tile.data[i + 1];
  out[2] = tile.data[i + 2];
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash2(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, v));
}
