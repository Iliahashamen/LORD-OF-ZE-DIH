import type { BuildingKind, DistrictId, PlaceableKind, SquadType } from './types';

export const MAX_HP = 100;
export const MAX_SQUAD = 6;
export const FEED_PER_SQUAD = 2;
export const UNFED_DAMAGE = 0.75;
export const HEAL_GOLD_PER_SOLDIER = 4;
export const BUILD_RADIUS = 5.2;
export const CAMP = { x: 3.2, y: 7.4 };
export const MAP = { w: 14, h: 12 };

export const START = {
  gold: 156,
  food: 30,
  gems: 2,
};

export const START_SQUADS = [
  { type: 'infantry' as const, count: 8, hp: 100, xp: 0 },
  { type: 'archers' as const, count: 6, hp: 100, xp: 0 },
  { type: 'lancers' as const, count: 4, hp: 100, xp: 0 },
];

export const DISTRICTS: { id: DistrictId; reward: { gold: number; food: number; gems: number } }[] = [
  { id: 'farms', reward: { gold: 52, food: 14, gems: 1 } },
  { id: 'hall', reward: { gold: 96, food: 12, gems: 2 } },
];

export const DISTRICT_ORDER: DistrictId[] = ['farms', 'hall'];

export interface FieldRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Fenced wheat plots. Coordinates are the north-west corner of each rectangle. */
export const FIELDS: FieldRect[] = [
  { x: 0.28, y: 0.72, w: 2.55, h: 2.05 },
  { x: 3.55, y: 10.35, w: 2.85, h: 1.45 },
  { x: 11.05, y: 8.85, w: 2.55, h: 2.35 },
];

export const DISTRICT_POS: Record<DistrictId, { x: number; y: number }> = {
  farms: { x: 7.35, y: 5.15 },
  hall: { x: 11.15, y: 2.85 },
};

/** Cart tracks from the Keep to Farms and the Castle, routed around the houses. */
export const ROADS: { x: number; y: number }[][] = [
  [
    { x: 3.55, y: 7.48 },
    { x: 4.55, y: 7.62 },
    { x: 5.65, y: 7.52 },
    { x: 6.55, y: 7.28 },
    { x: 7.15, y: 6.72 },
    { x: 7.32, y: 5.95 },
  ],
  [
    { x: 7.18, y: 7.38 },
    { x: 8.35, y: 7.55 },
    { x: 9.55, y: 7.42 },
    { x: 10.45, y: 6.95 },
    { x: 10.95, y: 6.15 },
    { x: 11.12, y: 5.15 },
    { x: 11.15, y: 3.85 },
  ],
];

export interface BuildingDef {
  kind: BuildingKind;
  gold: number;
  food: number;
  footprint: number;
  radius: number;
  goldTick: number;
  foodTick: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  keep: { kind: 'keep', gold: 0, food: 0, footprint: 1.35, radius: 4.4, goldTick: 8, foodTick: 4 },
  farm: { kind: 'farm', gold: 34, food: 6, footprint: 1.05, radius: 2.8, goldTick: 0, foodTick: 6 },
  market: { kind: 'market', gold: 46, food: 6, footprint: 1.1, radius: 2.6, goldTick: 12, foodTick: 0 },
  barracks: { kind: 'barracks', gold: 52, food: 8, footprint: 1.2, radius: 3.0, goldTick: 0, foodTick: 0 },
  tower: { kind: 'tower', gold: 40, food: 6, footprint: 0.85, radius: 3.2, goldTick: 0, foodTick: 0 },
};

export const PLACEABLE: PlaceableKind[] = ['farm', 'market', 'barracks', 'tower'];

export const RECRUIT_GOLD: Record<SquadType, number> = {
  infantry: 14,
  archers: 18,
  lancers: 24,
  cavalry: 30,
};

export const BARRACKS_DISCOUNT = 0.75;
export const FIELD_FARM_BONUS = 4;
export const TOWER_LOSS_CUT = 0.25;
export const COMEBACK_GOLD = 40;
export const COMEBACK_FOOD = 10;

export const SHOP = [
  { id: 'yablaka', gold: 0, gems: 2 },
  { id: 'ringOfJu', gold: 0, gems: 3 },
  { id: 'braceletOfSoften', gold: 0, gems: 3 },
  { id: 'megaBihSword', gold: 0, gems: 4 },
];
