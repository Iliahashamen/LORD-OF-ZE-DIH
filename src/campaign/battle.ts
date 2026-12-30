import { UNFED_DAMAGE } from './balance';
import { towerDefense } from './economy';
import type { BattleResult, CampaignState, DistrictId, Squad } from './types';

export interface FightUnit {
  side: 0 | 1;
  type: string;
  count: number;
  hp: number;
  x: number;
  y: number;
}

function power(squad: Squad, fed: boolean): number {
  const typeMul = squad.type === 'cavalry' ? 1.35 : squad.type === 'lancers' ? 1.2 : squad.type === 'archers' ? 1.1 : 1;
  const hunger = fed ? 1 : UNFED_DAMAGE;
  return squad.count * (squad.hp / 100) * typeMul * hunger * (1 + squad.xp * 0.04);
}

function enemyArmy(id: DistrictId): Squad[] {
  if (id === 'hall') {
    return [
      { type: 'infantry', count: 5, hp: 100, xp: 1 },
      { type: 'archers', count: 4, hp: 100, xp: 1 },
      { type: 'lancers', count: 3, hp: 100, xp: 2 },
    ];
  }
  return [
    { type: 'infantry', count: 4, hp: 90, xp: 0 },
    { type: 'archers', count: 3, hp: 90, xp: 0 },
  ];
}

export function resolveBattle(state: CampaignState, districtId: DistrictId): BattleResult {
  const fed = state.fed;
  const ours = state.roster.squads.reduce((sum, squad) => sum + power(squad, fed), 0);
  const theirs = enemyArmy(districtId).reduce((sum, squad) => sum + power(squad, true), 0);
  const defense = districtId === 'hall' ? 1 - towerDefense(state) * 0.35 : 1;
  const ratio = ours / Math.max(1, theirs * defense);
  const won = ratio >= 0.82;
  const lossRate = won ? Math.min(0.45, 0.18 / Math.max(0.7, ratio)) : Math.min(0.7, 0.42 + (1 - ratio) * 0.2);
  const survivors: Squad[] = [];
  let lost = 0;
  for (const squad of state.roster.squads) {
    const dead = Math.min(squad.count, Math.round(squad.count * lossRate * (0.7 + Math.random() * 0.5)));
    const count = squad.count - dead;
    lost += dead;
    if (count <= 0) continue;
    survivors.push({
      type: squad.type,
      count,
      hp: Math.max(28, Math.round(squad.hp * (won ? 0.72 : 0.5))),
      xp: squad.xp + (won ? 1 : 0),
    });
  }
  return {
    districtId,
    won,
    survivors,
    lostSoldiers: lost,
    lootGold: won ? (districtId === 'hall' ? 28 : 16) : 6,
    itemsLost: [],
  };
}

export function enemyPreview(districtId: DistrictId): Squad[] {
  return enemyArmy(districtId);
}
