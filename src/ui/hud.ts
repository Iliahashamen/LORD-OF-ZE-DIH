import { BUILDING_COST, HERO_RECRUIT_GEMS, HERO_REVIVE_GEMS, MINE_UPGRADE_COST, UNIT_STATS, UPGRADE_COST, xpForLevel } from '../data/balance';
import type { BuildingKind, ItemId, UnitKind } from '../data/ids';
import { ITEMS } from '../data/items';
import { getLang, t, type MsgKey } from '../i18n';
import type { Match } from '../sim/match';
import { buildingDesc, buildingName, unitDesc, unitName } from './labels';
import { abilityIcon, buildingIcon, commandIcon, heroArt, itemIcon, stanceIcon, unitIcon, upgradeIcon } from './assets';
import { clampPct, formatTime, gemWord } from './format';
import { fortressKinds, isFortressPlot, plotButtonsHtml } from './plots';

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
  let commands = '';
  let palantirTip = `${t('hud.idleTitle')}|${t('hud.idle')}|${t('hud.idleHint')}`;
  let palantirArt = commandIcon('hero');
  let palantirKind = 'idle';

  if (unit) {
    palantirArt = unit.kind === 'hero' ? heroArt(unit.faction) : unitIcon(unit.kind, unit.faction);
    palantirKind = unit.kind;
    palantirTip = `${unitName(unit.kind, unit.faction)}|${unitDesc(unit.kind, unit.faction)}|${t('hud.hp')}: ${Math.ceil(unit.hp)} / ${unit.maxHp}`;
    if (unit.kind === 'hero') {
      commands += abilityCmd(unit.faction, 0, unit.abilityCd[0], 18);
      commands += abilityCmd(unit.faction, 1, unit.abilityCd[1], 12);
      commands += cmdIcon('data-act="stance"', stanceIcon(unit.stance), t('hud.stance'), t('hud.stance.desc'), '', 'Q');
    }
  } else if (building) {
    const faction = building.team === 1 ? match.players[1].faction : p.faction;
    palantirArt = buildingIcon(building.kind, faction);
    palantirKind = building.kind;
    palantirTip = `${buildingName(building.kind, faction)}|${buildingDesc(building.kind, faction)}|${t('hud.hp')}: ${Math.ceil(building.hp)} / ${building.maxHp}`;
    if (building.team === 0 && building.progress >= 1) commands = buildingCommands(match, building.kind, building.id);
  } else if (plotId) {
    palantirArt = commandIcon('townhall');
    palantirKind = 'plot';
    palantirTip = `${t('hud.plot')}|${t('hud.plotHint')}|`;
    commands = plotCommands(p.faction, isFortressPlot(match, plotId), plotId);
  }

  if (builders.length) {
    commands += cmdIcon('data-free="wall"', buildingIcon('wall', p.faction), t('building.wall'), t('building.wall.desc'), String(BUILDING_COST.wall.gold), 'V');
    commands += cmdIcon('data-free="gate"', buildingIcon('gate', p.faction), t('building.gate'), t('building.gate.desc'), String(BUILDING_COST.gate.gold), 'G');
    commands += cmdIcon('data-free="tower"', buildingIcon('tower', p.faction), t('building.tower'), t('building.tower.desc'), String(BUILDING_COST.tower.gold), 'T');
  }

  const hero = p.heroId ? match.unit(p.heroId) : undefined;
  const heroCost = p.heroDead ? HERO_REVIVE_GEMS : HERO_RECRUIT_GEMS;
  if (!hero) {
    commands += cmdIcon('data-act="hero"', unitIcon('hero', p.faction), t(p.heroDead ? 'hud.revive' : 'hud.recruit'), t(p.faction === 'humans' ? 'hero.humans.desc' : 'hero.orcs.desc'), String(heroCost));
  }
  for (const item of ITEMS.filter((i) => i.available)) {
    commands += itemCmd(item.id, p.items.includes(item.id), item.gems, item.consumable);
  }

  const hp = unit?.hp ?? building?.hp ?? 0;
  const maxHp = unit?.maxHp ?? building?.maxHp ?? 1;
  const hpId = unit?.id ?? building?.id ?? 0;
  const heroAlive = !!(hero?.alive);
  const heroTip = heroAlive
    ? `${unitName('hero', p.faction)}|${t(p.faction === 'humans' ? 'hero.humans.desc' : 'hero.orcs.desc')}|${t('hud.level')} ${hero!.level}`
    : `${t(p.heroDead ? 'hud.revive' : 'hud.recruit')}|${t(p.faction === 'humans' ? 'hero.humans.desc' : 'hero.orcs.desc')}|${gemCost(heroCost)}`;

  return `
    <div class="resbar">
      <span class="res" data-tip="${escapeAttr(`${t('hud.gold')}|${t('hud.goldLore')}|`)}"><img src="${commandIcon('gold')}" alt="" /><b data-gold>${Math.floor(p.gold)}</b></span>
      <span class="res" data-tip="${escapeAttr(`${t('hud.cap')}|${t('hud.capLore')}|`)}"><b data-cap>${match.unitUsed(0)}/${match.unitCap(0)}</b></span>
      <span class="res gems" data-tip="${escapeAttr(`${t('hud.gems')}|${t('hud.gemLore')}|`)}"><img src="${commandIcon('gem')}" alt="" /><b data-gems>${p.gems}</b></span>
      <span class="res clock"><b id="clock">${formatTime(match.time)}</b></span>
    </div>
    <button class="hud-menu" data-act="pause" data-tip="${escapeAttr(`${t('hud.menu')}|${t('hud.controls')}|`)}">${t('hud.menu')}</button>
    <div class="toast ${view.alert ? 'alert' : ''} ${view.toastOn ? '' : 'hidden'}">${escapeHtml(view.toast)}</div>
    <div class="minimap-cluster">
      <div class="minimap-wrap"><canvas class="minimap" id="minimap" width="256" height="256" data-tip="${escapeAttr(`${t('hud.minimap')}|${t('hud.minimapLore')}|`)}"></canvas></div>
      <button class="powers-orb" data-act="powers" data-tip="${escapeAttr(`${t('power.title')}|${t('power.lead')}|`)}"><img src="${commandIcon('powers')}" alt="" /></button>
      <div class="palantir" data-tip="${escapeAttr(palantirTip)}">
        <canvas id="palantir" width="128" height="128" data-art="${palantirArt}" data-kind="${palantirKind}"></canvas>
        ${hpId ? `<i class="palantir-hp" data-hp-bar style="width:${clampPct(hp, maxHp)}%"></i><span class="sr-only" data-hp-id="${hpId}">${t('hud.hp')}: ${Math.ceil(hp)} / ${maxHp}</span>` : ''}
        ${heroAlive && unit?.kind === 'hero' ? `<i class="palantir-xp" data-xp-bar style="width:${clampPct(hero!.xp, xpForLevel(hero!.level))}%"></i>` : ''}
      </div>
    </div>
    <div class="plot-layer">${plotButtonsHtml(match, view.selected)}</div>
    <div class="dock">${commands}</div>
    <div class="hero-stack">
      <button class="hero-slot ${heroAlive ? 'alive' : 'empty'}" data-act="${heroAlive ? 'hero-select' : 'hero'}" data-tip="${escapeAttr(heroTip)}">
        <img src="${heroArt(p.faction)}" alt="" />
        ${heroAlive ? `<i class="hero-hp"><b style="width:${clampPct(hero!.hp, hero!.maxHp)}%"></b></i>` : ''}
      </button>
    </div>
    <div class="tooltip hidden" id="tooltip"></div>`;
}

