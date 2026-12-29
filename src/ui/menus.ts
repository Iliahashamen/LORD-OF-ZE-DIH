import type { Difficulty, FactionId } from '../data/ids';
import { t } from '../i18n';
import type { Match } from '../sim/match';
import { heroArt, UI } from './assets';
import { formatTime, starCount } from './format';
import { backdrop, menuSky } from './scenes';

export interface SetupState {
  playerFaction: FactionId;
  enemyFaction: FactionId;
  difficulty: Difficulty;
}

export function loadingHtml(): string {
  return `<div class="screen">${backdrop('load')}<div class="menu-card panel">
    <div class="panel-head">${t('game.title')}</div>
    <h1 class="title">${t('game.title')}</h1>
    <div class="subtitle">${t('menu.loading')}</div>
  </div></div>`;
}

export function menuHtml(hasSave: boolean): string {
  const actions = hasSave
    ? `<button data-act="continue">${t('menu.continue')}</button><button class="ghost" data-act="new">${t('menu.newGame')}</button>`
    : `<button data-act="play">${t('menu.play')}</button>`;
  return `<div class="screen menu-screen">
    ${menuSky()}
    <div class="menu-card panel">
      <div class="panel-head">${t('map.name')}</div>
      <h1 class="title">${t('game.title')}</h1>
      <div class="subtitle">${t('game.subtitle')}</div>
      <div class="stack">${actions}<a class="ghost side-link" href="./side.html">${t('menu.sideView')}</a></div>
    </div>
    <button class="gear" data-act="settings" aria-label="${t('menu.settings')}">${t('menu.settings')}</button>
    <div class="lang-switch">
      <button class="tiny" data-lang="en">${t('settings.lang.en')}</button>
      <button class="tiny" data-lang="ru">${t('settings.lang.ru')}</button>
    </div>
  </div>`;
}

export function modesHtml(): string {
  return `<div class="screen">${backdrop('setup')}<div class="menu-card panel">
    <div class="panel-head">${t('menu.modes')}</div>
    <div class="stack">
      <button class="choice" data-act="skirmish">${t('menu.skirmish')}</button>
      <button class="choice soon" disabled>${t('menu.story')}<small>${t('menu.storyGood')} · ${t('menu.storyBad')} · ${t('menu.comingSoon')}</small></button>
      <button class="choice soon" disabled>${t('menu.multiplayer')}<small>${t('menu.comingSoon')}</small></button>
      <button class="ghost" data-act="back">${t('menu.back')}</button>
    </div>
  </div></div>`;
}

export function setupHtml(setup: SetupState): string {
  const factionBtn = (side: 'pf' | 'ef', id: FactionId, current: FactionId) =>
    `<button class="pick ${current === id ? 'on' : ''}" data-act="${side}-${id}">
      <img src="${heroArt(id)}" alt="" />
      <b>${t(id === 'humans' ? 'faction.humans' : 'faction.orcs')}</b>
      <small>${t(id === 'humans' ? 'town.rizhon' : 'town.bomboklat')}</small>
    </button>`;
  const diffBtn = (id: Difficulty) =>
    `<button class="pick slim ${setup.difficulty === id ? 'on' : ''}" data-act="d-${id}">
      <b>${t(`diff.${id}`)}</b>
      <small>${t(`diff.${id}.blurb`)}</small>
    </button>`;
  const playerTown = setup.playerFaction === 'humans' ? t('town.rizhon') : t('town.bomboklat');
  const enemyTown = setup.enemyFaction === 'humans' ? t('town.rizhon') : t('town.bomboklat');
  return `<div class="screen">${backdrop('setup')}<div class="modal panel wide">
    <div class="panel-head">${t('setup.title')}</div>
    <p class="help towns">${t('setup.towns', { player: playerTown, enemy: enemyTown })} · ${t('map.name')}</p>
    <div class="setup-block"><span>${t('setup.yourFaction')}</span>
      <div class="picks">${factionBtn('pf', 'humans', setup.playerFaction)}${factionBtn('pf', 'orcs', setup.playerFaction)}</div>
      <div class="help">${t(setup.playerFaction === 'humans' ? 'faction.humans.blurb' : 'faction.orcs.blurb')}</div>
    </div>
    <div class="setup-block"><span>${t('setup.enemyFaction')}</span>
      <div class="picks">${factionBtn('ef', 'humans', setup.enemyFaction)}${factionBtn('ef', 'orcs', setup.enemyFaction)}</div>
    </div>
    <div class="setup-block"><span>${t('setup.difficulty')}</span>
      <div class="picks three">${diffBtn('easy')}${diffBtn('normal')}${diffBtn('hard')}</div>
    </div>
    <div class="actions"><button data-act="begin">${t('setup.begin')}</button><button class="ghost" data-act="back">${t('menu.back')}</button></div>
  </div></div>`;
}

