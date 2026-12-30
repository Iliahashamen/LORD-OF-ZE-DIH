export interface TiledTileset {
  firstgid: number;
  columns: number;
  tilewidth: number;
  tileheight: number;
  image: string;
  imagewidth: number;
  imageheight: number;
}

export interface TiledObject {
  name?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  polyline?: { x: number; y: number }[];
  polygon?: { x: number; y: number }[];
}

export interface TiledChunk {
  x: number;
  y: number;
  width: number;
  height: number;
  data?: number[] | string;
}

export interface TiledLayer {
  type: string;
  name: string;
  data?: number[] | string;
  encoding?: string;
  chunks?: TiledChunk[];
  objects?: TiledObject[];
  opacity?: number;
  visible?: boolean;
  image?: string;
  x?: number;
  y?: number;
}

export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  tilesets: TiledTileset[];
  layers: TiledLayer[];
}

const FLIP_H = 0x80000000;
const FLIP_V = 0x40000000;
const FLIP_D = 0x20000000;
const GID_MASK = 0x1fffffff;

const maps = new Map<string, TiledMap>();
const images = new Map<string, HTMLImageElement>();
const sheets = new Map<string, HTMLCanvasElement>();

export function cleanGid(gid: number): number {
  return (gid >>> 0) & GID_MASK;
}

export function tileFrame(gid: number, tileset: TiledTileset): { sx: number; sy: number; flipH: boolean; flipV: boolean; flipD: boolean } {
  const local = cleanGid(gid) - tileset.firstgid;
  const columns = Math.max(1, tileset.columns);
  return {
    sx: (local % columns) * tileset.tilewidth,
    sy: Math.floor(local / columns) * tileset.tileheight,
    flipH: ((gid >>> 0) & FLIP_H) !== 0,
    flipV: ((gid >>> 0) & FLIP_V) !== 0,
    flipD: ((gid >>> 0) & FLIP_D) !== 0,
  };
}

function tilesetFor(map: TiledMap, gid: number): TiledTileset | null {
  const clean = cleanGid(gid);
  let found: TiledTileset | null = null;
  for (const tileset of map.tilesets) {
    if (clean >= tileset.firstgid) found = tileset;
  }
  return found;
}

function decodeGids(data: number[] | string | undefined, encoding?: string): number[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (encoding === 'base64' || /^[A-Za-z0-9+/]+=*$/.test(data.replace(/\s/g, ''))) {
    const raw = atob(data.replace(/\s/g, ''));
    const gids: number[] = [];
    for (let i = 0; i + 3 < raw.length; i += 4) {
      gids.push(raw.charCodeAt(i) | (raw.charCodeAt(i + 1) << 8) | (raw.charCodeAt(i + 2) << 16) | (raw.charCodeAt(i + 3) << 24));
    }
    return gids;
  }
  return data.split(/[,\s]+/).filter(Boolean).map((value) => Number(value));
}

function flattenLayer(map: TiledMap, layer: TiledLayer): TiledLayer {
  if (layer.type !== 'tilelayer') return layer;
  if (layer.chunks?.length) {
    const data = Array.from({ length: map.width * map.height }, () => 0);
    for (const chunk of layer.chunks) {
      const gids = decodeGids(chunk.data, layer.encoding);
      for (let i = 0; i < gids.length; i++) {
        const x = chunk.x + (i % chunk.width);
        const y = chunk.y + Math.floor(i / chunk.width);
        if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
        data[y * map.width + x] = gids[i];
      }
    }
    return { ...layer, data };
  }
  return { ...layer, data: decodeGids(layer.data, layer.encoding) };
}

export function normalizeTilemap(map: TiledMap): TiledMap {
  return {
    ...map,
    layers: map.layers.map((layer) => flattenLayer(map, layer)),
  };
}

function assetPath(file: string, image: string): string {
  const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : '';
  return `./assets/td/${image.startsWith('maps/') || image.startsWith('tiles/') ? image : folder + image}`;
}

function loadImage(key: string, src: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      images.set(key, image);
      resolve();
    };
    image.onerror = () => resolve();
    image.src = src;
  });
}

export async function loadTilemap(key: string, file: string): Promise<void> {
  try {
    const res = await fetch(`./assets/td/${file}`);
    if (!res.ok) return;
    const map = normalizeTilemap((await res.json()) as TiledMap);
    maps.set(key, map);
    const jobs = map.tilesets.map((tileset) => loadImage(`${key}:${tileset.image}`, assetPath(file, tileset.image)));
    for (const layer of map.layers) {
      if (layer.type === 'imagelayer' && layer.image) jobs.push(loadImage(`${key}:${layer.image}`, assetPath(file, layer.image)));
    }
    await Promise.all(jobs);
  } catch {
    /* missing tilemap keeps the placeholder ground */
  }
}

export function tilemapSize(key: string): { width: number; height: number } | null {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return null;
  return { width: map.width * map.tilewidth, height: map.height * map.tileheight };
}

export function rememberTilemap(key: string, map: TiledMap): void {
  maps.set(key, normalizeTilemap(map));
}

