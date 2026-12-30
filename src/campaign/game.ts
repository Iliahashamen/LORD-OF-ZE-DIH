import './game.css';
import '../ui/koh-menu.css';
import { loadSettings, storeSettings, type Settings } from '../save/storage';
import { getLang, setLang, t, type MsgKey } from '../i18n';
import { applyUiTheme } from '../ui/theme';
import { paintUi, watchUi } from '../ui/nine';
import { BUILDINGS, DISTRICT_POS, FIELDS, MAP, PLACEABLE, ROADS, SHOP } from './balance';
import { resolveBattle } from './battle';
import { canPlace, placeBuilding } from './buildings';
import { armyPrepHook, battleHook, itemsHook } from './bridges';
import { installCampaignHooks } from './hooks';
import {
  applyBattleResult,
  canAttack,
  districtStatus,
  feedArmy,
  feedCost,
  incomeTick,
  nextDistrict,
} from './economy';
import {
  applyPan,
  cameraToScreen,
  clampCamera,
  createCamera,
  depthByFootY,
  dragPan,
  DRAG_THRESHOLD,
  keyPan,
  holdWorldUnderCursor,
  screenToWorldCam,
  snap,
  TILT,
  TOWN_TILE,
  tweenZoom,
  type TownCamera,
  type ViewInset,
} from '../render/projection';
import { canRecruitType, heal, healCost, livingCount, recruit, recruitCost } from './roster';
import { clearCampaign, loadCampaign, storeCampaign } from './save';
import { CHIMNEYS, peasantFacing, peasantFrame, spawnPeasants, tickPeasants, type Peasant } from './life';
import { drawFrame, drawSprite, drawTile, drawWavingBanner, loadCampaignSprites } from './sprites';
import { freshCampaign } from './state';
import type { BattleResult, CampaignState, DistrictId, PlaceableKind, SquadType } from './types';

type Screen = 'menu' | 'faction' | 'town' | 'prep' | 'battle' | 'result';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const ctx = canvas.getContext('2d')!;

let settings: Settings = loadSettings();
let screen: Screen = 'menu';
let state: CampaignState | null = loadCampaign();
let placing: PlaceableKind | null = null;
let ghost = { x: 0, y: 0, ok: false, reason: 'ok' as 'ok' | 'radius' | 'overlap' | 'bounds' | 'cost' | 'kind' | 'field' };
const rising = new Map<number, number>();
let pending: DistrictId | null = null;
let lastResult: BattleResult | null = null;
let lastIncome = { gold: 0, food: 0 };
let toast = '';
let confirmNew = false;
const cam: TownCamera = createCamera();
let pointer = { x: 0, y: 0, inside: false };
let drag: { x: number; y: number; cx: number; cy: number; pan: boolean; button: number } | null = null;
let zoomAnchor: { sx: number; sy: number; x: number; y: number } | null = null;
const keys = new Set<string>();
let lastFrame = performance.now();
let paused = false;
const fromMenu = new URLSearchParams(location.search).get('town') === '1';
const peasants: Peasant[] = spawnPeasants();
let townTime = 0;
let hoverHint = '';
const TOWN_EDGE = 8;
const WHEEL_ZOOM_GAP_MS = 220;
const WHEEL_ZOOM_DELTA = 40;
const COACH_KEY = 'lozd-town-coach-v1';
let wheelAcc = 0;
let lastWheelZoom = 0;
let coachStep = 0;
let recruitShow: { type: SquadType; until: number } | null = null;

const TOWN_INSET: ViewInset = { left: 10, top: 64, right: 328, bottom: 92 };

function resize(): void {
  canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
  canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  canvas.style.imageRendering = 'auto';
  if (screen === 'town') clampTown();
}

function view() {
  return { w: window.innerWidth, h: window.innerHeight };
}

let menuBackdrop: HTMLImageElement | null = null;

function drawMenuBackdrop(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = '#161310';
  ctx.fillRect(0, 0, width, height);
  if (!menuBackdrop) {
    menuBackdrop = new Image();
    menuBackdrop.src = new URL('./assets/campaign/menu-rizhon.jpg', window.location.href).href;
  }
  if (menuBackdrop.complete && menuBackdrop.naturalWidth) {
    const scale = Math.max(width / menuBackdrop.naturalWidth, height / menuBackdrop.naturalHeight);
    const drawW = menuBackdrop.naturalWidth * scale;
    const drawH = menuBackdrop.naturalHeight * scale;
    ctx.drawImage(menuBackdrop, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  }
  ctx.fillStyle = 'rgba(10, 8, 6, 0.16)';
  ctx.fillRect(0, 0, width, height);
}

function townBounds() {
  return { minX: 0, minY: 0, maxX: MAP.w, maxY: MAP.h };
}

function clampTown(): void {
  clampCamera(cam, townBounds(), view(), TOWN_INSET);
}

function lookAtCamp(): void {
  const area = view();
  const playW = Math.max(1, area.w - (TOWN_INSET.left ?? 0) - (TOWN_INSET.right ?? 0));
  const playH = Math.max(1, area.h - (TOWN_INSET.top ?? 0) - (TOWN_INSET.bottom ?? 0));
  const mapW = MAP.w * TOWN_TILE;
  const mapH = MAP.h * TOWN_TILE * TILT;
  const zoom = Math.max(0.72, Math.min(playW / mapW, playH / mapH));
  cam.zoom = zoom;
  cam.zoomGoal = zoom;
  const playCx = (TOWN_INSET.left ?? 0) + playW / 2;
  const playCy = (TOWN_INSET.top ?? 0) + playH / 2;
  cam.x = snap(mapW / 2 - (playCx - area.w / 2) / zoom);
  cam.y = snap(mapH / 2 - (playCy - area.h / 2) / zoom);
  clampTown();
}

function screenToWorld(sx: number, sy: number): { x: number; y: number } {
  return screenToWorldCam(cam, view(), sx, sy);
}

function project(x: number, y: number, z = 0): { x: number; y: number } {
  return cameraToScreen(cam, view(), x, y, z);
}

const SCENERY = [
  { key: 'scenery.tree', x: 4.55, y: 8.95 },
  { key: 'scenery.treeB', x: 0.55, y: 4.15 },
  { key: 'scenery.treeC', x: 5.85, y: 3.55 },
  { key: 'scenery.tree', x: 10.55, y: 8.55 },
  { key: 'scenery.treeB', x: 13.25, y: 4.85 },
  { key: 'scenery.treeC', x: 0.55, y: 11.25 },
  { key: 'scenery.tree', x: 13.15, y: 7.85 },
  { key: 'scenery.house', x: 1.25, y: 9.85 },
  { key: 'scenery.stone', x: 10.15, y: 10.55 },
  { key: 'scenery.hut', x: 0.95, y: 5.55 },
  { key: 'scenery.gable', x: 12.45, y: 6.55 },
  { key: 'scenery.bush', x: 2.85, y: 4.55 },
  { key: 'scenery.bush', x: 8.55, y: 9.85 },
  { key: 'scenery.bush', x: 9.55, y: 5.55 },
];

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function sampleRoad(path: { x: number; y: number }[]): { x: number; y: number }[] {
  if (path.length < 2) return path;
  const padded = [path[0], ...path, path[path.length - 1]];
  const samples: { x: number; y: number }[] = [];
  for (let i = 1; i < padded.length - 2; i++) {
    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      samples.push({
        x: catmull(padded[i - 1].x, padded[i].x, padded[i + 1].x, padded[i + 2].x, t),
        y: catmull(padded[i - 1].y, padded[i].y, padded[i + 1].y, padded[i + 2].y, t),
      });
    }
  }
  samples.push(path[path.length - 1]);
  return samples;
}

