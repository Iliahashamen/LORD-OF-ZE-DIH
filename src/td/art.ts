import { drawTiledMap, joinAssetPath, parseTiledJson, parseTmx, type TiledMap, type TiledTileset } from './tiled';

export interface SpriteDef {
  file?: string;
  atlas?: string;
  frame?: string;
  w?: number;
  h?: number;
  anchor?: [number, number];
}

export interface SheetDef extends SpriteDef {
  frameW: number;
  frameH: number;
  frames: number;
  fps?: number;
}

export interface AtlasDef {
  file: string;
  data: string;
}

export interface MapDef {
  file: string;
  kind?: 'image' | 'tiled';
}

export interface Manifest {
  version: number;
  sprites: Record<string, SpriteDef>;
  sheets: Record<string, SheetDef>;
  atlases: Record<string, AtlasDef>;
  maps: Record<string, MapDef>;
}

export interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  sourceW: number;
  sourceH: number;
  offsetX: number;
  offsetY: number;
}

interface LoadedMap {
  kind: 'image' | 'tiled';
  image?: HTMLImageElement;
  tiled?: TiledMap;
}

const images = new Map<string, HTMLImageElement>();
const atlasFrames = new Map<string, Map<string, AtlasFrame>>();
const maps = new Map<string, LoadedMap>();
let manifest: Manifest = emptyManifest();

export function emptyManifest(): Manifest {
  return { version: 1, sprites: {}, sheets: {}, atlases: {}, maps: {} };
}

export function normalizeManifest(raw: unknown): Manifest {
  const data = (raw ?? {}) as Partial<Manifest>;
  return {
    version: data.version ?? 1,
    sprites: data.sprites ?? {},
    sheets: data.sheets ?? {},
    atlases: data.atlases ?? {},
    maps: data.maps ?? {},
  };
}

export function mapKind(file: string, kind?: string): 'image' | 'tiled' {
  if (kind === 'tiled' || kind === 'image') return kind;
  return /\.(tmx|tmj)$/i.test(file) || /tiled/i.test(file) ? 'tiled' : file.endsWith('.json') ? 'tiled' : 'image';
}

