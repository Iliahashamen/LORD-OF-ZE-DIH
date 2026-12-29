import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith('.ts')) out.push(path);
  }
  return out;
}

describe('localization', () => {
  it('has the same non-empty keys in English and Russian', () => {
    const enKeys = Object.keys(en).sort();
    const ruKeys = Object.keys(ru).sort();
    expect(ruKeys).toEqual(enKeys);
    for (const key of enKeys) {
      expect(en[key as keyof typeof en].trim().length).toBeGreaterThan(0);
      expect(ru[key as keyof typeof ru].trim().length).toBeGreaterThan(0);
    }
  });

  it('covers every literal translation key used by the game', () => {
    const used = new Set<string>();
    for (const file of walk('src')) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(match[1]);
    }
    const missing = [...used].filter((key) => !(key in en) || !(key in ru));
    expect(missing).toEqual([]);
  });

  it('transliterates the proper names in Russian', () => {
    expect(ru['unit.hero.humans']).toBe('КИНГ ПУПСИК');
    expect(ru['unit.hero.orcs']).toBe('ЗАЗИ БАЗАЗИ');
    expect(ru['town.rizhon']).toBe('РИЖОН');
    expect(ru['town.bomboklat']).toBe('БОМБОКЛАТ');
    expect(ru['map.name']).toContain('ТЕЛКА БИБ');
    expect(ru['item.ringOfJu']).toBe('РИНГ ОФ ДЖУ');
    expect(ru['item.megaBihSword']).toBe('МЕГА БИХ СВОРД');
    expect(ru['item.yablaka']).toBe('ЯБЛАКА');
    expect(ru['item.braceletOfSoften']).toBe('БРАСЛЕТ ОФ СОФТЕН');
  });
});
