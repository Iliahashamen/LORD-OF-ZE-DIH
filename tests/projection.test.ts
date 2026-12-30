import { describe, expect, it } from 'vitest';
import {
  TILE,
  TILT,
  cameraToScreen,
  clampCamera,
  createCamera,
  depthByFootY,
  lookAt,
  screenToWorld,
  stepZoom,
  tweenZoom,
  worldToScreen,
  zoomAtCursor,
} from '../src/render/projection';

describe('shared 3/4 projection', () => {
  it('maps a square grid without rotating it into a diamond', () => {
    expect(worldToScreen(2, 3)).toEqual({ x: 2 * TILE, y: 3 * TILE * TILT });
    expect(worldToScreen(2, 3, 10)).toEqual({ x: 2 * TILE, y: 3 * TILE * TILT - 10 });
    expect(screenToWorld(2 * TILE, 3 * TILE * TILT)).toEqual({ x: 2, y: 3 });
    const a = worldToScreen(0, 0);
    const b = worldToScreen(1, 0);
    const c = worldToScreen(0, 1);
    expect(b.y).toBe(a.y);
    expect(c.x).toBe(a.x);
    expect(c.y - a.y).toBe(TILE * TILT);
  });

  it('sorts draw order by foot Y and snaps zoom steps', () => {
    expect(depthByFootY([{ y: 4 }, { y: 1 }, { y: 2 }]).map((item) => item.y)).toEqual([1, 2, 4]);
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(1, -1)).toBe(0.5);
    expect(tweenZoom(1, 2, 1)).toBe(2);
  });

  it('zooms at the cursor and clamps pan to the map', () => {
    const cam = createCamera();
    lookAt(cam, 4, 4);
    const view = { w: 800, h: 600 };
    const before = cameraToScreen(cam, view, 4, 4);
    zoomAtCursor(cam, view, before.x, before.y, 1);
    cam.zoom = cam.zoomGoal;
    const after = cameraToScreen(cam, view, 4, 4);
    expect(cam.zoomGoal).toBe(1.5);
    expect(cam.zoom).toBe(1.5);
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.y).toBeCloseTo(before.y, 0);
    cam.x = -9999;
    cam.y = 9999;
    clampCamera(cam, { minX: 0, minY: 0, maxX: 14, maxY: 12 }, view);
    expect(cam.x).toBeGreaterThan(-9999);
    expect(cam.y).toBeLessThan(9999);
  });
});
