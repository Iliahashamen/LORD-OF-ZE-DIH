import { BUILDING_COST, HERO_RECRUIT_GEMS, UNIT_STATS } from '../data/balance';
import type { BuildingKind, Difficulty, FactionId, ItemId, UnitKind } from '../data/ids';
import { ITEMS } from '../data/items';
import { AudioEngine } from '../audio/engine';
import { getLang, onLang, setLang, t, type MsgKey } from '../i18n';
import { buildingName, unitName } from '../ui/labels';
import { loadSettings, storeSettings, type Settings } from '../save/storage';
import { clampCam, edgePan, minimapJump, screenToWorld, type Cam } from './camera';
import { TILE } from './const';
import { Fx } from './fx';
import { SideRenderer } from './render';
import { clearSideMatch, loadSideMatch, makeSideSave, storeSideMatch } from './save';
import { SideMatch } from './sim';
import { buildAtlas, type Atlas } from './sprites';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const mini = document.querySelector<HTMLCanvasElement>('#minimap')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const ctx = canvas.getContext('2d')!;
const miniCtx = mini.getContext('2d')!;

let settings: Settings = loadSettings();
setLang(settings.lang);
const audio = new AudioEngine(settings);
let atlas: Atlas;
let renderer: SideRenderer;
const fx = new Fx();

let match: SideMatch | null = null;
let screen: 'menu' | 'setup' | 'game' | 'end' = 'menu';
let paused = false;
let setup = { playerFaction: 'humans' as FactionId, enemyFaction: 'orcs' as FactionId, difficulty: 'normal' as Difficulty };
let cam: Cam = { x: 80, y: 180, zoom: 3 };
let selected = new Set<number>();
let groups = new Map<string, number[]>();
let keys = new Set<string>();
let pointer = { x: 0, y: 0, inside: false, down: false, btn: 0, sx: 0, sy: 0, drag: false, box: false };
let buildKind: BuildingKind | null = null;
let hoverPlot: number | null = null;
let hint = 0;
let hintOn = true;
let toastTimer = 0;
let last = performance.now();
let acc = 0;
let viewW = 800;
let viewH = 450;
let scale = 3;

function unlock(): void { audio.unlock(); }
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

function resize(): void {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  scale = Math.max(2, Math.min(4, Math.round(Math.min(viewW / 480, viewH / 270))));
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  cam.zoom = scale;
  cam = clampCam(cam, viewW, viewH);
}

function toast(text: string): void {
  toastTimer = 2.4;
  const el = ui.querySelector('.toast');
  if (el) {
    el.textContent = text;
    el.classList.remove('hidden');
  }
}

function startMatch(fromSave?: string): void {
  match = fromSave ? SideMatch.deserialize(fromSave) : new SideMatch({ ...setup, seed: Date.now() % 100000 });
  renderer.invalidate();
  const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
  cam = clampCam({ x: hall.x - viewW / cam.zoom / 2, y: hall.y - viewH / cam.zoom * 0.7, zoom: scale }, viewW, viewH);
  selected.clear();
  screen = 'game';
  paused = false;
  hint = 0;
  hintOn = !fromSave;
  audio.play('click');
  renderUi();
  toast(t('notify.grace'));
}

function saveNow(): void {
  if (!match || match.winner !== null) return;
  storeSideMatch(makeSideSave(match.serialize(), match.config.playerFaction, match.config.enemyFaction, match.config.difficulty));
}

function selectedUnits(): number[] {
  if (!match) return [];
  return [...selected].filter((id) => match!.unit(id)?.team === 0);
}

function worldAt(sx: number, sy: number): { x: number; y: number } {
  return screenToWorld(sx, sy, cam);
}

function clickWorld(sx: number, sy: number, additive: boolean): void {
  if (!match || paused) return;
  const p = worldAt(sx, sy);
  if (buildKind) {
    const plot = match.plotAt(p.x, p.y);
    if (plot && match.issueBuild(plot.id, buildKind)) {
      audio.play('place');
      renderer.invalidate();
    }
    buildKind = null;
    renderUi();
    return;
  }
  let best: { id: number; d: number } | null = null;
  for (const u of match.units) {
    if (!u.alive || u.team !== 0) continue;
    const d = Math.hypot(u.x - p.x, u.y - 10 - p.y);
    if (d < 18 && (!best || d < best.d)) best = { id: u.id, d };
  }
  for (const b of match.buildings) {
    if (!b.alive || b.team === 1) continue;
    const d = Math.hypot(b.x - p.x, b.y - 16 - p.y);
    if (d < 28 && (!best || d < best.d)) best = { id: b.id, d };
  }
  if (!additive) selected.clear();
  if (best) selected.add(best.id);
  audio.play('click');
  renderUi();
}

