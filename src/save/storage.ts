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

export interface MatchSave {
  v: 1;
  raw: string;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  difficulty: Difficulty;
  savedAt: number;
}

const SETTINGS_KEY = 'lozd-settings-v1';
const SAVE_KEY = 'lozd-match-v1';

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
    const data = JSON.parse(raw) as MatchSave;
    if (data?.v !== 1 || !data.raw) return null;
    return data;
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

export function exportSave(save: MatchSave): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

export function importSave(text: string): MatchSave {
  const json = decodeURIComponent(escape(atob(text.trim())));
  const data = JSON.parse(json) as MatchSave;
  if (data?.v !== 1 || typeof data.raw !== 'string') throw new Error('bad save');
  return data;
}
