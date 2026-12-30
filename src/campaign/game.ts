import './game.css';
import { loadSettings, storeSettings, type Settings } from '../save/storage';
import { getLang, setLang, t, type MsgKey } from '../i18n';
import { applyUiTheme } from '../ui/theme';
import { paintUi, watchUi } from '../ui/nine';
import { BUILDINGS, DISTRICT_POS, FIELDS, MAP, PLACEABLE, SHOP } from './balance';
import { resolveBattle } from './battle';
import { canPlace, placeBuilding } from './buildings';
import { armyPrepHook, battleHook, itemsHook } from './bridges';
import {
  applyBattleResult,
  canAttack,
  districtStatus,
  feedArmy,
  feedCost,
  incomeTick,
  nextDistrict,
} from './economy';
import { snapCamera, stepZoom } from '../battle/camera';
import { fromIso, toIso } from '../battle/iso';
import { worldToScreen, type Camera } from '../battle/render';
import { heal, healCost, livingCount, recruit, recruitCost } from './roster';
import { clearCampaign, loadCampaign, storeCampaign } from './save';
import { drawSprite, loadCampaignSprites } from './sprites';
import { freshCampaign } from './state';
import type { BattleResult, CampaignState, DistrictId, PlaceableKind, SquadType } from './types';

type Screen = 'menu' | 'town' | 'prep' | 'result';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const ctx = canvas.getContext('2d')!;

let settings: Settings = loadSettings();
let screen: Screen = 'menu';
let state: CampaignState | null = loadCampaign();
let placing: PlaceableKind | null = null;
let ghost = { x: 0, y: 0, ok: false };
let pending: DistrictId | null = null;
let lastResult: BattleResult | null = null;
let lastIncome = { gold: 0, food: 0 };
let toast = '';
let confirmNew = false;
const cam: Camera = { x: 0, y: 0, zoom: 1 };
let zoomGoal = 1;
let pointer = { x: 0, y: 0, inside: false };
let drag: { x: number; y: number; cx: number; cy: number; pan: boolean } | null = null;
const keys = new Set<string>();
let lastFrame = performance.now();

function resize(): void {
  canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
  canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.imageSmoothingEnabled = false;
}

function lookAtCamp(): void {
  const iso = toIso(3.2, 7.4);
  cam.x = snapCamera(iso.x);
  cam.y = snapCamera(iso.y);
}

function screenToWorld(sx: number, sy: number): { x: number; y: number } {
  const isoX = (sx - window.innerWidth / 2) / cam.zoom + cam.x;
  const isoY = (sy - window.innerHeight / 2) / cam.zoom + cam.y;
  return fromIso(isoX, isoY);
}

function project(x: number, y: number): { x: number; y: number } {
  return worldToScreen(cam, window.innerWidth, window.innerHeight, x, y);
}

function drawCell(x: number, y: number, fill: string): void {
  const a = project(x, y);
  const b = project(x + 1, y);
  const c = project(x + 1, y + 1);
  const d = project(x, y + 1);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 32, 18, 0.35)';
  ctx.stroke();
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
  zoomGoal = stepZoom(zoomGoal, direction);
  cam.zoom = zoomGoal;
  const iso = toIso(world.x, world.y);
  cam.x = snapCamera(iso.x - (sx - window.innerWidth / 2) / cam.zoom);
  cam.y = snapCamera(iso.y - (sy - window.innerHeight / 2) / cam.zoom);
}

function save(): void {
  if (state) storeCampaign(state);
}

