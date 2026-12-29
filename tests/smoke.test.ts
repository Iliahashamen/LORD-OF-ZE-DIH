import { describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';

function playPlayer(match: Match): void {
  const team = 0 as const;
  const builders = match.units.filter((u) => u.alive && u.team === team && u.kind === 'builder' && !u.npc);
  const th = match.buildings.find((b) => b.alive && b.team === team && b.kind === 'townhall');
  if (!th) return;
  const mine = match.buildings
    .filter((b) => b.alive && b.kind === 'mine')
    .sort((a, b) => Math.hypot(a.x - th.x, a.z - th.z) - Math.hypot(b.x - th.x, b.z - th.z))[0];
  for (const b of builders) {
    if (b.order.kind === 'idle' && mine) match.issue(team, { type: 'gather', ids: [b.id], targetId: mine.id });
  }
  const has = (kind: 'sawmill' | 'house' | 'barracks' | 'archery' | 'tower' | 'heavy') =>
    match.buildings.some((b) => b.alive && b.team === team && b.kind === kind);
  const idle = builders.filter((b) => b.order.kind !== 'build');
  const build = (kind: 'sawmill' | 'house' | 'barracks' | 'archery' | 'tower' | 'heavy') => {
    const plot = match.map.plots.find((p) => p.team === team && match.canPlacePlot(team, p.id, kind));
    if (plot && idle.length) match.issue(team, { type: 'build', ids: idle.slice(0, 2).map((b) => b.id), building: kind, plotId: plot.id });
  };
  if (!has('sawmill')) build('sawmill');
  else if (!has('house')) build('house');
  else if (!has('barracks')) build('barracks');
  else if (!has('tower')) build('tower');
  else if (match.unitUsed(team) + 8 > match.unitCap(team)) build('house');
  else if (!has('archery')) build('archery');
  else if (!has('heavy') && match.time > 90) build('heavy');

  const train = (kind: 'townhall' | 'barracks' | 'archery' | 'heavy', unit: 'builder' | 'infantry' | 'archer' | 'heavy') => {
    const b = match.buildings.find((x) => x.alive && x.team === team && x.kind === kind && x.progress >= 1 && x.queue.length < 2);
    if (b) match.issue(team, { type: 'train', buildingId: b.id, unit });
  };
  if (builders.length < 5) train('townhall', 'builder');
  train('barracks', 'infantry');
  if (match.time > 70) train('archery', 'archer');
  if (match.time > 120) train('heavy', 'heavy');

  const army = match.units.filter((u) => u.alive && u.team === team && u.kind !== 'builder');
  const threat = match.units.find((u) => u.alive && u.team === 1 && Math.hypot(u.x - th.x, u.z - th.z) < 28);
  if (threat && army.length) match.issue(team, { type: 'attack', ids: army.map((u) => u.id), targetId: threat.id });
  else if (match.time > 20 * 60) {
    const enemy = match.buildings.find((b) => b.alive && b.team === 1 && b.kind === 'townhall');
    if (enemy && army.length >= 3) match.issue(team, { type: 'attack', ids: army.map((u) => u.id), targetId: enemy.id });
  }
}

describe('normal match smoke', () => {
  it('plays a full Normal skirmish against the AI through to a winner', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed: 5 });
    const limit = 20 * 60 * 50;
    let think = 0;
    for (let i = 0; i < limit && match.winner === null; i++) {
      match.tick();
      think += 0.05;
      if (think >= 1.4) {
        think = 0;
        playPlayer(match);
      }
      if (i % 400 === 0) {
        for (const unit of match.units) {
          if (!unit.alive) continue;
          expect(Number.isFinite(unit.x) && Number.isFinite(unit.z)).toBe(true);
        }
      }
    }
    expect(match.winner).not.toBeNull();
    expect(match.time / 60).toBeGreaterThan(8);
    expect(match.units.some((u) => u.team === 0 && u.kind === 'infantry')).toBe(true);
    expect(match.buildings.some((b) => b.team === 0 && b.kind === 'barracks')).toBe(true);
  }, 120000);
});
