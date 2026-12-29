import type { MusicState, SoundDef, SoundId } from "./types";

export type { SoundDef };

export const SOUND_CATALOG: Record<SoundId, SoundDef> = {
  ui_click: {
    id: "ui_click",
    files: ["ui/ui_click.wav"],
    bus: "ui",
    group: "ui",
    minIntervalMs: 30,
    maxVoices: 4,
    pitchVar: 0.03,
    volumeVar: 0.04,
    positional: false,
    gain: 0.7,
  },
  ui_hover: {
    id: "ui_hover",
    files: ["ui/ui_hover.wav"],
    bus: "ui",
    group: "ui",
    minIntervalMs: 45,
    maxVoices: 2,
    pitchVar: 0.02,
    volumeVar: 0.03,
    positional: false,
    gain: 0.45,
  },
  panel_open: {
    id: "panel_open",
    files: ["ui/panel_open.wav"],
    bus: "ui",
    group: "ui",
    minIntervalMs: 80,
    maxVoices: 2,
    pitchVar: 0.02,
    volumeVar: 0.03,
    positional: false,
    gain: 0.75,
  },
  panel_close: {
    id: "panel_close",
    files: ["ui/panel_close.wav"],
    bus: "ui",
    group: "ui",
    minIntervalMs: 80,
    maxVoices: 2,
    pitchVar: 0.02,
    volumeVar: 0.03,
    positional: false,
    gain: 0.72,
  },
  building_placed: {
    id: "building_placed",
    files: ["sfx/building_placed.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 90,
    maxVoices: 3,
    pitchVar: 0.04,
    volumeVar: 0.05,
    positional: true,
    gain: 0.9,
  },
  construction_complete: {
    id: "construction_complete",
    files: ["sfx/construction_complete.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 200,
    maxVoices: 2,
    pitchVar: 0.02,
    volumeVar: 0.03,
    positional: true,
    gain: 0.85,
  },
  unit_trained: {
    id: "unit_trained",
    files: ["sfx/unit_trained.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 140,
    maxVoices: 3,
    pitchVar: 0.03,
    volumeVar: 0.04,
    positional: true,
    gain: 0.8,
  },
  gold_tick: {
    id: "gold_tick",
    files: ["sfx/gold_tick.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 250,
    maxVoices: 1,
    pitchVar: 0.04,
    volumeVar: 0.05,
    positional: false,
    gain: 0.28,
  },
  gem_pickup: {
    id: "gem_pickup",
    files: ["sfx/gem_pickup.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 80,
    maxVoices: 3,
    pitchVar: 0.05,
    volumeVar: 0.05,
    positional: true,
    gain: 0.8,
  },
  sword_clash: {
    id: "sword_clash",
    files: [
      "sfx/sword_clash_1.wav",
      "sfx/sword_clash_2.wav",
      "sfx/sword_clash_3.wav",
      "sfx/sword_clash_4.wav",
      "sfx/sword_clash_5.wav",
    ],
    bus: "sfx",
    group: "game",
    minIntervalMs: 120,
    maxVoices: 4,
    pitchVar: 0.07,
    volumeVar: 0.1,
    positional: true,
    gain: 0.78,
  },
  sword_clash_1: {
    id: "sword_clash_1",
    files: ["sfx/sword_clash_1.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 120,
    maxVoices: 3,
    pitchVar: 0.06,
    volumeVar: 0.08,
    positional: true,
    gain: 0.78,
  },
  sword_clash_2: {
    id: "sword_clash_2",
    files: ["sfx/sword_clash_2.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 120,
    maxVoices: 3,
    pitchVar: 0.06,
    volumeVar: 0.08,
    positional: true,
    gain: 0.78,
  },
  sword_clash_3: {
    id: "sword_clash_3",
    files: ["sfx/sword_clash_3.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 120,
    maxVoices: 3,
    pitchVar: 0.06,
    volumeVar: 0.08,
    positional: true,
    gain: 0.78,
  },
  arrow_shot: {
    id: "arrow_shot",
    files: ["sfx/arrow_shot.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 40,
    maxVoices: 5,
    pitchVar: 0.06,
    volumeVar: 0.08,
    positional: true,
    gain: 0.7,
  },
  arrow_hit: {
    id: "arrow_hit",
    files: ["sfx/arrow_hit.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 40,
    maxVoices: 5,
    pitchVar: 0.06,
    volumeVar: 0.08,
    positional: true,
    gain: 0.75,
  },
  catapult_impact: {
    id: "catapult_impact",
    files: ["sfx/catapult_impact.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 160,
    maxVoices: 3,
    pitchVar: 0.04,
    volumeVar: 0.06,
    positional: true,
    gain: 0.95,
  },
  building_collapse: {
    id: "building_collapse",
    files: ["sfx/building_collapse.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 250,
    maxVoices: 2,
    pitchVar: 0.03,
    volumeVar: 0.04,
    positional: true,
    gain: 0.95,
  },
  hero_level_up: {
    id: "hero_level_up",
    files: ["sfx/hero_level_up.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 400,
    maxVoices: 1,
    pitchVar: 0.01,
    volumeVar: 0.02,
    positional: false,
    gain: 0.9,
  },
  ability_cast: {
    id: "ability_cast",
    files: ["sfx/ability_cast.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 90,
    maxVoices: 3,
    pitchVar: 0.05,
    volumeVar: 0.05,
    positional: true,
    gain: 0.82,
  },
  under_attack: {
    id: "under_attack",
    files: ["sfx/under_attack.wav"],
    bus: "sfx",
    group: "game",
    minIntervalMs: 8000,
    maxVoices: 1,
    pitchVar: 0,
    volumeVar: 0,
    positional: false,
    gain: 0.95,
  },
  victory: {
    id: "victory",
    files: ["music/victory.mp3"],
    bus: "music",
    group: "game",
    minIntervalMs: 1000,
    maxVoices: 1,
    pitchVar: 0,
    volumeVar: 0,
    positional: false,
    gain: 1,
  },
  defeat: {
    id: "defeat",
    files: ["music/defeat.mp3"],
    bus: "music",
    group: "game",
    minIntervalMs: 1000,
    maxVoices: 1,
    pitchVar: 0,
    volumeVar: 0,
    positional: false,
    gain: 1,
  },
  sword_clash_4: clashDef("sword_clash_4", "sfx/sword_clash_4.wav"),
  sword_clash_5: clashDef("sword_clash_5", "sfx/sword_clash_5.wav"),
  fire_arrow_shot: sfxDef("fire_arrow_shot", "sfx/fire_arrow_shot.wav", 50, 4, 0.8),
  fire_arrow_hit: sfxDef("fire_arrow_hit", "sfx/fire_arrow_hit.wav", 70, 4, 0.9),
  heavy_step: sfxDef("heavy_step", "sfx/heavy_step.wav", 180, 3, 0.92),
  body_fling: sfxDef("body_fling", "sfx/body_fling.wav", 140, 3, 0.9),
  vo_resource_attack: voDef("vo_resource_attack", "resource_attack"),
  vo_base_under_attack: voDef("vo_base_under_attack", "base_under_attack"),
  vo_building_complete: voDef("vo_building_complete", "building_complete"),
  vo_unit_ready: voDef("vo_unit_ready", "unit_ready"),
  vo_hero_level: voDef("vo_hero_level", "hero_level"),
  vo_power_ready: voDef("vo_power_ready", "power_ready"),
  vo_victory: voDef("vo_victory", "victory"),
  vo_defeat: voDef("vo_defeat", "defeat"),
};

function clashDef(id: SoundId, file: string): SoundDef {
  return {
    id,
    files: [file],
    bus: "sfx",
    group: "game",
    minIntervalMs: 120,
    maxVoices: 3,
    pitchVar: 0.06,
    volumeVar: 0.08,
    positional: true,
    gain: 0.82,
  };
}

function sfxDef(id: SoundId, file: string, minIntervalMs: number, maxVoices: number, gain: number): SoundDef {
  return {
    id,
    files: [file],
    bus: "sfx",
    group: "game",
    minIntervalMs,
    maxVoices,
    pitchVar: 0.05,
    volumeVar: 0.06,
    positional: true,
    gain,
  };
}

function voDef(id: SoundId, key: string): SoundDef {
  return {
    id,
    files: [`vo/en/${key}.mp3`, `vo/ru/${key}.mp3`],
    bus: "sfx",
    group: "game",
    minIntervalMs: 5000,
    maxVoices: 1,
    pitchVar: 0,
    volumeVar: 0,
    positional: false,
    gain: 1,
  };
}

export const UI_SOUND_IDS: SoundId[] = (
  Object.values(SOUND_CATALOG) as SoundDef[]
)
  .filter((d) => d.group === "ui")
  .map((d) => d.id);

export const GAME_SOUND_IDS: SoundId[] = (
  Object.values(SOUND_CATALOG) as SoundDef[]
)
  .filter((d) => d.group === "game")
  .map((d) => d.id);

export const MUSIC_FILES: Record<Exclude<MusicState, "none" | "battle">, string> = {
  menu: "music/menu.mp3",
  battle_calm: "music/battle_calm.mp3",
  battle_intense: "music/battle_intense.mp3",
  victory: "music/victory.mp3",
  defeat: "music/defeat.mp3",
};

export function resolveMusicState(state: MusicState): Exclude<MusicState, "battle"> {
  if (state === "battle") return "battle_calm";
  return state;
}

/** Clash variants share one cooldown so a battle cannot fire two clashes inside 120 ms. */
export function cooldownGroup(id: SoundId): SoundId {
  if (
    id === "sword_clash_1" ||
    id === "sword_clash_2" ||
    id === "sword_clash_3" ||
    id === "sword_clash_4" ||
    id === "sword_clash_5"
  ) {
    return "sword_clash";
  }
  if (id.startsWith("vo_")) return "vo_base_under_attack";
  return id;
}

export function allCatalogFiles(): string[] {
  const files = new Set<string>();
  for (const def of Object.values(SOUND_CATALOG)) {
    for (const file of def.files) files.add(file);
  }
  for (const file of Object.values(MUSIC_FILES)) files.add(file);
  return [...files];
}
