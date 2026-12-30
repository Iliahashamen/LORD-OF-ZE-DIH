import './battle.css';
import { applyUiTheme } from '../ui/theme';
import { setLang, t, type MsgKey } from '../i18n';
import { loadSettings } from '../save/storage';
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
  zoomCameraBy,
  holdBattlePoint,
  type Camera,
} from '../render/projection';
import { BATTLE_INSET } from './camera';
import { demoBattle } from './demo';
import { drawBattle, drawMinimap, worldToScreen } from './render';
import { BattleSim } from './sim';
import { loadBattleArt } from './sprites';
import type { BattleConfig, BattleResultHandler } from './types';

export type { BattleConfig, BattleResult, BattleResultHandler } from './types';
export { battleMapFor } from './maps';
export { demoBattle } from './demo';
export { depthOf, screenToWorld, worldToScreen } from '../render/projection';

let active: { stop: () => void } | null = null;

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
  const focusArmy = () => {
    const army = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive);
    if (!army.length) return;
    const x = army.reduce((sum, unit) => sum + tileToWorld(unit.x, unit.y).x, 0) / army.length;
    const y = army.reduce((sum, unit) => sum + tileToWorld(unit.x, unit.y).y, 0) / army.length;
    const zoom = drawZoom(cam.zoom);
    const playMid = (BATTLE_INSET.top ?? 0) + (window.innerHeight - (BATTLE_INSET.top ?? 0) - (BATTLE_INSET.bottom ?? 0)) / 2;
    cam.goalX = x;
    cam.goalY = y - (playMid - window.innerHeight / 2) / zoom;
    cam.x = cam.goalX;
    cam.y = cam.goalY;
  };
  keepCovered();
  focusArmy();
  keepCovered();
  void loadBattleArt();
  const keys = new Set<string>();
  let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let drag: { x: number; y: number; cx: number; cy: number } | null = null;
  let moved = false;
  let last = performance.now();
  let reported = false;
  let raf = 0;
  let zoomHold: { sx: number; sy: number; wx: number; wy: number } | null = null;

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

  const paintHud = () => {
    const player = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive).length;
    const enemy = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).length;
    const orc = config.hero.id === 'zazi-bazazi';
    const kindLabel = (kind: string) => t(`battle.kind.${kind}` as MsgKey);
    const cards = sim.playerSquadIds().map((id, index) => {
      const live = sim.fighters.filter((unit) => unit.squadId === id && unit.alive);
      const kind = live[0]?.kind ?? 'pawn';
      const portrait = id === 'hero' ? 'hero' : kind;
      return `<button data-squad="${id}" class="${sim.selected === id ? 'pick' : ''}"><img src="./assets/battle/portraits/${portrait}.png" alt="" /><span>${index + 1} ${kindLabel(kind)}</span><span data-live>${live.length}</span></button>`;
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
    ui.innerHTML = `<div class="bt-top"><div class="bt-shield"><em>${t('battle.attacker')}</em><strong data-count="player">${player}</strong></div><b>${district}</b><div class="bt-shield enemy"><em>${t('battle.defender')}</em><strong data-count="enemy">${enemy}</strong></div></div>
      <div class="bt-bottom"><div class="bt-hero"><img src="./assets/battle/portraits/${heroPortrait}.png" alt="" /><span>${heroName}</span></div><div class="bt-cards">${cards}</div><button data-ability="1">${t('hud.ability')}</button><canvas class="bt-minimap" width="160" height="96"></canvas></div>
      ${end}`;
    ui.querySelectorAll<HTMLElement>('[data-squad]').forEach((el) => el.addEventListener('click', () => {
      sim.select(el.dataset.squad!);
      paintHud();
    }));
    ui.querySelector<HTMLElement>('[data-ability]')?.addEventListener('click', () => sim.castAbility());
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

  const onDown = (event: PointerEvent) => {
    if (event.button === 1 || event.button === 2) {
      drag = { x: event.clientX, y: event.clientY, cx: cam.goalX, cy: cam.goalY };
      moved = true;
      return;
    }
    drag = { x: event.clientX, y: event.clientY, cx: cam.goalX, cy: cam.goalY };
    moved = false;
  };
  const onMove = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY };
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) moved = true;
    if (!moved) return;
    cam.goalX = drag.cx;
    cam.goalY = drag.cy;
    panCamera(cam, dx, dy);
  };
  const onUp = (event: PointerEvent) => {
    if (!drag) return;
    drag = null;
    if (moved || event.button !== 0) return;
    const worldPx = screenToWorld(cam, window.innerWidth, window.innerHeight, event.clientX, event.clientY);
    const world = worldToTile(worldPx.x, worldPx.y);
    const hit = sim.fighters.find((unit) => unit.alive && Math.hypot(unit.x - world.x, unit.y - world.y) < 0.8);
    if (hit?.side === 'player') sim.select(hit.squadId);
    else if (hit?.side === 'enemy') sim.orderAttack(hit.squadId);
    else sim.orderMove(world.x, world.y);
    paintHud();
  };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const world = screenToWorld(cam, window.innerWidth, window.innerHeight, event.clientX, event.clientY);
    const factor = Math.exp(-event.deltaY * 0.0016);
    zoomCameraBy(cam, window.innerWidth, window.innerHeight, event.clientX, event.clientY, factor);
    keepCovered();
    zoomHold = { sx: event.clientX, sy: event.clientY, wx: world.x, wy: world.y };
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.code === 'Space') {
      event.preventDefault();
      sim.paused = !sim.paused;
    }
    const index = Number(event.key);
    if (index >= 1 && index <= 6) {
      const id = sim.playerSquadIds()[index - 1];
      if (id) sim.select(id);
      paintHud();
    }
    if (event.key.toLowerCase() === 'q') sim.castAbility();
    if (event.key === '+' || event.key === '=') {
      const sx = window.innerWidth / 2;
      const sy = window.innerHeight / 2;
      const world = screenToWorld(cam, window.innerWidth, window.innerHeight, sx, sy);
      zoomCameraAt(cam, window.innerWidth, window.innerHeight, sx, sy, 1);
      zoomHold = { sx, sy, wx: world.x, wy: world.y };
    }
    if (event.key === '-' || event.key === '_') {
      const sx = window.innerWidth / 2;
      const sy = window.innerHeight / 2;
      const world = screenToWorld(cam, window.innerWidth, window.innerHeight, sx, sy);
      zoomCameraAt(cam, window.innerWidth, window.innerHeight, sx, sy, -1);
      zoomHold = { sx, sy, wx: world.x, wy: world.y };
    }
    keys.add(event.key.toLowerCase());
  };
  const onKeyUp = (event: KeyboardEvent) => keys.delete(event.key.toLowerCase());

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sim.tick(dt);
    const pan = 420 * dt * drawZoom(cam.zoom);
    if (keys.has('a') || keys.has('arrowleft') || pointer.x < 18) panCamera(cam, -pan, 0);
    if (keys.has('d') || keys.has('arrowright') || pointer.x > window.innerWidth - 18) panCamera(cam, pan, 0);
    if (keys.has('w') || keys.has('arrowup') || pointer.y < 18) panCamera(cam, 0, -pan);
    if (keys.has('s') || keys.has('arrowdown') || pointer.y > window.innerHeight - 18) panCamera(cam, 0, pan);
    keepCovered();
    tickCamera(cam, dt, map.w, map.h, window.innerWidth, window.innerHeight, BATTLE_INSET);
    if (zoomHold) {
      holdBattlePoint(cam, window.innerWidth, window.innerHeight, zoomHold.sx, zoomHold.sy, zoomHold.wx, zoomHold.wy);
      if (Math.abs(cam.zoom - cam.zoomGoal) < 0.002) zoomHold = null;
    }
    keepCovered();
    drawBattle(ctx, sim, cam, window.innerWidth, window.innerHeight);
    const playerCount = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive).length;
    const enemyCount = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).length;
    const playerEl = ui.querySelector('[data-count="player"]');
    const enemyEl = ui.querySelector('[data-count="enemy"]');
    if (playerEl) playerEl.textContent = String(playerCount);
    if (enemyEl) enemyEl.textContent = String(enemyCount);
    ui.querySelectorAll<HTMLElement>('[data-squad]').forEach((el) => {
      const live = sim.fighters.filter((unit) => unit.squadId === el.dataset.squad && unit.alive).length;
      const count = el.querySelector('[data-live]');
      if (count) count.textContent = String(live);
    });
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
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', resize);
  raf = requestAnimationFrame(frame);

  active = {
    stop() {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
    },
  };

  if (import.meta.env.DEV) {
    (window as unknown as { __battle?: BattleSim; __battleZoom?: () => number }).__battle = sim;
    (window as unknown as { __battleZoom?: () => number }).__battleZoom = () => cam.zoom;
    (window as unknown as { __battleSetZoom?: (zoom: number) => void }).__battleSetZoom = (zoom) => {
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
