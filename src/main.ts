import './style.css';
import { BUILDING_COST } from './data/balance';
import type { BuildingKind, Difficulty, FactionId } from './data/ids';
import { generateValley } from './data/map';
import { AudioEngine } from './audio/engine';
import { Controls } from './input/controls';
import { getLang, onLang, setLang, t, type MsgKey } from './i18n';
import { View } from './render/view';
import { emitGameCue } from './game/events';
import { clearMatch, exportSave, importSave, loadMatch, loadSettings, storeMatch, storeSettings, type MatchSave, type Settings } from './save/storage';
import { Match } from './sim/match';
import type { Command } from './sim/types';
import { buildingName } from './ui/labels';
import { powerReady, resetPowerStub } from './ui/powers';
import { GameUi, type Screen } from './ui/shell';
import { resetTimeline, sampleTimeline } from './ui/timeline';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
canvas.tabIndex = 0;
(window as unknown as { __lozdCamera: () => { x: number; z: number; dist: number; yaw: number } }).__lozdCamera = () => ({ x: view.target.x, z: view.target.z, dist: view.dist, yaw: view.yaw });
(window as unknown as { __lozdMatch: () => Match | null }).__lozdMatch = () => match;
(window as unknown as { __lozdScreen: (x: number, z: number) => { x: number; y: number } }).__lozdScreen = (x, z) => view.screenPoint(x, z);
const overlay = document.querySelector<HTMLDivElement>('#overlay')!;
const uiRoot = document.querySelector<HTMLDivElement>('#ui')!;

let settings: Settings = loadSettings();
const audio = new AudioEngine(settings);
const view = new View(canvas, overlay);
view.setQuality(settings.quality);
view.loadMap(generateValley());

let match: Match | null = null;
let paused = false;
let screen: Screen = 'loading';
let setup = { playerFaction: 'humans' as FactionId, enemyFaction: 'orcs' as FactionId, difficulty: 'normal' as Difficulty };
let buildKind: BuildingKind | null = null;
let freeBuild: BuildingKind | null = null;
let abilityAim: 0 | 1 | null = null;
let powerAim: 'volley' | 'heal' | 'reveal' | 'summon' | null = null;
let groups = new Map<string, number[]>();
let toastTimer = 0;
let powerAnnounced = false;
let autosave = 0;
let last = performance.now();
let acc = 0;
let fpsFrames = 0;
let fpsClock = 0;
let lowFpsFor = 0;
let qualityDropped = false;

const ui = new GameUi({
  root: uiRoot,
  getMatch: () => match,
  getScreen: () => screen,
  isPaused: () => paused,
  getSetup: () => setup,
  getSettings: () => settings,
  getSelected: () => view.selected,
  hasSave: () => !!loadMatch(),
  loadSave: () => loadMatch(),
  exportText: (save) => exportSave(save),
  importText: (text) => importSave(text),
  storeSave: (save) => storeMatch(save),
  onAct: (name) => act(name),
  onBuild: (kind) => {
    buildKind = kind;
    const plotId = [...view.selected].find((id) => id < 0);
    const plot = plotId && match ? match.map.plots.find((p) => p.id === -plotId) : undefined;
    if (plot) {
      placeAt(plot.x, plot.z);
      return;
    }
    toast(t('hud.plotHint'));
  },
  onFree: (kind) => {
    freeBuild = kind;
    toast(buildingName(kind, match?.players[0].faction ?? 'humans'));
  },
  onSelectPlot: (plotId) => {
    view.selected.clear();
    view.selected.add(-plotId);
    render();
  },
  onFortress: (kind, plotId) => {
    const plot = match?.map.plots.find((p) => p.id === plotId);
    if (!plot) return;
    view.selected.clear();
    view.selected.add(-plotId);
    if (kind === 'wall' || kind === 'gate') {
      freeBuild = kind;
      placeAt(plot.x, plot.z);
      return;
    }
    buildKind = kind;
    placeAt(plot.x, plot.z);
  },
  onCommand: (cmd) => issue(cmd),
  onSettings: (next) => {
    settings = next;
    applySettings(false);
  },
  onLang: (lang) => {
    settings = { ...settings, lang };
    applySettings(false);
  },
  onToast: (text) => toast(text),
});

