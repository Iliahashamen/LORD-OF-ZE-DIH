import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { integerScale } from '../src/td/art';
import { biomeForTown } from '../src/td/scene';
import { cleanGid, normalizeTilemap, rectsFromTilemap, rememberTilemap, roadFromTilemap, tileFrame, type TiledMap } from '../src/td/tilemap';

describe('pixel art maps', () => {
  it('snaps sprite scale to a whole number', () => {
    expect(integerScale(1.2)).toBe(1);
    expect(integerScale(2.6)).toBe(3);
  });

  it('reads a Tiled tile id and its flip flags', () => {
    const tileset = { firstgid: 1, columns: 4, tilewidth: 32, tileheight: 32, image: 't.png', imagewidth: 128, imageheight: 64 };
    const flipped = 6 + 0x80000000;
    expect(cleanGid(flipped)).toBe(6);
    expect(tileFrame(flipped, tileset)).toMatchObject({ sx: 32, sy: 32, flipH: true, flipV: false });
  });

  it('reads the road polyline and nobuild tiles from a Tiled map', () => {
    rememberTilemap('map.battle.test', {
      width: 2,
      height: 1,
      tilewidth: 16,
      tileheight: 16,
      tilesets: [],
      layers: [
        { type: 'objectgroup', name: 'road', objects: [{ x: 10, y: 20, polyline: [{ x: 0, y: 0 }, { x: 30, y: 5 }] }] },
        { type: 'tilelayer', name: 'nobuild', data: [0, 4] },
      ],
    });
    expect(roadFromTilemap('map.battle.test.bg')).toEqual([[10, 20], [40, 25]]);
    expect(rectsFromTilemap('map.battle.test', 'nobuild')).toEqual([{ x: 16, y: 0, w: 16, h: 16 }]);
  });

  it('reads CSV tile data and infinite map chunks', () => {
    const csv = normalizeTilemap({
      width: 2,
      height: 1,
      tilewidth: 16,
      tileheight: 16,
      tilesets: [],
      layers: [{ type: 'tilelayer', name: 'grass', data: '1,2' }],
    });
    expect(csv.layers[0].data).toEqual([1, 2]);
    const chunked = normalizeTilemap({
      width: 2,
      height: 1,
      tilewidth: 16,
      tileheight: 16,
      tilesets: [],
      layers: [{ type: 'tilelayer', name: 'grass', chunks: [{ x: 0, y: 0, width: 2, height: 1, data: [3, 4] }] }],
    });
    expect(chunked.layers[0].data).toEqual([3, 4]);
  });

  it('paints Rizhon as snow and Telka Bib as forest', () => {
    expect(biomeForTown('rizhon')).toBe('snow');
    expect(biomeForTown('telka')).toBe('forest');
    expect(biomeForTown('bomboklat')).toBe('island');
  });

  it('ships the continuous world map at the default Tiled path', () => {
    const manifest = JSON.parse(readFileSync('public/assets/td/manifest.json', 'utf8')) as {
      tilemaps: Record<string, string>;
    };
    expect(manifest.tilemaps['map.world']).toBe('maps/world.json');
    const map = JSON.parse(readFileSync('public/assets/td/maps/world.json', 'utf8')) as TiledMap;
    expect(map.width).toBe(100);
    expect(map.height).toBe(69);
    expect(map.tilewidth).toBe(32);
    expect(map.tileheight).toBe(32);
    expect(map.layers[0]?.name).toBe('ground');
    expect(Array.isArray(map.layers[0]?.data) ? map.layers[0].data.length : 0).toBe(6900);
    expect(readFileSync(`public/assets/td/${map.tilesets[0].image}`).byteLength).toBeGreaterThan(100);
    expect(readFileSync('public/assets/td/maps/world-overview.png').byteLength).toBeGreaterThan(100);
  });
});


