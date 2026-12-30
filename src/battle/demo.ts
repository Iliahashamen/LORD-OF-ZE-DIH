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
    ? [squad('e1', 'warrior', 4, 40), squad('e2', 'archer', 3, 28), squad('boss', 'boss', 1, 220)]
    : [squad('e1', 'pawn', 4, 26), squad('e2', 'warrior', 2, 40)];
  return {
    districtId,
    playerSquads: [squad('p1', 'warrior', 4, 46), squad('p2', 'archer', 3, 30), squad('p3', 'pawn', 4, 28)],
    hero: { id: 'king-pupsik', name: 'KING PUPSIK', hp: 110, maxHp: 110 },
    items: ['ring'],
    enemySquads: enemies,
    map: battleMapFor(districtId),
  };
}
