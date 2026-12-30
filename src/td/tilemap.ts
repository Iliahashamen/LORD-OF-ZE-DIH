import {
  drawTiledMap,
  gidOf,
  parseTiledJson,
  parseTmx,
  resolveExternalTilesets,
  tileSource,
  type TiledMap,
  type TiledTileset,
} from './tiled';

const FLIP_H = 0x80000000;
const FLIP_V = 0x40000000;
const FLIP_D = 0x20000000;

const maps = new Map<string, TiledMap>();
const images = new Map<string, HTMLImageElement>();

export function cleanGid(gid: number): number {
  return gidOf(gid >>> 0);
}

export function tileFrame(gid: number, tileset: TiledTileset): { sx: number; sy: number; flipH: boolean; flipV: boolean; flipD: boolean } {
  const local = cleanGid(gid) - tileset.firstgid;
  const src = tileSource(tileset, local);
  return {
    sx: src.sx,
    sy: src.sy,
    flipH: ((gid >>> 0) & FLIP_H) !== 0,
    flipV: ((gid >>> 0) & FLIP_V) !== 0,
    flipD: ((gid >>> 0) & FLIP_D) !== 0,
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function readAsset(path: string): Promise<string | null> {
  try {
    const res = await fetch(`./assets/td/${path}`);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function loadTilemap(key: string, file: string): Promise<void> {
  try {
    const text = await readAsset(file);
    if (!text) return;
    const map = file.endsWith('.tmx') ? await parseTmx(text) : await parseTiledJson(JSON.parse(text));
    await resolveExternalTilesets(map, file, readAsset);
    maps.set(key, map);
    await Promise.all(map.tilesets.map(async (tileset) => {
      if (!tileset.image) return;
      const image = await loadImage(`./assets/td/${tileset.image}`);
      if (image) images.set(tileset.image, image);
    }));
  } catch {
    /* missing tilemap keeps the placeholder ground */
  }
}

export function drawTilemap(
  ctx: CanvasRenderingContext2D,
  key: string,
  viewW: number,
  viewH: number,
  layerName?: string,
  timeMs = 0,
): boolean {
  const map = maps.get(key);
  if (!map) return false;
  if (layerName) {
    const filtered: TiledMap = {
      ...map,
      layers: map.layers.filter((layer) => layer.name === layerName),
    };
    drawTiledMap(ctx, filtered, images, timeMs, viewW, viewH);
    return true;
  }
  drawTiledMap(ctx, map, images, timeMs, viewW, viewH);
  return true;
}