function orderWorld(sx: number, sy: number): void {
  if (!match || paused) return;
  const p = worldAt(sx, sy);
  const ids = selectedUnits();
  const bsel = [...selected].map((id) => match!.building(id)).find((b) => b && b.team === 0);
  if (bsel && !ids.length) {
    match.setRally(bsel.id, p.x, p.y);
    toast(t('side.rally'));
    return;
  }
  if (!ids.length) return;
  let target: number | null = null;
  for (const u of match.units) {
    if (u.alive && u.team === 1 && Math.hypot(u.x - p.x, u.y - p.y) < 18) target = u.id;
  }
  for (const b of match.buildings) {
    if (b.alive && b.team === 1 && Math.hypot(b.x - p.x, b.y - 16 - p.y) < 28) target = b.id;
  }
  if (target) match.issueAttack(ids, target);
  else match.issueMove(ids, p.x, p.y);
}

function boxSelect(x0: number, y0: number, x1: number, y1: number, additive: boolean): void {
  if (!match) return;
  const a = worldAt(x0, y0);
  const b = worldAt(x1, y1);
  if (!additive) selected.clear();
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  for (const u of match.units) {
    if (u.alive && u.team === 0 && u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY) selected.add(u.id);
  }
  renderUi();
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    if (screen === 'game') {
      paused = !paused;
      renderUi();
    }
    return;
  }
  if (screen !== 'game' || !match || paused) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey && k >= '1' && k <= '9') {
    groups.set(k, selectedUnits());
    return;
  }
  if (!e.ctrlKey && k >= '1' && k <= '9' && groups.has(k)) {
    selected = new Set(groups.get(k));
    renderUi();
    return;
  }
  const hot: Record<string, BuildingKind> = { h: 'house', m: 'sawmill', b: 'barracks', r: 'archery', y: 'heavy', t: 'tower', n: 'mine' };
  if (k === 'q') {
    match.toggleStance();
    audio.play('click');
    return;
  }
  if (hot[k]) {
    buildKind = hot[k]!;
    toast(buildingName(hot[k]!, match.players[0].faction));
  }
}

function bindCanvas(): void {
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true;
    pointer.btn = e.button;
    pointer.sx = e.clientX;
    pointer.sy = e.clientY;
    pointer.drag = false;
    pointer.box = e.button === 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.inside = true;
    if (match) {
      const p = worldAt(e.clientX, e.clientY);
      hoverPlot = match.plotAt(p.x, p.y)?.id ?? null;
    }
    if (!pointer.down) return;
    const dx = e.clientX - pointer.sx;
    const dy = e.clientY - pointer.sy;
    if (Math.hypot(dx, dy) > 6) pointer.drag = true;
    if (pointer.drag && (pointer.btn === 1 || pointer.btn === 2 || (pointer.btn === 0 && e.altKey))) {
      cam.x -= e.movementX / cam.zoom;
      cam.y -= e.movementY / cam.zoom;
      cam = clampCam(cam, viewW, viewH);
    }
    if (pointer.drag && pointer.btn === 0 && pointer.box) drawBox(pointer.sx, pointer.sy, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!pointer.down) return;
    pointer.down = false;
    clearBox();
    if (screen !== 'game') return;
    if (pointer.drag && pointer.btn === 0 && pointer.box) boxSelect(pointer.sx, pointer.sy, e.clientX, e.clientY, e.shiftKey);
    else if (!pointer.drag && pointer.btn === 0) clickWorld(e.clientX, e.clientY, e.shiftKey);
    else if (!pointer.drag && pointer.btn === 2) orderWorld(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 40 && Math.abs(e.deltaX) < 0.5) {
      const before = worldAt(e.clientX, e.clientY);
      cam.zoom += e.deltaY > 0 ? -1 : 1;
      cam = clampCam(cam, viewW, viewH);
      const after = worldAt(e.clientX, e.clientY);
      cam.x += before.x - after.x;
      cam.y += before.y - after.y;
      cam = clampCam(cam, viewW, viewH);
    } else {
      cam.x += e.deltaX / cam.zoom;
      cam.y += e.deltaY / cam.zoom;
      cam = clampCam(cam, viewW, viewH);
    }
  }, { passive: false });
  mini.addEventListener('pointerdown', (e) => {
    const r = mini.getBoundingClientRect();
    cam = minimapJump(e.clientX - r.left, e.clientY - r.top, r.width, r.height, viewW, viewH, cam.zoom);
  });
  window.addEventListener('keydown', (e) => {
    keys.add(e.key.toLowerCase());
    onKey(e);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
}

function drawBox(x0: number, y0: number, x1: number, y1: number): void {
  let el = document.querySelector('.select-box') as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.className = 'select-box';
    document.body.appendChild(el);
  }
  el.style.left = `${Math.min(x0, x1)}px`;
  el.style.top = `${Math.min(y0, y1)}px`;
  el.style.width = `${Math.abs(x1 - x0)}px`;
  el.style.height = `${Math.abs(y1 - y0)}px`;
}

