import { describe, expect, it } from 'vitest';
import { DIFFICULTY, RIZHON_RADIUS, UNIT_STATS } from '../src/data/balance';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';
import { exportSave, importSave, SaveError, type MatchSave } from '../src/save/storage';
import { Match } from '../src/sim/match';
import type { Difficulty, UnitKind } from '../src/data/ids';

function fresh(difficulty: Difficulty = 'normal', seed = 3): Match {
  return new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty, seed });
}

describe('owner spec', () => {
  it('lets the town hall trickle afford a builder after a total economy collapse', () => {
    const match = fresh('easy', 4);
    for (const building of match.buildings) {
      if (building.kind === 'mine' || building.kind === 'sawmill') {
        building.alive = false;
        building.hp = 0;
      }
    }
    for (const unit of match.units) {
      if (unit.kind === 'builder') {
        unit.alive = false;
        unit.hp = 0;
      }
    }
    match.players[0].gold = 0;
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    let guard = 0;
    while (match.players[0].gold < UNIT_STATS.humans.builder.cost.gold && guard++ < 20 * 80) match.tick();
    expect(match.players[0].gold).toBeGreaterThanOrEqual(UNIT_STATS.humans.builder.cost.gold);
    expect(match.issue(0, { type: 'train', buildingId: hall.id, unit: 'builder' })).toBe(true);
  });

  it('keeps enemy squads out of Rizhon until the grace timer ends', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
      const match = fresh(difficulty, 6);
      const grace = DIFFICULTY[difficulty].gracePeriod;
      const steps = Math.floor((grace - 1) / 0.05);
      for (let i = 0; i < steps; i++) match.tick();
      const town = match.map.playerTown;
      const invaders = match.units.filter((u) => u.alive && u.team === 1 && u.kind !== 'builder' && Math.hypot(u.x - town.x, u.z - town.z) < RIZHON_RADIUS);
      expect(match.buildings.some((b) => b.alive && b.team === 1 && b.kind !== 'townhall')).toBe(true);
      expect(match.units.some((u) => u.alive && u.team === 1 && u.kind !== 'builder')).toBe(true);
      expect(invaders).toEqual([]);
      expect(match.time).toBeGreaterThan(grace - 1.2);
      expect(match.time).toBeLessThan(grace);
    }
  }, 30000);

  it('moves three squads across one bridge without stacking or permanent stalls', () => {
    const match = fresh('easy', 2);
    for (const unit of match.units) unit.alive = false;
    const bridgeX = 22 * 2.4 + 1.2;
    const startZ = 52 * 2.4;
    const goalZ = 28 * 2.4;
    const ids: number[] = [];
    for (let squad = 0; squad < 3; squad++) {
      const leader = match.spawnUnit(0, 'builder', bridgeX + (squad - 1) * 1.4, startZ + squad * 1.2);
      leader.squadId = leader.id;
      ids.push(leader.id);
      for (let n = 1; n < 10; n++) {
        const member = match.spawnUnit(0, 'builder', bridgeX + (squad - 1) * 1.4 + (n % 3) * 0.8, startZ + squad * 1.2 + Math.floor(n / 3) * 0.8);
        member.squadId = leader.id;
        ids.push(member.id);
      }
    }
    expect(ids).toHaveLength(30);
    match.issue(0, { type: 'move', ids, x: bridgeX, z: goalZ });
    let stalled = 0;
    for (let i = 0; i < 20 * 45; i++) {
      const before = ids.map((id) => {
        const unit = match.units.find((u) => u.id === id)!;
        return { x: unit.x, z: unit.z };
      });
      match.tick();
      const movers = ids.map((id) => match.units.find((u) => u.id === id)!).filter((u) => u.alive && u.order.kind === 'move');
      const frozen = movers.filter((u, index) => Math.hypot(u.x - before[index].x, u.z - before[index].z) < 0.001);
      stalled = frozen.length === movers.length && movers.length > 0 ? stalled + 1 : 0;
      if (stalled > 40) break;
    }
    const live = ids.map((id) => match.units.find((u) => u.id === id)!);
    const arrived = live.filter((u) => u.z < 40 * 2.4).length;
    expect(arrived).toBe(30);
    expect(stalled).toBeLessThanOrEqual(40);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        expect(Math.hypot(live[i].x - live[j].x, live[i].z - live[j].z)).toBeGreaterThan(0.05);
      }
    }
  }, 20000);

  it('lets the expected counter win duels consistently', () => {
    const duel = (attack: UnitKind, defend: UnitKind, defendFaction: 'humans' | 'orcs', seed: number) => {
      const match = new Match({ playerFaction: 'humans', enemyFaction: defendFaction, difficulty: 'easy', seed });
      for (const unit of match.units) unit.alive = false;
      const a = match.spawnUnit(0, attack, 40, 120);
      const b = match.spawnUnit(1, defend, 46, 120);
      match.issue(0, { type: 'attack', ids: [a.id], targetId: b.id });
      match.issue(1, { type: 'attack', ids: [b.id], targetId: a.id });
      for (let i = 0; i < 20 * 40 && a.alive && b.alive; i++) match.tick();
      return a.alive && !b.alive;
    };
    for (const seed of [1, 2, 3]) {
      expect(duel('archer', 'infantry', 'orcs', seed)).toBe(true);
      expect(duel('heavy', 'archer', 'orcs', seed)).toBe(true);
    }

    const towerDuel = (seed: number) => {
      const match = fresh('easy', seed);
      for (const unit of match.units) unit.alive = false;
      match.players[0].gold = 400;
      const builders = match.units.filter((u) => u.team === 0);
      for (const builder of builders) builder.alive = true;
      const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
      expect(match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'tower', x: hall.x + 10, z: hall.z })).toBe(true);
      const tower = match.buildings.find((b) => b.team === 0 && b.kind === 'tower')!;
      tower.progress = 1;
      tower.hp = tower.maxHp;
      tower.state = 'active';
      const riders = match.spawnUnit(1, 'heavy', tower.x + 3, tower.z);
      match.issue(1, { type: 'attack', ids: [riders.id], targetId: tower.id });
      for (let i = 0; i < 20 * 35 && riders.alive && tower.alive; i++) match.tick();
      return tower.alive && !riders.alive;
    };
    for (const seed of [4, 5, 6]) expect(towerDuel(seed)).toBe(true);
  }, 20000);

  it('round-trips a save and rejects a corrupted string', () => {
    const match = fresh('normal', 8);
    match.players[0].gold = 333;
    match.players[0].gems = 7;
    const unit = match.units.find((u) => u.team === 0)!;
    unit.hp = 41;
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    hall.level = 2;
    const save: MatchSave = {
      v: 1,
      raw: match.serialize(),
      playerFaction: 'humans',
      enemyFaction: 'orcs',
      difficulty: 'normal',
      savedAt: 1,
    };
    const packed = exportSave(save);
    const restored = Match.deserialize(importSave(packed).raw);
    expect(restored.players[0].gold).toBe(333);
    expect(restored.players[0].gems).toBe(7);
    expect(restored.units.find((u) => u.id === unit.id)?.hp).toBe(41);
    expect(restored.buildings.find((b) => b.id === hall.id)?.level).toBe(2);

    const broken = packed.slice(0, 12) + (packed[12] === 'A' ? 'B' : 'A') + packed.slice(13);
    expect(() => importSave(broken)).toThrow(SaveError);
  });

  it('awards building loot when burn damage finishes the structure', () => {
    const match = fresh('easy', 9);
    const house = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    const target = match.buildings.find((b) => b.kind === 'mine')!;
    target.team = 1;
    target.hp = 0.1;
    target.burn = 1;
    target.lastHitTeam = 0;
    const gold = match.players[0].gold;
    match.tick();
    expect(target.alive).toBe(false);
    expect(target.state).toBe('destroyed');
    expect(match.players[0].gold).toBeGreaterThanOrEqual(gold + 40);
    expect(house.alive).toBe(true);
  });

  it('keeps English and Russian keys aligned and transliterates the hero names', () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
    expect(ru['unit.hero.humans']).toBe('КИНГ ПУПСИК');
    expect(ru['unit.hero.orcs']).toBe('ЗАЗИ БАЗАЗИ');
  });
});
