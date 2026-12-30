const KEYS = [
  'tile.grass',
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
  'unit.infantry',
  'unit.archers',
] as const;

const FILES: Record<(typeof KEYS)[number], string> = {
  'tile.grass': 'assets/campaign/tile-grass.png',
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
