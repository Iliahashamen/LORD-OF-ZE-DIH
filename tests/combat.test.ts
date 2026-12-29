import { describe, expect, it } from 'vitest';
import { counterMultiplier } from '../src/data/balance';
import { Match } from '../src/sim/match';

describe('combat', () => {
  it('gives archers an edge over infantry and cavalry an edge over archers', () => {
    expect(counterMultiplier('archer', 'infantry')).toBeGreaterThan(1);
    expect(counterMultiplier('heavy', 'archer')).toBeGreaterThan(1);
    expect(counterMultiplier('infantry', 'heavy')).toBeGreaterThan(1);
    expect(counterMultiplier('tower', 'heavy')).toBeGreaterThan(1);
  });

  it('lets a squad damage an enemy and ends the match when a town hall falls', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 9 });
    const heroSpawn = match.buildings.find((b) => b.team === 1 && b.kind === 'townhall')!;
    match.players[0].gems = 20;
    expect(match.issue(0, { type: 'recruitHero' })).toBe(true);
    const hero = match.units.find((u) => u.team === 0 && u.kind === 'hero')!;
    hero.x = heroSpawn.x + 2;
    hero.z = heroSpawn.z + 2;
    heroSpawn.hp = 30;
    match.issue(0, { type: 'attack', ids: [hero.id], targetId: heroSpawn.id });
    for (let i = 0; i < 80; i++) match.tick();
    expect(heroSpawn.alive).toBe(false);
    expect(match.winner).toBe(0);
  });

  it('runs an AI skirmish without throwing', () => {
    const match = new Match({ playerFaction: 'orcs', enemyFaction: 'humans', difficulty: 'hard', seed: 11 });
    for (let i = 0; i < 400; i++) match.tick();
    expect(match.time).toBeGreaterThan(10);
    expect(match.buildings.some((b) => b.team === 1 && b.kind === 'townhall' && b.alive)).toBe(true);
  });
});
