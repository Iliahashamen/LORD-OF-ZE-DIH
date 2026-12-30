import type { FactionId, ItemId } from '../data/ids';
import { iconSrc, type IconId } from './iconset';

const BASE = './ui';

export function uiAsset(name: string): string {
  return `${BASE}/${name}`;
}

export function iconAsset(name: string): string {
  return `${BASE}/icons/${name}.webp`;
}

export function screenAsset(folder: string, file: string): string {
  return `./assets/craftpix/screens/${folder}/${file}`;
}

export const UI = {
  frame: uiAsset('frame.webp'),
  header: uiAsset('header.webp'),
  btn: uiAsset('btn.webp'),
  btnHover: uiAsset('btn-hover.webp'),
  btnDown: uiAsset('btn-down.webp'),
  portraitRing: uiAsset('portrait-ring.webp'),
  minimapRing: uiAsset('minimap-ring.webp'),
  star: uiAsset('star.webp'),
  starEmpty: uiAsset('star-empty.webp'),
  parchment: uiAsset('parchment.webp'),
  cross: uiAsset('cross.webp'),
  apple: uiAsset('item-apple.webp'),
  sword: uiAsset('sword.webp'),
  shield: uiAsset('shield.webp'),
  ring: uiAsset('ring.webp'),
  heroHuman: uiAsset('hero-human.webp'),
  heroOrc: uiAsset('hero-orc.webp'),
  sceneHuman: uiAsset('scene-human.webp'),
  sceneOrc: uiAsset('scene-orc.webp'),
} as const;

export function heroArt(faction: 'humans' | 'orcs'): string {
  return faction === 'humans' ? UI.heroHuman : UI.heroOrc;
}

export function sceneArt(faction: 'humans' | 'orcs'): string {
  return faction === 'humans' ? UI.sceneHuman : UI.sceneOrc;
}

export function commandIcon(id: IconId): string {
  return iconSrc(id);
}

export function buildingIcon(kind: string, faction: FactionId = 'humans'): string {
  if (kind === 'house') return iconSrc(faction === 'orcs' ? 'burrow' : 'house');
  if (kind === 'heavy') return iconSrc(faction === 'orcs' ? 'beastpit' : 'stables');
  if (kind === 'townhall') return iconSrc('townhall');
  if (kind === 'mine') return iconSrc('mine');
  if (kind === 'sawmill') return iconSrc('sawmill');
  if (kind === 'barracks') return iconSrc('barracks');
  if (kind === 'archery') return iconSrc('archery');
  if (kind === 'tower') return iconSrc('tower');
  if (kind === 'wall') return iconSrc('wall');
  if (kind === 'gate') return iconSrc('gate');
  if (kind === 'crystal') return iconSrc('crystal');
  if (kind === 'catapult' || kind === 'cannon') return iconSrc('catapult');
  return iconSrc('house');
}

export function unitIcon(kind: string, faction: FactionId = 'humans'): string {
  if (kind === 'builder') return iconSrc('builder');
  if (kind === 'infantry') return iconSrc(faction === 'orcs' ? 'orcgrunt' : 'swordsman');
  if (kind === 'archer') return iconSrc(faction === 'orcs' ? 'orcarcher' : 'archer');
  if (kind === 'spear' || kind === 'spearman') return iconSrc('spearman');
  if (kind === 'heavy') return iconSrc(faction === 'orcs' ? 'troll' : 'cavalry');
  if (kind === 'hero') return iconSrc(faction === 'orcs' ? 'zazi' : 'king');
  return iconSrc('hero');
}

export function abilityIcon(faction: FactionId, slot: 0 | 1): string {
  if (faction === 'orcs') return iconSrc(slot === 0 ? 'warhowl' : 'toothsmash');
  return iconSrc(slot === 0 ? 'rally' : 'crownstrike');
}

export function stanceIcon(stance: 'melee' | 'ranged' = 'melee'): string {
  return iconSrc(stance === 'ranged' ? 'stanceBow' : 'stanceSword');
}

export function itemIcon(id: ItemId): string {
  if (id === 'ringOfJu') return iconSrc('ringOfJu');
  if (id === 'megaBihSword') return iconSrc('megaBihSword');
  if (id === 'yablaka') return iconSrc('yablaka');
  if (id === 'braceletOfSoften') return iconSrc('braceletOfSoften');
  return iconSrc('hero');
}

export function upgradeIcon(id: 'fireSwords' | 'fireArrows' | 'mine'): string {
  if (id === 'fireSwords') return iconSrc('fireSwords');
  if (id === 'fireArrows') return iconSrc('fireArrows');
  return iconSrc('mineUpgrade');
}
