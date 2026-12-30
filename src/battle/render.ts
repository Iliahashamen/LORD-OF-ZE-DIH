import {
  TILE,
  depthOf,
  drawZoom,
  fitSource,
  tileToWorld,
  viewRect,
  worldToScreen,
  type Camera,
} from '../render/projection';
import type { BattleSim, Fighter } from './sim';
import {
  battleArtReady,
  pickClip,
  pickMip,
  propImage,
  unitSheet,
  type FrameRect,
  type PropImage,
  type UnitSheet,
} from './sprites';

export type { Camera };
export { worldToScreen };

const HOUSES = ['prop.house', 'prop.houseB', 'prop.houseC'] as const;

export function drawBattle(ctx: CanvasRenderingContext2D, sim: BattleSim, cam: Camera, viewW: number, viewH: number): void {
  const zoom = drawZoom(cam.zoom);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#243024';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGround(ctx, sim, zoom);

  const drawables: { y: number; draw: () => void }[] = [];
  for (const block of sim.config.map.obstacles) {
    const world = tileToWorld(block.x, block.y);
    drawables.push({ y: depthOf(world.x, world.y), draw: () => drawObstacle(ctx, block.x, block.y, block.kind, sim.time, zoom) });
  }
  for (const unit of sim.fighters) {
    if (!unit.alive && unit.fade <= 0) continue;
    const world = tileToWorld(unit.x, unit.y);
    drawables.push({ y: depthOf(world.x, world.y), draw: () => drawUnit(ctx, sim, unit, zoom) });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();

  for (const mark of sim.marks) {
    const view = tileToWorld(mark.x, mark.y);
    ctx.strokeStyle = 'rgba(214, 184, 112, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(view.x, view.y, 12, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const fx of sim.fx) {
    const view = tileToWorld(fx.x, fx.y);
    ctx.fillStyle = fx.kind === 'blood' ? 'rgba(122, 48, 40, 0.8)' : 'rgba(196, 176, 132, 0.8)';
    ctx.beginPath();
    ctx.ellipse(view.x, view.y - 8, 4, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(168, 122, 64, 0.08)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.restore();

  if (sim.paused) {
    ctx.font = '28px "Lozd Display", "Lozd Text", serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1b140e';
    ctx.strokeText('PAUSED', viewW / 2, 88);
    ctx.fillStyle = '#f3ead4';
    ctx.fillText('PAUSED', viewW / 2, 88);
  }
}

function drawGround(ctx: CanvasRenderingContext2D, sim: BattleSim, zoom: number): void {
  const grass = propImage('terrain.grass');
  const dirt = propImage('terrain.dirt');
  const wheat = propImage('terrain.wheat');
  for (let y = 0; y < sim.config.map.height; y++) {
    for (let x = 0; x < sim.config.map.width; x++) {
      const tile = sim.config.map.id === 'farms' && (x < 6 || x > sim.config.map.width - 7) ? wheat ?? grass : grass;
      if (tile) drawTile(ctx, tile, x * TILE, y * TILE, TILE, TILE, zoom);
      else {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#4d6a3c' : '#455f36';
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
  }
  if (dirt) {
    for (let y = 0; y < sim.config.map.height; y++) {
      drawTile(ctx, dirt, 15 * TILE, y * TILE, TILE * 2, TILE, zoom);
    }
  }
}

function drawTile(ctx: CanvasRenderingContext2D, prop: PropImage, x: number, y: number, w: number, h: number, zoom: number): void {
  const screen = Math.max(w, h) * zoom;
  const mip = pickMip(prop.image, screen);
  ctx.drawImage(mip.source, prop.sx, prop.sy, prop.width, prop.height, x, y, w, h);
}

function contactShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  const glow = ctx.createRadialGradient(x, y, rx * 0.15, x, y, rx);
  glow.addColorStop(0, 'rgba(18, 14, 10, 0.38)');
  glow.addColorStop(0.65, 'rgba(18, 14, 10, 0.16)');
  glow.addColorStop(1, 'rgba(18, 14, 10, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawProp(ctx: CanvasRenderingContext2D, prop: PropImage, footX: number, footY: number, wantH: number, zoom: number): void {
  const aspect = prop.width / prop.height;
  const height = fitSource(wantH, prop.height, zoom);
  const width = height * aspect;
  const screenH = height * zoom;
  const mip = pickMip(prop.image, screenH);
  ctx.drawImage(mip.source, prop.sx, prop.sy, prop.width, prop.height, footX - width / 2, footY - height, width, height);
}

function houseFor(x: number, y: number): PropImage | undefined {
  return propImage(HOUSES[(x + y) % HOUSES.length]) ?? propImage('prop.house');
}

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, time: number, zoom: number): void {
  const view = tileToWorld(x, y);
  const footX = view.x;
  const footY = view.y + 14;
  if (!battleArtReady()) return;
  if (kind === 'tree') {
    const tree = propImage((x + y) % 2 === 0 ? 'prop.tree' : 'prop.treeSmall') ?? propImage('prop.tree');
    contactShadow(ctx, footX, footY, 22, 8);
    if (tree) drawProp(ctx, tree, footX, footY, 78, zoom);
    return;
  }
  if (kind === 'rock') {
    const rock = propImage('prop.treeSmall');
    contactShadow(ctx, footX, footY, 16, 6);
    if (rock) drawProp(ctx, rock, footX, footY, 28, zoom);
    return;
  }
  if (kind === 'gate' && y !== 10) return;
  const tower = kind === 'wall' && (y === 2 || y === 20);
  const key = kind === 'gate' ? 'prop.gate' : tower ? 'prop.tower' : kind === 'wall' ? 'prop.wall' : 'prop.house';
  const prop = kind === 'building' ? houseFor(x, y) : propImage(key) ?? houseFor(x, y);
  const want = kind === 'wall' ? (tower ? 78 : 50) : kind === 'gate' ? 118 : 96;
  contactShadow(ctx, footX, footY + 2, kind === 'wall' ? 28 : 46, kind === 'wall' ? 9 : 14);
  if (prop) drawProp(ctx, prop, footX, footY, want, zoom);
  if (kind === 'building' || kind === 'gate') {
    const banner = propImage(kind === 'gate' ? 'prop.bannerEnemy' : 'prop.banner');
    const wave = Math.sin(time * 3 + x) * 2;
    if (banner) drawProp(ctx, banner, footX + 18, footY - want + 28 + wave, 36, zoom);
  }
  if (kind === 'wall' && (y === 6 || y === 16)) {
    const ladder = propImage('prop.ladder');
    if (ladder) drawProp(ctx, ladder, footX + 10, footY, 42, zoom);
  }
}

function actionOf(unit: Fighter): 'idle' | 'walk' | 'attack' | 'hit' | 'death' {
  if (!unit.alive) return 'death';
  if (unit.hurt > 0) return 'hit';
  if (unit.swing > 0) return 'attack';
  if (unit.moving) return 'walk';
  return 'idle';
}

function frameOf(sheet: UnitSheet, unit: Fighter, time: number): { frame: FrameRect; fallback: boolean } {
  const picked = pickClip(sheet, actionOf(unit), unit.facing);
  const frames = picked.clip.frames;
  if (!frames.length) return { frame: { x: 0, y: 0, w: sheet.frameW, h: sheet.frameH }, fallback: picked.fallback };
  const fps = picked.clip.fps || 8;
  let index = 0;
  if (!unit.alive) {
    const progress = Math.min(1, Math.max(0, 1 - unit.fade));
    index = Math.min(frames.length - 1, Math.floor(progress * frames.length));
  } else if (picked.clip.loop) {
    index = Math.floor(time * fps + unit.x * 1.7 + unit.y) % frames.length;
  } else {
    const pulse = unit.swing > 0 ? 1 - unit.swing / 0.22 : unit.hurt > 0 ? 1 - unit.hurt / 0.2 : 0;
    index = Math.min(frames.length - 1, Math.floor(pulse * frames.length));
  }
  return { frame: frames[index], fallback: picked.fallback };
}

function drawUnit(ctx: CanvasRenderingContext2D, sim: BattleSim, unit: Fighter, zoom: number): void {
  const view = tileToWorld(unit.x, unit.y);
  const sheet = unitSheet(unit.side, unit.kind);
  const selected = unit.squadId === sim.selected && unit.side === 'player';
  const wantH = unit.kind === 'boss' || unit.kind === 'hero' ? 62 : unit.kind === 'lancer' ? 58 : 50;
  ctx.save();
  ctx.globalAlpha = unit.alive ? 1 : Math.max(0, unit.fade);
  contactShadow(ctx, view.x, view.y + 6, unit.kind === 'boss' || unit.kind === 'lancer' ? 18 : 13, 5);
  if (selected) {
    ctx.strokeStyle = 'rgba(214, 184, 112, 0.95)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(view.x, view.y + 6, 16, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const breath = Math.sin(sim.time * (unit.moving ? 9 : 2.4) + unit.x * 1.3);
  const bob = unit.alive ? breath * (unit.moving ? 1.2 : 0.6) : 0;
  const angle = (unit.facing * Math.PI) / 4;
  const lungeAmp = unit.swing > 0 ? (unit.kind === 'lancer' || unit.kind === 'monk' ? 8 : 3) : 0;
  const lunge = lungeAmp ? Math.sin((1 - unit.swing / 0.22) * Math.PI) * lungeAmp : 0;
  const recoil = unit.hurt > 0 ? -Math.sin((1 - unit.hurt / 0.2) * Math.PI) * 3 : 0;

  if (sheet) {
    const { frame, fallback } = frameOf(sheet, unit, sim.time);
    const height = fitSource(wantH, frame.h, zoom);
    const width = height * (frame.w / frame.h);
    const screenH = height * zoom;
    const mip = pickMip(sheet.image, screenH);
    const scale = mip.scale;
    const reach = fallback && unit.swing > 0 ? lunge : lunge * 0.35;
    ctx.save();
    ctx.translate(view.x + Math.cos(angle) * (reach + recoil), view.y + bob + Math.sin(angle) * (reach + recoil));
    if (unit.hurt > 0) ctx.filter = 'brightness(1.35)';
    ctx.drawImage(
      mip.source,
      frame.x * scale,
      frame.y * scale,
      frame.w * scale,
      frame.h * scale,
      -width / 2,
      -height + 8,
      width,
      height,
    );
    ctx.restore();
  }

  if (unit.kind === 'hero' || unit.kind === 'boss' || unit.kind === 'lancer') {
    const banner = propImage(unit.side === 'player' ? 'prop.banner' : 'prop.bannerEnemy');
    if (banner) drawProp(ctx, banner, view.x + 12, view.y - wantH + 18, unit.kind === 'lancer' ? 22 : 28, zoom);
  }

  const bar = unit.kind === 'boss' ? 28 : 18;
  ctx.fillStyle = 'rgba(20, 14, 10, 0.75)';
  ctx.fillRect(view.x - bar / 2, view.y - wantH - 4, bar, 3);
  ctx.fillStyle = unit.side === 'player' ? '#8aa56a' : '#a45a48';
  ctx.fillRect(view.x - bar / 2, view.y - wantH - 4, bar * Math.max(0, unit.hp / unit.maxHp), 3);
  ctx.restore();
}

export function drawMinimap(ctx: CanvasRenderingContext2D, sim: BattleSim, w: number, h: number, cam?: Camera, viewW = 0, viewH = 0): void {
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = '#1c1812';
  ctx.fillRect(0, 0, w, h);
  const sx = w / sim.config.map.width;
  const sy = h / sim.config.map.height;
  ctx.fillStyle = '#4d6840';
  ctx.fillRect(2, 2, w - 4, h - 4);
  for (const block of sim.config.map.obstacles) {
    ctx.fillStyle = block.kind === 'wall' || block.kind === 'building' || block.kind === 'gate' ? '#8a8070' : '#2f4a2c';
    ctx.fillRect(block.x * sx, block.y * sy, 3, 3);
  }
  for (const unit of sim.fighters) {
    if (!unit.alive) continue;
    ctx.fillStyle = unit.side === 'player' ? '#c4b48a' : '#a45a48';
    ctx.fillRect(unit.x * sx, unit.y * sy, 3, 3);
  }
  if (cam && viewW && viewH) {
    const rect = viewRect(cam, viewW, viewH);
    ctx.strokeStyle = '#f3ead4';
    ctx.strokeRect((rect.x / TILE) * sx, (rect.y / TILE) * sy, (rect.w / TILE) * sx, (rect.h / TILE) * sy);
  }
}
