import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_IDS, RELIC_IDS, UNITS, spriteByKey } from '../src/data';

describe('army prep portraits', () => {
  it('ships a Reiner portrait for every unit and hero, and a relic icon', () => {
    const keys = [
      ...Object.values(UNITS).map((unit) => unit.sprite),
      ...HERO_IDS.map((id) => `hero.${id}`),
    ];
    for (const key of keys) {
      const url = spriteByKey(key).placeholder.replace('./', 'public/');
      expect(url.includes('/assets/portraits/'), url).toBe(true);
      expect(existsSync(url), url).toBe(true);
    }
    for (const id of RELIC_IDS) {
      const url = spriteByKey(`item.${id}`).placeholder.replace('./', 'public/');
      expect(existsSync(url), url).toBe(true);
    }
    for (const card of ['pawn', 'warrior', 'archer', 'lancer', 'monk', 'hero', 'orc', 'boss']) {
      expect(existsSync(`public/assets/portraits/card-${card}.png`)).toBe(true);
    }
  });
});
