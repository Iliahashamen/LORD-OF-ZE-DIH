/** Public types for the LORD OF ZE DIH audio module. No game-engine deps. */

export type BusId = "master" | "music" | "sfx" | "ui";

export type MixBusId = "music" | "sfx" | "ui";

export type MusicState =
  | "none"
  | "menu"
  | "battle"
  | "battle_calm"
  | "battle_intense"
  | "victory"
  | "defeat";

export type SoundId =
  | "ui_click"
  | "ui_hover"
  | "panel_open"
  | "panel_close"
  | "building_placed"
  | "construction_complete"
  | "unit_trained"
  | "gold_tick"
  | "gem_pickup"
  | "sword_clash"
  | "sword_clash_1"
  | "sword_clash_2"
  | "sword_clash_3"
  | "arrow_shot"
  | "arrow_hit"
  | "catapult_impact"
  | "building_collapse"
  | "hero_level_up"
  | "ability_cast"
  | "under_attack"
  | "victory"
  | "defeat"
  | "sword_clash_4"
  | "sword_clash_5"
  | "fire_arrow_shot"
  | "fire_arrow_hit"
  | "heavy_step"
  | "body_fling"
  | "vo_resource_attack"
  | "vo_base_under_attack"
  | "vo_building_complete"
  | "vo_unit_ready"
  | "vo_hero_level"
  | "vo_power_ready"
  | "vo_victory"
  | "vo_defeat";

export type LoadGroup = "ui" | "game";

export type VoiceLang = "en" | "ru";

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  ui: number;
  muted: boolean;
}

export interface PlayOptions {
  /** World X of the sound. Omit for non-positional playback. */
  x?: number;
  /** World Z of the sound. Omit for non-positional playback. */
  z?: number;
  /** Camera / listener world X. Falls back to the last setListener() value. */
  listenerX?: number;
  /** Camera / listener world Z. Falls back to the last setListener() value. */
  listenerZ?: number;
  /** Extra gain multiplier, 0-1+. Default 1. */
  volume?: number;
  /** Extra playback-rate multiplier. Default 1. */
  pitch?: number;
}

export interface AudioManagerOptions {
  /** URL prefix for files under public/audio. Default "./audio" for Vite base './'. */
  baseUrl?: string;
  /** Initial mix. Caller owns persistence. */
  settings?: Partial<AudioSettings>;
  /** Distance at which positional gain is ~0.5. Default 28. */
  refDistance?: number;
  /** Distance at which positional sounds are silent. Default 90. */
  maxDistance?: number;
  /** Hard cap on simultaneous SFX+UI voices. Default 28. */
  maxVoices?: number;
  /** Crossfade time for music changes, seconds. Default 1.2. */
  musicCrossfade?: number;
  /** Per-sound cooldown overrides in milliseconds. */
  cooldowns?: Partial<Record<SoundId, number>>;
  /** Announcer language. Default "en". */
  language?: VoiceLang;
}

export interface SoundDef {
  id: SoundId;
  /** Paths relative to baseUrl. Multiple entries are random variants. */
  files: string[];
  bus: MixBusId;
  group: LoadGroup;
  /** Minimum milliseconds between plays of this id. */
  minIntervalMs: number;
  /** Max simultaneous voices for this id. */
  maxVoices: number;
  /** Random pitch spread, e.g. 0.06 = ±6%. */
  pitchVar: number;
  /** Random volume spread, e.g. 0.08 = ±8%. */
  volumeVar: number;
  /** If true, x/z + listener enable 2D attenuation and pan. */
  positional: boolean;
  /** Base gain before bus volume. */
  gain: number;
}

export const DEFAULT_SETTINGS: AudioSettings = {
  master: 1,
  music: 0.7,
  sfx: 0.85,
  ui: 0.8,
  muted: false,
};
