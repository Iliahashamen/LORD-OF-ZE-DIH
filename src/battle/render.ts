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
import { CASTLE_GATE_X, CASTLE_TOWER_X, CASTLE_WALL_Y, onBattleRoad } from './maps';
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
import { getLang } from '../i18n';

export type { Camera };
export { worldToScreen };

const HOUSES = ['prop.house', 'prop.houseB', 'prop.houseC', 'prop.farmhouse', 'prop.hut', 'prop.storehouse'] as const;
const TREES = ['prop.tree', 'prop.treeB', 'prop.treeC', 'prop.treeSmall'] as const;

export function drawBattle(ctx: CanvasRenderingContext2D, sim: BattleSim, cam: Camera, viewW: number, viewH: number): void {
  const zoom = drawZoom(cam.zoom);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#4a5636';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGround(ctx, sim, zoom);

  const drawables: { y: number; draw: () => void }[] = [];
  if (sim.config.map.id === 'hall') drawCastleWall(ctx, sim, zoom);
  for (const block of sim.config.map.obstacles) {
    if (block.kind === 'wall' || block.kind === 'tower' || block.kind === 'gate') continue;
    const world = tileToWorld(block.x, block.y);
    drawables.push({ y: depthOf(world.x, world.y), draw: () => drawObstacle(ctx, block.x, block.y, block.kind, sim.time, zoom) });
  }
  if (sim.config.map.id === 'hall') {
    const gate = tileToWorld(CASTLE_GATE_X[0] + 0.5, CASTLE_WALL_Y);
    drawables.push({ y: depthOf(gate.x, gate.y) + 8, draw: () => drawGatehouse(ctx, sim.time, zoom) });
    for (const tx of CASTLE_TOWER_X) {
      const tower = tileToWorld(tx, CASTLE_WALL_Y);
      drawables.push({ y: depthOf(tower.x, tower.y) + 10, draw: () => drawTower(ctx, tx, zoom) });
    }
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
    ctx.strokeText(getLang() === 'ru' ? 'ПАУЗА' : 'PAUSED', viewW / 2, 88);
    ctx.fillStyle = '#f3ead4';
    ctx.fillText(getLang() === 'ru' ? 'ПАУЗА' : 'PAUSED', viewW / 2, 88);
  }
}

function drawGround(ctx: CanvasRenderingContext2D, sim: BattleSim, zoom: number): void {
  const grasses = [propImage('terrain.grass'), propImage('terrain.grassB'), propImage('terrain.grassC')].filter(Boolean) as PropImage[];
  const dirt = propImage('terrain.dirt');
  const wheat = propImage('terrain.wheatPatch') ?? propImage('terrain.wheat');
  const map = sim.config.map;
  ctx.fillStyle = '#4c5838';
  ctx.fillRect(-TILE * 4, -TILE * 4, (map.width + 8) * TILE, (map.height + 8) * TILE);
  for (let y = -3; y < map.height + 3; y++) {
    for (let x = -3; x < map.width + 3; x++) {
      const tile = grasses[(x * 3 + y * 5 + 8) % Math.max(1, grasses.length)] ?? grasses[0];
      if (tile) drawTile(ctx, tile, x * TILE - 2, y * TILE - 2, TILE + 4, TILE + 4, zoom);
    }
  }
  if (dirt) {
    for (let y = -2; y < map.height + 2; y++) {
      for (let x = -2; x < map.width + 2; x++) {
        if (!onBattleRoad(map.id, x, y)) continue;
        ctx.globalAlpha = 0.88;
        drawTile(ctx, dirt, x * TILE - 4, y * TILE - 2, TILE + 8, TILE + 4, zoom);
        ctx.globalAlpha = 0.28;
        drawTile(ctx, dirt, x * TILE - 10, y * TILE + 8, TILE + 20, TILE - 12, zoom);
        ctx.globalAlpha = 1;
      }
    }
  }
  if (wheat) {
    const patches = map.id === 'farms'
      ? [[0.6, 7.6, 250], [24.2, 7.8, 260], [1.4, 13.6, 230], [24.8, 14.0, 240]]
      : [[0.8, 12.2, 200], [25.6, 12.6, 210], [2.4, 18.0, 170]];
    for (const [px, py, size] of patches) {
      const aspect = wheat.width / wheat.height;
      const h = size / aspect;
      ctx.drawImage(wheat.image, wheat.sx, wheat.sy, wheat.width, wheat.height, px * TILE, py * TILE, size, h);
    }
  }
}

