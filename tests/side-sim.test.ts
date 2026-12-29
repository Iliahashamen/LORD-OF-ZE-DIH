import { describe, expect, it } from 'vitest';
import { DIFFICULTY } from '../src/data/balance';
import { SideMatch } from '../src/side/sim';
import { loadSideMatch, makeSideSave } from '../src/side/save';

function fresh(seed = 3): SideMatch {
  return new SideMatch({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed });
}

describe('side match', () => {
  it('starts with a town hall, two builders, a dug mine, gold, and a squad', () => {
    const match = fresh();
    expect(match.buildings.some((b) => b.team === 0 && b.kind === 'townhall')).toBe(true);
    expect(match.units.filter((u) => u.team === 0 && u.kind === 'builder')).toHaveLength(2);
    expect(match.buildings.some((b) => b.team === 0 && b.kind === 'mine' && b.level >= 1)).toBe(true);
    expect(match.players[0].gold).toBeGreaterThan(100);
    expect(match.units.some((u) => u.team === 0 && u.kind === 'infantry')).toBe(true);
  });

  it('pays town hall trickle and mine income', () => {
    const match = fresh(4);
    const gold = match.players[0].gold;
    for (let i = 0; i < 50; i++) match.tick();
    expect(match.players[0].gold).toBeGreaterThan(gold);
  });

  it('keeps the enemy from marching during the grace period', () => {
    const match = fresh(6);
    const grace = DIFFICULTY.normal.gracePeriod;
    const steps = Math.floor((grace - 2) / 0.05);
    for (let i = 0; i < steps; i++) match.tick();
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    const invaders = match.units.filter((u) => u.alive && u.team === 1 && u.kind !== 'builder' && Math.abs(u.x - hall.x) < 180);
    expect(invaders).toEqual([]);
  }, 20000);

  it('lets a builder raise a house on a player plot', () => {
    const match = fresh(8);
    const plot = match.world.plots.find((p) => p.team === 0 && !p.cave)!;
    match.players[0].gold = 200;
    expect(match.issueBuild(plot.id, 'house')).toBe(true);
    const house = match.buildings.find((b) => b.plotId === plot.id)!;
    for (let i = 0; i < 400; i++) match.tick();
    expect(house.state).toBe('active');
    expect(match.players[0].cap).toBeGreaterThan(12);
  });

  it('keeps a quiet Normal opening and leaves the town hall standing after the first raid window', () => {
    const match = fresh(6);
    for (let i = 0; i < Math.floor(240 / 0.05); i++) match.tick();
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    expect(match.winner).toBeNull();
    expect(hall.alive).toBe(true);
    expect(hall.hp).toBeGreaterThan(hall.maxHp * 0.45);
    expect(match.time).toBeGreaterThan(DIFFICULTY.normal.gracePeriod);
  }, 30000);

  it('declares victory when the enemy town hall falls', () => {
    const match = fresh(2);
    const hall = match.buildings.find((b) => b.team === 1 && b.kind === 'townhall')!;
    hall.hp = 0;
    hall.alive = false;
    match.tick();
    expect(match.winner).toBe(0);
  });

  it('round-trips a side save payload', () => {
    const match = fresh(7);
    const save = makeSideSave(match.serialize(), 'humans', 'orcs', 'normal');
    const again = SideMatch.deserialize(save.raw);
    expect(again.players[0].gold).toBe(match.players[0].gold);
    expect(again.buildings.length).toBe(match.buildings.length);
    void loadSideMatch;
  });
});
