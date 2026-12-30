import { loadTilemap } from './tilemap';

export interface SpriteDef {
  file?: string;
  w?: number;
  h?: number;
  anchor?: [number, number];
  atlas?: string;
  frame?: string;
}

interface SheetDef extends SpriteDef {
  file: string;
  frameW: number;
  frameH: number;
  frames: number;
  columns?: number;
  fps?: number;
}

interface AtlasDef {
  file: string;
  data: string;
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

export interface Manifest {
  version?: number;
  sprites: Record<string, SpriteDef>;
  sheets: Record<string, SheetDef>;
  atlases: Record<string, AtlasDef>;
  maps?: Record<string, MapLayers>;
  tilemaps?: Record<string, string>;
}

export interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  offsetX: number;
  offsetY: number;
  sourceW: number;
  sourceH: number;
}

const images = new Map<string, HTMLImageElement>();
const atlasFrames = new Map<string, Map<string, AtlasFrame>>();
let manifest: Manifest = emptyManifest();

function emptyManifest(): Manifest {
  return { version: 1, sprites: {}, sheets: {}, atlases: {}, maps: {}, tilemaps: {} };
}

export function normalizeManifest(raw: unknown): Manifest {
  const data = (raw ?? {}) as Partial<Manifest>;
  return {
    version: data.version ?? 1,
    sprites: data.sprites ?? {},
    sheets: data.sheets ?? {},
    atlases: data.atlases ?? {},
    maps: data.maps ?? {},
    tilemaps: data.tilemaps ?? {},
  };
}

export function mapKind(file: string): 'tiled' | 'image' {
  return /\.(tmx|tmj)$/i.test(file) || file.endsWith('.json') ? 'tiled' : 'image';
}

function frameName(name: string): string {
  return name.replace(/\.(png|jpg|jpeg|webp)$/i, '');
}

export function parseAtlas(raw: unknown): Map<string, AtlasFrame> {
  const frames = new Map<string, AtlasFrame>();
  const data = raw as { frames?: unknown };
  const entries = Array.isArray(data.frames)
    ? (data.frames as Record<string, unknown>[]).map((frame) => [String(frame.filename ?? frame.name ?? ''), frame] as const)
    : Object.entries((data.frames ?? {}) as Record<string, Record<string, unknown>>);
  for (const [name, frame] of entries) {
    const box = (frame.frame ?? frame) as { x?: number; y?: number; w?: number; h?: number };
    const sprite = (frame.spriteSourceSize ?? {}) as { x?: number; y?: number };
    const source = (frame.sourceSize ?? {}) as { w?: number; h?: number };
    const w = Number(box.w) || 0;
    const h = Number(box.h) || 0;
    frames.set(frameName(name), {
      x: Number(box.x) || 0,
      y: Number(box.y) || 0,
      w,
      h,
      offsetX: Number(sprite.x) || 0,
      offsetY: Number(sprite.y) || 0,
      sourceW: Number(source.w) || w,
      sourceH: Number(source.h) || h,
    });
  }
  return frames;
}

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

async function readText(file: string): Promise<string | null> {
  try {
    const res = await fetch(`./assets/td/${file}`);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function loadArt(): Promise<void> {
  try {
    const res = await fetch('./assets/td/manifest.json');
    if (!res.ok) return;
    manifest = normalizeManifest(await res.json());
  } catch {
    return;
  }
  const jobs: Promise<void>[] = [];
  for (const [key, def] of Object.entries(manifest.sprites)) {
    if (def.file) jobs.push(loadImage(key, def.file));
  }
  for (const [key, def] of Object.entries(manifest.sheets)) jobs.push(loadImage(key, def.file));
  for (const atlas of Object.values(manifest.atlases)) {
    jobs.push((async () => {
      await loadImage(atlas.file, atlas.file);
      const text = await readText(atlas.data);
      if (text) atlasFrames.set(atlas.data, parseAtlas(JSON.parse(text)));
    })());
  }
  for (const [key, layers] of Object.entries(manifest.maps ?? {})) {
    for (const [layer, file] of Object.entries(layers)) {
      if (file) jobs.push(loadImage(`${key}.${layer}`, file));
    }
  }
  for (const [key, file] of Object.entries(manifest.tilemaps ?? {})) jobs.push(loadTilemap(key, file));
  await Promise.all(jobs);
}

export function integerScale(scale: number): number {
  return Math.max(1, Math.round(scale));
}

function crisp(ctx: CanvasRenderingContext2D): void {
  ctx.imageSmoothingEnabled = false;
}

export function hasArt(key: string): boolean {
  if (images.has(key)) return true;
  const sprite = manifest.sprites[key];
  return !!(sprite?.atlas && sprite.frame && manifest.atlases[sprite.atlas] && images.has(manifest.atlases[sprite.atlas].file));
}

export function drawSprite(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, scale = 1, time = 0): boolean {
  const sprite = manifest.sprites[key];
  if (sprite?.atlas && sprite.frame) {
    const atlas = manifest.atlases[sprite.atlas];
    const image = atlas ? images.get(atlas.file) : undefined;
    const frame = atlas ? atlasFrames.get(atlas.data)?.get(frameName(sprite.frame)) : undefined;
    if (!image || !frame) return false;
    const anchor = sprite.anchor ?? [0.5, 0.85];
    const pixel = integerScale(scale);
    const w = frame.sourceW * pixel;
    const h = frame.sourceH * pixel;
    crisp(ctx);
    ctx.drawImage(
      image,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      Math.round(x - w * anchor[0] + frame.offsetX * pixel),
      Math.round(y - h * anchor[1] + frame.offsetY * pixel),
      frame.w * pixel,
      frame.h * pixel,
    );
    return true;
  }
  const image = images.get(key);
  const sheet = manifest.sheets[key];
  if (!image || (!sheet && !sprite)) return false;
  const def = sheet ?? sprite;
  const anchor = def.anchor ?? [0.5, 0.85];
  const srcW = sheet ? sheet.frameW : sprite?.w ?? 0;
  const srcH = sheet ? sheet.frameH : sprite?.h ?? 0;
  if (!srcW || !srcH) return false;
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
