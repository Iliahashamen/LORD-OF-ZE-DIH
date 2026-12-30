export interface TiledFrame {
  tileid: number;
  duration: number;
}

export interface TiledTileset {
  firstgid: number;
  name: string;
  tilewidth: number;
  tileheight: number;
  columns: number;
  tilecount: number;
  image: string;
  imageWidth: number;
  imageHeight: number;
  margin: number;
  spacing: number;
  animations: Map<number, TiledFrame[]>;
  source?: string;
}

export interface TiledObject {
  id: number;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  polyline?: [number, number][];
}

export interface TiledLayer {
  name: string;
  type: string;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
  offsetx: number;
  offsety: number;
  data?: Uint32Array<ArrayBuffer>;
  objects?: TiledObject[];
  image?: string;
}

export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  pixelWidth: number;
  pixelHeight: number;
  tilesets: TiledTileset[];
  layers: TiledLayer[];
}

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const FLIP_H = 0x80000000;
const FLIP_V = 0x40000000;
const FLIP_D = 0x20000000;
const GID_MASK = 0x1fffffff;

export function gidOf(raw: number): number {
  return raw & GID_MASK;
}

export function parseXml(xml: string): XmlNode {
  const cleaned = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '');
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const token = /<\/?([A-Za-z_][\w:.-]*)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(cleaned))) {
    if (match[3] !== undefined) {
      stack[stack.length - 1].text += match[3];
      continue;
    }
    const name = match[1];
    const rawAttrs = match[2] ?? '';
    const closing = match[0].startsWith('</');
    const selfClosing = rawAttrs.trim().endsWith('/');
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const node: XmlNode = { name, attrs: parseAttrs(rawAttrs), children: [], text: '' };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }
  const map = root.children[0];
  if (!map) throw new Error('Empty XML');
  return map;
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) attrs[match[1]] = match[3] ?? match[4] ?? '';
  return attrs;
}

function child(node: XmlNode, name: string): XmlNode | undefined {
  return node.children.find((item) => item.name === name);
}

function children(node: XmlNode, name: string): XmlNode[] {
  return node.children.filter((item) => item.name === name);
}

