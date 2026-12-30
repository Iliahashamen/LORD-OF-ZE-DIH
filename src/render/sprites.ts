import * as THREE from 'three';
import type { BuildingKind, FactionId } from '../data/ids';
import type { UnitArchetype } from './models';

const cache = new Map<string, THREE.Texture>();

export function tex(path: string, anisotropy = 4): THREE.Texture {
  const hit = cache.get(path);
  if (hit) return hit;
  const texture = new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  const image = new Image();
  image.decoding = 'async';
  image.onload = () => {
    texture.image = image;
    texture.needsUpdate = true;
  };
  image.src = path;
  cache.set(path, texture);
  return texture;
}

export function textureReady(texture: THREE.Texture | null | undefined): boolean {
  const image = texture?.image as { width?: number } | undefined;
  return !!image?.width;
}

export function preloadArt(): void {
  const paths = [
    './assets/buildings/hall-human.webp',
    './assets/buildings/hall-orc.webp',
    './assets/buildings/house-human.webp',
    './assets/buildings/hut-orc.webp',
    './assets/buildings/sawmill.webp',
    './assets/buildings/barracks.webp',
    './assets/buildings/archery.webp',
    './assets/buildings/heavy.webp',
    './assets/buildings/tower-human.webp',
    './assets/buildings/tower-orc.webp',
    './assets/buildings/mine.webp',
    './assets/buildings/wall.webp',
    './assets/buildings/gate.webp',
    './assets/buildings/hall-s0.webp',
    './assets/buildings/hall-s1.webp',
    './assets/buildings/hall-s2.webp',
    './assets/buildings/hall-s3.webp',
    './assets/buildings/house-s0.webp',
    './assets/buildings/house-s1.webp',
    './assets/buildings/house-s2.webp',
    './assets/buildings/house-s3.webp',
    './assets/world/tree-oak.webp',
    './assets/world/tree-pine.webp',
    './assets/world/tree-small.webp',
    './assets/world/stump.webp',
    './assets/world/rock.webp',
    './assets/world/rock-moss.webp',
    './assets/world/bush.webp',
    './assets/world/bush-flower.webp',
    './assets/world/reeds.webp',
    './assets/world/flowers.webp',
    './assets/world/wheat.webp',
    './assets/world/ruin.webp',
    './assets/world/fence.webp',
    './assets/world/campfire.webp',
    './assets/world/scaffold.webp',
    './assets/craftpix/props/banner-red.webp',
    './assets/craftpix/props/banner-blue.webp',
  ];
  for (const path of paths) tex(path);
  const arches = [
    'human-builder', 'human-infantry', 'human-archer', 'human-heavy', 'human-hero',
    'orc-builder', 'orc-infantry', 'orc-archer', 'orc-heavy', 'orc-hero',
  ] as const;
  for (const arch of arches) {
    for (const pose of ['idle', 'walk', 'atk', 'die'] as const) tex(`./assets/units/${pose}-${arch}.webp`);
  }
}

export function repeatTex(path: string, anisotropy = 4): THREE.Texture {
  const texture = tex(path, anisotropy);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function billboard(path: string, height: number): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: tex(path),
    transparent: true,
    depthWrite: false,
    alphaTest: 0.18,
  });
  const sprite = new THREE.Sprite(material);
  fitSprite(sprite, height);
  sprite.center.set(0.5, 0.04);
  sprite.userData.path = path;
  sprite.userData.height = height;
  if (!textureReady(material.map)) {
    material.opacity = 0;
    const started = performance.now();
    const wait = () => {
      const mat = sprite.material as THREE.SpriteMaterial;
      if (textureReady(mat.map)) {
        fitSprite(sprite, sprite.userData.height ?? height);
        mat.opacity = sprite.userData.baseOpacity ?? 1;
      } else if (performance.now() - started < 8000) requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
  }
  return sprite;
}

export function setBillboard(sprite: THREE.Sprite, path: string, height: number): void {
  const material = sprite.material as THREE.SpriteMaterial;
  if (sprite.userData.path !== path) {
    material.map = tex(path);
    material.needsUpdate = true;
    sprite.userData.path = path;
  }
  sprite.userData.height = height;
  fitSprite(sprite, height);
}

function fitSprite(sprite: THREE.Sprite, height: number): void {
  const material = sprite.material as THREE.SpriteMaterial;
  const image = material.map?.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image?.height ? image.width / image.height : 0.8;
  sprite.scale.set(height * aspect, height, 1);
}

const BUILDINGS = './assets/buildings';
const WORLD = './assets/world';
const UNITS = './assets/units';
const CRAFT = './assets/craftpix/props';

export type UnitPose = 'idle' | 'walk' | 'atk' | 'die';

