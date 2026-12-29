import './style.css';
import { BUILDING_COST, DIFFICULTY, HERO_RECRUIT_GEMS, HERO_REVIVE_GEMS, MINE_UPGRADE_COST, UNIT_STATS } from './data/balance';
import type { BuildingKind, Difficulty, FactionId, ItemId, UnitKind } from './data/ids';
import { ITEMS } from './data/items';
import { generateValley } from './data/map';
import { AudioEngine } from './audio/engine';
import { Controls } from './input/controls';
import { getLang, onLang, setLang, t, type MsgKey } from './i18n';
import { View } from './render/view';
import { emitGameCue } from './game/events';
import { clearMatch, exportSave, importSave, loadMatch, loadSettings, storeMatch, storeSettings, SaveError, type MatchSave, type Settings } from './save/storage';
import { Match } from './sim/match';
import type { Command } from './sim/types';
import { buildingDesc, buildingName, unitDesc, unitName } from './ui/labels';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const overlay = document.querySelector<HTMLDivElement>('#overlay')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;

let settings: Settings = loadSettings();
setLang(settings.lang);
const audio = new AudioEngine(settings);
const view = new View(canvas, overlay);
view.setQuality(settings.quality);
view.loadMap(generateValley());

let match: Match | null = null;
let paused = false;
let screen: 'loading' | 'menu' | 'modes' | 'setup' | 'game' | 'end' = 'loading';
let setup = { playerFaction: 'humans' as FactionId, enemyFaction: 'orcs' as FactionId, difficulty: 'normal' as Difficulty };
let buildKind: BuildingKind | null = null;
let freeBuild: BuildingKind | null = null;
let abilityAim: 0 | 1 | null = null;
let groups = new Map<string, number[]>();
let toastTimer = 0;
let autosave = 0;
let last = performance.now();
let acc = 0;
let fpsFrames = 0;
let fpsClock = 0;
let lowFpsFor = 0;
let qualityDropped = false;

const controls = new Controls(canvas, {
  onSelectClick: (x, y, additive) => selectAt(x, y, additive),
  onBox: (x0, y0, x1, y1, additive) => boxSelect(x0, y0, x1, y1, additive),
  onOrder: (x, y) => orderAt(x, y),
  onPan: (dx, dy) => view.pan(dx, dy),
  onZoom: (d) => view.zoom(d),
  onKey: (key, ctrl) => onKey(key, ctrl),
});

function unlock(): void {
  audio.unlock();
}
window.addEventListener('pointerdown', unlock, { once: false });
window.addEventListener('keydown', unlock, { once: false });

function applySettings(): void {
  storeSettings(settings);
  setLang(settings.lang);
  audio.apply(settings);
  view.setQuality(settings.quality);
  document.body.style.filter = `brightness(${settings.brightness})`;
  render();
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
  view.loadMap(match.map);
  view.focusTown(match.map.playerTown.x, match.map.playerTown.z);
  view.selected.clear();
  screen = 'game';
  paused = false;
  buildKind = null;
  freeBuild = null;
  toast(t('notify.grace'));
  render();
}

function toast(text: string): void {
  toastTimer = 2.6;
  const el = ui.querySelector('.toast');
  if (el) el.textContent = text;
}

function selectedUnits(): number[] {
  if (!match) return [];
  return [...view.selected].filter((id) => match!.unit(id)?.team === 0);
}

function selectedBuilders(): number[] {
  if (!match) return [];
  return selectedUnits().filter((id) => match!.unit(id)?.kind === 'builder');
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
  let best: { id: number; d: number } | null = null;
  for (const u of match.units) {
    if (!u.alive || u.team !== 0) continue;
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
  if (best) view.selected.add(best.id);
  else if (plot) view.selected.add(-plot.id);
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
    if (u.alive && u.team === 0 && u.x >= minX && u.x <= maxX && u.z >= minZ && u.z <= maxZ) view.selected.add(u.id);
  }
  render();
}

