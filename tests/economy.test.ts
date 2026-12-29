import { describe, expect, it } from 'vitest';
import { START_GOLD, TOWNHALL_INCOME, UNIT_STATS } from '../src/data/balance';
import { Match } from '../src/sim/match';

describe('economy', () => {
  it('starts with a town hall, two builders, and starting gold', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed: 3 });
    expect(match.players[0].gold).toBe(START_GOLD);
    expect(match.units.filter((u) => u.team === 0 && u.kind === 'builder')).toHaveLength(2);
    expect(match.buildings.some((b) => b.team === 0 && b.kind === 'townhall')).toBe(true);
    expect(match.unitCap(0)).toBe(12);
  });

  it('pays town hall income and mine income, and upgrades raise the mine yield', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 3 });
    const before = match.players[0].gold;
    for (let i = 0; i < 50; i++) match.tick();
    expect(match.players[0].gold).toBeGreaterThanOrEqual(before + TOWNHALL_INCOME);

    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    const mine = match.buildings.find((b) => b.kind === 'mine' && b.team === 0);
    expect(mine).toBeTruthy();
    match.issue(0, { type: 'gather', ids: builders.map((b) => b.id), targetId: mine!.id });
    for (const b of builders) {
      b.x = mine!.x;
      b.z = mine!.z;
      b.path = [];
    }
    const mid = match.players[0].gold;
    for (let i = 0; i < 50; i++) match.tick();
    const level1Gain = match.players[0].gold - mid;
    match.players[0].gold = 500;
    expect(match.issue(0, { type: 'upgradeMine', buildingId: mine!.id })).toBe(true);
    for (let i = 0; i < 20 * 11; i++) match.tick();
    expect(mine!.level).toBe(2);
    const after = match.players[0].gold;
    for (let i = 0; i < 50; i++) match.tick();
    expect(match.players[0].gold - after).toBeGreaterThan(level1Gain);
  });

  it('stops mine income when the mine is destroyed', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 8 });
    const mine = match.buildings.find((b) => b.kind === 'mine' && b.team === 0)!;
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    match.issue(0, { type: 'gather', ids: builders.map((b) => b.id), targetId: mine.id });
    for (const b of builders) {
      b.x = mine.x;
      b.z = mine.z;
      b.path = [];
    }
    mine.hp = 0;
    mine.alive = false;
    const before = match.players[0].gold;
    for (let i = 0; i < 50; i++) match.tick();
    const gain = match.players[0].gold - before;
    expect(gain).toBeLessThanOrEqual(TOWNHALL_INCOME * 2 + 1);
  });

  it('refuses a squad when the unit cap is full', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed: 4 });
    match.players[0].gold = 999;
    const plot = match.map.plots.find((p) => p.team === 0 && match.canPlacePlot(0, p.id, 'barracks'))!;
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'barracks', plotId: plot.id })).toBe(true);
    const barracks = match.buildings.find((b) => b.team === 0 && b.kind === 'barracks')!;
    barracks.progress = 1;
    barracks.hp = barracks.maxHp;
    match.players[0].gold = 999;
    expect(match.issue(0, { type: 'train', buildingId: barracks.id, unit: 'infantry' })).toBe(true);
    expect(match.issue(0, { type: 'train', buildingId: barracks.id, unit: 'infantry' })).toBe(false);
    expect(UNIT_STATS.humans.infantry.cost.gold).toBe(50);
  });

  it('lets builders raise a wall', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed: 2 });
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    const th = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    match.players[0].gold = 200;
    expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'wall', x: th.x + 8, z: th.z })).toBe(true);
    expect(match.buildings.some((b) => b.kind === 'wall' && b.team === 0)).toBe(true);
  });
});
