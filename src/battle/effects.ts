import { armorSoak } from '../data/combat';
import { HERO_IDS, heroById } from '../data/heroes';
import { RELIC_IDS, kokayinaPulse, lootGold, relicById } from '../data/relics';
import type { Ability, HeroId, RelicId } from '../data/types';
import type { UnitKind } from './types';

const HERO_ALIASES: Record<string, HeroId> = {
  'king-pupsik': 'kingPupsik',
  'zazi-bazazi': 'zaziBazazi',
};

const RELIC_ALIASES: Record<string, RelicId> = {
  ring: 'ringOfJu',
};

export function resolveHeroId(raw: string): HeroId | null {
  if ((HERO_IDS as readonly string[]).includes(raw)) return raw as HeroId;
  return HERO_ALIASES[raw] ?? null;
}

export function resolveRelics(items: readonly string[]): RelicId[] {
  const found: RelicId[] = [];
  for (const raw of items) {
    const id = (RELIC_IDS as readonly string[]).includes(raw) ? (raw as RelicId) : RELIC_ALIASES[raw];
    if (id && !found.includes(id)) found.push(id);
  }
  return found.slice(0, 2);
}

export function heroAbilities(heroId: HeroId | null): readonly Ability[] {
  return heroId ? heroById(heroId).abilities : [];
}

/** Base armor by battle kind, before aura and JACOBS KIPA. */
export const KIND_ARMOR: Record<UnitKind, number> = {
  pawn: 1,
  warrior: 4,
  archer: 1,
  lancer: 3,
  monk: 1,
  hero: 4,
  boss: 6,
};

export function playerArmor(kind: UnitKind, heroId: HeroId | null, relics: readonly RelicId[], heroAlive: boolean): number {
  let armor = KIND_ARMOR[kind];
  if (heroAlive && heroId) armor += heroById(heroId).aura.armorAdd ?? 0;
  if (relics.includes('jacobsKipa')) armor += relicById('jacobsKipa').effect.armorAdd ?? 0;
  return armor;
}

export function strikeDamage(raw: number, armor: number): number {
  return Math.max(1, Math.round(raw * armorSoak(armor)));
}

export function heroOutgoing(base: number, relics: readonly RelicId[]): number {
  const mul = relics.reduce((acc, id) => acc * (relicById(id).effect.damageMul ?? 1), 1);
  return base * mul;
}

export function heroIncoming(raw: number, relics: readonly RelicId[]): number {
  const mul = relics.reduce((acc, id) => acc * (relicById(id).effect.damageTakenMul ?? 1), 1);
  return Math.max(1, Math.round(raw * mul));
}

export function auraDamageMul(heroId: HeroId | null, heroAlive: boolean): number {
  if (!heroAlive || !heroId) return 1;
  return heroById(heroId).aura.damageMul ?? 1;
}

export function auraSpeedMul(heroId: HeroId | null, heroAlive: boolean): number {
  if (!heroAlive || !heroId) return 1;
  return heroById(heroId).aura.speedMul ?? 1;
}

export function auraRangeMul(heroId: HeroId | null, heroAlive: boolean): number {
  if (!heroAlive || !heroId) return 1;
  return heroById(heroId).aura.rangeMul ?? 1;
}

export function auraAttackSpeedMul(heroId: HeroId | null, heroAlive: boolean): number {
  if (!heroAlive || !heroId) return 1;
  return heroById(heroId).aura.attackSpeedMul ?? 1;
}

export function auraHealMul(heroId: HeroId | null, heroAlive: boolean): number {
  if (!heroAlive || !heroId) return 1;
  return heroById(heroId).aura.healMul ?? 1;
}

export function kokayinaSpeed(elapsed: number, relics: readonly RelicId[]): number {
  if (!relics.includes('kokayina')) return 1;
  return kokayinaPulse(elapsed).attackSpeedMul;
}

export function yablakaHeal(hp: number, maxHp: number, relics: readonly RelicId[]): number {
  if (!relics.includes('yablaka')) return hp;
  const missing = Math.max(0, maxHp - hp);
  const frac = relicById('yablaka').effect.healFrac ?? 0;
  return Math.min(maxHp, Math.round(hp + missing * frac));
}

export function battleLoot(base: number, relics: readonly RelicId[], won: boolean): number {
  if (!won) return 0;
  return lootGold(base, relics);
}

export function itemsLostOnDeath(items: readonly string[], heroAlive: boolean): string[] {
  return heroAlive ? [] : [...items];
}
