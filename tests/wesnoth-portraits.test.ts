import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_IDS, RELIC_IDS, UNITS, spriteByKey } from '../src/data';

describe('Wesnoth army prep portraits', () => {
  it('ships a portrait file for every unit, hero, and relic', () => {
    const keys = [
      ...Object.values(UNITS).map((unit) => unit.sprite),
      ...HERO_IDS.map((id) => `hero.${id}`),
      ...RELIC_IDS.map((id) => `item.${id}`),
    ];
    for (const key of keys) {
      const url = spriteByKey(key).placeholder.replace('./', 'public/');
      expect(existsSync(url), url).toBe(true);
    }
    expect(existsSync('public/assets/wesnoth/COPYING')).toBe(true);
  });
});
