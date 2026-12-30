import './battle.css';
import { applyUiTheme } from '../ui/theme';
import { demoBattle } from './demo';
import { fromIso } from './iso';
import { snapCamera, stepZoom, tweenZoom } from './camera';
import { drawBattle, drawMinimap, worldToScreen, type Camera } from './render';
import { BattleSim } from './sim';
import type { BattleConfig, BattleResultHandler, DistrictId } from './types';

export type { BattleConfig, BattleResult, BattleResultHandler } from './types';
export { battleMapFor } from './maps';
export { demoBattle } from './demo';

let active: { stop: () => void } | null = null;

export function startBattle(config: BattleConfig, onBattleResult: BattleResultHandler): void {
  active?.stop();
  applyUiTheme();
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const ui = document.querySelector<HTMLDivElement>('#ui')!;
  const ctx = canvas.getContext('2d')!;
  const sim = new BattleSim(config);
  const cam: Camera = { x: 0, y: 280, zoom: 1 };
  let zoomGoal = 1;
  let drag: { x: number; y: number; cx: number; cy: number } | null = null;
  let moved = false;
  let last = performance.now();
  let reported = false;
  let raf = 0;

  const resize = () => {
    canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
    canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = false;
  };

  const paintHud = () => {
    const player = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive).length;
    const enemy = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).length;
    const cards = sim.playerSquadIds().map((id, index) => {
      const live = sim.fighters.filter((unit) => unit.squadId === id && unit.alive);
      const kind = live[0]?.kind ?? id;
      return `<button data-squad="${id}" class="${sim.selected === id ? 'pick' : ''}">${index + 1} ${kind}<br>${live.length}</button>`;
    }).join('');
    ui.innerHTML = `<div class="bt-top"><div class="bt-shield">${player}</div><b>${config.districtId.toUpperCase()}</b><div class="bt-shield enemy">${enemy}</div></div>
      <div class="bt-bottom"><div class="bt-hero">${config.hero.name}</div><div class="bt-cards">${cards}</div><button data-ability="1">Ability</button><canvas class="bt-minimap" width="160" height="96"></canvas></div>
      ${sim.result ? `<div class="bt-end"><p>${sim.result.won ? 'Victory' : 'Defeat'}</p><button data-done="1">Continue</button></div>` : ''}`;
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
    if (mini) drawMinimap(mini.getContext('2d')!, sim, mini.width, mini.height);
  };

  const onDown = (event: PointerEvent) => {
    drag = { x: event.clientX, y: event.clientY, cx: cam.x, cy: cam.y };
    moved = false;
  };
  const onMove = (event: PointerEvent) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) moved = true;
    cam.x = snapCamera(drag.cx - dx / cam.zoom);
    cam.y = snapCamera(drag.cy - dy / cam.zoom);
  };
  const onUp = (event: PointerEvent) => {
    if (!drag) return;
    drag = null;
    if (moved || event.button !== 0) return;
    const isoX = (event.clientX - window.innerWidth / 2) / cam.zoom + cam.x;
    const isoY = (event.clientY - window.innerHeight / 2) / cam.zoom + cam.y;
    const world = fromIso(isoX, isoY);
    const hit = sim.fighters.find((unit) => unit.alive && Math.hypot(unit.x - world.x, unit.y - world.y) < 0.8);
    if (hit?.side === 'player') sim.select(hit.squadId);
    else if (hit?.side === 'enemy') sim.orderAttack(hit.squadId);
    else sim.orderMove(world.x, world.y);
    paintHud();
  };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    zoomGoal = stepZoom(zoomGoal, event.deltaY > 0 ? -1 : 1);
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
    if (event.key === '+' || event.key === '=') zoomGoal = stepZoom(zoomGoal, 1);
    if (event.key === '-' || event.key === '_') zoomGoal = stepZoom(zoomGoal, -1);
  };

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sim.tick(dt);
    cam.zoom = tweenZoom(cam.zoom, zoomGoal, dt);
    cam.x = snapCamera(cam.x);
    cam.y = snapCamera(cam.y);
    drawBattle(ctx, sim, cam, window.innerWidth, window.innerHeight);
    const mini = ui.querySelector<HTMLCanvasElement>('.bt-minimap');
    if (mini) drawMinimap(mini.getContext('2d')!, sim, mini.width, mini.height);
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
      window.removeEventListener('resize', resize);
    },
  };

  if (import.meta.env.DEV) {
    (window as unknown as { __battle?: BattleSim; __battleZoom?: () => number }).__battle = sim;
    (window as unknown as { __battleZoom?: () => number }).__battleZoom = () => cam.zoom;
    (window as unknown as { __battleSetZoom?: (zoom: number) => void }).__battleSetZoom = (zoom) => {
      zoomGoal = zoom;
      cam.zoom = zoom;
    };
  }
}

export function bootBattlePreview(district: string): void {
  const id = district === 'hall' ? 'hall' : 'farms';
  startBattle(demoBattle(id), () => {
    bootBattlePreview(id);
  });
}

export function screenOf(sim: BattleSim, cam: Camera, x: number, y: number) {
  return worldToScreen(cam, window.innerWidth, window.innerHeight, x, y);
}
