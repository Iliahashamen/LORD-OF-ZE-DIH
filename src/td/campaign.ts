import type { Faction, Soldier } from './battle';

export interface ConquestSave {
  v: 1;
  faction: Faction;
  gold: number;
  gems: number;
  soldiers: Soldier[];
  owned: string[];
  savedAt: number;
}

const KEY = 'lozd-conquest-v1';
const memory = new Map<string, string>();

function readStore(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory.get(KEY) ?? null;
  }
}

function writeStore(value: string): void {
  memory.set(KEY, value);
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* node tests keep the memory copy */
  }
}

export function freshCampaign(faction: Faction): ConquestSave {
  return {
    v: 1,
    faction,
    gold: 160,
    gems: 2,
    soldiers: [1, 2, 3].map((id) => ({ id, rank: 1, alive: true })),
    owned: [],
    savedAt: Date.now(),
  };
}

export function loadCampaign(): ConquestSave | null {
  try {
    const raw = readStore();
    if (!raw) return null;
    const parsed = JSON.parse(atob(raw)) as ConquestSave;
    if (parsed.v !== 1 || !Array.isArray(parsed.soldiers)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function storeCampaign(save: ConquestSave): void {
  save.savedAt = Date.now();
  writeStore(btoa(JSON.stringify(save)));
}

export function clearCampaign(): void {
  localStorage.removeItem(KEY);
}

export function homeTown(faction: Faction): 'rizhon' | 'bomboklat' {
  return faction === 'humans' ? 'rizhon' : 'bomboklat';
}
