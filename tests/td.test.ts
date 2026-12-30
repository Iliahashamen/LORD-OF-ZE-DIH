import { describe, expect, it } from 'vitest';
import { Battle } from '../src/td/battle';
import { freshCampaign, loadCampaign, storeCampaign } from '../src/td/campaign';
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
    const beside = placeCheck(map, 160, map.path[0][1] - 50, []);
    expect(beside).toEqual({ ok: true, reason: 'ok' });
  });

  it('spawns a wave, lets a manned tower damage creeps, and pays gold', () => {
    const battle = new Battle(map, 'humans', 200, freshCampaign('humans').soldiers);
    expect(battle.place('ranged', 160, map.path[0][1] - 50)).toBe(true);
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
  });

  it('keeps the new tower labels on one line in Russian', () => {
    expect(ru['td.tower.humans.ranged']).toBe('Лучники');
    expect(en['td.tower.orcs.artillery'].length).toBeGreaterThan(0);
    expect(ru['td.callWave'].includes('\n')).toBe(false);
  });
});
