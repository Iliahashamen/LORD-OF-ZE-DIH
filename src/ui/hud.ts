import { BUILDING_COST, HERO_RECRUIT_GEMS, HERO_REVIVE_GEMS, MINE_UPGRADE_COST, UNIT_STATS, UPGRADE_COST, xpForLevel } from '../data/balance';
import type { BuildingKind, ItemId, UnitKind } from '../data/ids';
import { ITEMS } from '../data/items';
import { getLang, t, type MsgKey } from '../i18n';
import type { Match } from '../sim/match';
import { buildingDesc, buildingName, unitDesc, unitName } from './labels';
import { abilityIcon, buildingIcon, commandIcon, heroArt, itemIcon, stanceIcon, unitIcon, upgradeIcon } from './assets';
import { clampPct, formatTime, gemWord } from './format';

export interface HudView {
  selected: Iterable<number>;
  toast: string;
  toastOn: boolean;
  paused: boolean;
  alert: boolean;
}

export function hudHtml(match: Match, view: HudView): string {
  const p = match.players[0];
  const selected = [...view.selected];
  const sel = selected[0];
  const unit = sel ? match.unit(sel) : undefined;
  const building = sel && sel > 0 ? match.building(sel) : undefined;
  const plotId = sel && sel < 0 ? -sel : 0;
  const builders = selected.filter((id) => match.unit(id)?.kind === 'builder' && match.unit(id)?.team === 0);
  let portrait = `<div class="idle-card"><b>${t('hud.idleTitle')}</b><div class="help">${t('hud.idle')}</div><div class="help">${t('hud.idleHint')}</div></div>`;
  let commands = '';
  let ring = '';

  if (unit) {
    const art = unit.kind === 'hero' ? heroArt(unit.faction) : unitIcon(unit.kind, unit.faction);
    const members = UNIT_STATS[unit.faction][unit.kind].members;
    portrait = `<div class="hero-panel"><div class="round-portrait"><img src="${art}" alt="" /></div><div>
      <b>${unitName(unit.kind, unit.faction)}</b>
      <div class="bar" data-tip="${t('hud.hp')}"><i data-hp-bar style="width:${clampPct(unit.hp, unit.maxHp)}%"></i></div>
      <div class="help" data-hp-id="${unit.id}">${t('hud.hp')}: ${Math.ceil(unit.hp)} / ${unit.maxHp}</div>
      ${members > 1 ? `<div class="help">${t('hud.squad')}: ${members}</div>` : ''}
      <div class="help">${unitDesc(unit.kind, unit.faction)}</div>
    </div></div>`;
    if (selected.length > 1) portrait += `<div class="help">${t('hud.selected', { count: selected.length })}</div>`;
    if (unit.kind === 'hero') {
      portrait += `<div>${t('hud.level')} ${unit.level}</div>
        <div class="bar xp" data-tip="${t('hud.xp')}"><i data-xp-bar style="width:${clampPct(unit.xp, xpForLevel(unit.level))}%"></i></div>
        <div class="ability-ring">
          ${abilityBtn(unit.faction, 0, unit.abilityCd[0], 18)}
          ${abilityBtn(unit.faction, 1, unit.abilityCd[1], 12)}
        </div>`;
      commands += cmdIcon('data-act="stance"', stanceIcon(unit.stance), t('hud.stance'), t('hud.stance.desc'), '', 'Q');
    }
  } else if (building) {
    const faction = building.team === 1 ? match.players[1].faction : p.faction;
    portrait = `<div class="hero-panel"><div class="round-portrait"><img src="${buildingIcon(building.kind, faction)}" alt="" /></div><div>
      <b>${buildingName(building.kind, faction)}</b>
      <div class="bar"><i data-hp-bar style="width:${clampPct(building.hp, building.maxHp)}%"></i></div>
      <div class="help" data-hp-id="${building.id}">${t('hud.hp')}: ${Math.ceil(building.hp)} / ${building.maxHp}</div>
      ${building.progress < 1 ? `<div class="help" data-raise>${t('hud.raising', { pct: Math.round(building.progress * 100) })}</div>` : ''}
      <div class="help">${buildingDesc(building.kind, faction)}</div>
    </div></div>`;
    if (building.kind === 'mine') portrait += `<div>${t('building.mine.level')}: ${building.level}</div>`;
    if (building.queue.length) portrait += `<div data-queue>${t('hud.queue')}: ${building.queue.length}</div>`;
    if (building.team === 0 && building.progress >= 1) commands = buildingCommands(match, building.kind, building.id);
  } else if (plotId) {
    portrait = `<b>${t('hud.plot')}</b><div class="help">${t('hud.plotHint')}</div>`;
    ring = buildRing(p.faction);
  }

  if (builders.length) {
    commands += cmdIcon('data-free="wall"', buildingIcon('wall', p.faction), t('building.wall'), t('building.wall.desc'), costLine(BUILDING_COST.wall.gold, BUILDING_COST.wall.time), 'V');
    commands += cmdIcon('data-free="gate"', buildingIcon('gate', p.faction), t('building.gate'), t('building.gate.desc'), costLine(BUILDING_COST.gate.gold, BUILDING_COST.gate.time), 'G');
    commands += cmdIcon('data-free="tower"', buildingIcon('tower', p.faction), t('building.tower'), t('building.tower.desc'), costLine(BUILDING_COST.tower.gold, BUILDING_COST.tower.time), 'T');
  }

  const hero = p.heroId ? match.unit(p.heroId) : undefined;
  const heroCost = p.heroDead ? HERO_REVIVE_GEMS : HERO_RECRUIT_GEMS;
  if (!hero) {
    commands += cmdIcon('data-act="hero"', unitIcon('hero', p.faction), t(p.heroDead ? 'hud.revive' : 'hud.recruit'), t(p.faction === 'humans' ? 'hero.humans.desc' : 'hero.orcs.desc'), gemCost(heroCost));
  }
  for (const item of ITEMS.filter((i) => i.available)) {
    commands += itemCmd(item.id, p.items.includes(item.id), item.gems, item.consumable);
  }

  const town = p.faction === 'humans' ? t('town.rizhon') : t('town.bomboklat');
  return `
    <div class="hud-card topbar">
      <span class="res"><img src="${commandIcon('gold')}" alt="" /> ${t('hud.gold')} <b data-gold>${Math.floor(p.gold)}</b></span>
      <span class="res gems"><img src="${commandIcon('gem')}" alt="" /> ${t('hud.gems')} <b data-gems>${p.gems}</b></span>
      <span>${t('hud.cap')} <b data-cap>${match.unitUsed(0)}/${match.unitCap(0)}</b></span>
      <span>${town} · <b id="clock">${formatTime(match.time)}</b></span>
      <button data-act="pause" data-tip="${t('hud.menu')}">${t('hud.menu')}</button>
    </div>
    <div class="hud-card toast ${view.alert ? 'alert' : ''} ${view.toastOn ? '' : 'hidden'}">${escapeHtml(view.toast)}</div>
    <div class="bottom">
      <div class="minimap-wrap"><canvas class="minimap" id="minimap" width="168" height="168" data-tip="${t('hud.minimap')}"></canvas></div>
      <div class="hud-card portrait">${portrait}</div>
      <div class="hud-card commands">${commands}</div>
    </div>
    ${ring}
    <div class="tooltip hidden" id="tooltip"></div>`;
}

