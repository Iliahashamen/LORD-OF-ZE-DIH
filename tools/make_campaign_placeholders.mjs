import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'campaign');
mkdirSync(root, { recursive: true });

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function png(width, height, paint) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = paint(x, y, width, height);
      const i = y * (width * 4 + 1) + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function diamond(x, y, w, h, fill, edge) {
  const cx = w / 2;
  const cy = h / 2;
  const dx = Math.abs(x - cx) / (w / 2);
  const dy = Math.abs(y - cy) / (h / 2);
  if (dx + dy > 1) return [0, 0, 0, 0];
  if (dx + dy > 0.88) return edge;
  return fill;
}

function roofFront(x, y, w, h, roof, wall, door) {
  const roofH = Math.floor(h * 0.38);
  if (y < roofH) {
    if (x < 2 || x > w - 3) return [0, 0, 0, 0];
    return roof;
  }
  if (x < 4 || x > w - 5 || y > h - 2) return [0, 0, 0, 0];
  if (door && x > w * 0.4 && x < w * 0.6 && y > h * 0.62) return door;
  return wall;
}

const files = {
  'tile-grass.png': png(64, 48, (x, y, w, h) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? [46, 84, 40, 255] : [74, 122, 62, 255])),
  'tile-field.png': png(64, 48, (x, y, w, h) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? [112, 92, 36, 255] : [168, 148, 62, 255])),
  'tile-road.png': png(64, 48, (x, y, w, h) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? [78, 64, 46, 255] : [122, 104, 78, 255])),
  'keep.png': png(72, 88, (x, y, w, h) => roofFront(x, y, w, h, [140, 48, 42, 255], [92, 78, 64, 255], [40, 28, 20, 255])),
  'farm.png': png(64, 64, (x, y, w, h) => roofFront(x, y, w, h, [176, 64, 42, 255], [150, 112, 48, 255], [70, 48, 24, 255])),
  'market.png': png(64, 64, (x, y, w, h) => roofFront(x, y, w, h, [196, 164, 64, 255], [86, 92, 120, 255], [40, 36, 28, 255])),
  'barracks.png': png(68, 68, (x, y, w, h) => roofFront(x, y, w, h, [48, 72, 112, 255], [78, 70, 62, 255], [32, 24, 18, 255])),
  'tower.png': png(40, 80, (x, y, w, h) => roofFront(x, y, w, h, [120, 120, 128, 255], [96, 96, 104, 255], [28, 28, 32, 255])),
  'district-farms.png': png(80, 72, (x, y, w, h) => roofFront(x, y, w, h, [150, 90, 40, 255], [120, 140, 52, 255], [70, 48, 24, 255])),
  'district-hall.png': png(88, 88, (x, y, w, h) => roofFront(x, y, w, h, [120, 36, 36, 255], [84, 76, 70, 255], [36, 24, 20, 255])),
  'banner.png': png(20, 36, (x, y) => (x < 4 ? [60, 40, 24, 255] : y < 16 ? [48, 92, 168, 255] : [0, 0, 0, 0])),
  'infantry.png': png(24, 32, (x, y) => (x > 6 && x < 18 && y > 6 ? [52, 84, 140, 255] : [0, 0, 0, 0])),
  'archers.png': png(24, 32, (x, y) => (x > 6 && x < 18 && y > 6 ? [52, 120, 72, 255] : [0, 0, 0, 0])),
};

for (const [name, buf] of Object.entries(files)) writeFileSync(join(root, name), buf);
console.log(`wrote ${Object.keys(files).length} placeholders`);
