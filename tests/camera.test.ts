import { describe, expect, it } from 'vitest';
import { applyInertia, clampCamera, edgeScroll, minimapToWorld, pastDragThreshold, wheelIntent, worldPanToView } from '../src/input/camera';

describe('camera math', () => {
  it('edge-scrolls only inside the window margin and ignores a cursor that left the window', () => {
    expect(edgeScroll(10, 400, 1280, 800, true)).toEqual({ dx: -1, dy: 0 });
    expect(edgeScroll(1270, 790, 1280, 800, true)).toEqual({ dx: 1, dy: 1 });
    expect(edgeScroll(640, 400, 1280, 800, true)).toEqual({ dx: 0, dy: 0 });
    expect(edgeScroll(0, 0, 1280, 800, true)).toEqual({ dx: 0, dy: 0 });
    expect(edgeScroll(4, 400, 1280, 800, false)).toEqual({ dx: 0, dy: 0 });
  });

  it('treats a short right-mouse move as a click and a longer move as a drag', () => {
    expect(pastDragThreshold(10, 10, 13, 12)).toBe(false);
    expect(pastDragThreshold(10, 10, 20, 10)).toBe(true);
  });

  it('clamps camera position and zoom', () => {
    expect(clampCamera({ x: -4, z: 400, dist: 4 }, 192)).toEqual({ x: 8, z: 184, dist: 18 });
    expect(clampCamera({ x: 40, z: 50, dist: 120 }, 192).dist).toBe(78);
  });

  it('decays pan inertia and maps the minimap onto the valley', () => {
    const slowed = applyInertia({ x: 10, y: -4 }, 0.1);
    expect(Math.abs(slowed.x)).toBeLessThan(10);
    expect(Math.abs(slowed.y)).toBeLessThan(4);
    expect(minimapToWorld(84, 42, 168, 192)).toEqual({ x: 96, z: 48 });
  });

  it('zooms for a mouse wheel and pans for a trackpad scroll', () => {
    expect(wheelIntent(0, 100, 0, false, false)).toBe('zoom');
    expect(wheelIntent(0, 120, 0, true, false)).toBe('zoom');
    expect(wheelIntent(12, 8, 0, false, false)).toBe('pan');
  });

  it('converts a world pan back into view pan deltas', () => {
    const view = worldPanToView(4, 0, 0);
    expect(view.dx).toBeCloseTo(4);
    expect(view.dy).toBeCloseTo(0);
  });
});
