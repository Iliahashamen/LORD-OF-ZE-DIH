import { loadSettings, storeSettings, type Settings } from '../save/storage';
import { getLang, setLang, t, type MsgKey } from '../i18n';
import { AudioEngine } from '../audio/engine';
import { drawMap, drawSprite, loadArt } from './art';
import { creditsHtml, loadCredits, type CreditsFile } from './credits';
import { drawBattleScene, finishFrame, paintGround, paintKeep, paintSpot, paintTree } from './scene';
import { Battle, towerCost, type Faction, type ItemId, type PowerId, type TowerLine } from './battle';
import { applyIncome, clearCampaign, equipItem, freshCampaign, grantDrop, homeTown, incomeRate, loadCampaign, recruitInTown, storeCampaign, type ConquestSave } from './campaign';
import { placeCheck, type BattleMap } from './path';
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
const HINTS: MsgKey[] = ['td.hint.1', 'td.hint.2', 'td.hint.3', 'td.hint.4'];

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
let targeting: PowerId | null = null;
let selectedTower = 0;
let ghost = { x: 0, y: 0 };
let cam = { x: 1600, y: 1000, zoom: 0.42 };
let drag: { x: number; y: number; cx: number; cy: number } | null = null;
const touches = new Map<number, { x: number; y: number }>();
let pinch = 0;
let last = performance.now();
let confirmNew = false;
let settingsOpen = false;
let hintStep = 0;
let dropNote = '';
let incomeNote = 0;
let credits: CreditsFile = { entries: [] };

