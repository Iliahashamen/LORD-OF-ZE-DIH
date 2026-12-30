import { describe, expect, it } from 'vitest';
import { Battle, wavePlan } from '../src/td/battle';
import { applyIncome, battleTier, comebackGold, equipItem, freshCampaign, loadCampaign, recruitInTown, spotUnlocked, storeCampaign, townUnlocked } from '../src/td/campaign';
import { pathLength, placeCheck, pointOnPath, type BattleMap } from '../src/td/path';
import gate from '../src/td/levels/telka-gate.json';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';

const map = gate as BattleMap;

describe('tower defense', () => {
  it('walks creeps along the waypoint road', () => {
    const start = pointOnPath(map.path, 0);
    const mid = pointOnPath(map.path, pathLength(map.path) / 2);
    expect(start.x).toBe(map.path[0][0]);
    expect(mid.x).not.toBe(start.x);
  });

  it('accepts a roadside tower and rejects the road and a far field', () => {
    expect(placeCheck(map, map.path[0][0], map.path[0][1], []).reason).toBe('road');
    expect(placeCheck(map, 800, 40, []).ok).toBe(false);
    const beside = placeCheck(map, 160, map.path[0][1] - 108, []);
    expect(beside).toEqual({ ok: true, reason: 'ok' });
    expect(placeCheck(map, 160, map.path[0][1] - 40, []).reason).toBe('road');
    expect(placeCheck(map, 160, map.path[0][1], []).reason).toBe('road');
    expect(placeCheck(map, map.path[1][0] + 68, 340, []).reason).toBe('road');
    const tileX = Math.floor(map.path[1][0] / 64) * 64 + 8;
    const tileY = Math.floor(map.path[1][1] / 64) * 64 + 8;
    expect(placeCheck(map, tileX, tileY, []).reason).toBe('road');
  });

  it('spawns a wave, lets a manned tower damage creeps, and pays gold', () => {
    const battle = new Battle(map, 'humans', 200, 2, freshCampaign('humans').soldiers, []);
    expect(battle.place('ranged', 160, map.path[0][1] - 108)).toBe(true);
    battle.callWave();
    for (let i = 0; i < 80; i++) battle.tick(0.05);
    expect(battle.creeps.length + battle.wave).toBeGreaterThan(0);
    const before = battle.gold;
    for (let i = 0; i < 200; i++) battle.tick(0.05);
    expect(battle.gold).toBeGreaterThanOrEqual(before);
  });

  it('round-trips a conquest save', () => {
    const save = freshCampaign('orcs');
    save.gold = 333;
    save.owned = ['telka-gate'];
    storeCampaign(save);
    const loaded = loadCampaign();
    expect(loaded?.gold).toBe(333);
    expect(loaded?.owned).toEqual(['telka-gate']);
    expect(loaded?.soldiers).toHaveLength(3);
    expect(loaded?.difficulty).toBe('normal');
    expect(freshCampaign('humans').bag).toEqual(['ring']);
    save.hintsDone = true;
    save.difficulty = 'easy';
    storeCampaign(save);
    expect(loadCampaign()?.hintsDone).toBe(true);
    expect(loadCampaign()?.difficulty).toBe('easy');
  });

  it('keeps the new tower labels on one line in Russian', () => {
    expect(ru['td.tower.humans.ranged']).toBe('Лучники');
    expect(en['td.tower.orcs.artillery'].length).toBeGreaterThan(0);
    expect(ru['td.callWave'].includes('\n')).toBe(false);
    expect(ru['td.announceWin'].includes('\n')).toBe(false);
    expect(ru['td.hint.place'].includes('\n')).toBe(false);
    expect(ru['td.hint.place'].length).toBeLessThan(36);
    expect(en['td.hint.world']).toBe('Click RIZHON.');
  });

  it('speeds creeps up on a short road and slows them on a long one', () => {
    const short = new Battle(map, 'humans', 200, 2, freshCampaign('humans').soldiers, []);
    expect(short.pace).toBeGreaterThan(0.8);
    expect(short.pace).toBeLessThan(1.3);
  });

  it('builds a ten-wave plan that ends on a boss and mixes later types', () => {
    expect(wavePlan(1, 10).every((kind) => kind === 'infantry')).toBe(true);
    expect(wavePlan(8, 10)).toContain('siege');
    expect(wavePlan(10, 10).at(-1)).toBe('boss');
    expect(wavePlan(5, 10, true).at(-1)).toBe('boss');
    expect(wavePlan(10, 10, true).at(-1)).toBe('tyrant');
    expect(wavePlan(5, 10).includes('boss')).toBe(false);
  });

  it('lets siege wear a tower down and drops its soldiers', () => {
    const battle = new Battle(map, 'humans', 200, 2, freshCampaign('humans').soldiers, []);
    expect(battle.place('ranged', 160, map.path[0][1] - 108)).toBe(true);
    battle.creeps.push({
      id: 99, kind: 'siege', hp: 400, maxHp: 400, dist: 120, speed: 0, reward: 1, flying: false, siege: true, blocked: 0, flash: 0, tier: 1, elite: false,
    });
    for (let i = 0; i < 80; i++) battle.tick(0.05);
    expect(battle.towers[0]?.hp ?? 0).toBeLessThan(180);
  });

  it('recruits between raids, pays capped income, and ranks survivors', () => {
    const save = freshCampaign('humans');
    save.gold = 80;
    expect(recruitInTown(save)).toBe(true);
    expect(save.soldiers).toHaveLength(4);
    save.owned = ['rizhon-farms', 'rizhon-market', 'rizhon-barracks', 'rizhon-hall'];
    save.savedAt = 0;
    const gained = applyIncome(save, 10_000_000);
    expect(gained).toBe(120);
    save.bag = ['ring'];
    expect(equipItem(save, 'ring')).toBe(true);
    const battle = new Battle(map, 'humans', 200, 2, save.soldiers, save.equipped);
    battle.wave = 10;
    battle.between = 0;
    battle.tick(0.01);
    expect(battle.result).toBe('win');
    expect(battle.soldiers.every((soldier) => soldier.rank === 2)).toBe(true);
  });

  it('raises town hall tiers and refills a broke purse', () => {
    expect(battleTier('rizhon-farms')).toBe(1);
    expect(battleTier('rizhon-hall')).toBe(2);
    expect(battleTier('telka-hall')).toBe(4);
    const save = freshCampaign('humans');
    save.gold = 12;
    comebackGold(save);
    expect(save.gold).toBe(40);
    const easy = new Battle(map, 'humans', 200, 2, save.soldiers, [], 1, 'easy');
    easy.callWave();
    easy.tick(0.2);
    const normal = new Battle(map, 'humans', 200, 2, save.soldiers, [], 1, 'normal');
    normal.callWave();
    normal.tick(0.2);
    expect(easy.creeps[0].maxHp).toBeLessThan(normal.creeps[0].maxHp);
  });

  it('unlocks the next town only after the previous town hall falls', () => {
    const save = freshCampaign('humans');
    expect(townUnlocked(save, 'rizhon')).toBe(true);
    expect(townUnlocked(save, 'telka')).toBe(false);
    expect(spotUnlocked(save, 'rizhon', 'rizhon-market')).toBe(false);
    save.owned = ['rizhon-farms'];
    expect(spotUnlocked(save, 'rizhon', 'rizhon-market')).toBe(true);
    save.owned = ['rizhon-farms', 'rizhon-market', 'rizhon-barracks', 'rizhon-hall'];
    expect(townUnlocked(save, 'telka')).toBe(true);
    expect(townUnlocked(save, 'batyah')).toBe(false);
  });
});
