import { drawLayer, drawMap, drawSprite, hasArt } from './art';
import { drawFittedText } from '../ui/fit-text';
import { drawTilemap } from './tilemap';
import type { Battle, Faction } from './battle';
import { distanceToPath, placeCheck, pointOnPath, type BattleMap } from './path';

const uiArt = new Map<string, HTMLImageElement>();

function uiImage(name: string): HTMLImageElement | null {
  const cached = uiArt.get(name);
  if (cached) return cached.complete && cached.naturalWidth ? cached : null;
  const image = new Image();
  image.src = `./assets/ui/${name}.png`;
  uiArt.set(name, image);
  return null;
}

function tileX(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
): void {
  for (let x = 0; x < dw; x += sw) {
    const w = Math.min(sw, dw - x);
    ctx.drawImage(image, sx, sy, w, sh, dx + x, dy, w, sh);
  }
}

function drawHealthBar(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, ratio: number): void {
  const base = uiImage('bar');
  const fill = uiImage('bar-fill');
  const cap = 24;
  const w = Math.max(cap * 2 + 16, Math.round(width));
  const h = 51;
  const left = Math.round(x - w / 2);
  const top = Math.round(y);
  ctx.imageSmoothingEnabled = false;
  if (base) {
    const mid = Math.max(1, base.width - cap * 2);
    ctx.drawImage(base, 0, 0, cap, base.height, left, top, cap, h);
    tileX(ctx, base, cap, 0, mid, base.height, left + cap, top, w - cap * 2);
    ctx.drawImage(base, base.width - cap, 0, cap, base.height, left + w - cap, top, cap, h);
  } else {
    ctx.fillStyle = '#2a1c12';
    ctx.fillRect(left, top, w, 8);
  }
  const fillW = Math.max(0, Math.round((w - 16) * Math.max(0, Math.min(1, ratio))));
  if (fill && fillW > 0) tileX(ctx, fill, 0, 0, fill.width, fill.height, left + 8, top + 11, fillW);
  else if (fillW > 0) {
    ctx.fillStyle = '#d4543c';
    ctx.fillRect(left + 8, top + 14, fillW, 24);
  }
}

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.fillStyle = 'rgba(20, 14, 8, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, w, w * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

function hill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.bezierCurveTo(x - w * 0.4, y - h, x + w * 0.3, y - h * 1.1, x + w, y);
  ctx.closePath();
  ctx.fill();
}

const grounds = new Map<string, HTMLCanvasElement>();

let overview: HTMLCanvasElement | null = null;

export type Biome = 'snow' | 'forest' | 'desert' | 'beach' | 'island';

export function biomeForTown(town: string): Biome {
  if (town === 'rizhon') return 'snow';
  if (town === 'telka') return 'forest';
  if (town === 'batyah') return 'desert';
  if (town === 'amsterdam') return 'beach';
  return 'island';
}

function biomeColor(biome: Biome, n: number, m: number): [number, number, number] {
  if (biome === 'snow') return [198 + n * 28, 214 + n * 22, 226 + m * 16];
  if (biome === 'desert') return [196 + n * 28, 158 + n * 22, 86 + m * 14];
  if (biome === 'beach') return [214 + n * 18, 196 + n * 16, 132 + m * 12];
  if (biome === 'island') return [42 + n * 24, 118 + n * 30, 92 + m * 16];
  return [46 + n * 38 + m * 12, 78 + n * 42, 38 + n * 16];
}

export function paintWorldFallback(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bands: Biome[] = ['snow', 'forest', 'desert', 'beach', 'island'];
  const bandH = h / bands.length;
  for (let i = 0; i < bands.length; i++) {
    paintGround(ctx, w, bandH + 8, 11 + i, [], bands[i], 0, i * bandH);
  }
  ctx.fillStyle = 'rgba(36, 92, 128, 0.55)';
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
}