function num(value: string | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function decodeBase64(text: string): Uint8Array<ArrayBuffer> {
  const clean = text.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function gidsFromBytes(bytes: Uint8Array): Uint32Array<ArrayBuffer> {
  const count = Math.floor(bytes.length / 4);
  const out = new Uint32Array(count);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < count; i++) out[i] = view.getUint32(i * 4, true);
  return out;
}

export function parseCsvGids(text: string): Uint32Array<ArrayBuffer> {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const out = new Uint32Array(parts.length);
  for (let i = 0; i < parts.length; i++) out[i] = Number(parts[i]) >>> 0;
  return out;
}

export async function inflateBytes(bytes: Uint8Array, compression: string): Promise<Uint8Array<ArrayBuffer>> {
  if (!compression) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return copy;
  }
  const format = compression === 'gzip' ? 'gzip' : compression === 'zlib' ? 'deflate' : '';
  if (!format) throw new Error(`Unsupported Tiled compression: ${compression}`);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function tilesetFromXml(node: XmlNode, firstgid: number): TiledTileset {
  const image = child(node, 'image');
  const animations = new Map<number, TiledFrame[]>();
  for (const tile of children(node, 'tile')) {
    const animation = child(tile, 'animation');
    if (!animation) continue;
    animations.set(num(tile.attrs.id), children(animation, 'frame').map((frame) => ({
      tileid: num(frame.attrs.tileid),
      duration: num(frame.attrs.duration, 100),
    })));
  }
  const tilewidth = num(node.attrs.tilewidth, 16);
  const tileheight = num(node.attrs.tileheight, 16);
  const imageWidth = num(image?.attrs.width);
  const columns = num(node.attrs.columns) || (tilewidth ? Math.floor((imageWidth - num(node.attrs.margin) * 2 + num(node.attrs.spacing)) / (tilewidth + num(node.attrs.spacing))) : 0);
  return {
    firstgid,
    name: node.attrs.name ?? '',
    tilewidth,
    tileheight,
    columns,
    tilecount: num(node.attrs.tilecount),
    image: image?.attrs.source ?? '',
    imageWidth,
    imageHeight: num(image?.attrs.height),
    margin: num(node.attrs.margin),
    spacing: num(node.attrs.spacing),
    animations,
    source: node.attrs.source,
  };
}

export function tilesetFromJson(raw: Record<string, unknown>, firstgid: number): TiledTileset {
  const animations = new Map<number, TiledFrame[]>();
  const tiles = Array.isArray(raw.tiles) ? raw.tiles as Record<string, unknown>[] : [];
  for (const tile of tiles) {
    const animation = Array.isArray(tile.animation) ? tile.animation as Record<string, unknown>[] : [];
    if (!animation.length) continue;
    animations.set(Number(tile.id) || 0, animation.map((frame) => ({
      tileid: Number(frame.tileid) || 0,
      duration: Number(frame.duration) || 100,
    })));
  }
  const tilewidth = Number(raw.tilewidth) || 16;
  const imageWidth = Number(raw.imagewidth) || 0;
  const margin = Number(raw.margin) || 0;
  const spacing = Number(raw.spacing) || 0;
  const columns = Number(raw.columns) || (tilewidth ? Math.floor((imageWidth - margin * 2 + spacing) / (tilewidth + spacing)) : 0);
  return {
    firstgid,
    name: String(raw.name ?? ''),
    tilewidth,
    tileheight: Number(raw.tileheight) || 16,
    columns,
    tilecount: Number(raw.tilecount) || 0,
    image: String(raw.image ?? ''),
    imageWidth,
    imageHeight: Number(raw.imageheight) || 0,
    margin,
    spacing,
    animations,
    source: typeof raw.source === 'string' ? raw.source : undefined,
  };
}

async function layerDataFromXml(node: XmlNode): Promise<Uint32Array<ArrayBuffer>> {
  const data = child(node, 'data');
  if (!data) return new Uint32Array();
  const encoding = data.attrs.encoding ?? '';
  if (encoding === 'csv' || !encoding) return parseCsvGids(data.text);
  if (encoding !== 'base64') throw new Error(`Unsupported Tiled encoding: ${encoding}`);
  const bytes = await inflateBytes(decodeBase64(data.text), data.attrs.compression ?? '');
  return gidsFromBytes(bytes);
}

function objectsFromXml(node: XmlNode): TiledObject[] {
  return children(node, 'object').map((object) => {
    const polyline = child(object, 'polyline') ?? child(object, 'polygon');
    const points = polyline?.attrs.points?.split(' ').map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return [x, y] as [number, number];
    });
    return {
      id: num(object.attrs.id),
      name: object.attrs.name ?? '',
      type: object.attrs.type ?? object.attrs.class ?? '',
      x: num(object.attrs.x),
      y: num(object.attrs.y),
      width: num(object.attrs.width),
      height: num(object.attrs.height),
      polyline: points,
    };
  });
}

export async function parseTmx(xml: string): Promise<TiledMap> {
  const root = parseXml(xml);
  if (root.name !== 'map') throw new Error('TMX root must be <map>');
  const tilesets = children(root, 'tileset').map((node) => tilesetFromXml(node, num(node.attrs.firstgid, 1)));
  const layers: TiledLayer[] = [];
  for (const node of root.children) {
    if (node.name === 'layer') {
      layers.push({
        name: node.attrs.name ?? '',
        type: 'tilelayer',
        width: num(node.attrs.width),
        height: num(node.attrs.height),
        opacity: node.attrs.opacity === undefined ? 1 : num(node.attrs.opacity, 1),
        visible: node.attrs.visible !== '0',
        offsetx: num(node.attrs.offsetx),
        offsety: num(node.attrs.offsety),
        data: await layerDataFromXml(node),
      });
    } else if (node.name === 'objectgroup') {
      layers.push({
        name: node.attrs.name ?? '',
        type: 'objectgroup',
        width: 0,
        height: 0,
        opacity: 1,
        visible: node.attrs.visible !== '0',
        offsetx: num(node.attrs.offsetx),
        offsety: num(node.attrs.offsety),
        objects: objectsFromXml(node),
      });
    } else if (node.name === 'imagelayer') {
      layers.push({
        name: node.attrs.name ?? '',
        type: 'imagelayer',
        width: 0,
        height: 0,
        opacity: node.attrs.opacity === undefined ? 1 : num(node.attrs.opacity, 1),
        visible: node.attrs.visible !== '0',
        offsetx: num(node.attrs.offsetx),
        offsety: num(node.attrs.offsety),
        image: child(node, 'image')?.attrs.source,
      });
    }
  }
  const width = num(root.attrs.width);
  const height = num(root.attrs.height);
  const tilewidth = num(root.attrs.tilewidth, 16);
  const tileheight = num(root.attrs.tileheight, 16);
  return {
    width,
    height,
    tilewidth,
    tileheight,
    pixelWidth: width * tilewidth,
    pixelHeight: height * tileheight,
    tilesets,
    layers,
  };
}

