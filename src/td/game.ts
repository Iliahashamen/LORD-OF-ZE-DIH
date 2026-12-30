import { loadSettings, storeSettings, type Settings } from '../save/storage';
import { getLang, setLang, t, type MsgKey } from '../i18n';
import { AudioEngine } from '../audio/engine';
import { Battle, towerCost, type TowerLine } from './battle';
import { clearCampaign, freshCampaign, homeTown, loadCampaign, storeCampaign, type ConquestSave } from './campaign';
import { drawMap, drawSprite, loadArt } from './art';
import { creditsHtml, loadCredits, type CreditsFile } from './credits';
import { drawLife } from './life';
import { placeCheck, pointOnPath, type BattleMap } from './path';
import { applyPixelView, fitPixelView, preparePixelContext, screenToMap, snapZoom, stepZoom, type PixelView } from './pixel';
import world from './world.json';
import rizhonTown from './towns/rizhon.json';
import telkaTown from './towns/telka.json';
import bomboklatTown from './towns/bomboklat.json';
import rizhonGate from './levels/rizhon-gate.json';
import rizhonMarket from './levels/rizhon-market.json';
import rizhonCastle from './levels/rizhon-castle.json';
import telkaGate from './levels/telka-gate.json';
import telkaMine from './levels/telka-mine.json';
import telkaTemple from './levels/telka-temple.json';
import bomboklatGate from './levels/bomboklat-gate.json';
import bomboklatMarket from './levels/bomboklat-market.json';
import bomboklatCastle from './levels/bomboklat-castle.json';

const maps: Record<string, BattleMap> = {
  'rizhon-gate': rizhonGate as BattleMap,
  'rizhon-market': rizhonMarket as BattleMap,
  'rizhon-castle': rizhonCastle as BattleMap,
  'telka-gate': telkaGate as BattleMap,
  'telka-mine': telkaMine as BattleMap,
  'telka-temple': telkaTemple as BattleMap,
  'bomboklat-gate': bomboklatGate as BattleMap,
  'bomboklat-market': bomboklatMarket as BattleMap,
  'bomboklat-castle': bomboklatCastle as BattleMap,
};

const towns = { rizhon: rizhonTown, telka: telkaTown, bomboklat: bomboklatTown };

type Screen = 'menu' | 'faction' | 'world' | 'town' | 'battle' | 'result' | 'credits';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const ctx = canvas.getContext('2d')!;

let settings: Settings = loadSettings();
const audio = new AudioEngine(settings);
let screen: Screen = 'menu';
let campaign: ConquestSave | null = loadCampaign();
let townId = 'rizhon';
let battle: Battle | null = null;
let battleId = '';
let placing: TowerLine | null = null;
let selectedTower = 0;
let ghost = { x: 0, y: 0 };
let cam = { x: 1600, y: 1000, zoom: 1 };
let view: PixelView = fitPixelView(1600, 900, 1600, 900);
let credits: CreditsFile = { entries: [] };
let artTime = 0;
let drag: { x: number; y: number; cx: number; cy: number } | null = null;
let last = performance.now();
let confirmNew = false;
let settingsOpen = false;

function resize(): void {
  canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
  canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  preparePixelContext(ctx);
}

function save(): void {
  if (campaign) storeCampaign(campaign);
}

function townOpen(id: string): boolean {
  if (!campaign) return false;
  return id === homeTown(campaign.faction) || id === 'telka';
}

function settingsHtml(): string {
  return `<div class="screen dim"><div class="modal panel"><div class="stack">
    <label>${t('settings.music')} <input data-set="music" type="range" min="0" max="1" step="0.05" value="${settings.music}" /></label>
    <label>${t('settings.sfx')} <input data-set="sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfx}" /></label>
    <label>${t('settings.brightness')} <input data-set="brightness" type="range" min="0.6" max="1.3" step="0.05" value="${settings.brightness}" /></label>
    <label>${t('settings.mute')} <input data-set="mute" type="checkbox" ${settings.mute ? 'checked' : ''} /></label>
    <button data-act="close-settings">${t('settings.cancel')}</button>
  </div></div></div>`;
}

