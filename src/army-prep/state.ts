import {
  START_FOOD,
  START_GEMS_CONQUEST,
  START_GOLD_CONQUEST,
  armyCapForDistrict,
  defaultHeroId,
  districtById,
  enemyPreviewCards,
  buildBattleConfig,
  foodCostOf,
  relicById,
  resolveDistrictId,
  startingHeroes,
  startingRoster,
  validateLoadout,
} from '../data';
import type {
  ArmyPrepLoadout,
  DistrictId,
  HeroId,
  PlayableFactionId,
  RelicId,
  SquadCard,
} from '../data/types';
import type { ConquestBattleConfig } from '../data/battleConfig';

export interface ArmyPrepContext {
  faction: PlayableFactionId;
  gold: number;
  gems: number;
  food: number;
  roster: SquadCard[];
  unlockedHeroes: HeroId[];
  ownedItems: RelicId[];
  heroId: HeroId;
  items: RelicId[];
}

export interface ArmyPrepSession {
  districtId: DistrictId;
  ctx: ArmyPrepContext;
  selected: SquadCard[];
  heroId: HeroId;
  items: RelicId[];
  note: string;
}

export function demoContext(faction: PlayableFactionId = 'humans'): ArmyPrepContext {
  return {
    faction,
    gold: START_GOLD_CONQUEST,
    gems: START_GEMS_CONQUEST,
    food: START_FOOD,
    roster: startingRoster(faction),
    unlockedHeroes: startingHeroes(faction),
    ownedItems: ['yablaka', 'ringOfJu', 'braceletOfSoften'],
    heroId: defaultHeroId(faction),
    items: [],
  };
}

export function defaultArmy(ctx: ArmyPrepContext, districtRaw: string): SquadCard[] {
  const cap = armyCapForDistrict(districtRaw);
  const picked: SquadCard[] = [];
  const seen = new Set<string>();
  for (const squad of ctx.roster) {
    if (picked.length >= cap) break;
    if (squad.count <= 0 || seen.has(squad.unitId)) continue;
    seen.add(squad.unitId);
    picked.push({ ...squad });
  }
  return picked;
}

export function openSession(districtRaw: string, ctx: ArmyPrepContext = demoContext()): ArmyPrepSession {
  const districtId = resolveDistrictId(districtRaw);
  return {
    districtId,
    ctx,
    selected: defaultArmy(ctx, districtId),
    heroId: ctx.heroId,
    items: ctx.items.slice(0, 2),
    note: '',
  };
}

export function toggleSquad(session: ArmyPrepSession, unitId: SquadCard['unitId']): ArmyPrepSession {
  const cap = armyCapForDistrict(session.districtId);
  const already = session.selected.find((squad) => squad.unitId === unitId);
  if (already) {
    return { ...session, selected: session.selected.filter((squad) => squad.unitId !== unitId), note: '' };
  }
  if (session.selected.length >= cap) {
    return { ...session, note: 'capFull' };
  }
  const card = session.ctx.roster.find((squad) => squad.unitId === unitId);
  if (!card) return session;
  return { ...session, selected: [...session.selected, { ...card }], note: '' };
}

export function pickHero(session: ArmyPrepSession, heroId: HeroId): ArmyPrepSession {
  if (!session.ctx.unlockedHeroes.includes(heroId)) return { ...session, note: 'locked' };
  return { ...session, heroId, note: '' };
}

export function toggleItem(session: ArmyPrepSession, item: RelicId): ArmyPrepSession {
  if (!session.ctx.ownedItems.includes(item)) return session;
  if (session.items.includes(item)) {
    return { ...session, items: session.items.filter((id) => id !== item), note: '' };
  }
  if (session.items.length >= 2) return session;
  relicById(item);
  return { ...session, items: [...session.items, item], note: '' };
}

export function sessionFood(session: ArmyPrepSession): number {
  return foodCostOf(session.selected);
}

export function sessionEnemy(session: ArmyPrepSession): SquadCard[] {
  return enemyPreviewCards(session.ctx.faction, session.districtId);
}

export function sessionDistrictName(session: ArmyPrepSession, lang: 'en' | 'ru'): string {
  return districtById(session.districtId).name[lang];
}

export function tryFight(session: ArmyPrepSession): { session: ArmyPrepSession; loadout: ArmyPrepLoadout | null; battle: ConquestBattleConfig | null } {
  const check = validateLoadout({
    faction: session.ctx.faction,
    districtId: session.districtId,
    squads: session.selected,
    heroId: session.heroId,
    items: session.items,
    food: session.ctx.food,
    unlockedHeroes: session.ctx.unlockedHeroes,
  });
  if (!check.ok) {
    const note = check.reason === 'food' ? 'needFood' : check.reason === 'empty' ? 'needSquad' : check.reason === 'cap' ? 'capFull' : check.reason;
    return { session: { ...session, note }, loadout: null, battle: null };
  }
  const loadout: ArmyPrepLoadout = {
    districtId: session.districtId,
    squads: session.selected.map((squad) => ({ ...squad })),
    heroId: session.heroId,
    items: session.items.slice(0, 2),
    foodCost: sessionFood(session),
  };
  return {
    session,
    loadout,
    battle: buildBattleConfig(loadout, session.ctx.faction),
  };
}
