const KEYS = [
  'tile.grass',
  'tile.grassB',
  'tile.field',
  'tile.road',
  'building.keep',
  'building.farm',
  'building.market',
  'building.barracks',
  'building.tower',
  'district.farms',
  'district.hall',
  'banner.player',
  'scenery.tree',
  'scenery.house',
  'scenery.stone',
  'scenery.gable',
  'scenery.hut',
  'scenery.bush',
  'unit.infantry',
  'unit.archers',
] as const;

const FILES: Record<(typeof KEYS)[number], string> = {
  'tile.grass': 'assets/campaign/tile-grass.png',
  'tile.grassB': 'assets/campaign/tile-grass-b.png',
  'tile.field': 'assets/campaign/tile-field.png',
  'tile.road': 'assets/campaign/tile-road.png',
  'building.keep': 'assets/campaign/keep.png',
  'building.farm': 'assets/campaign/farm.png',
  'building.market': 'assets/campaign/market.png',
  'building.barracks': 'assets/campaign/barracks.png',
  'building.tower': 'assets/campaign/tower.png',
  'district.farms': 'assets/campaign/district-farms.png',
  'district.hall': 'assets/campaign/district-hall.png',
  'banner.player': 'assets/campaign/banner.png',
  'scenery.tree': 'assets/campaign/tree.png',
  'scenery.house': 'assets/campaign/house.png',
  'scenery.stone': 'assets/campaign/house-stone.png',
  'scenery.gable': 'assets/campaign/house-gable.png',
  'scenery.hut': 'assets/campaign/hut.png',
  'scenery.bush': 'assets/campaign/tree-bush.png',
  'unit.infantry': 'assets/campaign/infantry.png',
  'unit.archers': 'assets/campaign/archers.png',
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
