import { distanceToPath, type BattleMap } from './path';

export type DayMood = 'golden' | 'mist' | 'dusk';

export function moodFor(mapId: string): DayMood {
  if (mapId.startsWith('telka')) return 'mist';
  if (mapId.startsWith('bomboklat')) return 'dusk';
  return 'golden';
}

function hash(seed: number): number {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

function pixel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

export function drawLife(ctx: CanvasRenderingContext2D, map: BattleMap, time: number): void {
  const mood = moodFor(map.id);
  drawWater(ctx, map, time, mood);
  drawGrass(ctx, map, time, mood);
  drawClouds(ctx, map, time, mood);
  drawBirds(ctx, map, time);
  drawSmoke(ctx, map, time);
  drawMotes(ctx, map, time, mood);
  drawMood(ctx, map, mood);
}

function drawWater(ctx: CanvasRenderingContext2D, map: BattleMap, time: number, mood: DayMood): void {
  const shine = mood === 'dusk' ? '#f0dca0' : mood === 'mist' ? '#f4fbff' : '#fff6d0';
  for (const water of map.water) {
    ctx.fillStyle = mood === 'dusk' ? 'rgba(42, 78, 92, 0.55)' : 'rgba(48, 104, 128, 0.42)';
    ctx.fillRect(water.x, water.y, water.w, water.h);
    for (let i = 0; i < 14; i++) {
      const drift = (time * (14 + i) + i * 17) % Math.max(8, water.w - 10);
      const y = water.y + 8 + ((i * 11) % Math.max(8, water.h - 12));
      const x = water.x + 4 + drift;
      pixel(ctx, x, y, 8, 2, shine);
      pixel(ctx, x + 3, y + 2, 4, 1, '#ffffff');
    }
  }
}

function drawGrass(ctx: CanvasRenderingContext2D, map: BattleMap, time: number, mood: DayMood): void {
  const color = mood === 'dusk' ? '#c6d27a' : mood === 'mist' ? '#d5efb0' : '#e7f7a4';
  for (let i = 0; i < 70; i++) {
    const x = 20 + hash(i + 3) * (map.width - 40);
    const y = 20 + hash(i + 19) * (map.height - 40);
    if (distanceToPath(map.path, x, y) < map.roadWidth) continue;
    if (map.water.some((water) => x >= water.x && x <= water.x + water.w && y >= water.y && y <= water.y + water.h)) continue;
    const sway = Math.round(Math.sin(time * 2.2 + i) * 2);
    pixel(ctx, x + sway, y - 7, 2, 7, color);
    pixel(ctx, x + 3 + sway, y - 5, 2, 5, color);
  }
}

function drawClouds(ctx: CanvasRenderingContext2D, map: BattleMap, time: number, mood: DayMood): void {
  const shade = mood === 'mist' ? 'rgba(28, 40, 48, 0.28)' : 'rgba(24, 18, 12, 0.30)';
  for (let i = 0; i < 3; i++) {
    const x = ((time * (12 + i * 4) + i * 420) % (map.width + 280)) - 140;
    const y = 40 + i * 180 + Math.sin(time * 0.3 + i) * 8;
    ctx.fillStyle = shade;
    ctx.fillRect(Math.round(x), Math.round(y), 150, 22);
    ctx.fillRect(Math.round(x + 28), Math.round(y - 14), 96, 18);
    ctx.fillRect(Math.round(x + 54), Math.round(y + 16), 78, 14);
  }
}

function drawBirds(ctx: CanvasRenderingContext2D, map: BattleMap, time: number): void {
  for (let i = 0; i < 4; i++) {
    const x = ((time * (28 + i * 6) + i * 260) % (map.width + 40)) - 20;
    const y = 70 + i * 36 + Math.sin(time * 1.4 + i) * 10;
    const flap = Math.sin(time * 10 + i) > 0 ? 2 : 0;
    pixel(ctx, x, y, 5, 2, '#1c1814');
    pixel(ctx, x - 5, y - flap, 5, 2, '#1c1814');
    pixel(ctx, x + 5, y - flap, 5, 2, '#1c1814');
  }
}

function drawSmoke(ctx: CanvasRenderingContext2D, map: BattleMap, time: number): void {
  const originX = map.mine.x;
  const originY = map.mine.y - 8;
  pixel(ctx, originX - 3, originY, 6, 4, '#6a3a22');
  pixel(ctx, originX - 1, originY - 3, 3, 3, Math.sin(time * 12) > 0 ? '#ffb24a' : '#ff7a28');
  for (let i = 0; i < 7; i++) {
    const life = (time * 0.35 + i * 0.14) % 1;
    const x = originX + Math.sin(time + i) * 6;
    const y = originY - 6 - life * 56;
    const size = 3 + Math.round(life * 5);
    ctx.fillStyle = `rgba(236, 230, 216, ${0.7 * (1 - life)})`;
    ctx.fillRect(Math.round(x), Math.round(y), size, size);
  }
}

function drawMotes(ctx: CanvasRenderingContext2D, map: BattleMap, time: number, mood: DayMood): void {
  const color = mood === 'dusk' ? '#f0d27a' : '#fff6d2';
  for (let i = 0; i < 16; i++) {
    const x = (hash(i + 40) * map.width + time * (6 + i % 3)) % map.width;
    const y = (hash(i + 70) * map.height + Math.sin(time + i) * 8 + map.height) % map.height;
    pixel(ctx, x, y, 1, 1, color);
  }
}

function drawMood(ctx: CanvasRenderingContext2D, map: BattleMap, mood: DayMood): void {
  ctx.fillStyle = mood === 'golden' ? 'rgba(255, 176, 72, 0.08)' : mood === 'mist' ? 'rgba(186, 210, 214, 0.10)' : 'rgba(72, 48, 64, 0.12)';
  ctx.fillRect(0, 0, map.width, map.height);
}