export function drawOverview(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (!overview) {
    overview = document.createElement('canvas');
    overview.width = Math.max(1, Math.floor(w / 4));
    overview.height = Math.max(1, Math.floor(h / 4));
    const mini = overview.getContext('2d')!;
    paintWorldFallback(mini, overview.width, overview.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(overview, 0, 0, w, h);
}

export function paintGround(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  water: { x: number; y: number; w: number; h: number }[] = [],
  biome: Biome = 'forest',
  dx = 0,
  dy = 0,
): void {
  const cacheKey = `${Math.round(w)}x${Math.round(h)}:${seed}:${biome}`;
  let canvas = grounds.get(cacheKey);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(w / 4));
    canvas.height = Math.max(1, Math.floor(h / 4));
    const image = canvas.getContext('2d')!.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const n = noise(x * 0.08 + seed, y * 0.08);
        const m = noise(x * 0.21 + 8, y * 0.21);
        const i = (y * image.width + x) * 4;
        const [r, g, b] = biomeColor(biome, n, m);
        image.data[i] = r;
        image.data[i + 1] = g;
        image.data[i + 2] = b;
        image.data[i + 3] = 255;
      }
    }
    canvas.getContext('2d')!.putImageData(image, 0, 0);
    grounds.set(cacheKey, canvas);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, dx, dy, w, h);
  const hillA = biome === 'snow' ? 'rgba(168, 188, 206, 0.55)' : biome === 'desert' ? 'rgba(168, 124, 62, 0.45)' : biome === 'beach' ? 'rgba(92, 156, 168, 0.35)' : 'rgba(62, 92, 48, 0.55)';
  const hillB = biome === 'snow' ? 'rgba(140, 164, 186, 0.5)' : biome === 'desert' ? 'rgba(148, 104, 48, 0.4)' : 'rgba(48, 74, 40, 0.5)';
  hill(ctx, dx + w * 0.18, dy + h * 0.72, w * 0.22, h * 0.16, hillA);
  hill(ctx, dx + w * 0.78, dy + h * 0.28, w * 0.2, h * 0.14, hillB);
  hill(ctx, dx + w * 0.52, dy + h * 0.86, w * 0.28, h * 0.12, biome === 'snow' ? 'rgba(220, 230, 238, 0.4)' : 'rgba(86, 78, 42, 0.35)');
  for (const rect of water) paintWater(ctx, rect.x, rect.y, rect.w, rect.h, 0);
}

export function paintWater(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, time: number): void {
  ctx.fillStyle = '#2d5d72';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(186, 220, 214, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    for (let px = x; px <= x + w; px += 12) {
      const py = y + 10 + i * 12 + Math.sin(px * 0.04 + time * 1.6 + i) * 3;
      if (px === x) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

export function paintRoad(ctx: CanvasRenderingContext2D, path: [number, number][], width: number, sx: number, sy: number, biome: Biome = 'forest'): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = biome === 'snow' ? '#8a93a0' : biome === 'desert' ? '#8a6230' : '#6d5434';
  ctx.lineWidth = width * sx + 10;
  strokePath(ctx, path, sx, sy);
  ctx.strokeStyle = biome === 'snow' ? '#e4edf4' : biome === 'desert' ? '#e0c27a' : biome === 'beach' || biome === 'island' ? '#d8c48a' : '#c2a36a';
  ctx.lineWidth = width * sx;
  strokePath(ctx, path, sx, sy);
  ctx.strokeStyle = 'rgba(90, 64, 32, 0.35)';
  ctx.lineWidth = 2;
  strokePath(ctx, path, sx, sy);
}

function strokePath(ctx: CanvasRenderingContext2D, path: [number, number][], sx: number, sy: number): void {
  ctx.beginPath();
  path.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point[0] * sx, point[1] * sy);
    else ctx.lineTo(point[0] * sx, point[1] * sy);
  });
  ctx.stroke();
}

