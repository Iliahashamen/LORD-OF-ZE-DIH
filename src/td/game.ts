import '../ui/koh-menu.css';
import { loadSettings, storeSettings, type Settings } from '../save/storage';
import { getLang, setLang, t, type MsgKey } from '../i18n';
import { AudioEngine } from '../audio/engine';
import { paintUi, watchUi } from '../ui/nine';
import { drawFittedText } from '../ui/fit-text';
import { applyUiTheme } from '../ui/theme';
import { drawMap, drawSprite, loadArt } from './art';
import { biomeForTown, drawBattleScene, drawOverview, finishFrame, paintGround, paintKeep, paintSpot, paintTree, paintWorldFallback } from './scene';
import { Battle, towerCost, type Faction, type ItemId, type PowerId, type TowerLine } from './battle';
import { applyIncome, battleTier, clearCampaign, comebackGold, equipItem, freshCampaign, grantDrop, incomeRate, loadCampaign, recruitInTown, spotUnlocked, storeCampaign, townUnlocked, type ConquestSave } from './campaign';
import { clearCampaign as clearRizhonCampaign, loadCampaign as loadRizhonCampaign } from '../campaign/save';
import { distanceToPath, placeCheck, type BattleMap } from './path';
import { drawTilemap, drawTilemapWorld, rectsFromTilemap, roadFromTilemap, tilemapSize } from './tilemap';
import { snapCamera, stepZoom, tweenZoom } from '../render/projection';
import { fitPlayfield, viewPoint } from './view';
import world from './world.json';
import rizhonTown from './towns/rizhon.json';
import telkaTown from './towns/telka.json';
import bomboklatTown from './towns/bomboklat.json';
import rizhonFarms from './levels/rizhon-farms.json';
import rizhonMarket from './levels/rizhon-market.json';
import rizhonBarracks from './levels/rizhon-barracks.json';
import rizhonHall from './levels/rizhon-hall.json';
import telkaFarms from './levels/telka-farms.json';
import telkaMarket from './levels/telka-market.json';
import telkaBarracks from './levels/telka-barracks.json';
import telkaHall from './levels/telka-hall.json';
import bomboklatGate from './levels/bomboklat-gate.json';
import bomboklatMarket from './levels/bomboklat-market.json';
import bomboklatCastle from './levels/bomboklat-castle.json';

const maps: Record<string, BattleMap> = {
  'rizhon-farms': rizhonFarms as BattleMap,
  'rizhon-market': rizhonMarket as BattleMap,
  'rizhon-barracks': rizhonBarracks as BattleMap,
  'rizhon-hall': rizhonHall as BattleMap,
  'telka-farms': telkaFarms as BattleMap,
  'telka-market': telkaMarket as BattleMap,
  'telka-barracks': telkaBarracks as BattleMap,
  'telka-hall': telkaHall as BattleMap,
  'bomboklat-gate': bomboklatGate as BattleMap,
  'bomboklat-market': bomboklatMarket as BattleMap,
  'bomboklat-castle': bomboklatCastle as BattleMap,
};

const towns = { rizhon: rizhonTown, telka: telkaTown, bomboklat: bomboklatTown };
let battleSettled = false;

type Screen = 'menu' | 'faction' | 'world' | 'town' | 'loadout' | 'battle' | 'result';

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
let loadout: ItemId[] = [];
let difficulty: 'easy' | 'normal' = 'normal';
let placing: TowerLine | null = null;
let targeting: PowerId | null = null;
let selectedTower = 0;
let ghost = { x: 0, y: 0 };
let cam = { x: 1600, y: 280, zoom: 0.72 };
let zoomGoal = 0.72;
let panVel = { x: 0, y: 0 };
let drag: { x: number; y: number; cx: number; cy: number } | null = null;
const touches = new Map<number, { x: number; y: number }>();
let pinch = 0;
let last = performance.now();
let confirmNew = false;
let settingsOpen = false;
let hintStep = 0;
let dropNote = '';
let incomeNote = 0;
let townZoom = 1;
let townZoomGoal = 1;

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
  return townUnlocked(campaign, id);
}

function collectIncome(): void {
  if (!campaign) return;
  incomeNote = applyIncome(campaign);
  save();
}

function uiIcon(name: string): string {
  return `<img class="ui-icon" src="./assets/ui/${name}.png" alt="" />`;
}

function soldierIcon(faction: 'humans' | 'orcs' | undefined): string {
  return uiIcon(faction === 'orcs' ? 'icon-soldier-orcs' : 'icon-soldier-humans');
}

