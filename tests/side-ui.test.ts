import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';

describe('side view presentation', () => {
  it('keeps side UI text on one line and sizes for the longer Russian labels', () => {
    const css = readFileSync('src/side/style.css', 'utf8');
    expect(css).toContain('white-space: nowrap');
    expect(css).toMatch(/button, \.btn \{[\s\S]*white-space: nowrap/);
    expect(css).toMatch(/\.dock button \{[\s\S]*white-space: nowrap/);
    expect(css).toMatch(/\.top \{[\s\S]*white-space: nowrap/);
    expect(css).toMatch(/min-width: 118px/);
    const keys = ['building.sawmill', 'building.archery', 'building.tower', 'building.mine', 'item.braceletOfSoften', 'menu.sideView', 'side.continue', 'side.controls', 'side.controls.2', 'side.controls.3', 'side.hint.1'] as const;
    for (const key of keys) {
      expect(en[key].includes('\n')).toBe(false);
      expect(ru[key].includes('\n')).toBe(false);
      expect(ru[key].length).toBeGreaterThan(0);
    }
    expect(ru['building.tower'].length).toBeGreaterThanOrEqual(en['building.tower'].length);
  });

  it('loads Cormorant SC and Old Standard TT for the side demo', () => {
    const main = readFileSync('src/side/main.ts', 'utf8');
    expect(main).toContain('display-latin-cyr.woff2');
    expect(main).toContain('text-latin-cyr-400.woff2');
    expect(main).toContain('text-latin-cyr-700.woff2');
    expect(readFileSync('public/fonts/licenses/OFL-CormorantSC.txt', 'utf8').length).toBeGreaterThan(20);
    expect(readFileSync('public/fonts/licenses/OFL-OldStandardTT.txt', 'utf8').length).toBeGreaterThan(20);
  });
});
