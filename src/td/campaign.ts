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
  difficulty: 'easy' | 'normal';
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
    bag: [ITEMS[faction][0]],
    equipped: [],
    hintsDone: false,
    difficulty: 'normal',
    savedAt: Date.now(),
  };
}

export function incomeRate(save: ConquestSave): number {
  const spots = save.owned.length;
  const towns = MARCH.filter((town) => townConquered(save, town)).length;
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
    parsed.difficulty ??= 'normal';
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

export const MARCH = ['rizhon', 'telka', 'batyah', 'amsterdam', 'bomboklat'] as const;

export const TOWN_TARGETS: Record<string, string[]> = {
  rizhon: ['rizhon-farms', 'rizhon-market', 'rizhon-barracks', 'rizhon-hall'],
  telka: ['telka-farms', 'telka-market', 'telka-barracks', 'telka-hall'],
};

export function townConquered(save: ConquestSave, town: string): boolean {
  const targets = TOWN_TARGETS[town];
  return !!targets && targets.every((id) => save.owned.includes(id));
}

export function townUnlocked(save: ConquestSave, town: string): boolean {
  const index = MARCH.indexOf(town as (typeof MARCH)[number]);
  if (index < 0 || index > 1) return false;
  if (index === 0) return true;
  return townConquered(save, MARCH[index - 1]);
}

export function spotUnlocked(save: ConquestSave, town: string, battle: string): boolean {
  if (!townUnlocked(save, town)) return false;
  const targets = TOWN_TARGETS[town] ?? [];
  const index = targets.indexOf(battle);
  if (index <= 0) return index === 0;
  return save.owned.includes(targets[index - 1]);
}

export function homeTown(_faction: Faction): 'rizhon' {
  return 'rizhon';
}

export function battleTier(battle: string): number {
  if (battle.startsWith('telka-')) return battle.endsWith('hall') ? 4 : 3;
  return battle.endsWith('hall') ? 2 : 1;
}

export function comebackGold(save: ConquestSave): void {
  if (save.gold < 40) save.gold = 40;
}
