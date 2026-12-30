import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  DAMAGE_VS_ARMOR,
  DISTRICTS,
  FACTIONS,
  HEROES,
  HERO_IDS,
  RELICS,
  RELIC_IDS,
  START_ARMY_CAP,
  UNITS,
  applyAura,
  armyCapForDistrict,
  buyHero,
  buyRelic,
  canPlaceBuilding,
  compositionHint,
  defaultHeroId,
  defenderFaction,
  enemyGarrison,
  foodCostOf,
  healFromYablaka,
  heroById,
  kokayinaPulse,
  lootGold,
  loseItemsOnHeroDeath,
  resolveHit,
  rewardHeroForDistrict,
  spriteByKey,
  startingRoster,
  unitsForFaction,
  validateLoadout,
} from '../src/data';

describe('conquest factions and units', () => {
  it('lets the player pick Humans or Orcs and locks Aliens and Cyborgs', () => {
    expect(FACTIONS.humans.playable).toBe(true);
    expect(FACTIONS.orcs.playable).toBe(true);
    expect(FACTIONS.aliens.playable).toBe(false);
    expect(FACTIONS.cyborgs.playable).toBe(false);
    expect(FACTIONS.aliens.blurb.en.toLowerCase()).toContain('coming soon');
    expect(FACTIONS.cyborgs.blurb.en.toLowerCase()).toContain('coming soon');
  });

  it('makes the RIZHON defender the faction the player did not pick', () => {
    expect(defenderFaction('humans')).toBe('orcs');
    expect(defenderFaction('orcs')).toBe('humans');
  });

  it('gives Humans and Orcs their own rosters with the required stats', () => {
    expect(unitsForFaction('humans').map((unit) => unit.id)).toEqual([
      'militia',
      'swordsmen',
      'archers',
      'spearmen',
      'knights',
      'monk',
    ]);
    expect(unitsForFaction('orcs').map((unit) => unit.id)).toEqual([
      'grunts',
      'axeThrowers',
      'brutes',
      'wolfRiders',
      'shaman',
    ]);
    for (const unit of Object.values(UNITS)) {
      expect(unit.hp).toBeGreaterThan(0);
      expect(unit.damage).toBeGreaterThan(0);
      expect(unit.range).toBeGreaterThan(0);
      expect(unit.speed).toBeGreaterThan(0);
      expect(unit.armor).toBeGreaterThanOrEqual(0);
      expect(unit.cost).toBeGreaterThan(0);
      expect(unit.food).toBeGreaterThan(0);
    }
    expect(UNITS.monk.heal).toBeGreaterThan(0);
    expect(UNITS.shaman.heal).toBeGreaterThan(0);
  });
});

describe('damage type versus armor', () => {
  it('makes pierce strong into cloth and weak into plate', () => {
    expect(DAMAGE_VS_ARMOR.pierce.unarmored).toBeGreaterThan(DAMAGE_VS_ARMOR.pierce.heavy);
    expect(DAMAGE_VS_ARMOR.crush.heavy).toBeGreaterThan(DAMAGE_VS_ARMOR.crush.unarmored);
  });

  it('lets knights crush militia harder than archers crush knights', () => {
    const crush = resolveHit({ attackerId: 'knights', defenderId: 'militia' });
    const bounce = resolveHit({ attackerId: 'archers', defenderId: 'knights' });
    expect(crush.typeMul).toBe(DAMAGE_VS_ARMOR.crush.unarmored);
    expect(bounce.typeMul).toBeLessThan(1);
    expect(crush.damage).toBeGreaterThan(bounce.damage);
  });

  it('gives spearmen a bonus into cavalry', () => {
    const vsRiders = resolveHit({ attackerId: 'spearmen', defenderId: 'wolfRiders' });
    const vsGrunts = resolveHit({ attackerId: 'spearmen', defenderId: 'grunts' });
    expect(vsRiders.roleMul).toBeGreaterThan(1);
    expect(vsRiders.damage).toBeGreaterThan(vsGrunts.damage);
  });

  it('asks for crush when the enemy is heavy', () => {
    expect(compositionHint(['militia', 'archers'], ['brutes'])).toContain('needCrush');
  });
});

