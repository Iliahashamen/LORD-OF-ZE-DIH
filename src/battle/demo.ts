import { battleMapFor } from './maps';
import type { BattleConfig, BattleSquad, DistrictId, UnitKind } from './types';

function squad(id: string, kind: UnitKind, count: number, hp: number): BattleSquad {
  return {
    id,
    kind,
    soldiers: Array.from({ length: count }, (_, index) => ({ id: `${id}-${index + 1}`, hp, maxHp: hp })),
  };
}

export function demoBattle(districtId: DistrictId): BattleConfig {
  const enemies = districtId === 'hall'
    ? [squad('e1', 'warrior', 8, 40), squad('e2', 'archer', 6, 28), squad('e3', 'pawn', 6, 26), squad('boss', 'boss', 1, 220)]
    : [squad('e1', 'pawn', 8, 26), squad('e2', 'warrior', 6, 40), squad('e3', 'archer', 4, 28)];
  return {
    districtId,
    playerSquads: [squad('p1', 'warrior', 8, 46), squad('p2', 'archer', 6, 30), squad('p3', 'pawn', 8, 28), squad('p4', 'lancer', 4, 52)],
    hero: { id: 'king-pupsik', name: 'KING PUPSIK', hp: 110, maxHp: 110 },
    items: ['ring'],
    enemySquads: enemies,
    map: battleMapFor(districtId),
  };
}
