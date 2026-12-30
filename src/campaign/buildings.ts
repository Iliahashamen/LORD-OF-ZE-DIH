import { BUILD_RADIUS, BUILDINGS, CAMP, FIELD_FARM_BONUS, FIELDS, MAP } from './balance';
import type { BuildingKind, CampaignState, PlaceableKind, PlacedBuilding } from './types';

export interface PlaceCheck {
  ok: boolean;
  reason: 'ok' | 'radius' | 'overlap' | 'bounds' | 'cost' | 'kind';
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function footprintOf(kind: BuildingKind): number {
  return BUILDINGS[kind].footprint;
}

export function radiusOf(kind: BuildingKind): number {
  return BUILDINGS[kind].radius;
}

export function overlaps(a: PlacedBuilding, x: number, y: number, kind: BuildingKind): boolean {
  return dist(a.x, a.y, x, y) < aFoot(a) + footprintOf(kind) - 0.02;
}

function aFoot(building: PlacedBuilding): number {
  return footprintOf(building.kind);
}

export function inBuildRadius(state: CampaignState, x: number, y: number): boolean {
  return state.buildings.some((building) => dist(building.x, building.y, x, y) <= BUILD_RADIUS + radiusOf(building.kind) * 0.15);
}

export function nearField(x: number, y: number): boolean {
  return FIELDS.some((field) => dist(field.x, field.y, x, y) <= field.r + 0.4);
}

export function canPlace(state: CampaignState, kind: PlaceableKind, x: number, y: number): PlaceCheck {
  if (!BUILDINGS[kind] || kind === ('keep' as PlaceableKind)) return { ok: false, reason: 'kind' };
  const foot = footprintOf(kind);
  if (x < foot || y < foot || x > MAP.w - foot || y > MAP.h - foot) return { ok: false, reason: 'bounds' };
  if (!inBuildRadius(state, x, y)) return { ok: false, reason: 'radius' };
  if (state.buildings.some((building) => overlaps(building, x, y, kind))) return { ok: false, reason: 'overlap' };
  const def = BUILDINGS[kind];
  if (state.resources.gold < def.gold || state.resources.food < def.food) return { ok: false, reason: 'cost' };
  return { ok: true, reason: 'ok' };
}

export function placeBuilding(state: CampaignState, kind: PlaceableKind, x: number, y: number): boolean {
  const check = canPlace(state, kind, x, y);
  if (!check.ok) return false;
  const def = BUILDINGS[kind];
  state.resources.gold -= def.gold;
  state.resources.food -= def.food;
  state.buildings.push({ id: state.nextBuildingId++, kind, x, y });
  return true;
}

export function farmFood(building: PlacedBuilding): number {
  const base = BUILDINGS.farm.foodTick;
  return nearField(building.x, building.y) ? base + FIELD_FARM_BONUS : base;
}

export function hasBarracks(state: CampaignState): boolean {
  return state.buildings.some((building) => building.kind === 'barracks');
}

export function towerCount(state: CampaignState): number {
  return state.buildings.filter((building) => building.kind === 'tower').length;
}

export function startingKeep(): PlacedBuilding {
  return { id: 1, kind: 'keep', x: CAMP.x, y: CAMP.y };
}
