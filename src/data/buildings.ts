import type { BuildingId, BuildingType } from './types';

export const BUILDING_IDS: readonly BuildingId[] = ['farm', 'market', 'barracks', 'tower'];

/**
 * Town buildings for free placement. Campaign reads cost, footprint, radius, and effect.
 * Footprint is in tiles. Radius is tiles from the building center.
 */
export const BUILDINGS: Record<BuildingId, BuildingType> = {
  farm: {
    id: 'farm',
    name: { en: 'Farm', ru: 'Ферма' },
    blurb: {
      en: 'Feeds the army. Squads inside the radius eat cheaper on the next march.',
      ru: 'Кормит войско. Дружины в радиусе дешевле едят в следующем походе.',
    },
    cost: 70,
    footprint: { w: 3, h: 3 },
    radius: 6,
    effect: { kind: 'food', amount: 4, period: 8 },
    hp: 420,
    sprite: 'building.farm',
  },
  market: {
    id: 'market',
    name: { en: 'Market', ru: 'Рынок' },
    blurb: {
      en: 'Turns surplus into gold. Stalls work harder when farms sit inside the radius.',
      ru: 'Превращает излишек в золото. Лотки злее работают, если фермы стоят в радиусе.',
    },
    cost: 90,
    footprint: { w: 3, h: 2 },
    radius: 5,
    effect: { kind: 'gold', amount: 6, period: 7 },
    hp: 380,
    sprite: 'building.market',
  },
  barracks: {
    id: 'barracks',
    name: { en: 'Barracks', ru: 'Казармы' },
    blurb: {
      en: 'Raises squads. One recruit slot, faster if the yard is clear.',
      ru: 'Растит дружины. Одно место найма, быстрее если двор пуст.',
    },
    cost: 120,
    footprint: { w: 3, h: 3 },
    radius: 4,
    effect: { kind: 'recruit', amount: 1, period: 12 },
    hp: 640,
    sprite: 'building.barracks',
  },
  tower: {
    id: 'tower',
    name: { en: 'Tower', ru: 'Башня' },
    blurb: {
      en: 'A stone tooth. Shoots anyone rude enough to walk into the radius.',
      ru: 'Каменный зуб. Стреляет во всякого, кто нагло вошёл в радиус.',
    },
    cost: 100,
    footprint: { w: 2, h: 2 },
    radius: 7,
    effect: { kind: 'defense', amount: 14, period: 1.2 },
    hp: 720,
    sprite: 'building.tower',
  },
};

export function buildingById(id: BuildingId): BuildingType {
  const building = BUILDINGS[id];
  if (!building) throw new Error(`Unknown building ${id}`);
  return building;
}

export interface PlacedBuilding {
  id: BuildingId;
  x: number;
  y: number;
}

export function footprintCells(building: BuildingType, x: number, y: number): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  const left = Math.round(x - (building.footprint.w - 1) / 2);
  const top = Math.round(y - (building.footprint.h - 1) / 2);
  for (let dy = 0; dy < building.footprint.h; dy++) {
    for (let dx = 0; dx < building.footprint.w; dx++) {
      cells.push({ x: left + dx, y: top + dy });
    }
  }
  return cells;
}

export function footprintsOverlap(a: PlacedBuilding, b: PlacedBuilding): boolean {
  const cellsA = footprintCells(buildingById(a.id), a.x, a.y);
  const taken = new Set(footprintCells(buildingById(b.id), b.x, b.y).map((cell) => `${cell.x},${cell.y}`));
  return cellsA.some((cell) => taken.has(`${cell.x},${cell.y}`));
}

export function inEffectRadius(building: PlacedBuilding, x: number, y: number): boolean {
  const def = buildingById(building.id);
  return Math.hypot(x - building.x, y - building.y) <= def.radius;
}

export function canPlaceBuilding(
  id: BuildingId,
  x: number,
  y: number,
  existing: readonly PlacedBuilding[],
  gold: number,
): { ok: boolean; reason: 'ok' | 'gold' | 'overlap' } {
  const def = buildingById(id);
  if (gold < def.cost) return { ok: false, reason: 'gold' };
  const next = { id, x, y };
  if (existing.some((placed) => footprintsOverlap(placed, next))) return { ok: false, reason: 'overlap' };
  return { ok: true, reason: 'ok' };
}
