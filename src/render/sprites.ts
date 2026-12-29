import * as THREE from 'three';
import type { BuildingKind, FactionId } from '../data/ids';

const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();

export function tex(path: string): THREE.Texture {
  const hit = cache.get(path);
  if (hit) return hit;
  const texture = loader.load(path);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(path, texture);
  return texture;
}

export function billboard(path: string, height: number): THREE.Sprite {
  const material = new THREE.SpriteMaterial({ map: tex(path), transparent: true, depthWrite: false, alphaTest: 0.15 });
  const sprite = new THREE.Sprite(material);
  const image = material.map?.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image?.height ? image.width / image.height : 0.8;
  sprite.scale.set(height * aspect, height, 1);
  sprite.center.set(0.5, 0.08);
  sprite.userData.path = path;
  sprite.userData.height = height;
  return sprite;
}

export function setBillboard(sprite: THREE.Sprite, path: string, height: number): void {
  if (sprite.userData.path === path) return;
  const material = sprite.material as THREE.SpriteMaterial;
  material.map = tex(path);
  material.needsUpdate = true;
  sprite.userData.path = path;
  sprite.userData.height = height;
  const image = material.map.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image?.height ? image.width / image.height : 0.8;
  sprite.scale.set(height * aspect, height, 1);
}

const A = './assets/craftpix';

export function buildingArt(kind: BuildingKind, faction: FactionId, level: number): { path: string; height: number } {
  const lv = Math.max(1, Math.min(4, level || 1));
  if (kind === 'townhall') return { path: `${A}/props/castle.webp`, height: 7.2 };
  if (kind === 'house') return { path: `${A}/houses/${faction === 'orcs' ? 'brick' : 'wood'}-house-${lv}.webp`, height: 4.4 };
  if (kind === 'sawmill') return { path: `${A}/houses/wood-warehouse-${Math.max(lv, 2)}.webp`, height: 4.8 };
  if (kind === 'barracks') return { path: `${A}/houses/brick-warehouse-${lv}.webp`, height: 4.8 };
  if (kind === 'archery') return { path: `${A}/houses/wood-house-${Math.min(4, lv + 1)}.webp`, height: 4.2 };
  if (kind === 'heavy') return { path: faction === 'orcs' ? `${A}/towers/debuff-${lv}.webp` : `${A}/houses/brick-house-${Math.min(4, lv + 1)}.webp`, height: 5.2 };
  if (kind === 'tower') return { path: `${A}/towers/${faction === 'orcs' ? 'wood' : 'brick'}-watch-${lv}.webp`, height: 6.2 };
  if (kind === 'mine') return { path: `${A}/houses/${faction === 'orcs' ? 'brick' : 'wood'}-warehouse-${lv}.webp`, height: 4.2 };
  if (kind === 'crystal') return { path: `${A}/towers/heal-${lv}.webp`, height: 5.4 };
  if (kind === 'wall' || kind === 'gate') return { path: `${A}/props/fence-h.webp`, height: kind === 'gate' ? 2.6 : 2.1 };
  return { path: `${A}/props/well.webp`, height: 3 };
}

export function treeArt(kind: number): string {
  return kind === 0 ? `${A}/props/tree-l.webp` : kind === 1 ? `${A}/props/tree-m.webp` : `${A}/props/tree-s.webp`;
}

export function bannerArt(team: number): string {
  return team === 1 ? `${A}/props/banner-red.webp` : `${A}/props/banner-blue.webp`;
}
