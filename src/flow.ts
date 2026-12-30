import { openArmyPrep } from './army-prep/open';
import { demoContext, type ArmyPrepContext } from './army-prep/state';
import { startBattle } from './battle';
import { battleMapFor } from './battle/maps';
import type { BattleConfig, BattleResult as FieldResult, BattleSquad, UnitKind } from './battle/types';
import { enterBattleView, getCampaignState, onBattleResult, showTown } from './campaign/game';
import type { BattleResult as CampaignResult, CampaignState, DistrictId, Squad, SquadType } from './campaign/types';
import { buildBattleConfig } from './data/battleConfig';
import { startingRoster } from './data/army';
import { defaultHeroId, startingHeroes } from './data/heroes';
import type { ArmyPrepLoadout, PlayableFactionId, RelicId, SquadCard, UnitId } from './data/types';
import { makeSquadCard } from './data/army';

const UNIT_OF: Record<PlayableFactionId, Record<SquadType, UnitId>> = {
  humans: { infantry: 'swordsmen', archers: 'archers', lancers: 'spearmen', cavalry: 'knights' },
  orcs: { infantry: 'grunts', archers: 'axeThrowers', lancers: 'brutes', cavalry: 'wolfRiders' },
};

const TYPE_OF: Record<UnitKind, SquadType> = {
  pawn: 'infantry',
  warrior: 'infantry',
  archer: 'archers',
  lancer: 'lancers',
  monk: 'infantry',
  hero: 'infantry',
  boss: 'infantry',
};

function factionOf(state: CampaignState | null): PlayableFactionId {
  return state?.faction === 'orcs' ? 'orcs' : 'humans';
}

function prepDistrict(id: DistrictId): 'farms' | 'castle-gate' {
  return id === 'hall' ? 'castle-gate' : 'farms';
}

function contextFromCampaign(state: CampaignState | null): ArmyPrepContext {
  const faction = factionOf(state);
  if (!state) return demoContext(faction);
  const roster: SquadCard[] = state.roster.squads
    .filter((squad) => squad.count > 0)
    .map((squad) => {
      const unitId = UNIT_OF[faction][squad.type];
      const card = makeSquadCard(unitId, squad.count);
      const hp = Math.max(1, Math.round(card.maxHp * (squad.hp / 100)));
      return { ...card, hp };
    });
  const owned = [...state.bag, ...state.equipped].filter((item): item is RelicId =>
    item === 'megaBihSword' || item === 'jacobsKipa' || item === 'braceletOfSoften' || item === 'yablaka' || item === 'kokayina' || item === 'ringOfJu',
  );
  return {
    faction,
    gold: Math.floor(state.resources.gold),
    gems: state.resources.gems,
    food: Math.floor(state.resources.food),
    roster: roster.length ? roster : startingRoster(faction),
    unlockedHeroes: startingHeroes(faction),
    ownedItems: owned.length ? owned : demoContext(faction).ownedItems,
    heroId: defaultHeroId(faction),
    items: state.equipped.filter((item): item is RelicId => owned.includes(item as RelicId)).slice(0, 2),
  };
}

export function battleConfigFromLoadout(loadout: ArmyPrepLoadout, faction: PlayableFactionId): BattleConfig {
  const built = buildBattleConfig(loadout, faction);
  const squad = (row: (typeof built.playerSquads)[number]): BattleSquad => ({
    id: row.id,
    kind: row.kind,
    soldiers: row.soldiers,
  });
  return {
    districtId: built.districtId,
    playerSquads: built.playerSquads.map(squad),
    enemySquads: built.enemySquads.map(squad),
    hero: {
      id: built.hero.id === 'zazi-bazazi' || built.hero.id === 'zaziBazazi' ? 'zazi-bazazi' : 'king-pupsik',
      name: built.hero.name,
      hp: built.hero.hp,
      maxHp: built.hero.maxHp,
    },
    items: built.items,
    map: battleMapFor(built.districtId),
  };
}

function campaignResult(districtId: DistrictId, result: FieldResult): CampaignResult {
  const groups = new Map<SquadType, Squad>();
  for (const squad of result.survivors) {
    const type = TYPE_OF[squad.kind];
    const prev = groups.get(type);
    const hp = squad.soldiers.length
      ? Math.round(squad.soldiers.reduce((sum, soldier) => sum + (soldier.hp / Math.max(1, soldier.maxHp)) * 100, 0) / squad.soldiers.length)
      : 0;
    if (!prev) groups.set(type, { type, count: squad.soldiers.length, hp, xp: result.won ? 1 : 0 });
    else {
      const count = prev.count + squad.soldiers.length;
      groups.set(type, { type, count, hp: Math.round((prev.hp * prev.count + hp * squad.soldiers.length) / Math.max(1, count)), xp: prev.xp });
    }
  }
  return {
    districtId,
    won: result.won,
    survivors: [...groups.values()].filter((squad) => squad.count > 0),
    lostSoldiers: result.lostSoldiers.length,
    lootGold: result.lootGold,
    itemsLost: result.itemsLost,
  };
}

async function runDistrictFight(districtId: DistrictId): Promise<void> {
  const state = getCampaignState();
  const loadout = await openArmyPrep(prepDistrict(districtId), contextFromCampaign(state));
  if (!loadout) {
    showTown();
    return;
  }
  if (state) state.resources.food = Math.max(0, state.resources.food - loadout.foodCost);
  enterBattleView();
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  if (canvas) canvas.style.display = 'block';
  startBattle(battleConfigFromLoadout(loadout, factionOf(state)), (result) => {
    onBattleResult(campaignResult(districtId, result));
  });
}

export function wireCampaignBattles(): void {
  const hooks = globalThis as typeof globalThis & {
    openArmyPrep?: (districtId: DistrictId) => void;
  };
  hooks.openArmyPrep = (districtId) => {
    void runDistrictFight(districtId);
  };
}
