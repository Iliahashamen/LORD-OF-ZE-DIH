import { getLang, setLang, type Lang } from '../i18n';
import {
  HERO_IDS,
  RELICS,
  armyCapForDistrict,
  heroById,
  spriteUrl,
  unitById,
} from '../data';
import type { ArmyPrepLoadout, HeroId, RelicId, SquadCard } from '../data/types';
import { loc, prepText } from './copy';
import {
  demoContext,
  openSession,
  pickHero,
  sessionDistrictName,
  sessionEnemy,
  sessionFood,
  toggleItem,
  toggleSquad,
  tryFight,
  type ArmyPrepContext,
  type ArmyPrepSession,
} from './state';
import './army-prep.css';

export type { ArmyPrepContext };

let host: HTMLDivElement | null = null;
let session: ArmyPrepSession | null = null;
let resolver: ((value: ArmyPrepLoadout | null) => void) | null = null;

function uiRoot(): HTMLElement {
  return document.querySelector<HTMLElement>('#ui') ?? document.body;
}

function ensureFonts(): void {
  if (document.querySelector('#army-prep-fonts')) return;
  const base = new URL('./fonts/', document.baseURI).href;
  const style = document.createElement('style');
  style.id = 'army-prep-fonts';
  style.textContent = `
    @font-face { font-family: 'Lozd Stone'; src: url('${base}text-latin-cyr-700.woff2') format('woff2'); font-weight: 700; font-display: swap; }
    @font-face { font-family: 'Lozd Stone Text'; src: url('${base}text-latin-cyr-400.woff2') format('woff2'); font-weight: 400; font-display: swap; }
    @font-face { font-family: 'Lozd Stone Display'; src: url('${base}display-latin-cyr.woff2') format('woff2'); font-weight: 400; font-display: swap; }
  `;
  document.head.appendChild(style);
}

function cardHtml(squad: SquadCard, picked: boolean, lang: Lang): string {
  const unit = unitById(squad.unitId);
  const pct = Math.max(0, Math.min(100, Math.round((squad.hp / Math.max(1, squad.maxHp)) * 100)));
  return `<button class="prep-card${picked ? ' picked' : ''}" data-unit="${squad.unitId}">
    <img src="${spriteUrl(unit.sprite)}" alt="" />
    <span class="prep-name">${loc(unit.name, lang)}</span>
    <span class="prep-meta">${prepText('count', lang)} ${squad.count}</span>
    <span class="prep-meta">${prepText('hp', lang)} ${squad.hp}/${squad.maxHp}</span>
    <span class="prep-hp"><span style="width:${pct}%"></span></span>
  </button>`;
}