function buildRing(faction: 'humans' | 'orcs'): string {
  const kinds: BuildingKind[] = ['house', 'sawmill', 'barracks', 'archery', 'heavy', 'tower'];
  const buttons = kinds.map((kind, i) => {
    const cost = BUILDING_COST[kind as 'house'];
    const angle = -90 + i * (360 / kinds.length);
    const rad = (angle * Math.PI) / 180;
    const x = 111 + Math.cos(rad) * 108;
    const y = 111 + Math.sin(rad) * 108;
    return `<div style="left:${x}px;top:${y}px">${cmdIcon(`data-build="${kind}"`, buildingIcon(kind, faction), buildingName(kind, faction), buildingDesc(kind, faction), t('cost.gold', { gold: cost.gold }), hotkeyFor(kind))}</div>`;
  }).join('');
  return `<div class="build-ring">${buttons}</div>`;
}

function abilityBtn(faction: 'humans' | 'orcs', slot: 0 | 1, cd: number, max: number): string {
  const name = t(`ability.${faction}.${slot}` as MsgKey);
  const desc = t(`ability.${faction}.${slot}.desc` as MsgKey);
  const pct = cd > 0 ? Math.min(100, (cd / max) * 100) : 0;
  const cool = cd > 0 ? t('hud.cooldown', { time: Math.ceil(cd) }) : t('hud.ability');
  return `<button data-act="ab${slot}" data-cd-max="${max}" data-tip="${name}|${desc}|${cool}" ${cd > 0 ? 'disabled' : ''}><img src="${abilityIcon(faction, slot)}" alt="" />${name}<small>${cool}</small><i class="cd" style="--cd:${pct}"></i></button>`;
}

function buildingCommands(match: Match, kind: BuildingKind, id: number): string {
  const faction = match.players[0].faction;
  const train = (unit: UnitKind) => {
    const stats = UNIT_STATS[faction][unit];
    return cmdIcon(`data-train="${unit}" data-bid="${id}"`, unitIcon(unit, faction), unitName(unit, faction), unitDesc(unit, faction), costLine(stats.cost.gold, stats.cost.time));
  };
  if (kind === 'townhall') return train('builder');
  if (kind === 'barracks') {
    return train('infantry') + cmdIcon(`data-up="fireSwords" data-bid="${id}"`, upgradeIcon('fireSwords'), t('upgrade.fireSwords'), t('upgrade.fireSwords.desc'), costLine(UPGRADE_COST.fireSwords.gold, UPGRADE_COST.fireSwords.time));
  }
  if (kind === 'archery') {
    return train('archer') + cmdIcon(`data-up="fireArrows" data-bid="${id}"`, upgradeIcon('fireArrows'), t('upgrade.fireArrows'), t('upgrade.fireArrows.desc'), costLine(UPGRADE_COST.fireArrows.gold, UPGRADE_COST.fireArrows.time));
  }
  if (kind === 'heavy') return train('heavy');
  if (kind === 'mine') {
    const mine = match.building(id);
    const cost = mine && mine.level < 3 ? MINE_UPGRADE_COST[mine.level] : 0;
    return mine && mine.level < 3 ? cmdIcon(`data-mine="${id}"`, upgradeIcon('mine'), t('building.mine.upgrade'), t('building.mine.desc'), costLine(cost, 10)) : '';
  }
  return '';
}

