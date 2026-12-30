import { SAVE_VERSION, loadMatch, storeMatch, type MatchSave } from '../save/storage';
import { cloneState, freshCampaign } from './state';
import type { CampaignState } from './types';

export const CAMPAIGN_SAVE_VERSION = 2;
const KEY = 'lozd-campaign-v2';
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

export function isCampaignState(data: unknown): data is CampaignState {
  if (!data || typeof data !== 'object') return false;
  const save = data as CampaignState;
  return save.v === CAMPAIGN_SAVE_VERSION
    && (save.faction === 'humans' || save.faction === 'orcs' || save.faction === undefined)
    && !!save.resources
    && Array.isArray(save.roster?.squads)
    && Array.isArray(save.districts)
    && Array.isArray(save.buildings);
}

export function loadCampaign(): CampaignState | null {
  try {
    const raw = readStore();
    if (raw) {
      const parsed = JSON.parse(raw) as CampaignState;
      if (isCampaignState(parsed)) {
        if (parsed.faction !== 'orcs') parsed.faction = 'humans';
        return parsed;
      }
    }
    const match = loadMatch();
    const nested = (match as MatchSave & { campaign?: CampaignState } | null)?.campaign;
    if (nested && isCampaignState(nested)) {
      if (nested.faction !== 'orcs') nested.faction = 'humans';
      return nested;
    }
    return null;
  } catch {
    return null;
  }
}

export function storeCampaign(state: CampaignState): void {
  state.savedAt = Date.now();
  const copy = cloneState(state);
  writeStore(JSON.stringify(copy));
  const previous = loadMatch();
  const blob: MatchSave & { campaign: CampaignState } = {
    v: SAVE_VERSION,
    raw: previous?.raw ?? 'campaign',
    playerFaction: previous?.playerFaction ?? 'humans',
    enemyFaction: previous?.enemyFaction ?? 'orcs',
    difficulty: previous?.difficulty ?? 'normal',
    savedAt: copy.savedAt,
    campaign: copy,
  };
  try {
    storeMatch(blob);
  } catch {
    /* versioned match save is optional in node */
  }
}

export function clearCampaign(): void {
  memory.delete(KEY);
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* node tests */
  }
}

export function continueCampaign(): CampaignState {
  return loadCampaign() ?? freshCampaign();
}
