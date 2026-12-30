import {
  BUILDINGS,
  COMEBACK_FOOD,
  COMEBACK_GOLD,
  DISTRICT_ORDER,
  FEED_PER_SQUAD,
  TOWER_LOSS_CUT,
} from './balance';
import { farmFood, towerCount } from './buildings';
import { grantMilitia, livingCount } from './roster';
import type { BattleResult, CampaignState, DistrictId } from './types';

export interface IncomeTick {
  gold: number;
  food: number;
  byBuilding: { id: number; kind: string; gold: number; food: number }[];
}

/** Between-battle production from completed town buildings. */
export function incomeTick(state: CampaignState): IncomeTick {
  const byBuilding = state.buildings.map((building) => {
    if (building.kind === 'farm') return { id: building.id, kind: building.kind, gold: 0, food: farmFood(building) };
    const def = BUILDINGS[building.kind];
    return { id: building.id, kind: building.kind, gold: def.goldTick, food: def.foodTick };
  });
  return {
    gold: byBuilding.reduce((sum, row) => sum + row.gold, 0),
    food: byBuilding.reduce((sum, row) => sum + row.food, 0),
    byBuilding,
  };
}

export function applyIncome(state: CampaignState): IncomeTick {
  const tick = incomeTick(state);
  state.resources.gold += tick.gold;
  state.resources.food += tick.food;
  return tick;
}

export function feedCost(state: CampaignState): number {
  return state.roster.squads.length * FEED_PER_SQUAD;
}

export function feedArmy(state: CampaignState): boolean {
  const cost = feedCost(state);
  if (state.resources.food < cost) {
    state.fed = false;
    return false;
  }
  state.resources.food -= cost;
  state.fed = true;
  return true;
}

export function nextDistrict(state: CampaignState): DistrictId | null {
  for (const id of DISTRICT_ORDER) {
    const district = state.districts.find((entry) => entry.id === id);
    if (district && !district.conquered) return id;
  }
  return null;
}

export function districtStatus(state: CampaignState, id: DistrictId): 'conquered' | 'next' | 'locked' {
  const district = state.districts.find((entry) => entry.id === id);
  if (district?.conquered) return 'conquered';
  return nextDistrict(state) === id ? 'next' : 'locked';
}

export function canAttack(state: CampaignState, id: DistrictId): boolean {
  return districtStatus(state, id) === 'next' && livingCount(state) > 0;
}

export function applyBattleResult(state: CampaignState, result: BattleResult): IncomeTick {
  const lost = result.lostSoldiers;
  state.roster.squads = result.survivors
    .map((squad) => ({ ...squad, count: Math.max(0, squad.count) }))
    .filter((squad) => squad.count > 0);
  if (result.itemsLost.length) {
    state.bag = state.bag.filter((item) => !result.itemsLost.includes(item));
    state.equipped = state.equipped.filter((item) => !result.itemsLost.includes(item));
  }
  state.resources.gold += Math.max(0, result.lootGold);
  if (result.won) {
    const district = state.districts.find((entry) => entry.id === result.districtId);
    if (district && !district.conquered) {
      district.conquered = true;
      state.resources.gold += district.reward.gold;
      state.resources.food += district.reward.food;
      state.resources.gems += district.reward.gems;
    }
  }
  const tick = applyIncome(state);
  state.battlesFought += 1;
  state.fed = false;
  if (livingCount(state) === 0) grantMilitia(state);
  if (state.resources.gold < COMEBACK_GOLD) state.resources.gold = COMEBACK_GOLD;
  if (state.resources.food < 4) state.resources.food += COMEBACK_FOOD;
  state.won = state.districts.every((district) => district.conquered);
  void lost;
  return tick;
}

export function towerDefense(state: CampaignState): number {
  return Math.min(0.5, towerCount(state) * TOWER_LOSS_CUT);
}
