import { toIso } from './iso';
import type { BattleSim, Fighter } from './sim';

const COLORS: Record<string, string> = {
  warrior: '#c4b08a',
  archer: '#7dcea0',
  lancer: '#d4a017',
  monk: '#d7e4f2',
  pawn: '#b08968',
  hero: '#f0d27a',
  boss: '#2c2c34',
};

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export function worldToScreen(cam: Camera, viewW: number, viewH: number, x: number, y: number): { x: number; y: number } {
  const iso = toIso(x, y);
  return { x: (iso.x - cam.x) * cam.zoom + viewW / 2, y: (iso.y - cam.y) * cam.zoom + viewH / 2 };
}

export function drawBattle(ctx: CanvasRenderingContext2D, sim: BattleSim, cam: Camera, viewW: number, viewH: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1c2818';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.translate(Math.round(viewW / 2), Math.round(viewH / 2));
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  for (let y = 0; y < sim.config.map.height; y++) {
    for (let x = 0; x < sim.config.map.width; x++) {
      const iso = toIso(x, y);
      ctx.fillStyle = (x + y) % 2 === 0 ? '#3f7a3a' : '#356b34';
      diamond(ctx, iso.x, iso.y, 32, 16);
    }
  }

  const drawables: { y: number; draw: () => void }[] = [];
  for (const block of sim.config.map.obstacles) {
    drawables.push({ y: block.y, draw: () => drawObstacle(ctx, block.x, block.y, block.kind, sim.time) });
  }
  for (const unit of sim.fighters) {
    if (!unit.alive) continue;
    drawables.push({ y: unit.y, draw: () => drawUnit(ctx, sim, unit) });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();

  for (const mark of sim.marks) {
    const iso = toIso(mark.x, mark.y);
    ctx.strokeStyle = '#f0d27a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y, 14, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const fx of sim.fx) {
    const iso = toIso(fx.x, fx.y);
    ctx.fillStyle = fx.kind === 'blood' ? '#a33b32' : '#d8c8a0';
    ctx.fillRect(Math.round(iso.x - 3), Math.round(iso.y - 10), 6, 6);
  }
  ctx.restore();

  if (sim.paused) {
    ctx.font = '16px "Lozd Pixel", monospace';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1b1b24';
    ctx.strokeText('PAUSED', viewW / 2, 88);
    ctx.fillStyle = '#f7f1df';
    ctx.fillText('PAUSED', viewW / 2, 88);
  }
}

export function drawMinimap(ctx: CanvasRenderingContext2D, sim: BattleSim, w: number, h: number): void {
  ctx.fillStyle = '#1a120e';
  ctx.fillRect(0, 0, w, h);
  const sx = w / sim.config.map.width;
  const sy = h / sim.config.map.height;
  ctx.fillStyle = '#3f7a3a';
  ctx.fillRect(2, 2, w - 4, h - 4);
  for (const block of sim.config.map.obstacles) {
    ctx.fillStyle = block.kind === 'wall' || block.kind === 'building' ? '#8a8478' : '#2c4a28';
    ctx.fillRect(block.x * sx, block.y * sy, 3, 3);
  }
  for (const unit of sim.fighters) {
    if (!unit.alive) continue;
    ctx.fillStyle = unit.side === 'player' ? '#f0d27a' : '#d4543c';
    ctx.fillRect(unit.x * sx, unit.y * sy, 3, 3);
  }
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
  ctx.fill();
}

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, time: number): void {
  const iso = toIso(x, y);
  if (kind === 'tree') {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(Math.round(iso.x - 3), Math.round(iso.y - 18), 6, 16);
    ctx.fillStyle = '#245c32';
    diamond(ctx, iso.x, iso.y - 22, 14, 10);
    return;
  }
  if (kind === 'rock') {
    ctx.fillStyle = '#8d8680';
    diamond(ctx, iso.x, iso.y - 4, 12, 7);
    return;
  }
  ctx.fillStyle = kind === 'gate' ? '#6a4a28' : kind === 'wall' ? '#9a9488' : '#b7a48a';
  ctx.fillRect(Math.round(iso.x - 16), Math.round(iso.y - 28), 32, 28);
  ctx.fillStyle = '#3a342c';
  ctx.fillRect(Math.round(iso.x - 16), Math.round(iso.y - 4), 32, 4);
  if (kind === 'building' || kind === 'wall') {
    const wave = Math.round(Math.sin(time * 4 + x) * 2);
    ctx.fillStyle = '#c4a15a';
    ctx.fillRect(Math.round(iso.x + 10), Math.round(iso.y - 40), 2, 12);
    ctx.fillRect(Math.round(iso.x + 12), Math.round(iso.y - 40 + wave), 8, 5);
    const smoke = Math.round((time * 12 + x * 3) % 10);
    ctx.fillStyle = 'rgba(220, 220, 210, 0.7)';
    ctx.fillRect(Math.round(iso.x - 4), Math.round(iso.y - 34 - smoke), 4, 4);
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, sim: BattleSim, unit: Fighter): void {
  const iso = toIso(unit.x, unit.y);
  const selected = unit.squadId === sim.selected && unit.side === 'player';
  ctx.strokeStyle = selected ? '#f0d27a' : 'rgba(20, 16, 12, 0.45)';
  ctx.lineWidth = selected ? 2 : 1;
  ctx.beginPath();
  ctx.ellipse(iso.x, iso.y + 2, unit.kind === 'boss' ? 18 : 11, unit.kind === 'boss' ? 8 : 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  const scale = unit.kind === 'boss' ? 2 : unit.kind === 'hero' ? 1 : 1;
  const bob = unit.moving ? Math.round(Math.sin(sim.time * 14 + unit.x) * 2) : Math.round(Math.sin(sim.time * 3 + unit.y));
  const lunge = unit.swing > 0 ? 3 : 0;
  ctx.fillStyle = unit.side === 'enemy' && unit.kind !== 'boss' ? '#c46a5a' : COLORS[unit.kind] ?? '#ccc';
  if (unit.hurt > 0) ctx.fillStyle = '#f4efe2';
  ctx.fillRect(Math.round(iso.x - 5 * scale + lunge), Math.round(iso.y - 22 * scale + bob), Math.round(10 * scale), Math.round(18 * scale));
  if (unit.moving) {
    ctx.fillRect(Math.round(iso.x - 4 * scale), Math.round(iso.y - 4 + bob), 3, 4);
    ctx.fillRect(Math.round(iso.x + 2 * scale), Math.round(iso.y - 6 - bob), 3, 4);
  }
  const face = [
    [6, 0], [5, 3], [0, 5], [-5, 3], [-6, 0], [-5, -3], [0, -5], [5, -3],
  ][unit.facing] ?? [6, 0];
  ctx.fillStyle = '#1b1b24';
  ctx.fillRect(Math.round(iso.x + face[0] * scale - 1), Math.round(iso.y - 16 * scale + face[1]), 3, 3);
  if (unit.kind === 'hero' || unit.kind === 'boss') {
    ctx.fillStyle = unit.side === 'player' ? '#3d6cb3' : '#8d3a32';
    ctx.fillRect(Math.round(iso.x + 6), Math.round(iso.y - 34 * scale), 3, 16);
    ctx.fillRect(Math.round(iso.x + 9), Math.round(iso.y - 34 * scale), 8, 6);
  }
  const bar = unit.kind === 'boss' ? 28 : 16;
  ctx.fillStyle = '#1b1b24';
  ctx.fillRect(Math.round(iso.x - bar / 2), Math.round(iso.y - 28 * scale), bar, 3);
  ctx.fillStyle = unit.side === 'player' ? '#7dcea0' : '#d4543c';
  ctx.fillRect(Math.round(iso.x - bar / 2), Math.round(iso.y - 28 * scale), bar * Math.max(0, unit.hp / unit.maxHp), 3);
}
