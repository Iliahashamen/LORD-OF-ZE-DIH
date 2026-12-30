import { describe, expect, it } from 'vitest';
import {
  TILE,
  TILT,
  TOWN_TILE,
  cameraToScreen,
  clampCamera,
  createCamera,
  depthByFootY,
  depthOf,
  lookAt,
  screenToWorld,
  stepTownZoom,
  tickCamera,
  tileToWorld,
  tweenZoom,
  worldToScreen,
  worldToTile,
  zoomAtCursor,
  zoomCameraAt,
} from '../src/render/projection';

describe('shared top-down projection', () => {
  it('maps a square grid and round-trips screen space', () => {
    const world = tileToWorld(5, 2);
    expect(world).toEqual({ x: 5 * TILE + TILE / 2, y: 2 * TILE + TILE / 2 });
    expect(worldToTile(world.x, world.y).x).toBeCloseTo(5);
    expect(worldToTile(world.x, world.y).y).toBeCloseTo(2);
    const cam = createCamera(32 * TILE, 24 * TILE, 1280, 720);
    const screen = worldToScreen(cam, 1280, 720, world.x, world.y);
    const back = screenToWorld(cam, 1280, 720, screen.x, screen.y);
    expect(back.x).toBeCloseTo(world.x);
    expect(back.y).toBeCloseTo(world.y);
    expect(depthOf(0, 4)).toBeGreaterThan(depthOf(0, 1));
  });

  it('keeps the cursor over the same world point when zooming', () => {
    const cam = createCamera(32 * TILE, 24 * TILE, 1280, 720);
    const before = screenToWorld(cam, 1280, 720, 400, 300);
    zoomCameraAt(cam, 1280, 720, 400, 300, 1);
    cam.zoom = cam.zoomGoal;
    cam.x = cam.goalX;
    cam.y = cam.goalY;
    const after = screenToWorld(cam, 1280, 720, 400, 300);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    tickCamera(cam, 0.016, 32 * TILE, 24 * TILE, 1280, 720);
    expect(cam.zoom).toBeGreaterThan(1);
  });

  it('lets the south edge of a battle map enter the band above the bottom bar', () => {
    const mapW = 32 * TILE;
    const mapH = 24 * TILE;
    const viewW = 1280;
    const viewH = 720;
    const inset = { top: 84, bottom: 168 };
    const cam = createCamera(mapW, mapH, viewW, viewH);
    cam.zoom = 1;
    cam.zoomGoal = 1;
    cam.goalY = mapH;
    cam.y = mapH;
    clampCamera(cam, mapW, mapH, viewW, viewH, inset);
    const south = worldToScreen(cam, viewW, viewH, mapW / 2, mapH - 28);
    expect(south.y).toBeLessThan(viewH - inset.bottom);
    expect(south.y).toBeGreaterThan(inset.top);
    const rectTop = cam.goalY + (inset.top - viewH / 2) / cam.zoom;
    const rectBottom = cam.goalY + (viewH - inset.bottom - viewH / 2) / cam.zoom;
    expect(rectBottom).toBeLessThanOrEqual(mapH + 48);
    expect(rectTop).toBeGreaterThanOrEqual(-48);
  });
});

describe('shared 3/4 projection', () => {
  it('maps a square grid without rotating it into a diamond', () => {
    expect(worldToScreen(2, 3)).toEqual({ x: 2 * TOWN_TILE, y: 3 * TOWN_TILE * TILT });
    expect(worldToScreen(2, 3, 10)).toEqual({ x: 2 * TOWN_TILE, y: 3 * TOWN_TILE * TILT - 10 });
    expect(screenToWorld(2 * TOWN_TILE, 3 * TOWN_TILE * TILT)).toEqual({ x: 2, y: 3 });
    const a = worldToScreen(0, 0);
    const b = worldToScreen(1, 0);
    const c = worldToScreen(0, 1);
    expect(b.y).toBe(a.y);
    expect(c.x).toBe(a.x);
    expect(c.y - a.y).toBe(TOWN_TILE * TILT);
  });

  it('sorts draw order by foot Y and snaps zoom steps', () => {
    expect(depthByFootY([{ y: 4 }, { y: 1 }, { y: 2 }]).map((item) => item.y)).toEqual([1, 2, 4]);
    expect(stepTownZoom(1, 1)).toBe(1.5);
    expect(stepTownZoom(1, -1)).toBe(0.5);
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

  it('keeps the town map inside the play area beside the camp panel', () => {
    const cam = createCamera();
    const view = { w: 1440, h: 900 };
    cam.zoom = 1.1;
    cam.x = 14 * TOWN_TILE;
    cam.y = 0;
    clampCamera(cam, { minX: 0, minY: 0, maxX: 14, maxY: 12 }, view, { left: 10, top: 64, right: 328, bottom: 92 });
    const hall = cameraToScreen(cam, view, 10.2, 3.3);
    expect(hall.x).toBeLessThan(view.w - 328);
    expect(hall.y).toBeGreaterThan(64);
  });
});
