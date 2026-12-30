/** Shared conquest types. Battle and campaign import these; they do not own them. */

export type LangText = { en: string; ru: string };

export type PlayableFactionId = 'humans' | 'orcs';
export type LockedFactionId = 'aliens' | 'cyborgs';
export type FactionId = PlayableFactionId | LockedFactionId;

export type DamageType = 'pierce' | 'slash' | 'crush';
export type ArmorClass = 'unarmored' | 'light' | 'medium' | 'heavy';

export type UnitRole = 'militia' | 'infantry' | 'ranged' | 'spear' | 'cavalry' | 'heavy' | 'healer';

export type HumanUnitId = 'militia' | 'swordsmen' | 'archers' | 'spearmen' | 'knights' | 'monk';
export type OrcUnitId = 'grunts' | 'axeThrowers' | 'brutes' | 'wolfRiders' | 'shaman';
export type UnitId = HumanUnitId | OrcUnitId;

export type HeroId =
  | 'dysonBell'
  | 'kirkuDoo'
  | 'johnBlack'
  | 'kingPupsik'
  | 'zaziBazazi'
  | 'princeAzaza'
  | 'ilamDvesti';

export type RelicId =
  | 'ringOfJu'
  | 'jacobsKipa'
  | 'megaBihSword'
  | 'kokayina'
  | 'yablaka'
  | 'braceletOfSoften';

export type AbilityKind = 'rally' | 'charge' | 'arrowRain' | 'heal' | 'warCry';

export type HeroUnlock = 'default' | 'reward' | 'gems';

export interface UnitType {
  id: UnitId;
  faction: PlayableFactionId;
  name: LangText;
  blurb: LangText;
  role: UnitRole;
  /** Hit points of one soldier in the squad. */
  hp: number;
  damage: number;
  range: number;
  speed: number;
  armor: number;
  armorClass: ArmorClass;
  damageType: DamageType;
  /** Gold to raise one squad. */
  cost: number;
  /** Food upkeep for one squad on the march. */
  food: number;
  squadSize: number;
  /** Heal per pulse. Present only on healer squads. */
  heal?: number;
  sprite: string;
}

export interface Faction {
  id: FactionId;
  playable: boolean;
  name: LangText;
  blurb: LangText;
  colors: { primary: string; secondary: string };
  defaultHeroId: HeroId | null;
  unitIds: readonly UnitId[];
}

export interface Ability {
  id: string;
  kind: AbilityKind;
  name: LangText;
  desc: LangText;
  cooldown: number;
  duration: number;
  /** Magnitude: damage mul, heal fraction, slow, or rain damage. */
  power: number;
}

export interface SquadAura {
  id: string;
  name: LangText;
  desc: LangText;
  hpMul?: number;
  damageMul?: number;
  armorAdd?: number;
  speedMul?: number;
  rangeMul?: number;
  attackSpeedMul?: number;
  healMul?: number;
}

export interface Hero {
  id: HeroId;
  /** Exact display name, always uppercase Latin. */
  name: string;
  nameRu: string;
  faction: PlayableFactionId | 'any';
  unlock: HeroUnlock;
  gemCost: number;
  blurb: LangText;
  aura: SquadAura;
  abilities: readonly Ability[];
  sprite: string;
}

export interface ItemEffect {
  goldLootMul?: number;
  damageMul?: number;
  armorAdd?: number;
  healFrac?: number;
  attackSpeedMul?: number;
  crashAttackSpeedMul?: number;
  duration?: number;
  crashDuration?: number;
  damageTakenMul?: number;
}

export interface Item {
  id: RelicId;
  name: string;
  nameRu: string;
  flavor: LangText;
  effectText: LangText;
  gems: number;
  consumable: boolean;
  effect: ItemEffect;
  sprite: string;
}

export interface SquadCard {
  unitId: UnitId;
  count: number;
  hp: number;
  maxHp: number;
}

export type BuildingId = 'farm' | 'market' | 'barracks' | 'tower';

export type BuildingEffectKind = 'food' | 'gold' | 'recruit' | 'defense';

export interface BuildingEffect {
  kind: BuildingEffectKind;
  /** Food per tick, gold per tick, recruit slots, or tower damage. */
  amount: number;
  /** Seconds between pulses. Towers use this as shot cooldown. */
  period: number;
}

export interface BuildingType {
  id: BuildingId;
  name: LangText;
  blurb: LangText;
  /** Gold to place one building. */
  cost: number;
  /** Footprint in world tiles. Campaign uses this for free placement. */
  footprint: { w: number; h: number };
  /** Tiles from the building center where the effect applies. */
  radius: number;
  effect: BuildingEffect;
  hp: number;
  sprite: string;
}

export interface DistrictDefender {
  unitId: UnitId;
  count: number;
}

export type DistrictId = 'farms' | 'castle-gate';

export interface DistrictDef {
  id: DistrictId;
  town: 'rizhon';
  order: 1 | 2;
  name: LangText;
  /** Squads the player may bring into this fight. */
  armyCap: number;
  /** Squads the other faction fields when this district is attacked. */
  garrisonHumans: readonly DistrictDefender[];
  garrisonOrcs: readonly DistrictDefender[];
}

export interface ArmyPrepLoadout {
  districtId: DistrictId;
  squads: SquadCard[];
  heroId: HeroId;
  items: RelicId[];
  foodCost: number;
}

export interface SpriteRef {
  key: string;
  placeholder: string;
  /** Path the isometric kit should drop in. Missing files fall back to placeholder. */
  iso: string;
  kind: 'unit' | 'hero' | 'item' | 'ui' | 'portrait';
}
