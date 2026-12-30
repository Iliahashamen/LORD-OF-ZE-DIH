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

export interface TiledLayer {
  type: string;
  name: string;
  data?: number[];
  objects?: TiledObject[];
  opacity?: number;
  visible?: boolean;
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

export async function loadTilemap(key: string, file: string): Promise<void> {
  try {
    const res = await fetch(`./assets/td/${file}`);
    if (!res.ok) return;
    const map = (await res.json()) as TiledMap;
    maps.set(key, map);
    await Promise.all(map.tilesets.map((tileset) => new Promise<void>((resolve) => {
      const image = new Image();
      image.onload = () => {
        images.set(`${key}:${tileset.image}`, image);
        resolve();
      };
      image.onerror = () => resolve();
      const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : '';
      image.src = `./assets/td/${tileset.image.startsWith('maps/') || tileset.image.startsWith('tiles/') ? tileset.image : folder + tileset.image}`;
    })));
  } catch {
    /* missing tilemap keeps the placeholder ground */
  }
}

export function hasTilemap(key: string): boolean {
  return maps.has(key) || maps.has(key.replace(/\.bg$/, ''));
}

export function tilemapSize(key: string): { width: number; height: number } | null {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return null;
  return { width: map.width * map.tilewidth, height: map.height * map.tileheight };
}

export function rememberTilemap(key: string, map: TiledMap): void {
  maps.set(key, map);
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
  if (!layer.data) return [];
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

export function drawTilemap(ctx: CanvasRenderingContext2D, key: string, viewW: number, viewH: number, layerName?: string): boolean {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return false;
  const sx = viewW / (map.width * map.tilewidth);
  const sy = viewH / (map.height * map.tileheight);
  ctx.imageSmoothingEnabled = false;
  for (const layer of map.layers) {
    if (layer.type !== 'tilelayer' || layer.visible === false || !layer.data) continue;
    if (layerName && layer.name !== layerName) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity ?? 1;
    for (let i = 0; i < layer.data.length; i++) {
      const gid = layer.data[i];
      if (!gid) continue;
      const tileset = tilesetFor(map, gid);
      const image = tileset ? images.get(`${key}:${tileset.image}`) ?? images.get(`${key.replace(/\.bg$/, '')}:${tileset.image}`) : null;
      if (!tileset || !image) continue;
      const frame = tileFrame(gid, tileset);
      const x = (i % map.width) * map.tilewidth * sx;
      const y = Math.floor(i / map.width) * map.tileheight * sy;
      const w = map.tilewidth * sx;
      const h = map.tileheight * sy;
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(frame.flipH ? -1 : 1, frame.flipV ? -1 : 1);
      if (frame.flipD) ctx.rotate(Math.PI / 2);
      ctx.drawImage(image, frame.sx, frame.sy, tileset.tilewidth, tileset.tileheight, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.restore();
  }
  return true;
}

export function drawTilemapWorld(
  ctx: CanvasRenderingContext2D,
  key: string,
  view: { x: number; y: number; w: number; h: number },
): boolean {
  const map = maps.get(key) ?? maps.get(key.replace(/\.bg$/, ''));
  if (!map) return false;
  ctx.imageSmoothingEnabled = false;
  const x0 = Math.max(0, Math.floor(view.x / map.tilewidth));
  const y0 = Math.max(0, Math.floor(view.y / map.tileheight));
  const x1 = Math.min(map.width - 1, Math.ceil((view.x + view.w) / map.tilewidth));
  const y1 = Math.min(map.height - 1, Math.ceil((view.y + view.h) / map.tileheight));
  for (const layer of map.layers) {
    if (layer.type !== 'tilelayer' || layer.visible === false || !layer.data) continue;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const gid = layer.data[y * map.width + x];
        if (!gid) continue;
        const tileset = tilesetFor(map, gid);
        const image = tileset ? images.get(`${key}:${tileset.image}`) ?? images.get(`${key.replace(/\.bg$/, '')}:${tileset.image}`) : null;
        if (!tileset || !image) continue;
        const frame = tileFrame(gid, tileset);
        ctx.drawImage(image, frame.sx, frame.sy, tileset.tilewidth, tileset.tileheight, x * map.tilewidth, y * map.tileheight, map.tilewidth, map.tileheight);
      }
    }
  }
  return true;
}