function cmdIcon(attrs: string, icon: string, label: string, desc: string, cost: string, hotkey?: string): string {
  const tip = `${label}|${desc}|${cost}${hotkey ? ` · ${t('hud.hotkey', { key: hotkey })}` : ''}`;
  return `<button class="cmd" ${attrs} data-tip="${escapeAttr(tip)}"><img src="${icon}" alt="" /><span>${label}</span>${cost ? `<small>${cost}</small>` : ''}${hotkey ? `<i class="hk">${hotkey}</i>` : ''}</button>`;
}

function itemCmd(id: ItemId, owned: boolean, gems: number, consumable: boolean): string {
  const name = t(`item.${id}` as MsgKey);
  const desc = t(`item.${id}.desc` as MsgKey);
  const action = owned && consumable ? t('hud.use') : gemCost(gems);
  return `<button class="cmd" data-item="${id}" data-tip="${escapeAttr(`${name}|${desc}|${action}`)}"><img src="${itemIcon(id)}" alt="" /><span>${name}</span><small>${action}</small></button>`;
}

function gemCost(gems: number): string {
  return t(`cost.gem.${gemWord(gems, getLang())}` as MsgKey, { gems });
}

function costLine(gold: number, time: number): string {
  return `${t('cost.gold', { gold })} · ${t('cost.time', { time })}`;
}

function hotkeyFor(kind: BuildingKind): string | undefined {
  const map: Partial<Record<BuildingKind, string>> = { house: 'H', sawmill: 'M', barracks: 'B', archery: 'R', heavy: 'Y', tower: 'T', wall: 'V', gate: 'G' };
  return map[kind];
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeAttr(text: string): string {
  return escapeHtml(text).replaceAll('"', '&quot;');
}

export function patchHud(root: HTMLElement, match: Match): void {
  const gold = root.querySelector('[data-gold]');
  if (gold) gold.textContent = String(Math.floor(match.players[0].gold));
  const gems = root.querySelector('[data-gems]');
  if (gems) gems.textContent = String(match.players[0].gems);
  const cap = root.querySelector('[data-cap]');
  if (cap) cap.textContent = `${match.unitUsed(0)}/${match.unitCap(0)}`;
  const clock = root.querySelector('#clock');
  if (clock) clock.textContent = formatTime(match.time);

  const hpLabel = root.querySelector<HTMLElement>('[data-hp-id]');
  if (hpLabel) {
    const id = Number(hpLabel.dataset.hpId);
    const unit = match.unit(id);
    const building = match.building(id);
    const hp = unit?.alive ? unit.hp : building?.alive ? building.hp : undefined;
    const maxHp = unit?.maxHp ?? building?.maxHp;
    if (hp !== undefined && maxHp) {
      hpLabel.textContent = `${t('hud.hp')}: ${Math.ceil(hp)} / ${maxHp}`;
      const bar = root.querySelector<HTMLElement>('[data-hp-bar]');
      if (bar) bar.style.width = `${clampPct(hp, maxHp)}%`;
    }
    const raise = root.querySelector('[data-raise]');
    if (raise && building) raise.textContent = t('hud.raising', { pct: Math.round(building.progress * 100) });
    const queue = root.querySelector('[data-queue]');
    if (queue && building) queue.textContent = `${t('hud.queue')}: ${building.queue.length}`;
  }

  const heroId = match.players[0].heroId;
  const hero = heroId ? match.unit(heroId) : undefined;
  if (hero?.alive) {
    const xp = root.querySelector<HTMLElement>('[data-xp-bar]');
    if (xp) xp.style.width = `${clampPct(hero.xp, xpForLevel(hero.level))}%`;
    for (const slot of [0, 1] as const) {
      const btn = root.querySelector<HTMLButtonElement>(`[data-act="ab${slot}"]`);
      if (!btn) continue;
      const cd = hero.abilityCd[slot];
      const max = Number(btn.dataset.cdMax) || 1;
      const pct = cd > 0 ? Math.min(100, (cd / max) * 100) : 0;
      const cool = cd > 0 ? t('hud.cooldown', { time: Math.ceil(cd) }) : t('hud.ability');
      btn.disabled = cd > 0;
      const small = btn.querySelector('small');
      if (small) small.textContent = cool;
      const ring = btn.querySelector<HTMLElement>('.cd');
      if (ring) ring.style.setProperty('--cd', String(pct));
    }
  }
}