function clearBox(): void {
  document.querySelector('.select-box')?.remove();
}

function handleEvents(): void {
  if (!match) return;
  for (const ev of match.drainEvents()) {
    if (ev.type === 'built') fx.burst(ev.x ?? 0, (ev.y ?? 0) - 8, '#e0c48a', 12, 'spark', 40);
    if (ev.type === 'gold') {
      audio.play('gold', ev.x, cam.x);
      fx.burst(ev.x ?? 0, (ev.y ?? 0) - 20, '#f0d27a', 5, 'coin', 30);
    } else if (ev.type === 'hit') {
      fx.burst(ev.x ?? 0, ev.y ?? 0, '#a01820', 4, 'blood', 36);
      fx.burst(ev.x ?? 0, ev.y ?? 0, '#ffe0a0', 3, 'spark', 50);
      fx.shake = Math.min(6, fx.shake + 0.6);
    } else if (ev.type === 'shot') audio.play(ev.kind === 'sword' ? 'sword' : 'arrow', ev.x, cam.x);
    else if (ev.type === 'built') { audio.play('built'); renderer.invalidate(); fx.burst(ev.x ?? 0, ev.y ?? 0, '#c2a27a', 10, 'dust'); }
    else if (ev.type === 'trained' && ev.team === 0) audio.play('train');
    else if (ev.type === 'levelup') audio.play('level');
    else if (ev.type === 'underAttack') { audio.play('alert'); toast(t('notify.underAttack')); }
    else if (ev.type === 'notify' && ev.key) toast(t(ev.key as MsgKey));
    else if (ev.type === 'death') fx.burst(ev.x ?? 0, ev.y ?? 0, '#c2a27a', 8, 'dust');
    else if (ev.type === 'end') {
      audio.play(ev.winner === 0 ? 'victory' : 'defeat');
      clearSideMatch();
      screen = 'end';
      renderUi();
    }
  }
}