function placeAt(x: number, z: number): void {
  if (!match) return;
  const builders = selectedBuilders();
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
  if (!plot || !buildKind) {
    toast(t('notify.needPlot'));
    return;
  }
  if (buildKind === 'sawmill' && !match.canPlacePlot(0, plot.id, 'sawmill') && match.players[0].gold >= BUILDING_COST.sawmill.gold) {
    toast(t('notify.sawmillTrees'));
    return;
  }
  const ok = match.issue(0, { type: 'build', ids: builders, building: buildKind, plotId: plot.id });
  if (!ok) toast(t('notify.noGold'));
  else audio.play('place');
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
  const hot: Record<string, BuildingKind> = { h: 'house', m: 'sawmill', b: 'barracks', r: 'archery', y: 'heavy', t: 'tower', v: 'wall', g: 'gate' };
  if (key === 'q') {
    issue({ type: 'stance' });
    return;
  }
  if (hot[key]) {
    if (hot[key] === 'wall' || hot[key] === 'gate' || hot[key] === 'tower') freeBuild = hot[key];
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

function backdrop(folder: string, files: string[]): string {
  return `<div class="scene-bg" aria-hidden="true">${files.map((file, i) => `<img src="./assets/craftpix/screens/${folder}/${file}" alt="" style="--i:${i}" />`).join('')}</div>`;
}

const SCENES = {
  load: ['1-sky.webp', '2-jungle.webp', '3-tree.webp', '4-trees.webp', '5-road.webp', '6-grass.webp', '7-lianas.webp', '8-fireflies.webp'],
  setup: ['1-sky.webp', '2-hills.webp', '3-ruins-bg.webp', '4-ruins.webp', '5-ruins2.webp', '6-statue.webp', '7-ground.webp'],
  victory: ['1-bg.webp', '2-mountains.webp', '3-wall.webp', '4-columns.webp', '5-dragon.webp', '6-candles.webp', '7-floor.webp'],
  defeat: ['1-sky.webp', '2-trees.webp', '3-wall.webp', '4-crypt.webp', '5-tree.webp', '6-graves.webp', '7-ground.webp', '8-bones.webp'],
  pause: ['1-sky.webp', '2-hills.webp', '3-ruins-bg.webp', '4-ruins.webp', '5-statue.webp', '6-ground.webp'],
  settings: ['1-bg.webp', '2-mountains.webp', '3-wall.webp', '4-columns.webp', '5-dragon.webp', '6-floor.webp'],
};

function render(): void {
  const save = loadMatch();
  if (screen === 'loading') {
    ui.innerHTML = `<div class="screen">${backdrop('load', SCENES.load)}<div class="stack"><h1 class="title">${t('game.title')}</h1><div class="subtitle">${t('menu.loading')}</div></div></div>`;
  } else if (screen === 'menu') {
    ui.innerHTML = `
      <div class="screen">
        <div class="parallax" aria-hidden="true">
          <img src="./assets/craftpix/menu/sky.webp" alt="" />
        </div>
        <div class="stack menu-panel">
          <h1 class="title">${t('game.title')}</h1>
          <div class="subtitle">${t('map.name')}</div>
          ${save ? `<button data-act="continue">${t('menu.continue')}</button><button data-act="new">${t('menu.newGame')}</button>` : `<button data-act="play">${t('menu.play')}</button>`}
        </div>
        <button class="gear" data-act="settings" aria-label="${t('menu.settings')}">⚙</button>
      </div>`;
  } else if (screen === 'modes') {
    ui.innerHTML = `
      <div class="screen">${backdrop('setup', SCENES.setup)}<div class="stack">
        <h1 class="title">${t('menu.modes')}</h1>
        <button class="choice" data-act="skirmish">${t('menu.skirmish')}</button>
        <button class="choice soon" disabled>${t('menu.story')}<small>${t('menu.storyGood')} · ${t('menu.storyBad')} · ${t('menu.comingSoon')}</small></button>
        <button class="choice soon" disabled>${t('menu.multiplayer')}<small>${t('menu.comingSoon')}</small></button>
        <button data-act="back">${t('menu.back')}</button>
      </div></div>`;
  } else if (screen === 'setup') {
    ui.innerHTML = `
      <div class="screen">${backdrop('setup', SCENES.setup)}<div class="modal">
        <h2>${t('setup.title')}</h2>
        <div class="row"><span>${t('setup.yourFaction')}</span><span>
          <button data-act="pf-humans">${t('faction.humans')}</button>
          <button data-act="pf-orcs">${t('faction.orcs')}</button>
        </span></div>
        <div class="help">${t(setup.playerFaction === 'humans' ? 'faction.humans.blurb' : 'faction.orcs.blurb')}</div>
        <div class="row"><span>${t('setup.enemyFaction')}</span><span>
          <button data-act="ef-humans">${t('faction.humans')}</button>
          <button data-act="ef-orcs">${t('faction.orcs')}</button>
        </span></div>
        <div class="row"><span>${t('setup.difficulty')}</span><span>
          <button data-act="d-easy">${t('diff.easy')}</button>
          <button data-act="d-normal">${t('diff.normal')}</button>
          <button data-act="d-hard">${t('diff.hard')}</button>
        </span></div>
        <div class="actions"><button data-act="begin">${t('setup.begin')}</button><button data-act="back">${t('menu.back')}</button></div>
      </div></div>`;
  } else if (screen === 'end' && match) {
    const win = match.winner === 0;
    ui.innerHTML = `
      <div class="screen">${backdrop(win ? 'victory' : 'defeat', win ? SCENES.victory : SCENES.defeat)}<div class="modal">
        <div class="stars">${win ? '<img src="./assets/craftpix/gui/star.webp" alt="" /><img src="./assets/craftpix/gui/star.webp" alt="" /><img src="./assets/craftpix/gui/star.webp" alt="" />' : '<img class="cross" src="./assets/craftpix/gui/cross.webp" alt="" />'}</div>
        <h2>${t(win ? 'end.victory' : 'end.defeat')}</h2>
        <p>${t(win ? 'end.victoryBody' : 'end.defeatBody')}</p>
        <div>${t('end.time')}: ${formatTime(match.stats.time)}</div>
        <div>${t('end.gold')}: ${match.stats.goldGathered[0]}</div>
        <div>${t('end.gems')}: ${match.stats.gemsGathered[0]}</div>
        <div>${t('end.trained')}: ${match.stats.unitsTrained[0]}</div>
        <div>${t('end.lost')}: ${match.stats.buildingsLost[0]}</div>
        <div>${t('end.kills')}: ${match.stats.kills[0]}</div>
        <div class="actions"><button data-act="again">${t('end.again')}</button><button data-act="menu">${t('hud.toMenu')}</button></div>
      </div></div>`;
  } else if (screen === 'game' && match) {
    ui.innerHTML = hudHtml(match, paused);
    drawMinimap(match);
  }
  bind();
}

function hudHtml(m: Match, isPaused: boolean): string {
  const p = m.players[0];
  const sel = [...view.selected][0];
  const unit = sel ? m.unit(sel) : undefined;
  const building = sel && sel > 0 ? m.building(sel) : undefined;
  const plotId = sel && sel < 0 ? -sel : 0;
  let portrait = `<div class="help">${t('hud.idle')}</div>`;
  let commands = '';
  if (unit) {
    const art = unit.kind === 'hero' ? `./assets/craftpix/cards/hero-${unit.faction === 'humans' ? 'human' : 'orc'}.webp` : `./assets/craftpix/cards/scene-${unit.faction === 'humans' ? 'human' : 'orc'}.webp`;
    const pct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
    portrait = `<div class="hero-panel"><div class="round-portrait"><img src="${art}" alt="" /></div><div><b>${unitName(unit.kind, unit.faction)}</b><div class="bar"><i style="width:${pct}%"></i></div><div class="help">${unitDesc(unit.kind, unit.faction)}</div></div></div>`;
    if (unit.kind === 'hero') {
      portrait += `<div>${t('hud.level')} ${unit.level}</div><div class="circle-menu">
        <button data-act="ab0">${t(`ability.${unit.faction}.0` as MsgKey)}</button>
        <button data-act="ab1">${t(`ability.${unit.faction}.1` as MsgKey)}</button>
      </div>`;
    }
  } else if (building) {
    const faction = building.team === 1 ? m.players[1].faction : p.faction;
    portrait = `<b>${buildingName(building.kind, faction)}</b><div class="help">${buildingDesc(building.kind, faction)}</div><div>${t('hud.hp')}: ${Math.ceil(building.hp)} / ${building.maxHp}</div>`;
    if (building.kind === 'mine') portrait += `<div>${t('building.mine.level')}: ${building.level}</div>`;
    if (building.team === 0 && building.progress >= 1) commands = buildingCommands(m, building.kind, building.id);
  } else if (plotId) {
    portrait = `<b>${t('hud.plot')}</b><div class="help">${t('hud.plotHint')}</div>`;
    commands = (['house', 'sawmill', 'barracks', 'archery', 'heavy', 'tower'] as BuildingKind[])
      .map((kind) => `<button data-build="${kind}">${buildingName(kind, p.faction)}<small>${BUILDING_COST[kind as 'house'].gold}</small></button>`)
      .join('');
  }
  if (selectedBuilders().length) {
    commands += `<button data-free="wall">${t('building.wall')}</button><button data-free="gate">${t('building.gate')}</button><button data-free="tower">${t('building.tower')}</button>`;
  }
  const hero = p.heroId ? m.unit(p.heroId) : undefined;
  const heroCost = p.heroDead ? HERO_REVIVE_GEMS : HERO_RECRUIT_GEMS;
  return `
    <div class="hud-card topbar">
      <span class="res"><img src="./assets/craftpix/items/coin.webp" alt="" /> ${t('hud.gold')} <b>${Math.floor(p.gold)}</b></span>
      <span class="res"><img src="./assets/craftpix/items/gem.webp" alt="" /> ${t('hud.gems')} <b>${p.gems}</b></span>
      <span>${t('hud.cap')} <b>${m.unitUsed(0)}/${m.unitCap(0)}</b></span>
      <span>${t('town.rizhon')} · <b id="clock">${formatTime(m.time)}</b></span>
      <button data-act="pause">${t('hud.menu')}</button>
    </div>
    <div class="hud-card toast ${toastTimer > 0 ? '' : 'hidden'}"></div>
    <div class="bottom">
      <canvas class="minimap" id="minimap" width="168" height="168"></canvas>
      <div class="hud-card portrait">${portrait}
        ${hero ? '' : `<button data-act="hero">${t(p.heroDead ? 'hud.revive' : 'hud.recruit')} (${heroCost})</button>`}
        <div class="hero-ring item-row">${ITEMS.filter((i) => i.available).map((item) => `<button data-item="${item.id}"><img src="${itemIcon(item.id)}" alt="" /> ${t(`item.${item.id}` as MsgKey)} · ${item.gems}</button>`).join('')}</div>
      </div>
      <div class="hud-card commands hotbar">${commands}</div>
    </div>
    ${isPaused ? pauseHtml() : ''}`;
}

function buildingCommands(m: Match, kind: BuildingKind, id: number): string {
  const faction = m.players[0].faction;
  const train = (unit: UnitKind) => `<button data-train="${unit}" data-bid="${id}">${unitName(unit, faction)}<small>${UNIT_STATS[faction][unit].cost.gold}</small></button>`;
  if (kind === 'townhall') return train('builder');
  if (kind === 'barracks') return train('infantry') + `<button data-up="fireSwords" data-bid="${id}">${t('upgrade.fireSwords')}</button>`;
  if (kind === 'archery') return train('archer') + `<button data-up="fireArrows" data-bid="${id}">${t('upgrade.fireArrows')}</button>`;
  if (kind === 'heavy') return train('heavy');
  if (kind === 'mine') {
    const mine = m.building(id);
    const cost = mine && mine.level < 3 ? MINE_UPGRADE_COST[mine.level] : 0;
    return mine && mine.level < 3 ? `<button data-mine="${id}">${t('building.mine.upgrade')} · ${cost}</button>` : '';
  }
  return '';
}

function pauseHtml(): string {
  return `<div class="screen">${backdrop('pause', SCENES.pause)}<div class="modal">
    <h2>${t('hud.paused')}</h2>
    <div class="actions">
      <button data-act="resume">${t('hud.resume')}</button>
      <button data-act="save">${t('hud.save')}</button>
      <button data-act="load">${t('hud.load')}</button>
      <button data-act="settings">${t('menu.settings')}</button>
      <button data-act="menu">${t('hud.toMenu')}</button>
    </div>
    <p class="help">${t('settings.controlsBody')}</p>
  </div></div>`;
}

function settingsHtml(): string {
  return `<div class="screen">${backdrop('settings', SCENES.settings)}<div class="modal">
    <h2>${t('settings.title')}</h2>
    ${slider('master', settings.master)}
    ${slider('music', settings.music)}
    ${slider('sfx', settings.sfx)}
    ${slider('brightness', settings.brightness)}
    <div class="row"><span>${t('settings.mute')}</span><input data-set="mute" type="checkbox" ${settings.mute ? 'checked' : ''}/></div>
    <div class="row"><span>${t('settings.quality')}</span><span>
      <button data-q="low">${t('settings.quality.low')}</button>
      <button data-q="medium">${t('settings.quality.medium')}</button>
      <button data-q="high">${t('settings.quality.high')}</button>
    </span></div>
    <div class="row"><span>${t('settings.language')}</span><span>
      <button data-lang="en">${t('settings.lang.en')}</button>
      <button data-lang="ru">${t('settings.lang.ru')}</button>
    </span></div>
    <p class="help">${t('settings.saveHelp')}</p>
    <div class="actions">
      <button data-act="export">${t('settings.export')}</button>
      <button data-act="import">${t('settings.import')}</button>
      <button data-act="close-settings">${t('menu.back')}</button>
    </div>
    <p class="help">${t('settings.controlsBody')}</p>
  </div></div>`;
}

function slider(key: 'master' | 'music' | 'sfx' | 'brightness', value: number): string {
  const label = key === 'brightness' ? t('settings.brightness') : t(`settings.${key}` as MsgKey);
  const max = key === 'brightness' ? 1.4 : 1;
  return `<div class="row"><span>${label}</span><input data-set="${key}" type="range" min="0.4" max="${max}" step="0.01" value="${value}"/></div>`;
}

let settingsOpen = false;
let settingsReturn: 'loading' | 'menu' | 'modes' | 'setup' | 'game' | 'end' = 'menu';

function bind(): void {
  ui.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act!)));
  ui.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => el.addEventListener('click', () => {
    buildKind = el.dataset.build as BuildingKind;
    toast(t('hud.plotHint'));
  }));
  ui.querySelectorAll<HTMLElement>('[data-free]').forEach((el) => el.addEventListener('click', () => {
    freeBuild = el.dataset.free as BuildingKind;
    toast(buildingName(freeBuild, match?.players[0].faction ?? 'humans'));
  }));
  ui.querySelectorAll<HTMLElement>('[data-train]').forEach((el) => el.addEventListener('click', () => issue({ type: 'train', buildingId: Number(el.dataset.bid), unit: el.dataset.train as UnitKind })));
  ui.querySelectorAll<HTMLElement>('[data-up]').forEach((el) => el.addEventListener('click', () => issue({ type: 'upgrade', buildingId: Number(el.dataset.bid), upgrade: el.dataset.up as 'fireSwords' })));
  ui.querySelectorAll<HTMLElement>('[data-mine]').forEach((el) => el.addEventListener('click', () => issue({ type: 'upgradeMine', buildingId: Number(el.dataset.mine) })));
  ui.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => el.addEventListener('click', () => {
    const id = el.dataset.item as ItemId;
    const def = ITEMS.find((i) => i.id === id);
    if (def?.consumable && match?.players[0].items.includes(id)) issue({ type: 'useItem', item: id });
    else issue({ type: 'buyItem', item: id });
  }));
  ui.querySelectorAll<HTMLInputElement>('[data-set]').forEach((el) => el.addEventListener('input', () => {
    const key = el.dataset.set as keyof Settings;
    if (key === 'mute') settings.mute = el.checked;
    else (settings[key] as number) = Number(el.value);
    applySettings();
    openSettings();
  }));
  ui.querySelectorAll<HTMLElement>('[data-q]').forEach((el) => el.addEventListener('click', () => { settings.quality = el.dataset.q as Settings['quality']; applySettings(); openSettings(); }));
  ui.querySelectorAll<HTMLElement>('[data-lang]').forEach((el) => el.addEventListener('click', () => { settings.lang = el.dataset.lang as Settings['lang']; applySettings(); openSettings(); }));
}