function outlined(text: string, x: number, y: number, fill = '#f4fbff'): void {
  ctx.font = '12px "Lozd Pixel", monospace';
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
  ctx.fillStyle = '#1c2830';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  if (!state) return;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < MAP.h; y++) {
    for (let x = 0; x < MAP.w; x++) {
      const field = FIELDS.some((spot) => Math.hypot(spot.x - x, spot.y - y) < spot.r);
      drawCell(x, y, field ? '#a8943e' : '#4a7a3e');
    }
  }

  const keep = state.buildings.find((building) => building.kind === 'keep');
  if (keep) drawWorldEllipse(keep.x, keep.y, 5.2, 'rgba(220, 200, 120, 0.45)');

  const drawables = [
    ...state.buildings.map((building) => ({ foot: building.y, kind: 'b' as const, building })),
    ...(['farms', 'hall'] as DistrictId[]).map((id) => ({ foot: DISTRICT_POS[id].y, kind: 'd' as const, id })),
  ].sort((a, b) => a.foot - b.foot);

  for (const item of drawables) {
    if (item.kind === 'b') {
      const p = project(item.building.x, item.building.y);
      if (!drawSprite(ctx, `building.${item.building.kind}`, p.x, p.y, cam.zoom)) {
        ctx.fillStyle = '#6a5a48';
        ctx.fillRect(p.x - 16, p.y - 36, 32, 24);
        ctx.fillStyle = '#8a4030';
        ctx.fillRect(p.x - 18, p.y - 48, 36, 14);
      }
      outlined(buildingName(item.building.kind), p.x, p.y + 14);
    } else {
      const pos = DISTRICT_POS[item.id];
      const p = project(pos.x, pos.y);
      const status = districtStatus(state, item.id);
      ctx.save();
      if (status === 'locked') ctx.globalAlpha = 0.4;
      if (!drawSprite(ctx, `district.${item.id}`, p.x, p.y, cam.zoom)) {
        ctx.fillStyle = status === 'locked' ? '#666' : '#8a4030';
        ctx.fillRect(p.x - 22, p.y - 40, 44, 28);
      }
      if (status === 'next') {
        ctx.strokeStyle = '#f0d27a';
        ctx.lineWidth = 3;
        ctx.strokeRect(p.x - 28, p.y - 56, 56, 60);
      }
      if (status === 'conquered') drawSprite(ctx, 'banner.player', p.x + 18, p.y - 8, cam.zoom);
      ctx.restore();
      outlined(districtName(item.id), p.x, p.y + 16, status === 'locked' ? '#9aa0a6' : '#f4fbff');
      outlined(status === 'locked' ? t('camp.locked') : status === 'next' ? t('camp.attack') : t('camp.held'), p.x, p.y + 30, '#ffe08a');
    }
  }

  if (placing) {
    const def = BUILDINGS[placing];
    const tone = ghost.ok ? 'rgba(80, 220, 90, 0.9)' : 'rgba(220, 70, 70, 0.9)';
    drawWorldEllipse(ghost.x, ghost.y, def.radius, tone);
    drawWorldEllipse(ghost.x, ghost.y, def.footprint, tone, ghost.ok ? 'rgba(80, 220, 90, 0.35)' : 'rgba(220, 70, 70, 0.35)');
    const p = project(ghost.x, ghost.y);
    ctx.save();
    ctx.globalAlpha = 0.8;
    drawSprite(ctx, `building.${placing}`, p.x, p.y, cam.zoom);
    ctx.restore();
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
    ui.innerHTML = `<div class="screen menu-screen"><div class="menu-card panel"><h1 class="title">${t('game.title')}</h1><div class="stack">${state ? `<button data-act="continue">${t('menu.continue')}</button><button class="ghost" data-act="new">${t('menu.newGame')}</button>` : `<button data-act="play">${t('menu.play')}</button>`}<button class="ghost" data-act="lang">${getLang() === 'en' ? 'RU' : 'EN'}</button></div></div></div>${confirmNew ? `<div class="camp-modal"><div class="card"><p>${t('menu.startOverBody')}</p><button data-act="confirm-new">${t('menu.confirm')}</button></div></div>` : ''}`;
  } else if (screen === 'town' && state) {
    const camp = state;
    const next = nextDistrict(camp);
    ui.innerHTML = `<div class="camp-bar"><b>${t('camp.town')}</b><span>${t('hud.gold')} ${Math.floor(camp.resources.gold)}</span><span>${t('camp.food')} ${Math.floor(camp.resources.food)}</span><span>${t('camp.gems')} ${camp.resources.gems}</span><span>${t('camp.squad')} ${livingCount(camp)}</span><button data-act="menu">${t('hud.menu')}</button></div>
      <div class="camp-panel">
        <b>${t('camp.manage')}</b>
        <p>${t('camp.income')}</p>
        <span class="camp-income">${incomeLines()}</span>
        <p>${t('camp.roster')}</p>
        ${camp.roster.squads.map((squad) => `<span>${t(`camp.u.${squad.type}` as MsgKey)} ${squad.count} HP${squad.hp} XP${squad.xp}</span>`).join('')}
        <div class="row">
          <button data-act="feed">${t('camp.feed')} ${feedCost(camp)}</button>
          <button data-act="heal">${t('camp.heal')} ${healCost(camp)}</button>
        </div>
        <div class="row">
          ${(['infantry', 'archers', 'lancers', 'cavalry'] as SquadType[]).map((type) => `<button data-recruit="${type}">${t(`camp.u.${type}` as MsgKey)} ${recruitCost(camp, type)}</button>`).join('')}
        </div>
        <p>${t('camp.items')}</p>
        <div class="row">${SHOP.map((item) => `<button data-buy="${item.id}">${itemName(item.id)} ${item.gems}</button>`).join('')}</div>
        <span>${camp.bag.map(itemName).join(', ') || t('td.noItems')}</span>
        <div class="row">${camp.bag.map((item) => `<button data-equip="${item}">${t('td.equip')} ${itemName(item)}</button>`).join('')}</div>
        ${camp.won ? `<p>${t('camp.won')}</p>` : `<p>${t('camp.next')}: ${next ? districtName(next) : '—'}</p>`}
      </div>
      <div class="camp-build">${PLACEABLE.map((kind) => `<button data-build="${kind}">${buildingName(kind)} ${BUILDINGS[kind].gold} ${t('camp.goldShort')} ${BUILDINGS[kind].food} ${t('camp.foodShort')}</button>`).join('')}<button data-act="cancel">${t('camp.cancel')}</button></div>
      ${toast ? `<div class="camp-toast">${toast}</div>` : ''}
      <div class="camp-hint">${placing ? t('camp.placeHint') : t('camp.townHint')}</div>`;
  } else if (screen === 'prep' && state && pending) {
    ui.innerHTML = `<div class="camp-modal"><div class="card"><h1 class="title">${districtName(pending)}</h1><p>${state.fed ? t('camp.fed') : t('camp.hungry')}</p><p>${t('camp.squad')} ${livingCount(state)}</p><button data-act="fight">${t('td.fight')}</button><button class="ghost" data-act="town">${t('menu.back')}</button></div></div>`;
  } else if (screen === 'result' && lastResult) {
    ui.innerHTML = `<div class="camp-modal"><div class="card"><h1 class="title">${lastResult.won ? t('end.victory') : t('end.defeat')}</h1><p>${t('camp.lost')} ${lastResult.lostSoldiers}</p><p>${t('hud.gold')} +${lastResult.lootGold}</p><p>${t('camp.tick')} +${lastIncome.gold} ${t('camp.goldShort')} +${lastIncome.food} ${t('camp.foodShort')}</p><button data-act="town">${t('td.toTown')}</button></div></div>`;
  }
  paintUi(ui);
  bindUi();
}