export async function parseTiledJson(raw: unknown): Promise<TiledMap> {
  const map = raw as Record<string, unknown>;
  const tilesets = (Array.isArray(map.tilesets) ? map.tilesets as Record<string, unknown>[] : []).map((tileset) => tilesetFromJson(tileset, Number(tileset.firstgid) || 1));
  const layers: TiledLayer[] = [];
  for (const layer of Array.isArray(map.layers) ? map.layers as Record<string, unknown>[] : []) {
    const type = String(layer.type ?? '');
    if (type === 'tilelayer') {
      let data: Uint32Array<ArrayBuffer> = new Uint32Array();
      if (Array.isArray(layer.data)) data = Uint32Array.from(layer.data as number[]);
      else if (typeof layer.data === 'string') {
        const encoding = String(layer.encoding ?? 'csv');
        if (encoding === 'base64') data = gidsFromBytes(await inflateBytes(decodeBase64(layer.data), String(layer.compression ?? '')));
        else data = parseCsvGids(layer.data);
      }
      layers.push({
        name: String(layer.name ?? ''),
        type,
        width: Number(layer.width) || 0,
        height: Number(layer.height) || 0,
        opacity: layer.opacity === undefined ? 1 : Number(layer.opacity),
        visible: layer.visible !== false,
        offsetx: Number(layer.offsetx) || 0,
        offsety: Number(layer.offsety) || 0,
        data,
      });
    } else if (type === 'objectgroup') {
      const objects = Array.isArray(layer.objects) ? layer.objects as Record<string, unknown>[] : [];
      layers.push({
        name: String(layer.name ?? ''),
        type,
        width: 0,
        height: 0,
        opacity: 1,
        visible: layer.visible !== false,
        offsetx: Number(layer.offsetx) || 0,
        offsety: Number(layer.offsety) || 0,
        objects: objects.map((object) => ({
          id: Number(object.id) || 0,
          name: String(object.name ?? ''),
          type: String(object.type ?? object.class ?? ''),
          x: Number(object.x) || 0,
          y: Number(object.y) || 0,
          width: Number(object.width) || 0,
          height: Number(object.height) || 0,
          polyline: Array.isArray(object.polyline)
            ? (object.polyline as { x: number; y: number }[]).map((point) => [point.x, point.y] as [number, number])
            : undefined,
        })),
      });
    }
  }
  const width = Number(map.width) || 0;
  const height = Number(map.height) || 0;
  const tilewidth = Number(map.tilewidth) || 16;
  const tileheight = Number(map.tileheight) || 16;
  return {
    width,
    height,
    tilewidth,
    tileheight,
    pixelWidth: width * tilewidth,
    pixelHeight: height * tileheight,
    tilesets,
    layers,
  };
}

export function tilesetForGid(map: TiledMap, gid: number): TiledTileset | undefined {
  let found: TiledTileset | undefined;
  for (const tileset of map.tilesets) {
    if (gid >= tileset.firstgid && (!found || tileset.firstgid > found.firstgid)) found = tileset;
  }
  return found;
}

