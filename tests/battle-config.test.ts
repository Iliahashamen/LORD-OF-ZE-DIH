import { describe, expect, it } from 'vitest';
import { buildBattleConfig, kokayinaAttackSpeed } from '../src/data/battleConfig';
import { makeSquadCard } from '../src/data/army';

describe('battle config from army prep', () => {
  it('maps a Farms loadout onto the battle district and wires hero abilities', () => {
    const config = buildBattleConfig({
      districtId: 'farms',
      squads: [makeSquadCard('militia'), makeSquadCard('archers'), makeSquadCard('spearmen')],
      heroId: 'kingPupsik',
      items: ['megaBihSword', 'braceletOfSoften'],
      foodCost: 5,
    }, 'humans');
    expect(config.districtId).toBe('farms');
    expect(config.enemyFaction).toBe('orcs');
    expect(config.playerSquads).toHaveLength(3);
    expect(config.hero.id).toBe('king-pupsik');
    expect(config.hero.abilities.map((ability) => ability.kind)).toEqual(['rally', 'heal']);
    expect(config.hero.damage).toBeGreaterThan(18);
    expect(config.hero.damageTakenMul).toBeLessThan(1);
    expect(config.enemySquads.length).toBe(3);
  });

  it('maps the Castle gate to hall and applies KOKAYINA rush then crash', () => {
    const config = buildBattleConfig({
      districtId: 'castle-gate',
      squads: [makeSquadCard('grunts'), makeSquadCard('brutes')],
      heroId: 'zaziBazazi',
      items: ['kokayina', 'ringOfJu'],
      foodCost: 6,
    }, 'orcs');
    expect(config.districtId).toBe('hall');
    expect(config.conquestDistrictId).toBe('castle-gate');
    expect(config.lootGoldMul).toBe(1.25);
    expect(kokayinaAttackSpeed(1, config.items)).toBeGreaterThan(1);
    expect(kokayinaAttackSpeed(9, config.items)).toBeLessThan(1);
  });
});