function renderUi(): void {
  const gold = campaign?.gold ?? 0;
  const soldiers = campaign?.soldiers.filter((soldier) => soldier.alive).length ?? 0;
  if (screen === 'menu') {
    ui.innerHTML = `<div class="screen menu-screen"><div class="menu-card panel"><h1 class="title">${t('game.title')}</h1><div class="stack">${campaign ? `<button data-act="continue">${t('menu.continue')}</button><button class="ghost" data-act="new">${t('menu.newGame')}</button>` : `<button data-act="play">${t('menu.play')}</button>`}<button class="ghost" data-act="settings">${t('menu.settings')}</button><button class="ghost" data-act="credits">${t('menu.credits')}</button><button class="ghost" data-act="lang">${getLang() === 'en' ? 'RU' : 'EN'}</button></div></div></div>${settingsOpen ? settingsHtml() : ''}${confirmNew ? `<div class="screen dim"><div class="modal panel"><p>${t('menu.startOverBody')}</p><button data-act="confirm-new">${t('menu.confirm')}</button></div></div>` : ''}`;
  } else if (screen === 'faction') {
    ui.innerHTML = `<div class="screen"><div class="menu-card panel"><h1 class="title">${t('setup.yourFaction')}</h1><div class="stack"><button data-act="humans">${t('faction.humans')}</button><button data-act="orcs">${t('faction.orcs')}</button><button class="ghost" disabled>${t('faction.aliens')}</button><button class="ghost" disabled>${t('faction.cyborgs')}</button></div></div></div>`;
  } else if (screen === 'world' || screen === 'town') {
    ui.innerHTML = `<div class="td-bar"><b>${campaign?.faction === 'humans' ? t('town.rizhon') : t('town.bomboklat')}</b><span>${t('hud.gold')} ${gold}</span><span>${t('td.soldiers')} ${soldiers}</span><span>${t('hud.gems')} ${campaign?.gems ?? 0}</span><button data-act="menu">${t('hud.menu')}</button></div>${screen === 'town' ? `<button class="td-back" data-act="world">${t('menu.back')}</button>` : ''}${confirmNew ? `<div class="screen dim"><div class="modal panel"><p>${t('menu.startOverBody')}</p><button data-act="confirm-new">${t('menu.confirm')}</button></div></div>` : ''}`;
  } else if (screen === 'battle' && battle) {
    const lines: TowerLine[] = ['ranged', 'barracks', 'magic', 'artillery'];
    ui.innerHTML = `<div class="td-bar"><span>${t('hud.gold')} ${Math.floor(battle.gold)}</span><span>${t('td.lives')} ${battle.lives}</span><span>${t('td.wave')} ${battle.wave}/${battle.map.waves}</span><span>${t('td.soldiers')} ${battle.freeSoldiers().length}</span><button data-act="wave">${t('td.callWave')}</button><button data-act="recruit">${t('td.recruit')}</button></div>
      <div class="td-dock">${lines.map((line) => `<button data-tower="${line}">${t(`td.tower.${battle!.faction}.${line}` as MsgKey)}<small>${towerCost(line)}</small></button>`).join('')}</div>
      ${selectedTower ? `<div class="td-ring"><button data-act="upgrade">${t('td.upgrade')}</button><button data-act="sell">${t('td.sell')}</button><button data-act="priority">${t('td.priority')}</button></div>` : ''}`;
  } else if (screen === 'result' && battle) {
    ui.innerHTML = `<div class="screen"><div class="menu-card panel"><h1 class="title">${battle.result === 'win' ? t('end.victory') : t('end.defeat')}</h1><p>${battle.result === 'win' ? t('td.spotTaken') : t('td.raidFailed')}</p><button data-act="town">${t('menu.back')}</button></div></div>`;
  } else if (screen === 'credits') {
    ui.innerHTML = creditsHtml(credits, { title: t('credits.title'), lead: t('credits.lead'), empty: t('credits.empty'), back: t('menu.back') });
  }
  ui.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => act(el.dataset.act!)));
  ui.querySelectorAll<HTMLInputElement>('[data-set]').forEach((el) => el.addEventListener('input', () => {
    const key = el.dataset.set!;
    if (key === 'mute') settings.mute = el.checked;
    else (settings[key as 'music' | 'sfx' | 'brightness'] as number) = Number(el.value);
    storeSettings(settings);
    audio.apply(settings);
    document.body.style.filter = `brightness(${settings.brightness})`;
  }));
  ui.querySelectorAll<HTMLElement>('[data-tower]').forEach((el) => el.addEventListener('click', () => {
    placing = el.dataset.tower as TowerLine;
    selectedTower = 0;
    audio.play('click');
  }));
}

