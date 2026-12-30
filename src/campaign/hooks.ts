import { battleMapFor, startBattle as startIsometricBattle } from '../battle';
import type { BattleConfig, BattleResult as FieldBattleResult, BattleSquad } from '../battle/types';
import {
  RELIC_IDS,
  defaultHeroId,
  makeSquadCard,
  rewardHeroForDistrict,
  startingHeroes,
  startingRoster,
  unitById,
  type PlayableFactionId,
  type RelicId,
  type SquadCard,
  type UnitId,
} from '../data';
import { buildBattleConfig, type ConquestBattleConfig } from '../data/battleConfig';
import { openArmyPrep as openMergedArmyPrep } from '../army-prep/open';
import type { ArmyPrepContext } from '../army-prep/state';
import type { BattleResult, CampaignState, DistrictId, Squad, SquadType } from './types';

const UNIT_OF: Record<PlayableFactionId, Record<SquadType, UnitId>> = {
  humans: { infantry: 'militia', archers: 'archers', lancers: 'spearmen', cavalry: 'knights' },
  orcs: { infantry: 'grunts', archers: 'axeThrowers', lancers: 'wolfRiders', cavalry: 'brutes' },
};

export function battlePrepId(districtId: DistrictId): 'farms' | 'hall' {
  return districtId === 'hall' ? 'hall' : 'farms';
}

export function campaignFaction(): PlayableFactionId {
  const raw = new URLSearchParams(location.search).get('faction');
  if (raw === 'orcs' || raw === 'humans') return raw;
  try {
    const saved = JSON.parse(localStorage.getItem('lozd-conquest-v1') ?? 'null') as { faction?: string } | null;
    if (saved?.faction === 'orcs' || saved?.faction === 'humans') return saved.faction;
  } catch {
    /* private mode */
  }
  return 'humans';
}

function rosterCards(state: CampaignState, faction: PlayableFactionId): SquadCard[] {
  const cards = state.roster.squads
    .filter((squad) => squad.count > 0)
    .map((squad) => {
      const unitId = UNIT_OF[faction][squad.type];
      const maxHp = unitById(unitId).hp * squad.count;
      return makeSquadCard(unitId, squad.count, Math.max(1, Math.round(maxHp * (squad.hp / 100))));
    });
  return cards.length ? cards : startingRoster(faction);
}

function ownedItems(state: CampaignState): RelicId[] {
  const bag = [...state.bag, ...state.equipped].filter((id): id is RelicId => (RELIC_IDS as readonly string[]).includes(id));
  return bag.length ? [...new Set(bag)] : ['yablaka'];
}

function unlockedHeroes(state: CampaignState, faction: PlayableFactionId) {
  const heroes = [...startingHeroes(faction)];
  if (state.districts.find((district) => district.id === 'farms')?.conquered) heroes.push(rewardHeroForDistrict('farms'));
  if (state.districts.find((district) => district.id === 'hall')?.conquered) heroes.push(rewardHeroForDistrict('castle-gate'));
  return heroes;
}

export function armyPrepContext(state: CampaignState, faction: PlayableFactionId = campaignFaction()): ArmyPrepContext {
  return {
    faction,
    gold: Math.floor(state.resources.gold),
    gems: state.resources.gems,
    food: Math.floor(state.resources.food),
    roster: rosterCards(state, faction),
    unlockedHeroes: unlockedHeroes(state, faction),
    ownedItems: ownedItems(state),
    heroId: defaultHeroId(faction),
    items: state.equipped.filter((id): id is RelicId => (RELIC_IDS as readonly string[]).includes(id)).slice(0, 2),
  };
}

function fieldSquad(squad: ConquestBattleConfig['playerSquads'][number]): BattleSquad {
  return {
    id: squad.id,
    kind: squad.kind === 'hero' || squad.kind === 'boss' ? 'warrior' : squad.kind,
    soldiers: squad.soldiers.map((soldier) => ({ ...soldier })),
  };
}

export function toBattleConfig(config: ConquestBattleConfig): BattleConfig {
  const heroId = config.hero.id === 'zazi-bazazi' || config.hero.id === 'zaziBazazi' ? 'zazi-bazazi' : 'king-pupsik';
  return {
    districtId: config.districtId,
    playerSquads: config.playerSquads.map(fieldSquad),
    hero: { id: heroId, name: config.hero.name, hp: config.hero.hp, maxHp: config.hero.maxHp },
    items: [...config.items],
    enemySquads: config.enemySquads.map(fieldSquad),
    map: battleMapFor(config.districtId),
  };
}

function survivorsFromField(result: FieldBattleResult, previous: Squad[]): Squad[] {
  const living = result.survivors.reduce((sum, squad) => sum + squad.soldiers.length, 0);
  if (!previous.length) {
    return result.survivors.map((squad) => ({
      type: (squad.kind === 'archer' ? 'archers' : squad.kind === 'lancer' ? 'lancers' : 'infantry') as Squad['type'],
      count: squad.soldiers.length,
      hp: 80,
      xp: result.won ? 1 : 0,
    })).filter((squad) => squad.count > 0);
  }
  let left = living;
  return previous.map((squad) => {
    const count = Math.min(squad.count, left);
    left -= count;
    return { ...squad, count, hp: Math.max(28, Math.round(squad.hp * (result.won ? 0.78 : 0.55))), xp: squad.xp + (result.won ? 1 : 0) };
  }).filter((squad) => squad.count > 0);
}

export function campaignResultFromField(result: FieldBattleResult, previous: Squad[]): BattleResult {
  const survivors = survivorsFromField(result, previous);
  const before = previous.reduce((sum, squad) => sum + squad.count, 0);
  const after = survivors.reduce((sum, squad) => sum + squad.count, 0);
  return {
    districtId: result.districtId === 'hall' ? 'hall' : 'farms',
    won: result.won,
    survivors,
    lostSoldiers: Math.max(result.lostSoldiers.length, Math.max(0, before - after)),
    lootGold: result.lootGold,
    itemsLost: result.itemsLost,
  };
}

export function installCampaignHooks(api: {
  getState: () => CampaignState | null;
  save: () => void;
  pause: (on: boolean) => void;
  showTown: () => void;
  applyResult: (result: BattleResult) => void;
}): void {
  const root = globalThis as typeof globalThis & {
    openArmyPrep?: (districtId: DistrictId) => void;
    startBattle?: (districtId: DistrictId, army: Squad[]) => void;
  };

  root.openArmyPrep = (districtId) => {
    const state = api.getState();
    if (!state) return;
    api.pause(true);
    const ui = document.querySelector<HTMLDivElement>('#ui');
    if (ui) ui.innerHTML = '';
    void openMergedArmyPrep(battlePrepId(districtId), armyPrepContext(state)).then((loadout) => {
      if (!loadout) {
        api.pause(false);
        api.showTown();
        return;
      }
      state.resources.food = Math.max(0, state.resources.food - loadout.foodCost);
      api.save();
      const battle = toBattleConfig(buildBattleConfig(loadout, campaignFaction()));
      startIsometricBattle(battle, (result) => {
        api.pause(false);
        api.applyResult(campaignResultFromField(result, state.roster.squads));
      });
    });
  };

  root.startBattle = (districtId) => {
    root.openArmyPrep?.(districtId);
  };
}
