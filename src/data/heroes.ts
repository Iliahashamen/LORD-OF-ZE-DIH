import type { Ability, Hero, HeroId, PlayableFactionId } from './types';

const rally = (id: string, en: string, ru: string): Ability => ({
  id,
  kind: 'rally',
  name: { en, ru },
  desc: {
    en: 'Nearby squads hit harder until the shout dies.',
    ru: 'Свои рядом бьют злее, пока крик не сядет.',
  },
  cooldown: 18,
  duration: 6,
  power: 1.22,
});

const charge = (id: string, en: string, ru: string): Ability => ({
  id,
  kind: 'charge',
  name: { en, ru },
  desc: {
    en: 'The hero and nearby horse slam a line and shove it back.',
    ru: 'Герой и ближняя конница бьют линию и толкают её назад.',
  },
  cooldown: 16,
  duration: 2.4,
  power: 1.45,
});

const arrowRain = (id: string, en: string, ru: string): Ability => ({
  id,
  kind: 'arrowRain',
  name: { en, ru },
  desc: {
    en: 'A dirty rain of shafts on one patch of dirt.',
    ru: 'Грязный дождь стрел на один клочок земли.',
  },
  cooldown: 20,
  duration: 3.2,
  power: 28,
});

const heal = (id: string, en: string, ru: string): Ability => ({
  id,
  kind: 'heal',
  name: { en, ru },
  desc: {
    en: 'Close wounds on the sorriest squad in earshot.',
    ru: 'Штопает самую битую дружину в пределах ора.',
  },
  cooldown: 14,
  duration: 0,
  power: 0.28,
});

const warCry = (id: string, en: string, ru: string): Ability => ({
  id,
  kind: 'warCry',
  name: { en, ru },
  desc: {
    en: 'Enemies nearby slow down and remember their mothers.',
    ru: 'Враги рядом вязнут и вспоминают матерей.',
  },
  cooldown: 17,
  duration: 5,
  power: 0.72,
});

export const HERO_IDS: readonly HeroId[] = [
  'dysonBell',
  'kirkuDoo',
  'johnBlack',
  'kingPupsik',
  'zaziBazazi',
  'princeAzaza',
  'ilamDvesti',
];