function drawCastleWall(ctx: CanvasRenderingContext2D, sim: BattleSim, zoom: number): void {
  const wall = propImage('prop.wall');
  if (!wall) return;
  const footY = tileToWorld(0, CASTLE_WALL_Y).y + 18;
  const mapW = sim.config.map.width * TILE;
  const height = fitSource(62, wall.height, zoom);
  const width = height * (wall.width / wall.height);
  const step = width * 0.78;
  for (let x = -width; x < mapW + width; x += step) {
    const mid = x + width / 2;
    const gateWorld = tileToWorld(CASTLE_GATE_X[0] + 0.5, CASTLE_WALL_Y).x;
    if (Math.abs(mid - gateWorld) < 78) continue;
    ctx.drawImage(wall.image, wall.sx, wall.sy, wall.width, wall.height, x, footY - height, width, height);
  }
  const ladder = propImage('prop.ladder');
  if (ladder) {
    for (const lx of [4, 8, 12, 19, 23, 27]) {
      const view = tileToWorld(lx, CASTLE_WALL_Y);
      drawProp(ctx, ladder, view.x, view.y + 20, 46, zoom);
    }
  }
}

function drawTower(ctx: CanvasRenderingContext2D, x: number, zoom: number): void {
  const tower = propImage('prop.tower');
  const view = tileToWorld(x, CASTLE_WALL_Y);
  contactShadow(ctx, view.x, view.y + 16, 28, 10);
  if (tower) drawProp(ctx, tower, view.x, view.y + 22, 118, zoom);
}

function drawGatehouse(ctx: CanvasRenderingContext2D, time: number, zoom: number): void {
  const gate = propImage('prop.gate');
  const view = tileToWorld(CASTLE_GATE_X[0] + 0.5, CASTLE_WALL_Y);
  contactShadow(ctx, view.x, view.y + 18, 70, 16);
  if (gate) drawProp(ctx, gate, view.x, view.y + 28, 168, zoom);
  const banner = propImage('prop.bannerEnemy');
  const wave = Math.sin(time * 3) * 2;
  if (banner) drawProp(ctx, banner, view.x + 42, view.y - 92 + wave, 40, zoom);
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

function treeFor(x: number, y: number): PropImage | undefined {
  return propImage(TREES[(x * 2 + y) % TREES.length]) ?? propImage('prop.tree');
}

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, time: number, zoom: number): void {
  const view = tileToWorld(x, y);
  const footX = view.x;
  const footY = view.y + 14;
  if (!battleArtReady()) return;
  if (kind === 'tree') {
    const tree = treeFor(x, y);
    contactShadow(ctx, footX, footY, 22, 8);
    if (tree) drawProp(ctx, tree, footX, footY, 86, zoom);
    return;
  }
  if (kind === 'rock') {
    const bush = propImage('prop.bush') ?? propImage('prop.treeSmall');
    contactShadow(ctx, footX, footY, 16, 6);
    if (bush) drawProp(ctx, bush, footX, footY, 36, zoom);
    return;
  }
  if (kind === 'fence') {
    const fence = propImage('prop.fence');
    if (fence) drawProp(ctx, fence, footX, footY, 28, zoom);
    return;
  }
  const prop = kind === 'building' ? houseFor(x, y) : houseFor(x, y);
  const want = kind === 'building' ? 108 : 96;
  contactShadow(ctx, footX, footY + 2, 46, 14);
  if (prop) drawProp(ctx, prop, footX, footY, want, zoom);
  if (kind === 'building') {
    const banner = propImage('prop.banner');
    const wave = Math.sin(time * 3 + x) * 2;
    if (banner) drawProp(ctx, banner, footX + 18, footY - want + 28 + wave, 36, zoom);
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
  const wantH = unit.kind === 'boss' || unit.kind === 'hero' ? 70 : unit.kind === 'lancer' ? 64 : 58;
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
    ctx.filter = unit.hurt > 0 ? 'brightness(1.45)' : 'brightness(1.12) saturate(0.92)';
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
    ctx.fillStyle = block.kind === 'wall' || block.kind === 'tower' || block.kind === 'building' || block.kind === 'gate' ? '#8a8070' : '#2f4a2c';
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