function render(): void {
  if (!host || !session) return;
  const lang = getLang();
  const cap = armyCapForDistrict(session.districtId);
  const food = sessionFood(session);
  const enemy = sessionEnemy(session);
  const factionName = session.ctx.faction === 'humans' ? prepText('humans', lang) : prepText('orcs', lang);
  const note = session.note === 'needFood' || session.note === 'needSquad' || session.note === 'capFull' || session.note === 'locked'
    ? prepText(session.note, lang)
    : '';
  const hero = heroById(session.heroId);
  const relic = session.items[0] ? RELICS[session.items[0]] : null;
  const detail = relic ? loc(relic.flavor, lang) : loc(hero.aura.desc, lang);

  host.innerHTML = `<div class="army-prep-shell">
    <div class="army-prep-bar">
      <h1>${prepText('title', lang)}</h1>
      <span class="prep-stat">${prepText('rizhon', lang)} · ${sessionDistrictName(session, lang)}</span>
      <span class="prep-stat">${factionName}</span>
      <span class="prep-spacer"></span>
      <span class="prep-stat">${prepText('gold', lang)} ${session.ctx.gold}</span>
      <span class="prep-stat">${prepText('gems', lang)} ${session.ctx.gems}</span>
      <span class="prep-stat">${prepText('food', lang)} ${food}/${session.ctx.food}</span>
      <span class="prep-stat">${prepText('cap', lang)} ${session.selected.length}/${cap}</span>
      <button class="prep-lang" data-lang="${lang === 'en' ? 'ru' : 'en'}">${lang === 'en' ? 'RU' : 'EN'}</button>
    </div>
    <div class="army-prep-grid">
      <section class="army-prep-panel">
        <h2>${prepText('roster', lang)}</h2>
        <div class="prep-cards">${session.ctx.roster.map((squad) => cardHtml(squad, session!.selected.some((pick) => pick.unitId === squad.unitId), lang)).join('')}</div>
      </section>
      <section class="army-prep-panel">
        <h2>${prepText('army', lang)}</h2>
        <div class="prep-cards">${session.selected.length ? session.selected.map((squad) => cardHtml(squad, true, lang)).join('') : `<p class="prep-label">${prepText('empty', lang)}</p>`}</div>
        <h2>${prepText('enemy', lang)}</h2>
        <div class="prep-cards">${enemy.map((squad) => cardHtml(squad, false, lang)).join('')}</div>
      </section>
      <section class="army-prep-panel prep-side">
        <h2>${prepText('hero', lang)}</h2>
        <div class="prep-heroes">${HERO_IDS.map((id) => heroHtml(id, lang)).join('')}</div>
        <h2>${prepText('items', lang)}</h2>
        <div class="prep-items">${itemSlots(lang)}</div>
      </section>
    </div>
    <div class="army-prep-foot">
      <button class="prep-back" data-act="back">${prepText('back', lang)}</button>
      <span class="prep-note">${note}</span>
      <span class="prep-stat prep-detail" title="${detail.replaceAll('"', '&quot;')}">${detail}</span>
      <span class="prep-spacer"></span>
      <span class="prep-stat">${prepText('food', lang)} ${food}</span>
      <button class="prep-fight" data-act="fight">${prepText('fight', lang)}</button>
    </div>
  </div>`;

  host.querySelectorAll<HTMLButtonElement>('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session) return;
      session = toggleSquad(session, btn.dataset.unit as SquadCard['unitId']);
      render();
    });
  });
  host.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session) return;
      session = pickHero(session, btn.dataset.hero as HeroId);
      render();
    });
  });
  host.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!session) return;
      session = toggleItem(session, btn.dataset.item as RelicId);
      render();
    });
  });
  host.querySelector<HTMLButtonElement>('[data-act="fight"]')?.addEventListener('click', () => {
    if (!session) return;
    const result = tryFight(session);
    session = result.session;
    if (!result.loadout) {
      render();
      return;
    }
    close(result.loadout);
  });
  host.querySelector<HTMLButtonElement>('[data-act="back"]')?.addEventListener('click', () => close(null));
  host.querySelector<HTMLButtonElement>('[data-lang]')?.addEventListener('click', (event) => {
    const next = (event.currentTarget as HTMLButtonElement).dataset.lang as Lang;
    setLang(next);
    render();
  });
}

function heroHtml(id: HeroId, lang: Lang): string {
  if (!session) return '';
  const hero = heroById(id);
  const unlocked = session.ctx.unlockedHeroes.includes(id);
  const picked = session.heroId === id;
  const name = lang === 'ru' ? hero.nameRu : hero.name;
  return `<button class="prep-hero${picked ? ' picked' : ''}${unlocked ? '' : ' locked'}" data-hero="${id}">
    <img src="${spriteUrl(hero.sprite)}" alt="" />
    <span>
      <span class="prep-name">${name}</span>
      <span class="prep-meta">${unlocked ? loc(hero.aura.name, lang) : prepText('locked', lang)}</span>
    </span>
  </button>`;
}

function itemSlots(lang: Lang): string {
  if (!session) return '';
  const owned = session.ctx.ownedItems.map((id) => {
    const item = RELICS[id];
    const picked = session!.items.includes(id);
    const name = lang === 'ru' ? item.nameRu : item.name;
    return `<button class="prep-item${picked ? ' picked' : ''}" data-item="${id}">
      <img src="${spriteUrl(item.sprite)}" alt="" />
      <span>
        <span class="prep-name">${name}</span>
        <span class="prep-meta">${loc(item.effectText, lang)}</span>
      </span>
    </button>`;
  }).join('');
  const empties = Array.from({ length: Math.max(0, 2 - session.items.length) }, () =>
    `<div class="prep-item"><span class="prep-label">${prepText('slot', lang)}</span></div>`).join('');
  return `${owned}${empties}`;
}

function close(value: ArmyPrepLoadout | null): void {
  host?.remove();
  host = null;
  session = null;
  const done = resolver;
  resolver = null;
  done?.(value);
}

/** Campaign calls this before Farms or the Castle gate. */
export function openArmyPrep(districtId: string, ctx: ArmyPrepContext = demoContext()): Promise<ArmyPrepLoadout | null> {
  if (resolver) close(null);
  ensureFonts();
  session = openSession(districtId, ctx);
  host = document.createElement('div');
  host.className = 'army-prep';
  uiRoot().appendChild(host);
  render();
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

declare global {
  interface Window {
    openArmyPrep?: typeof openArmyPrep;
  }
}

if (typeof window !== 'undefined') {
  window.openArmyPrep = openArmyPrep;
}