function ribbon(text: string, tone = ''): string {
  return `<div class="ui-ribbon ${tone}"><span class="title">${text}</span></div>`;
}

function settingsHtml(): string {
  return `<div class="screen dim koh-menu"><div class="koh-card koh-parchment"><div class="koh-stack">
    <h1 class="koh-title">${t('settings.title')}</h1>
    <label>${t('settings.music')} <input data-set="music" type="range" min="0" max="1" step="0.05" value="${settings.music}" /></label>
    <label>${t('settings.sfx')} <input data-set="sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfx}" /></label>
    <label>${t('settings.brightness')} <input data-set="brightness" type="range" min="0.6" max="1.3" step="0.05" value="${settings.brightness}" /></label>
    <label>${t('settings.mute')} <input data-set="mute" type="checkbox" ${settings.mute ? 'checked' : ''} /></label>
    <button data-act="close-settings">${t('settings.cancel')}</button>
  </div></div></div>`;
}

function currentHint(): MsgKey | null {
  if (!campaign || campaign.hintsDone) return null;
  if (screen === 'world') return 'td.hint.world';
  if (screen === 'town') return 'td.hint.town';
  if (screen === 'loadout') return 'td.hint.loadout';
  if (screen === 'battle' && battle) {
    if (battle.towers.length === 0) return 'td.hint.place';
    if (battle.wave === 0) return 'td.hint.wave';
    return 'td.hint.hold';
  }
  return null;
}

function hintHtml(): string {
  const key = currentHint();
  if (!key) return '';
  const where = screen === 'battle' && battle
    ? (battle.towers.length === 0 ? 'place' : battle.wave === 0 ? 'wave' : 'hold')
    : screen;
  return `<div class="td-hint td-hint-${where}">${uiIcon('icon-info')}<span>${t(key)}</span><button class="td-icon" data-act="hint-skip" data-tip="${t('hint.skip')}" aria-label="${t('hint.skip')}">X</button></div>`;
}

function roadsideSpot(map: BattleMap, towers: { x: number; y: number }[]): { x: number; y: number } | null {
  let fallback: { x: number; y: number } | null = null;
  let best: { x: number; y: number } | null = null;
  let bestDist = -1;
  for (let y = 48; y < map.height - 48; y += 16) {
    for (let x = 48; x < map.width - 48; x += 16) {
      if (!placeCheck(map, x, y, towers).ok) continue;
      const spot = { x, y };
      if (!fallback) fallback = spot;
      if (y < 300 || y > 680 || x < 200 || x > 1400) continue;
      const dist = distanceToPath(map.path, x, y);
      if (dist > bestDist) {
        bestDist = dist;
        best = spot;
      }
    }
  }
  return best ?? fallback;
}

function bindTips(): void {
  ui.querySelectorAll<HTMLElement>('[data-tip]').forEach((el) => {
    el.addEventListener('pointerenter', (event) => showTip(el.dataset.tip ?? '', event.clientX, event.clientY));
    el.addEventListener('pointermove', (event) => showTip(el.dataset.tip ?? '', event.clientX, event.clientY));
    el.addEventListener('pointerleave', hideTip);
  });
}

function showTip(text: string, x: number, y: number): void {
  if (!text) return;
  let tip = document.querySelector<HTMLDivElement>('.ui-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'ui-tip';
    ui.appendChild(tip);
  }
  tip.textContent = text;
  tip.style.left = `${Math.min(window.innerWidth - tip.offsetWidth - 8, x + 18)}px`;
  tip.style.top = `${Math.min(window.innerHeight - tip.offsetHeight - 8, y + 18)}px`;
}

function hideTip(): void {
  document.querySelector('.ui-tip')?.remove();
}

