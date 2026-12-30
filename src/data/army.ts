import { armyCapForDistrict } from './districts';
import { HERO_ITEM_SLOTS } from './relics';
import { unitById } from './units';
import type { HeroId, PlayableFactionId, RelicId, SquadCard, UnitId } from './types';

export const START_ARMY_CAP = 3;
export const CASTLE_ARMY_CAP = 4;

export function foodCostOf(squads: readonly Pick<SquadCard, 'unitId'>[]): number {
  return squads.reduce((sum, squad) => sum + unitById(squad.unitId).food, 0);
}

export function goldValueOf(squads: readonly Pick<SquadCard, 'unitId'>[]): number {
  return squads.reduce((sum, squad) => sum + unitById(squad.unitId).cost, 0);
}

export function makeSquadCard(unitId: UnitId, count?: number, hp?: number): SquadCard {
  const unit = unitById(unitId);
  const size = count ?? unit.squadSize;
  const maxHp = unit.hp * size;
  return { unitId, count: size, hp: hp ?? maxHp, maxHp };
}

export function startingRoster(faction: PlayableFactionId): SquadCard[] {
  if (faction === 'humans') {
    return [
      makeSquadCard('militia'),
      makeSquadCard('swordsmen'),
      makeSquadCard('archers'),
      makeSquadCard('spearmen'),
      makeSquadCard('knights'),
      makeSquadCard('monk'),
    ];
  }
  return [
    makeSquadCard('grunts'),
    makeSquadCard('axeThrowers'),
    makeSquadCard('brutes'),
    makeSquadCard('wolfRiders'),
    makeSquadCard('shaman'),
  ];
}

export interface LoadoutCheck {
  ok: boolean;
  reason: 'ok' | 'empty' | 'cap' | 'food' | 'hero' | 'items' | 'faction';
}

export function validateLoadout(input: {
  faction: PlayableFactionId;
  districtId: string;
  squads: readonly SquadCard[];
  heroId: HeroId | null;
  items: readonly RelicId[];
  food: number;
  unlockedHeroes: readonly HeroId[];
}): LoadoutCheck {
  if (!input.squads.length) return { ok: false, reason: 'empty' };
  if (input.squads.length > armyCapForDistrict(input.districtId)) return { ok: false, reason: 'cap' };
  if (input.squads.some((squad) => unitById(squad.unitId).faction !== input.faction)) {
    return { ok: false, reason: 'faction' };
  }
  if (foodCostOf(input.squads) > input.food) return { ok: false, reason: 'food' };
  if (!input.heroId || !input.unlockedHeroes.includes(input.heroId)) return { ok: false, reason: 'hero' };
  if (input.items.length > HERO_ITEM_SLOTS) return { ok: false, reason: 'items' };
  if (new Set(input.items).size !== input.items.length) return { ok: false, reason: 'items' };
  return { ok: true, reason: 'ok' };
}
