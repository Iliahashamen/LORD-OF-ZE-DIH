export type {
  Ability,
  AbilityKind,
  ArmorClass,
  ArmyPrepLoadout,
  BuildingEffect,
  BuildingEffectKind,
  BuildingId,
  BuildingType,
  DamageType,
  DistrictDef,
  DistrictDefender,
  DistrictId,
  Faction,
  FactionId,
  Hero,
  HeroId,
  HeroUnlock,
  Item,
  ItemEffect,
  LangText,
  LockedFactionId,
  PlayableFactionId,
  RelicId,
  SpriteRef,
  SquadAura,
  SquadCard,
  UnitId,
  UnitRole,
  UnitType,
} from './types';

export {
  FACTIONS,
  LOCKED_FACTIONS,
  PLAYABLE_FACTIONS,
  defenderFaction,
  factionById,
  isPlayableFaction,
  otherPlayableFaction,
} from './factions';

export {
  HUMAN_UNIT_IDS,
  ORC_UNIT_IDS,
  UNITS,
  isUnitId,
  unitById,
  unitsForFaction,
} from './units';

export {
  CAVALRY_VS_RANGED,
  DAMAGE_VS_ARMOR,
  RANGED_VS_SPEAR,
  SPEAR_VS_CAVALRY,
  armorSoak,
  compositionHint,
  damageMultiplier,
  resolveHit,
  roleMultiplier,
} from './combat';

export {
  HEROES,
  HERO_IDS,
  applyAura,
  buyableHeroes,
  defaultHeroId,
  heroById,
  rewardHeroForDistrict,
  startingHeroes,
} from './heroes';

export {
  HERO_ITEM_SLOTS,
  RELICS,
  RELIC_IDS,
  canEquip,
  healFromYablaka,
  heroArmor,
  heroDamage,
  incomingHeroDamage,
  kokayinaPulse,
  lootGold,
  loseItemsOnHeroDeath,
  relicById,
} from './relics';

export {
  GEM_POWERS,
  START_FOOD,
  START_GEMS_CONQUEST,
  START_GOLD_CONQUEST,
  buyGemPower,
  buyHero,
  buyRelic,
  canAfford,
  gemPowerById,
  spend,
  type GemPower,
  type GemPowerId,
  type Wallet,
} from './currency';

export {
  BUILDINGS,
  BUILDING_IDS,
  buildingById,
  canPlaceBuilding,
  footprintCells,
  footprintsOverlap,
  inEffectRadius,
  type PlacedBuilding,
} from './buildings';

export {
  DISTRICTS,
  DISTRICT_IDS,
  armyCapAfterWin,
  armyCapForDistrict,
  districtById,
  enemyGarrison,
  enemyPreviewCards,
  nextDistrict,
  resolveDistrictId,
} from './districts';

export {
  CASTLE_ARMY_CAP,
  START_ARMY_CAP,
  foodCostOf,
  goldValueOf,
  makeSquadCard,
  startingRoster,
  validateLoadout,
} from './army';

export { SPRITE_MANIFEST, allSpriteKeys, spriteByKey, spriteUrl } from './sprites';

export {
  battleDistrictId,
  battleHeroKey,
  buildBattleConfig,
  kokayinaAttackSpeed,
  type BattleDistrictId,
  type BattleHeroConfig,
  type BattleItemConfig,
  type BattleSquadConfig,
  type BattleUnitKind,
  type ConquestBattleConfig,
} from './battleConfig';