export function paintTree(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, time: number, biome: Biome = 'forest'): void {
  const sway = Math.sin(time * 1.3 + x * 0.01) * 2 * scale;
  shadow(ctx, x, y, 16 * scale);
  if (biome === 'desert') {
    ctx.fillStyle = '#3f7a3a';
    ctx.fillRect(x - 3 * scale, y - 28 * scale, 6 * scale, 28 * scale);
    ctx.fillRect(x - 12 * scale, y - 20 * scale, 8 * scale, 4 * scale);
    ctx.fillRect(x + 4 * scale, y - 16 * scale, 8 * scale, 4 * scale);
    return;
  }
  ctx.fillStyle = biome === 'snow' ? '#4a3a32' : '#5a3a22';
  ctx.fillRect(x - 3 * scale, y - 22 * scale, 6 * scale, 22 * scale);
  const leaf = biome === 'snow' ? ['#dce8f0', '#c5d6e4', '#eef4f8'] : biome === 'beach' || biome === 'island' ? ['#2f7a48', '#3f9a58', '#67b86a'] : ['#2f5a32', '#3f7340', '#568a4a'];
  ctx.fillStyle = leaf[0];
  canopy(ctx, x + sway, y - 28 * scale, 18 * scale);
  ctx.fillStyle = leaf[1];
  canopy(ctx, x - 6 * scale + sway, y - 36 * scale, 14 * scale);
  ctx.fillStyle = leaf[2];
  canopy(ctx, x + 5 * scale + sway, y - 40 * scale, 11 * scale);
}

function canopy(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.bezierCurveTo(x + r, y - r * 0.4, x + r * 0.8, y + r * 0.5, x, y + r * 0.35);
  ctx.bezierCurveTo(x - r * 0.8, y + r * 0.5, x - r, y - r * 0.4, x, y - r);
  ctx.fill();
}

export function paintTower(ctx: CanvasRenderingContext2D, x: number, y: number, faction: Faction, line: string, scale = 1): void {
  shadow(ctx, x, y, 18 * scale);
  const body = faction === 'humans' ? '#3d6498' : '#8d3a32';
  const trim = '#d8c48a';
  ctx.fillStyle = '#4a3424';
  ctx.fillRect(x - 16 * scale, y - 8 * scale, 32 * scale, 10 * scale);
  ctx.fillStyle = body;
  ctx.fillRect(x - 13 * scale, y - 34 * scale, 26 * scale, 28 * scale);
  ctx.fillStyle = trim;
  ctx.fillRect(x - 16 * scale, y - 40 * scale, 32 * scale, 8 * scale);
  ctx.fillStyle = '#2a1c12';
  ctx.fillRect(x - 4 * scale, y - 22 * scale, 8 * scale, 12 * scale);
  if (line === 'artillery') {
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(x + 8 * scale, y - 30 * scale, 16 * scale, 5 * scale);
  } else if (line === 'magic') {
    ctx.fillStyle = '#c9b6ff';
    ctx.beginPath();
    ctx.moveTo(x, y - 54 * scale);
    ctx.lineTo(x + 6 * scale, y - 42 * scale);
    ctx.lineTo(x - 6 * scale, y - 42 * scale);
    ctx.fill();
  } else if (line === 'ranged') {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 10 * scale, y - 46 * scale);
    ctx.lineTo(x + 10 * scale, y - 46 * scale);
    ctx.stroke();
  }
}