function renderUi(): void {
  const gold = campaign ? Math.floor(campaign.gold) : 0;
  const soldiers = campaign?.soldiers.filter((soldier) => soldier.alive).length ?? 0;
  if (screen === 'menu') {
    const saved = campaign || loadRizhonCampaign();
    ui.innerHTML = settingsOpen ? settingsHtml() : `<div class="screen menu-screen koh-menu"><div class="koh-card"><h1 class="koh-title">${t('game.title')}</h1><p class="koh-sub">${t('town.rizhon')}</p><div class="koh-stack">${saved ? `<button data-act="continue">${t('menu.continue')}</button><div class="koh-row"><button class="ghost" data-act="new">${t('menu.newGame')}</button><button class="ghost" data-act="settings">${t('menu.settings')}</button><button class="ghost" data-act="lang">${getLang() === 'en' ? 'RU' : 'EN'}</button></div>` : `<button data-act="play">${t('menu.play')}</button><button class="ghost" data-act="settings">${t('menu.settings')}</button><button class="ghost" data-act="lang">${getLang() === 'en' ? 'RU' : 'EN'}</button>`}</div></div></div>${confirmNew ? `<div class="screen dim koh-menu"><div class="koh-card"><p>${t('menu.startOverBody')}</p><button data-act="confirm-new">${t('menu.confirm')}</button></div></div>` : ''}`;
  } else if (screen === 'faction') {
    ui.innerHTML = `<div class="screen koh-menu"><div class="koh-card faction-card"><h1 class="koh-title">${t('setup.yourFaction')}</h1><div class="koh-stack"><button data-act="humans">${t('faction.humans')}</button><button data-act="orcs">${t('faction.orcs')}</button><button data-act="easy">${t('setup.easy')}</button><button data-act="normal">${t('setup.normal')}</button><button class="ghost" disabled>${t('faction.aliens')}</button><button class="ghost" disabled>${t('faction.cyborgs')}</button></div></div></div>`;
  } else if (screen === 'world' || screen === 'town') {
    const bag = campaign?.bag.map((item) => `<button data-equip="${item}">${t(`td.item.${item}` as MsgKey)}</button>`).join('') ?? '';
    const worn = campaign?.equipped.map((item) => t(`td.item.${item}` as MsgKey)).join(', ') || '—';
    ui.innerHTML = `<div class="td-bar"><div class="td-stats"><b>${screen === 'town' ? townLabel(townId) : campaign?.faction === 'humans' ? t('town.rizhon') : t('town.bomboklat')}</b><span class="td-stat td-gold" data-tip="${t('hud.gold')}">${uiIcon('icon-gold')}<b>${gold}</b></span><span class="td-stat" data-tip="${t('td.soldiers')}">${soldierIcon(campaign?.faction)}<b>${soldiers}</b></span><span class="td-stat td-gems" data-tip="${t('hud.gems')}">${uiIcon('icon-gem')}<b>${campaign?.gems ?? 0}</b></span><span class="td-stat" data-tip="${t('td.income')}">${uiIcon('icon-wood')}<b>${campaign ? incomeRate(campaign).toFixed(1) : '0'}</b></span></div><button class="td-icon" data-act="menu" data-tip="${t('hud.menu')}" aria-label="${t('hud.menu')}">${uiIcon('icon-gear')}</button></div>
      ${screen === 'town' ? `<button class="td-back" data-act="world">${t('menu.back')}</button><div class="td-town"><button class="td-icon" data-act="town-recruit" data-tip="${t('td.recruit')}" aria-label="${t('td.recruit')}">${soldierIcon(campaign?.faction)}</button><span>${t('td.items')}: ${worn}</span>${bag}</div>` : ''}
      ${incomeNote >= 1 ? `<div class="toast">${t('td.income')} +${Math.floor(incomeNote)}</div>` : ''}
      ${hintHtml()}`;
  } else if (screen === 'loadout' && campaign) {
    const pool = [...campaign.equipped, ...campaign.bag];
    ui.innerHTML = `<div class="screen"><div class="menu-card panel td-loadout">${ribbon(t('td.loadout'), 'gold')}<p>${campaign.faction === 'humans' ? 'King Pupsik' : 'Zazibazazi'}</p><div class="stack">${pool.map((item) => `<button data-load="${item}">${loadout.includes(item) ? '+ ' : ''}${t(`td.item.${item}` as MsgKey)}</button>`).join('') || `<p>${t('td.noItems')}</p>`}</div><button data-act="fight">${t('td.fight')}</button><button class="ghost" data-act="town-back">${t('menu.back')}</button></div>${hintHtml()}</div>`;
  } else if (screen === 'battle' && battle) {
    const lines: TowerLine[] = ['ranged', 'barracks', 'magic', 'artillery'];
    const preview = waveSummary(battle.preview());
    const waveReady = battle.between > 0 && battle.wave < battle.map.waves;
    const faction = battle.faction;
    ui.innerHTML = `<div class="td-bar"><div class="td-stats"><span class="td-stat td-gold" data-tip="${t('hud.gold')}">${uiIcon('icon-gold')}<b>${Math.floor(battle.gold)}</b></span><span class="td-stat" data-tip="${t('td.lives')}">${uiIcon('icon-shield')}<b>${battle.lives}</b></span><span class="td-stat" data-tip="${t('td.wave')}">${uiIcon('icon-sword')}<b>${battle.wave}/${battle.map.waves}</b></span><span class="td-stat" data-tip="${t('td.soldiers')}">${soldierIcon(battle.faction)}<b>${battle.freeSoldiers().length}</b></span><span class="td-stat td-gems" data-tip="${t('hud.gems')}">${uiIcon('icon-gem')}<b>${battle.gems}</b></span></div><button class="td-icon ${waveReady ? 'td-call' : ''}" data-act="wave" data-tip="${t('td.callWave')}" aria-label="${t('td.callWave')}">${uiIcon('icon-sword')}</button><button class="td-icon" data-act="recruit" data-tip="${t('td.recruit')}" aria-label="${t('td.recruit')}">${soldierIcon(battle.faction)}</button></div>
      <div class="td-preview">${t('td.nextWave')}: ${preview || '—'}</div>
      <div class="td-dock">${lines.map((line) => `<button class="${battle!.towers.length === 0 && line === 'ranged' ? 'td-pick' : ''}" data-tower="${line}" data-tip="${t(`td.tip.${line}` as MsgKey)}"><span class="td-slot"><img src="./assets/ui/tower-${faction}-${line}-card.png" alt="" /></span><span class="td-cost">${towerCost(line)}</span></button>`).join('')}<button data-act="ability" data-tip="${t('td.tip.ability')}"><span class="td-slot"><img src="./assets/ui/icon-sword.png" alt="" /></span></button><button data-act="rain" data-tip="${t('td.tip.rain')}"><span class="td-slot"><img src="./assets/ui/icon-gem.png" alt="" /></span></button><button data-act="reinforce" data-tip="${t('td.tip.reinforce')}"><span class="td-slot"><img src="./assets/ui/icon-soldier-${faction}.png" alt="" /></span></button></div>
      ${selectedTower ? `<div class="td-ring"><button data-act="upgrade">${t('td.upgrade')}</button><button data-act="sell">${t('td.sell')}</button><button data-act="priority">${t('td.priority')}</button></div>` : ''}
      ${hintHtml()}`;
  } else if (screen === 'result' && battle) {
    const stars = battle.result === 'win' ? (battle.lives >= 18 ? 3 : battle.lives >= 10 ? 2 : 1) : 0;
    const soldiers = battle.soldiers.filter((soldier) => soldier.alive).length;
    const win = battle.result === 'win';
    ui.innerHTML = `<div class="screen koh-menu"><div class="koh-card koh-result"><h1 class="koh-title">${win ? t('end.victorious') : t('end.defeated')}</h1><p>${win ? t('td.announceWin') : t('td.announceLose')}</p><p>${t('td.lives')} ${battle.lives} · ${stars}/3</p><p>${t('hud.gold')} ${Math.floor(battle.gold)} · ${t('hud.gems')} ${battle.gems} · ${t('td.soldiers')} ${soldiers}</p>${dropNote ? `<p>${dropNote}</p>` : ''}<button data-act="town">${t('td.toTown')}</button></div></div>`;
  }
  bindTips();
  paintUi(ui);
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
  ui.querySelectorAll<HTMLElement>('[data-load]').forEach((el) => el.addEventListener('click', () => {
    const item = el.dataset.load as ItemId;
    if (loadout.includes(item)) loadout = loadout.filter((entry) => entry !== item);
    else if (loadout.length < 2) loadout = [...loadout, item];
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
    clearRizhonCampaign();
    campaign = null;
    confirmNew = false;
    screen = 'faction';
  } else if (name === 'continue') {
    const rizhon = loadRizhonCampaign();
    if (rizhon && !campaign) {
      campaign = freshCampaign(rizhon.faction);
      save();
    }
    if (campaign || rizhon) {
      openRizhonCampaign();
      return;
    }
    collectIncome();
    fitWorldCamera();
    screen = 'world';
  } else if (name === 'settings') settingsOpen = true;
  else if (name === 'close-settings') settingsOpen = false;
  else if (name === 'lang') {
    settings = { ...settings, lang: getLang() === 'en' ? 'ru' : 'en' };
    setLang(settings.lang);
    storeSettings(settings);
  } else if (name === 'easy' || name === 'normal') difficulty = name;
  else if (name === 'humans' || name === 'orcs') {
    campaign = freshCampaign(name);
    campaign.difficulty = difficulty;
    hintStep = 0;
    save();
    openRizhonCampaign();
    return;
  } else if (name === 'menu') {
    collectIncome();
    screen = 'menu';
  } else if (name === 'world') screen = 'world';
  else if (name === 'town-back') screen = 'town';
  else if (name === 'fight') startBattle(battleId);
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
  else if (name === 'hint-skip' && campaign) {
    campaign.hintsDone = true;
    save();
  }
  renderUi();
}

function settleBattle(): void {
  if (!battle || !campaign || battleSettled) return;
  battleSettled = true;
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
  if (battle.result === 'lose') comebackGold(campaign);
  save();
}

function openLoadout(id: string): void {
  if (!campaign) return;
  battleId = id;
  loadout = campaign.equipped.slice(0, 2);
  screen = 'loadout';
  renderUi();
}

function applyTilemapLogic(map: BattleMap): void {
  const size = tilemapSize(map.background);
  if (size) {
    map.width = size.width;
    map.height = size.height;
  }
  const road = roadFromTilemap(map.background);
  if (road && road.length > 1) {
    map.path = road;
    map.entrance = { x: road[0][0], y: road[0][1] };
    const end = road[road.length - 1];
    map.exit = { x: end[0], y: end[1] };
  }
  const blocked = rectsFromTilemap(map.background, 'nobuild');
  if (blocked.length) map.noBuild = blocked;
  const water = rectsFromTilemap(map.background, 'water');
  if (water.length) map.water = water;
}

function startBattle(id: string): void {
  if (!campaign) return;
  const map = maps[id];
  applyTilemapLogic(map);
  campaign.equipped = loadout.slice(0, 2);
  campaign.bag = [...campaign.equipped, ...campaign.bag].filter((item, index, all) => all.indexOf(item) === index && !campaign!.equipped.includes(item));
  battle = new Battle(map, campaign.faction, campaign.gold, campaign.gems, campaign.soldiers, campaign.equipped, battleTier(id), campaign.difficulty);
  battleSettled = false;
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
  const wx = (x - window.innerWidth / 2) / viewZoom() + cam.x;
  const wy = (y - window.innerHeight / 2) / viewZoom() + cam.y;
  const town = world.towns.find((item) => Math.hypot(item.x - wx, item.y - wy) < 70);
  if (!town) return;
  if (town.locked || !townOpen(town.id)) return;
  townId = town.id;
  if (town.id === 'rizhon') {
    openRizhonCampaign();
    return;
  }
  screen = 'town';
  renderUi();
}

function openRizhonCampaign(): void {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('campaign', '1');
  url.searchParams.set('town', '1');
  const rizhon = loadRizhonCampaign();
  const faction = rizhon?.faction ?? campaign?.faction;
  if (faction) url.searchParams.set('faction', faction);
  const fast = new URLSearchParams(location.search).get('fast');
  const qa = new URLSearchParams(location.search).get('qa');
  if (fast) url.searchParams.set('fast', fast);
  if (qa) url.searchParams.set('qa', qa);
  location.assign(url.toString());
}

function townView(town: { width: number; height: number }) {
  return fitPlayfield(town.width, town.height, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, 56, 72);
}

function townClick(x: number, y: number): void {
  const town = towns[townId as keyof typeof towns];
  if (!town) return;
  const zx = (x - window.innerWidth / 2) / townZoom + window.innerWidth / 2;
  const zy = (y - window.innerHeight / 2) / townZoom + window.innerHeight / 2;
  const point = viewPoint(townView(town), zx, zy);
  const spot = town.spots.find((item) => Math.hypot(item.x - point.x, item.y - point.y) < 48);
  if (spot && campaign && spotUnlocked(campaign, town.id, spot.battle)) openLoadout(spot.battle);
}

function battleView(map: { width: number; height: number }) {
  return fitPlayfield(map.width, map.height, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, 56, 78);
}

function battlePoint(x: number, y: number): { x: number; y: number } {
  return viewPoint(battleView(battle!.map), x, y);
}

function fitWorldCamera(): void {
  cam.x = world.width / 2;
  cam.y = world.height / 2;
  const zoom = Math.min(window.innerWidth / world.width, Math.max(1, window.innerHeight - 120) / world.height);
  cam.zoom = zoom;
  zoomGoal = zoom;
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
    if (pinch > 0) {
      const fit = Math.min(window.innerWidth / world.width, window.innerHeight / world.height);
      zoomGoal = Math.max(fit, Math.min(3, zoomGoal * (dist / pinch)));
      if (zoomGoal >= 1) zoomGoal = Math.round(zoomGoal);
    }
    pinch = dist;
    return;
  }
  if (drag && screen === 'world') {
    const nextX = drag.cx - (event.clientX - drag.x) / viewZoom();
    const nextY = drag.cy - (event.clientY - drag.y) / viewZoom();
    panVel.x = (nextX - cam.x) * 12;
    panVel.y = (nextY - cam.y) * 12;
    cam.x = nextX;
    cam.y = nextY;
    clampWorldCam();
  }
  if (screen === 'battle') ghost = battlePoint(event.clientX, event.clientY);
});
canvas.addEventListener('pointerup', (event) => {
  touches.delete(event.pointerId);
  pinch = 0;
  if (screen === 'world' && drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) worldClick(event.clientX, event.clientY);
  if (screen === 'town') townClick(event.clientX, event.clientY);
  drag = null;
});
canvas.addEventListener('wheel', (event) => {
  if (screen === 'town') {
    event.preventDefault();
    townZoomGoal = stepZoom(townZoomGoal, event.deltaY > 0 ? -1 : 1);
    return;
  }
  if (screen !== 'world') return;
  event.preventDefault();
  const fit = Math.min(window.innerWidth / world.width, window.innerHeight / world.height);
  zoomGoal = Math.max(fit, Math.min(3, zoomGoal * (event.deltaY > 0 ? 0.88 : 1.14)));
  if (zoomGoal >= 1) zoomGoal = Math.round(zoomGoal);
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
  if (screen === 'town' && (event.key === '+' || event.key === '=')) townZoomGoal = stepZoom(townZoomGoal, 1);
  if (screen === 'town' && (event.key === '-' || event.key === '_')) townZoomGoal = stepZoom(townZoomGoal, -1);
});
window.addEventListener('resize', resize);

