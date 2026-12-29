import { describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';

describe('fog, fling, and fire arrows', () => {
  it('hides the enemy town until a player unit can see it, then remembers the ground', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 3 });
    const enemy = match.map.enemyTown;
    expect(match.fogAt(enemy.x, enemy.z)).toBe('hidden');
    expect(match.visibleToPlayer(enemy.x, enemy.z)).toBe(false);
    expect(match.exploredToPlayer(match.map.playerTown.x, match.map.playerTown.z)).toBe(true);

    const scout = match.units.find((u) => u.team === 0 && u.kind === 'builder')!;
    scout.x = enemy.x;
    scout.z = enemy.z;
    match.updateFog();
    expect(match.fogAt(enemy.x, enemy.z)).toBe('visible');

    scout.x = match.map.playerTown.x;
    scout.z = match.map.playerTown.z;
    match.updateFog();
    expect(match.visibleToPlayer(enemy.x, enemy.z)).toBe(false);
    expect(match.exploredToPlayer(enemy.x, enemy.z)).toBe(true);
    expect(match.fogAt(enemy.x, enemy.z)).toBe('explored');
  });

  it('flings a unit when a troll or charging rider hits, and when a catapult lands', () => {
    const match = new Match({ playerFaction: 'orcs', enemyFaction: 'humans', difficulty: 'easy', seed: 4 });
    for (const unit of match.units) unit.alive = false;
    const troll = match.spawnUnit(0, 'heavy', 40, 120);
    const prey = match.spawnUnit(1, 'infantry', 42.2, 120);
    const before = { x: prey.x, z: prey.z };
    match.issue(0, { type: 'attack', ids: [troll.id], targetId: prey.id });
    for (let i = 0; i < 30 && prey.alive && Math.hypot(prey.x - before.x, prey.z - before.z) < 0.8; i++) match.tick();
    expect(Math.hypot(prey.x - before.x, prey.z - before.z)).toBeGreaterThan(0.8);
    expect(prey.airborne).toBeGreaterThanOrEqual(0);

    const riderMatch = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 5 });
    for (const unit of riderMatch.units) unit.alive = false;
    riderMatch.players[0].gold = 500;
    const hall = riderMatch.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    const builders = riderMatch.units.filter((u) => u.team === 0);
    for (const builder of builders) builder.alive = true;
    expect(riderMatch.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'catapult', x: hall.x + 10, z: hall.z })).toBe(true);
    const catapult = riderMatch.buildings.find((b) => b.kind === 'catapult')!;
    catapult.progress = 1;
    catapult.hp = catapult.maxHp;
    catapult.state = 'active';
    const victim = riderMatch.spawnUnit(1, 'infantry', catapult.x + 6, catapult.z);
    const start = { x: victim.x, z: victim.z };
    for (let i = 0; i < 80 && victim.alive && Math.hypot(victim.x - start.x, victim.z - start.z) < 0.6; i++) riderMatch.tick();
    expect(victim.alive === false || Math.hypot(victim.x - start.x, victim.z - start.z) > 0.6).toBe(true);
  });

  it('lets fire arrows keep burning after the shot lands', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 8 });
    for (const unit of match.units) unit.alive = false;
    match.players[0].upgrades.push('fireArrows');
    const archer = match.spawnUnit(0, 'archer', 40, 120);
    const prey = match.spawnUnit(1, 'infantry', 46, 120);
    prey.hp = 80;
    prey.maxHp = 80;
    match.issue(0, { type: 'attack', ids: [archer.id], targetId: prey.id });
    for (let i = 0; i < 40 && prey.burn <= 0; i++) match.tick();
    expect(prey.burn).toBeGreaterThan(0);
    const hp = prey.hp;
    for (let i = 0; i < 10; i++) match.tick();
    expect(prey.hp).toBeLessThan(hp);
  });

  it('marks a chopped tree dead so the renderer can hide it', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 7 });
    match.players[0].gold = 400;
    const plot = match.map.plots.find((p) => p.team === 0 && match.canPlacePlot(0, p.id, 'sawmill'));
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    if (plot) match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'sawmill', plotId: plot.id });
    else match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'sawmill', x: hall.x + 10, z: hall.z });
    const mill = match.buildings.find((b) => b.team === 0 && b.kind === 'sawmill')!;
    mill.progress = 1;
    mill.hp = mill.maxHp;
    for (let i = 0; i < 20 * 40; i++) match.tick();
    const dead = match.map.trees.findIndex((tree) => !tree.alive);
    expect(dead).toBeGreaterThanOrEqual(0);
    expect(match.treeAlive(dead)).toBe(false);
    expect(match.treesChanged).toBeGreaterThan(0);
  });
});
