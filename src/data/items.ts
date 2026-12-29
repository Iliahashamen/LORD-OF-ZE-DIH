import type { ItemId } from './ids';

export interface ItemDef {
  id: ItemId;
  gems: number;
  available: boolean;
  consumable: boolean;
  attackSpeed?: number;
  damage?: number;
  armor?: number;
  heal?: number;
}

/** Data-driven item table. JACOBS KIPA and KOKAYINA stay locked for a later pass. */
export const ITEMS: ItemDef[] = [
  { id: 'ringOfJu', gems: 5, available: true, consumable: false, attackSpeed: 0.2 },
  { id: 'megaBihSword', gems: 6, available: true, consumable: false, damage: 0.35 },
  { id: 'yablaka', gems: 3, available: true, consumable: true, heal: 0.4 },
  { id: 'braceletOfSoften', gems: 5, available: true, consumable: false, armor: 0.25 },
  { id: 'jacobsKipa', gems: 7, available: false, consumable: false, damage: 0.15 },
  { id: 'kokayina', gems: 7, available: false, consumable: true, heal: 0.2 },
];

export function itemById(id: ItemId): ItemDef {
  const found = ITEMS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown item ${id}`);
  return found;
}
