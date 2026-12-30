import { defenderFaction } from './factions';
import { applyAura, heroById } from './heroes';
import {
  heroArmor,
  heroDamage,
  incomingHeroDamage,
  kokayinaPulse,
  lootGold,
  relicById,
} from './relics';
import { districtById, enemyPreviewCards, resolveDistrictId } from './districts';
import { unitById } from './units';
import type {
  Ability,
  ArmyPrepLoadout,
  DistrictId,
  HeroId,
  PlayableFactionId,
  RelicId,
  SquadCard,
  UnitId,
} from './types';

/** Battle PR #57 still speaks pawn/warrior/archer/lancer/monk. */
export type BattleUnitKind = 'warrior' | 'archer' | 'lancer' | 'monk' | 'pawn' | 'hero' | 'boss';
export type BattleDistrictId = 'farms' | 'market' | 'barracks' | 'hall';
export type BattleHeroKey = 'king-pupsik' | 'zazi-bazazi' | HeroId;

export interface BattleSoldierConfig {
  id: string;
  hp: number;
  maxHp: number;
}

export interface BattleSquadConfig {
  id: string;
  kind: BattleUnitKind;
  unitId: UnitId;
  soldiers: BattleSoldierConfig[];
  damage: number;
  range: number;
  speed: number;
  armor: number;
  attackSpeedMul: number;
}

export interface BattleHeroConfig {
  id: BattleHeroKey;
  heroId: HeroId;
  name: string;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  damageTakenMul: number;
  abilities: readonly Ability[];
}

export interface BattleItemConfig {
  id: RelicId;
  goldLootMul: number;
  damageMul: number;
  armorAdd: number;
  healFrac: number;
  attackSpeedMul: number;
  crashAttackSpeedMul: number;
  duration: number;
  crashDuration: number;
  damageTakenMul: number;
}

export interface ConquestBattleConfig {
  districtId: BattleDistrictId;
  conquestDistrictId: DistrictId;
  playerFaction: PlayableFactionId;
  enemyFaction: PlayableFactionId;
  playerSquads: BattleSquadConfig[];
  enemySquads: BattleSquadConfig[];
  hero: BattleHeroConfig;
  items: RelicId[];
  itemEffects: BattleItemConfig[];
  lootGoldMul: number;
  foodCost: number;
}

const KIND_OF: Record<UnitId, BattleUnitKind> = {
  militia: 'pawn',
  swordsmen: 'warrior',
  archers: 'archer',
  spearmen: 'lancer',
  knights: 'lancer',
  monk: 'monk',
  grunts: 'warrior',
  axeThrowers: 'archer',
  brutes: 'warrior',
  wolfRiders: 'lancer',
  shaman: 'monk',
};

export function battleDistrictId(raw: string): BattleDistrictId {
  return resolveDistrictId(raw) === 'farms' ? 'farms' : 'hall';
}

export function battleHeroKey(heroId: HeroId): BattleHeroKey {
  if (heroId === 'kingPupsik') return 'king-pupsik';
  if (heroId === 'zaziBazazi') return 'zazi-bazazi';
  return heroId;
}

function squadConfig(card: SquadCard, index: number, side: 'p' | 'e', heroId: HeroId | null, items: readonly RelicId[]): BattleSquadConfig {
  const unit = unitById(card.unitId);
  const aura = heroId ? applyAura(unit, heroId) : unit;
  const sword = items.includes('megaBihSword') && side === 'p' ? 1 : 1;
  const kipa = items.includes('jacobsKipa') && side === 'p' ? 3 : 0;
  const perHp = Math.max(1, Math.round(card.maxHp / Math.max(1, card.count)));
  const live = Math.max(1, Math.round((card.hp / Math.max(1, card.maxHp)) * card.count));
  return {
    id: `${side}${index + 1}`,
    kind: KIND_OF[card.unitId],
    unitId: card.unitId,
    soldiers: Array.from({ length: live }, (_, i) => ({
      id: `${side}${index + 1}-${i + 1}`,
      hp: perHp,
      maxHp: perHp,
    })),
    damage: Math.round(aura.damage * sword * 10) / 10,
    range: aura.range,
    speed: aura.speed,
    armor: aura.armor + kipa,
    attackSpeedMul: heroId ? (heroById(heroId).aura.attackSpeedMul ?? 1) : 1,
  };
}

function itemConfig(id: RelicId): BattleItemConfig {
  const effect = relicById(id).effect;
  return {
    id,
    goldLootMul: effect.goldLootMul ?? 1,
    damageMul: effect.damageMul ?? 1,
    armorAdd: effect.armorAdd ?? 0,
    healFrac: effect.healFrac ?? 0,
    attackSpeedMul: effect.attackSpeedMul ?? 1,
    crashAttackSpeedMul: effect.crashAttackSpeedMul ?? 1,
    duration: effect.duration ?? 0,
    crashDuration: effect.crashDuration ?? 0,
    damageTakenMul: effect.damageTakenMul ?? 1,
  };
}

export function buildBattleConfig(loadout: ArmyPrepLoadout, faction: PlayableFactionId): ConquestBattleConfig {
  const district = districtById(loadout.districtId);
  const hero = heroById(loadout.heroId);
  const items = loadout.items.slice(0, 2);
  const heroBase = { hp: 160, damage: 18, armor: 4, speed: 5, range: 1.4 };
  const withAura = applyAura(heroBase, hero.id);
  const heroHp = withAura.hp;
  return {
    districtId: battleDistrictId(district.id),
    conquestDistrictId: district.id,
    playerFaction: faction,
    enemyFaction: defenderFaction(faction),
    playerSquads: loadout.squads.map((card, index) => squadConfig(card, index, 'p', hero.id, items)),
    enemySquads: enemyPreviewCards(faction, district.id).map((card, index) => squadConfig(card, index, 'e', null, [])),
    hero: {
      id: battleHeroKey(hero.id),
      heroId: hero.id,
      name: hero.name,
      hp: heroHp,
      maxHp: heroHp,
      damage: heroDamage(withAura.damage, items),
      armor: heroArmor(withAura.armor, items),
      damageTakenMul: incomingHeroDamage(100, items) / 100,
      abilities: hero.abilities,
    },
    items,
    itemEffects: items.map(itemConfig),
    lootGoldMul: lootGold(100, items) / 100,
    foodCost: loadout.foodCost,
  };
}

export function kokayinaAttackSpeed(elapsed: number, items: readonly RelicId[]): number {
  if (!items.includes('kokayina')) return 1;
  return kokayinaPulse(elapsed).attackSpeedMul;
}