function openSettings(): void {
  settingsOpen = true;
  ui.innerHTML = settingsHtml();
  bind();
}

function act(name: string): void {
  audio.play('click');
  if (name === 'play' || name === 'new') {
    if (name === 'new' && loadMatch()) {
      if (!confirm(`${t('menu.startOver')}\n${t('menu.startOverBody')}`)) return;
      clearMatch();
    }
    screen = 'modes';
    render();
  } else if (name === 'continue') {
    const save = loadMatch();
    if (save) startMatch(save);
  } else if (name === 'skirmish') {
    screen = 'setup';
    render();
  } else if (name === 'back') {
    screen = 'menu';
    render();
  } else if (name === 'begin') startMatch();
  else if (name.startsWith('pf-')) { setup.playerFaction = name.endsWith('orcs') ? 'orcs' : 'humans'; render(); }
  else if (name.startsWith('ef-')) { setup.enemyFaction = name.endsWith('orcs') ? 'orcs' : 'humans'; render(); }
  else if (name.startsWith('d-')) { setup.difficulty = name.slice(2) as Difficulty; render(); }
  else if (name === 'settings') { settingsReturn = screen; openSettings(); }
  else if (name === 'close-settings') { settingsOpen = false; screen = settingsReturn; render(); }
  else if (name === 'pause') { paused = true; render(); }
  else if (name === 'resume') { paused = false; render(); }
  else if (name === 'save') { saveNow(); toast(t('notify.saved')); paused = false; render(); }
  else if (name === 'load') { const save = loadMatch(); if (save) startMatch(save); }
  else if (name === 'menu' || name === 'again') { saveNow(); match = null; screen = name === 'again' ? 'setup' : 'menu'; render(); }
  else if (name === 'hero') issue({ type: 'recruitHero' });
  else if (name === 'ab0') abilityAim = 0;
  else if (name === 'ab1') abilityAim = 1;
  else if (name === 'stance') issue({ type: 'stance' });
  else if (name === 'export') {
    const save = loadMatch();
    if (save) void navigator.clipboard?.writeText(exportSave(save));
    toast(t('settings.exported'));
  } else if (name === 'import') {
    const text = prompt(t('settings.import')) ?? '';
    try {
      const save = importSave(text);
      storeMatch(save);
      toast(t('settings.imported'));
    } catch (error) {
      toast(error instanceof SaveError ? error.message : t('settings.importFail'));
    }
  }
}