const controls = new Controls(canvas, {
  onSelectClick: (x, y, additive) => selectAt(x, y, additive),
  onBox: (x0, y0, x1, y1, additive) => boxSelect(x0, y0, x1, y1, additive),
  onOrder: (x, y) => orderAt(x, y),
  onPan: (dx, dy) => view.pan(dx, dy),
  onZoom: (d, x, y) => zoomAt(d, x, y),
  onKey: (key, ctrl) => onKey(key, ctrl),
});

function unlock(): void {
  audio.unlock();
}

function zoomAt(delta: number, clientX: number, clientY: number): void {
  const before = view.groundPoint(clientX, clientY);
  view.zoom(delta);
  const after = view.groundPoint(clientX, clientY);
  if (!before || !after) return;
  const yaw = view.yaw;
  const wx = before.x - after.x;
  const wz = before.z - after.z;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  view.pan(wx * c - wz * s, wx * s + wz * c);
}

function bindMinimap(): void {
  const map = uiRoot.querySelector<HTMLCanvasElement>('#minimap');
  if (!map || !match) return;
  map.style.pointerEvents = 'auto';
  if (map.dataset.bound === '1') return;
  map.dataset.bound = '1';
  const jump = (event: PointerEvent) => {
    const rect = map.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 192;
    const z = ((event.clientY - rect.top) / rect.height) * 192;
    view.focusTown(x, z);
  };
  map.addEventListener('pointerdown', (event) => {
    map.setPointerCapture(event.pointerId);
    jump(event);
  });
  map.addEventListener('pointermove', (event) => {
    if (event.buttons) jump(event);
  });
}
window.addEventListener('pointerdown', unlock, { once: false });
window.addEventListener('keydown', unlock, { once: false });

function applySettings(rerender = true): void {
  storeSettings(settings);
  if (getLang() !== settings.lang) setLang(settings.lang);
  audio.apply(settings);
  view.setQuality(settings.quality);
  document.body.style.filter = `brightness(${settings.brightness})`;
  if (rerender) render();
}

function saveNow(): void {
  if (!match || match.winner !== null) return;
  const save: MatchSave = {
    v: 1,
    raw: match.serialize(),
    playerFaction: match.config.playerFaction,
    enemyFaction: match.config.enemyFaction,
    difficulty: match.config.difficulty,
    savedAt: Date.now(),
  };
  storeMatch(save);
}

function startMatch(fromSave?: MatchSave): void {
  match = fromSave ? Match.deserialize(fromSave.raw) : new Match({ ...setup, seed: Date.now() % 100000 });
  resetPowerStub();
  powerAnnounced = false;
  resetTimeline();
  sampleTimeline(match, true);
  view.loadMap(match.map);
  view.focusTown(match.map.playerTown.x, match.map.playerTown.z);
  view.selected.clear();
  screen = 'game';
  paused = false;
  buildKind = null;
  freeBuild = null;
  ui.settingsOpen = false;
  ui.confirmNew = false;
  toast(t('notify.grace'));
  render();
}

function toast(text: string, alert = false): void {
  toastTimer = 2.6;
  ui.showToast(text, alert);
}

function selectedUnits(): number[] {
  if (!match) return [];
  return [...view.selected].filter((id) => match!.unit(id)?.team === 0);
}

function selectedBuilders(): number[] {
  if (!match) return [];
  return selectedUnits().filter((id) => {
    const unit = match!.unit(id);
    return unit?.kind === 'builder' && !unit.npc;
  });
}

function buildersForBuild(): number[] {
  const selected = selectedBuilders();
  if (selected.length) return selected;
  if (!match) return [];
  return match.units.filter((u) => u.alive && u.team === 0 && u.kind === 'builder' && !u.npc).map((u) => u.id);
}

function selectAt(cx: number, cy: number, additive: boolean): void {
  if (!match || screen !== 'game' || paused) return;
  audio.play('click');
  const ground = view.groundPoint(cx, cy);
  if (!ground) return;
  if (buildKind || freeBuild) {
    placeAt(ground.x, ground.z);
    return;
  }
  if (abilityAim !== null) {
    match.issue(0, { type: 'ability', slot: abilityAim, x: ground.x, z: ground.z });
    abilityAim = null;
    return;
  }
  if (powerAim !== null) {
    const ok = match.issue(0, { type: 'power', power: powerAim, x: ground.x, z: ground.z });
    if (!ok) toast(t('notify.powerWait'));
    powerAim = null;
    return;
  }
  let best: { id: number; d: number } | null = null;
  for (const u of match.units) {
    if (!u.alive || u.team !== 0 || u.npc) continue;
    const d = Math.hypot(u.x - ground.x, u.z - ground.z);
    if (d < 2.4 && (!best || d < best.d)) best = { id: u.id, d };
  }
  for (const b of match.buildings) {
    if (!b.alive || (b.team !== 0 && b.team !== -1 && !match.visibleToPlayer(b.x, b.z))) continue;
    if (b.team === 1) continue;
    const d = Math.hypot(b.x - ground.x, b.z - ground.z);
    if (d < 3.4 && (!best || d < best.d)) best = { id: b.id, d };
  }
  const plot = match.map.plots.find((p) => p.team === 0 && Math.hypot(p.x - ground.x, p.z - ground.z) < 2.2 && !match!.buildings.some((b) => b.alive && b.plotId === p.id));
  if (!additive) view.selected.clear();
  if (best) {
    for (const id of match.squadIds(best.id)) view.selected.add(id);
  } else if (plot) view.selected.add(-plot.id);
  render();
}

