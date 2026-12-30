export type FactionId = 'humans' | 'orcs';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type TeamId = 0 | 1;

export type BuildingKind =
  | 'townhall'
  | 'mine'
  | 'sawmill'
  | 'barracks'
  | 'archery'
  | 'heavy'
  | 'tower'
  | 'house'
  | 'crystal'
  | 'wall'
  | 'gate'
  | 'catapult';

export type UnitKind = 'builder' | 'infantry' | 'archer' | 'heavy' | 'hero';

export type ItemId =
  | 'ringOfJu'
  | 'megaBihSword'
  | 'yablaka'
  | 'braceletOfSoften'
  | 'jacobsKipa'
  | 'kokayina';

export type UpgradeId = 'fireSwords' | 'fireArrows';

export type PowerId = 'volley' | 'heal' | 'reveal' | 'summon';

export type TerrainKind = 'grass' | 'forest' | 'water' | 'bridge' | 'ford' | 'mountain';