describe('heroes', () => {
  it('uses the exact hero names and faction defaults', () => {
    expect(HERO_IDS.map((id) => HEROES[id].name)).toEqual([
      'DYSON BELL',
      'KIRKU DOO',
      'JOHN BLACK',
      'KING PUPSIK',
      'ZAZI BAZAZI',
      'PRINCE AZAZA',
      'ILAM DVESTI',
    ]);
    expect(HERO_IDS.every((id) => HEROES[id].nameRu === HEROES[id].name)).toBe(true);
    expect(defaultHeroId('humans')).toBe('kingPupsik');
    expect(defaultHeroId('orcs')).toBe('zaziBazazi');
    expect(heroById('kingPupsik').unlock).toBe('default');
    expect(heroById('zaziBazazi').unlock).toBe('default');
  });

  it('gives every hero a squad aura and one or two cooldown abilities', () => {
    const kinds = new Set(['rally', 'charge', 'arrowRain', 'heal', 'warCry']);
    for (const id of HERO_IDS) {
      const hero = HEROES[id];
      expect(hero.aura.id.length).toBeGreaterThan(0);
      expect(hero.abilities.length).toBeGreaterThanOrEqual(1);
      expect(hero.abilities.length).toBeLessThanOrEqual(2);
      for (const ability of hero.abilities) {
        expect(kinds.has(ability.kind)).toBe(true);
        expect(ability.cooldown).toBeGreaterThan(0);
      }
    }
  });

  it('unlocks KIRKU DOO after Farms and PRINCE AZAZA after the Castle gate', () => {
    expect(rewardHeroForDistrict('farms')).toBe('kirkuDoo');
    expect(rewardHeroForDistrict('castle-gate')).toBe('princeAzaza');
  });

  it('applies KING PUPSIK armor aura', () => {
    const next = applyAura({ hp: 70, damage: 11, armor: 4, speed: 4.6, range: 1.2 }, 'kingPupsik');
    expect(next.armor).toBe(6);
  });
});

describe('relics and currency', () => {
  it('uses the exact item names and two hero slots', () => {
    expect(RELIC_IDS.map((id) => RELICS[id].name)).toEqual([
      'RING OF JU',
      'JACOBS KIPA',
      'MEGA BIH SWORD',
      'KOKAYINA',
      'YABLAKA',
      'BRACELET OF SOFTEN',
    ]);
    for (const id of RELIC_IDS) {
      expect(RELICS[id].nameRu).toBe(RELICS[id].name);
      expect(RELICS[id].flavor.en.length).toBeGreaterThan(20);
      expect(RELICS[id].flavor.ru.length).toBeGreaterThan(20);
      expect(RELICS[id].flavor.ru.length).toBeLessThan(80);
      expect(RELICS[id].gems).toBeGreaterThan(0);
    }
  });

  it('pays extra gold with RING OF JU and heals with YABLAKA', () => {
    expect(lootGold(100, ['ringOfJu'])).toBe(125);
    expect(healFromYablaka(50, 100, ['yablaka'])).toBe(70);
  });

  it('rushes then crashes after KOKAYINA', () => {
    expect(kokayinaPulse(1).attackSpeedMul).toBeGreaterThan(1);
    expect(kokayinaPulse(9).crashed).toBe(true);
    expect(kokayinaPulse(9).attackSpeedMul).toBeLessThan(1);
    expect(kokayinaPulse(20).attackSpeedMul).toBe(1);
  });

  it('loses equipped items when the hero dies', () => {
    expect(loseItemsOnHeroDeath(['ringOfJu', 'yablaka'])).toEqual([]);
  });

  it('buys relics and heroes with purple gems', () => {
    const wallet = { gold: 180, gems: 10, food: 24 };
    expect(buyRelic(wallet, 'yablaka').gems).toBe(7);
    expect(buyHero(wallet, 'dysonBell').gems).toBe(2);
  });
});