function boxSelect(x0: number, y0: number, x1: number, y1: number, additive: boolean): void {
  if (!match || screen !== 'game') return;
  const a = view.groundPoint(x0, y0);
  const b = view.groundPoint(x1, y1);
  if (!a || !b) return;
  if (!additive) view.selected.clear();
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minZ = Math.min(a.z, b.z);
  const maxZ = Math.max(a.z, b.z);
  for (const u of match.units) {
    if (u.alive && u.team === 0 && !u.npc && u.x >= minX && u.x <= maxX && u.z >= minZ && u.z <= maxZ) {
      for (const id of match.squadIds(u.id)) view.selected.add(id);
    }
  }
  render();
}

function placeAt(x: number, z: number): void {
  if (!match) return;
  const builders = buildersForBuild();
  if (!builders.length) {
    toast(t('notify.needBuilders'));
    return;
  }
  if (freeBuild) {
    const ok = match.issue(0, { type: 'build', ids: builders, building: freeBuild, x, z });
    if (!ok) toast(t('notify.noGold'));
    else audio.play('place');
    freeBuild = null;
    render();
    return;
  }
  const plot = match.map.plots.find((p) => p.team === 0 && Math.hypot(p.x - x, p.z - z) < 3.2);
  if (!buildKind) {
    toast(t('notify.needPlot'));
    return;
  }
  if (plot) {
    if (buildKind === 'sawmill' && !match.canPlacePlot(0, plot.id, 'sawmill') && match.players[0].gold >= BUILDING_COST.sawmill.gold) {
      toast(t('notify.sawmillTrees'));
      return;
    }
    if (!match.canPlacePlot(0, plot.id, buildKind) && match.players[0].gold >= (BUILDING_COST[buildKind as 'house']?.gold ?? 0)) {
      toast(t(match.map.plots.find((p) => p.id === plot.id)?.role === 'fortress' ? 'notify.fortressPlot' : 'notify.needPlot'));
      return;
    }
    const ok = match.issue(0, { type: 'build', ids: builders, building: buildKind, plotId: plot.id });
    if (!ok) toast(t('notify.noGold'));
    else audio.play('place');
  } else if (match.canFreePlace(0, buildKind, x, z) || match.players[0].gold < (BUILDING_COST[buildKind as 'house']?.gold ?? 0)) {
    const ok = match.issue(0, { type: 'build', ids: builders, building: buildKind, x, z });
    if (!ok) toast(t('notify.noGold'));
    else audio.play('place');
  } else {
    toast(t('notify.needPlot'));
    return;
  }
  buildKind = null;
  render();
}

function orderAt(cx: number, cy: number): void {
  if (!match || screen !== 'game' || paused) return;
  const ground = view.groundPoint(cx, cy);
  if (!ground) return;
  const ids = selectedUnits();
  if (!ids.length) return;
  let target: { id: number; enemy: boolean; resource: boolean } | null = null;
  for (const u of match.units) {
    if (!u.alive || !match.visibleToPlayer(u.x, u.z)) continue;
    if (Math.hypot(u.x - ground.x, u.z - ground.z) < 2.2) target = { id: u.id, enemy: u.team !== 0, resource: false };
  }
  for (const b of match.buildings) {
    if (!b.alive) continue;
    if (b.team === 1 && !match.exploredToPlayer(b.x, b.z)) continue;
    if (b.team === 1 && !match.visibleToPlayer(b.x, b.z)) continue;
    if (Math.hypot(b.x - ground.x, b.z - ground.z) < 3.2) {
      target = { id: b.id, enemy: b.team === 1, resource: b.kind === 'mine' || b.kind === 'crystal' || b.kind === 'sawmill' };
    }
  }
  if (target?.resource && ids.some((id) => match!.unit(id)?.kind === 'builder')) {
    match.issue(0, { type: 'gather', ids: ids.filter((id) => match!.unit(id)?.kind === 'builder'), targetId: target.id });
  } else if (target?.enemy) {
    match.issue(0, { type: 'attack', ids, targetId: target.id });
  } else {
    match.issue(0, { type: 'move', ids, x: ground.x, z: ground.z });
  }
}