export const HEROES: Record<HeroId, Hero> = {
  kingPupsik: {
    id: 'kingPupsik',
    name: 'KING PUPSIK',
    nameRu: 'КИНГ ПУПСИК',
    faction: 'humans',
    unlock: 'default',
    gemCost: 0,
    blurb: {
      en: 'Default Human hero. Wears the crown like a dare and the aura like a tax.',
      ru: 'Герой людей по умолчанию. Корону носит как вызов, ауру — как налог.',
    },
    aura: {
      id: 'royalPresence',
      name: { en: 'Royal Presence', ru: 'Королевская стать' },
      desc: { en: 'Squads near the king take hits on thicker pride. +2 armor.', ru: 'Дружины у короля держат удар толще. +2 брони.' },
      armorAdd: 2,
    },
    abilities: [rally('pupsikRally', 'Royal Rally', 'Королевский сбор'), heal('pupsikHeal', 'Court Blessing', 'Придворное благословение')],
    sprite: 'hero.kingPupsik',
  },
  zaziBazazi: {
    id: 'zaziBazazi',
    name: 'ZAZI BAZAZI',
    nameRu: 'ЗАЗИ БАЗАЗИ',
    faction: 'orcs',
    unlock: 'default',
    gemCost: 0,
    blurb: {
      en: 'Default Orc hero. Two names, one appetite, zero indoor voice.',
      ru: 'Герой орков по умолчанию. Два имени, один аппетит, ноль комнатного голоса.',
    },
    aura: {
      id: 'warlordHunger',
      name: { en: "Warlord's Hunger", ru: 'Голод вождя' },
      desc: { en: 'The warband smells meat. +10% damage.', ru: 'Ватага чует мясо. +10% урона.' },
      damageMul: 1.1,
    },
    abilities: [warCry('zaziCry', 'Bazazi Howl', 'Вой Базази'), charge('zaziCharge', 'Tusk Charge', 'Клыкастый натиск')],
    sprite: 'hero.zaziBazazi',
  },
  dysonBell: {
    id: 'dysonBell',
    name: 'DYSON BELL',
    nameRu: 'ДАЙСОН БЕЛЛ',
    faction: 'any',
    unlock: 'gems',
    gemCost: 8,
    blurb: {
      en: 'Rings the hour and the enemy skulls. Buy him with purple gems.',
      ru: 'Звонит час и вражьи черепа. Покупается за лиловые самоцветы.',
    },
    aura: {
      id: 'bellTempo',
      name: { en: 'Bell Tempo', ru: 'Темп колокола' },
      desc: { en: 'Squads swing on the peal. +8% attack speed.', ru: 'Дружины машут в такт звону. +8% скорости атаки.' },
      attackSpeedMul: 1.08,
    },
    abilities: [arrowRain('dysonRain', 'Bell Rain', 'Колокольный дождь')],
    sprite: 'hero.dysonBell',
  },
  kirkuDoo: {
    id: 'kirkuDoo',
    name: 'KIRKU DOO',
    nameRu: 'КИРКУ ДУ',
    faction: 'any',
    unlock: 'reward',
    gemCost: 7,
    blurb: {
      en: 'Unlocks after the Farms fight, or buy him if patience already died.',
      ru: 'Открывается после Ферм, или купите, если терпение уже сдохло.',
    },
    aura: {
      id: 'dustKick',
      name: { en: 'Dust Kick', ru: 'Пыльный пинок' },
      desc: { en: 'The march gets rude. +10% speed.', ru: 'Марш становится наглым. +10% скорости.' },
      speedMul: 1.1,
    },
    abilities: [charge('kirkuCharge', 'Doo Charge', 'Натиск Ду'), warCry('kirkuCry', 'Kirku Yell', 'Ор Кирку')],
    sprite: 'hero.kirkuDoo',
  },
  johnBlack: {
    id: 'johnBlack',
    name: 'JOHN BLACK',
    nameRu: 'ДЖОН БЛЭК',
    faction: 'any',
    unlock: 'gems',
    gemCost: 10,
    blurb: {
      en: 'A black coat, a blacker joke, and armor that does not laugh.',
      ru: 'Чёрный плащ, ещё чернее шутка и броня, которая не смеётся.',
    },
    aura: {
      id: 'blackSteel',
      name: { en: 'Black Steel', ru: 'Чёрная сталь' },
      desc: { en: 'Nearby squads wear the mood. +6 armor.', ru: 'Ближние дружины носят это настроение. +6 брони.' },
      armorAdd: 6,
    },
    abilities: [rally('johnRally', 'Black Rally', 'Чёрный сбор'), charge('johnCharge', 'Widow Charge', 'Вдовий натиск')],
    sprite: 'hero.johnBlack',
  },
  princeAzaza: {
    id: 'princeAzaza',
    name: 'PRINCE AZAZA',
    nameRu: 'ПРИНЦ АЗАЗА',
    faction: 'any',
    unlock: 'reward',
    gemCost: 9,
    blurb: {
      en: 'Soft hands, sharp purse. Reward for taking the Castle gate, or a gem bribe.',
      ru: 'Мягкие руки, острый кошель. Награда за ворота замка, или взятка самоцветами.',
    },
    aura: {
      id: 'softHands',
      name: { en: 'Soft Hands', ru: 'Мягкие руки' },
      desc: { en: 'Healers near the prince work filthier miracles. +12% heal.', ru: 'Лекари у принца творят грязнее. +12% лечения.' },
      healMul: 1.12,
    },
    abilities: [heal('azazaHeal', 'Azaza Mercy', 'Милость Азазы'), rally('azazaRally', 'Court Rally', 'Придворный сбор')],
    sprite: 'hero.princeAzaza',
  },
  ilamDvesti: {
    id: 'ilamDvesti',
    name: 'ILAM DVESTI',
    nameRu: 'ИЛАМ ДВЕСТИ',
    faction: 'any',
    unlock: 'gems',
    gemCost: 12,
    blurb: {
      en: 'Counts to two hundred, then looses every shaft he owns.',
      ru: 'Считает до двухсот, потом спускает все стрелы, что есть.',
    },
    aura: {
      id: 'twoHundredShafts',
      name: { en: 'Two Hundred Shafts', ru: 'Двести древков' },
      desc: { en: 'Bows lean farther. +10% range.', ru: 'Луки тянутся дальше. +10% дальности.' },
      rangeMul: 1.1,
    },
    abilities: [arrowRain('ilamRain', 'Dvesti Volley', 'Залп Двести'), warCry('ilamCry', 'Count Cry', 'Крик счёта')],
    sprite: 'hero.ilamDvesti',
  },
};

export function heroById(id: HeroId): Hero {
  const hero = HEROES[id];
  if (!hero) throw new Error(`Unknown hero ${id}`);
  return hero;
}

export function defaultHeroId(faction: PlayableFactionId): HeroId {
  return faction === 'humans' ? 'kingPupsik' : 'zaziBazazi';
}

export function startingHeroes(faction: PlayableFactionId): HeroId[] {
  return [defaultHeroId(faction)];
}

/** KIRKU DOO after Farms, PRINCE AZAZA after the Castle gate. */
export function rewardHeroForDistrict(districtId: 'farms' | 'castle-gate'): HeroId {
  return districtId === 'farms' ? 'kirkuDoo' : 'princeAzaza';
}

export function buyableHeroes(): Hero[] {
  return HERO_IDS.map((id) => HEROES[id]).filter((hero) => hero.unlock !== 'default');
}

export function applyAura(
  stats: { hp: number; damage: number; armor: number; speed: number; range: number; heal?: number },
  heroId: HeroId,
): { hp: number; damage: number; armor: number; speed: number; range: number; heal?: number } {
  const aura = heroById(heroId).aura;
  return {
    hp: Math.round(stats.hp * (aura.hpMul ?? 1)),
    damage: Math.round(stats.damage * (aura.damageMul ?? 1) * 10) / 10,
    armor: stats.armor + (aura.armorAdd ?? 0),
    speed: Math.round(stats.speed * (aura.speedMul ?? 1) * 10) / 10,
    range: Math.round(stats.range * (aura.rangeMul ?? 1) * 10) / 10,
    heal: stats.heal === undefined ? undefined : Math.round(stats.heal * (aura.healMul ?? 1) * 10) / 10,
  };
}