function waveSummary(plan: string[]): string {
  if (!plan.length) return '—';
  const counts = new Map<string, number>();
  for (const kind of plan) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts.entries()].map(([kind, count]) => `${count} ${t(`td.kind.${kind}` as MsgKey)}`).join(' · ');
}

function viewZoom(): number {
  return cam.zoom >= 1 ? Math.max(1, Math.round(cam.zoom)) : cam.zoom;
}

function clampWorldCam(): void {
  const zoom = viewZoom();
  const viewW = window.innerWidth / zoom;
  const viewH = window.innerHeight / zoom;
  if (viewW >= world.width) cam.x = world.width / 2;
  else cam.x = Math.max(viewW / 2, Math.min(world.width - viewW / 2, cam.x));
  if (viewH >= world.height) cam.y = world.height / 2;
  else cam.y = Math.max(viewH / 2, Math.min(world.height - viewH / 2, cam.y));
}

function onWorldScreen(x: number, y: number): boolean {
  const sx = (x - cam.x) * viewZoom() + window.innerWidth / 2;
  const sy = (y - cam.y) * viewZoom() + window.innerHeight / 2;
  return sx > -80 && sy > -80 && sx < window.innerWidth + 80 && sy < window.innerHeight + 80;
}

function townConqueredSafe(id: string): boolean {
  return !!campaign && (id === 'rizhon' || id === 'telka') && ['farms', 'market', 'hall', 'barracks'].every((spot) => {
    const battle = `${id}-${spot}`;
    const town = towns[id as keyof typeof towns];
    if (!town?.spots.some((item) => item.battle === battle)) return true;
    return campaign!.owned.includes(battle);
  });
}

