import { describe, expect, it } from 'vitest';
import { UNIT_STATS } from '../src/data/balance';
import { Match } from '../src/sim/match';

function readyBarracks(match: Match): number {
  match.players[0].gold = 999;
  const plot = match.map.plots.find((p) => p.team === 0 && match.canPlacePlot(0, p.id, 'barracks'))!;
  const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder' && !u.npc);
  expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'barracks', plotId: plot.id })).toBe(true);
  const barracks = match.buildings.find((b) => b.team === 0 && b.kind === 'barracks')!;
  barracks.progress = 1;
  barracks.hp = barracks.maxHp;
  barracks.state = 'active';
  return barracks.id;
}

describe('hordes, fortress plots, and lumberjacks', () => {
  it('trains an infantry horde that shares one squad and one banner', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 4 });
    const barracks = readyBarracks(match);
    expect(match.issue(0, { type: 'train', buildingId: barracks, unit: 'infantry' })).toBe(true);
    for (let i = 0; i < 20 * 12; i++) match.tick();
    const squad = match.units.filter((u) => u.alive && u.team === 0 && u.kind === 'infantry');
    expect(squad).toHaveLength(UNIT_STATS.humans.infantry.members);
    expect(new Set(squad.map((u) => u.squadId)).size).toBe(1);
    expect(squad.filter((u) => u.bannerBearer)).toHaveLength(1);
    expect(match.unitUsed(0)).toBe(2 + UNIT_STATS.humans.infantry.cap);
    const hp = squad.reduce((sum, u) => sum + u.maxHp, 0);
    expect(hp).toBeGreaterThan(UNIT_STATS.humans.infantry.hp * 0.9);
    expect(hp).toBeLessThan(UNIT_STATS.humans.infantry.hp * 1.3);
  });

  it('moves a horde as one formation and keeps members apart', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 5 });
    for (const unit of match.units) unit.alive = false;
    const squad = match.spawnHorde(0, 'archer', match.map.playerTown.x + 6, match.map.playerTown.z + 6);
    match.issue(0, { type: 'move', ids: [squad[0].id], x: match.map.playerTown.x + 18, z: match.map.playerTown.z + 4 });
    expect(squad.every((u) => u.order.kind === 'move')).toBe(true);
    for (let i = 0; i < 20 * 18; i++) match.tick();
    const live = squad.filter((u) => u.alive);
    expect(live.length).toBe(squad.length);
    const cx = live.reduce((s, u) => s + u.x, 0) / live.length;
    const cz = live.reduce((s, u) => s + u.z, 0) / live.length;
    expect(Math.hypot(cx - (match.map.playerTown.x + 18), cz - (match.map.playerTown.z + 4))).toBeLessThan(8);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        expect(Math.hypot(live[i].x - live[j].x, live[i].z - live[j].z)).toBeGreaterThan(0.2);
      }
    }
  });

  it('keeps fortress plots for engines and lets houses rise on open ground', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed: 2 });
    match.players[0].gold = 800;
    const fortress = match.map.plots.find((p) => p.team === 0 && p.role === 'fortress')!;
    const field = match.map.plots.find((p) => p.team === 0 && p.role === 'field')!;
    expect(match.canPlacePlot(0, fortress.id, 'barracks')).toBe(false);
    expect(match.canPlacePlot(0, fortress.id, 'tower')).toBe(true);
    expect(match.canPlacePlot(0, fortress.id, 'catapult')).toBe(true);
    expect(match.canPlacePlot(0, field.id, 'house')).toBe(true);
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'house', x: hall.x + 14, z: hall.z + 2 })).toBe(true);
  });

  it('sends sawmill lumberjacks to fell a tree and bring gold back', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 7 });
    match.players[0].gold = 400;
    const plot = match.map.plots.find((p) => p.team === 0 && match.canPlacePlot(0, p.id, 'sawmill'));
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    if (plot) {
      expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'sawmill', plotId: plot.id })).toBe(true);
    } else {
      expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'sawmill', x: hall.x + 10, z: hall.z })).toBe(true);
    }
    const mill = match.buildings.find((b) => b.team === 0 && b.kind === 'sawmill')!;
    mill.progress = 1;
    mill.hp = mill.maxHp;
    mill.state = 'active';
    const treesBefore = match.map.trees.filter((t) => t.alive).length;
    const goldBefore = match.players[0].gold;
    for (let i = 0; i < 20 * 40; i++) match.tick();
    const jacks = match.units.filter((u) => u.alive && u.npc && u.team === 0);
    expect(jacks.length).toBeGreaterThan(0);
    expect(match.map.trees.filter((t) => t.alive).length).toBeLessThan(treesBefore);
    expect(match.players[0].gold).toBeGreaterThan(goldBefore);
    expect(match.unitUsed(0)).toBe(2);
  });
});
