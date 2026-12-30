import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Match } from '../src/sim/match';

describe('path debug', () => {
  it('logs army positions', () => {
    const match = new Match({ playerFaction: 'humans', enemyFaction: 'orcs', difficulty: 'normal', seed: 5 });
    for (let i = 0; i < 20 * 240; i++) match.tick();
    const th = match.buildings.find((b) => b.team === 0 && b.kind === 'townhall')!;
    const army = match.units.filter((u) => u.alive && u.team === 1 && u.kind !== 'builder');
    const path = match.nav.findPath(match.map.enemyTown.x, match.map.enemyTown.z, th.x, th.z);
    writeFileSync('/tmp/pathdebug.json', JSON.stringify({
      time: match.time,
      th: { x: th.x, z: th.z, hp: th.hp },
      pathLen: path.length,
      pathHead: path.slice(0, 4),
      pathTail: path.slice(-3),
      army: army.map((u) => ({ kind: u.kind, x: +u.x.toFixed(1), z: +u.z.toFixed(1), order: u.order, pathI: u.pathI, pathLen: u.path.length, target: u.order.targetId })),
    }, null, 2));
  }, 15000);
});
