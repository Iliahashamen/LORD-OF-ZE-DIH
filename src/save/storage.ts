import type { Difficulty, FactionId } from '../data/ids';
import type { Lang } from '../i18n';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  mute: boolean;
  brightness: number;
  quality: 'low' | 'medium' | 'high';
  lang: Lang;
}

export const SAVE_VERSION = 1;

export interface MatchSave {
  v: typeof SAVE_VERSION;
  raw: string;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  difficulty: Difficulty;
  savedAt: number;
  campaign?: unknown;
}

export class SaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveError';
  }
}

const SETTINGS_KEY = 'lozd-settings-v1';
const SAVE_KEY = 'lozd-match-v1';
const SLOT_KEY = 'lozd-slot-v1-';

export const defaultSettings = (): Settings => ({
  master: 0.8,
  music: 0.55,
  sfx: 0.8,
  mute: false,
  brightness: 1,
  quality: 'medium',
  lang: 'en',
});

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings();
    return { ...defaultSettings(), ...JSON.parse(raw) as Partial<Settings> };
  } catch {
    return defaultSettings();
  }
}

export function storeSettings(settings: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadMatch(): MatchSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return readSave(JSON.parse(raw) as MatchSave);
  } catch {
    return null;
  }
}

export function storeMatch(save: MatchSave): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function clearMatch(): void {
  localStorage.removeItem(SAVE_KEY);
}

export function storeSlot(slot: 1 | 2 | 3, save: MatchSave): void {
  localStorage.setItem(SLOT_KEY + slot, JSON.stringify(save));
}

export function loadSlot(slot: 1 | 2 | 3): MatchSave | null {
  try {
    const raw = localStorage.getItem(SLOT_KEY + slot);
    if (!raw) return null;
    return readSave(JSON.parse(raw) as MatchSave);
  } catch {
    return null;
  }
}

export function exportSave(save: MatchSave): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

export function importSave(text: string): MatchSave {
  try {
    const json = decodeURIComponent(escape(atob(text.trim())));
    return readSave(JSON.parse(json) as MatchSave);
  } catch (error) {
    if (error instanceof SaveError) throw error;
    throw new SaveError('That save string could not be read.');
  }
}

function readSave(data: MatchSave): MatchSave {
  if (!data || data.v !== SAVE_VERSION || typeof data.raw !== 'string' || !data.raw) {
    throw new SaveError('That save string could not be read.');
  }
  return data;
}
