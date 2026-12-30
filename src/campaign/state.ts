import { DISTRICTS, START, START_SQUADS } from './balance';
import { startingKeep } from './buildings';
import type { CampaignState } from './types';

export function freshCampaign(faction: 'humans' | 'orcs' = 'humans'): CampaignState {
  return {
    v: 2,
    faction,
    resources: { ...START },
    roster: { squads: START_SQUADS.map((squad) => ({ ...squad })) },
    districts: DISTRICTS.map((district) => ({
      id: district.id,
      name: district.id,
      reward: { ...district.reward },
      conquered: false,
    })),
    buildings: [startingKeep()],
    bag: ['yablaka'],
    equipped: [],
    fed: false,
    battlesFought: 0,
    won: false,
    nextBuildingId: 2,
    savedAt: Date.now(),
  };
}

export function cloneState(state: CampaignState): CampaignState {
  return JSON.parse(JSON.stringify(state)) as CampaignState;
}