export function paintUnit(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, faction: Faction, time: number, tier = 1, elite = false): void {
  const bob = Math.sin(time * 8 + x) * 1.4;
  const tall = (kind === 'tyrant' ? 3.1 : kind === 'boss' ? 1.7 : kind === 'brute' || kind === 'siege' ? 1.25 : kind === 'runner' ? 0.85 : 1) * (1 + (tier - 1) * 0.08);
  shadow(ctx, x, y, 10 * tall);
  const cloth = kind === 'tyrant' ? '#4a1830' : tier >= 3 ? (faction === 'humans' ? '#5a2a62' : '#2f6a4a') : faction === 'humans' ? '#8d3a32' : '#3d6498';
  ctx.fillStyle = '#3a2a22';
  ctx.fillRect(x - 4 * tall, y - 10 * tall + bob, 3 * tall, 10 * tall);
  ctx.fillRect(x + 1 * tall, y - 10 * tall + bob, 3 * tall, 10 * tall);
  ctx.fillStyle = cloth;
  ctx.fillRect(x - 7 * tall, y - 24 * tall + bob, 14 * tall, 14 * tall);
  ctx.fillStyle = '#e6c8a0';
  ctx.fillRect(x - 4 * tall, y - 32 * tall + bob, 8 * tall, 8 * tall);
  if (tier >= 2) {
    ctx.fillStyle = '#8a8478';
    ctx.fillRect(x - 5 * tall, y - 34 * tall + bob, 10 * tall, 3 * tall);
  }
  if (elite) {
    ctx.fillStyle = '#f0d27a';
    ctx.fillRect(x - 3 * tall, y - 29 * tall + bob, 2 * tall, 2 * tall);
    ctx.fillRect(x + 1 * tall, y - 29 * tall + bob, 2 * tall, 2 * tall);
    ctx.strokeStyle = '#f0d27a';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 8 * tall, y - 35 * tall + bob, 16 * tall, 26 * tall);
  }
  if (kind === 'flyer') {
    ctx.fillStyle = 'rgba(230, 220, 190, 0.85)';
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 22 + bob);
    ctx.lineTo(x, y - 16 + bob);
    ctx.lineTo(x - 16, y - 12 + bob);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 16, y - 22 + bob);
    ctx.lineTo(x, y - 16 + bob);
    ctx.lineTo(x + 16, y - 12 + bob);
    ctx.fill();
  }
  if (kind === 'siege') {
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(x - 14, y - 16, 28, 8);
  }
  if (kind === 'tyrant') {
    ctx.fillStyle = '#f0d27a';
    ctx.fillRect(x - 16, y - 78, 32, 8);
    ctx.fillRect(x - 16, y - 88, 6, 12);
    ctx.fillRect(x - 3, y - 90, 6, 14);
    ctx.fillRect(x + 10, y - 88, 6, 12);
    ctx.fillStyle = '#2a0c18';
    ctx.fillRect(x - 18, y - 46, 36, 12);
  }
}

export function paintHero(ctx: CanvasRenderingContext2D, x: number, y: number, faction: Faction, time: number): void {
  paintUnit(ctx, x, y, 'infantry', faction, time);
  ctx.fillStyle = '#f0d27a';
  ctx.fillRect(x - 6, y - 36, 12, 4);
}

export function paintKeep(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  shadow(ctx, x, y + 8, 28);
  ctx.fillStyle = color;
  ctx.fillRect(x - 22, y - 28, 44, 36);
  ctx.fillRect(x - 30, y - 40, 16, 48);
  ctx.fillRect(x + 14, y - 40, 16, 48);
  ctx.fillStyle = '#d8c48a';
  ctx.fillRect(x - 30, y - 46, 16, 6);
  ctx.fillRect(x + 14, y - 46, 16, 6);
  ctx.fillStyle = '#2a1c12';
  ctx.fillRect(x - 6, y - 8, 12, 16);
}

