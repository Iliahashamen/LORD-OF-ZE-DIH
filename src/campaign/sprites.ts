const KEYS = [
  'tile.grass',
  'tile.grassB',
  'tile.field',
  'tile.fieldPatch',
  'tile.road',
  'tile.dirt',
  'building.keep',
  'building.farm',
  'building.market',
  'building.barracks',
  'building.tower',
  'district.farms',
  'district.hall',
  'banner.player',
  'scenery.tree',
  'scenery.treeB',
  'scenery.treeC',
  'scenery.house',
  'scenery.stone',
  'scenery.gable',
  'scenery.hut',
  'scenery.bush',
  'unit.infantry',
  'unit.archers',
  'unit.peasant.s',
  'unit.peasant.e',
  'unit.peasant.w',
  'unit.peasant.n',
] as const;

const FILES: Record<(typeof KEYS)[number], string> = {
  'tile.grass': 'assets/campaign/tile-grass.png',
  'tile.grassB': 'assets/campaign/tile-grass-b.png',
  'tile.field': 'assets/campaign/tile-field.png',
  'tile.fieldPatch': 'assets/campaign/field-patch.png',
  'tile.road': 'assets/campaign/tile-road.png',
  'tile.dirt': 'assets/campaign/tile-dirt.png',
  'building.keep': 'assets/campaign/keep.png',
  'building.farm': 'assets/campaign/farm.png',
  'building.market': 'assets/campaign/market.png',
  'building.barracks': 'assets/campaign/barracks.png',
  'building.tower': 'assets/campaign/tower.png',
  'district.farms': 'assets/campaign/district-farms.png',
  'district.hall': 'assets/campaign/district-hall.png',
  'banner.player': 'assets/campaign/banner.png',
  'scenery.tree': 'assets/campaign/tree.png',
  'scenery.treeB': 'assets/campaign/tree-b.png',
  'scenery.treeC': 'assets/campaign/tree-c.png',
  'scenery.house': 'assets/campaign/house.png',
  'scenery.stone': 'assets/campaign/house-stone.png',
  'scenery.gable': 'assets/campaign/house-gable.png',
  'scenery.hut': 'assets/campaign/hut.png',
  'scenery.bush': 'assets/campaign/tree-bush.png',
  'unit.infantry': 'assets/campaign/infantry.png',
  'unit.archers': 'assets/campaign/archers.png',
  'unit.peasant.s': 'assets/campaign/peasant-walk-s.png',
  'unit.peasant.e': 'assets/campaign/peasant-walk-e.png',
  'unit.peasant.w': 'assets/campaign/peasant-walk-w.png',
  'unit.peasant.n': 'assets/campaign/peasant-walk-n.png',
};

const images = new Map<string, HTMLImageElement>();

export function loadCampaignSprites(): Promise<void> {
  const jobs = KEYS.map((key) => new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      images.set(key, img);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = new URL(`./${FILES[key]}`, window.location.href).href;
  }));
  return Promise.all(jobs).then(() => undefined);
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  scale = 1,
): boolean {
  const img = images.get(key);
  if (!img || !img.naturalWidth) return false;
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h), w, h);
  return true;
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  key: string,
  frame: number,
  frames: number,
  x: number,
  y: number,
  scale = 1,
): boolean {
  const img = images.get(key);
  if (!img || !img.naturalWidth) return false;
  const fw = img.naturalWidth / frames;
  const fh = img.naturalHeight;
  const w = fw * scale;
  const h = fh * scale;
  ctx.drawImage(img, frame * fw, 0, fw, fh, Math.round(x - w / 2), Math.round(y - h), w, h);
  return true;
}

export function drawWavingBanner(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  scale: number,
  time: number,
): boolean {
  const img = images.get(key);
  if (!img || !img.naturalWidth) return false;
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const slices = 8;
  for (let i = 0; i < slices; i++) {
    const sx = (img.naturalWidth / slices) * i;
    const sw = img.naturalWidth / slices;
    const wave = Math.sin(time * 4 + i * 0.7) * 2.2 * scale;
    ctx.drawImage(
      img,
      sx,
      0,
      sw,
      img.naturalHeight,
      Math.round(x - w / 2 + (w / slices) * i),
      Math.round(y - h + wave),
      Math.ceil(w / slices) + 1,
      h,
    );
  }
  return true;
}

export function drawTile(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const img = images.get(key);
  if (!img || !img.naturalWidth) return false;
  ctx.drawImage(img, Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
  return true;
}
