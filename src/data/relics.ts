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
    nameRu: 'РИНГ ОФ ДЖУ',
    flavor: {
      en: 'Slipped off a saint who owed the tavern. Gold sticks to it like flies on a wedding ham.',
      ru: 'Соскользнуло со святого, что задолжал кабаку. Золото липнет, как мухи к свадебной ветчине.',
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
    nameRu: 'ДЖЕЙКОБС КИПА',
    flavor: {
      en: 'Sits on the hero like a dare. Blows glance off. Dignity does not. Jacob still wants it back.',
      ru: 'Сидит на герое как вызов. Удары скользят. Достоинство — нет. Джейкоб всё ещё хочет её назад.',
    },
    effectText: {
      en: '+3 armor on the hero squad.',
      ru: '+3 брони дружине героя.',
    },
    gems: 7,
    consumable: false,
    effect: { armorAdd: 3 },
    sprite: 'item.jacobsKipa',
  },
  megaBihSword: {
    id: 'megaBihSword',
    name: 'MEGA BIH SWORD',
    nameRu: 'МЕГА БИХ СВОРД',
    flavor: {
      en: 'Too big for a sheath, too proud for a closet. Compensating? Yes. Working? Also yes.',
      ru: 'Для ножен велик, для шкафа горд. Компенсирует? Да. Работает? Тоже да.',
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
    nameRu: 'КОКАЙИНА',
    flavor: {
      en: 'Snort the squad awake. They swing like maniacs, then crash like a cheap wedding.',
      ru: 'Внюхайте дружину в ярость. Машут как психи, потом падают как дешёвая свадьба.',
    },
    effectText: {
      en: 'Squad attack speed +40% for 8s, then -30% for 6s.',
      ru: 'Скорость атаки дружины +40% на 8с, потом -30% на 6с.',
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
    nameRu: 'ЯБЛАКА',
    flavor: {
      en: 'A cursed orchard apple. Bite it and the wounds close. Ask nothing about the worms.',
      ru: 'Яблоко с проклятого сада. Укусите — раны закроются. Про червей не спрашивайте.',
    },
    effectText: {
      en: 'Heal the hero squad for 40% of missing nerve and meat.',
      ru: 'Лечит дружину героя на 40% недостающих нервов и мяса.',
    },
    gems: 3,
    consumable: true,
    effect: { healFrac: 0.4 },
    sprite: 'item.yablaka',
  },
  braceletOfSoften: {
    id: 'braceletOfSoften',
    name: 'BRACELET OF SOFTEN',
    nameRu: 'БРАСЛЕТ ОФ СОФТЕН',
    flavor: {
      en: 'Turns a killing blow into a rude slap. The enemy still hates you, just more gently.',
      ru: 'Смертельный удар становится хамской пощёчиной. Враг всё ещё вас ненавидит, только нежнее.',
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
