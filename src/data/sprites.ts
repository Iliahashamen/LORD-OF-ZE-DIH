import { BUILDING_IDS } from './buildings';
import { HERO_IDS } from './heroes';
import { RELIC_IDS } from './relics';
import { HUMAN_UNIT_IDS, ORC_UNIT_IDS, UNITS } from './units';
import type { SpriteRef } from './types';

const PLACEHOLDER_ROOT = './assets/iso/placeholders';
const ISO_ROOT = './assets/iso';
const WESNOTH_ROOT = './assets/wesnoth';
const PORTRAIT_ROOT = './assets/portraits';

function ref(key: string, kind: SpriteRef['kind'], file: string): SpriteRef {
  const png = file.replace(/\.svg$/, '.png');
  const portrait = kind === 'unit' || kind === 'hero';
  const wesnoth = kind === 'item';
  return {
    key,
    kind,
    placeholder: portrait ? `${PORTRAIT_ROOT}/${png}` : wesnoth ? `${WESNOTH_ROOT}/${png}` : `${PLACEHOLDER_ROOT}/${file}`,
    iso: `${ISO_ROOT}/${png}`,
  };
}

export const SPRITE_MANIFEST: Record<string, SpriteRef> = {};

for (const id of HUMAN_UNIT_IDS) {
  SPRITE_MANIFEST[UNITS[id].sprite] = ref(UNITS[id].sprite, 'unit', `unit-humans-${id}.svg`);
}
for (const id of ORC_UNIT_IDS) {
  SPRITE_MANIFEST[UNITS[id].sprite] = ref(UNITS[id].sprite, 'unit', `unit-orcs-${id}.svg`);
}
for (const id of HERO_IDS) {
  SPRITE_MANIFEST[`hero.${id}`] = ref(`hero.${id}`, 'hero', `hero-${id}.svg`);
}
for (const id of RELIC_IDS) {
  SPRITE_MANIFEST[`item.${id}`] = ref(`item.${id}`, 'item', `item-${id}.svg`);
}
for (const id of BUILDING_IDS) {
  SPRITE_MANIFEST[`building.${id}`] = ref(`building.${id}`, 'ui', `building-${id}.svg`);
}
SPRITE_MANIFEST['ui.gold'] = ref('ui.gold', 'ui', 'ui-gold.svg');
SPRITE_MANIFEST['ui.gem'] = ref('ui.gem', 'ui', 'ui-gem.svg');
SPRITE_MANIFEST['ui.food'] = ref('ui.food', 'ui', 'ui-food.svg');

export function spriteByKey(key: string): SpriteRef {
  const found = SPRITE_MANIFEST[key];
  if (!found) throw new Error(`Unknown sprite ${key}`);
  return found;
}

/** Reiner portraits are the default. The iso kit can replace them later. */
export function spriteUrl(key: string, isoReady = false): string {
  const sprite = spriteByKey(key);
  return isoReady ? sprite.iso : sprite.placeholder;
}

export function allSpriteKeys(): string[] {
  return Object.keys(SPRITE_MANIFEST);
}