function renderUi(): void {
  mini.style.display = screen === 'game' ? 'block' : 'none';
  if (screen === 'menu') {
    const save = loadSideMatch();
    ui.innerHTML = `<div class="screen"><div class="modal">
      <div class="banner">${t('side.banner')}</div>
      <h1>${t('game.title')}</h1>
      <p class="help">${t('map.name')} · ${t('town.rizhon')} vs ${t('town.bomboklat')}</p>
      <div class="stack">
        ${save ? `<button data-act="continue">${t('side.continue')}</button>` : ''}
        <button data-act="new">${t('menu.newGame')}</button>
        <button class="ghost" data-act="setup">${t('setup.title')}</button>
        <a class="btn ghost" href="./index.html">${t('side.backTop')}</a>
      </div>
      <div class="lang"><button data-lang="en">${t('settings.lang.en')}</button><button data-lang="ru">${t('settings.lang.ru')}</button></div>
    </div></div>`;
  } else if (screen === 'setup') {
    ui.innerHTML = `<div class="screen"><div class="modal">
      <h2>${t('setup.title')}</h2>
      <div class="row"><span>${t('setup.yourFaction')}</span><span>
        <button data-act="pf-humans" class="${setup.playerFaction === 'humans' ? 'on' : ''}">${t('faction.humans')}</button>
        <button data-act="pf-orcs" class="${setup.playerFaction === 'orcs' ? 'on' : ''}">${t('faction.orcs')}</button>
      </span></div>
      <div class="row"><span>${t('setup.difficulty')}</span><span>
        <button data-act="d-easy">${t('diff.easy')}</button>
        <button data-act="d-normal">${t('diff.normal')}</button>
        <button data-act="d-hard">${t('diff.hard')}</button>
      </span></div>
      <div class="stack"><button data-act="begin">${t('setup.begin')}</button><button class="ghost" data-act="menu">${t('menu.back')}</button></div>
    </div></div>`;
  } else if (screen === 'end' && match) {
    const win = match.winner === 0;
    ui.innerHTML = `<div class="screen"><div class="modal">
      <h2>${t(win ? 'end.victory' : 'end.defeat')}</h2>
      <p>${t(win ? 'end.victoryBody' : 'end.defeatBody')}</p>
      <div>${t('end.time')}: ${formatTime(match.time)}</div>
      <div class="stack"><button data-act="again">${t('end.again')}</button><button class="ghost" data-act="menu">${t('hud.toMenu')}</button></div>
    </div></div>`;
  } else if (screen === 'game' && match) {
    ui.innerHTML = hud();
    if (paused) {
      ui.innerHTML += `<div class="screen"><div class="modal">
        <h2>${t('hud.paused')}</h2>
        <div class="stack">
          <button data-act="resume">${t('hud.resume')}</button>
          <button data-act="save">${t('hud.save')}</button>
          <button data-act="settings">${t('menu.settings')}</button>
          <button class="ghost" data-act="menu">${t('hud.toMenu')}</button>
        </div>
        <p class="help">${t('side.controls')}</p>
        <p class="help">${t('side.controls.2')}</p>
        <p class="help">${t('side.controls.3')}</p>
      </div></div>`;
    }
    if (hintOn && !paused) {
      const keysH: MsgKey[] = ['side.hint.1', 'side.hint.2', 'side.hint.3', 'side.hint.4'];
      ui.innerHTML += `<div class="hint"><b>${t('hint.title')}</b><p>${t(keysH[hint]!)}</p>
        <button data-act="hint-next">${hint >= 3 ? t('hint.done') : t('hint.next')}</button>
        <button class="ghost" data-act="hint-skip">${t('hint.skip')}</button></div>`;
    }
  }
  ui.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act!)));
  ui.querySelectorAll<HTMLElement>('[data-lang]').forEach((el) => el.addEventListener('click', () => {
    settings.lang = el.dataset.lang as Settings['lang'];
    storeSettings(settings);
    setLang(settings.lang);
    renderUi();
  }));
  ui.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => el.addEventListener('click', () => {
    buildKind = el.dataset.build as BuildingKind;
    toast(t('hud.plotHint'));
  }));
  ui.querySelectorAll<HTMLElement>('[data-train]').forEach((el) => el.addEventListener('click', () => {
    match?.issueTrain(Number(el.dataset.bid), el.dataset.train as UnitKind);
    audio.play('click');
    renderUi();
  }));
  ui.querySelectorAll<HTMLElement>('[data-mine]').forEach((el) => el.addEventListener('click', () => {
    if (match?.issueUpgradeMine(Number(el.dataset.mine))) renderer.invalidate();
  }));
  ui.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => el.addEventListener('click', () => match?.buyItem(el.dataset.item as ItemId)));
  ui.querySelectorAll<HTMLElement>('[data-hero]').forEach((el) => el.addEventListener('click', () => match?.recruitHero()));
  ui.querySelectorAll<HTMLElement>('[data-stance]').forEach((el) => el.addEventListener('click', () => match?.toggleStance()));
}

