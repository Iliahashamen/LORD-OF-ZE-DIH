import './battle.css';
import { applyUiTheme } from '../ui/theme';
import { getLang, setLang, t, type MsgKey } from '../i18n';
import { loadSettings } from '../save/storage';
import { heroAbilities } from './effects';
import {
  clampCamera,
  createCamera,
  drawZoom,
  jumpCamera,
  mapPixels,
  panCamera,
  screenToWorld,
  tickCamera,
  tileToWorld,
  worldToTile,
  zoomCameraAt,
  type Camera,
} from '../render/projection';
import { BATTLE_INSET } from './camera';
import { demoBattle } from './demo';
import { CASTLE_HALL } from './maps';
import { drawBattle, drawMinimap, worldToScreen } from './render';
import { BattleSim } from './sim';
import { loadBattleArt } from './sprites';
import type { BattleConfig, BattleResultHandler } from './types';

export type { BattleConfig, BattleResult, BattleResultHandler } from './types';
export { battleMapFor } from './maps';
export { demoBattle } from './demo';
export { depthOf, screenToWorld, worldToScreen } from '../render/projection';

let active: { stop: () => void } | null = null;

const EDGE_PX = 8;
const WHEEL_STEP = 40;
const WHEEL_GAP_MS = 90;

export function startBattle(config: BattleConfig, onBattleResult: BattleResultHandler): void {
  active?.stop();
  applyUiTheme();
  const previewLang = new URLSearchParams(location.search).get('lang');
  setLang(previewLang === 'ru' || previewLang === 'en' ? previewLang : loadSettings().lang);
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const ui = document.querySelector<HTMLDivElement>('#ui')!;
  const ctx = canvas.getContext('2d')!;
  const sim = new BattleSim(config);
  const map = mapPixels(config.map.width, config.map.height);
  const cam: Camera = createCamera(map.w, map.h, window.innerWidth, window.innerHeight);
  const coverZoom = () => {
    const playH = Math.max(1, window.innerHeight - (BATTLE_INSET.top ?? 0) - (BATTLE_INSET.bottom ?? 0));
    return Math.max(window.innerWidth / map.w, playH / map.h);
  };
  const clampPose = () => {
    clampCamera(cam, map.w, map.h, window.innerWidth, window.innerHeight, BATTLE_INSET);
    const goalX = cam.goalX;
    const goalY = cam.goalY;
    cam.goalX = cam.x;
    cam.goalY = cam.y;
    clampCamera(cam, map.w, map.h, window.innerWidth, window.innerHeight, BATTLE_INSET);
    cam.x = cam.goalX;
    cam.y = cam.goalY;
    cam.goalX = goalX;
    cam.goalY = goalY;
  };
  const keepCovered = () => {
    const minZoom = coverZoom();
    if (cam.zoom < minZoom) cam.zoom = minZoom;
    if (cam.zoomGoal < minZoom) cam.zoomGoal = minZoom;
    clampPose();
  };
  const focusDeploy = () => {
    const spot = tileToWorld(15.6, 18.4);
    const zoom = drawZoom(cam.zoom);
    const playMid = (BATTLE_INSET.top ?? 0) + (window.innerHeight - (BATTLE_INSET.top ?? 0) - (BATTLE_INSET.bottom ?? 0)) / 2;
    cam.goalX = spot.x;
    cam.goalY = spot.y - (playMid - window.innerHeight / 2) / zoom;
    cam.x = cam.goalX;
    cam.y = cam.goalY;
  };
  keepCovered();
  focusDeploy();
  keepCovered();
  void loadBattleArt();
  const keys = new Set<string>();
  let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let pointerInside = false;
  let windowFocused = document.hasFocus();
  let drag: { x: number; y: number; cx: number; cy: number; button: number } | null = null;
  let moved = false;
  let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let cardDrag: { id: string; x: number; y: number; moved: boolean } | null = null;
  let last = performance.now();
  let reported = false;
  let raf = 0;
  let wheelAcc = 0;
  let lastWheelAt = 0;
  let hintUntil = performance.now() + 14000;
  let hintGone = false;

  const hideHint = () => {
    hintGone = true;
    ui.querySelector('.bt-hint')?.remove();
  };

  const resize = () => {
    canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
    canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    cam.goalX = cam.x;
    cam.goalY = cam.y;
    keepCovered();
  };

  const abilityLabel = () => {
    const ability = heroAbilities(sim.heroId)[0];
    if (!ability) return t('hud.ability');
    const name = getLang() === 'ru' ? ability.name.ru : ability.name.en;
    const cool = sim.abilityCooldowns[0] ?? 0;
    return cool > 0 ? `${name} ${Math.ceil(cool)}` : name;
  };

  const paintHud = () => {
    const player = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive).length;
    const enemy = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).length;
    const orc = config.hero.id === 'zazi-bazazi';
    const kindLabel = (kind: string) => t(`battle.kind.${kind}` as MsgKey);
    const cards = sim.rosterIds().map((id, index) => {
      const live = sim.fighters.filter((unit) => unit.squadId === id && unit.alive);
      const reserve = sim.reserveCount(id);
      const kind = live[0]?.kind ?? sim.reserves.find((squad) => squad.id === id)?.kind ?? 'pawn';
      const portrait = id === 'hero' ? 'hero' : kind;
      const picked = sim.selected === id || sim.selection.includes(id) ? 'pick' : '';
      return `<button data-squad="${id}" class="${picked}"><img src="./assets/battle/portraits/${portrait}.png" alt="" /><span>${index + 1} ${kindLabel(kind)}</span><span data-live>${live.length}</span><span data-reserve>${t('battle.reserve')} ${reserve}</span></button>`;
    }).join('');
    const heroPortrait = orc ? 'boss' : 'hero';
    const heroName = orc ? t('unit.hero.orcs') : t('unit.hero.humans');
    const district = t('town.rizhon');
    const result = sim.result;
    const lost = result?.lostSoldiers ?? [];
    const survivors = result?.survivors.reduce((sum, squad) => sum + squad.soldiers.length, 0) ?? 0;
    const minutes = result ? Math.floor(result.duration / 60) : 0;
    const seconds = result ? Math.floor(result.duration % 60).toString().padStart(2, '0') : '00';
    const end = result ? `<div class="bt-end">
        <p>${result.won ? t('end.victory') : t('end.defeat')}</p>
        <ul>
          <li>${t('battle.time')}: ${minutes}:${seconds}</li>
          <li>${t('battle.loot')}: ${result.lootGold}</li>
          <li>${t('battle.survivors')}: ${survivors}</li>
          <li>${t('battle.losses')}: ${lost.length}</li>
          <li>${result.heroFallen ? t('battle.heroFallen') : t('battle.heroStood')}</li>
          <li>${t('battle.itemsLost')}: ${result.itemsLost.length ? result.itemsLost.join(', ') : t('battle.none')}</li>
          <li>${t('battle.permadeath')}: ${lost.length ? lost.length : t('battle.none')}</li>
        </ul>
        <button data-done="1">${t('menu.continue')}</button>
      </div>` : '';
    const hint = !sim.finaleActive && !hintGone && performance.now() < hintUntil ? `<div class="bt-hint">${t('battle.hint')}</div>` : '';
    const advance = !sim.finaleActive && sim.enemyHolding()
      ? `<div class="bt-advance">${sim.enemyAdvanceIn() > 0 ? t('battle.advanceIn', { n: sim.enemyAdvanceIn() }) : t('battle.advanceHold')}</div>`
      : '';
    const ability = sim.heroOnField() ? `<button data-ability="1">${abilityLabel()}</button>` : '';
    const deployAll = sim.reserves.some((squad) => squad.soldiers.length > 0) ? `<button data-deploy-all="1" class="bt-deploy-all">${t('battle.deployAll')}</button>` : '';
    ui.innerHTML = `<div class="bt-top"><div class="bt-shield"><em>${t('battle.attacker')}</em><strong data-count="player">${player}</strong></div><b>${district}</b><div class="bt-shield enemy"><em>${t('battle.defender')}</em><strong data-count="enemy">${enemy}</strong></div></div>
      ${hint}${advance}
      <div class="bt-bottom"><div class="bt-hero"><img src="./assets/battle/portraits/${heroPortrait}.png" alt="" /><span>${heroName}</span></div><div class="bt-cards">${cards}</div>${deployAll}${ability}<canvas class="bt-minimap" width="160" height="96"></canvas></div>
      ${end}`;
    ui.querySelectorAll<HTMLElement>('[data-squad]').forEach((el) => {
      el.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        cardDrag = { id: el.dataset.squad!, x: event.clientX, y: event.clientY, moved: false };
        sim.select(el.dataset.squad!);
      });
    });
    ui.querySelector<HTMLElement>('[data-deploy-all]')?.addEventListener('click', () => {
      sim.deployAll();
      hideHint();
      paintHud();
    });
    ui.querySelector<HTMLElement>('[data-ability]')?.addEventListener('click', () => {
      sim.castAbility();
      paintHud();
    });
    ui.querySelector<HTMLElement>('[data-done]')?.addEventListener('click', () => {
      if (sim.result && !reported) {
        reported = true;
        onBattleResult(sim.result);
      }
    });
    const mini = ui.querySelector<HTMLCanvasElement>('.bt-minimap');
    if (mini) {
      drawMinimap(mini.getContext('2d')!, sim, mini.width, mini.height, cam, window.innerWidth, window.innerHeight, BATTLE_INSET);
      mini.onclick = (event) => {
        const rect = mini.getBoundingClientRect();
        jumpCamera(cam, ((event.clientX - rect.left) / rect.width) * map.w, ((event.clientY - rect.top) / rect.height) * map.h);
      };
    }
  };

  const tileAt = (sx: number, sy: number) => {
    const worldPx = screenToWorld(cam, window.innerWidth, window.innerHeight, sx, sy);
    return worldToTile(worldPx.x, worldPx.y);
  };

  const commandAt = (sx: number, sy: number) => {
    const world = tileAt(sx, sy);
    const hit = sim.fighters.find((unit) => unit.alive && Math.hypot(unit.x - world.x, unit.y - world.y) < 0.85);
    if (hit?.side === 'enemy' && sim.hasCommand()) {
      sim.orderAttack(hit.squadId);
      hideHint();
      return;
    }
    if (hit?.side === 'player') {
      sim.select(hit.squadId);
      paintHud();
      return;
    }
    if (sim.selected && sim.reserveCount(sim.selected) > 0 && sim.inDeployZone(world.x, world.y) && !sim.fighters.some((unit) => unit.squadId === sim.selected && unit.alive)) {
      sim.deploy(sim.selected, world.x, world.y);
      hideHint();
      paintHud();
      return;
    }
    if (sim.hasCommand()) {
      sim.orderMove(world.x, world.y);
      hideHint();
    }
  };

  const onDown = (event: PointerEvent) => {
    if (cardDrag) return;
    if (event.button === 1 || event.button === 2) {
      drag = { x: event.clientX, y: event.clientY, cx: cam.goalX, cy: cam.goalY, button: event.button };
      moved = false;
      return;
    }
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, cx: cam.goalX, cy: cam.goalY, button: 0 };
    moved = false;
    box = { x0: event.clientX, y0: event.clientY, x1: event.clientX, y1: event.clientY };
  };
  const onMove = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY };
    pointerInside = true;
    if (cardDrag) {
      if (Math.hypot(event.clientX - cardDrag.x, event.clientY - cardDrag.y) > 6) cardDrag.moved = true;
      if (cardDrag.moved) {
        const world = tileAt(event.clientX, event.clientY);
        sim.deployGhost = { squadId: cardDrag.id, x: world.x, y: world.y };
      }
      return;
    }
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) moved = true;
    if (!moved) return;
    if (drag.button === 0) {
      box = { x0: drag.x, y0: drag.y, x1: event.clientX, y1: event.clientY };
      return;
    }
    cam.goalX = drag.cx;
    cam.goalY = drag.cy;
    panCamera(cam, dx, dy);
  };
  const onUp = (event: PointerEvent) => {
    if (cardDrag) {
      const drop = cardDrag;
      cardDrag = null;
      sim.deployGhost = null;
      if (drop.moved) {
        const overField = event.clientY < window.innerHeight - 156 && event.clientY > 72;
        if (overField) {
          const world = tileAt(event.clientX, event.clientY);
          sim.deploy(drop.id, world.x, world.y);
          hideHint();
        }
      }
      paintHud();
      return;
    }
    if (!drag) return;
    const button = drag.button;
    const start = drag;
    drag = null;
    const wasBox = box;
    box = null;
    ui.querySelector('.bt-box')?.remove();
    if (button === 0 && moved && wasBox) {
      const a = tileAt(wasBox.x0, wasBox.y0);
      const b = tileAt(wasBox.x1, wasBox.y1);
      sim.selectBox(a.x, a.y, b.x, b.y);
      paintHud();
      return;
    }
    if (moved) return;
    if (button === 0 || button === 2) commandAt(event.clientX, event.clientY);
    void start;
  };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    if (event.ctrlKey) return;
    const now = performance.now();
    wheelAcc += event.deltaY;
    if (Math.abs(wheelAcc) < WHEEL_STEP) return;
    if (now - lastWheelAt < WHEEL_GAP_MS) {
      wheelAcc = 0;
      return;
    }
    const direction = wheelAcc > 0 ? -1 : 1;
    wheelAcc = 0;
    lastWheelAt = now;
    zoomCameraAt(cam, window.innerWidth, window.innerHeight, event.clientX, event.clientY, direction);
    keepCovered();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.code === 'Space') {
      event.preventDefault();
      sim.paused = !sim.paused;
    }
    const index = Number(event.key);
    if (index >= 1 && index <= 6) {
      const id = sim.rosterIds()[index - 1];
      if (id) sim.select(id);
      paintHud();
    }
    if (event.key.toLowerCase() === 'q') {
      sim.castAbility();
      paintHud();
    }
    keys.add(event.key.toLowerCase());
  };
  const onKeyUp = (event: KeyboardEvent) => keys.delete(event.key.toLowerCase());
  const onFocus = () => { windowFocused = true; };
  const onBlur = () => { windowFocused = false; pointerInside = false; };
  const onLeave = () => { pointerInside = false; };
  const onContext = (event: Event) => event.preventDefault();

  const frame = (now: number) => {
    const frameDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    let elapsed = Math.min(1, Math.max(0, (now - last) / 1000));
    last = now;
    while (elapsed > 0) {
      const step = Math.min(0.05, elapsed);
      sim.tick(step);
      elapsed -= step;
    }
    if (sim.finaleActive) {
      const hall = tileToWorld(CASTLE_HALL.x, CASTLE_HALL.y);
      const zoom = drawZoom(cam.zoom);
      const playMid = (BATTLE_INSET.top ?? 0) + (window.innerHeight - (BATTLE_INSET.top ?? 0) - (BATTLE_INSET.bottom ?? 0)) / 2;
      cam.goalX = hall.x;
      cam.goalY = hall.y - (playMid - window.innerHeight / 2) / zoom;
    }
    const pan = 420 * frameDt * drawZoom(cam.zoom);
    if (keys.has('a') || keys.has('arrowleft')) panCamera(cam, -pan, 0);
    if (keys.has('d') || keys.has('arrowright')) panCamera(cam, pan, 0);
    if (keys.has('w') || keys.has('arrowup')) panCamera(cam, 0, -pan);
    if (keys.has('s') || keys.has('arrowdown')) panCamera(cam, 0, pan);
    const edgeOk = windowFocused && pointerInside && !drag && !cardDrag;
    if (edgeOk && pointer.x <= EDGE_PX) panCamera(cam, -pan, 0);
    if (edgeOk && pointer.x >= window.innerWidth - EDGE_PX) panCamera(cam, pan, 0);
    if (edgeOk && pointer.y <= EDGE_PX) panCamera(cam, 0, -pan);
    if (edgeOk && pointer.y >= window.innerHeight - EDGE_PX) panCamera(cam, 0, pan);
    keepCovered();
    tickCamera(cam, frameDt, map.w, map.h, window.innerWidth, window.innerHeight, BATTLE_INSET);
    keepCovered();
    drawBattle(ctx, sim, cam, window.innerWidth, window.innerHeight);
    if (box && moved) {
      let rect = ui.querySelector<HTMLElement>('.bt-box');
      if (!rect) {
        rect = document.createElement('div');
        rect.className = 'bt-box';
        ui.appendChild(rect);
      }
      const left = Math.min(box.x0, box.x1);
      const top = Math.min(box.y0, box.y1);
      rect.style.left = `${left}px`;
      rect.style.top = `${top}px`;
      rect.style.width = `${Math.abs(box.x1 - box.x0)}px`;
      rect.style.height = `${Math.abs(box.y1 - box.y0)}px`;
    }
    const playerCount = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive).length;
    const enemyCount = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).length;
    const playerEl = ui.querySelector('[data-count="player"]');
    const enemyEl = ui.querySelector('[data-count="enemy"]');
    if (playerEl) playerEl.textContent = String(playerCount);
    if (enemyEl) enemyEl.textContent = String(enemyCount);
    ui.querySelectorAll<HTMLElement>('[data-squad]').forEach((el) => {
      const live = sim.fighters.filter((unit) => unit.squadId === el.dataset.squad && unit.alive).length;
      const count = el.querySelector('[data-live]');
      const reserve = el.querySelector('[data-reserve]');
      if (count) count.textContent = String(live);
      if (reserve) reserve.textContent = `${t('battle.reserve')} ${sim.reserveCount(el.dataset.squad!)}`;
    });
    const ability = ui.querySelector<HTMLElement>('[data-ability]');
    if (ability) ability.textContent = abilityLabel();
    if (!sim.heroOnField()) ability?.remove();
    else if (!ability && !sim.result) paintHud();
    if (sim.finaleActive) {
      hideHint();
      ui.querySelector('.bt-advance')?.remove();
    } else if (!hintGone && now > hintUntil) hideHint();
    const advanceEl = ui.querySelector('.bt-advance');
    if (!sim.finaleActive && sim.enemyHolding()) {
      const text = sim.enemyAdvanceIn() > 0 ? t('battle.advanceIn', { n: sim.enemyAdvanceIn() }) : t('battle.advanceHold');
      if (advanceEl) advanceEl.textContent = text;
      else paintHud();
    } else if (advanceEl) {
      advanceEl.remove();
    }
    if (!sim.reserves.some((squad) => squad.soldiers.length > 0)) ui.querySelector('[data-deploy-all]')?.remove();
    const mini = ui.querySelector<HTMLCanvasElement>('.bt-minimap');
    if (mini) drawMinimap(mini.getContext('2d')!, sim, mini.width, mini.height, cam, window.innerWidth, window.innerHeight, BATTLE_INSET);
    if (sim.result && !ui.querySelector('.bt-end')) paintHud();
    raf = requestAnimationFrame(frame);
  };

  resize();
  paintHud();
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContext);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', resize);
  window.addEventListener('focus', onFocus);
  window.addEventListener('blur', onBlur);
  document.addEventListener('mouseleave', onLeave);
  raf = requestAnimationFrame(frame);

  active = {
    stop() {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContext);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('mouseleave', onLeave);
      sim.deployGhost = null;
    },
  };

  if (import.meta.env.DEV) {
    const debug = window as unknown as {
      __battle?: BattleSim;
      __battleZoom?: () => number;
      __battleSetZoom?: (zoom: number) => void;
      __battleCam?: () => { x: number; y: number; zoom: number };
      __battleScreen?: (x: number, y: number) => { x: number; y: number };
    };
    debug.__battle = sim;
    debug.__battleZoom = () => cam.zoom;
    debug.__battleCam = () => ({ x: cam.x, y: cam.y, zoom: cam.zoom });
    debug.__battleScreen = (x, y) => screenOf(sim, cam, x, y);
    debug.__battleSetZoom = (zoom) => {
      cam.zoomGoal = Math.max(zoom, coverZoom());
      cam.zoom = Math.max(zoom, coverZoom());
    };
  }
}

export function bootBattlePreview(district: string): void {
  const lang = new URLSearchParams(location.search).get('lang');
  if (lang === 'ru' || lang === 'en') setLang(lang);
  const id = district === 'hall' || district === 'castle-gate' || district === 'castle' || district === 'gate' ? 'hall' : 'farms';
  startBattle(demoBattle(id), () => {
    bootBattlePreview(id);
  });
  if (lang === 'ru' || lang === 'en') setLang(lang);
}

export function screenOf(sim: BattleSim, cam: Camera, x: number, y: number) {
  const world = tileToWorld(x, y);
  return worldToScreen(cam, window.innerWidth, window.innerHeight, world.x, world.y);
}