export function confirmHtml(): string {
  return `<div class="screen dim"><div class="modal panel">
    <div class="panel-head">${t('menu.startOver')}</div>
    <p>${t('menu.startOverBody')}</p>
    <div class="actions">
      <button data-act="confirm-new">${t('menu.confirm')}</button>
      <button class="ghost" data-act="keep">${t('menu.keep')}</button>
    </div>
  </div></div>`;
}

export function pauseHtml(): string {
  return `<div class="screen">${backdrop('pause')}<div class="modal panel">
    <div class="panel-head">${t('hud.paused')}</div>
    <div class="stack">
      <button data-act="resume">${t('hud.resume')}</button>
      <button data-act="save">${t('hud.save')}</button>
      <button data-act="load">${t('hud.load')}</button>
      <button data-act="settings">${t('menu.settings')}</button>
      <button class="ghost" data-act="menu">${t('hud.toMenu')}</button>
    </div>
    <p class="help">${t('settings.controlsBody')}</p>
  </div></div>`;
}

export function endHtml(match: Match): string {
  const win = match.winner === 0;
  const stars = starCount(win, match.stats.time, match.stats.buildingsLost[0], match.stats.kills[0]);
  const starImgs = [0, 1, 2]
    .map((i) => `<img src="${win && i < stars ? UI.star : UI.starEmpty}" alt="" />`)
    .join('');
  const mark = win ? `<div class="stars">${starImgs}</div><div class="help">${t('end.stars', { count: stars })}</div>` : `<div class="stars"><img class="cross" src="${UI.cross}" alt="" /></div>`;
  return `<div class="screen">${backdrop(win ? 'victory' : 'defeat')}<div class="modal panel ${win ? 'win' : 'lose'}">
    <div class="panel-head ${win ? 'blue' : 'red'}">${t(win ? 'end.victory' : 'end.defeat')}</div>
    ${mark}
    <p>${t(win ? 'end.victoryBody' : 'end.defeatBody')}</p>
    <div class="stats">
      <div><span>${t('end.time')}</span><b>${formatTime(match.stats.time)}</b></div>
      <div><span>${t('end.gold')}</span><b>${match.stats.goldGathered[0]}</b></div>
      <div><span>${t('end.gems')}</span><b>${match.stats.gemsGathered[0]}</b></div>
      <div><span>${t('end.trained')}</span><b>${match.stats.unitsTrained[0]}</b></div>
      <div><span>${t('end.lost')}</span><b>${match.stats.buildingsLost[0]}</b></div>
      <div><span>${t('end.kills')}</span><b>${match.stats.kills[0]}</b></div>
    </div>
    <div class="actions"><button data-act="again">${t('end.again')}</button><button class="ghost" data-act="menu">${t('hud.toMenu')}</button></div>
  </div></div>`;
}

export function saveDialogHtml(mode: 'export' | 'import', value = ''): string {
  const title = mode === 'export' ? t('settings.export') : t('settings.import');
  const action = mode === 'export' ? `<button data-act="copy-save">${t('settings.copy')}</button>` : `<button data-act="apply-import">${t('settings.applyImport')}</button>`;
  return `<div class="screen dim"><div class="modal panel">
    <div class="panel-head">${title}</div>
    <p class="help">${mode === 'export' ? t('settings.saveHelp') : t('settings.importHint')}</p>
    <textarea class="save-box" data-save-box ${mode === 'export' ? 'readonly' : ''}>${escapeHtml(value)}</textarea>
    <div class="actions">${action}<button class="ghost" data-act="close-dialog">${t('settings.cancel')}</button></div>
  </div></div>`;
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
