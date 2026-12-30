import type { ArmyPrepApi, BattleApi, DistrictId, ItemsApi } from './types';

type Hooks = {
  openArmyPrep?: ArmyPrepApi['openArmyPrep'];
  startBattle?: BattleApi['startBattle'];
  itemsApi?: ItemsApi;
};

function hooks(): Hooks {
  return globalThis as Hooks;
}

export function armyPrepHook(): ArmyPrepApi | null {
  const open = hooks().openArmyPrep;
  return typeof open === 'function' ? { openArmyPrep: open } : null;
}

export function battleHook(): BattleApi | null {
  const start = hooks().startBattle;
  return typeof start === 'function' ? { startBattle: start } : null;
}

export function itemsHook(): ItemsApi | null {
  const api = hooks().itemsApi;
  return api && typeof api.buyItem === 'function' ? api : null;
}

export type { DistrictId };