export function paintSpot(ctx: CanvasRenderingContext2D, x: number, y: number, spot: string, owned: boolean): void {
  shadow(ctx, x, y + 6, 22);
  ctx.fillStyle = owned ? '#c4a15a' : '#6d4a32';
  if (spot === 'gate') {
    ctx.fillRect(x - 18, y - 22, 10, 28);
    ctx.fillRect(x + 8, y - 22, 10, 28);
    ctx.fillRect(x - 18, y - 28, 36, 8);
  } else if (spot === 'farms') {
    ctx.fillStyle = '#c4a15a';
    ctx.fillRect(x - 18, y - 6, 36, 14);
    ctx.fillStyle = '#6f9a45';
    ctx.fillRect(x - 22, y - 16, 44, 10);
  } else if (spot === 'market') {
    ctx.fillRect(x - 20, y - 8, 40, 16);
    ctx.fillStyle = '#a33b32';
    ctx.beginPath();
    ctx.moveTo(x - 24, y - 8);
    ctx.lineTo(x, y - 26);
    ctx.lineTo(x + 24, y - 8);
    ctx.fill();
  } else if (spot === 'mine') {
    ctx.fillStyle = '#5a5348';
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 6);
    ctx.lineTo(x - 8, y - 20);
    ctx.lineTo(x + 16, y - 12);
    ctx.lineTo(x + 22, y + 6);
    ctx.fill();
  } else if (spot === 'temple') {
    ctx.fillRect(x - 16, y - 10, 32, 18);
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 10);
    ctx.lineTo(x, y - 30);
    ctx.lineTo(x + 20, y - 10);
    ctx.fill();
  } else {
    paintKeep(ctx, x, y, owned ? '#c4a15a' : '#6d4a32');
  }
}

function overlays(ctx: CanvasRenderingContext2D, key: string, w: number, h: number, time: number): void {
  drawLayer(ctx, `${key}.water`, w, h, Math.sin(time) * 4, 0, 0.85);
  if (!hasArt(`${key}.grass`)) {
    ctx.strokeStyle = 'rgba(70, 110, 52, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(time * 2 + i) * 4, y - 8);
      ctx.stroke();
    }
  } else drawLayer(ctx, `${key}.grass`, w, h, Math.sin(time * 1.4) * 3, 0, 0.7);
  drawLayer(ctx, `${key}.clouds`, w, h, (time * 12) % w - w, 0, 0.28);
  if (!hasArt(`${key}.clouds`)) {
    ctx.fillStyle = 'rgba(20, 24, 18, 0.12)';
    ctx.beginPath();
    ctx.ellipse((time * 18) % (w + 200) - 80, h * 0.22, 120, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!drawLayer(ctx, `${key}.birds`, w, h, (time * 30) % w - 40, Math.sin(time) * 8, 0.9)) {
    ctx.strokeStyle = 'rgba(40, 28, 18, 0.7)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const x = ((time * 40 + i * 80) % (w + 40)) - 20;
      const y = 70 + i * 18 + Math.sin(time * 2 + i) * 6;
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.quadraticCurveTo(x - 2, y - 4, x, y);
      ctx.quadraticCurveTo(x + 2, y - 4, x + 6, y);
      ctx.stroke();
    }
  }
  if (!drawLayer(ctx, `${key}.smoke`, w, h, 0, -((time * 10) % 20), 0.45)) {
    ctx.fillStyle = 'rgba(220, 214, 200, 0.18)';
    ctx.fillRect(w * 0.72, h * 0.18 - ((time * 12) % 30), 10, 24);
  }
}

