import type { BattleMap, BattleObstacle, DistrictId } from './types';

function scatter(kind: BattleObstacle['kind'], spots: [number, number][]): BattleObstacle[] {
  return spots.map(([x, y]) => ({ x, y, kind }));
}

export const CASTLE_WALL_Y = 8;
export const CASTLE_GATE_X = [15, 16] as const;
export const CASTLE_TOWER_X = [2, 6, 10, 21, 25, 29] as const;
export const CASTLE_LADDER_X = [4, 8, 12, 19, 23, 27] as const;
export const CASTLE_GATE_HP = 2200;
export const CASTLE_HALL = { x: 15.5, y: 3.2 };
export const CASTLE_HALL_HP = 640;
export const CASTLE_FINALE_SECONDS = 5.4;

function castleWall(): BattleObstacle[] {
  const wall: BattleObstacle[] = [];
  for (let x = 0; x < 32; x++) {
    if (x === CASTLE_GATE_X[0] || x === CASTLE_GATE_X[1]) wall.push({ x, y: CASTLE_WALL_Y, kind: 'gate' });
    else if ((CASTLE_TOWER_X as readonly number[]).includes(x)) wall.push({ x, y: CASTLE_WALL_Y, kind: 'tower' });
    else wall.push({ x, y: CASTLE_WALL_Y, kind: 'wall' });
  }
  return wall;
}

export function battleMapFor(districtId: DistrictId): BattleMap {
  if (districtId === 'hall') {
    return {
      id: 'hall',
      width: 32,
      height: 24,
      obstacles: [
        ...castleWall(),
        { x: 15, y: 3, kind: 'hall' },
        ...scatter('building', [[4, 4], [8, 5], [11, 3], [13, 5], [19, 4], [22, 5], [26, 3], [29, 5], [4, 11], [7, 12], [10, 11], [22, 11], [25, 12], [28, 11], [5, 16], [27, 17]]),
        ...scatter('tree', [[1, 2], [2, 5], [30, 2], [29, 5], [1, 20], [3, 22], [29, 21], [30, 19], [0, 12], [31, 13]]),
        ...scatter('fence', [[3, 13], [4, 13], [27, 14], [28, 14]]),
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
    obstacles: [
      ...scatter('building', [[5, 4], [9, 5], [22, 4], [26, 5], [4, 16], [8, 18], [24, 17], [28, 15]]),
      ...scatter('tree', [[1, 2], [2, 4], [3, 7], [29, 3], [30, 6], [28, 2], [1, 20], [3, 22], [29, 21], [30, 18], [0, 11], [31, 12]]),
      ...scatter('fence', [[3, 8], [4, 8], [5, 8], [6, 8], [25, 9], [26, 9], [27, 9], [28, 9], [3, 14], [4, 14], [5, 14], [26, 15], [27, 15], [28, 15]]),
    ],
  };
}

export function lootFor(districtId: DistrictId): number {
  if (districtId === 'hall') return 90;
  if (districtId === 'market') return 48;
  if (districtId === 'barracks') return 36;
  return 24;
}

export function onBattleRoad(mapId: DistrictId, x: number, y: number): boolean {
  const cx = 15.5;
  if (Math.abs(x - cx) <= 1.05) return true;
  if (mapId === 'hall' && y >= 8 && y <= 9 && Math.abs(x - cx) <= 2.4) return true;
  void mapId;
  return false;
}
