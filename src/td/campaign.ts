import { ITEMS, type Faction, type ItemId, type Soldier } from './battle';

export interface ConquestSave {
  v: 1;
  faction: Faction;
  gold: number;
  gems: number;
  soldiers: Soldier[];
  owned: string[];
  bag: ItemId[];
  equipped: ItemId[];
  hintsDone: boolean;
  savedAt: number;
}

const KEY = 'lozd-conquest-v1';
const memory = new Map<string, string>();
const INCOME_CAP = 120;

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
    bag: [],
    equipped: [],
    hintsDone: false,
    savedAt: Date.now(),
  };
}

export function incomeRate(save: ConquestSave): number {
  const spots = save.owned.length;
  const towns = ['rizhon', 'telka', 'bomboklat'].filter((town) => {
    const ids = save.owned.filter((id) => id.startsWith(`${town}-`) || (town === 'telka' && id.startsWith('telka-')));
    return ids.length >= 3;
  }).length;
  return spots * 0.35 + towns * 0.5;
}

export function applyIncome(save: ConquestSave, now = Date.now()): number {
  const elapsed = Math.max(0, (now - save.savedAt) / 1000);
  const gained = Math.min(INCOME_CAP, incomeRate(save) * elapsed);
  save.gold += gained;
  save.savedAt = now;
  return gained;
}

export function recruitInTown(save: ConquestSave): boolean {
  if (save.gold < 50) return false;
  save.gold -= 50;
  const id = Math.max(0, ...save.soldiers.map((soldier) => soldier.id)) + 1;
  save.soldiers.push({ id, rank: 1, alive: true });
  return true;
}

export function grantDrop(save: ConquestSave, won: boolean): ItemId | null {
  if (!won && Math.random() > 0.35) return null;
  if (won && Math.random() > 0.55) return null;
  const pool = ITEMS[save.faction].filter((item) => !save.bag.includes(item) && !save.equipped.includes(item));
  if (!pool.length) return null;
  const item = pool[Math.floor(Math.random() * pool.length)];
  save.bag.push(item);
  return item;
}

export function equipItem(save: ConquestSave, item: ItemId): boolean {
  if (!save.bag.includes(item) || save.equipped.length >= 2) return false;
  save.bag = save.bag.filter((entry) => entry !== item);
  save.equipped.push(item);
  return true;
}

export function loadCampaign(): ConquestSave | null {
  try {
    const raw = readStore();
    if (!raw) return null;
    const parsed = JSON.parse(atob(raw)) as ConquestSave;
    if (parsed.v !== 1 || !Array.isArray(parsed.soldiers)) return null;
    parsed.bag ??= [];
    parsed.equipped ??= [];
    parsed.hintsDone ??= false;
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
  memory.delete(KEY);
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* node tests */
  }
}

export function homeTown(faction: Faction): 'rizhon' | 'bomboklat' {
  return faction === 'humans' ? 'rizhon' : 'bomboklat';
}
