/**
 * Battle sprites load through public/assets/battle/manifest.json.
 * Swap kits by changing manifest.root and dropping a folder with the same relative files.
 */

export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AnimClip {
  frames: FrameRect[];
  fps: number;
  loop: boolean;
}

export interface UnitSheet {
  image: HTMLImageElement;
  frameW: number;
  frameH: number;
  anims: Record<string, AnimClip>;
}

export interface PropImage {
  image: HTMLImageElement;
  sx: number;
  sy: number;
  width: number;
  height: number;
}

interface Manifest {
  kit: string;
  root: string;
  filter: string;
  maxSourceScale: number;
  atlas: string;
  units: Record<string, string>;
  terrain: Record<string, string>;
  props: Record<string, string>;
}

interface AtlasMeta {
  image: string;
  frames: Record<string, FrameRect>;
}

interface UnitMeta {
  image: string;
  frameW: number;
  frameH: number;
  animations: Record<string, AnimClip>;
}

export const DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'] as const;

const BASE = './assets/battle';

let manifest: Manifest | null = null;
const units = new Map<string, UnitSheet>();
const images = new Map<string, PropImage>();
let loading: Promise<void> | null = null;

function assetUrl(root: string, rel: string): string {
  return `${BASE}/${root}/${rel}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Missing sprite ${src}`));
    image.src = src;
  });
}

/** Full-resolution source. Canvas linear filtering does the downscale; never upscale past this. */
export function pickMip(image: HTMLImageElement, _screenPx: number): { source: CanvasImageSource; scale: number } {
  return { source: image, scale: 1 };
}

export function dirName(facing: number): string {
  return DIRS[((facing % 8) + 8) % 8];
}

async function loadUnit(root: string, rel: string): Promise<UnitSheet> {
  const meta = await fetch(assetUrl(root, rel)).then((res) => res.json()) as UnitMeta;
  const folder = rel.slice(0, rel.lastIndexOf('/') + 1);
  const image = await loadImage(assetUrl(root, `${folder}${meta.image}`));
  return {
    image,
    frameW: meta.frameW,
    frameH: meta.frameH,
    anims: meta.animations,
  };
}

function atlasProp(image: HTMLImageElement, frame: FrameRect): PropImage {
  return { image, sx: frame.x, sy: frame.y, width: frame.w, height: frame.h };
}

export function loadBattleArt(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    const res = await fetch(`${BASE}/manifest.json`);
    manifest = await res.json() as Manifest;
    const root = manifest.root;
    const atlasMeta = await fetch(assetUrl(root, manifest.atlas)).then((res) => res.json()) as AtlasMeta;
    const atlas = await loadImage(assetUrl(root, atlasMeta.image));
    const place = (key: string, frameName: string) => {
      const frame = atlasMeta.frames[frameName];
      if (frame) images.set(key, atlasProp(atlas, frame));
    };
    await Promise.all(Object.entries(manifest.units).map(async ([key, rel]) => {
      units.set(key, await loadUnit(root, rel));
    }));
    for (const [key, frameName] of Object.entries(manifest.terrain)) place(`terrain.${key}`, frameName);
    for (const [key, frameName] of Object.entries(manifest.props)) place(`prop.${key}`, frameName);
  })();
  return loading;
}

export function battleArtReady(): boolean {
  return units.size > 0;
}

export function unitSheet(side: string, kind: string): UnitSheet | undefined {
  return units.get(`${side}.${kind}`);
}

export function propImage(key: string): PropImage | undefined {
  return images.get(key);
}

export function activeKitRoot(): string {
  return manifest?.root ?? '';
}

const ATTACK_PREFIXES = ['attack_melee', 'attack_ranged', 'attack_throw', 'heal', 'attack'];

function clipNamed(sheet: UnitSheet, names: string[]): AnimClip | undefined {
  for (const name of names) {
    const clip = sheet.anims[name];
    if (clip?.frames.length) return clip;
  }
  return undefined;
}

export interface PickedClip {
  clip: AnimClip;
  fallback: boolean;
}

/** Resolve idle/walk/attack/hit/death for one facing, with walk fallbacks for missing cavalry and monk clips. */
export function pickClip(sheet: UnitSheet, action: 'idle' | 'walk' | 'attack' | 'hit' | 'death', facing: number): PickedClip {
  const dir = dirName(facing);
  const idle = clipNamed(sheet, [`idle_${dir}`, `idle_headshake_${dir}`, 'idle', `walk_${dir}`]);
  const walk = clipNamed(sheet, [`walk_${dir}`, `run_${dir}`, `idle_${dir}`, 'idle']);
  if (action === 'idle') return { clip: idle ?? walk ?? firstClip(sheet), fallback: false };
  if (action === 'walk') return { clip: walk ?? idle ?? firstClip(sheet), fallback: false };
  if (action === 'attack') {
    const attack = clipNamed(sheet, ATTACK_PREFIXES.map((prefix) => `${prefix}_${dir}`).concat(ATTACK_PREFIXES));
    if (attack) return { clip: attack, fallback: false };
    return { clip: walk ?? idle ?? firstClip(sheet), fallback: true };
  }
  if (action === 'hit') {
    const hit = clipNamed(sheet, [`hit_${dir}`, 'hit']);
    if (hit) return { clip: hit, fallback: false };
    return { clip: walk ?? idle ?? firstClip(sheet), fallback: true };
  }
  const death = clipNamed(sheet, [`death_${dir}`, 'death']);
  if (death) return { clip: death, fallback: false };
  return { clip: walk ?? idle ?? firstClip(sheet), fallback: true };
}

function firstClip(sheet: UnitSheet): AnimClip {
  return Object.values(sheet.anims)[0] ?? { frames: [{ x: 0, y: 0, w: sheet.frameW, h: sheet.frameH }], fps: 1, loop: true };
}
