import type { Difficulty, FactionId } from '../data/ids';
import { SAVE_VERSION, SaveError, type MatchSave } from '../save/storage';

const KEY = 'lozd-side-match-v1';

export function loadSideMatch(): MatchSave | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as MatchSave;
    if (!data || data.v !== SAVE_VERSION || typeof data.raw !== 'string') return null;
    return data;
  } catch {
    return null;
  }
}

export function storeSideMatch(save: MatchSave): void {
  localStorage.setItem(KEY, JSON.stringify(save));
}

export function clearSideMatch(): void {
  localStorage.removeItem(KEY);
}

export function makeSideSave(raw: string, playerFaction: FactionId, enemyFaction: FactionId, difficulty: Difficulty): MatchSave {
  return { v: SAVE_VERSION, raw, playerFaction, enemyFaction, difficulty, savedAt: Date.now() };
}

export function readSideSave(data: MatchSave): MatchSave {
  if (!data || data.v !== SAVE_VERSION || !data.raw) throw new SaveError('That save string could not be read.');
  return data;
}
