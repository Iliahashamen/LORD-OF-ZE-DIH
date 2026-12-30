import {
  TILE,
  depthOf,
  drawZoom,
  fitSource,
  tileToWorld,
  viewRect,
  worldToScreen,
  type Camera,
  type ViewInset,
} from '../render/projection';
import { CASTLE_GATE_X, CASTLE_LADDER_X, CASTLE_TOWER_X, CASTLE_WALL_Y, onBattleRoad } from './maps';
import { formationOf, formationSlots, type BattleSim, type Fighter } from './sim';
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
  if (sim.shake > 0) {
    ctx.translate(Math.sin(sim.time * 46) * sim.shake * 9, Math.cos(sim.time * 39) * sim.shake * 6);
  }
  ctx.translate(-cam.x, -cam.y);

  drawGround(ctx, sim, zoom);

  const drawables: { y: number; draw: () => void }[] = [];
  if (sim.config.map.id === 'hall') drawCastleWall(ctx, sim, zoom);
  for (const block of sim.config.map.obstacles) {
    if (block.kind === 'wall' || block.kind === 'tower' || block.kind === 'gate') continue;
    const world = tileToWorld(block.x, block.y);
    drawables.push({ y: depthOf(world.x, world.y), draw: () => drawObstacle(ctx, block.x, block.y, block.kind, sim.time, zoom, sim) });
  }
  if (sim.config.map.id === 'hall') {
    const gate = tileToWorld(CASTLE_GATE_X[0] + 0.5, CASTLE_WALL_Y);
    drawables.push({ y: depthOf(gate.x, gate.y) + 8, draw: () => drawGatehouse(ctx, sim, zoom) });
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
    ctx.strokeStyle = 'rgba(236, 206, 112, 0.95)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(view.x, view.y, 16, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(236, 206, 112, 0.95)';
    ctx.beginPath();
    ctx.moveTo(view.x, view.y - 18);
    ctx.lineTo(view.x - 5, view.y - 28);
    ctx.lineTo(view.x + 5, view.y - 28);
    ctx.closePath();
    ctx.fill();
  }
  if (sim.deployGhost) {
    const ghost = sim.deployGhost;
    const reserve = sim.reserves.find((squad) => squad.id === ghost.squadId);
    const live = sim.fighters.filter((unit) => unit.squadId === ghost.squadId && unit.alive).length;
    const count = Math.max(1, reserve?.soldiers.length || live || 1);
    const kind = reserve?.kind ?? sim.fighters.find((unit) => unit.squadId === ghost.squadId)?.kind ?? 'warrior';
    const slots = formationSlots(count, formationOf(kind), 6);
    const midX = slots.reduce((sum, slot) => sum + slot.x, 0) / slots.length;
    const midY = slots.reduce((sum, slot) => sum + slot.y, 0) / slots.length;
    const ok = sim.inDeployZone(ghost.x, ghost.y);
    ctx.save();
    ctx.strokeStyle = ok ? 'rgba(236, 214, 150, 0.85)' : 'rgba(176, 92, 72, 0.8)';
    ctx.fillStyle = ok ? 'rgba(236, 214, 150, 0.22)' : 'rgba(176, 92, 72, 0.18)';
    ctx.lineWidth = 1.6;
    for (const slot of slots) {
      const view = tileToWorld(ghost.x + slot.x - midX, ghost.y + slot.y - midY);
      ctx.beginPath();
      ctx.ellipse(view.x, view.y + 4, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const shot of sim.shots) {
    const u = Math.min(1, shot.t / Math.max(0.001, shot.dur));
    const from = tileToWorld(shot.sx, shot.sy);
    const to = tileToWorld(shot.tx, shot.ty);
    const span = Math.hypot(to.x - from.x, to.y - from.y);
    const lift = 11 + span * 0.045;
    const point = (along: number) => ({
      x: from.x + (to.x - from.x) * along,
      y: from.y + (to.y - from.y) * along - Math.sin(along * Math.PI) * lift - 8,
    });
    ctx.save();
    const trailFrom = Math.max(0, u - 0.08);
    if (u > 0.02) {
      const tail = point(trailFrom);
      const head = point(u);
      ctx.strokeStyle = 'rgba(86, 68, 42, 0.34)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();
    }
    const here = point(u);
    const next = point(Math.min(1, u + 0.035));
    const ang = Math.atan2(next.y - here.y, next.x - here.x);
    ctx.translate(here.x, here.y);
    ctx.rotate(ang);
    ctx.strokeStyle = '#5c4528';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-9.2, 0);
    ctx.lineTo(6.6, 0);
    ctx.stroke();
    ctx.fillStyle = '#d8ccb0';
    ctx.beginPath();
    ctx.moveTo(9.2, 0);
    ctx.lineTo(5.4, -2.1);
    ctx.lineTo(5.4, 2.1);
    ctx.fill();
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-9.2, 0);
    ctx.lineTo(-5.8, -2.2);
    ctx.moveTo(-9.2, 0);
    ctx.lineTo(-5.8, 2.2);
    ctx.stroke();
    ctx.restore();
  }
  for (const fx of sim.fx) {
    const view = tileToWorld(fx.x, fx.y);
    if (fx.kind === 'flash') {
      const glow = Math.max(0, Math.min(1, fx.life * 3.4));
      ctx.fillStyle = `rgba(255, 248, 220, ${glow})`;
      ctx.beginPath();
      ctx.arc(view.x, view.y - 12, 7 + (1 - glow) * 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 236, 176, ${glow * 0.9})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(view.x, view.y - 12, 12 + (1 - glow) * 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'spark') {
      ctx.fillStyle = 'rgba(255, 232, 170, 0.95)';
      ctx.beginPath();
      ctx.ellipse(view.x, view.y - 8, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'debris') {
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.rotate((1 - fx.life) * 2.4);
      ctx.fillStyle = '#9a907c';
      ctx.fillRect(-7, -5, 14, 10);
      ctx.fillStyle = '#5e584c';
      ctx.fillRect(-5, -3, 7, 5);
      ctx.restore();
    } else if (fx.kind === 'fire') {
      const glow = Math.max(0.2, Math.min(1, fx.life));
      ctx.fillStyle = `rgba(214, 96, 36, ${0.55 * glow})`;
      ctx.beginPath();
      ctx.ellipse(view.x, view.y - 10, 7, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(246, 206, 96, ${0.45 * glow})`;
      ctx.beginPath();
      ctx.ellipse(view.x, view.y - 14, 3.5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'smoke') {
      const puff = Math.max(0.15, Math.min(1, fx.life));
      ctx.fillStyle = `rgba(72, 68, 62, ${0.28 * puff})`;
      ctx.beginPath();
      ctx.ellipse(view.x, view.y - 16, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'firework') {
      const glow = Math.max(0.2, Math.min(1, fx.life * 1.15));
      const hue = Math.floor((fx.x * 17 + fx.y * 9) % 3);
      const color = hue === 0 ? '244, 206, 96' : hue === 1 ? '214, 92, 64' : '232, 220, 176';
      const px = view.x;
      const py = view.y - 28;
      ctx.fillStyle = `rgba(${color}, ${glow})`;
      ctx.beginPath();
      ctx.arc(px, py, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${color}, ${glow * 0.8})`;
      ctx.lineWidth = 1.6;
      for (let ray = 0; ray < 8; ray++) {
        const ang = (ray / 8) * Math.PI * 2 + (1 - fx.life);
        const len = 10 + (1 - fx.life) * 16;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len * 0.72);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(${color}, ${glow * 0.45})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - (fx.vx ?? 0) * 8, py - (fx.vy ?? 0) * 6);
      ctx.stroke();
    } else {
      const puff = Math.max(0.2, fx.life);
      ctx.fillStyle = `rgba(214, 196, 154, ${puff})`;
      ctx.beginPath();
      ctx.ellipse(view.x, view.y - 2, 9 + (1 - puff) * 6, 4.5 + (1 - puff) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(168, 150, 112, ${puff * 0.7})`;
      ctx.beginPath();
      ctx.ellipse(view.x + 4, view.y - 5, 6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawClouds(ctx, sim);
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
  const fieldTile = propImage('terrain.wheat') ?? wheat;
  if (fieldTile) {
    const fields = map.id === 'farms'
      ? [
        [0.35, 6.55, 7.4, 4.7],
        [24.15, 6.45, 7.5, 4.9],
        [0.45, 13.15, 7.1, 4.5],
        [24.35, 13.35, 7.2, 4.6],
      ]
      : [
        [0.4, 11.6, 6.6, 4.4],
        [25.0, 11.8, 6.5, 4.5],
        [0.7, 17.4, 6.2, 4.2],
      ];
    for (const [fx, fy, fw, fh] of fields) drawWheatField(ctx, fieldTile, fx, fy, fw, fh);
  }
}

function drawWheatField(
  ctx: CanvasRenderingContext2D,
  wheat: PropImage,
  tx: number,
  ty: number,
  tw: number,
  th: number,
): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const w = tw * TILE;
  const h = th * TILE;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 6);
  ctx.lineTo(x + w - 16, y + 2);
  ctx.lineTo(x + w - 4, y + 14);
  ctx.lineTo(x + w - 8, y + h - 10);
  ctx.lineTo(x + w * 0.55, y + h - 2);
  ctx.lineTo(x + 8, y + h - 8);
  ctx.lineTo(x + 2, y + h * 0.42);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#c6a24a';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  const tile = TILE * 2.6;
  const step = tile * 0.62;
  let row = 0;
  for (let py = y - tile; py < y + h + tile; py += step) {
    const ox = (row % 2) * step * 0.5;
    for (let px = x - tile; px < x + w + tile; px += step) {
      const insetX = wheat.width * 0.14;
      const insetY = wheat.height * 0.14;
      ctx.drawImage(
        wheat.image,
        wheat.sx + insetX,
        wheat.sy + insetY,
        wheat.width - insetX * 2,
        wheat.height - insetY * 2,
        px + ox,
        py,
        tile,
        tile,
      );
    }
    row += 1;
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 74, 32, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 6);
  ctx.lineTo(x + w - 16, y + 2);
  ctx.lineTo(x + w - 4, y + 14);
  ctx.lineTo(x + w - 8, y + h - 10);
  ctx.lineTo(x + w * 0.55, y + h - 2);
  ctx.lineTo(x + 8, y + h - 8);
  ctx.lineTo(x + 2, y + h * 0.42);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawClouds(ctx: CanvasRenderingContext2D, sim: BattleSim): void {
  const mapW = sim.config.map.width * TILE;
  const mapH = sim.config.map.height * TILE;
  for (let i = 0; i < 4; i++) {
    const x = ((sim.time * (14 + i * 3) + i * 280) % (mapW + 360)) - 180;
    const y = 70 + i * (mapH / 5) + Math.sin(sim.time * 0.2 + i) * 12;
    const glow = ctx.createRadialGradient(x, y, 20, x, y, 150 + i * 18);
    glow.addColorStop(0, 'rgba(28, 32, 24, 0.16)');
    glow.addColorStop(0.55, 'rgba(28, 32, 24, 0.07)');
    glow.addColorStop(1, 'rgba(28, 32, 24, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(x, y, 168 + i * 16, 62 + i * 6, 0, 0, Math.PI * 2);
    ctx.fill();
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
    for (const lx of CASTLE_LADDER_X) {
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

function drawGatehouse(ctx: CanvasRenderingContext2D, sim: BattleSim, zoom: number): void {
  const broken = sim.gateCollapsed || sim.gateOpen || sim.gateHp <= sim.gateMaxHp * 0.35;
  const gate = propImage(broken ? 'prop.gateOpen' : 'prop.gate') ?? propImage('prop.gate');
  const view = tileToWorld(CASTLE_GATE_X[0] + 0.5, CASTLE_WALL_Y);
  const drop = broken ? Math.min(10, (1.4 - Math.max(0, sim.gateCollapse)) * 8) : 0;
  contactShadow(ctx, view.x, view.y + 18, 70, 16);
  if (gate) drawProp(ctx, gate, view.x, view.y + 28 + drop, broken ? 176 : 168, zoom);
  const banner = propImage('prop.bannerEnemy');
  const wave = Math.sin(sim.time * 3) * 2;
  if (banner) drawProp(ctx, banner, view.x + 42, view.y - 92 + wave, 40, zoom);
  const heat = Math.max(0.25, 1 - sim.gateHp / Math.max(1, sim.gateMaxHp));
  for (let i = 0; i < 11; i++) {
    const rise = (sim.time * (22 + i * 3) + i * 19) % 72;
    const px = view.x - 28 + i * 6 + Math.sin(sim.time * 2.2 + i) * 5;
    const py = view.y - 48 - rise;
    ctx.fillStyle = `rgba(62, 58, 54, ${0.34 + heat * 0.32})`;
    ctx.beginPath();
    ctx.ellipse(px, py, 12 + rise * 0.16, 8 + rise * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(214, 96, 36, ${0.42 + heat * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(px + 2, view.y - 28 - (rise % 34), 6, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(246, 206, 96, ${0.34 + heat * 0.36})`;
    ctx.beginPath();
    ctx.ellipse(px + 1, view.y - 22 - (rise % 22), 3, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (broken) {
    ctx.fillStyle = 'rgba(48, 42, 36, 0.34)';
    ctx.beginPath();
    ctx.ellipse(view.x, view.y + 10, 52, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      const rx = view.x - 28 + i * 9;
      const ry = view.y + 16 + (i % 3) * 3;
      ctx.fillStyle = i % 2 ? '#7d7566' : '#5c564c';
      ctx.fillRect(rx, ry, 10 + (i % 3), 6);
    }
    if (sim.gateCollapse > 0) {
      const puff = Math.min(1, sim.gateCollapse);
      ctx.fillStyle = `rgba(196, 176, 132, ${0.22 + puff * 0.28})`;
      ctx.beginPath();
      ctx.ellipse(view.x, view.y + 6, 38 + (1 - puff) * 16, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (!sim.gateOpen) {
    const bar = 54;
    ctx.fillStyle = 'rgba(20, 14, 10, 0.75)';
    ctx.fillRect(view.x - bar / 2, view.y - 118, bar, 4);
    ctx.fillStyle = '#c4a46a';
    ctx.fillRect(view.x - bar / 2, view.y - 118, bar * Math.max(0, sim.gateHp / sim.gateMaxHp), 4);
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

function treeFor(x: number, y: number): PropImage | undefined {
  return propImage(TREES[(x * 2 + y) % TREES.length]) ?? propImage('prop.tree');
}

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, time: number, zoom: number, sim: BattleSim): void {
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
  if (kind === 'hall') {
    drawMainHall(ctx, sim, x, y, zoom);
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

function drawMainHall(ctx: CanvasRenderingContext2D, sim: BattleSim, x: number, y: number, zoom: number): void {
  const view = tileToWorld(x + 0.5, y + 0.2);
  const footX = view.x;
  const footY = view.y + 18;
  const hall = propImage('prop.storehouse') ?? propImage('prop.house');
  const collapsed = sim.finaleActive && sim.finale >= 2.35;
  contactShadow(ctx, footX, footY + 2, 64, 18);
  if (!collapsed && hall) {
    const drop = sim.finaleActive ? Math.min(22, sim.finale * 6) : 0;
    if (sim.finaleActive) {
      const glow = ctx.createRadialGradient(footX, footY - 70, 8, footX, footY - 50, 78);
      glow.addColorStop(0, 'rgba(232, 112, 36, 0.42)');
      glow.addColorStop(1, 'rgba(232, 112, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(footX, footY - 58, 78, 62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawProp(ctx, hall, footX, footY + drop, 168, zoom);
    const banner = propImage('prop.banner');
    if (banner && !sim.finaleActive) drawProp(ctx, banner, footX + 28, footY - 132 + drop, 42, zoom);
  } else {
    ctx.fillStyle = 'rgba(48, 42, 36, 0.5)';
    ctx.beginPath();
    ctx.ellipse(footX, footY + 4, 62, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 11; i++) {
      ctx.save();
      ctx.translate(footX - 48 + i * 9, footY - 2 + (i % 3) * 4);
      ctx.rotate((i % 2 === 0 ? -0.4 : 0.35) + i * 0.05);
      ctx.fillStyle = i % 3 === 0 ? '#8a6238' : i % 2 ? '#7d7566' : '#5c564c';
      ctx.fillRect(-8, -4, 16, 8);
      ctx.restore();
    }
  }
  if (!sim.finaleActive && sim.hallHp < sim.hallMaxHp) {
    const bar = 62;
    ctx.fillStyle = 'rgba(20, 14, 10, 0.75)';
    ctx.fillRect(footX - bar / 2, footY - 156, bar, 4);
    ctx.fillStyle = '#c4a46a';
    ctx.fillRect(footX - bar / 2, footY - 156, bar * Math.max(0, sim.hallHp / sim.hallMaxHp), 4);
  }
  if (sim.finaleActive && sim.finale < 2.55) {
    for (let i = 0; i < 11; i++) {
      const rise = (sim.time * (34 + i * 4) + i * 19) % 86;
      const px = footX - 36 + i * 7 + Math.sin(sim.time * 2.4 + i) * 4;
      ctx.fillStyle = `rgba(62, 58, 54, ${0.32 + sim.finale * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(px, footY - 78 - rise, 14 + rise * 0.14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(214, 96, 36, ${0.72})`;
      ctx.beginPath();
      ctx.ellipse(px + 1, footY - 42 - (rise % 36), 8, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(246, 206, 96, ${0.62})`;
      ctx.beginPath();
      ctx.ellipse(px, footY - 34 - (rise % 24), 4, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
    const pulse = unit.swing > 0 ? 1 - unit.swing / (unit.kind === 'lancer' ? 0.3 : 0.26) : unit.hurt > 0 ? 1 - unit.hurt / 0.24 : 0;
    index = Math.min(frames.length - 1, Math.floor(pulse * frames.length));
  }
  return { frame: frames[index], fallback: picked.fallback };
}

function drawUnit(ctx: CanvasRenderingContext2D, sim: BattleSim, unit: Fighter, zoom: number): void {
  const ground = tileToWorld(unit.x, unit.y);
  const view = { x: ground.x, y: ground.y - (unit.climb > 0 ? unit.climb * 26 : 0) };
  const sheet = unitSheet(unit.side, unit.kind);
  const selected = unit.side === 'player' && (sim.selection.includes(unit.squadId) || unit.squadId === sim.selected);
  const wantH = unit.kind === 'boss' || unit.kind === 'hero' ? 70 : unit.kind === 'lancer' ? 64 : 58;
  let drawX = view.x;
  let drawY = view.y;
  let spriteH = wantH;
  let barShift = 0;
  ctx.save();
  ctx.globalAlpha = unit.alive ? 1 : Math.max(0, unit.fade);
  const fallen = unit.alive ? 0 : (1 - unit.fade);
  contactShadow(ctx, view.x, view.y + 6, unit.kind === 'boss' || unit.kind === 'lancer' ? 18 : 13, 5);
  if (selected) {
    ctx.strokeStyle = '#f0d27a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(view.x, view.y + 6, 18, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 244, 196, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(view.x, view.y + 6, 14, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const breath = Math.sin(sim.time * (unit.moving ? 9 : 2.4) + unit.x * 1.3);
  const bob = unit.alive ? breath * (unit.moving ? 1.2 : 0.6) : 0;
  const angle = (unit.facing * Math.PI) / 4;
  const swingSpan = unit.kind === 'lancer' ? 0.3 : 0.26;
  const lungeAmp = unit.swing > 0 ? (unit.kind === 'lancer' ? 11 : unit.kind === 'monk' ? 8 : 4) : 0;
  const lunge = lungeAmp ? Math.sin((1 - unit.swing / swingSpan) * Math.PI) * lungeAmp : 0;
  const recoil = unit.hurt > 0 ? -Math.sin((1 - unit.hurt / 0.24) * Math.PI) * (unit.kind === 'lancer' ? 2 : 3.4) : 0;

  if (sheet) {
    const { frame, fallback } = frameOf(sheet, unit, sim.time);
    const height = fitSource(wantH, frame.h, zoom);
    const width = height * (frame.w / frame.h);
    const screenH = height * zoom;
    const mip = pickMip(sheet.image, screenH);
    const scale = mip.scale;
    const reach = fallback && unit.swing > 0 ? lunge : lunge * 0.35;
    const snap = (value: number) => Math.round(value * zoom) / zoom;
    drawX = snap(view.x + Math.cos(angle) * (reach + recoil));
    drawY = snap(view.y + bob + Math.sin(angle) * (reach + recoil) + fallen * 8);
    spriteH = height;
    barShift = frameCenterShift(sheet, frame) * (width / frame.w);
    ctx.save();
    ctx.translate(drawX, drawY);
    if (!unit.alive) ctx.rotate((unit.facing < 4 ? 1 : -1) * fallen * 1.15);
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
    if (banner) drawProp(ctx, banner, drawX + 12, drawY - wantH + 18, unit.kind === 'lancer' ? 22 : 28, zoom);
  }

  const bar = unit.kind === 'boss' ? 28 : 18;
  const barX = drawX + barShift;
  const barY = drawY - spriteH + 2;
  ctx.fillStyle = 'rgba(20, 14, 10, 0.75)';
  ctx.fillRect(barX - bar / 2, barY, bar, 3);
  ctx.fillStyle = unit.side === 'player' ? '#8aa56a' : '#a45a48';
  ctx.fillRect(barX - bar / 2, barY, bar * Math.max(0, unit.hp / unit.maxHp), 3);
  ctx.restore();
}

const frameShifts = new WeakMap<UnitSheet, Map<string, number>>();

/** Horizontal offset from the frame midpoint to the opaque sprite center, in source pixels. */
function frameCenterShift(sheet: UnitSheet, frame: FrameRect): number {
  let cache = frameShifts.get(sheet);
  if (!cache) {
    cache = new Map();
    frameShifts.set(sheet, cache);
  }
  const key = `${frame.x},${frame.y},${frame.w},${frame.h}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let shift = 0;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = frame.w;
    canvas.height = frame.h;
    const probe = canvas.getContext('2d', { willReadFrequently: true });
    if (probe) {
      probe.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      const pixels = probe.getImageData(0, 0, frame.w, frame.h).data;
      let minX = frame.w;
      let maxX = -1;
      for (let y = 0; y < frame.h; y++) {
        for (let x = 0; x < frame.w; x++) {
          if (pixels[(y * frame.w + x) * 4 + 3] > 40) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
      }
      if (maxX >= minX) shift = (minX + maxX) / 2 - frame.w / 2;
    }
  } catch {
    shift = 0;
  }
  cache.set(key, shift);
  return shift;
}

export function drawMinimap(ctx: CanvasRenderingContext2D, sim: BattleSim, w: number, h: number, cam?: Camera, viewW = 0, viewH = 0, inset: ViewInset = {}): void {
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
    const rect = viewRect(cam, viewW, viewH, inset);
    const mapW = sim.config.map.width * TILE;
    const mapH = sim.config.map.height * TILE;
    const x0 = Math.max(0, rect.x);
    const y0 = Math.max(0, rect.y);
    const x1 = Math.min(mapW, rect.x + rect.w);
    const y1 = Math.min(mapH, rect.y + rect.h);
    if (x1 > x0 && y1 > y0) {
      ctx.strokeStyle = '#f3ead4';
      ctx.strokeRect((x0 / TILE) * sx, (y0 / TILE) * sy, ((x1 - x0) / TILE) * sx, ((y1 - y0) / TILE) * sy);
    }
  }
}
