import type { BuildingKind, Difficulty, FactionId, PowerId, UnitKind, UpgradeId } from './ids';

export const TICK = 0.05;
export const MAP_CELLS = 80;
export const CELL = 2.4;
export const WORLD = MAP_CELLS * CELL;

export const START_GOLD = 240;
export const START_GEMS = 1;
export const START_BUILDERS = 2;
export const TOWNHALL_CAP = 24;
export const HOUSE_CAP = 8;
export const MAX_CAP = 60;

export const MINE_SLOTS = 5;
export const SAWMILL_SLOTS = 4;
export const CRYSTAL_SLOTS = 2;
export const MINE_GOLD = 3;
export const SAWMILL_GOLD = 2;
export const GATHER_PERIOD = 2;
export const CRYSTAL_PERIOD = 7;
export const TOWNHALL_INCOME = 2;
export const ECO_MAX_LEVEL = 4;
export const MINE_UPGRADE_COST = [0, 90, 160, 240];
export const MINE_LEVEL_MULT = [1, 1, 1.5, 2.1, 2.8];
export const SAWMILL_UPGRADE_COST = [0, 70, 120, 180];
export const SAWMILL_LEVEL_MULT = [1, 1, 1.45, 1.9, 2.4];
export const RIZHON_RADIUS = 34;
export const TOWNHALL_CAPTURE_CAP = 24;
export const LUMBERJACKS_PER_MILL = 2;
export const CHOP_TIME = 2.4;
export const TIMBER_GOLD = 8;
export const SQUAD_MAX_LEVEL = 5;
export const CATAPULT_DAMAGE = 34;
export const CATAPULT_RANGE = 18;
export const CATAPULT_COOLDOWN = 2.6;
export const BURN_DPS = 5;
export const BURN_TIME = 3.2;
export const FIRE_ARROW_DPS = 8;
export const FIRE_ARROW_BURN = 4.4;
export const FLING_GRAVITY = 18;
export const GEM_INCOME_PERIOD = 28;
export const TIMELINE_PERIOD = 2;

export const POWERS: Record<PowerId, { gems: number; cooldown: number; radius: number }> = {
  volley: { gems: 4, cooldown: 26, radius: 8 },
  heal: { gems: 3, cooldown: 22, radius: 9 },
  reveal: { gems: 2, cooldown: 18, radius: 20 },
  summon: { gems: 8, cooldown: 55, radius: 4 },
};
export const HIGH_GROUND_RANGE = 1.18;
export const HIGH_GROUND_DELTA = 0.55;

export const HERO_RECRUIT_GEMS = 8;
export const HERO_REVIVE_GEMS = 6;
export const HERO_MAX_LEVEL = 8;

export interface Cost {
  gold: number;
  gems?: number;
  time: number;
}

export const BUILDING_COST: Record<Exclude<BuildingKind, 'mine' | 'crystal'>, Cost> = {
  townhall: { gold: 0, time: 0 },
  sawmill: { gold: 90, time: 12 },
  barracks: { gold: 130, time: 14 },
  archery: { gold: 150, time: 16 },
  heavy: { gold: 190, time: 18 },
  tower: { gold: 100, time: 12 },
  house: { gold: 50, time: 9 },
  wall: { gold: 15, time: 4 },
  gate: { gold: 40, time: 7 },
  catapult: { gold: 220, time: 18 },
};

export const BUILDING_HP: Record<BuildingKind, number> = {
  townhall: 4200,
  mine: 900,
  sawmill: 700,
  barracks: 1100,
  archery: 1000,
  heavy: 1200,
  tower: 850,
  house: 550,
  crystal: 500,
  wall: 700,
  gate: 900,
  catapult: 700,
};

export const BUILDING_RADIUS: Record<BuildingKind, number> = {
  townhall: 4.2,
  mine: 3.2,
  sawmill: 3.0,
  barracks: 3.2,
  archery: 3.0,
  heavy: 3.3,
  tower: 2.2,
  house: 2.4,
  crystal: 2.0,
  wall: 1.35,
  gate: 1.7,
  catapult: 2.4,
};

export const BUILDING_LOOT: Record<BuildingKind, { gold: number; gems: number }> = {
  townhall: { gold: 0, gems: 0 },
  mine: { gold: 40, gems: 1 },
  sawmill: { gold: 35, gems: 0 },
  barracks: { gold: 50, gems: 1 },
  archery: { gold: 50, gems: 1 },
  heavy: { gold: 60, gems: 1 },
  tower: { gold: 30, gems: 0 },
  house: { gold: 20, gems: 0 },
  crystal: { gold: 15, gems: 2 },
  wall: { gold: 4, gems: 0 },
  gate: { gold: 10, gems: 0 },
  catapult: { gold: 40, gems: 0 },
};

