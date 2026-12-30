import { describe, expect, it } from 'vitest';
import { FEED_PER_SQUAD, START } from '../src/campaign/balance';
import { canPlace, farmFood, placeBuilding } from '../src/campaign/buildings';
import { applyBattleResult, applyIncome, canAttack, districtStatus, feedArmy, feedCost, incomeTick, nextDistrict } from '../src/campaign/economy';
import { heal, livingCount, recruit, recruitCost } from '../src/campaign/roster';
import { clearCampaign, loadCampaign, storeCampaign } from '../src/campaign/save';
import { freshCampaign } from '../src/campaign/state';

describe('campaign economy', () => {
  it('starts with gold, food, gems, and a small army', () => {
    const state = freshCampaign();
    expect(state.resources).toEqual(START);
    expect(state.roster.squads).toHaveLength(3);
    expect(livingCount(state)).toBe(18);
    expect(nextDistrict(state)).toBe('farms');
    expect(districtStatus(state, 'hall')).toBe('locked');
  });

  it('pays keep income and extra farm food beside a field', () => {
    const state = freshCampaign();
    const keepOnly = incomeTick(state);
    expect(keepOnly.gold).toBe(8);
    expect(keepOnly.food).toBe(4);
    expect(placeBuilding(state, 'farm', 2.45, 3.15)).toBe(true);
    expect(START.gold).toBeGreaterThanOrEqual(150);
    const farm = state.buildings.find((building) => building.kind === 'farm')!;
    expect(farmFood(farm)).toBe(10);
    const after = incomeTick(state);
    expect(after.food).toBe(14);
  });

  it('pays market gold on the between-battle tick', () => {
    const state = freshCampaign();
    expect(placeBuilding(state, 'market', 6.0, 7.4)).toBe(true);
    const gold = state.resources.gold;
    const tick = applyIncome(state);
    expect(tick.gold).toBe(20);
    expect(state.resources.gold).toBe(gold + 20);
  });

  it('rejects overlapping footprints and spots outside the build radius', () => {
    const state = freshCampaign();
    expect(canPlace(state, 'farm', 3.2, 7.4).reason).toBe('overlap');
    expect(canPlace(state, 'tower', 12.5, 10.5).reason).toBe('radius');
    expect(canPlace(state, 'farm', 0.2, 0.2).reason).toBe('bounds');
    expect(canPlace(state, 'tower', 1.25, 2.35).reason).toBe('field');
    expect(placeBuilding(state, 'farm', 5.7, 6.3)).toBe(true);
    expect(canPlace(state, 'market', 5.8, 6.4).ok).toBe(false);
    expect(canPlace(state, 'tower', 5.7, 7.9).reason).toBe('overlap');
  });

  it('feeds squads and leaves the army hungry when food is short', () => {
    const state = freshCampaign();
    expect(feedCost(state)).toBe(3 * FEED_PER_SQUAD);
    expect(feedArmy(state)).toBe(true);
    expect(state.fed).toBe(true);
    state.resources.food = 1;
    expect(feedArmy(state)).toBe(false);
    expect(state.fed).toBe(false);
  });

  it('recruits cheaper after a barracks and unlocks lancers', () => {
    const state = freshCampaign();
    const dear = recruitCost(state, 'infantry');
    expect(recruit(state, 'lancers')).toBe(false);
    expect(placeBuilding(state, 'barracks', 6.1, 8.6)).toBe(true);
    expect(recruitCost(state, 'infantry')).toBeLessThan(dear);
    state.resources.gold = 200;
    expect(recruit(state, 'lancers')).toBe(true);
    expect(state.roster.squads.some((squad) => squad.type === 'lancers')).toBe(true);
  });

  it('heals wounded squads for gold and keeps permadeath losses', () => {
    const state = freshCampaign();
    state.roster.squads[0].hp = 40;
    const cost = state.roster.squads[0].count * 4;
    const gold = state.resources.gold;
    expect(heal(state)).toBe(true);
    expect(state.resources.gold).toBe(gold - cost);
    expect(state.roster.squads[0].hp).toBe(100);
    applyBattleResult(state, {
      districtId: 'farms',
      won: false,
      survivors: [{ type: 'infantry', count: 2, hp: 55, xp: 1 }],
      lostSoldiers: 8,
      lootGold: 4,
      itemsLost: [],
    });
    expect(livingCount(state)).toBe(2);
    expect(state.roster.squads[0].hp).toBe(55);
  });

  it('conquers farms first, then the hall, and autosaves the campaign', () => {
    clearCampaign();
    const state = freshCampaign();
    expect(canAttack(state, 'hall')).toBe(false);
    applyBattleResult(state, {
      districtId: 'farms',
      won: true,
      survivors: state.roster.squads,
      lostSoldiers: 0,
      lootGold: 12,
      itemsLost: [],
    });
    expect(state.districts.find((district) => district.id === 'farms')?.conquered).toBe(true);
    expect(nextDistrict(state)).toBe('hall');
    storeCampaign(state);
    const loaded = loadCampaign();
    expect(loaded?.districts.find((district) => district.id === 'farms')?.conquered).toBe(true);
    expect(loaded?.resources.gold).toBe(state.resources.gold);
    applyBattleResult(state, {
      districtId: 'hall',
      won: true,
      survivors: state.roster.squads,
      lostSoldiers: 0,
      lootGold: 20,
      itemsLost: [],
    });
    expect(state.won).toBe(true);
  });

  it('supports a two-district run without stalling or flooding the treasury', () => {
    const state = freshCampaign();
    expect(placeBuilding(state, 'farm', 2.45, 3.15)).toBe(true);
    expect(placeBuilding(state, 'market', 6.0, 7.4)).toBe(true);
    expect(feedArmy(state)).toBe(true);
    applyBattleResult(state, {
      districtId: 'farms',
      won: true,
      survivors: state.roster.squads.map((squad) => ({ ...squad, count: Math.max(1, squad.count - 1) })),
      lostSoldiers: 3,
      lootGold: 10,
      itemsLost: [],
    });
    expect(state.resources.gold).toBeGreaterThan(40);
    expect(state.resources.gold).toBeLessThan(280);
    expect(recruit(state, 'infantry')).toBe(true);
    expect(placeBuilding(state, 'barracks', 8.4, 9.2)).toBe(true);
    expect(placeBuilding(state, 'tower', 1.6, 9.8)).toBe(true);
    expect(feedArmy(state)).toBe(true);
    applyBattleResult(state, {
      districtId: 'hall',
      won: true,
      survivors: state.roster.squads,
      lostSoldiers: 2,
      lootGold: 16,
      itemsLost: [],
    });
    expect(state.won).toBe(true);
    expect(state.resources.gold).toBeGreaterThan(30);
    expect(state.resources.food).toBeGreaterThan(4);
    expect(state.resources.gold).toBeLessThan(420);
  });
});
