import { screenAsset } from './assets';

export const SCENES = {
  load: ['1-sky.webp', '2-jungle.webp', '3-tree.webp', '4-trees.webp', '5-road.webp', '6-grass.webp', '7-lianas.webp', '8-fireflies.webp'],
  setup: ['1-sky.webp', '2-hills.webp', '3-ruins-bg.webp', '4-ruins.webp', '5-ruins2.webp', '6-statue.webp', '7-ground.webp'],
  victory: ['1-bg.webp', '2-mountains.webp', '3-wall.webp', '4-columns.webp', '5-dragon.webp', '6-candles.webp', '7-floor.webp'],
  defeat: ['1-sky.webp', '2-trees.webp', '3-wall.webp', '4-crypt.webp', '5-tree.webp', '6-graves.webp', '7-ground.webp', '8-bones.webp'],
  pause: ['1-sky.webp', '2-hills.webp', '3-ruins-bg.webp', '4-ruins.webp', '5-statue.webp', '6-ground.webp'],
  settings: ['1-bg.webp', '2-mountains.webp', '3-wall.webp', '4-columns.webp', '5-dragon.webp', '6-floor.webp'],
} as const;

export type SceneName = keyof typeof SCENES;

export function backdrop(folder: SceneName): string {
  const files = SCENES[folder];
  return `<div class="scene-bg" aria-hidden="true">${files
    .map((file, i) => `<img src="${screenAsset(folder, file)}" alt="" style="--i:${i}" />`)
    .join('')}</div>`;
}

export function menuSky(): string {
  return `<div class="parallax" aria-hidden="true"><img src="./assets/craftpix/menu/sky.webp" alt="" /></div>`;
}