export function parseAtlas(raw: unknown): Map<string, AtlasFrame> {
  const frames = new Map<string, AtlasFrame>();
  const data = raw as { frames?: unknown };
  const list = Array.isArray(data.frames)
    ? (data.frames as Record<string, unknown>[]).map((frame) => [String(frame.filename ?? frame.name ?? ''), frame] as const)
    : Object.entries((data.frames ?? {}) as Record<string, Record<string, unknown>>);
  for (const [name, frame] of list) {
    if (!name) continue;
    const box = (frame.frame ?? frame) as Record<string, number>;
    const source = (frame.spriteSourceSize ?? {}) as Record<string, number>;
    const sourceSize = (frame.sourceSize ?? {}) as Record<string, number>;
    const w = Number(box.w) || 0;
    const h = Number(box.h) || 0;
    frames.set(name.replace(/\.(png|webp)$/i, ''), {
      x: Number(box.x) || 0,
      y: Number(box.y) || 0,
      w,
      h,
      sourceW: Number(sourceSize.w) || w,
      sourceH: Number(sourceSize.h) || h,
      offsetX: Number(source.x) || 0,
      offsetY: Number(source.y) || 0,
    });
  }
  return frames;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function readText(path: string): Promise<string | null> {
  try {
    const res = await fetch(`./assets/td/${path}`);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function hydrateTileset(mapFile: string, tileset: TiledTileset): Promise<void> {
  if (tileset.source) {
    const sourcePath = joinAssetPath(mapFile, tileset.source);
    const text = await readText(sourcePath);
    if (!text) return;
    const parsed = sourcePath.endsWith('.json') || sourcePath.endsWith('.tsj')
      ? await parseTiledJson({ tilesets: [{ ...JSON.parse(text), firstgid: tileset.firstgid }], layers: [], width: 0, height: 0, tilewidth: 16, tileheight: 16 })
      : await parseTmx(`<map width="1" height="1" tilewidth="16" tileheight="16">${text.replace(/firstgid="[^"]*"/, '')}</map>`);
    const loaded = parsed.tilesets[0];
    if (!loaded) return;
    tileset.name = loaded.name;
    tileset.tilewidth = loaded.tilewidth;
    tileset.tileheight = loaded.tileheight;
    tileset.columns = loaded.columns;
    tileset.tilecount = loaded.tilecount;
    tileset.image = loaded.image ? joinAssetPath(sourcePath, loaded.image) : '';
    tileset.imageWidth = loaded.imageWidth;
    tileset.imageHeight = loaded.imageHeight;
    tileset.margin = loaded.margin;
    tileset.spacing = loaded.spacing;
    tileset.animations = loaded.animations;
  } else if (tileset.image) {
    tileset.image = joinAssetPath(mapFile, tileset.image);
  }
  if (!tileset.image || images.has(tileset.image)) return;
  const image = await loadImage(`./assets/td/${tileset.image}`);
  if (image) images.set(tileset.image, image);
}

async function loadMapFile(key: string, file: string, kind?: string): Promise<void> {
  const resolved = mapKind(file, kind);
  if (resolved === 'image') {
    const image = await loadImage(`./assets/td/${file}`);
    if (image) {
      images.set(key, image);
      maps.set(key, { kind: 'image', image });
    }
    return;
  }
  const text = await readText(file);
  if (!text) return;
  const tiled = file.endsWith('.tmx') ? await parseTmx(text) : await parseTiledJson(JSON.parse(text));
  for (const tileset of tiled.tilesets) await hydrateTileset(file, tileset);
  maps.set(key, { kind: 'tiled', tiled });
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
  for (const atlas of Object.values(manifest.atlases)) {
    jobs.push((async () => {
      const image = await loadImage(`./assets/td/${atlas.file}`);
      if (image) images.set(atlas.file, image);
      const text = await readText(atlas.data);
      if (text) atlasFrames.set(atlas.data, parseAtlas(JSON.parse(text)));
    })());
  }
  const spriteEntries = [...Object.entries(manifest.sprites), ...Object.entries(manifest.sheets)];
  for (const [key, def] of spriteEntries) {
    if (!def.file) continue;
    jobs.push((async () => {
      const image = await loadImage(`./assets/td/${def.file}`);
      if (image) images.set(key, image);
    })());
  }
  for (const [key, def] of Object.entries(manifest.maps)) {
    jobs.push(loadMapFile(key, def.file, def.kind));
  }
  // Map keys may also be registered as plain sprites, matching the original contract sample.
  for (const [key, def] of Object.entries(manifest.sprites)) {
    if (!key.startsWith('map.') || !def.file || maps.has(key)) continue;
    jobs.push(loadMapFile(key, def.file));
  }
  await Promise.all(jobs);
}

function sheetFrame(sheet: SheetDef, timeMs: number): number {
  const fps = sheet.fps ?? 8;
  return Math.floor((timeMs / 1000) * fps) % Math.max(1, sheet.frames);
}

export function drawSprite(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, scale = 1, timeMs = 0): boolean {
  const sheet = manifest.sheets[key];
  const sprite = manifest.sprites[key];
  const def = sheet ?? sprite;
  if (!def) return false;
  const anchor = def.anchor ?? [0.5, 0.85];
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (def.atlas && def.frame) {
    const atlas = manifest.atlases[def.atlas];
    const image = atlas ? images.get(atlas.file) : undefined;
    const frame = atlas ? atlasFrames.get(atlas.data)?.get(def.frame) : undefined;
    if (!image || !frame) {
      ctx.restore();
      return false;
    }
    const w = frame.sourceW * scale;
    const h = frame.sourceH * scale;
    ctx.drawImage(
      image,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      x - w * anchor[0] + frame.offsetX * scale,
      y - h * anchor[1] + frame.offsetY * scale,
      frame.w * scale,
      frame.h * scale,
    );
    ctx.restore();
    return true;
  }

  const image = images.get(key);
  if (!image) {
    ctx.restore();
    return false;
  }
  if (sheet) {
    const frame = sheetFrame(sheet, timeMs);
    const w = sheet.frameW * scale;
    const h = sheet.frameH * scale;
    ctx.drawImage(image, frame * sheet.frameW, 0, sheet.frameW, sheet.frameH, x - w * anchor[0], y - h * anchor[1], w, h);
    ctx.restore();
    return true;
  }
  const w = (sprite?.w ?? image.width) * scale;
  const h = (sprite?.h ?? image.height) * scale;
  ctx.drawImage(image, x - w * anchor[0], y - h * anchor[1], w, h);
  ctx.restore();
  return true;
}

export function drawMap(ctx: CanvasRenderingContext2D, key: string, w: number, h: number, timeMs = 0): boolean {
  const loaded = maps.get(key);
  if (loaded?.kind === 'tiled' && loaded.tiled) {
    drawTiledMap(ctx, loaded.tiled, images, timeMs, w, h);
    return true;
  }
  const image = loaded?.image ?? images.get(key);
  if (!image) return false;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, w, h);
  return true;
}

export function hasMap(key: string): boolean {
  return maps.has(key) || images.has(key);
}
