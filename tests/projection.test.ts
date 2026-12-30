import { describe, expect, it } from 'vitest';
import {
  TILE,
  createCamera,
  depthOf,
  screenToWorld,
  tickCamera,
  tileToWorld,
  worldToScreen,
  worldToTile,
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
});
