import type { Item, RelicId } from './types';

export const RELIC_IDS: readonly RelicId[] = [
  'ringOfJu',
  'jacobsKipa',
  'megaBihSword',
  'kokayina',
  'yablaka',
  'braceletOfSoften',
];

export const RELICS: Record<RelicId, Item> = {
  ringOfJu: {
    id: 'ringOfJu',
    name: 'RING OF JU',
    nameRu: 'RING OF JU',
    flavor: {
      en: 'A saint pawned it. Gold sticks like flies to ham.',
      ru: 'Святой сдал кольцо в кабак. Золото липнет, как мухи к окороку.',
    },
    effectText: {
      en: '+25% gold loot after the fight.',
      ru: '+25% золота с добычи после боя.',
    },
    gems: 5,
    consumable: false,
    effect: { goldLootMul: 1.25 },
    sprite: 'item.ringOfJu',
  },
  jacobsKipa: {
    id: 'jacobsKipa',
    name: 'JACOBS KIPA',
    nameRu: 'JACOBS KIPA',
    flavor: {
      en: 'Blows glance off. Dignity does not. Jacob wants it back.',
      ru: 'Удары соскальзывают. Честь — нет. Джейкоб орёт вернуть кипу.',
    },
    effectText: {
      en: '+3 armor on the hero squad.',
      ru: '+3 брони отряду героя.',
    },
    gems: 7,
    consumable: false,
    effect: { armorAdd: 3 },
    sprite: 'item.jacobsKipa',
  },
  megaBihSword: {
    id: 'megaBihSword',
    name: 'MEGA BIH SWORD',
    nameRu: 'MEGA BIH SWORD',
    flavor: {
      en: 'Too big for a sheath. Compensating and working.',
      ru: 'В ножны не лезет. Комплекс налицо, зато рубит как надо.',
    },
    effectText: {
      en: '+35% hero damage.',
      ru: '+35% урона героя.',
    },
    gems: 6,
    consumable: false,
    effect: { damageMul: 1.35 },
    sprite: 'item.megaBihSword',
  },
  kokayina: {
    id: 'kokayina',
    name: 'KOKAYINA',
    nameRu: 'KOKAYINA',
    flavor: {
      en: 'Snort awake, swing like maniacs, crash like a cheap wedding.',
      ru: 'Нюхнули — рубят как психи. Потом отходняк, как с дешёвой свадьбы.',
    },
    effectText: {
      en: 'Attack speed +40% 8s, then crash 6s.',
      ru: 'Скорость атаки +40% на 8 с, потом спад 6 с.',
    },
    gems: 7,
    consumable: true,
    effect: {
      attackSpeedMul: 1.4,
      duration: 8,
      crashAttackSpeedMul: 0.7,
      crashDuration: 6,
    },
    sprite: 'item.kokayina',
  },
  yablaka: {
    id: 'yablaka',
    name: 'YABLAKA',
    nameRu: 'YABLAKA',
    flavor: {
      en: 'Bite the cursed apple. Wounds close. Ignore the worms.',
      ru: 'Кусай проклятое яблоко. Раны затянутся. На червей не смотри.',
    },
    effectText: {
      en: 'Heal the hero squad 40%.',
      ru: 'Лечит отряд героя на 40%.',
    },
    gems: 3,
    consumable: true,
    effect: { healFrac: 0.4 },
    sprite: 'item.yablaka',
  },
  braceletOfSoften: {
    id: 'braceletOfSoften',
    name: 'BRACELET OF SOFTEN',
    nameRu: 'BRACELET OF SOFTEN',
    flavor: {
      en: 'A killing blow becomes a rude, gentle slap.',
      ru: 'Смертельный удар становится хамской, но нежной пощёчиной.',
    },
    effectText: {
      en: 'Hero takes 25% less damage.',
      ru: 'Герой получает на 25% меньше урона.',
    },
    gems: 5,
    consumable: false,
    effect: { damageTakenMul: 0.75 },
    sprite: 'item.braceletOfSoften',
  },
};

export const HERO_ITEM_SLOTS = 2;

export function relicById(id: RelicId): Item {
  const item = RELICS[id];
  if (!item) throw new Error(`Unknown relic ${id}`);
  return item;
}

export function lootGold(base: number, equipped: readonly RelicId[]): number {
  const mul = equipped.reduce((acc, id) => acc * (relicById(id).effect.goldLootMul ?? 1), 1);
  return Math.round(base * mul);
}

export function heroDamage(base: number, equipped: readonly RelicId[]): number {
  const mul = equipped.reduce((acc, id) => acc * (relicById(id).effect.damageMul ?? 1), 1);
  return Math.round(base * mul * 10) / 10;
}

export function heroArmor(base: number, equipped: readonly RelicId[]): number {
  return equipped.reduce((acc, id) => acc + (relicById(id).effect.armorAdd ?? 0), base);
}

export function incomingHeroDamage(raw: number, equipped: readonly RelicId[]): number {
  const mul = equipped.reduce((acc, id) => acc * (relicById(id).effect.damageTakenMul ?? 1), 1);
  return Math.max(1, Math.round(raw * mul));
}

export function healFromYablaka(hp: number, maxHp: number, equipped: readonly RelicId[]): number {
  if (!equipped.includes('yablaka')) return hp;
  const missing = Math.max(0, maxHp - hp);
  return Math.min(maxHp, Math.round(hp + missing * (relicById('yablaka').effect.healFrac ?? 0)));
}

export interface KokayinaPulse {
  attackSpeedMul: number;
  crashed: boolean;
}

/** `elapsed` is seconds since the powder was snorted. */
export function kokayinaPulse(elapsed: number): KokayinaPulse {
  const effect = relicById('kokayina').effect;
  const rush = effect.duration ?? 8;
  const crash = effect.crashDuration ?? 6;
  if (elapsed < 0) return { attackSpeedMul: 1, crashed: false };
  if (elapsed < rush) return { attackSpeedMul: effect.attackSpeedMul ?? 1.4, crashed: false };
  if (elapsed < rush + crash) return { attackSpeedMul: effect.crashAttackSpeedMul ?? 0.7, crashed: true };
  return { attackSpeedMul: 1, crashed: false };
}

/** If the hero dies, both equipped relics are gone. */
export function loseItemsOnHeroDeath(_equipped: readonly RelicId[]): RelicId[] {
  return [];
}

export function canEquip(equipped: readonly RelicId[], next: RelicId): boolean {
  return equipped.length < HERO_ITEM_SLOTS && !equipped.includes(next);
}
