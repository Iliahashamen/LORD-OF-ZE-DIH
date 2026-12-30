import { describe, expect, it } from 'vitest';
import { POWERS } from '../src/data/balance';
import { Match } from '../src/sim/match';

describe('powers book and match stats', () => {
  it('spends purple gems on volley, heal, reveal, and a summoned beast', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 2 });
    match.players[0].gems = 30;
    const hall = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    const prey = match.spawnUnit(1, 'infantry', hall.x + 3, hall.z + 3);
    const wounded = match.units.find((u) => u.team === 0 && u.kind === 'builder')!;
    wounded.hp = 20;

    expect(match.issue(0, { type: 'power', power: 'volley', x: prey.x, z: prey.z })).toBe(true);
    expect(prey.hp).toBeLessThan(prey.maxHp);
    expect(match.players[0].gems).toBe(30 - POWERS.volley.gems);

    expect(match.issue(0, { type: 'power', power: 'heal', x: wounded.x, z: wounded.z })).toBe(true);
    expect(wounded.hp).toBeGreaterThan(20);

    const far = match.map.enemyTown;
    expect(match.fogAt(far.x, far.z)).toBe('hidden');
    expect(match.issue(0, { type: 'power', power: 'reveal', x: far.x, z: far.z })).toBe(true);
    expect(match.visibleToPlayer(far.x, far.z)).toBe(true);

    expect(match.issue(0, { type: 'power', power: 'summon', x: hall.x + 5, z: hall.z })).toBe(true);
    const beast = match.units.find((u) => u.alive && u.beast);
    expect(beast).toBeTruthy();
    expect(beast!.maxHp).toBeGreaterThan(400);
    expect(match.powersHud(0).every((power) => power.left > 0)).toBe(true);
  });

  it('pays gem income from nearby crystals and records a stats timeline', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 6 });
    const gems = match.players[0].gems;
    for (let i = 0; i < 20 * 30; i++) match.tick();
    expect(match.players[0].gems).toBeGreaterThan(gems);
    expect(match.stats.timeline.length).toBeGreaterThan(2);
    const last = match.stats.timeline[match.stats.timeline.length - 1];
    expect(last.gold[0]).toBeGreaterThan(0);
    expect(last.army[0]).toBe(match.unitUsed(0));
  });
});