export function animatedTileId(tileset: TiledTileset, localId: number, timeMs: number): number {
  const frames = tileset.animations.get(localId);
  if (!frames?.length) return localId;
  const total = frames.reduce((sum, frame) => sum + frame.duration, 0) || 1;
  let cursor = timeMs % total;
  for (const frame of frames) {
    if (cursor < frame.duration) return frame.tileid;
    cursor -= frame.duration;
  }
  return frames[frames.length - 1].tileid;
}

export function tileSource(tileset: TiledTileset, localId: number): { sx: number; sy: number; sw: number; sh: number } {
  const columns = Math.max(1, tileset.columns);
  const col = localId % columns;
  const row = Math.floor(localId / columns);
  const margin = tileset.margin || 0;
  const spacing = tileset.spacing || 0;
  return {
    sx: margin + col * (tileset.tilewidth + spacing),
    sy: margin + row * (tileset.tileheight + spacing),
    sw: tileset.tilewidth,
    sh: tileset.tileheight,
  };
}

export function drawTiledMap(
  ctx: CanvasRenderingContext2D,
  map: TiledMap,
  images: Map<string, CanvasImageSource>,
  timeMs: number,
  destW: number,
  destH: number,
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (map.pixelWidth && map.pixelHeight && (map.pixelWidth !== destW || map.pixelHeight !== destH)) {
    ctx.scale(destW / map.pixelWidth, destH / map.pixelHeight);
  }
  for (const layer of map.layers) {
    if (!layer.visible || layer.type !== 'tilelayer' || !layer.data) continue;
    ctx.globalAlpha = layer.opacity;
    for (let index = 0; index < layer.data.length; index++) {
      const raw = layer.data[index];
      const gid = gidOf(raw);
      if (!gid) continue;
      const tileset = tilesetForGid(map, gid);
      if (!tileset) continue;
      const image = images.get(tileset.image);
      if (!image) continue;
      const local = animatedTileId(tileset, gid - tileset.firstgid, timeMs);
      const src = tileSource(tileset, local);
      const col = index % layer.width;
      const row = Math.floor(index / layer.width);
      const dx = layer.offsetx + col * map.tilewidth;
      const dy = layer.offsety + row * map.tileheight;
      const flipH = (raw & FLIP_H) !== 0;
      const flipV = (raw & FLIP_V) !== 0;
      const flipD = (raw & FLIP_D) !== 0;
      if (!flipH && !flipV && !flipD) {
        ctx.drawImage(image, src.sx, src.sy, src.sw, src.sh, dx, dy, map.tilewidth, map.tileheight);
        continue;
      }
      ctx.save();
      ctx.translate(dx + map.tilewidth / 2, dy + map.tileheight / 2);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      if (flipD) ctx.rotate(Math.PI / 2);
      ctx.drawImage(image, src.sx, src.sy, src.sw, src.sh, -map.tilewidth / 2, -map.tileheight / 2, map.tilewidth, map.tileheight);
      ctx.restore();
    }
  }
  ctx.restore();
}

export async function resolveExternalTilesets(
  map: TiledMap,
  mapFile: string,
  read: (path: string) => Promise<string | null>,
): Promise<void> {
  for (const tileset of map.tilesets) {
    if (tileset.source && !tileset.image) {
      const path = joinAssetPath(mapFile, tileset.source);
      const text = await read(path);
      if (text) {
        const parsed = path.endsWith('.tsx')
          ? tilesetFromXml(parseXml(text), tileset.firstgid)
          : tilesetFromJson(JSON.parse(text) as Record<string, unknown>, tileset.firstgid);
        Object.assign(tileset, parsed, { firstgid: tileset.firstgid, source: tileset.source });
        if (tileset.image) tileset.image = joinAssetPath(path, tileset.image);
      }
    } else if (tileset.image) {
      tileset.image = joinAssetPath(mapFile, tileset.image);
    }
  }
}

export function joinAssetPath(baseFile: string, relative: string): string {
  if (!relative || relative.startsWith('data:') || /^[a-z]+:/i.test(relative)) return relative;
  const parts = baseFile.split('/');
  parts.pop();
  for (const piece of relative.replace(/\\/g, '/').split('/')) {
    if (!piece || piece === '.') continue;
    if (piece === '..') parts.pop();
    else parts.push(piece);
  }
  return parts.join('/');
}
