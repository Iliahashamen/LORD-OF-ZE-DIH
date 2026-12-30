import { defenderFaction } from './factions';
import { unitById } from './units';
import type { DistrictDef, DistrictDefender, DistrictId, PlayableFactionId, SquadCard } from './types';

export const DISTRICT_IDS: readonly DistrictId[] = ['farms', 'castle-gate'];

/**
 * Two-fight demo. Farms is the opener. Castle gate is the assault.
 * Army cap grows by one squad after Farms, not by a long conquest chain.
 */
export const DISTRICTS: Record<DistrictId, DistrictDef> = {
  farms: {
    id: 'farms',
    town: 'rizhon',
    order: 1,
    name: { en: 'Farms', ru: 'Фермы' },
    armyCap: 3,
    garrisonHumans: [
      { unitId: 'militia', count: 12 },
      { unitId: 'archers', count: 10 },
      { unitId: 'spearmen', count: 10 },
    ],
    garrisonOrcs: [
      { unitId: 'grunts', count: 10 },
      { unitId: 'axeThrowers', count: 8 },
      { unitId: 'wolfRiders', count: 6 },
    ],
  },
  'castle-gate': {
    id: 'castle-gate',
    town: 'rizhon',
    order: 2,
    name: { en: 'Castle gate', ru: 'Ворота замка' },
    armyCap: 4,
    garrisonHumans: [
      { unitId: 'swordsmen', count: 10 },
      { unitId: 'spearmen', count: 10 },
      { unitId: 'archers', count: 10 },
      { unitId: 'knights', count: 6 },
    ],
    garrisonOrcs: [
      { unitId: 'grunts', count: 10 },
      { unitId: 'brutes', count: 4 },
      { unitId: 'axeThrowers', count: 8 },
      { unitId: 'wolfRiders', count: 6 },
    ],
  },
};

const ALIASES: Record<string, DistrictId> = {
  farms: 'farms',
  'rizhon-farms': 'farms',
  farm: 'farms',
  'castle-gate': 'castle-gate',
  'rizhon-castle-gate': 'castle-gate',
  'rizhon-gate': 'castle-gate',
  gate: 'castle-gate',
  castle: 'castle-gate',
  hall: 'castle-gate',
  'rizhon-hall': 'castle-gate',
};

export function resolveDistrictId(raw: string): DistrictId {
  const id = ALIASES[raw];
  if (!id) throw new Error(`Unknown district ${raw}`);
  return id;
}

export function districtById(raw: string): DistrictDef {
  return DISTRICTS[resolveDistrictId(raw)];
}

export function armyCapForDistrict(raw: string): number {
  return districtById(raw).armyCap;
}

/** Cap after a win: Farms raises the castle fight from 3 squads to 4. */
export function armyCapAfterWin(districtId: DistrictId): number {
  return districtId === 'farms' ? DISTRICTS['castle-gate'].armyCap : DISTRICTS['castle-gate'].armyCap;
}

export function enemyGarrison(player: PlayableFactionId, districtRaw: string): DistrictDefender[] {
  const district = districtById(districtRaw);
  const enemy = defenderFaction(player);
  const rows = enemy === 'humans' ? district.garrisonHumans : district.garrisonOrcs;
  return rows.map((row) => ({ ...row }));
}

export function enemyPreviewCards(player: PlayableFactionId, districtRaw: string): SquadCard[] {
  return enemyGarrison(player, districtRaw).map((row) => {
    const unit = unitById(row.unitId);
    const maxHp = unit.hp * row.count;
    return { unitId: row.unitId, count: row.count, hp: maxHp, maxHp };
  });
}

export function nextDistrict(current: DistrictId): DistrictId | null {
  return current === 'farms' ? 'castle-gate' : null;
}