function act(name: string): void {
  audio.unlock();
  audio.play('click');
  if (name === 'play' || name === 'new') {
    if (name === 'new') confirmNew = true;
    screen = campaign && name === 'play' ? 'world' : 'faction';
    if (name === 'new') screen = 'menu';
  } else if (name === 'confirm-new') {
    clearCampaign();
    campaign = null;
    confirmNew = false;
    screen = 'faction';
  } else if (name === 'continue') screen = 'world';
  else if (name === 'settings') settingsOpen = true;
  else if (name === 'close-settings') settingsOpen = false;
  else if (name === 'lang') {
    settings = { ...settings, lang: getLang() === 'en' ? 'ru' : 'en' };
    setLang(settings.lang);
    storeSettings(settings);
  } else if (name === 'humans' || name === 'orcs') {
    campaign = freshCampaign(name);
    save();
    screen = 'world';
    cam = { x: 1600, y: 1000, zoom: snapZoom(fitPixelView(window.innerWidth, window.innerHeight, world.width, world.height).scale) };
  } else if (name === 'menu') screen = 'menu';
  else if (name === 'credits') screen = 'credits';
  else if (name === 'world') screen = 'world';
  else if (name === 'town') {
    if (battle && campaign) {
      campaign.gold = Math.floor(battle.gold);
      campaign.soldiers = battle.soldiers;
      if (battle.result === 'win' && !campaign.owned.includes(battleId)) campaign.owned.push(battleId);
      save();
    }
    screen = 'town';
  } else if (name === 'wave') battle?.callWave();
  else if (name === 'recruit' && battle && campaign) {
    if (battle.recruit()) campaign.soldiers = battle.soldiers;
  } else if (name === 'upgrade' && battle) battle.upgrade(selectedTower);
  else if (name === 'sell' && battle) {
    battle.sell(selectedTower);
    selectedTower = 0;
  } else if (name === 'priority' && battle) {
    const tower = battle.towers.find((item) => item.id === selectedTower);
    if (tower) tower.priority = tower.priority === 'first' ? 'strong' : tower.priority === 'strong' ? 'close' : 'first';
  }
  renderUi();
}

function startBattle(id: string): void {
  if (!campaign) return;
  const map = maps[id];
  battle = new Battle(map, campaign.faction, campaign.gold, campaign.soldiers);
  battleId = id;
  placing = null;
  selectedTower = 0;
  screen = 'battle';
  renderUi();
}

function worldClick(x: number, y: number): void {
  const wx = (x - window.innerWidth / 2) / cam.zoom + cam.x;
  const wy = (y - window.innerHeight / 2) / cam.zoom + cam.y;
  const town = world.towns.find((item) => Math.hypot(item.x - wx, item.y - wy) < 70);
  if (!town) return;
  if (town.locked || !townOpen(town.id)) return;
  townId = town.id;
  screen = 'town';
  renderUi();
}

function townClick(x: number, y: number): void {
  const town = towns[townId as keyof typeof towns];
  if (!town) return;
  const point = screenToMap(view, x, y);
  const sx = point.x;
  const sy = point.y;
  const spot = town.spots.find((item) => Math.hypot(item.x - sx, item.y - sy) < 48);
  if (spot) startBattle(spot.battle);
}

