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

export function buildingIcon(kind: string): string {
  const map: Record<string, string> = {
    house: 'house',
    sawmill: 'sawmill',
    barracks: 'barracks',
    archery: 'archery',
    heavy: 'heavy',
    tower: 'tower',
    wall: 'wall',
    gate: 'gate',
    townhall: 'house',
    mine: 'mine',
  };
  return iconAsset(map[kind] ?? 'house');
}

export function unitIcon(kind: string): string {
  if (kind === 'builder') return iconAsset('builder');
  if (kind === 'infantry') return iconAsset('infantry');
  if (kind === 'archer') return iconAsset('archer');
  if (kind === 'heavy') return iconAsset('heavy');
  return iconAsset('hero');
}