export function roadFromTilemap(key: string): [number, number][] | null {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  const layer = map?.layers.find((item) => item.type === 'objectgroup' && /^(road|path)$/i.test(item.name));
  const line = layer?.objects?.find((object) => object.polyline?.length);
  if (!line?.polyline?.length) return null;
  return line.polyline.map((point) => [line.x + point.x, line.y + point.y]);
}

export function rectsFromTilemap(key: string, layerName: string): { x: number; y: number; w: number; h: number }[] {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return [];
  const layer = map.layers.find((item) => item.name.toLowerCase() === layerName.toLowerCase());
  if (!layer) return [];
  if (layer.objects?.length) {
    return layer.objects.map((object) => ({ x: object.x, y: object.y, w: object.width ?? map.tilewidth, h: object.height ?? map.tileheight }));
  }
  if (!Array.isArray(layer.data)) return [];
  const rects: { x: number; y: number; w: number; h: number }[] = [];
  layer.data.forEach((gid, index) => {
    if (!cleanGid(gid)) return;
    rects.push({
      x: (index % map.width) * map.tilewidth,
      y: Math.floor(index / map.width) * map.tileheight,
      w: map.tilewidth,
      h: map.tileheight,
    });
  });
  return rects;
}

function layerImage(key: string, image: string): HTMLImageElement | null {
  return images.get(`${key}:${image}`) ?? images.get(`${key.replace(/\.bg$/, '')}:${image}`) ?? null;
}

function mapKey(key: string): string {
  return maps.has(key) ? key : key.replace(/\.bg$/, '');
}

function paintLayer(
  ctx: CanvasRenderingContext2D,
  key: string,
  map: TiledMap,
  layer: TiledLayer,
  scaleX: number,
  scaleY: number,
): number {
  if (layer.visible === false) return 0;
  if (layer.type === 'imagelayer' && layer.image) {
    const image = layerImage(key, layer.image);
    if (!image) return 0;
    ctx.save();
    ctx.globalAlpha = layer.opacity ?? 1;
    ctx.drawImage(image, (layer.x ?? 0) * scaleX, (layer.y ?? 0) * scaleY, image.width * scaleX, image.height * scaleY);
    ctx.restore();
    return 1;
  }
  if (layer.type !== 'tilelayer' || !Array.isArray(layer.data)) return 0;
  ctx.save();
  ctx.globalAlpha = layer.opacity ?? 1;
  let painted = 0;
  for (let i = 0; i < layer.data.length; i++) {
    const gid = layer.data[i];
    if (!gid) continue;
    const tileset = tilesetFor(map, gid);
    const image = tileset ? layerImage(key, tileset.image) : null;
    if (!tileset || !image) continue;
    const frame = tileFrame(gid, tileset);
    const x = (i % map.width) * map.tilewidth * scaleX;
    const y = Math.floor(i / map.width) * map.tileheight * scaleY;
    const w = map.tilewidth * scaleX;
    const h = map.tileheight * scaleY;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(frame.flipH ? -1 : 1, frame.flipV ? -1 : 1);
    if (frame.flipD) ctx.rotate(Math.PI / 2);
    ctx.drawImage(image, frame.sx, frame.sy, tileset.tilewidth, tileset.tileheight, -w / 2, -h / 2, w, h);
    ctx.restore();
    painted += 1;
  }
  ctx.restore();
  return painted;
}

function composedSheet(key: string): HTMLCanvasElement | null {
  const resolved = mapKey(key);
  const map = maps.get(resolved);
  if (!map) return null;
  const cached = sheets.get(resolved);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, map.width * map.tilewidth);
  canvas.height = Math.max(1, map.height * map.tileheight);
  const paint = canvas.getContext('2d');
  if (!paint) return null;
  paint.imageSmoothingEnabled = false;
  let painted = 0;
  for (const layer of map.layers) painted += paintLayer(paint, resolved, map, layer, 1, 1);
  if (!painted) return null;
  sheets.set(resolved, canvas);
  return canvas;
}

export function drawTilemap(ctx: CanvasRenderingContext2D, key: string, viewW: number, viewH: number, layerName?: string): boolean {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return false;
  ctx.imageSmoothingEnabled = false;
  if (!layerName) {
    const sheet = composedSheet(key);
    if (!sheet) return false;
    ctx.drawImage(sheet, 0, 0, viewW, viewH);
    return true;
  }
  const sx = viewW / (map.width * map.tilewidth);
  const sy = viewH / (map.height * map.tileheight);
  let painted = 0;
  for (const layer of map.layers) {
    if (layer.name !== layerName) continue;
    painted += paintLayer(ctx, key, map, layer, sx, sy);
  }
  return painted > 0;
}

export function drawTilemapWorld(
  ctx: CanvasRenderingContext2D,
  key: string,
  view: { x: number; y: number; w: number; h: number },
): boolean {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return false;
  ctx.imageSmoothingEnabled = false;
  const sheet = composedSheet(key);
  if (!sheet) return false;
  ctx.drawImage(sheet, view.x, view.y, view.w, view.h, view.x, view.y, view.w, view.h);
  return true;
}