function battlePoint(x: number, y: number): { x: number; y: number } {
  return screenToMap(view, x, y);
}

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  if (screen === 'world') drag = { x: event.clientX, y: event.clientY, cx: cam.x, cy: cam.y };
  if (screen === 'battle' && battle) {
    const point = battlePoint(event.clientX, event.clientY);
    ghost = point;
    if (event.button === 2) {
      placing = null;
      return;
    }
    if (placing) {
      const check = placeCheck(battle.map, point.x, point.y, battle.towers);
      if (check.ok && battle.place(placing, point.x, point.y)) {
        audio.play('place');
        placing = null;
        if (campaign) campaign.soldiers = battle.soldiers;
      }
      renderUi();
      return;
    }
    const tower = battle.towers.find((item) => Math.hypot(item.x - point.x, item.y - point.y) < 28);
    selectedTower = tower?.id ?? 0;
    if (!tower) {
      battle.hero.x = point.x;
      battle.hero.y = point.y;
    }
    renderUi();
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (drag && screen === 'world') {
    cam.x = drag.cx - (event.clientX - drag.x) / cam.zoom;
    cam.y = drag.cy - (event.clientY - drag.y) / cam.zoom;
  }
  if (screen === 'battle') ghost = battlePoint(event.clientX, event.clientY);
});
canvas.addEventListener('pointerup', (event) => {
  if (screen === 'world' && drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) worldClick(event.clientX, event.clientY);
  if (screen === 'town') townClick(event.clientX, event.clientY);
  drag = null;
});
canvas.addEventListener('wheel', (event) => {
  if (screen !== 'world') return;
  event.preventDefault();
  cam.zoom = stepZoom(cam.zoom, event.deltaY > 0 ? -1 : 1);
}, { passive: false });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    placing = null;
    selectedTower = 0;
    renderUi();
  }
});
window.addEventListener('resize', resize);

function drawWorld(): void {
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  preparePixelContext(ctx);
  ctx.fillStyle = '#1d3a28';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.save();
  ctx.translate(Math.round(window.innerWidth / 2), Math.round(window.innerHeight / 2));
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
  if (!drawMap(ctx, world.background, world.width, world.height, artTime * 1000)) {
    ctx.fillStyle = '#2f5a38';
    ctx.fillRect(0, 0, world.width, world.height);
  }
  ctx.strokeStyle = '#c4a15a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(620, 1180);
  ctx.lineTo(1500, 980);
  ctx.lineTo(2480, 760);
  ctx.stroke();
  for (const town of world.towns) {
    const open = townOpen(town.id);
    ctx.fillStyle = town.id === 'bomboklat' ? '#8d3a32' : town.id === 'rizhon' ? '#2f5f9a' : '#6a5430';
    ctx.beginPath();
    ctx.arc(town.x, town.y, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3e6c8';
    ctx.font = '28px serif';
    ctx.textAlign = 'center';
    const townKey = town.id === 'telka' ? 'town.telkaBib' : town.id === 'batyah' ? 'town.batYah' : town.id === 'amsterdam' ? 'town.newAmsterdam' : (`town.${town.id}` as MsgKey);
    ctx.fillText(t(townKey), town.x, town.y + 78);
    if (!open || town.locked) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(t('menu.comingSoon'), town.x, town.y + 108);
    }
  }
  ctx.restore();
}

function drawTown(): void {
  const town = towns[townId as keyof typeof towns];
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  preparePixelContext(ctx);
  ctx.fillStyle = '#243828';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  if (!town) return;
  view = fitPixelView(window.innerWidth, window.innerHeight, town.width, town.height);
  applyPixelView(ctx, view, devicePixelRatio);
  if (!drawMap(ctx, town.background, town.width, town.height, artTime * 1000)) {
    ctx.fillStyle = '#2c4630';
    ctx.fillRect(0, 0, town.width, town.height);
  }
  for (const spot of town.spots) {
    const owned = campaign?.owned.includes(spot.battle);
    if (!drawSprite(ctx, `ui.spot.${spot.id}`, spot.x, spot.y, 1, artTime * 1000)) {
      ctx.fillStyle = owned ? '#d4b06a' : '#6d4a32';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!drawSprite(ctx, owned ? `banner.${campaign?.faction}` : 'banner.neutral', spot.x + 18, spot.y - 8, 1, artTime * 1000)) {
      ctx.fillStyle = '#f3e6c8';
      ctx.fillRect(spot.x + 16, spot.y - 28, 8, 18);
    }
    ctx.fillStyle = '#f6ead0';
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.fillText(spot.id, spot.x, spot.y + 48);
  }
}