function plotCommands(faction: 'humans' | 'orcs', fortress: boolean, plotId: number): string {
  const field: BuildingKind[] = ['house', 'sawmill', 'barracks', 'archery', 'heavy', 'tower'];
  const fortressBtns = fortress
    ? fortressKinds().map((kind) => {
      const cost = BUILDING_COST[kind as 'tower'] ?? { gold: 0 };
      const name = (kind as string) === 'catapult' ? t('building.catapult') : buildingName(kind, faction);
      const desc = (kind as string) === 'catapult' ? t('building.catapult.desc') : buildingDesc(kind, faction);
      const place = kind === 'wall' || kind === 'gate' ? `data-fortress="${kind}" data-plot="${plotId}"` : `data-build="${kind}"`;
      return cmdIcon(place, buildingIcon(kind, faction), name, desc, String(cost.gold), hotkeyFor(kind));
    }).join('')
    : '';
  const fieldBtns = field.filter((kind) => !fortress || !fortressKinds().includes(kind)).map((kind) => {
    const cost = BUILDING_COST[kind as 'house'];
    return cmdIcon(`data-build="${kind}"`, buildingIcon(kind, faction), buildingName(kind, faction), buildingDesc(kind, faction), String(cost.gold), hotkeyFor(kind));
  }).join('');
  return fortressBtns + fieldBtns;
}

