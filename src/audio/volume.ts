import { DEFAULT_SETTINGS, type AudioSettings, type BusId } from "./types";

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function normalizeSettings(partial?: Partial<AudioSettings>): AudioSettings {
  const src = { ...DEFAULT_SETTINGS, ...partial };
  return {
    master: clamp01(src.master),
    music: clamp01(src.music),
    sfx: clamp01(src.sfx),
    ui: clamp01(src.ui),
    muted: Boolean(src.muted),
  };
}

/** Linear bus gain after master volume and mute. */
export function busGain(settings: AudioSettings, bus: BusId): number {
  if (settings.muted) return 0;
  const master = clamp01(settings.master);
  if (bus === "master") return master;
  return master * clamp01(settings[bus]);
}

export function applyVolume(
  settings: AudioSettings,
  bus: BusId,
  value: number,
): AudioSettings {
  const next = { ...settings };
  if (bus === "master") next.master = clamp01(value);
  else next[bus] = clamp01(value);
  return next;
}

export function applyMuted(settings: AudioSettings, muted: boolean): AudioSettings {
  return { ...settings, muted: Boolean(muted) };
}