function drawBattle(): void {
  if (!battle) return;
  const map = battle.map;
  const timeMs = artTime * 1000;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  preparePixelContext(ctx);
  ctx.fillStyle = '#1a1612';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  view = fitPixelView(window.innerWidth, window.innerHeight, map.width, map.height);
  applyPixelView(ctx, view, devicePixelRatio);
  const painted = drawMap(ctx, map.background, map.width, map.height, timeMs);
  if (!painted) {
    ctx.fillStyle = '#3d5a34';
    ctx.fillRect(0, 0, map.width, map.height);
    ctx.strokeStyle = '#c2a36a';
    ctx.lineWidth = map.roadWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    map.path.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point[0], point[1]);
      else ctx.lineTo(point[0], point[1]);
    });
    ctx.stroke();
  }
  drawLife(ctx, map, artTime);
  for (const tower of battle.towers) {
    const key = `tower.${battle.faction}.${tower.line}.${tower.level}`;
    if (!drawSprite(ctx, key, tower.x, tower.y, 1, timeMs)) {
      ctx.fillStyle = battle.faction === 'humans' ? '#3d6cb3' : '#a33b32';
      ctx.fillRect(tower.x - 16, tower.y - 22, 32, 36);
    }
    ctx.fillStyle = '#f3e6c8';
    ctx.fillRect(tower.x - 16, tower.y - 28, 32 * (tower.hp / tower.maxHp), 4);
  }
  for (const creep of battle.creeps) {
    const pos = pointOnPath(map.path, creep.dist);
    const foe = battle.faction === 'humans' ? 'orcs' : 'humans';
    if (!drawSprite(ctx, `unit.${foe}.${creep.kind}.walk`, pos.x, pos.y, 1, timeMs)) {
      ctx.fillStyle = creep.kind === 'boss' ? '#3a1020' : '#5a4030';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, creep.kind === 'boss' ? 16 : 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const heroKey = battle.faction === 'humans' ? 'hero.humans.kingpupsik.idle' : 'hero.orcs.zazibazazi.idle';
  if (!drawSprite(ctx, heroKey, battle.hero.x, battle.hero.y, 1, timeMs)) {
    ctx.fillStyle = '#f0d27a';
    ctx.beginPath();
    ctx.arc(battle.hero.x, battle.hero.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const shot of battle.shots) {
    ctx.strokeStyle = '#ffe7a0';
    ctx.beginPath();
    ctx.moveTo(shot.x, shot.y);
    ctx.lineTo(shot.tx, shot.ty);
    ctx.stroke();
  }
  if (placing) {
    const check = placeCheck(map, ghost.x, ghost.y, battle.towers);
    ctx.fillStyle = check.ok ? 'rgba(80,180,80,0.55)' : 'rgba(190,60,50,0.55)';
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  artTime = now / 1000;
  if (screen === 'battle' && battle) {
    battle.tick(dt);
    if (battle.result) {
      screen = 'result';
      audio.play(battle.result === 'win' ? 'victory' : 'defeat');
      renderUi();
    }
  }
  if (screen === 'world') drawWorld();
  else if (screen === 'town') drawTown();
  else if (screen === 'battle' || screen === 'result') drawBattle();
  else {
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.fillStyle = '#1a120e';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  }
  requestAnimationFrame(frame);
}

export function bootTd(): void {
  setLang(settings.lang);
  document.body.style.filter = `brightness(${settings.brightness})`;
  resize();
  cam.zoom = snapZoom(fitPixelView(window.innerWidth, window.innerHeight, world.width, world.height).scale);
  renderUi();
  void Promise.all([loadArt(), loadCredits()]).then(([, loaded]) => {
    credits = loaded;
    renderUi();
  });
  requestAnimationFrame(frame);
}