function townLabel(id: string): string {
  const townKey = id === 'telka' ? 'town.telkaBib' : id === 'batyah' ? 'town.batYah' : id === 'amsterdam' ? 'town.newAmsterdam' : (`town.${id}` as MsgKey);
  return t(townKey);
}

function drawWorld(time: number): void {
  ctx.fillStyle = '#47aba9';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.save();
  ctx.translate(window.innerWidth / 2, window.innerHeight / 2);
  ctx.scale(viewZoom(), viewZoom());
  ctx.translate(-cam.x, -cam.y);
  const near = cam.zoom >= 0.7;
  ctx.imageSmoothingEnabled = false;
  const zoom = viewZoom();
  const view = {
    x: cam.x - window.innerWidth / (2 * zoom),
    y: cam.y - window.innerHeight / (2 * zoom),
    w: window.innerWidth / zoom,
    h: window.innerHeight / zoom,
  };
  const tiled = near
    ? drawTilemapWorld(ctx, 'map.world', view)
    : drawTilemap(ctx, 'map.world.overview', world.width, world.height) || drawTilemap(ctx, 'map.world', world.width, world.height);
  if (!tiled && !drawMap(ctx, near ? 'map.world.bg' : 'map.world.overview', world.width, world.height)) {
    if (near) paintWorldFallback(ctx, world.width, world.height);
    else drawOverview(ctx, world.width, world.height);
  }
  if (!tiled) {
    ctx.strokeStyle = '#c4a15a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    world.towns.forEach((town, index) => {
      if (index === 0) ctx.moveTo(town.x, town.y);
      else ctx.lineTo(town.x, town.y);
    });
    ctx.stroke();
  }
  if (near && !tiled) {
    for (const spot of [[900, 420], [2100, 640], [1100, 980], [2200, 1300], [980, 1680], [2100, 1880]] as const) {
      if (!onWorldScreen(spot[0], spot[1])) continue;
      paintTree(ctx, spot[0], spot[1], 1.6, time, biomeForTown(spot[1] < 440 ? 'rizhon' : spot[1] < 880 ? 'telka' : spot[1] < 1320 ? 'batyah' : spot[1] < 1760 ? 'amsterdam' : 'bomboklat'));
    }
  }
  const detail = Math.max(0, Math.min(1, (cam.zoom - 0.28) / 0.4));
  for (const town of world.towns) {
    if (!onWorldScreen(town.x, town.y)) continue;
    const open = townOpen(town.id);
    const owned = campaign ? townConqueredSafe(town.id) : false;
    const color = !open ? '#6a675f' : owned ? '#c4a15a' : town.id === 'bomboklat' ? '#8d3a32' : town.id === 'rizhon' ? '#2f5f9a' : '#6a5430';
    if (!tiled) {
      ctx.save();
      ctx.globalAlpha = open ? 1 : 0.55;
      paintKeep(ctx, town.x, town.y, color);
      ctx.restore();
    }
    if (open && campaign && !campaign.hintsDone && town.id === 'rizhon') {
      ctx.strokeStyle = '#f0d27a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(town.x, town.y, 78 + Math.sin(time * 4) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (detail > 0.05) {
      ctx.globalAlpha = detail;
      const labelY = town.y + 188;
      const name = townLabel(town.id);
      drawFittedText(ctx, name, town.x - 160, labelY - 18, 320, 28, 'light', 'Lozd Pixel', 16, 4);
      if (!open) {
        const lock = town.locked ? t('menu.comingSoon') : t('td.locked');
        drawFittedText(ctx, lock, town.x - 160, labelY + 12, 320, 28, 'light', 'Lozd Pixel', 16, 4);
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  finishFrame(ctx, window.innerWidth, window.innerHeight);
}

function drawTown(time: number): void {
  const town = towns[townId as keyof typeof towns];
  ctx.fillStyle = '#1a120e';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  if (!town) return;
  const biome = biomeForTown(town.id);
  const view = townView(town);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(snapCamera(window.innerWidth / 2), snapCamera(window.innerHeight / 2));
  ctx.scale(townZoom, townZoom);
  ctx.translate(-snapCamera(window.innerWidth / 2), -snapCamera(window.innerHeight / 2));
  ctx.translate(view.x, view.y);
  ctx.scale(view.scale, view.scale);
  if (!drawTilemap(ctx, town.background, town.width, town.height) && !drawMap(ctx, town.background, town.width, town.height)) {
    paintGround(ctx, town.width, town.height, town.id.length, [], biome);
  }
  paintTree(ctx, town.width * 0.08, town.height * 0.8, 1.5, time, biome);
  paintTree(ctx, town.width * 0.92, town.height * 0.7, 1.7, time, biome);
  for (const spot of town.spots) {
    const x = spot.x;
    const y = spot.y;
    const owned = !!campaign?.owned.includes(spot.battle);
    const open = !!campaign && spotUnlocked(campaign, town.id, spot.battle);
    ctx.save();
    ctx.globalAlpha = open || owned ? 1 : 0.4;
    if (!drawSprite(ctx, `ui.spot.${spot.id}`, x, y, 1, time)) paintSpot(ctx, x, y, spot.id === 'hall' ? 'castle' : spot.id, owned);
    ctx.restore();
    if (open && !owned && campaign && !campaign.hintsDone) {
      ctx.strokeStyle = '#f0d27a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 36 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    const order = town.spots.indexOf(spot) + 1;
    const spotLabel = open || owned ? `${order} ${t(`td.spot.${spot.id}` as MsgKey)}` : t('td.locked');
    drawFittedText(ctx, spotLabel, x - 120, y + 28, 240, 28, 'light', 'Lozd Pixel', 16, 4);
  }
  ctx.restore();
  finishFrame(ctx, window.innerWidth, window.innerHeight);
}

let menuBackdrop: HTMLImageElement | null = null;

function menuBackdropImage(): HTMLImageElement {
  if (!menuBackdrop) {
    menuBackdrop = new Image();
    menuBackdrop.decoding = 'async';
    menuBackdrop.src = new URL('./assets/campaign/menu-rizhon.jpg', window.location.href).href;
  }
  return menuBackdrop;
}

function drawMenuBackdrop(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#161310';
  ctx.fillRect(0, 0, width, height);
  const img = menuBackdropImage();
  if (img.complete && img.naturalWidth) {
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  }
  ctx.fillStyle = 'rgba(10, 8, 6, 0.16)';
  ctx.fillRect(0, 0, width, height);
}

function drawBattle(time: number): void {
  if (!battle) return;
  const shake = battle.shake > 0 ? (Math.random() - 0.5) * 8 : 0;
  const view = battleView(battle.map);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1a120e';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.translate(Math.round(view.x + shake), Math.round(view.y + shake));
  ctx.scale(view.scale, view.scale);
  drawBattleScene(ctx, battle, battle.map.width, battle.map.height, time, ghost, placing, !!targeting);
  ctx.restore();
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (screen === 'town') townZoom = tweenZoom(townZoom, townZoomGoal, dt);
  if (screen === 'world') {
    cam.zoom += (zoomGoal - cam.zoom) * Math.min(1, dt * 8);
    if (!drag) {
      cam.x += panVel.x * dt;
      cam.y += panVel.y * dt;
      panVel.x *= Math.max(0, 1 - dt * 4);
      panVel.y *= Math.max(0, 1 - dt * 4);
    }
    clampWorldCam();
  }
  if (screen === 'battle' && battle) {
    const wave = battle.wave;
    battle.tick(dt);
    if (battle.wave !== wave) renderUi();
    if (battle.result) {
      settleBattle();
      screen = 'result';
      audio.play(battle.result === 'win' ? 'victory' : 'defeat');
      renderUi();
    }
  }
  const time = now / 1000;
  if (screen === 'world') drawWorld(time);
  else if (screen === 'town') drawTown(time);
  else if (screen === 'battle') drawBattle(time);
  else drawMenuBackdrop();
  requestAnimationFrame(frame);
}

export function bootTd(): void {
  applyUiTheme();
  watchUi(ui);
  setLang(settings.lang);
  document.body.style.filter = `brightness(${settings.brightness})`;
  fitWorldCamera();
  resize();
  renderUi();
  void document.fonts.ready.then(() => renderUi());
  void loadArt().then(() => renderUi());
  if (import.meta.env.DEV) {
    const showBattle = () => {
      if (!campaign) {
        campaign = freshCampaign('humans');
        campaign.hintsDone = false;
      }
      openLoadout('telka-farms');
      startBattle('telka-farms');
    };
    (window as unknown as { __td?: { showBattle: () => void; showWin: () => void; showLose: () => void; showHint: () => void; placeTower: () => void; showLoadout: () => void; fightWave: () => void } }).__td = {
      showBattle,
      showWin() {
        if (!battle) showBattle();
        if (!battle) return;
        battle.result = 'win';
        battle.lives = 18;
        screen = 'result';
        renderUi();
      },
      showLose() {
        if (!battle) showBattle();
        if (!battle) return;
        battle.result = 'lose';
        battle.lives = 0;
        screen = 'result';
        renderUi();
      },
      placeTower() {
        if (!battle) showBattle();
        if (!battle) return;
        const spot = roadsideSpot(battle.map, battle.towers);
        if (spot) battle.place('ranged', spot.x, spot.y);
        renderUi();
      },
      showHint() {
        if (campaign) campaign.hintsDone = false;
        renderUi();
      },
      showLoadout() {
        if (!campaign) {
          campaign = freshCampaign('humans');
          campaign.hintsDone = true;
        }
        openLoadout('telka-farms');
      },
      fightWave() {
        if (!battle) showBattle();
        if (!battle) return;
        const spot = roadsideSpot(battle.map, battle.towers);
        if (spot) battle.place('ranged', spot.x, spot.y);
        battle.callWave();
        renderUi();
      },
    };
  }
  requestAnimationFrame(frame);
}