function resize(): void {
  canvas.width = Math.floor(window.innerWidth * devicePixelRatio);
  canvas.height = Math.floor(window.innerHeight * devicePixelRatio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.imageSmoothingEnabled = false;
}

function save(): void {
  if (campaign) storeCampaign(campaign);
}

function townOpen(id: string): boolean {
  if (!campaign) return false;
  return id === homeTown(campaign.faction) || id === 'telka';
}

function collectIncome(): void {
  if (!campaign) return;
  incomeNote = applyIncome(campaign);
  save();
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

function hintHtml(): string {
  if (!campaign || campaign.hintsDone || screen === 'menu' || screen === 'faction' || screen === 'result') return '';
  const key = HINTS[Math.min(hintStep, HINTS.length - 1)];
  return `<div class="td-hint"><b>${t('hint.title')}</b><span>${t(key)}</span><button data-act="hint-next">${hintStep >= HINTS.length - 1 ? t('hint.done') : t('hint.next')}</button><button data-act="hint-skip">${t('hint.skip')}</button></div>`;
}

function renderUi(): void {
  const gold = campaign ? Math.floor(campaign.gold) : 0;
  const soldiers = campaign?.soldiers.filter((soldier) => soldier.alive).length ?? 0;
  if (screen === 'menu') {
    ui.innerHTML = `<div class="screen menu-screen"><div class="menu-card panel"><h1 class="title">${t('game.title')}</h1><div class="stack">${campaign ? `<button data-act="continue">${t('menu.continue')}</button><button class="ghost" data-act="new">${t('menu.newGame')}</button>` : `<button data-act="play">${t('menu.play')}</button>`}<button class="ghost" data-act="settings">${t('menu.settings')}</button><button class="ghost" data-act="credits">${t('menu.credits')}</button><button class="ghost" data-act="lang">${getLang() === 'en' ? 'RU' : 'EN'}</button></div></div></div>${settingsOpen ? settingsHtml() : ''}${confirmNew ? `<div class="screen dim"><div class="modal panel"><p>${t('menu.startOverBody')}</p><button data-act="confirm-new">${t('menu.confirm')}</button></div></div>` : ''}`;
  } else if (screen === 'credits') {
    ui.innerHTML = creditsHtml(credits, { title: t('credits.title'), lead: t('credits.lead'), empty: t('credits.empty'), back: t('menu.back') });
  } else if (screen === 'faction') {
    ui.innerHTML = `<div class="screen"><div class="menu-card panel"><h1 class="title">${t('setup.yourFaction')}</h1><div class="stack"><button data-act="humans">${t('faction.humans')}</button><button data-act="orcs">${t('faction.orcs')}</button><button class="ghost" disabled>${t('faction.aliens')}</button><button class="ghost" disabled>${t('faction.cyborgs')}</button></div></div></div>`;
  } else if (screen === 'world' || screen === 'town') {
    const bag = campaign?.bag.map((item) => `<button data-equip="${item}">${t(`td.item.${item}` as MsgKey)}</button>`).join('') ?? '';
    const worn = campaign?.equipped.map((item) => t(`td.item.${item}` as MsgKey)).join(', ') || '—';
    ui.innerHTML = `<div class="td-bar"><b>${campaign?.faction === 'humans' ? t('town.rizhon') : t('town.bomboklat')}</b><span>${t('hud.gold')} ${gold}</span><span>${t('td.soldiers')} ${soldiers}</span><span>${t('hud.gems')} ${campaign?.gems ?? 0}</span><span>${t('td.income')} ${campaign ? incomeRate(campaign).toFixed(1) : '0'}</span><button data-act="menu">${t('hud.menu')}</button></div>
      ${screen === 'town' ? `<button class="td-back" data-act="world">${t('menu.back')}</button><div class="td-town"><button data-act="town-recruit">${t('td.recruit')}</button><span>${t('td.items')}: ${worn}</span>${bag}</div>` : ''}
      ${incomeNote >= 1 ? `<div class="toast">${t('td.income')} +${Math.floor(incomeNote)}</div>` : ''}
      ${hintHtml()}`;
  } else if (screen === 'battle' && battle) {
    const lines: TowerLine[] = ['ranged', 'barracks', 'magic', 'artillery'];
    const preview = waveSummary(battle.preview());
    ui.innerHTML = `<div class="td-bar"><span>${t('hud.gold')} ${Math.floor(battle.gold)}</span><span>${t('td.lives')} ${battle.lives}</span><span>${t('td.wave')} ${battle.wave}/${battle.map.waves}</span><span>${t('td.soldiers')} ${battle.freeSoldiers().length}</span><span>${t('hud.gems')} ${battle.gems}</span><button data-act="wave">${t('td.callWave')}</button><button data-act="recruit">${t('td.recruit')}</button></div>
      <div class="td-preview">${t('td.nextWave')}: ${preview || '—'}</div>
      <div class="td-dock">${lines.map((line) => `<button data-tower="${line}" title="${t(`td.tip.${line}` as MsgKey)}">${t(`td.tower.${battle!.faction}.${line}` as MsgKey)}<small>${towerCost(line)}</small></button>`).join('')}<button data-act="ability" title="${t('td.tip.ability')}">${t('td.ability')}</button><button data-act="rain" title="${t('td.tip.rain')}">${t('td.rain')}</button><button data-act="reinforce" title="${t('td.tip.reinforce')}">${t('td.reinforce')}</button></div>
      ${selectedTower ? `<div class="td-ring"><button data-act="upgrade">${t('td.upgrade')}</button><button data-act="sell">${t('td.sell')}</button><button data-act="priority">${t('td.priority')}</button></div>` : ''}
      ${hintHtml()}`;
  } else if (screen === 'result' && battle) {
    const stars = battle.result === 'win' ? (battle.lives >= 18 ? 3 : battle.lives >= 10 ? 2 : 1) : 0;
    ui.innerHTML = `<div class="screen"><div class="menu-card panel td-result"><div class="result-ring ${battle.result === 'win' ? '' : 'lose'}"><div class="result-word">${battle.result === 'win' ? t('end.victorious') : t('end.defeated')}</div></div><p>${battle.result === 'win' ? t('td.announceWin') : t('td.announceLose')}</p><p>${t('td.lives')} ${battle.lives} · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p>${dropNote ? `<p>${dropNote}</p>` : ''}<button data-act="town">${t('menu.back')}</button></div></div>`;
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
    targeting = null;
    selectedTower = 0;
    audio.play('click');
  }));
  ui.querySelectorAll<HTMLElement>('[data-equip]').forEach((el) => el.addEventListener('click', () => {
    if (campaign && equipItem(campaign, el.dataset.equip as ItemId)) save();
    renderUi();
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
  } else if (name === 'continue') {
    collectIncome();
    screen = 'world';
  } else if (name === 'settings') settingsOpen = true;
  else if (name === 'credits') screen = 'credits';
  else if (name === 'close-settings') settingsOpen = false;
  else if (name === 'lang') {
    settings = { ...settings, lang: getLang() === 'en' ? 'ru' : 'en' };
    setLang(settings.lang);
    storeSettings(settings);
  } else if (name === 'humans' || name === 'orcs') {
    campaign = freshCampaign(name);
    hintStep = 0;
    save();
    screen = 'world';
    cam = { x: 1600, y: 1000, zoom: 0.42 };
  } else if (name === 'menu') {
    collectIncome();
    screen = 'menu';
  } else if (name === 'world') screen = 'world';
  else if (name === 'town') {
    settleBattle();
    screen = 'town';
  } else if (name === 'wave') battle?.callWave();
  else if (name === 'recruit' && battle && campaign) {
    if (battle.recruit()) {
      campaign.soldiers = battle.soldiers;
      audio.play('train');
    }
  } else if (name === 'town-recruit' && campaign) {
    if (recruitInTown(campaign)) {
      save();
      audio.play('train');
    }
  } else if (name === 'upgrade' && battle) battle.upgrade(selectedTower);
  else if (name === 'sell' && battle) {
    battle.sell(selectedTower);
    selectedTower = 0;
  } else if (name === 'priority' && battle) {
    const tower = battle.towers.find((item) => item.id === selectedTower);
    if (tower) tower.priority = tower.priority === 'first' ? 'strong' : tower.priority === 'strong' ? 'close' : 'first';
  } else if (name === 'ability') battle?.castAbility();
  else if (name === 'rain' || name === 'reinforce') targeting = name;
  else if (name === 'hint-next' && campaign) {
    hintStep += 1;
    if (hintStep >= HINTS.length) campaign.hintsDone = true;
    save();
  } else if (name === 'hint-skip' && campaign) {
    campaign.hintsDone = true;
    save();
  }
  renderUi();
}

function settleBattle(): void {
  if (!battle || !campaign) return;
  campaign.gold = Math.floor(battle.gold);
  campaign.gems = battle.gems;
  campaign.soldiers = battle.soldiers.filter((soldier) => soldier.alive);
  if (campaign.soldiers.length === 0) campaign.soldiers = [{ id: 1, rank: 1, alive: true }];
  if (battle.result === 'win' && !campaign.owned.includes(battleId)) campaign.owned.push(battleId);
  const drop = grantDrop(campaign, battle.result === 'win');
  dropNote = drop ? t(`td.item.${drop}` as MsgKey) : '';
  if (battle.result === 'lose' && campaign.equipped.length && Math.random() < 0.4) {
    const lost = campaign.equipped.pop()!;
    dropNote = t(`td.item.${lost}` as MsgKey);
  }
  save();
}

function startBattle(id: string): void {
  if (!campaign) return;
  const map = maps[id];
  battle = new Battle(map, campaign.faction, campaign.gold, campaign.gems, campaign.soldiers, campaign.equipped);
  battleId = id;
  placing = null;
  targeting = null;
  selectedTower = 0;
  dropNote = '';
  screen = 'battle';
  audio.play('alert');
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
  const sx = (x / window.innerWidth) * town.width;
  const sy = (y / window.innerHeight) * town.height;
  const spot = town.spots.find((item) => Math.hypot(item.x - sx, item.y - sy) < 48);
  if (spot) startBattle(spot.battle);
}

function battlePoint(x: number, y: number): { x: number; y: number } {
  const map = battle!.map;
  return { x: (x / window.innerWidth) * map.width, y: (y / window.innerHeight) * map.height };
}

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pinch = Math.hypot(a.x - b.x, a.y - b.y);
  }
  if (screen === 'world') drag = { x: event.clientX, y: event.clientY, cx: cam.x, cy: cam.y };
  if (screen === 'battle' && battle) {
    const point = battlePoint(event.clientX, event.clientY);
    ghost = point;
    if (event.button === 2) {
      placing = null;
      targeting = null;
      return;
    }
    if (targeting) {
      if (battle.castPower(targeting, point.x, point.y) && campaign) campaign.gems = battle.gems;
      targeting = null;
      renderUi();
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
    if (tower?.line === 'barracks' && event.shiftKey) battle.setRally(tower.id, point.x, point.y);
    else if (!tower) battle.moveHero(point.x, point.y);
    renderUi();
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (touches.has(event.pointerId)) touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (screen === 'world' && touches.size === 2) {
    const [a, b] = [...touches.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch > 0) cam.zoom = Math.max(0.28, Math.min(1.1, cam.zoom * (dist / pinch)));
    pinch = dist;
    return;
  }
  if (drag && screen === 'world') {
    cam.x = drag.cx - (event.clientX - drag.x) / cam.zoom;
    cam.y = drag.cy - (event.clientY - drag.y) / cam.zoom;
  }
  if (screen === 'battle') ghost = battlePoint(event.clientX, event.clientY);
});
canvas.addEventListener('pointerup', (event) => {
  touches.delete(event.pointerId);
  pinch = 0;
  if (screen === 'world' && drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) worldClick(event.clientX, event.clientY);
  else if (screen === 'town') townClick(event.clientX, event.clientY);
  drag = null;
});
canvas.addEventListener('wheel', (event) => {
  if (screen !== 'world') return;
  event.preventDefault();
  cam.zoom = Math.max(0.28, Math.min(1.1, cam.zoom * (event.deltaY > 0 ? 0.92 : 1.08)));
}, { passive: false });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    placing = null;
    targeting = null;
    selectedTower = 0;
    renderUi();
  }
  if (screen === 'battle' && battle && event.key === '1') targeting = 'rain';
  if (screen === 'battle' && battle && event.key === '2') targeting = 'reinforce';
  if (screen === 'battle' && event.key.toLowerCase() === 'q') battle?.castAbility();
});
window.addEventListener('resize', resize);