function onKey(key: string, ctrl: boolean): void {
  if (key === 'escape') {
    if (ui.dialog) {
      ui.closeDialog();
      return;
    }
    if (ui.powersOpen) {
      ui.powersOpen = false;
      render();
      return;
    }
    if (ui.confirmNew) {
      ui.confirmNew = false;
      render();
      return;
    }
    if (ui.settingsOpen) {
      ui.closeSettings();
      return;
    }
    if (screen === 'game') {
      paused = !paused;
      render();
    }
    return;
  }
  if (screen !== 'game' || !match || paused) return;
  if (ctrl && key >= '1' && key <= '9') {
    groups.set(key, selectedUnits());
    return;
  }
  if (!ctrl && key >= '1' && key <= '9' && groups.has(key)) {
    view.selected = new Set(groups.get(key));
    render();
    return;
  }
  const hot: Record<string, BuildingKind> = { h: 'house', m: 'sawmill', b: 'barracks', r: 'archery', y: 'heavy', t: 'tower', v: 'wall', g: 'gate', c: 'catapult' };
  if (key === 'q') {
    issue({ type: 'stance' });
    return;
  }
  const powers: Record<string, 'volley' | 'heal' | 'reveal' | 'summon'> = { z: 'volley', x: 'heal', n: 'reveal', u: 'summon' };
  if (powers[key]) {
    powerAim = powers[key];
    toast(t(`power.${powers[key]}` as MsgKey));
    return;
  }
  if (hot[key]) {
    if (hot[key] === 'wall' || hot[key] === 'gate' || hot[key] === 'tower' || hot[key] === 'catapult') freeBuild = hot[key];
    else buildKind = hot[key];
    toast(buildingName(hot[key], match.players[0].faction));
  }
}

function issue(cmd: Command): void {
  if (!match) return;
  match.issue(0, cmd);
  audio.play('click');
  render();
}

function render(): void {
  ui.render();
  if (screen === 'game') {
    bindMinimap();
    canvas.focus();
  }
}

function act(name: string): void {
  audio.play('click');
  if (name === 'play' || name === 'new') {
    if (name === 'new') clearMatch();
    screen = 'modes';
    render();
  } else if (name === 'continue') {
    const save = loadMatch();
    if (save) startMatch(save);
  } else if (name === 'skirmish') {
    screen = 'setup';
    render();
  } else if (name === 'back') {
    screen = screen === 'setup' ? 'modes' : 'menu';
    render();
  } else if (name === 'begin') startMatch();
  else if (name.startsWith('pf-')) { setup.playerFaction = name.endsWith('orcs') ? 'orcs' : 'humans'; render(); }
  else if (name.startsWith('ef-')) { setup.enemyFaction = name.endsWith('orcs') ? 'orcs' : 'humans'; render(); }
  else if (name.startsWith('d-')) { setup.difficulty = name.slice(2) as Difficulty; render(); }
  else if (name === 'pause') { paused = true; render(); }
  else if (name === 'resume') { paused = false; render(); }
  else if (name === 'save') { saveNow(); toast(t('notify.saved')); paused = false; render(); }
  else if (name === 'load') { const save = loadMatch(); if (save) startMatch(save); }
  else if (name === 'menu' || name === 'again') { saveNow(); match = null; screen = name === 'again' ? 'setup' : 'menu'; paused = false; render(); }
  else if (name === 'hero') issue({ type: 'recruitHero' });
  else if (name === 'hero-select') {
    const id = match?.players[0].heroId;
    if (id && match?.unit(id)?.alive) {
      view.selected = new Set([id]);
      render();
    }
  }
  else if (name === 'stance') issue({ type: 'stance' });
  else if (name === 'ab0') { abilityAim = 0; toast(t('hud.aim')); }
  else if (name === 'ab1') { abilityAim = 1; toast(t('hud.aim')); }
}

