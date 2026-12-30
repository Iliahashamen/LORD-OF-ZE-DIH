import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mapKind, normalizeManifest, parseAtlas } from '../src/td/art';
import { normalizeCredits } from '../src/td/credits';
import { moodFor } from '../src/td/life';
import { fitPixelView, pixelScale, screenToMap, snapZoom, stepZoom } from '../src/td/pixel';
import { animatedTileId, gidOf, parseTiledJson, parseTmx, resolveExternalTilesets, tileSource } from '../src/td/tiled';

describe('pixel art pipeline', () => {
  it('chooses integer zoom and maps screen points back to the map', () => {
    expect(pixelScale(2.8)).toBe(2);
    expect(pixelScale(0.8)).toBe(0.5);
    const view = fitPixelView(1280, 720, 1600, 900);
    expect(view.scale).toBe(0.5);
    expect(view.ox).toBe(240);
    const point = screenToMap(view, 240, view.oy);
    expect(point.x).toBeCloseTo(0);
    expect(point.y).toBeCloseTo(0);
    expect(snapZoom(0.4)).toBeCloseTo(1 / 3);
    expect(stepZoom(1, 1)).toBe(2);
    expect(stepZoom(1, -1)).toBe(0.5);
  });

  it('reads Aseprite and TexturePacker atlas frames', () => {
    const hash = parseAtlas({
      frames: {
        'tower.png': { frame: { x: 4, y: 8, w: 16, h: 20 }, spriteSourceSize: { x: 1, y: 2 }, sourceSize: { w: 18, h: 24 } },
      },
    });
    expect(hash.get('tower')).toMatchObject({ x: 4, y: 8, w: 16, h: 20, offsetX: 1, offsetY: 2, sourceW: 18 });
    const list = parseAtlas({
      frames: [{ filename: 'orc', frame: { x: 0, y: 0, w: 8, h: 8 } }],
    });
    expect(list.get('orc')?.w).toBe(8);
  });

  it('parses Tiled TMX and JSON maps, including animation and path objects', async () => {
    const tmx = await parseTmx(readFileSync('tests/fixtures/tiled/mini.tmx', 'utf8'));
    expect(tmx.pixelWidth).toBe(48);
    expect(tmx.layers[0].data?.[0]).toBe(1);
    expect(tmx.layers[1].objects?.[0].polyline).toEqual([[0, 0], [32, 0], [32, 16]]);
    expect(animatedTileId(tmx.tilesets[0], 1, 0)).toBe(1);
    expect(animatedTileId(tmx.tilesets[0], 1, 120)).toBe(2);
    expect(tileSource(tmx.tilesets[0], 3)).toEqual({ sx: 16, sy: 16, sw: 16, sh: 16 });

    const json = await parseTiledJson(JSON.parse(readFileSync('tests/fixtures/tiled/mini.json', 'utf8')));
    expect([...json.layers[0].data ?? []]).toEqual([1, 2, 2, 1]);
    expect(mapKind('maps/rizhon-gate.tmx')).toBe('tiled');
    expect(mapKind('maps/rizhon-gate.png')).toBe('image');
  });

  it('resolves an external tileset beside the map file', async () => {
    const map = await parseTmx(`<map width="1" height="1" tilewidth="16" tileheight="16"><tileset firstgid="1" source="terrain.tsx"/></map>`);
    await resolveExternalTilesets(map, 'maps/gate.tmx', async (path) => {
      expect(path).toBe('maps/terrain.tsx');
      return `<tileset name="terrain" tilewidth="16" tileheight="16" tilecount="1" columns="1"><image source="terrain.png" width="16" height="16"/></tileset>`;
    });
    expect(map.tilesets[0].image).toBe('maps/terrain.png');
    expect(map.tilesets[0].columns).toBe(1);
  });

  it('keeps flip flags out of the tile id and accepts an empty pack manifest', () => {
    expect(gidOf(0x80000005)).toBe(5);
    const manifest = normalizeManifest({ version: 1, sprites: {}, sheets: {} });
    expect(manifest.atlases).toEqual({});
    expect(manifest.maps).toEqual({});
    const credits = normalizeCredits(JSON.parse(readFileSync('public/assets/td/credits.json', 'utf8')));
    expect(credits.entries).toEqual([]);
    expect(credits.note).toMatch(/license/i);
    expect(moodFor('rizhon-gate')).toBe('golden');
    expect(moodFor('telka-gate')).toBe('mist');
    expect(moodFor('bomboklat-gate')).toBe('dusk');
  });
});
