import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Match } from '../src/sim/match';

describe('move', () => {
  it('moves a squad across open ground', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'easy', seed: 1 });
    const th = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    match.players[0].gold = 500;
    const plot = match.map.plots.find((p) => p.team === 0 && match.canPlacePlot(0, p.id, 'barracks'))!;
    const builders = match.units.filter((u) => u.team === 0 && u.kind === 'builder');
    match.issue(0, { type: 'build', ids: builders.map((b) => b.id), building: 'barracks', plotId: plot.id });
    const barracks = match.buildings.find((b) => b.kind === 'barracks' && b.team === 0)!;
    barracks.progress = 1;
    match.issue(0, { type: 'train', buildingId: barracks.id, unit: 'infantry' });
    for (let i = 0; i < 20 * 12; i++) match.tick();
    const squad = match.units.find((u) => u.team === 0 && u.kind === 'infantry')!;
    const start = { x: squad.x, z: squad.z };
    match.issue(0, { type: 'move', ids: [squad.id], x: th.x, z: th.z - 20 });
    const path = squad.path.slice();
    for (let i = 0; i < 40; i++) match.tick();
    writeFileSync('/tmp/move.json', JSON.stringify({ start, end: { x: squad.x, z: squad.z }, path, pathI: squad.pathI, order: squad.order }, null, 2));
  });
});
