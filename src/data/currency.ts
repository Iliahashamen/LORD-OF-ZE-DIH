import { heroById } from './heroes';
import { relicById } from './relics';
import type { HeroId, RelicId } from './types';

export const START_GOLD_CONQUEST = 180;
export const START_GEMS_CONQUEST = 4;
export const START_FOOD = 24;

export type GemPowerId = 'crownSight' | 'warHorn' | 'gemWard';

export interface GemPower {
  id: GemPowerId;
  name: { en: string; ru: string };
  desc: { en: string; ru: string };
  gems: number;
}

export const GEM_POWERS: Record<GemPowerId, GemPower> = {
  crownSight: {
    id: 'crownSight',
    name: { en: 'Crown Sight', ru: 'Венец зрения' },
    desc: { en: 'See the next enemy squad before it sees you.', ru: 'Увидеть вражью дружину раньше, чем она вас.' },
    gems: 2,
  },
  warHorn: {
    id: 'warHorn',
    name: { en: 'War Horn', ru: 'Боевой рог' },
    desc: { en: 'A rude blast. Nearby friends hit harder for a breath.', ru: 'Хамский рёв. Свои рядом ненадолго бьют злее.' },
    gems: 3,
  },
  gemWard: {
    id: 'gemWard',
    name: { en: 'Gem Ward', ru: 'Самоцветный оберег' },
    desc: { en: 'A thin purple skin. Softens the next ugly surprise.', ru: 'Тонкая лиловая кожа. Смягчает следующий гадкий сюрприз.' },
    gems: 3,
  },
};

export interface Wallet {
  gold: number;
  gems: number;
  food: number;
}

export function canAfford(wallet: Wallet, cost: { gold?: number; gems?: number; food?: number }): boolean {
  return wallet.gold >= (cost.gold ?? 0) && wallet.gems >= (cost.gems ?? 0) && wallet.food >= (cost.food ?? 0);
}

export function spend(wallet: Wallet, cost: { gold?: number; gems?: number; food?: number }): Wallet {
  if (!canAfford(wallet, cost)) throw new Error('Not enough gold, gems, or food');
  return {
    gold: wallet.gold - (cost.gold ?? 0),
    gems: wallet.gems - (cost.gems ?? 0),
    food: wallet.food - (cost.food ?? 0),
  };
}

export function buyRelic(wallet: Wallet, id: RelicId): Wallet {
  return spend(wallet, { gems: relicById(id).gems });
}

export function buyHero(wallet: Wallet, id: HeroId): Wallet {
  const hero = heroById(id);
  if (hero.unlock === 'default') throw new Error(`${hero.name} is already the default hero`);
  return spend(wallet, { gems: hero.gemCost });
}

export function buyGemPower(wallet: Wallet, id: GemPowerId): Wallet {
  return spend(wallet, { gems: GEM_POWERS[id].gems });
}

export function gemPowerById(id: GemPowerId): GemPower {
  return GEM_POWERS[id];
}
