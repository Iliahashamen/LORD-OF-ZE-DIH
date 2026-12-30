import { loadTilemap } from './tilemap';

interface SpriteDef {
  file: string;
  w: number;
  h: number;
  anchor?: [number, number];
}

interface SheetDef extends SpriteDef {
  frameW: number;
  frameH: number;
  frames: number;
  columns?: number;
  fps?: number;
}

interface MapLayers {
  bg?: string;
  water?: string;
  grass?: string;
  clouds?: string;
  birds?: string;
  smoke?: string;
  fg?: string;
}

interface Manifest {
  sprites: Record<string, SpriteDef>;
  sheets: Record<string, SheetDef>;
  maps?: Record<string, MapLayers>;
  tilemaps?: Record<string, string>;
}

const images = new Map<string, HTMLImageElement>();
let manifest: Manifest = { sprites: {}, sheets: {} };

function loadImage(key: string, file: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      images.set(key, image);
      resolve();
    };
    image.onerror = () => resolve();
    image.src = `./assets/td/${file}`;
  });
}

export async function loadArt(): Promise<void> {
  try {
    const res = await fetch('./assets/td/manifest.json');
    if (res.ok) manifest = (await res.json()) as Manifest;
  } catch {
    /* missing manifest still tries the default map files */
  }
  const jobs: Promise<void>[] = [];
  for (const [key, def] of Object.entries(manifest.sprites)) jobs.push(loadImage(key, def.file));
  for (const [key, def] of Object.entries(manifest.sheets)) jobs.push(loadImage(key, def.file));
  for (const [key, layers] of Object.entries(manifest.maps ?? {})) {
    for (const [layer, file] of Object.entries(layers)) {
      if (file) jobs.push(loadImage(`${key}.${layer}`, file));
    }
  }
  const tilemaps = { ...DEFAULT_TILEMAPS, ...(manifest.tilemaps ?? {}) };
  for (const [key, file] of Object.entries(tilemaps)) jobs.push(loadTilemap(key, file));
  for (const [key, file] of Object.entries(DEFAULT_MAPS)) {
    if (!images.has(key)) jobs.push(loadImage(key, file));
  }
  await Promise.all(jobs);
}

const DEFAULT_MAPS: Record<string, string> = {
  'map.world.bg': 'maps/world-bg.png',
  'map.world.overview': 'maps/world-overview.png',
  'map.town.rizhon.bg': 'maps/town-rizhon.png',
  'map.town.telka.bg': 'maps/town-telka.png',
};

const DEFAULT_TILEMAPS: Record<string, string> = {
  'map.world': 'maps/world.json',
  'map.world.overview': 'maps/world-overview.json',
  'map.town.rizhon': 'maps/town-rizhon.json',
  'map.town.telka': 'maps/town-telka.json',
  'map.battle.rizhon.farms': 'maps/rizhon-farms.json',
  'map.battle.rizhon.market': 'maps/rizhon-market.json',
  'map.battle.rizhon.barracks': 'maps/rizhon-barracks.json',
  'map.battle.rizhon.hall': 'maps/rizhon-hall.json',
  'map.battle.telka.farms': 'maps/telka-farms.json',
  'map.battle.telka.market': 'maps/telka-market.json',
  'map.battle.telka.barracks': 'maps/telka-barracks.json',
  'map.battle.telka.hall': 'maps/telka-hall.json',
};

export function integerScale(scale: number): number {
  return Math.max(1, Math.round(scale));
}

function crisp(ctx: CanvasRenderingContext2D): void {
  ctx.imageSmoothingEnabled = false;
}

export function hasArt(key: string): boolean {
  return images.has(key);
}

export function drawSprite(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, scale = 1, time = 0): boolean {
  const image = images.get(key);
  const sheet = manifest.sheets[key];
  const sprite = manifest.sprites[key];
  if (!image || (!sheet && !sprite)) return false;
  const anchor = (sheet ?? sprite).anchor ?? [0.5, 0.85];
  const srcW = sheet ? sheet.frameW : sprite.w;
  const srcH = sheet ? sheet.frameH : sprite.h;
  const frame = sheet ? Math.floor(time * (sheet.fps ?? 8)) % sheet.frames : 0;
  const columns = sheet ? Math.max(1, sheet.columns ?? sheet.frames) : 1;
  const pixel = integerScale(scale);
  const w = srcW * pixel;
  const h = srcH * pixel;
  crisp(ctx);
  ctx.drawImage(
    image,
    (frame % columns) * srcW,
    Math.floor(frame / columns) * srcH,
    srcW,
    srcH,
    Math.round(x - w * anchor[0]),
    Math.round(y - h * anchor[1]),
    w,
    h,
  );
  return true;
}

export function drawMap(ctx: CanvasRenderingContext2D, key: string, w: number, h: number): boolean {
  const image = images.get(key) ?? images.get(`${key}.bg`);
  if (!image) return false;
  crisp(ctx);
  ctx.drawImage(image, 0, 0, w, h);
  return true;
}

export function drawLayer(ctx: CanvasRenderingContext2D, key: string, w: number, h: number, dx = 0, dy = 0, alpha = 1): boolean {
  const image = images.get(key);
  if (!image) return false;
  ctx.save();
  crisp(ctx);
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, Math.round(dx), Math.round(dy), w, h);
  ctx.restore();
  return true;
}
