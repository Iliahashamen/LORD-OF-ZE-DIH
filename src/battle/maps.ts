import type { BattleMap, BattleObstacle, DistrictId } from './types';

function scatter(kind: BattleObstacle['kind'], spots: [number, number][]): BattleObstacle[] {
  return spots.map(([x, y]) => ({ x, y, kind }));
}

export function battleMapFor(districtId: DistrictId): BattleMap {
  if (districtId === 'hall') {
    const wall: BattleObstacle[] = [];
    for (let y = 2; y <= 20; y++) {
      if (y === 10 || y === 11) wall.push({ x: 18, y, kind: 'gate' });
      else wall.push({ x: 18, y, kind: 'wall' });
    }
    return {
      id: 'hall',
      width: 32,
      height: 24,
      obstacles: [
        ...wall,
        { x: 24, y: 7, kind: 'building' },
        { x: 26, y: 14, kind: 'building' },
        { x: 22, y: 16, kind: 'building' },
        { x: 8, y: 4, kind: 'tree' },
        { x: 10, y: 18, kind: 'tree' },
        { x: 6, y: 12, kind: 'tree' },
      ],
    };
  }
  if (districtId === 'market') {
    return {
      id: 'market',
      width: 32,
      height: 24,
      obstacles: scatter('building', [[12, 6], [16, 8], [14, 16], [20, 14]]).concat(scatter('rock', [[7, 18], [22, 5]])),
    };
  }
  if (districtId === 'barracks') {
    return {
      id: 'barracks',
      width: 32,
      height: 24,
      obstacles: scatter('building', [[15, 5], [15, 18]]).concat(scatter('tree', [[8, 8], [9, 15], [23, 7]])),
    };
  }
  return {
    id: 'farms',
    width: 32,
    height: 24,
    obstacles: scatter('tree', [[9, 5], [11, 17], [20, 6], [22, 16]]).concat(scatter('rock', [[14, 12], [18, 19]])),
  };
}

export function lootFor(districtId: DistrictId): number {
  if (districtId === 'hall') return 90;
  if (districtId === 'market') return 48;
  if (districtId === 'barracks') return 36;
  return 24;
}
