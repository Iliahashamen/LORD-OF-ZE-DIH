export type DistrictId = 'farms' | 'market' | 'barracks' | 'hall';
export type UnitKind = 'warrior' | 'archer' | 'lancer' | 'monk' | 'pawn' | 'hero' | 'boss';
export type HeroId = 'king-pupsik' | 'zazi-bazazi';
export type Formation = 'block' | 'line';
export type Side = 'player' | 'enemy';

export interface BattleSoldier {
  id: string;
  hp: number;
  maxHp: number;
}

export interface BattleSquad {
  id: string;
  kind: UnitKind;
  soldiers: BattleSoldier[];
  formation?: Formation;
}

export interface BattleHero {
  id: HeroId;
  name: string;
  hp: number;
  maxHp: number;
}

export interface BattleObstacle {
  x: number;
  y: number;
  kind: 'tree' | 'rock' | 'wall' | 'building' | 'gate' | 'tower' | 'fence' | 'hall';
}

export interface BattleMap {
  id: DistrictId;
  width: number;
  height: number;
  obstacles: BattleObstacle[];
}

export interface BattleConfig {
  districtId: DistrictId;
  playerSquads: BattleSquad[];
  hero: BattleHero;
  items: string[];
  enemySquads: BattleSquad[];
  map: BattleMap;
}

export interface BattleResult {
  districtId: DistrictId;
  won: boolean;
  survivors: BattleSquad[];
  lostSoldiers: string[];
  lootGold: number;
  itemsLost: string[];
  duration: number;
  heroFallen: boolean;
}

export type BattleResultHandler = (result: BattleResult) => void;