function hud(): string {
  if (!match) return '';
  const p = match.players[0];
  const selId = [...selected][0];
  const unit = selId ? match.unit(selId) : undefined;
  const bld = selId ? match.building(selId) : undefined;
  let portrait = `<div class="help">${t('hud.idle')}</div>`;
  if (unit) {
    portrait = `<b>${unitName(unit.kind, unit.faction)}</b><div class="barhp"><i style="width:${(unit.hp / unit.maxHp) * 100}%"></i></div>
      <div class="help">${t('hud.hp')} ${Math.ceil(unit.hp)}</div>
      ${unit.kind === 'hero' ? `<button data-stance>${unit.stance === 'melee' ? t('side.stance.melee') : t('side.stance.ranged')}</button>` : ''}`;
  } else if (bld) {
    portrait = `<b>${buildingName(bld.kind, p.faction)}</b><div class="barhp"><i style="width:${(bld.hp / bld.maxHp) * 100}%"></i></div>
      ${bld.kind === 'mine' && bld.team === 0 ? `<button data-mine="${bld.id}">${t('building.mine.upgrade')}</button>` : ''}
      ${trainButtons(bld)}`;
  }
  const faction = p.faction;
  const builds: [BuildingKind, string][] = [['house', 'H'], ['sawmill', 'M'], ['barracks', 'B'], ['archery', 'R'], ['heavy', 'Y'], ['tower', 'T'], ['mine', 'N']];
  const dock = builds.map(([k, hk]) => {
    const cost = k === 'mine' ? 80 : BUILDING_COST[k as Exclude<BuildingKind, 'mine' | 'crystal'>].gold;
    const src = atlas.buildings.get(`${faction}:${k}:2`)?.toDataURL() ?? '';
    return `<button data-build="${k}" title="${buildingName(k, faction)} · ${cost} · ${hk}"><span class="hk">${hk}</span><img src="${src}" alt="" /><span>${buildingName(k, faction)}</span><small>${cost}</small></button>`;
  }).join('');
  const items = ITEMS.filter((i) => i.available).map((i) => `<button data-item="${i.id}" title="${i.id === 'braceletOfSoften' ? t('side.bracelet.desc') : t(`item.${i.id}.desc` as MsgKey)}">${t(`item.${i.id}` as MsgKey)} · ${i.gems}</button>`).join('');
  return `<div class="banner">${t('side.banner')}</div>
    <div class="top"><span>${t('hud.gold')} <b>${Math.floor(p.gold)}</b></span><span>${t('hud.gems')} <b>${p.gems}</b></span>
    <span>${t('hud.cap')} <b>${match.usedCap(0)}/${p.cap}</b></span><span>${formatTime(match.time)}</span>
    <button data-act="pause">${t('hud.menu')}</button></div>
    <div class="portrait">${portrait}<div class="help">${!p.heroId || !match.unit(p.heroId) ? `<button data-hero>${t(p.heroId ? 'hud.revive' : 'hud.recruit')} · ${p.heroId ? 6 : HERO_RECRUIT_GEMS}</button>` : ''}</div>
    <div class="help">${items}</div></div>
    <div class="dock">${dock}</div>
    <div class="toast hidden"></div>`;
}

function trainButtons(b: { id: number; kind: BuildingKind; team: number; state: string }): string {
  if (b.team !== 0 || b.state !== 'active' || !match) return '';
  const f = match.players[0].faction;
  if (b.kind === 'townhall') return `<button data-train="builder" data-bid="${b.id}">${t('unit.builder')} · ${UNIT_STATS[f].builder.cost.gold}</button>`;
  if (b.kind === 'barracks') return `<button data-train="infantry" data-bid="${b.id}">${unitName('infantry', f)}</button>`;
  if (b.kind === 'archery') return `<button data-train="archer" data-bid="${b.id}">${unitName('archer', f)}</button>`;
  if (b.kind === 'heavy') return `<button data-train="heavy" data-bid="${b.id}">${unitName('heavy', f)}</button>`;
  return '';
}

