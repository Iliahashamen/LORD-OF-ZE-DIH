export interface TiledTileset {
  firstgid: number;
  columns: number;
  tilewidth: number;
  tileheight: number;
  image: string;
  imagewidth: number;
  imageheight: number;
}

export interface TiledLayer {
  type: string;
  name: string;
  data?: number[];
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
      image.src = `./assets/td/${tileset.image}`;
    })));
  } catch {
    /* missing tilemap keeps the placeholder ground */
  }
}

export function drawTilemap(ctx: CanvasRenderingContext2D, key: string, viewW: number, viewH: number, layerName?: string): boolean {
  const map = maps.get(key);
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
      const image = tileset ? images.get(`${key}:${tileset.image}`) : null;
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
