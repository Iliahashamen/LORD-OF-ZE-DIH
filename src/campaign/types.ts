/** Shared campaign contracts. Battle, army prep, and items plug in here. */

export type SquadType = 'infantry' | 'archers' | 'lancers' | 'cavalry';

export type DistrictId = 'farms' | 'hall';

export type BuildingKind = 'keep' | 'farm' | 'market' | 'barracks' | 'tower';

export type PlaceableKind = Exclude<BuildingKind, 'keep'>;

export interface Squad {
  type: SquadType;
  count: number;
  hp: number;
  xp: number;
}

export interface Roster {
  squads: Squad[];
}

export interface Resources {
  gold: number;
  food: number;
  gems: number;
}

export interface DistrictReward {
  gold: number;
  food: number;
  gems: number;
}

export interface District {
  id: DistrictId;
  name: string;
  reward: DistrictReward;
  conquered: boolean;
}

export interface PlacedBuilding {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
}

export interface BattleResult {
  districtId: DistrictId;
  won: boolean;
  survivors: Squad[];
  lostSoldiers: number;
  lootGold: number;
  itemsLost: string[];
}

export interface CampaignState {
  v: 2;
  faction: 'humans' | 'orcs';
  resources: Resources;
  roster: Roster;
  districts: District[];
  buildings: PlacedBuilding[];
  bag: string[];
  equipped: string[];
  fed: boolean;
  battlesFought: number;
  won: boolean;
  nextBuildingId: number;
  savedAt: number;
}

export interface ArmyPrepApi {
  openArmyPrep(districtId: DistrictId): void;
}

export interface ItemsApi {
  listShop(): { id: string; gold: number; gems: number }[];
  buyItem(itemId: string): boolean;
  equipItem(itemId: string): boolean;
}

export interface BattleApi {
  startBattle(districtId: DistrictId, army: Squad[]): void;
}

export type BattleResultHandler = (result: BattleResult) => void;