function roadEdge(samples: { x: number; y: number }[], side: 1 | -1, seed: number): { x: number; y: number }[] {
  return samples.map((point, index) => {
    const prev = samples[Math.max(0, index - 1)];
    const next = samples[Math.min(samples.length - 1, index + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const wobble = Math.sin(index * 0.37 + seed) * 0.028 + Math.sin(index * 0.19 + seed * 1.7) * 0.018;
    const half = 0.34 + wobble;
    return {
      x: point.x + (-dy / len) * half * side,
      y: point.y + (dx / len) * half * side,
    };
  });
}

function fillRoadPoly(points: { x: number; y: number }[], color: string): void {
  if (!points.length) return;
  ctx.beginPath();
  const first = project(points[0].x, points[0].y);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i++) {
    const p = project(points[i].x, points[i].y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawRoads(): void {
  ctx.save();
  for (const [index, path] of ROADS.entries()) {
    const samples = sampleRoad(path);
    const left = roadEdge(samples, 1, index * 3.1);
    const right = roadEdge(samples, -1, index * 3.1 + 1.4);
    const fringeLeft = roadEdge(samples, 1, index * 3.1).map((point, i) => ({
      x: point.x + (point.x - samples[i].x) * 0.28,
      y: point.y + (point.y - samples[i].y) * 0.28,
    }));
    const fringeRight = roadEdge(samples, -1, index * 3.1 + 1.4).map((point, i) => ({
      x: point.x + (point.x - samples[i].x) * 0.28,
      y: point.y + (point.y - samples[i].y) * 0.28,
    }));
    fillRoadPoly([...fringeLeft, ...fringeRight.slice().reverse()], 'rgba(86, 70, 44, 0.32)');
    fillRoadPoly([...left, ...right.slice().reverse()], '#8a7048');
    ctx.save();
    ctx.beginPath();
    const start = project(left[0].x, left[0].y);
    ctx.moveTo(start.x, start.y);
    for (const point of left.slice(1)) {
      const p = project(point.x, point.y);
      ctx.lineTo(p.x, p.y);
    }
    for (const point of right.slice().reverse()) {
      const p = project(point.x, point.y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.clip();
    const xs = samples.map((point) => project(point.x, point.y).x);
    const ys = samples.map((point) => project(point.x, point.y).y);
    const minX = Math.min(...xs) - 24;
    const maxX = Math.max(...xs) + 24;
    const minY = Math.min(...ys) - 24;
    const maxY = Math.max(...ys) + 24;
    ctx.globalAlpha = 0.55;
    for (let y = minY; y < maxY; y += 28) {
      for (let x = minX; x < maxX; x += 28) {
        drawTile(ctx, 'tile.dirt', x, y, 30, 30);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  ctx.restore();
}

function drawFields(): void {
  for (const field of FIELDS) {
    const nw = project(field.x, field.y);
    const ne = project(field.x + field.w, field.y);
    const se = project(field.x + field.w, field.y + field.h);
    const sw = project(field.x, field.y + field.h);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(nw.x, nw.y);
    ctx.lineTo(ne.x, ne.y);
    ctx.lineTo(se.x, se.y);
    ctx.lineTo(sw.x, sw.y);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#8a7a3a';
    ctx.fill();
    const minX = Math.min(nw.x, ne.x, se.x, sw.x);
    const maxX = Math.max(nw.x, ne.x, se.x, sw.x);
    const minY = Math.min(nw.y, ne.y, se.y, sw.y);
    const maxY = Math.max(nw.y, ne.y, se.y, sw.y);
    for (let y = minY; y < maxY; y += 46) {
      for (let x = minX; x < maxX; x += 46) {
        drawTile(ctx, 'tile.fieldPatch', x, y, 48, 48);
      }
    }
    ctx.restore();
    drawFence(field);
  }
}

function drawFence(field: { x: number; y: number; w: number; h: number }): void {
  const posts: { x: number; y: number }[] = [];
  const step = 0.42;
  for (let x = field.x; x <= field.x + field.w + 0.01; x += step) {
    posts.push({ x, y: field.y }, { x, y: field.y + field.h });
  }
  for (let y = field.y + step; y < field.y + field.h - 0.01; y += step) {
    posts.push({ x: field.x, y }, { x: field.x + field.w, y });
  }
  ctx.save();
  ctx.strokeStyle = '#6a5434';
  ctx.lineWidth = Math.max(1.5, 2.2 * cam.zoom);
  const rails = [
    [{ x: field.x, y: field.y }, { x: field.x + field.w, y: field.y }],
    [{ x: field.x, y: field.y + field.h }, { x: field.x + field.w, y: field.y + field.h }],
    [{ x: field.x, y: field.y }, { x: field.x, y: field.y + field.h }],
    [{ x: field.x + field.w, y: field.y }, { x: field.x + field.w, y: field.y + field.h }],
  ];
  for (const [a, b] of rails) {
    const pa = project(a.x, a.y);
    const pb = project(b.x, b.y);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y - 7 * cam.zoom);
    ctx.lineTo(pb.x, pb.y - 7 * cam.zoom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y - 3 * cam.zoom);
    ctx.lineTo(pb.x, pb.y - 3 * cam.zoom);
    ctx.stroke();
  }
  for (const post of posts) {
    const p = project(post.x, post.y);
    ctx.fillStyle = '#5a4630';
    ctx.fillRect(p.x - 1.4 * cam.zoom, p.y - 11 * cam.zoom, 2.8 * cam.zoom, 12 * cam.zoom);
    ctx.fillStyle = '#8a7048';
    ctx.fillRect(p.x - 1.4 * cam.zoom, p.y - 11 * cam.zoom, 2.8 * cam.zoom, 2.2 * cam.zoom);
  }
  ctx.restore();
}

function drawFarmsMark(x: number, y: number): void {
  const ground = project(x, y + 0.55);
  ctx.save();
  ctx.fillStyle = 'rgba(92, 74, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y, 34 * cam.zoom, 12 * cam.zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  const sign = project(x + 1.15, y + 0.55);
  ctx.fillStyle = '#5a4630';
  ctx.fillRect(sign.x - 1.6 * cam.zoom, sign.y - 16 * cam.zoom, 3.2 * cam.zoom, 16 * cam.zoom);
  ctx.fillStyle = '#8a7048';
  ctx.fillRect(sign.x - 11 * cam.zoom, sign.y - 26 * cam.zoom, 22 * cam.zoom, 11 * cam.zoom);
  ctx.strokeStyle = '#4a3a24';
  ctx.lineWidth = 1;
  ctx.strokeRect(sign.x - 11 * cam.zoom, sign.y - 26 * cam.zoom, 22 * cam.zoom, 11 * cam.zoom);
  ctx.restore();
}

function drawCell(x: number, y: number, fill: string, tile: string): void {
  const a = project(x, y);
  const b = project(x + 1, y + 1);
  const left = Math.floor(a.x);
  const top = Math.floor(a.y);
  const width = Math.ceil(b.x) - left + 2;
  const height = Math.ceil(b.y) - top + 2;
  ctx.fillStyle = fill;
  ctx.fillRect(left, top, width, height);
  drawTile(ctx, tile, left, top, width, height);
}

function drawWorldEllipse(x: number, y: number, radius: number, stroke: string, fill?: string): void {
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const p = project(x + Math.cos(ang) * radius, y + Math.sin(ang) * radius);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function zoomAt(sx: number, sy: number, direction: 1 | -1): void {
  const world = screenToWorld(sx, sy);
  const next = Math.max(0.72, Math.min(2.4, cam.zoomGoal * (direction > 0 ? 1.12 : 1 / 1.12)));
  if (Math.abs(next - cam.zoomGoal) < 0.001) return;
  cam.zoomGoal = next;
  zoomAnchor = { sx, sy, x: world.x, y: world.y };
}

function townEdgePan(sx: number, sy: number, inside: boolean): { dx: number; dy: number } {
  if (!inside) return { dx: 0, dy: 0 };
  const area = view();
  let dx = 0;
  let dy = 0;
  if (sx <= TOWN_EDGE) dx = -1;
  else if (sx >= area.w - TOWN_EDGE) dx = 1;
  if (sy <= TOWN_EDGE) dy = -1;
  else if (sy >= area.h - TOWN_EDGE) dy = 1;
  return { dx, dy };
}

function coachDone(): boolean {
  try {
    return localStorage.getItem(COACH_KEY) === 'done';
  } catch {
    return true;
  }
}

function startCoach(): void {
  coachStep = coachDone() ? 0 : 1;
}

function finishCoach(): void {
  coachStep = 0;
  try {
    localStorage.setItem(COACH_KEY, 'done');
  } catch {
    /* private mode */
  }
}

function advanceCoach(from: number): void {
  if (coachStep === from) coachStep = from + 1;
  if (coachStep > 3) finishCoach();
}

function buildBlock(kind: PlaceableKind): string | null {
  if (!state) return t('camp.why.kind');
  const def = BUILDINGS[kind];
  if (state.resources.gold < def.gold) return t('camp.why.gold');
  if (state.resources.food < def.food) return t('camp.why.food');
  return null;
}

function recruitBlock(type: SquadType): string | null {
  if (!state) return t('camp.cantRecruit');
  if (!canRecruitType(state, type)) return t('camp.why.barracks');
  if (state.resources.gold < recruitCost(state, type)) return t('camp.why.gold');
  return null;
}

function aimGhost(): void {
  if (!state || !placing) return;
  const sx = pointer.x || window.innerWidth / 2;
  const sy = pointer.y || window.innerHeight / 2;
  const world = screenToWorld(sx, sy);
  ghost.x = world.x;
  ghost.y = world.y;
  const check = canPlace(state, placing, world.x, world.y);
  ghost.ok = check.ok;
  ghost.reason = check.reason;
}

function save(): void {
  if (state) storeCampaign(state);
}

function outlined(text: string, x: number, y: number, fill = '#f4fbff'): void {
  ctx.font = '15px "Lozd Text", serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1b1b24';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function districtName(id: DistrictId): string {
  return t(id === 'farms' ? 'camp.farms' : 'camp.hall');
}

function buildingName(kind: string): string {
  return t(`camp.b.${kind}` as MsgKey);
}

function drawTown(): void {
  ctx.fillStyle = '#3d4a32';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  if (!state) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (let y = -8; y < MAP.h + 8; y++) {
    for (let x = -8; x < MAP.w + 8; x++) {
      const inside = x >= 0 && y >= 0 && x < MAP.w && y < MAP.h;
      drawCell(x, y, '#4a5a38', 'tile.grass');
    }
  }
  drawRoads();
  drawFields();

  const keep = state.buildings.find((building) => building.kind === 'keep');
  if (placing && keep) drawWorldEllipse(keep.x, keep.y, 5.2, 'rgba(220, 200, 120, 0.28)');

  const drawables = depthByFootY([
    ...state.buildings.map((building) => ({ y: building.y, kind: 'b' as const, building })),
    ...SCENERY.map((item) => ({ y: item.y, kind: 's' as const, item })),
    ...peasants.map((item) => ({ y: item.y, kind: 'p' as const, item })),
    ...(['farms', 'hall'] as DistrictId[]).map((id) => ({ y: DISTRICT_POS[id].y, kind: 'd' as const, id })),
  ]);

  for (const item of drawables) {
    if (item.kind === 'b') {
      const p = project(item.building.x, item.building.y);
      const born = rising.get(item.building.id);
      const age = born == null ? 1 : Math.min(1, (townTime - born) / 1.15);
      if (born != null && age >= 1) rising.delete(item.building.id);
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.78 * age;
      const scale = cam.zoom * (0.28 + 0.72 * age);
      if (!drawSprite(ctx, `building.${item.building.kind}`, p.x, p.y, scale)) {
        ctx.fillStyle = '#6a5a48';
        ctx.fillRect(p.x - 16, p.y - 36, 32, 24);
        ctx.fillStyle = '#8a4030';
        ctx.fillRect(p.x - 18, p.y - 48, 36, 14);
      }
      if (age < 1) {
        const post = 30 * cam.zoom;
        const rise = Math.max(18 * cam.zoom, 70 * cam.zoom * age);
        ctx.globalAlpha = 1;
        ctx.fillStyle = `rgba(78, 60, 38, ${0.82 * (1 - age * 0.4)})`;
        ctx.fillRect(p.x - post, p.y - 8 * cam.zoom, post * 2, 12 * cam.zoom);
        ctx.strokeStyle = `rgba(232, 206, 148, ${0.98 - 0.25 * age})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - post, p.y);
        ctx.lineTo(p.x - post, p.y - rise);
        ctx.moveTo(p.x + post, p.y);
        ctx.lineTo(p.x + post, p.y - rise);
        ctx.moveTo(p.x - post, p.y - rise);
        ctx.lineTo(p.x + post, p.y - rise);
        ctx.moveTo(p.x - post, p.y - rise * 0.5);
        ctx.lineTo(p.x + post, p.y - rise * 0.5);
        ctx.stroke();
      }
      ctx.restore();
      outlined(buildingName(item.building.kind), p.x, p.y + 14);
    } else if (item.kind === 's') {
      const p = project(item.item.x, item.item.y);
      drawSprite(ctx, item.item.key, p.x, p.y, cam.zoom);
    } else if (item.kind === 'p') {
      const p = project(item.item.x, item.item.y);
      const facing = peasantFacing(item.item);
      if (!drawFrame(ctx, `unit.peasant.${facing}`, peasantFrame(item.item), 8, p.x, p.y, cam.zoom * 0.92)) {
        ctx.fillStyle = '#c4b48a';
        ctx.fillRect(p.x - 4, p.y - 14, 8, 14);
      }
    } else {
      const pos = DISTRICT_POS[item.id];
      const p = project(pos.x, pos.y);
      const status = districtStatus(state, item.id);
      ctx.save();
      if (status === 'locked') ctx.globalAlpha = 0.4;
      if (!drawSprite(ctx, `district.${item.id}`, p.x, p.y, cam.zoom * 1.15)) {
        ctx.fillStyle = status === 'locked' ? '#666' : '#8a4030';
        ctx.fillRect(p.x - 22, p.y - 40, 44, 28);
      }
      if (status === 'next' && item.id === 'farms') drawFarmsMark(pos.x, pos.y);
      if (status === 'next' && item.id === 'hall') {
        const mark = project(pos.x, pos.y + 0.45);
        ctx.fillStyle = 'rgba(92, 74, 42, 0.24)';
        ctx.beginPath();
        ctx.ellipse(mark.x, mark.y, 36 * cam.zoom, 12 * cam.zoom, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (status === 'conquered') drawWavingBanner(ctx, 'banner.player', p.x + 22, p.y - 4, cam.zoom * 1.15, townTime);
      ctx.restore();
      outlined(districtName(item.id), p.x, p.y + 16, status === 'locked' ? '#9aa0a6' : '#f4fbff');
      outlined(status === 'locked' ? t('camp.locked') : status === 'next' ? t('camp.attack') : t('camp.held'), p.x, p.y + 30, '#ffe08a');
    }
  }

  if (placing) {
    const def = BUILDINGS[placing];
    const tone = ghost.ok ? 'rgba(80, 220, 90, 0.95)' : 'rgba(220, 70, 70, 0.95)';
    const fill = ghost.ok ? 'rgba(80, 220, 90, 0.18)' : 'rgba(220, 70, 70, 0.22)';
    drawWorldEllipse(ghost.x, ghost.y, def.radius, tone, fill);
    drawWorldEllipse(ghost.x, ghost.y, def.footprint, tone, ghost.ok ? 'rgba(80, 220, 90, 0.38)' : 'rgba(220, 70, 70, 0.42)');
    const a = project(ghost.x - def.footprint, ghost.y - def.footprint);
    const b = project(ghost.x + def.footprint, ghost.y + def.footprint);
    ctx.strokeStyle = tone;
    ctx.lineWidth = 3;
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    const p = project(ghost.x, ghost.y);
    ctx.save();
    ctx.globalAlpha = 0.82;
    drawSprite(ctx, `building.${placing}`, p.x, p.y, cam.zoom);
    ctx.restore();
  }

  if (recruitShow && townTime < recruitShow.until && keep) {
    const p = project(keep.x + 0.85, keep.y + 0.35);
    if (!drawSprite(ctx, recruitShow.type === 'archers' ? 'unit.archers' : 'unit.infantry', p.x, p.y, cam.zoom * 0.9)) {
      ctx.fillStyle = '#d8c48a';
      ctx.fillRect(p.x - 5, p.y - 16, 10, 16);
    }
  } else if (recruitShow && townTime >= recruitShow.until) {
    recruitShow = null;
  }

  drawSmoke();
  const keepFlag = state.buildings.find((building) => building.kind === 'keep');
  if (keepFlag) {
    const p = project(keepFlag.x + 0.15, keepFlag.y - 0.15);
    drawWavingBanner(ctx, 'banner.player', p.x + 18 * cam.zoom, p.y - 52 * cam.zoom, cam.zoom, townTime);
  }
}

function drawSmoke(): void {
  for (const chimney of CHIMNEYS) {
    const base = project(chimney.x, chimney.y);
    for (let i = 0; i < 4; i++) {
      const t = (townTime * 0.55 + i * 0.28 + chimney.x) % 1.2;
      const p = project(chimney.x, chimney.y, chimney.lift * 64 + t * 28);
      const alpha = Math.max(0, 0.42 - t * 0.22);
      ctx.fillStyle = `rgba(210, 204, 192, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(p.x + Math.sin(townTime * 2 + i) * 4, p.y, 5 + t * 7, 4 + t * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    void base;
  }
}

const ITEM_NAMES: Record<string, string> = {
  ringOfJu: 'RING OF JU',
  megaBihSword: 'MEGA BIH SWORD',
  yablaka: 'YABLAKA',
  braceletOfSoften: 'BRACELET OF SOFTEN',
};

function itemName(id: string): string {
  return ITEM_NAMES[id] ?? id.toUpperCase();
}

function incomeLines(): string {
  if (!state) return '';
  return incomeTick(state).byBuilding
    .map((row) => `${buildingName(row.kind)} +${row.gold} ${t('camp.goldShort')} +${row.food} ${t('camp.foodShort')}`)
    .join('<br>');
}

function renderUi(): void {
  if (screen === 'menu') {
    ui.innerHTML = `<div class="screen menu-screen koh-menu"><div class="koh-card"><h1 class="koh-title">${t('game.title')}</h1><p class="koh-sub">${t('town.rizhon')}</p><div class="koh-stack">${state ? `<button data-act="continue">${t('menu.continue')}</button><button class="ghost" data-act="new">${t('menu.newGame')}</button>` : `<button data-act="play">${t('menu.play')}</button>`}<button class="ghost" data-act="credits">${t('menu.credits')}</button><button class="ghost" data-act="lang">${getLang() === 'en' ? 'RU' : 'EN'}</button></div></div></div>${confirmNew ? `<div class="screen dim koh-menu"><div class="koh-card"><p>${t('menu.startOverBody')}</p><button data-act="confirm-new">${t('menu.confirm')}</button></div></div>` : ''}`;
  } else if (screen === 'faction') {
    ui.innerHTML = `<div class="screen koh-menu"><div class="koh-card faction-card"><h1 class="koh-title">${t('setup.yourFaction')}</h1><div class="koh-stack"><button data-act="humans">${t('faction.humans')}</button><button data-act="orcs">${t('faction.orcs')}</button></div></div></div>`;
  } else if (screen === 'battle') {
    ui.innerHTML = '';
  } else if (screen === 'town' && state) {
    const camp = state;
    const next = nextDistrict(camp);
    ui.innerHTML = `<div class="camp-bar"><b>${t('camp.town')}</b><span>${t('hud.gold')} ${Math.floor(camp.resources.gold)}</span><span>${t('camp.food')} ${Math.floor(camp.resources.food)}</span><span>${t('camp.gems')} ${camp.resources.gems}</span><span>${t('camp.squad')} ${livingCount(camp)}</span>${fromMenu ? `<button data-act="world">${t('menu.back')}</button>` : ''}<button data-act="menu">${t('hud.menu')}</button></div>
      <div class="camp-panel">
        <b>${t('camp.manage')}</b>
        <p>${t('camp.income')}</p>
        <span class="camp-income">${incomeLines()}</span>
        <p>${t('camp.roster')}</p>
        ${camp.roster.squads.map((squad) => `<span>${t(`camp.u.${squad.type}` as MsgKey)} ${squad.count} HP${squad.hp} XP${squad.xp}</span>`).join('')}
        <div class="row">
          <button data-act="feed" ${camp.fed || camp.resources.food < feedCost(camp) ? `disabled title="${camp.fed ? t('camp.why.fed') : t('camp.why.food')}"` : ''}>${camp.fed ? t('camp.why.fed') : camp.resources.food < feedCost(camp) ? t('camp.why.food') : `${t('camp.feed')} ${feedCost(camp)}`}</button>
          <button data-act="heal" ${healCost(camp) <= 0 || camp.resources.gold < healCost(camp) ? `disabled title="${healCost(camp) <= 0 ? t('camp.why.healthy') : t('camp.why.gold')}"` : ''}>${healCost(camp) <= 0 ? t('camp.why.healthy') : camp.resources.gold < healCost(camp) ? t('camp.why.gold') : `${t('camp.heal')} ${healCost(camp)}`}</button>
        </div>
        <div class="row">
          ${(['infantry', 'archers', 'lancers', 'cavalry'] as SquadType[]).map((type) => {
            const why = recruitBlock(type);
            return `<button data-recruit="${type}" ${why ? `disabled title="${why}"` : ''}>${why ?? `${t(`camp.u.${type}` as MsgKey)} ${recruitCost(camp, type)}`}</button>`;
          }).join('')}
        </div>
        <p>${t('camp.items')}</p>
        <div class="row">${SHOP.map((item) => `<button data-buy="${item.id}">${itemName(item.id)} ${item.gems}</button>`).join('')}</div>
        <span>${camp.bag.map(itemName).join(', ') || t('td.noItems')}</span>
        <div class="row">${camp.bag.map((item) => `<button data-equip="${item}">${t('td.equip')} ${itemName(item)}</button>`).join('')}</div>
        ${camp.won ? `<p>${t('camp.won')}</p>` : `<p>${t('camp.next')}: ${next ? districtName(next) : '—'}</p>`}
        ${next === 'farms' ? `<button class="camp-attack" data-attack="farms">${t('camp.attackFarms')}</button>` : ''}
        ${next === 'hall' ? `<button class="camp-attack" data-attack="hall">${t('camp.attack')} ${districtName('hall')}</button>` : ''}
      </div>
      <div class="camp-build">${PLACEABLE.map((kind) => {
        const why = buildBlock(kind);
        return `<button data-build="${kind}" title="${why ?? t(`camp.fx.${kind}` as MsgKey)}" ${why ? 'disabled' : ''}>${why ?? `${buildingName(kind)} ${BUILDINGS[kind].gold}${t('camp.goldShort')} ${BUILDINGS[kind].food}${t('camp.foodShort')}`}</button>`;
      }).join('')}<button data-act="cancel">${t('camp.cancel')}</button></div>
      ${toast ? `<div class="camp-toast">${toast}</div>` : ''}
      <div class="camp-hint">${placing ? t('camp.placeHint') : hoverHint || t('camp.townHint')}</div>
      ${placing && !ghost.ok ? `<div class="camp-place-tip" style="left:${pointer.x + 16}px;top:${pointer.y - 28}px">${t(`camp.why.${ghost.reason}` as MsgKey)}</div>` : ''}
      ${!placing && hoverHint ? `<div class="camp-hover-tip" style="left:${pointer.x + 16}px;top:${pointer.y - 28}px">${hoverHint}</div>` : ''}
      ${coachStep ? `<div class="camp-coach" data-coach="${coachStep}"><p>${t(`camp.coach.${coachStep}` as MsgKey)}</p><div class="row"><button data-act="coach-next">${t('camp.coach.next')}</button><button data-act="coach-skip">${t('camp.coach.skip')}</button></div></div>` : ''}`;
  } else if (screen === 'prep' && state && pending) {
    ui.innerHTML = `<div class="camp-modal"><div class="card"><h1 class="title">${districtName(pending)}</h1><p>${state.fed ? t('camp.fed') : t('camp.hungry')}</p><p>${t('camp.squad')} ${livingCount(state)}</p><button data-act="fight">${t('td.fight')}</button><button class="ghost" data-act="town">${t('menu.back')}</button></div></div>`;
  } else if (screen === 'result' && lastResult) {
    ui.innerHTML = `<div class="screen koh-menu"><div class="koh-card koh-result"><h1 class="koh-title">${lastResult.won ? t('end.victory') : t('end.defeat')}</h1><p>${t('camp.lost')} ${lastResult.lostSoldiers}</p><p>${t('hud.gold')} +${lastResult.lootGold}</p><p>${t('camp.tick')} +${lastIncome.gold} ${t('camp.goldShort')} +${lastIncome.food} ${t('camp.foodShort')}</p><button data-act="town">${t('td.toTown')}</button></div></div>`;
  }
  paintUi(ui);
  bindUi();
}

function bindUi(): void {
  ui.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act!)));
  ui.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => el.addEventListener('click', () => {
    const kind = el.dataset.build as PlaceableKind;
    const why = buildBlock(kind);
    if (why) {
      toast = why;
      renderUi();
      return;
    }
    placing = kind;
    hoverHint = '';
    aimGhost();
    renderUi();
  }));
  ui.querySelectorAll<HTMLElement>('[data-recruit]').forEach((el) => el.addEventListener('click', () => {
    if (!state) return;
    const type = el.dataset.recruit as SquadType;
    const why = recruitBlock(type);
    if (why || !recruit(state, type)) {
      toast = why ?? t('camp.cantRecruit');
      renderUi();
      return;
    }
    toast = t('camp.recruited', { name: t(`camp.u.${type}` as MsgKey) });
    recruitShow = { type, until: townTime + 1.6 };
    advanceCoach(2);
    save();
    renderUi();
  }));
  ui.querySelectorAll<HTMLElement>('[data-attack]').forEach((el) => el.addEventListener('click', () => {
    const id = el.dataset.attack as DistrictId;
    if (id === 'farms') advanceCoach(3);
    openArmyPrep(id);
  }));
  ui.querySelectorAll<HTMLElement>('[data-buy]').forEach((el) => el.addEventListener('click', () => buy(el.dataset.buy!)));
  ui.querySelectorAll<HTMLElement>('[data-equip]').forEach((el) => el.addEventListener('click', () => equip(el.dataset.equip!)));
}

function buy(id: string): void {
  if (!state) return;
  const hook = itemsHook();
  if (hook?.buyItem(id)) {
    toast = t('notify.itemBought');
    save();
    renderUi();
    return;
  }
  const item = SHOP.find((entry) => entry.id === id);
  if (!item || state.resources.gems < item.gems || state.bag.includes(id) || state.equipped.includes(id)) {
    toast = t('tip.locked');
    renderUi();
    return;
  }
  state.resources.gems -= item.gems;
  state.bag.push(id);
  toast = t('notify.itemBought');
  save();
  renderUi();
}

function equip(id: string): void {
  if (!state) return;
  const hook = itemsHook();
  if (hook?.equipItem(id)) {
    save();
    renderUi();
    return;
  }
  if (!state.bag.includes(id) || state.equipped.length >= 2) return;
  state.bag = state.bag.filter((item) => item !== id);
  state.equipped.push(id);
  save();
  renderUi();
}

function act(name: string): void {
  if (name === 'play') {
    screen = 'faction';
  } else if (name === 'humans' || name === 'orcs') {
    state = freshCampaign(name);
    save();
    screen = 'town';
    lookAtCamp();
    startCoach();
  } else if (name === 'continue' && state) {
    screen = 'town';
    lookAtCamp();
    startCoach();
  } else if (name === 'new') confirmNew = true;
  else if (name === 'confirm-new') {
    clearCampaign();
    state = null;
    confirmNew = false;
    screen = 'faction';
  } else if (name === 'credits') {
    ui.innerHTML = `<div class="screen menu-screen"><div class="menu-card panel"><h1 class="title">${t('menu.credits')}</h1><p>${t('credits.body')}</p><button data-act="menu">${t('menu.back')}</button></div></div>`;
    paintUi(ui);
    ui.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act!)));
    return;
  } else if (name === 'lang') {
    settings.lang = getLang() === 'en' ? 'ru' : 'en';
    setLang(settings.lang);
    storeSettings(settings);
  } else if (name === 'menu' || name === 'world') {
    if (fromMenu || name === 'world') {
      location.assign(new URL('./', location.href).toString());
      return;
    }
    screen = 'menu';
    placing = null;
  } else if (name === 'cancel') placing = null;
  else if (name === 'feed' && state) {
    toast = feedArmy(state) ? t('camp.fed') : (state.fed ? t('camp.why.fed') : t('camp.why.food'));
    if (toast === t('camp.fed')) advanceCoach(2);
    save();
  } else if (name === 'heal' && state) {
    toast = heal(state) ? t('camp.healed') : (healCost(state) <= 0 ? t('camp.why.healthy') : t('camp.why.gold'));
    save();
  } else if (name === 'coach-next') {
    if (coachStep >= 3) finishCoach();
    else coachStep += 1;
  } else if (name === 'coach-skip') {
    finishCoach();
  } else if (name === 'town') {
    screen = 'town';
    pending = null;
  } else if (name === 'fight' && state && pending) {
    finishBattle(pending);
    return;
  }
  renderUi();
}

export function onBattleResult(result: BattleResult): void {
  if (!state) return;
  lastResult = result;
  lastIncome = applyBattleResult(state, result);
  save();
  screen = 'result';
  pending = null;
  resize();
  renderUi();
}

export function openArmyPrep(districtId: DistrictId): void {
  if (!state || !canAttack(state, districtId)) return;
  pending = districtId;
  const hook = armyPrepHook();
  if (hook) {
    hook.openArmyPrep(districtId);
    return;
  }
  screen = 'prep';
  renderUi();
}

function finishBattle(districtId: DistrictId): void {
  if (!state) return;
  const hook = battleHook();
  if (hook) {
    hook.startBattle(districtId, state.roster.squads);
    return;
  }
  onBattleResult(resolveBattle(state, districtId));
}

function hitDistrict(x: number, y: number): DistrictId | null {
  for (const id of ['farms', 'hall'] as DistrictId[]) {
    const pos = DISTRICT_POS[id];
    if (Math.hypot(pos.x - x, pos.y - y) < 1.3) return id;
  }
  return null;
}

function onPointer(event: PointerEvent): void {
  pointer = { x: event.clientX, y: event.clientY, inside: true };
  if (screen !== 'town' || !state) return;
  const world = screenToWorld(event.clientX, event.clientY);
  ghost.x = world.x;
  ghost.y = world.y;
  if (placing) {
    const check = canPlace(state, placing, world.x, world.y);
    ghost.ok = check.ok;
    ghost.reason = check.reason;
    const tip = ui.querySelector<HTMLElement>('.camp-place-tip');
    if (!check.ok) {
      if (tip) {
        tip.textContent = t(`camp.why.${check.reason}` as MsgKey);
        tip.style.left = `${event.clientX + 16}px`;
        tip.style.top = `${event.clientY - 28}px`;
      } else renderUi();
    } else if (tip) tip.remove();
  } else {
    const hovered = state.buildings.find((building) => Math.hypot(building.x - world.x, building.y - world.y) < BUILDINGS[building.kind].footprint + 0.35);
    const nextHint = hovered
      ? t('camp.hoverIncome', {
        name: buildingName(hovered.kind),
        gold: incomeTick(state).byBuilding.find((row) => row.id === hovered.id)?.gold ?? 0,
        food: incomeTick(state).byBuilding.find((row) => row.id === hovered.id)?.food ?? 0,
      })
      : '';
    if (nextHint !== hoverHint) {
      hoverHint = nextHint;
      const hint = ui.querySelector<HTMLElement>('.camp-hint');
      if (hint) hint.textContent = hoverHint || t('camp.townHint');
      const existing = ui.querySelector<HTMLElement>('.camp-hover-tip');
      if (!hoverHint) existing?.remove();
      else if (existing) {
        existing.textContent = hoverHint;
        existing.style.left = `${event.clientX + 16}px`;
        existing.style.top = `${event.clientY - 28}px`;
      } else {
        const tip = document.createElement('div');
        tip.className = 'camp-hover-tip';
        tip.textContent = hoverHint;
        tip.style.left = `${event.clientX + 16}px`;
        tip.style.top = `${event.clientY - 28}px`;
        ui.appendChild(tip);
      }
    } else {
      const tip = ui.querySelector<HTMLElement>('.camp-hover-tip');
      if (tip) {
        tip.style.left = `${event.clientX + 16}px`;
        tip.style.top = `${event.clientY - 28}px`;
      }
    }
  }
  if (event.type === 'pointerdown') {
    drag = { x: event.clientX, y: event.clientY, cx: cam.x, cy: cam.y, pan: false, button: event.button };
    return;
  }
  if (event.type === 'pointermove' && drag) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.pan || Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      drag.pan = true;
      dragPan(cam, drag, event.clientX, event.clientY);
      clampTown();
    }
  }
}

function onPointerUp(event: PointerEvent): void {
  pointer = { x: event.clientX, y: event.clientY, inside: true };
  if (screen !== 'town' || !state) {
    drag = null;
    return;
  }
  const wasDrag = !!drag?.pan;
  const button = drag?.button ?? event.button;
  drag = null;
  if (button === 2) {
    if (placing) {
      placing = null;
      renderUi();
    }
    return;
  }
  if (wasDrag) return;
  if (button !== 0) return;
  const world = screenToWorld(event.clientX, event.clientY);
  if (placing) {
    if (placeBuilding(state, placing, world.x, world.y)) {
      const built = state.buildings[state.buildings.length - 1];
      if (built) rising.set(built.id, townTime);
      toast = t('camp.built');
      placing = null;
      hoverHint = '';
      advanceCoach(1);
      save();
    } else toast = t(`camp.why.${canPlace(state, placing, world.x, world.y).reason}` as MsgKey);
    renderUi();
    return;
  }
  const district = hitDistrict(world.x, world.y);
  if (!district) return;
  if (!canAttack(state, district)) {
    toast = districtStatus(state, district) === 'locked' ? t('camp.locked') : t('camp.held');
    renderUi();
    return;
  }
  openArmyPrep(district);
}

function panCamera(dt: number): void {
  const keysMove = keyPan(keys);
  const edge = townEdgePan(pointer.x, pointer.y, pointer.inside);
  applyPan(cam, keysMove.dx + edge.dx, keysMove.dy + edge.dy, dt);
  clampTown();
}

function cancelPlace(event?: Event): void {
  if (!placing) return;
  event?.preventDefault();
  placing = null;
  hoverHint = '';
  renderUi();
}

export function bootCampaign(): void {
  applyUiTheme();
  setLang(settings.lang);
  document.body.style.filter = `brightness(${settings.brightness})`;
  canvas.classList.add('camp-view');
  canvas.style.imageRendering = 'auto';
  resize();
  watchUi(ui);
  void loadCampaignSprites();
  installCampaignHooks({
    getState: () => state,
    save,
    pause: (on) => {
      paused = on;
    },
    showTown: () => {
      if (!state) state = freshCampaign();
      screen = 'town';
      lookAtCamp();
      startCoach();
      renderUi();
    },
    applyResult: onBattleResult,
  });
  if (fromMenu) {
    const wanted = new URLSearchParams(location.search).get('faction') === 'orcs' ? 'orcs' : 'humans';
    if (!state || state.faction !== wanted) state = freshCampaign(wanted);
    save();
    screen = 'town';
    startCoach();
  }
  renderUi();
  canvas.addEventListener('pointermove', onPointer);
  canvas.addEventListener('pointerdown', onPointer);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });
  canvas.addEventListener('wheel', (event) => {
    if (screen !== 'town') return;
    event.preventDefault();
    const delta = event.deltaY;
    if (Math.abs(delta) < 1.5) return;
    wheelAcc += delta;
    const now = performance.now();
    if (now - lastWheelZoom < WHEEL_ZOOM_GAP_MS) return;
    if (Math.abs(wheelAcc) < WHEEL_ZOOM_DELTA) return;
    zoomAt(event.clientX, event.clientY, wheelAcc > 0 ? -1 : 1);
    wheelAcc = 0;
    lastWheelZoom = now;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => cancelPlace(event));
  window.addEventListener('keydown', (event) => {
    keys.add(event.key.toLowerCase());
    if (event.key === 'Escape') cancelPlace(event);
    if (event.key === '+' || event.key === '=') zoomAt(window.innerWidth / 2, window.innerHeight / 2, 1);
    if (event.key === '-' || event.key === '_') zoomAt(window.innerWidth / 2, window.innerHeight / 2, -1);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('resize', resize);
  lookAtCamp();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (paused) {
      requestAnimationFrame(loop);
      return;
    }
    townTime += dt;
    if (screen === 'town') {
      panCamera(dt);
      tickPeasants(peasants, dt);
    }
    cam.x = snap(cam.x);
    cam.y = snap(cam.y);
    cam.zoom = tweenZoom(cam.zoom, cam.zoomGoal, dt);
    if (zoomAnchor) {
      holdWorldUnderCursor(cam, view(), zoomAnchor.sx, zoomAnchor.sy, zoomAnchor.x, zoomAnchor.y);
      if (cam.zoom === cam.zoomGoal) zoomAnchor = null;
    }
    clampTown();
    if (screen === 'town' || screen === 'prep') drawTown();
    else if (screen !== 'battle') drawMenuBackdrop();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  (window as unknown as { __campaign: unknown }).__campaign = {
    onBattleResult,
    openArmyPrep,
    getState: () => state,
    getCamera: () => ({ ...cam }),
    getPlacing: () => placing,
    getGhost: () => ({ ...ghost }),
    setZoom: (zoom: number) => {
      cam.zoom = zoom;
      cam.zoomGoal = zoom;
    },
    showTown: () => {
      if (!state) state = freshCampaign();
      screen = 'town';
      lookAtCamp();
      startCoach();
      renderUi();
    },
  };
}

export function getCampaignState(): CampaignState | null {
  return state;
}

export function enterBattleView(): void {
  screen = 'battle';
  placing = null;
  ui.innerHTML = '';
}

export function showTown(): void {
  if (!state) state = freshCampaign();
  if (!state.faction) state.faction = 'humans';
  screen = 'town';
  lookAtCamp();
  startCoach();
  renderUi();
}
