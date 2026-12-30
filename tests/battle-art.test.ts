import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dirName, pickClip, type UnitSheet } from '../src/battle/sprites';

function loadSheet(rel: string): UnitSheet {
  const meta = JSON.parse(readFileSync(`public/assets/battle/reiner/${rel}`, 'utf8')) as {
    frameW: number;
    frameH: number;
    animations: UnitSheet['anims'];
  };
  return {
    image: null as unknown as HTMLImageElement,
    frameW: meta.frameW,
    frameH: meta.frameH,
    anims: meta.animations,
  };
}

describe('battle sprite manifest', () => {
  it('keeps every sprite path relative so a new kit swaps by root only', () => {
    const manifest = JSON.parse(readFileSync('public/assets/battle/manifest.json', 'utf8')) as {
      root: string;
      atlas: string;
      units: Record<string, string>;
      terrain: Record<string, string>;
      props: Record<string, string>;
    };
    expect(manifest.root).toBe('reiner');
    expect(manifest.terrain.wheat).toBe('wheat');
    expect(manifest.props.gate).toBe('gate');
    expect(readFileSync(`public/assets/battle/${manifest.root}/${manifest.atlas}`).length).toBeGreaterThan(20);
    const atlas = JSON.parse(readFileSync(`public/assets/battle/${manifest.root}/atlas.json`, 'utf8')) as {
      image: string;
      frames: Record<string, { w: number; h: number }>;
    };
    expect(readFileSync(`public/assets/battle/${manifest.root}/${atlas.image}`).length).toBeGreaterThan(20);
    for (const name of [...Object.values(manifest.terrain), ...Object.values(manifest.props)]) {
      expect(atlas.frames[name]?.w ?? 0).toBeGreaterThan(0);
    }
    expect(manifest.props.house).toBe('house');
    expect(Object.values(manifest.props).join(' ')).not.toContain('front_a');
    for (const rel of Object.values(manifest.units)) {
      expect(rel.startsWith('/')).toBe(false);
      expect(rel.includes('..')).toBe(false);
      const meta = JSON.parse(readFileSync(`public/assets/battle/${manifest.root}/${rel}`, 'utf8')) as {
        image: string;
        animations: Record<string, { frames: unknown[] }>;
      };
      expect(readFileSync(`public/assets/battle/${manifest.root}/units/${meta.image}`).length).toBeGreaterThan(20);
      expect(meta.animations.walk_s?.frames.length ?? meta.animations.walk_e?.frames.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('keeps battle wheat fields free of wind sway', () => {
    const src = readFileSync('src/battle/render.ts', 'utf8');
    const field = src.slice(src.indexOf('function drawWheatField'), src.indexOf('function drawClouds'));
    expect(field).toContain('function drawWheatField');
    expect(field).not.toMatch(/sway|ripple|gust|time/);
  });

  it('faces eight directions and covers cavalry and monk gaps with walk frames', () => {
    expect(dirName(0)).toBe('e');
    expect(dirName(2)).toBe('s');
    expect(dirName(6)).toBe('n');
    const knight = loadSheet('units/knight_blue_blue.json');
    expect(pickClip(knight, 'walk', 1).clip.frames.length).toBeGreaterThan(0);
    expect(pickClip(knight, 'attack', 4).fallback).toBe(false);
    expect(pickClip(knight, 'death', 7).fallback).toBe(false);
    const cavalry = loadSheet('units/cavalry_neutral.json');
    expect(pickClip(cavalry, 'attack', 0).fallback).toBe(true);
    expect(pickClip(cavalry, 'hit', 3).fallback).toBe(true);
    expect(pickClip(cavalry, 'death', 5).fallback).toBe(true);
    const monk = loadSheet('units/healer_monk_neutral.json');
    expect(pickClip(monk, 'attack', 2).fallback).toBe(false);
    expect(pickClip(monk, 'hit', 2).fallback).toBe(true);
    expect(pickClip(monk, 'death', 2).fallback).toBe(true);
  });
});
