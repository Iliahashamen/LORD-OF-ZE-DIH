import { describe, expect, it } from 'vitest';
import { DEEP_Y, ENEMY_TOWN_X, PLAYER_TOWN_X, RIVER_X0, TILE, TUNNEL_Y, WORLD_H, WORLD_W, Tile } from '../src/side/const';
import { clampCam, edgePan, minimapJump } from '../src/side/camera';
import { NavGraph } from '../src/side/path';
import { SideWorld } from '../src/side/world';

describe('side world', () => {
  it('is about seven screens wide and four screens tall', () => {
    expect(WORLD_W).toBeGreaterThanOrEqual(180);
    expect(WORLD_H).toBeGreaterThanOrEqual(64);
    expect(WORLD_W / 32).toBeGreaterThanOrEqual(6);
    expect(WORLD_H / 18).toBeGreaterThanOrEqual(3);
  });

  it('puts Rizhon left, Bomboklat right, a river in the middle, and caves below', () => {
    const world = new SideWorld(11);
    expect(world.surfaceY(PLAYER_TOWN_X)).toBeLessThan(30);
    expect(world.surfaceY(ENEMY_TOWN_X)).toBeLessThan(30);
    const riverY = world.surfaceY(RIVER_X0 + 2);
    expect(world.get(RIVER_X0 + 2, riverY - 1)).toBe(Tile.Water);
    expect(world.plots.some((p) => p.team === 0 && !p.cave)).toBe(true);
    expect(world.plots.some((p) => p.cave)).toBe(true);
    expect(world.decor.length).toBeGreaterThan(8);
    expect(world.torches.length).toBeGreaterThan(8);
    let deepAir = 0;
    for (let x = 40; x < 200; x++) if (world.get(x, 61) === Tile.Air || world.climb(x, 61)) deepAir += 1;
    expect(deepAir).toBeGreaterThan(60);
    for (let x = 4; x < WORLD_W - 4; x++) {
      if (x >= RIVER_X0 - 1 && x <= 127) continue;
      for (let y = 0; y < world.surfaceY(x); y++) {
        expect(world.get(x, y)).toBe(Tile.Air);
      }
    }
    expect(world.veins.some((v) => v.kind === 'gold')).toBe(true);
    expect(world.veins.some((v) => v.kind === 'gem' && v.y >= DEEP_Y - 6)).toBe(true);
    let tunnelAir = 0;
    for (let x = 40; x < 200; x++) if (world.get(x, TUNNEL_Y + 1) === Tile.Air || world.climb(x, TUNNEL_Y + 1)) tunnelAir += 1;
    expect(tunnelAir).toBeGreaterThan(80);
  });

  it('lets mines dig a visible shaft downward', () => {
    const world = new SideWorld(5);
    const y = world.surfaceY(PLAYER_TOWN_X);
    world.digMine(PLAYER_TOWN_X, y, 3);
    expect(world.climb(PLAYER_TOWN_X, y + 4)).toBe(true);
    expect(world.get(PLAYER_TOWN_X + 1, y + 6)).toBe(Tile.Air);
  });
});

describe('side path and camera', () => {
  it('finds a surface or tunnel route between the two towns', () => {
    const world = new SideWorld(9);
    const nav = new NavGraph(world);
    const y0 = world.surfaceY(PLAYER_TOWN_X) * TILE;
    const y1 = world.surfaceY(ENEMY_TOWN_X) * TILE;
    const path = nav.find(PLAYER_TOWN_X * TILE, y0, ENEMY_TOWN_X * TILE, y1, 0, []);
    expect(path.length).toBeGreaterThan(8);
  });

  it('clamps the camera and pans from every edge', () => {
    const cam = clampCam({ x: -40, y: 9999, zoom: 9 }, 800, 450);
    expect(cam.x).toBe(0);
    expect(cam.zoom).toBe(4);
    expect(edgePan(2, 2, 800, 450, true)).toEqual({ dx: -1, dy: -1 });
    expect(edgePan(798, 448, 800, 450, true)).toEqual({ dx: 1, dy: 1 });
    const jump = minimapJump(120, 40, 240, 80, 800, 450, 3);
    expect(jump.x).toBeGreaterThanOrEqual(0);
    expect(jump.y).toBeGreaterThanOrEqual(0);
  });
});
