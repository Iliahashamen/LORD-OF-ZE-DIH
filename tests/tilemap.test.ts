import { describe, expect, it } from 'vitest';
import { integerScale } from '../src/td/art';
import { cleanGid, tileFrame } from '../src/td/tilemap';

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
});