function bindUi(): void {
  ui.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act!)));
  ui.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => el.addEventListener('click', () => {
    placing = el.dataset.build as PlaceableKind;
    renderUi();
  }));
  ui.querySelectorAll<HTMLElement>('[data-recruit]').forEach((el) => el.addEventListener('click', () => {
    if (!state) return;
    toast = recruit(state, el.dataset.recruit as SquadType) ? t('camp.recruited') : t('camp.cantRecruit');
    save();
    renderUi();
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
    state = freshCampaign();
    save();
    screen = 'town';
    lookAtCamp();
  } else if (name === 'continue' && state) {
    screen = 'town';
    lookAtCamp();
  } else if (name === 'new') confirmNew = true;
  else if (name === 'confirm-new') {
    clearCampaign();
    state = freshCampaign();
    save();
    confirmNew = false;
    screen = 'town';
    lookAtCamp();
  } else if (name === 'lang') {
    settings.lang = getLang() === 'en' ? 'ru' : 'en';
    setLang(settings.lang);
    storeSettings(settings);
  } else if (name === 'menu') {
    screen = 'menu';
    placing = null;
  } else if (name === 'cancel') placing = null;
  else if (name === 'feed' && state) {
    toast = feedArmy(state) ? t('camp.fed') : t('camp.hungry');
    save();
  } else if (name === 'heal' && state) {
    toast = heal(state) ? t('camp.healed') : t('notify.noGold');
    save();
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
  if (placing) ghost.ok = canPlace(state, placing, world.x, world.y).ok;
  if (event.type === 'pointerdown') {
    drag = { x: event.clientX, y: event.clientY, cx: cam.x, cy: cam.y, pan: event.button === 1 || event.button === 2 };
    return;
  }
  if (event.type === 'pointermove' && drag) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.pan || Math.hypot(dx, dy) > 6) {
      drag.pan = true;
      cam.x = snapCamera(drag.cx - dx / cam.zoom);
      cam.y = snapCamera(drag.cy - dy / cam.zoom);
    }
  }
}

