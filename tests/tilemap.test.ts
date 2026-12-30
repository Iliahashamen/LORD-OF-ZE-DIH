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

  it('ships Rizhon and Telka farm maps at the default Tiled paths', () => {
    const manifest = JSON.parse(readFileSync('public/assets/td/manifest.json', 'utf8')) as {
      tilemaps: Record<string, string>;
      sheets: Record<string, unknown>;
      sprites: Record<string, unknown>;
    };
    expect(manifest.tilemaps['map.battle.rizhon.farms']).toBe('maps/rizhon-farms.json');
    expect(manifest.tilemaps['map.battle.telka.farms']).toBe('maps/telka-farms.json');
    expect(manifest.sheets['unit.orcs.infantry.walk']).toBeTruthy();
    expect(manifest.sprites['tower.humans.ranged.1']).toBeTruthy();

    for (const [key, file] of [
      ['map.battle.rizhon.farms', 'maps/rizhon-farms.json'],
      ['map.battle.telka.farms', 'maps/telka-farms.json'],
    ] as const) {
      const map = JSON.parse(readFileSync(`public/assets/td/${file}`, 'utf8')) as TiledMap;
      rememberTilemap(key, map);
      expect(roadFromTilemap(`${key}.bg`)?.length).toBeGreaterThan(1);
      const water = rectsFromTilemap(key, 'water');
      expect(water[0]?.w).toBeGreaterThan(32);
      expect(water[0]?.h).toBeGreaterThan(32);
      expect(readFileSync(`public/assets/td/${map.tilesets[0].image}`).byteLength).toBeGreaterThan(100);
    }
  });
});