export interface UnitStats {
  hp: number;
  damage: number;
  range: number;
  speed: number;
  cooldown: number;
  members: number;
  cap: number;
  sight: number;
  cost: Cost;
  trainAt: BuildingKind | 'townhall';
}

export const UNIT_STATS: Record<FactionId, Record<UnitKind, UnitStats>> = {
  humans: {
    builder: { hp: 70, damage: 4, range: 1.6, speed: 7.2, cooldown: 1.1, members: 1, cap: 1, sight: 10, cost: { gold: 40, time: 8 }, trainAt: 'townhall' },
    infantry: { hp: 280, damage: 22, range: 1.8, speed: 6.4, cooldown: 0.9, members: 12, cap: 12, sight: 12, cost: { gold: 50, time: 11 }, trainAt: 'barracks' },
    archer: { hp: 190, damage: 21, range: 11, speed: 6.2, cooldown: 1.0, members: 10, cap: 10, sight: 14, cost: { gold: 50, time: 12 }, trainAt: 'archery' },
    heavy: { hp: 340, damage: 26, range: 1.9, speed: 9.2, cooldown: 0.85, members: 5, cap: 5, sight: 13, cost: { gold: 80, time: 14 }, trainAt: 'heavy' },
    hero: { hp: 720, damage: 38, range: 2.2, speed: 7.4, cooldown: 0.8, members: 1, cap: 0, sight: 16, cost: { gold: 0, gems: HERO_RECRUIT_GEMS, time: 0 }, trainAt: 'townhall' },
  },
  orcs: {
    builder: { hp: 80, damage: 5, range: 1.6, speed: 6.8, cooldown: 1.1, members: 1, cap: 1, sight: 10, cost: { gold: 40, time: 8 }, trainAt: 'townhall' },
    infantry: { hp: 310, damage: 24, range: 1.8, speed: 6.1, cooldown: 0.95, members: 12, cap: 12, sight: 12, cost: { gold: 50, time: 11 }, trainAt: 'barracks' },
    archer: { hp: 180, damage: 20, range: 10.5, speed: 6.0, cooldown: 1.02, members: 10, cap: 10, sight: 14, cost: { gold: 50, time: 12 }, trainAt: 'archery' },
    heavy: { hp: 620, damage: 42, range: 2.4, speed: 5.2, cooldown: 1.25, members: 2, cap: 6, sight: 12, cost: { gold: 90, time: 16 }, trainAt: 'heavy' },
    hero: { hp: 780, damage: 42, range: 2.3, speed: 6.9, cooldown: 0.85, members: 1, cap: 0, sight: 16, cost: { gold: 0, gems: HERO_RECRUIT_GEMS, time: 0 }, trainAt: 'townhall' },
  },
};

export const UPGRADE_COST: Record<UpgradeId, Cost> = {
  fireSwords: { gold: 120, time: 16 },
  fireArrows: { gold: 120, time: 16 },
};

export const TOWER_DAMAGE = 16;
export const TOWER_RANGE = 13;
export const TOWER_COOLDOWN = 1.15;

export const DIFFICULTY: Record<Difficulty, {
  income: number;
  think: number;
  /** Seconds before the AI may send an attack wave. */
  gracePeriod: number;
  firstWave: number;
  waveGap: number;
  armyNeed: number;
  aggro: number;
}> = {
  easy: { income: 0.85, think: 2.2, gracePeriod: 300, firstWave: 300, waveGap: 200, armyNeed: 2, aggro: 0.7 },
  normal: { income: 1, think: 1.4, gracePeriod: 180, firstWave: 180, waveGap: 170, armyNeed: 3, aggro: 1 },
  hard: { income: 1.18, think: 0.9, gracePeriod: 90, firstWave: 90, waveGap: 120, armyNeed: 3, aggro: 1.25 },
};

export function xpForLevel(level: number): number {
  return 80 + level * 55;
}

type CounterKey = UnitKind | 'tower';

/** Archers beat infantry, cavalry and trolls beat archers, infantry and towers beat cavalry. */
export const damageMultiplierMatrix: Record<CounterKey, Partial<Record<CounterKey, number>>> = {
  archer: { infantry: 1.7, heavy: 0.72, builder: 1.15, hero: 0.9 },
  infantry: { archer: 0.7, heavy: 1.38, builder: 1.1 },
  heavy: { archer: 1.55, infantry: 0.78, builder: 1.25 },
  builder: { builder: 1 },
  hero: { infantry: 1.12, archer: 1.12, heavy: 1.05, builder: 1.2 },
  tower: { heavy: 1.7, infantry: 1.08, archer: 0.95, builder: 1.1, hero: 0.85 },
};

export function counterMultiplier(attacker: CounterKey, defender: CounterKey): number {
  return damageMultiplierMatrix[attacker]?.[defender] ?? 1;
}
