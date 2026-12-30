import { describe, expect, it } from 'vitest';
import { peasantFacing, spawnPeasants, tickPeasants } from '../src/campaign/life';

describe('town peasants', () => {
  it('walks farmers along the camp paths', () => {
    const peasants = spawnPeasants();
    expect(peasants).toHaveLength(3);
    const start = { x: peasants[0].x, y: peasants[0].y };
    for (let i = 0; i < 40; i++) tickPeasants(peasants, 0.05);
    expect(Math.hypot(peasants[0].x - start.x, peasants[0].y - start.y)).toBeGreaterThan(0.2);
    expect(['n', 'e', 's', 'w']).toContain(peasantFacing(peasants[0]));
  });
});