export function finishFrame(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const light = ctx.createLinearGradient(0, 0, w, h);
  light.addColorStop(0, 'rgba(255, 214, 140, 0.10)');
  light.addColorStop(1, 'rgba(20, 16, 28, 0.16)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(12, 8, 6, 0.38)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

export function drawBattleScene(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  viewW: number,
  viewH: number,
  time: number,
  ghost: { x: number; y: number },
  placing: string | null,
  targeting: boolean,
): void {
  const map = battle.map;
  const sx = viewW / map.width;
  const sy = viewH / map.height;
  const key = map.background;
  ctx.imageSmoothingEnabled = false;
  const biome = biomeForTown(map.town);
  const tiled = drawTilemap(ctx, key, viewW, viewH);
  if (!tiled && !drawMap(ctx, key, viewW, viewH)) {
    paintGround(ctx, viewW, viewH, map.id.length, map.water.map((rect) => ({
      x: rect.x * sx, y: rect.y * sy, w: rect.w * sx, h: rect.h * sy,
    })), biome);
    paintRoad(ctx, map.path, map.roadWidth, sx, sy, biome);
  }
  if (placing) {
    ctx.fillStyle = 'rgba(125, 206, 106, 0.22)';
    for (let y = 24; y < map.height; y += 28) {
      for (let x = 24; x < map.width; x += 28) {
        if (!placeCheck(map, x, y, battle.towers).ok) continue;
        ctx.fillRect(x * sx - 8, y * sy - 8, 16, 16);
      }
    }
  }
  if (!tiled) {
    overlays(ctx, key, viewW, viewH, time);
    for (let i = 0; i < 14; i++) {
      const tx = (i * 173 + 60) % map.width;
      const ty = (i * 131 + 70) % map.height;
      if (distanceToPath(map.path, tx, ty) < map.roadWidth + 28) continue;
      if (map.water.some((rect) => tx > rect.x && tx < rect.x + rect.w && ty > rect.y && ty < rect.y + rect.h)) continue;
      paintTree(ctx, tx * sx, ty * sy, 1, time, biome);
    }
  }

  type Item = { y: number; draw: () => void };
  const items: Item[] = [];
  for (const tower of battle.towers) {
    items.push({
      y: tower.y,
      draw: () => {
        const art = `tower.${battle.faction}.${tower.line}.${Math.min(4, tower.level)}`;
        shadow(ctx, tower.x * sx, tower.y * sy, 36);
        const rise = Math.min(1, (battle.time - tower.born) / 0.28);
        const scale = 0.55 + rise * 0.45;
        ctx.save();
        ctx.translate(tower.x * sx, tower.y * sy);
        ctx.scale(scale, scale);
        ctx.translate(-tower.x * sx, -tower.y * sy);
        if (!drawSprite(ctx, art, tower.x * sx, tower.y * sy, 1, time)) paintTower(ctx, tower.x * sx, tower.y * sy, battle.faction, tower.line);
        ctx.restore();
        if (rise < 1) drawSprite(ctx, 'fx.dust', tower.x * sx, tower.y * sy, 1, battle.time - tower.born);
        drawHealthBar(ctx, tower.x * sx, tower.y * sy - 292, 80, tower.hp / tower.maxHp);
      },
    });
  }
  for (const blocker of battle.blockers) {
    items.push({
      y: blocker.y,
      draw: () => {
        shadow(ctx, blocker.x * sx, blocker.y * sy, 22);
        if (!drawSprite(ctx, `tower.${battle.faction}.barracks.soldier`, blocker.x * sx, blocker.y * sy, 1, time)) {
          paintUnit(ctx, blocker.x * sx, blocker.y * sy, 'infantry', battle.faction, time);
        }
      },
    });
  }
  const foe: Faction = battle.faction === 'humans' ? 'orcs' : 'humans';
  for (const creep of battle.creeps) {
    const pos = pointOnPath(map.path, creep.dist);
    items.push({
      y: pos.y,
      draw: () => {
        const band = creep.tier <= 1 ? 'yellow' : creep.tier === 2 ? 'purple' : 'enemy';
        const boss = creep.kind === 'boss' || creep.kind === 'tyrant';
        shadow(ctx, pos.x * sx, pos.y * sy, boss ? 34 : 22);
        if (boss) {
          ctx.save();
          ctx.translate(pos.x * sx, pos.y * sy);
          ctx.scale(creep.kind === 'tyrant' ? 2 : 1.5, creep.kind === 'tyrant' ? 2 : 1.5);
          ctx.translate(-pos.x * sx, -pos.y * sy);
        }
        if (creep.kind === 'tyrant') {
          ctx.save();
          ctx.globalAlpha = 0.35 + Math.sin(time * 4) * 0.1;
          ctx.fillStyle = '#f0d27a';
          ctx.beginPath();
          ctx.arc(pos.x * sx, pos.y * sy - 40, 54, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (!drawSprite(ctx, `unit.${band}.${creep.kind}.walk`, pos.x * sx, pos.y * sy, 1, time)) {
          if (!drawSprite(ctx, `unit.${foe}.${creep.kind}.walk`, pos.x * sx, pos.y * sy, 1, time)) paintUnit(ctx, pos.x * sx, pos.y * sy, creep.kind, foe, time, creep.tier, creep.elite);
        }
        if (boss) ctx.restore();
        if (creep.flash > 0) {
          drawSprite(ctx, 'fx.dust', pos.x * sx, pos.y * sy - 20, 1, time);
          ctx.fillStyle = `rgba(255, 236, 190, ${creep.flash * 4})`;
          ctx.fillRect(pos.x * sx - 16, pos.y * sy - 70, 32, 48);
        }
        const bar = creep.kind === 'tyrant' ? 96 : 72;
        const barY = boss ? 188 : 118;
        drawHealthBar(ctx, pos.x * sx, pos.y * sy - barY, bar, creep.hp / creep.maxHp);
      },
    });
  }
  if (battle.hero.respawn <= 0) {
    items.push({
      y: battle.hero.y,
      draw: () => {
        const heroKey = battle.faction === 'humans' ? 'hero.humans.kingpupsik.idle' : 'hero.orcs.zazibazazi.idle';
        shadow(ctx, battle.hero.x * sx, battle.hero.y * sy, 24);
        if (!drawSprite(ctx, heroKey, battle.hero.x * sx, battle.hero.y * sy, 1, time)) paintHero(ctx, battle.hero.x * sx, battle.hero.y * sy, battle.faction, time);
      },
    });
  }
  items.sort((a, b) => a.y - b.y);
  for (const item of items) item.draw();

  for (const shot of battle.shots) {
    ctx.strokeStyle = '#ffe7a0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(shot.x * sx, shot.y * sy);
    ctx.lineTo(shot.tx * sx, shot.ty * sy);
    ctx.stroke();
  }
  for (const item of battle.floats) {
    drawFittedText(ctx, item.text, item.x * sx - 40, item.y * sy - 36 - (0.7 - item.life) * 16, 80, 22, 'light', 'Lozd Pixel', 16, 2);
  }

  if (placing || targeting) {
    const check = placing ? placeCheck(map, ghost.x, ghost.y, battle.towers) : { ok: true };
    ctx.globalAlpha = 0.7;
    if (placing) {
      const art = `tower.${battle.faction}.${placing}.1`;
      if (!drawSprite(ctx, art, ghost.x * sx, ghost.y * sy, 1, time)) paintTower(ctx, ghost.x * sx, ghost.y * sy, battle.faction, placing);
    }
    else {
      ctx.strokeStyle = '#f0d27a';
      ctx.lineWidth = 3;
      ctx.strokeRect(ghost.x * sx - 28, ghost.y * sy - 28, 56, 56);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = check.ok ? '#7dce6a' : '#d4543c';
    ctx.lineWidth = 3;
    ctx.strokeRect(ghost.x * sx - 22, ghost.y * sy - 8, 44, 16);
  }

  if (tiled && map.id === 'telka-farms') {
    drawSprite(ctx, 'fx.sheep', 390, 560, 1, time);
    drawSprite(ctx, 'fx.sheep', 455, 590, 1, time + 0.4);
    ctx.save();
    ctx.globalAlpha = 0.28;
    const drift = (time * 18) % (viewW + 400);
    drawSprite(ctx, 'fx.cloud', drift - 120, 150, 1, time);
    drawSprite(ctx, 'fx.cloud', ((drift + 700) % (viewW + 400)) - 80, 420, 1, time);
    ctx.restore();
  }
  if (!tiled && !drawLayer(ctx, `${key}.fg`, viewW, viewH)) {
    paintTree(ctx, viewW * 0.04, viewH * 0.92, 1.8, time, biome);
    paintTree(ctx, viewW * 0.96, viewH * 0.88, 2, time, biome);
    paintTree(ctx, viewW * 0.9, viewH * 0.18, 1.5, time, biome);
  }
  if (!tiled) finishFrame(ctx, viewW, viewH);
}

export function layerKey(map: BattleMap): string {
  return map.background;
}
