export { AudioManager, createAudioManager } from "./AudioManager";
export {
  SOUND_CATALOG,
  UI_SOUND_IDS,
  GAME_SOUND_IDS,
  MUSIC_FILES,
  resolveMusicState,
  allCatalogFiles,
  cooldownGroup,
} from "./catalog";
export { VoicePool } from "./pool";
export { DEFAULT_SETTINGS } from "./types";
export type {
  AudioManagerOptions,
  AudioSettings,
  BusId,
  MixBusId,
  MusicState,
  PlayOptions,
  SoundDef,
  SoundId,
  LoadGroup,
  VoiceLang,
} from "./types";
export { clamp01, normalizeSettings, busGain, applyVolume, applyMuted } from "./volume";
export {
  canPlay,
  canPlayGlobal,
  createRateLimitState,
  noteStart,
  noteEnd,
} from "./rateLimit";
export { attenuate2D, vary, DEFAULT_POSITIONAL } from "./positional";
