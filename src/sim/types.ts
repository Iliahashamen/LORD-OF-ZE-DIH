import type { BuildingKind, Difficulty, FactionId, ItemId, PowerId, TeamId, UnitKind, UpgradeId } from '../data/ids';

export type OrderKind = 'idle' | 'move' | 'attack' | 'attackMove' | 'gather' | 'build';

export interface Order {
  kind: OrderKind;
  x: number;
  z: number;
  targetId: number | null;
  buildingKind?: BuildingKind;
  plotId?: number;
}

export interface QueueItem {
  unit?: UnitKind;
  upgrade?: UpgradeId;
  left: number;
  total: number;
}

export type BuildingState = 'placing' | 'scaffolding' | 'active' | 'burning' | 'destroyed';

export interface Building {
  id: number;
  team: TeamId | -1;
  kind: BuildingKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  progress: number;
  queue: QueueItem[];
  rallyX: number;
  rallyZ: number;
  workers: number[];
  plotId: number | null;
  cooldown: number;
  alive: boolean;
  level: number;
  burn: number;
  state: BuildingState;
  lastHitTeam: TeamId | -1;
}

export interface Unit {
  id: number;
  team: TeamId;
  faction: FactionId;
  kind: UnitKind;
  x: number;
  z: number;
  px: number;
  pz: number;
  hp: number;
  maxHp: number;
  order: Order;
  path: { x: number; z: number }[];
  pathI: number;
  cooldown: number;
  gatherId: number | null;
  level: number;
  xp: number;
  abilityCd: [number, number];
  rallyBuff: number;
  slow: number;
  alive: boolean;
  facing: number;
  squadId: number;
  command: number;
  bannerBearer: boolean;
  armorTier: number;
  formSlot: number;
  npc: boolean;
  chopId: number | null;
  carrying: boolean;
  chopLeft: number;
  repath: number;
  stance: 'melee' | 'ranged';
  stanceCd: number;
  burn: number;
  soften: number;
  flingVx: number;
  flingVz: number;
  airborne: number;
  flingY: number;
  beast: boolean;
}

export type FogState = 'hidden' | 'explored' | 'visible';

export interface Projectile {
  id: number;
  team: TeamId;
  x: number;
  z: number;
  y: number;
  sx: number;
  sz: number;
  tx: number;
  tz: number;
  targetId: number;
  damage: number;
  speed: number;
  kind: 'arrow' | 'tower' | 'fire';
  attackerKind: UnitKind | 'tower';
  fire: boolean;
}

export interface PlayerState {
  team: TeamId;
  faction: FactionId;
  gold: number;
  gems: number;
  upgrades: UpgradeId[];
  items: ItemId[];
  heroId: number | null;
  heroDead: boolean;
  isAI: boolean;
  powerCd: Record<PowerId, number>;
}

export interface StatSample {
  t: number;
  gold: [number, number];
  gems: [number, number];
  army: [number, number];
  kills: [number, number];
}

export interface MatchStats {
  time: number;
  goldGathered: [number, number];
  gemsGathered: [number, number];
  unitsTrained: [number, number];
  buildingsLost: [number, number];
  kills: [number, number];
  timeline: StatSample[];
}

export type GameEvent =
  | { type: 'gold'; team: TeamId; amount: number; x: number; z: number }
  | { type: 'gem'; team: TeamId; amount: number; x: number; z: number }
  | { type: 'xp'; team: TeamId; amount: number; x: number; z: number }
  | { type: 'hit'; x: number; z: number; amount: number; fire: boolean }
  | { type: 'shot'; x: number; z: number; kind: 'arrow' | 'tower' | 'fire' | 'sword' }
  | { type: 'fling'; id: number; x: number; z: number; force: number }
  | { type: 'power'; team: TeamId; power: PowerId; x: number; z: number }
  | { type: 'death'; id: number; x: number; z: number; building: boolean }
  | { type: 'built'; id: number; x: number; z: number }
  | { type: 'placed'; id: number }
  | { type: 'trained'; team: TeamId; kind: UnitKind }
  | { type: 'levelup'; id: number; x: number; z: number; level: number }
  | { type: 'underAttack'; team: TeamId }
  | { type: 'notify'; key: string; vars?: Record<string, string | number> }
  | { type: 'end'; winner: TeamId };

export interface MatchConfig {
  playerFaction: FactionId;
  enemyFaction: FactionId;
  difficulty: Difficulty;
  seed?: number;
}

export interface Command {
  type:
    | 'move'
    | 'attack'
    | 'attackMove'
    | 'gather'
    | 'build'
    | 'train'
    | 'upgrade'
    | 'upgradeMine'
    | 'stance'
    | 'ability'
    | 'buyItem'
    | 'useItem'
    | 'recruitHero'
    | 'rally'
    | 'stop'
    | 'power';
  ids?: number[];
  x?: number;
  z?: number;
  targetId?: number;
  buildingId?: number;
  unit?: UnitKind;
  building?: BuildingKind;
  plotId?: number;
  upgrade?: UpgradeId;
  slot?: 0 | 1;
  item?: ItemId;
  power?: PowerId;
}
