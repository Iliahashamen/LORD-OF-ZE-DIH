import {
  TILE,
  depthOf,
  drawZoom,
  tileToWorld,
  viewRect,
  worldToScreen,
  type Camera,
} from '../render/projection';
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

export type { Camera };
export { worldToScreen };

export function drawBattle(ctx: CanvasRenderingContext2D, sim: BattleSim, cam: Camera, viewW: number, viewH: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1c2818';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.translate(Math.round(viewW / 2), Math.round(viewH / 2));
  ctx.scale(drawZoom(cam.zoom), drawZoom(cam.zoom));
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  for (let y = 0; y < sim.config.map.height; y++) {
    for (let x = 0; x < sim.config.map.width; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#3f7a3a' : '#356b34';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }

  const drawables: { y: number; draw: () => void }[] = [];
  for (const block of sim.config.map.obstacles) {
    const world = tileToWorld(block.x, block.y);
    drawables.push({ y: depthOf(world.x, world.y), draw: () => drawObstacle(ctx, block.x, block.y, block.kind, sim.time) });
  }
  for (const unit of sim.fighters) {
    if (!unit.alive && unit.fade <= 0) continue;
    const world = tileToWorld(unit.x, unit.y);
    drawables.push({ y: depthOf(world.x, world.y), draw: () => drawUnit(ctx, sim, unit) });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();

  for (const mark of sim.marks) {
    const view = tileToWorld(mark.x, mark.y);
    ctx.strokeStyle = '#f0d27a';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(view.x - 10), Math.round(view.y - 10), 20, 20);
  }
  for (const fx of sim.fx) {
    const view = tileToWorld(fx.x, fx.y);
    ctx.fillStyle = fx.kind === 'blood' ? '#a33b32' : '#d8c8a0';
    ctx.fillRect(Math.round(view.x - 3), Math.round(view.y - 10), 6, 6);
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

export function drawMinimap(ctx: CanvasRenderingContext2D, sim: BattleSim, w: number, h: number, cam?: Camera, viewW = 0, viewH = 0): void {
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
  if (cam && viewW && viewH) {
    const rect = viewRect(cam, viewW, viewH);
    ctx.strokeStyle = '#f7f1df';
    ctx.strokeRect((rect.x / TILE) * sx, (rect.y / TILE) * sy, (rect.w / TILE) * sx, (rect.h / TILE) * sy);
  }
}

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, time: number): void {
  const view = tileToWorld(x, y);
  const footX = Math.round(view.x);
  const footY = Math.round(view.y + 16);
  if (kind === 'tree') {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(footX - 3, footY - 22, 6, 22);
    ctx.fillStyle = '#2f6b38';
    ctx.fillRect(footX - 14, footY - 40, 28, 20);
    ctx.fillStyle = '#3f8a48';
    ctx.fillRect(footX - 10, footY - 48, 20, 12);
    return;
  }
  if (kind === 'rock') {
    ctx.fillStyle = '#6f6a64';
    ctx.fillRect(footX - 12, footY - 10, 24, 10);
    ctx.fillStyle = '#9a948c';
    ctx.fillRect(footX - 10, footY - 16, 20, 8);
    return;
  }
  ctx.fillStyle = kind === 'gate' ? '#6a4a28' : '#7d776c';
  ctx.fillRect(footX - 18, footY - 28, 36, 28);
  ctx.fillStyle = kind === 'gate' ? '#8a6234' : '#b7b1a6';
  ctx.fillRect(footX - 18, footY - 40, 36, 14);
  if (kind === 'building' || kind === 'wall' || kind === 'gate') {
    const wave = Math.round(Math.sin(time * 4 + x) * 2);
    ctx.fillStyle = '#c4a15a';
    ctx.fillRect(footX + 8, footY - 54, 2, 14);
    ctx.fillRect(footX + 10, footY - 54 + wave, 10, 6);
    const smoke = Math.round((time * 12 + x * 3) % 12);
    ctx.fillStyle = 'rgba(230, 230, 220, 0.75)';
    ctx.fillRect(footX - 6, footY - 46 - smoke, 5, 5);
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, sim: BattleSim, unit: Fighter): void {
  const view = tileToWorld(unit.x, unit.y);
  const selected = unit.squadId === sim.selected && unit.side === 'player';
  ctx.save();
  ctx.globalAlpha = unit.alive ? 1 : Math.max(0, unit.fade);
  ctx.strokeStyle = selected ? '#f0d27a' : 'rgba(20, 16, 12, 0.45)';
  ctx.lineWidth = selected ? 2 : 1;
  ctx.strokeRect(Math.round(view.x - 12), Math.round(view.y - 6), 24, 10);
  const scale = unit.kind === 'boss' ? 2 : 1;
  const phase = Math.floor(sim.time * (unit.moving ? 10 : 3) + unit.x * 2) % 2;
  const bob = unit.moving ? (phase === 0 ? 0 : -2) : (phase === 0 ? 0 : -1);
  const lunge = unit.swing > 0 ? (unit.facing === 4 || unit.facing === 5 || unit.facing === 3 ? -4 : 4) : 0;
  ctx.fillStyle = unit.side === 'enemy' && unit.kind !== 'boss' ? '#c46a5a' : COLORS[unit.kind] ?? '#ccc';
  if (unit.hurt > 0) ctx.fillStyle = '#f4efe2';
  ctx.fillRect(Math.round(view.x - 5 * scale + lunge), Math.round(view.y - 22 * scale + bob), Math.round(10 * scale), Math.round(18 * scale));
  const stride = unit.moving ? (phase === 0 ? 2 : -2) : 0;
  ctx.fillRect(Math.round(view.x - 4 * scale + stride), Math.round(view.y - 5 + bob), 3, 5);
  ctx.fillRect(Math.round(view.x + 2 * scale - stride), Math.round(view.y - 5 + bob), 3, 5);
  if (unit.swing > 0) {
    ctx.fillStyle = '#f7f1df';
    ctx.fillRect(Math.round(view.x + lunge * 2), Math.round(view.y - 18 * scale), 8, 2);
  }
  const face = [
    [6, 0], [5, 3], [0, 5], [-5, 3], [-6, 0], [-5, -3], [0, -5], [5, -3],
  ][unit.facing] ?? [6, 0];
  ctx.fillStyle = '#1b1b24';
  ctx.fillRect(Math.round(view.x + face[0] * scale - 1), Math.round(view.y - 16 * scale + face[1]), 3, 3);
  if (unit.kind === 'hero' || unit.kind === 'boss') {
    ctx.fillStyle = unit.side === 'player' ? '#3d6cb3' : '#8d3a32';
    ctx.fillRect(Math.round(view.x + 6), Math.round(view.y - 34 * scale), 3, 16);
    ctx.fillRect(Math.round(view.x + 9), Math.round(view.y - 34 * scale), 8, 6);
  }
  const bar = unit.kind === 'boss' ? 28 : 16;
  ctx.fillStyle = '#1b1b24';
  ctx.fillRect(Math.round(view.x - bar / 2), Math.round(view.y - 28 * scale), bar, 3);
  ctx.fillStyle = unit.side === 'player' ? '#7dcea0' : '#d4543c';
  ctx.fillRect(Math.round(view.x - bar / 2), Math.round(view.y - 28 * scale), bar * Math.max(0, unit.hp / unit.maxHp), 3);
  ctx.restore();
}
