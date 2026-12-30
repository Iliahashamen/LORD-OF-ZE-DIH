interface SpriteDef {
  file: string;
  w: number;
  h: number;
  anchor?: [number, number];
}

interface Manifest {
  sprites: Record<string, SpriteDef>;
  sheets: Record<string, SpriteDef & { frameW: number; frameH: number; frames: number }>;
}

const images = new Map<string, HTMLImageElement>();
let manifest: Manifest = { sprites: {}, sheets: {} };

export async function loadArt(): Promise<void> {
  try {
    const res = await fetch('./assets/td/manifest.json');
    if (!res.ok) return;
    manifest = (await res.json()) as Manifest;
  } catch {
    return;
  }
  const entries = [...Object.entries(manifest.sprites), ...Object.entries(manifest.sheets)];
  await Promise.all(entries.map(([key, def]) => new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => {
      images.set(key, image);
      resolve();
    };
    image.onerror = () => resolve();
    image.src = `./assets/td/${def.file}`;
  })));
}

export function drawSprite(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, scale = 1): boolean {
  const image = images.get(key);
  const sheet = manifest.sheets[key];
  const sprite = manifest.sprites[key];
  if (!image || (!sheet && !sprite)) return false;
  const anchor = (sheet ?? sprite).anchor ?? [0.5, 0.85];
  const srcW = sheet ? sheet.frameW : sprite.w;
  const srcH = sheet ? sheet.frameH : sprite.h;
  const w = srcW * scale;
  const h = srcH * scale;
  ctx.drawImage(image, 0, 0, srcW, srcH, x - w * anchor[0], y - h * anchor[1], w, h);
  return true;
}

export function drawMap(ctx: CanvasRenderingContext2D, key: string, w: number, h: number): boolean {
  const image = images.get(key);
  if (!image) return false;
  ctx.drawImage(image, 0, 0, w, h);
  return true;
}