function act(name: string): void {
  audio.play('click');
  if (name === 'new' || name === 'again' || name === 'begin') startMatch();
  else if (name === 'continue') {
    const save = loadSideMatch();
    if (save) startMatch(save.raw);
  } else if (name === 'setup') { screen = 'setup'; renderUi(); }
  else if (name === 'menu') { screen = 'menu'; match = null; renderUi(); }
  else if (name === 'resume' || name === 'pause') { paused = name === 'pause' ? true : false; if (name === 'resume') paused = false; renderUi(); }
  else if (name === 'save') { saveNow(); toast(t('notify.saved')); }
  else if (name === 'hint-next') { hint += 1; if (hint > 3) hintOn = false; renderUi(); }
  else if (name === 'hint-skip') { hintOn = false; renderUi(); }
  else if (name.startsWith('pf-')) { setup.playerFaction = name.slice(3) as FactionId; renderUi(); }
  else if (name.startsWith('d-')) { setup.difficulty = name.slice(2) as Difficulty; renderUi(); }
  else if (name === 'settings') {
    settings.mute = !settings.mute;
    storeSettings(settings);
    audio.apply(settings);
    toast(settings.mute ? t('settings.mute') : t('settings.sfx'));
  }
}

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function tickCam(dt: number): void {
  const spd = 220 * dt;
  if (keys.has('a') || keys.has('arrowleft')) cam.x -= spd;
  if (keys.has('d') || keys.has('arrowright')) cam.x += spd;
  if (keys.has('w') || keys.has('arrowup')) cam.y -= spd;
  if (keys.has('s') || keys.has('arrowdown')) cam.y += spd;
  const edge = edgePan(pointer.x, pointer.y, viewW, viewH, pointer.inside && screen === 'game' && !paused);
  cam.x += edge.dx * spd * 1.2;
  cam.y += edge.dy * spd * 1.2;
  cam = clampCam(cam, viewW, viewH);
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (screen === 'game' && match && !paused && match.winner === null) {
    tickCam(dt);
    acc += dt;
    let steps = 0;
    while (acc >= 0.05 && steps < 4) {
      match.tick(0.05);
      acc -= 0.05;
      steps += 1;
    }
    handleEvents();
    fx.ambient(cam.x, cam.y, viewW / cam.zoom, viewH / cam.zoom, dt);
    fx.tick(dt);
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) ui.querySelector('.toast')?.classList.add('hidden');
    }
    const gold = ui.querySelector('.top b');
    if (gold) gold.textContent = String(Math.floor(match.players[0].gold));
  } else if (screen === 'game') {
    tickCam(dt);
    fx.tick(dt);
  }
  ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (match && (screen === 'game' || screen === 'end')) {
    const shakeX = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
    const shakeY = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
    renderer.draw(ctx, match, { ...cam, x: cam.x + shakeX, y: cam.y + shakeY }, fx, viewW, viewH, selected, hoverPlot, match.time);
    renderer.drawMinimap(miniCtx, match, cam, viewW, viewH);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, '#4a90c8');
    g.addColorStop(1, '#d8eef8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.fillStyle = '#6a88a0';
    ctx.beginPath();
    ctx.moveTo(0, viewH);
    for (let x = 0; x <= viewW; x += 16) ctx.lineTo(x, viewH * 0.55 - Math.sin(x * 0.01 + now / 2000) * 24);
    ctx.lineTo(viewW, viewH);
    ctx.fill();
    ctx.fillStyle = '#3a6a38';
    ctx.fillRect(0, viewH * 0.72, viewW, viewH);
  }
  requestAnimationFrame(frame);
}

function loadFonts(): void {
  if (document.getElementById('lozd-fonts')) return;
  const href = (file: string) => new URL(`./fonts/${file}`, window.location.href).href;
  const style = document.createElement('style');
  style.id = 'lozd-fonts';
  style.textContent = `
    @font-face { font-family: 'Lozd Display'; src: url('${href('display-latin-cyr.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; unicode-range: U+0000-00FF, U+0400-04FF, U+2000-206F, U+20AC, U+2116, U+2122; }
    @font-face { font-family: 'Lozd Text'; src: url('${href('text-latin-cyr-400.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; unicode-range: U+0000-00FF, U+0400-04FF, U+2000-206F, U+20AC, U+2116, U+2122; }
    @font-face { font-family: 'Lozd Text'; src: url('${href('text-latin-cyr-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; unicode-range: U+0000-00FF, U+0400-04FF, U+2000-206F, U+20AC, U+2116, U+2122; }
  `;
  document.head.appendChild(style);
}

function boot(): void {
  loadFonts();
  atlas = buildAtlas();
  renderer = new SideRenderer(atlas);
  resize();
  bindCanvas();
  onLang(() => renderUi());
  renderUi();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
boot();
(window as unknown as { __lozdSide?: { cam: () => Cam; screen: () => string } }).__lozdSide = {
  cam: () => ({ ...cam }),
  screen: () => screen,
};
void getLang;
void TILE;