function abilityCmd(faction: 'humans' | 'orcs', slot: 0 | 1, cd: number, max: number): string {
  const name = t(`ability.${faction}.${slot}` as MsgKey);
  const desc = t(`ability.${faction}.${slot}.desc` as MsgKey);
  const pct = cd > 0 ? Math.min(100, (cd / max) * 100) : 0;
  const cool = cd > 0 ? t('hud.cooldown', { time: Math.ceil(cd) }) : t('hud.ability');
  return `<button class="cmd" data-act="ab${slot}" data-cd-max="${max}" data-tip="${escapeAttr(`${name}|${desc}|${cool}`)}" ${cd > 0 ? 'disabled' : ''}><img src="${abilityIcon(faction, slot)}" alt="" /><span>${name}</span><small>${cool}</small><i class="cd" style="--cd:${pct}"></i></button>`;
}

function buildingCommands(match: Match, kind: BuildingKind, id: number): string {
  const faction = match.players[0].faction;
  const train = (unit: UnitKind) => {
    const stats = UNIT_STATS[faction][unit];
    return cmdIcon(`data-train="${unit}" data-bid="${id}"`, unitIcon(unit, faction), unitName(unit, faction), unitDesc(unit, faction), String(stats.cost.gold));
  };
  if (kind === 'townhall') return train('builder');
  if (kind === 'barracks') {
    return train('infantry') + cmdIcon(`data-up="fireSwords" data-bid="${id}"`, upgradeIcon('fireSwords'), t('upgrade.fireSwords'), t('upgrade.fireSwords.desc'), String(UPGRADE_COST.fireSwords.gold));
  }
  if (kind === 'archery') {
    return train('archer') + cmdIcon(`data-up="fireArrows" data-bid="${id}"`, upgradeIcon('fireArrows'), t('upgrade.fireArrows'), t('upgrade.fireArrows.desc'), String(UPGRADE_COST.fireArrows.gold));
  }
  if (kind === 'heavy') return train('heavy');
  if (kind === 'mine') {
    const mine = match.building(id);
    const cost = mine && mine.level < 3 ? MINE_UPGRADE_COST[mine.level] : 0;
    return mine && mine.level < 3 ? cmdIcon(`data-mine="${id}"`, upgradeIcon('mine'), t('building.mine.upgrade'), t('building.mine.desc'), String(cost)) : '';
  }
  return '';
}

function cmdIcon(attrs: string, icon: string, label: string, desc: string, cost: string, hotkey?: string): string {
  const tip = `${label}|${desc}|${cost}${hotkey ? ` · ${t('hud.hotkey', { key: hotkey })}` : ''}`;
  return `<button class="cmd" ${attrs} data-tip="${escapeAttr(tip)}"><img src="${icon}" alt="" /><span>${label}</span>${cost ? `<small>${cost}</small>` : ''}${hotkey ? `<i class="hk">${hotkey}</i>` : ''}<i class="cd" style="--cd:0"></i></button>`;
}

function itemCmd(id: ItemId, owned: boolean, gems: number, consumable: boolean): string {
  const name = t(`item.${id}` as MsgKey);
  const desc = t(`item.${id}.desc` as MsgKey);
  const action = owned && consumable ? t('hud.use') : gemCost(gems);
  return `<button class="cmd" data-item="${id}" data-tip="${escapeAttr(`${name}|${desc}|${action}`)}"><img src="${itemIcon(id)}" alt="" /><span>${name}</span><small>${String(gems)}</small><i class="cd" style="--cd:0"></i></button>`;
}

function gemCost(gems: number): string {
  return t(`cost.gem.${gemWord(gems, getLang())}` as MsgKey, { gems });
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
  }

  const heroId = match.players[0].heroId;
  const hero = heroId ? match.unit(heroId) : undefined;
  if (hero?.alive) {
    const xp = root.querySelector<HTMLElement>('[data-xp-bar]');
    if (xp) xp.style.width = `${clampPct(hero.xp, xpForLevel(hero.level))}%`;
    const heroHp = root.querySelector<HTMLElement>('.hero-hp b');
    if (heroHp) heroHp.style.width = `${clampPct(hero.hp, hero.maxHp)}%`;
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
