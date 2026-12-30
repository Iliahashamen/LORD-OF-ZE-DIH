import { BARRACKS_DISCOUNT, HEAL_GOLD_PER_SOLDIER, MAX_HP, MAX_SQUAD, RECRUIT_GOLD } from './balance';
import { hasBarracks } from './buildings';
import type { CampaignState, Squad, SquadType } from './types';

export function livingCount(state: CampaignState): number {
  return state.roster.squads.reduce((sum, squad) => sum + squad.count, 0);
}

export function woundedCount(state: CampaignState): number {
  return state.roster.squads.reduce((sum, squad) => sum + (squad.hp < MAX_HP ? squad.count : 0), 0);
}

export function recruitCost(state: CampaignState, type: SquadType): number {
  const base = RECRUIT_GOLD[type];
  return hasBarracks(state) ? Math.ceil(base * BARRACKS_DISCOUNT) : base;
}

export function canRecruitType(state: CampaignState, type: SquadType): boolean {
  if (type === 'infantry' || type === 'archers') return true;
  return hasBarracks(state);
}

export function recruit(state: CampaignState, type: SquadType): boolean {
  if (!canRecruitType(state, type)) return false;
  const cost = recruitCost(state, type);
  if (state.resources.gold < cost) return false;
  const open = state.roster.squads.find((squad) => squad.type === type && squad.count < MAX_SQUAD && squad.hp >= MAX_HP);
  state.resources.gold -= cost;
  if (open) open.count += 1;
  else state.roster.squads.push({ type, count: 1, hp: MAX_HP, xp: 0 });
  return true;
}

export function healCost(state: CampaignState): number {
  return woundedCount(state) * HEAL_GOLD_PER_SOLDIER;
}

export function heal(state: CampaignState): boolean {
  const cost = healCost(state);
  if (cost <= 0 || state.resources.gold < cost) return false;
  state.resources.gold -= cost;
  for (const squad of state.roster.squads) squad.hp = MAX_HP;
  return true;
}

export function applySurvivors(state: CampaignState, survivors: Squad[]): number {
  const before = livingCount(state);
  state.roster.squads = survivors
    .map((squad) => ({
      type: squad.type,
      count: Math.max(0, Math.min(MAX_SQUAD, Math.floor(squad.count))),
      hp: Math.max(1, Math.min(MAX_HP, Math.round(squad.hp))),
      xp: Math.max(0, Math.floor(squad.xp)),
    }))
    .filter((squad) => squad.count > 0);
  return Math.max(0, before - livingCount(state));
}

export function grantMilitia(state: CampaignState): void {
  if (livingCount(state) > 0) return;
  state.roster.squads = [{ type: 'infantry', count: 3, hp: 70, xp: 0 }];
}
