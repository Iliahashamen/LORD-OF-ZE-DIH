import { describe, expect, it } from 'vitest';
import { fitPlayfield } from '../src/td/view';

describe('playfield fit', () => {
  const cases = [
    [1280, 720, 1],
    [1366, 768, 1],
    [1440, 900, 2],
    [1920, 1080, 1],
  ] as const;

  for (const [w, h, dpr] of cases) {
    it(`fits a 1600x900 map inside ${w}x${h} at ${dpr}x`, () => {
      const view = fitPlayfield(1600, 900, w, h, dpr, 56, 78);
      expect(view.scale).toBeGreaterThan(0);
      expect(view.x).toBeGreaterThanOrEqual(0);
      expect(view.y).toBeGreaterThanOrEqual(0);
      expect(view.x + 1600 * view.scale).toBeLessThanOrEqual(w + 1);
      expect(view.y).toBeGreaterThanOrEqual(56);
      expect(view.y + 900 * view.scale).toBeLessThanOrEqual(h - 78 + 1);
      if (view.scale * dpr >= 1) expect(Math.abs(view.scale * dpr - Math.round(view.scale * dpr))).toBeLessThan(0.001);
    });
  }

  it('fits the world map so Telka Bib stays on screen', () => {
    const view = fitPlayfield(3200, 2200, 1280, 720, 1);
    expect(view.y + 700 * view.scale).toBeLessThan(720);
    expect(view.x + 1480 * view.scale).toBeGreaterThan(0);
  });
});