function waveSummary(plan: string[]): string {
  if (!plan.length) return '—';
  const counts = new Map<string, number>();
  for (const kind of plan) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts.entries()].map(([kind, count]) => `${count} ${t(`td.kind.${kind}` as MsgKey)}`).join(' · ');
}

function townLabel(id: string): string {
  const townKey = id === 'telka' ? 'town.telkaBib' : id === 'batyah' ? 'town.batYah' : id === 'amsterdam' ? 'town.newAmsterdam' : (`town.${id}` as MsgKey);
  return t(townKey);
}

function drawWorld(time: number): void {
  ctx.fillStyle = '#1d3a28';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.save();
  ctx.translate(window.innerWidth / 2, window.innerHeight / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  if (!drawMap(ctx, 'map.world.bg', world.width, world.height)) paintGround(ctx, world.width, world.height, 3);
  ctx.strokeStyle = '#c4a15a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(620, 1180);
  ctx.lineTo(1500, 980);
  ctx.lineTo(2480, 760);
  ctx.stroke();
  for (const spot of [[400, 900], [1100, 700], [1800, 1200], [2300, 500], [800, 1500], [2700, 1100]] as const) {
    paintTree(ctx, spot[0], spot[1], 1.6, time);
  }
  for (const town of world.towns) {
    const open = townOpen(town.id);
    const owned = campaign?.owned.some((id) => id.startsWith(town.id === 'telka' ? 'telka-' : `${town.id}-`));
    const color = owned ? '#c4a15a' : town.id === 'bomboklat' ? '#8d3a32' : town.id === 'rizhon' ? '#2f5f9a' : '#6a5430';
    if (!drawSprite(ctx, `banner.${owned ? campaign?.faction : 'neutral'}`, town.x, town.y - 28, 1, time)) paintKeep(ctx, town.x, town.y, color);
    else paintKeep(ctx, town.x, town.y, color);
    ctx.fillStyle = '#f3e6c8';
    ctx.font = '28px serif';
    ctx.textAlign = 'center';
    ctx.fillText(townLabel(town.id), town.x, town.y + 78);
    if (!open || town.locked) {
      ctx.fillStyle = '#f3e6c8';
      ctx.fillText(t('menu.comingSoon'), town.x, town.y + 108);
    }
  }
  ctx.restore();
  finishFrame(ctx, window.innerWidth, window.innerHeight);
}

function drawTown(time: number): void {
  const town = towns[townId as keyof typeof towns];
  ctx.fillStyle = '#243828';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  if (!town) return;
  if (!drawMap(ctx, town.background, window.innerWidth, window.innerHeight)) paintGround(ctx, window.innerWidth, window.innerHeight, town.id.length);
  paintTree(ctx, window.innerWidth * 0.08, window.innerHeight * 0.8, 1.5, time);
  paintTree(ctx, window.innerWidth * 0.92, window.innerHeight * 0.7, 1.7, time);
  for (const spot of town.spots) {
    const x = (spot.x / town.width) * window.innerWidth;
    const y = (spot.y / town.height) * window.innerHeight;
    const owned = !!campaign?.owned.includes(spot.battle);
    if (!drawSprite(ctx, `ui.spot.${spot.id}`, x, y, 1, time)) paintSpot(ctx, x, y, spot.id, owned);
    ctx.fillStyle = '#f6ead0';
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.fillText(spot.id, x, y + 48);
  }
  finishFrame(ctx, window.innerWidth, window.innerHeight);
}

function drawBattle(time: number): void {
  if (!battle) return;
  const shake = battle.shake > 0 ? (Math.random() - 0.5) * 8 : 0;
  ctx.save();
  ctx.translate(shake, shake);
  drawBattleScene(ctx, battle, window.innerWidth, window.innerHeight, time, ghost, placing, !!targeting);
  ctx.restore();
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (screen === 'battle' && battle) {
    const wave = battle.wave;
    battle.tick(dt);
    if (battle.wave !== wave) renderUi();
    if (battle.result) {
      screen = 'result';
      audio.play(battle.result === 'win' ? 'victory' : 'defeat');
      renderUi();
    }
  }
  const time = now / 1000;
  if (screen === 'world') drawWorld(time);
  else if (screen === 'town') drawTown(time);
  else if (screen === 'battle' || screen === 'result') drawBattle(time);
  else {
    ctx.fillStyle = '#1a120e';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  }
  requestAnimationFrame(frame);
}

export function bootTd(): void {
  setLang(settings.lang);
  document.body.style.filter = `brightness(${settings.brightness})`;
  resize();
  renderUi();
  void loadArt().then(() => renderUi());
  void loadCredits().then((loaded) => {
    credits = loaded;
    if (screen === 'credits') renderUi();
  });
  requestAnimationFrame(frame);
}