function drawMinimap(m: Match): void {
  const c = ui.querySelector<HTMLCanvasElement>('#minimap');
  if (!c) return;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const w = c.width;
  ctx.clearRect(0, 0, w, w);
  ctx.fillStyle = '#6f8f45';
  ctx.beginPath();
  ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
  ctx.fill();
  const scale = w / 192;
  for (const b of m.buildings) {
    if (!b.alive) continue;
    if (b.team === 1 && !m.fogExplored[Math.floor(b.z / 2.4) * 80 + Math.floor(b.x / 2.4)]) continue;
    ctx.fillStyle = b.team === 0 ? '#4d86ff' : b.team === 1 ? '#d45348' : '#d4b06a';
    ctx.fillRect(b.x * scale - 2, b.z * scale - 2, 4, 4);
  }
  for (const u of m.units) {
    if (!u.alive || (u.team === 1 && !m.visibleToPlayer(u.x, u.z))) continue;
    ctx.fillStyle = u.team === 0 ? '#9ec0ff' : '#ffb0a8';
    ctx.fillRect(u.x * scale, u.z * scale, 2, 2);
  }
}

function itemIcon(id: ItemId): string {
  if (id === 'yablaka') return './assets/craftpix/items/apple.webp';
  if (id === 'megaBihSword') return './assets/craftpix/gui/sword.webp';
  if (id === 'braceletOfSoften') return './assets/craftpix/gui/shield.webp';
  if (id === 'ringOfJu') return './assets/craftpix/gui/gem.webp';
  return './assets/craftpix/items/gem.webp';
}

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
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
    else if (ev.type === 'shot') audio.play(ev.kind === 'sword' ? 'sword' : 'arrow', ev.x, view.target.x);
    else if (ev.type === 'death' && ev.building) view.burst(ev.x, 1.2, ev.z, 0xc2a27a, 10, 0.8);
    else if (ev.type === 'built') { audio.play('built'); emitGameCue('building_complete', { x: ev.x, z: ev.z }); }
    else if (ev.type === 'trained' && ev.team === 0) { audio.play('train'); emitGameCue('unit_trained', { team: ev.team, kind: ev.kind }); }
    else if (ev.type === 'levelup') { audio.play('level'); view.burst(ev.x, 2, ev.z, 0xffe08a, 12, 0.7); }
    else if (ev.type === 'underAttack') { audio.play('alert'); toast(t('notify.underAttack')); }
    else if (ev.type === 'notify' && ev.key) toast(t(ev.key as MsgKey));
    else if (ev.type === 'end') {
      audio.play(ev.winner === 0 ? 'victory' : 'defeat');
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
    autosave += dt;
    if (autosave > 12) {
      autosave = 0;
      saveNow();
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      const el = ui.querySelector('.toast');
      if (el && toastTimer <= 0) el.classList.add('hidden');
    }
    view.sync(match, dt, Math.min(1, acc / 0.05));
    view.draw();
    if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) {
      const gold = ui.querySelector('.topbar b');
      if (gold && match) gold.textContent = String(Math.floor(match.players[0].gold));
      const clock = ui.querySelector('#clock');
      if (clock && match) clock.textContent = formatTime(match.time);
    }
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
onLang(() => { if (!settingsOpen) render(); });
applySettings();
render();
requestAnimationFrame(frame);
window.setTimeout(() => {
  if (screen === 'loading') {
    screen = 'menu';
    render();
  }
}, 1400);
void getLang;
void DIFFICULTY;
