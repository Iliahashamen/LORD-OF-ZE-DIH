export const TILE = 16;
export const WORLD_W = 240;
export const WORLD_H = 80;
export const CHUNK = 16;
export const TICK = 0.05;
export const VIEW_W = 480;
export const VIEW_H = 270;

export const START_GOLD = 240;
export const START_GEMS = 1;
export const START_BUILDERS = 2;
export const TOWNHALL_CAP = 12;
export const HOUSE_CAP = 8;
export const MAX_CAP = 60;
export const TOWNHALL_INCOME = 2;
export const MINE_GOLD = 4;
export const SAWMILL_GOLD = 3;
export const CRYSTAL_GEMS = 1;
export const GATHER_PERIOD = 2;
export const CRYSTAL_PERIOD = 8;
export const ECO_MAX_LEVEL = 4;
export const MINE_UPGRADE_COST = [0, 90, 160, 240];
export const MINE_LEVEL_MULT = [1, 1, 1.5, 2.1, 2.8];
export const HERO_RECRUIT_GEMS = 8;
export const HERO_REVIVE_GEMS = 6;
export const HERO_MAX_LEVEL = 8;
export const BURN_DPS = 6;
export const BURN_TIME = 3.2;
export const STANCE_CD = 4;
export const GRAVITY = 520;
export const JUMP_V = 168;

export const PLAYER_TOWN_X = 22;
export const ENEMY_TOWN_X = 218;
export const RIVER_X0 = 114;
export const RIVER_X1 = 126;
export const TUNNEL_Y = 54;
export const DEEP_Y = 66;

export const Tile = {
  Air: 0,
  Grass: 1,
  Dirt: 2,
  Stone: 3,
  Platform: 4,
  Ladder: 5,
  Rope: 6,
  Gold: 7,
  Gem: 8,
  Water: 9,
  Bridge: 10,
  Root: 11,
  Bedrock: 12,
  Moss: 13,
  Wood: 14,
} as const;

export type TileId = (typeof Tile)[keyof typeof Tile];

export function isSolid(t: number): boolean {
  return t === Tile.Grass || t === Tile.Dirt || t === Tile.Stone || t === Tile.Gold || t === Tile.Gem || t === Tile.Root || t === Tile.Bedrock || t === Tile.Moss || t === Tile.Wood || t === Tile.Bridge;
}

export function isClimb(t: number): boolean {
  return t === Tile.Ladder || t === Tile.Rope;
}

export function isPlatform(t: number): boolean {
  return t === Tile.Platform || t === Tile.Bridge;
}