describe('two-fight demo districts', () => {
  it('only has Farms then the Castle gate', () => {
    expect(Object.keys(DISTRICTS)).toEqual(['farms', 'castle-gate']);
    expect(DISTRICTS.farms.order).toBe(1);
    expect(DISTRICTS['castle-gate'].order).toBe(2);
  });

  it('starts the army cap at 3 and raises it to 4 for the gate', () => {
    expect(START_ARMY_CAP).toBe(3);
    expect(armyCapForDistrict('farms')).toBe(3);
    expect(armyCapForDistrict('rizhon-farms')).toBe(3);
    expect(armyCapForDistrict('castle-gate')).toBe(4);
    expect(armyCapForDistrict('rizhon-gate')).toBe(4);
  });

  it('fields a smaller Farms garrison than the Castle gate', () => {
    expect(enemyGarrison('humans', 'farms')).toHaveLength(3);
    expect(enemyGarrison('humans', 'castle-gate')).toHaveLength(4);
    expect(enemyGarrison('orcs', 'farms').every((row) => UNITS[row.unitId].faction === 'humans')).toBe(true);
    expect(enemyGarrison('humans', 'farms').every((row) => UNITS[row.unitId].faction === 'orcs')).toBe(true);
  });

  it('counts food and rejects a Farms army over the cap', () => {
    const roster = startingRoster('humans');
    expect(foodCostOf(roster.slice(0, 3))).toBe(5);
    const check = validateLoadout({
      faction: 'humans',
      districtId: 'farms',
      squads: roster,
      heroId: 'kingPupsik',
      items: [],
      food: 24,
      unlockedHeroes: ['kingPupsik'],
    });
    expect(check).toEqual({ ok: false, reason: 'cap' });
  });
});

describe('town buildings', () => {
  it('defines Farm, Market, Barracks, and Tower with cost, footprint, radius, and effect', () => {
    expect(Object.keys(BUILDINGS)).toEqual(['farm', 'market', 'barracks', 'tower']);
    for (const building of Object.values(BUILDINGS)) {
      expect(building.cost).toBeGreaterThan(0);
      expect(building.footprint.w).toBeGreaterThan(0);
      expect(building.footprint.h).toBeGreaterThan(0);
      expect(building.radius).toBeGreaterThan(0);
      expect(building.effect.amount).toBeGreaterThan(0);
      expect(building.effect.period).toBeGreaterThan(0);
    }
    expect(BUILDINGS.farm.effect.kind).toBe('food');
    expect(BUILDINGS.market.effect.kind).toBe('gold');
    expect(BUILDINGS.barracks.effect.kind).toBe('recruit');
    expect(BUILDINGS.tower.effect.kind).toBe('defense');
  });

  it('rejects overlapping free placement and empty purses', () => {
    expect(canPlaceBuilding('farm', 4, 4, [], 70).ok).toBe(true);
    expect(canPlaceBuilding('farm', 4, 4, [], 10).reason).toBe('gold');
    expect(canPlaceBuilding('tower', 4, 4, [{ id: 'farm', x: 4, y: 4 }], 200).reason).toBe('overlap');
    expect(canPlaceBuilding('tower', 12, 12, [{ id: 'farm', x: 4, y: 4 }], 200).ok).toBe(true);
  });
});

describe('sprite manifest', () => {
  it('points every unit, hero, item, and building at placeholder art', () => {
    expect(spriteByKey('unit.humans.militia').placeholder).toContain('/assets/portraits/unit-humans-militia.png');
    expect(spriteByKey('unit.humans.knights').placeholder).toContain('unit-humans-knights.png');
    expect(spriteByKey('unit.humans.monk').placeholder).toContain('unit-humans-monk.png');
    expect(spriteByKey('unit.orcs.wolfRiders').placeholder).toContain('unit-orcs-wolfRiders.png');
    expect(spriteByKey('hero.kingPupsik').iso).toContain('/assets/iso/');
    expect(spriteByKey('item.kokayina').kind).toBe('item');
    expect(spriteByKey('building.tower').key).toBe('building.tower');
  });
});