export function buildingArt(
  kind: BuildingKind,
  faction: FactionId,
  level: number,
  progress = 1,
): { path: string; height: number } {
  if (progress < 1) {
    const stage = Math.max(0, Math.min(3, Math.floor(progress * 4)));
    if (kind === 'townhall') return { path: `${BUILDINGS}/hall-s${stage}.webp`, height: 5.2 + stage * 0.7 };
    if (kind === 'house') return { path: `${BUILDINGS}/house-s${stage}.webp`, height: 3.1 + stage * 0.4 };
    return { path: `${WORLD}/scaffold.webp`, height: 4.4 };
  }
  const lv = Math.max(1, Math.min(4, level || 1));
  if (kind === 'townhall') {
    return { path: faction === 'orcs' ? `${BUILDINGS}/hall-orc.webp` : `${BUILDINGS}/hall-human.webp`, height: 8.2 };
  }
  if (kind === 'house') {
    return { path: faction === 'orcs' ? `${BUILDINGS}/hut-orc.webp` : `${BUILDINGS}/house-human.webp`, height: 4.6 };
  }
  if (kind === 'sawmill') return { path: `${BUILDINGS}/sawmill.webp`, height: 5.0 };
  if (kind === 'barracks') return { path: `${BUILDINGS}/barracks.webp`, height: 5.1 };
  if (kind === 'archery') return { path: `${BUILDINGS}/archery.webp`, height: 4.6 };
  if (kind === 'heavy') return { path: `${BUILDINGS}/heavy.webp`, height: 5.2 };
  if (kind === 'tower') {
    return { path: faction === 'orcs' ? `${BUILDINGS}/tower-orc.webp` : `${BUILDINGS}/tower-human.webp`, height: 6.8 };
  }
  if (kind === 'mine') return { path: `${BUILDINGS}/mine.webp`, height: 4.6 };
  if (kind === 'crystal') return { path: `${BUILDINGS}/tower-human.webp`, height: 5.8 };
  if (kind === 'wall') return { path: `${BUILDINGS}/wall.webp`, height: 2.6 };
  if (kind === 'gate') return { path: `${BUILDINGS}/gate.webp`, height: 3.4 };
  void lv;
  return { path: `${WORLD}/ruin.webp`, height: 3.2 };
}

export function unitArt(arch: UnitArchetype, pose: UnitPose): string {
  return `${UNITS}/${pose}-${arch}.webp`;
}

export function unitHeight(arch: UnitArchetype): number {
  if (arch === 'orc-hero') return 4.35;
  if (arch === 'orc-heavy') return 4.15;
  if (arch.endsWith('hero')) return 3.85;
  if (arch === 'human-heavy') return 3.65;
  return 3.2;
}

export function unitAspect(arch: UnitArchetype, pose: UnitPose): number {
  const image = tex(unitArt(arch, pose)).image as { width?: number; height?: number } | undefined;
  if (image?.width && image?.height) return image.width / image.height;
  return 0.52;
}

export function treeArt(kind: number): string {
  return kind === 0 ? `${WORLD}/tree-oak.webp` : kind === 1 ? `${WORLD}/tree-pine.webp` : `${WORLD}/tree-small.webp`;
}

export function bannerArt(team: number): string {
  return team === 1 ? `${CRAFT}/banner-red.webp` : `${CRAFT}/banner-blue.webp`;
}

export function propArt(kind: string, variant = 0): string {
  if (kind === 'rock') return variant % 2 ? `${WORLD}/rock-moss.webp` : `${WORLD}/rock.webp`;
  if (kind === 'bush') return variant % 3 === 0 ? `${WORLD}/bush-flower.webp` : `${WORLD}/bush.webp`;
  if (kind === 'reed') return `${WORLD}/reeds.webp`;
  if (kind === 'flowers') return `${WORLD}/flowers.webp`;
  if (kind === 'wheat') return `${WORLD}/wheat.webp`;
  if (kind === 'ruin') return `${WORLD}/ruin.webp`;
  if (kind === 'fence') return `${WORLD}/fence.webp`;
  if (kind === 'stump') return `${WORLD}/tree-small.webp`;
  if (kind === 'campfire') return `${WORLD}/campfire.webp`;
  if (kind === 'scaffold') return `${WORLD}/scaffold.webp`;
  if (kind === 'bridge') return `${WORLD}/bridge.webp`;
  if (kind === 'barrel' || kind === 'cart' || kind === 'tent' || kind === 'chest' || kind === 'well') {
    return variant % 2 ? `${WORLD}/fence.webp` : `${WORLD}/campfire.webp`;
  }
  if (kind === 'flag') return bannerArt(variant);
  return `${WORLD}/bush.webp`;
}