function handleEvents(): void {
  if (!match) return;
  for (const ev of match.drainEvents()) {
    if (ev.type === 'gold' && ev.team === 0) {
      view.floatText(`+${ev.amount}`, ev.x, ev.z, '#f0d27a');
      audio.play('gold', ev.x, view.target.x);
    } else if (ev.type === 'gem' && ev.team === 0) view.floatText(`+${ev.amount}`, ev.x, ev.z, '#d7a6ff');
    else if (ev.type === 'xp' && ev.team === 0) view.floatText(`+${ev.amount}`, ev.x, ev.z, '#9ad0ff');
    else if (ev.type === 'hit') view.burst(ev.x, 1.4, ev.z, ev.fire ? 0xff7a32 : 0xffe0a0, 4, 0.35);
    else if (ev.type === 'shot') {
      audio.play(ev.kind === 'sword' ? 'sword' : 'arrow', ev.x, view.target.x);
      if (ev.kind === 'fire') emitGameCue('arrow', { x: ev.x, z: ev.z, kind: 'fire' });
    } else if (ev.type === 'fling') emitGameCue('sword', { x: ev.x, z: ev.z, kind: 'heavy' });
    else if (ev.type === 'death' && ev.building) {
      view.burst(ev.x, 1.2, ev.z, 0xc2a27a, 10, 0.8);
      const fallen = match.buildings.find((b) => b.id === ev.id);
      if (fallen && fallen.team === 0 && (fallen.kind === 'mine' || fallen.kind === 'sawmill' || fallen.kind === 'crystal')) {
        toast(t('notify.resourceRaid'), true);
      }
    }
    else if (ev.type === 'built') { audio.play('built'); emitGameCue('building_complete', { x: ev.x, z: ev.z }); }
    else if (ev.type === 'trained' && ev.team === 0) {
      audio.play('train');
      emitGameCue('unit_trained', { team: ev.team, kind: ev.kind });
      toast(t('notify.unitReady'));
    }
    else if (ev.type === 'levelup') {
      audio.play('level');
      view.burst(ev.x, 2, ev.z, 0xffe08a, 12, 0.7);
      toast(t('notify.heroLevel'));
    }
    else if (ev.type === 'underAttack') { audio.play('alert'); toast(t('notify.underAttack'), true); }
    else if (ev.type === 'power' && ev.team === 0) emitGameCue('levelup', { x: ev.x, z: ev.z, kind: ev.power });
    else if (ev.type === 'notify' && ev.key) toast(t(ev.key as MsgKey));
    else if (ev.type === 'end') {
      audio.play(ev.winner === 0 ? 'victory' : 'defeat');
      if (match) sampleTimeline(match, true);
      clearMatch();
      screen = 'end';
      render();
    }
  }
}

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  noteFps(now, dt);
  if (screen === 'game' && match && !paused && match.winner === null) {
    controls.tick(dt);
    acc += dt;
    let steps = 0;
    while (acc >= 0.05 && steps < 4) {
      match.tick(0.05);
      acc -= 0.05;
      steps += 1;
    }
    if (steps === 4) acc = 0;
    handleEvents();
    if (match && powerReady(match)) {
      if (!powerAnnounced) {
        powerAnnounced = true;
        toast(t('notify.powerReady'));
      }
    } else powerAnnounced = false;
    autosave += dt;
    if (autosave > 12) {
      autosave = 0;
      saveNow();
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) ui.hideToast();
    }
    view.sync(match, dt, Math.min(1, acc / 0.05));
    view.draw();
    if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) ui.tickHud();
    sampleTimeline(match);
  } else if (screen !== 'game') {
    view.renderMenu(dt);
  } else if (match) {
    view.sync(match, dt, 1);
    view.draw();
  }
  requestAnimationFrame(frame);
}

function noteFps(now: number, dt: number): void {
  fpsFrames += 1;
  fpsClock += dt;
  if (fpsClock < 0.5) return;
  const fps = fpsFrames / fpsClock;
  fpsFrames = 0;
  fpsClock = 0;
  if (fps < 45) lowFpsFor += 0.5;
  else lowFpsFor = 0;
  if (!qualityDropped && lowFpsFor > 3 && settings.quality !== 'low') {
    qualityDropped = true;
    view.setQuality('low');
  }
  void now;
}

window.addEventListener('resize', () => view.resize());
onLang(() => render());
applySettings(true);
window.setTimeout(() => {
  if (screen === 'loading') {
    screen = 'menu';
    render();
  }
}, 2200);
requestAnimationFrame(frame);
