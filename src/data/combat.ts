import { unitById } from './units';
import type { ArmorClass, DamageType, UnitId, UnitRole } from './types';

/**
 * Damage type versus armor class.
 * Pierce loves cloth, hates plate. Crush loves plate, wastes itself on rags.
 * Slash sits in the middle and keeps the line honest.
 */
export const DAMAGE_VS_ARMOR: Record<DamageType, Record<ArmorClass, number>> = {
  pierce: { unarmored: 1.28, light: 1.16, medium: 0.86, heavy: 0.62 },
  slash: { unarmored: 1.14, light: 1.04, medium: 1.0, heavy: 0.78 },
  crush: { unarmored: 0.88, light: 0.84, medium: 1.16, heavy: 1.32 },
};

export const SPEAR_VS_CAVALRY = 1.38;
export const CAVALRY_VS_RANGED = 1.22;
export const RANGED_VS_SPEAR = 1.12;

export function damageMultiplier(damageType: DamageType, armorClass: ArmorClass): number {
  return DAMAGE_VS_ARMOR[damageType][armorClass];
}

export function armorSoak(armor: number): number {
  const safe = Math.max(0, armor);
  return 100 / (100 + safe * 7);
}

export function roleMultiplier(attacker: UnitRole, defender: UnitRole): number {
  if (attacker === 'spear' && defender === 'cavalry') return SPEAR_VS_CAVALRY;
  if (attacker === 'cavalry' && defender === 'ranged') return CAVALRY_VS_RANGED;
  if (attacker === 'ranged' && defender === 'spear') return RANGED_VS_SPEAR;
  return 1;
}

export interface HitInput {
  attackerId: UnitId;
  defenderId: UnitId;
  rawDamage?: number;
  armorBonus?: number;
}

export interface HitResult {
  damage: number;
  typeMul: number;
  roleMul: number;
  soak: number;
}

export function resolveHit(input: HitInput): HitResult {
  const attacker = unitById(input.attackerId);
  const defender = unitById(input.defenderId);
  const raw = input.rawDamage ?? attacker.damage;
  const typeMul = damageMultiplier(attacker.damageType, defender.armorClass);
  const roleMul = roleMultiplier(attacker.role, defender.role);
  const soak = armorSoak(defender.armor + (input.armorBonus ?? 0));
  const damage = Math.max(1, Math.round(raw * typeMul * roleMul * soak));
  return { damage, typeMul, roleMul, soak };
}

export function compositionHint(playerIds: UnitId[], enemyIds: UnitId[]): string[] {
  const hints: string[] = [];
  const enemies = enemyIds.map(unitById);
  const players = playerIds.map(unitById);
  const enemyHeavy = enemies.some((unit) => unit.armorClass === 'heavy');
  const enemyLight = enemies.some((unit) => unit.armorClass === 'light' || unit.armorClass === 'unarmored');
  const enemyCavalry = enemies.some((unit) => unit.role === 'cavalry');
  const hasCrush = players.some((unit) => unit.damageType === 'crush');
  const hasPierce = players.some((unit) => unit.damageType === 'pierce');
  const hasSpear = players.some((unit) => unit.role === 'spear');
  if (enemyHeavy && !hasCrush) hints.push('needCrush');
  if (enemyLight && !hasPierce) hints.push('needPierce');
  if (enemyCavalry && !hasSpear) hints.push('needSpear');
  return hints;
}