function onPointerUp(event: PointerEvent): void {
  if (screen !== 'town' || !state) {
    drag = null;
    return;
  }
  const wasDrag = !!drag?.pan;
  const button = drag ? (event.button ?? 0) : event.button;
  drag = null;
  if (wasDrag) return;
  if (button === 2) {
    if (placing) {
      placing = null;
      renderUi();
    }
    return;
  }
  if (button !== 0) return;
  const world = screenToWorld(event.clientX, event.clientY);
  if (placing) {
    if (placeBuilding(state, placing, world.x, world.y)) {
      toast = t('camp.built');
      placing = null;
      save();
    } else toast = t('camp.badPlace');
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
  let dx = 0;
  let dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (pointer.inside) {
    if (pointer.x < 28) dx -= 1;
    if (pointer.x > window.innerWidth - 28) dx += 1;
    if (pointer.y < 28) dy -= 1;
    if (pointer.y > window.innerHeight - 28) dy += 1;
  }
  if (!dx && !dy) return;
  cam.x = snapCamera(cam.x + dx * 280 * dt / cam.zoom);
  cam.y = snapCamera(cam.y + dy * 280 * dt / cam.zoom);
}

function cancelPlace(event?: Event): void {
  if (!placing) return;
  event?.preventDefault();
  placing = null;
  renderUi();
}

export function bootCampaign(): void {
  applyUiTheme();
  setLang(settings.lang);
  document.body.style.filter = `brightness(${settings.brightness})`;
  resize();
  watchUi(ui);
  void loadCampaignSprites();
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
    zoomAt(event.clientX, event.clientY, event.deltaY > 0 ? -1 : 1);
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
    if (screen === 'town') panCamera(dt);
    cam.x = snapCamera(cam.x);
    cam.y = snapCamera(cam.y);
    cam.zoom = zoomGoal;
    if (screen === 'town' || screen === 'prep' || screen === 'result') drawTown();
    else {
      ctx.fillStyle = '#1a120e';
      ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  (window as unknown as { __campaign: unknown }).__campaign = {
    onBattleResult,
    openArmyPrep,
    getState: () => state,
    getCamera: () => ({ ...cam }),
    showTown: () => {
      if (!state) state = freshCampaign();
      screen = 'town';
      lookAtCamp();
      renderUi();
    },
  };
}
