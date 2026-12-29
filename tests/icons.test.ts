import { describe, expect, it } from 'vitest';
import { abilityIcon, buildingIcon, commandIcon, itemIcon, stanceIcon, unitIcon, upgradeIcon } from '../src/ui/assets';
import { ICON_IDS, iconSrc, iconSvg } from '../src/ui/iconset';

const REQUIRED: typeof ICON_IDS = [
  'townhall', 'house', 'burrow', 'mine', 'sawmill', 'barracks', 'archery', 'stables', 'beastpit',
  'tower', 'wall', 'gate', 'catapult', 'builder', 'swordsman', 'archer', 'spearman', 'orcgrunt',
  'orcarcher', 'cavalry', 'troll', 'king', 'zazi', 'rally', 'crownstrike', 'warhowl', 'toothsmash',
  'stanceSword', 'stanceBow', 'ringOfJu', 'megaBihSword', 'yablaka', 'braceletOfSoften',
  'fireSwords', 'fireArrows', 'mineUpgrade', 'gold', 'gem',
];

describe('command icon set', () => {
  it('draws every required command as its own SVG', () => {
    for (const id of REQUIRED) {
      expect(ICON_IDS).toContain(id);
      const svg = iconSvg(id);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('viewBox="0 0 64 64"');
      expect(iconSrc(id).startsWith('data:image/svg+xml')).toBe(true);
    }
    expect(new Set(REQUIRED.map((id) => iconSvg(id))).size).toBe(REQUIRED.length);
  });

  it('maps buildings, units, abilities, stances, items, and upgrades', () => {
    expect(buildingIcon('townhall')).toBe(commandIcon('townhall'));
    expect(buildingIcon('house', 'orcs')).toBe(commandIcon('burrow'));
    expect(buildingIcon('heavy', 'humans')).toBe(commandIcon('stables'));
    expect(unitIcon('infantry', 'humans')).toBe(commandIcon('swordsman'));
    expect(unitIcon('infantry', 'orcs')).toBe(commandIcon('orcgrunt'));
    expect(unitIcon('archer', 'orcs')).toBe(commandIcon('orcarcher'));
    expect(unitIcon('heavy', 'orcs')).toBe(commandIcon('troll'));
    expect(abilityIcon('humans', 0)).toBe(commandIcon('rally'));
    expect(abilityIcon('orcs', 1)).toBe(commandIcon('toothsmash'));
    expect(stanceIcon('ranged')).toBe(commandIcon('stanceBow'));
    expect(itemIcon('yablaka')).toBe(commandIcon('yablaka'));
    expect(upgradeIcon('fireArrows')).toBe(commandIcon('fireArrows'));
  });
});
