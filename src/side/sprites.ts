import type { BuildingKind, FactionId, UnitKind } from '../data/ids';
import { TILE, Tile } from './const';

export const PAL = {
  out: '#1a1210',
  sky0: '#4a90c8',
  sky1: '#8ec8ea',
  sky2: '#d8eef8',
  dusk0: '#2a2448',
  dusk1: '#c46a48',
  grassL: '#7dcc52',
  grass: '#4a9a38',
  grassD: '#2d6a28',
  dirtL: '#c49252',
  dirt: '#8a5a2c',
  dirtD: '#5a3818',
  stoneL: '#a8b0b8',
  stone: '#6e7680',
  stoneD: '#3e4650',
  gold: '#f0cc4a',
  goldD: '#b88820',
  gem: '#c070f0',
  gemD: '#7030a8',
  wood: '#9a6230',
  woodD: '#5a3418',
  water: '#2a6cb0',
  waterL: '#5aa0d8',
  skin: '#e8b890',
  skinD: '#c48868',
  orc: '#6aaa48',
  orcD: '#3e7828',
  blue: '#3a6ad4',
  blueD: '#244890',
  red: '#c43a32',
  redD: '#84241e',
  steel: '#c8d0d8',
  white: '#f4efe4',
  blood: '#a01820',
};

function make(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return { c, g };
}

function p(g: CanvasRenderingContext2D, x: number, y: number, col: string): void {
  g.fillStyle = col;
  g.fillRect(x, y, 1, 1);
}

function r(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string): void {
  g.fillStyle = col;
  g.fillRect(x, y, w, h);
}

function outlineRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  r(g, x, y, w, h, PAL.out);
  r(g, x + 1, y + 1, w - 2, h - 2, fill);
}

export interface Atlas {
  tiles: HTMLCanvasElement[];
  units: Map<string, HTMLCanvasElement[]>;
  buildings: Map<string, HTMLCanvasElement>;
  props: Map<string, HTMLCanvasElement>;
  icons: Map<string, string>;
}

export function buildAtlas(): Atlas {
  const tiles: HTMLCanvasElement[] = [];
  for (let t = 0; t <= 14; t++) tiles[t] = drawTile(t);
  const units = new Map<string, HTMLCanvasElement[]>();
  for (const faction of ['humans', 'orcs'] as FactionId[]) {
    for (const kind of ['builder', 'infantry', 'archer', 'heavy', 'hero'] as UnitKind[]) {
      units.set(`${faction}:${kind}`, drawUnitSheet(faction, kind));
    }
  }
  const buildings = new Map<string, HTMLCanvasElement>();
  for (const faction of ['humans', 'orcs'] as FactionId[]) {
    for (const kind of ['townhall', 'mine', 'sawmill', 'barracks', 'archery', 'heavy', 'tower', 'house', 'crystal', 'wall', 'gate'] as BuildingKind[]) {
      buildings.set(`${faction}:${kind}:0`, drawBuilding(faction, kind, 0));
      buildings.set(`${faction}:${kind}:1`, drawBuilding(faction, kind, 1));
      buildings.set(`${faction}:${kind}:2`, drawBuilding(faction, kind, 2));
    }
  }
  const props = new Map<string, HTMLCanvasElement>();
  props.set('tree', drawTree());
  props.set('pine', drawPine());
  props.set('torch', drawTorch());
  props.set('banner0', drawBanner(PAL.blue));
  props.set('banner1', drawBanner(PAL.red));
  props.set('plot', drawPlot());
  props.set('shroom', drawShroom());
  props.set('stalag', drawStalag());
  const icons = new Map<string, string>();
  for (const [k, c] of buildings) icons.set(k, c.toDataURL());
  return { tiles, units, buildings, props, icons };
}

function drawTile(t: number): HTMLCanvasElement {
  const { c, g } = make(TILE, TILE);
  if (t === Tile.Air) return c;
  if (t === Tile.Grass) {
    r(g, 0, 0, 16, 16, PAL.dirt);
    r(g, 1, 8, 3, 2, PAL.dirtD);
    r(g, 9, 11, 4, 2, '#7a4e24');
    r(g, 5, 13, 2, 2, PAL.dirtL);
    r(g, 0, 3, 16, 5, PAL.grass);
    r(g, 0, 2, 16, 2, PAL.grassL);
    for (let x = 0; x < 16; x++) {
      p(g, x, 1 + (x % 3 === 0 ? 0 : 1), x % 2 ? PAL.grassL : '#9adf62');
      p(g, x, 6 + (x % 2), PAL.grassD);
    }
    p(g, 4, 4, '#d8f0a0');
    p(g, 12, 3, PAL.grassD);
  } else if (t === Tile.Dirt) {
    r(g, 0, 0, 16, 16, PAL.dirt);
    r(g, 0, 0, 16, 1, '#a06a38');
    r(g, 2, 2, 4, 3, PAL.dirtD);
    r(g, 8, 4, 5, 3, '#7a4e24');
    r(g, 3, 8, 3, 2, PAL.dirtL);
    r(g, 10, 10, 4, 3, PAL.dirtD);
    r(g, 1, 13, 5, 2, '#6a4220');
    p(g, 14, 7, PAL.dirtL);
    p(g, 6, 12, '#c49252');
    p(g, 12, 14, PAL.dirtD);
  } else if (t === Tile.Stone || t === Tile.Bedrock) {
    const base = t === Tile.Bedrock ? '#2a3038' : PAL.stone;
    r(g, 0, 0, 16, 16, base);
    r(g, 0, 0, 7, 6, t === Tile.Bedrock ? '#343c46' : PAL.stoneL);
    r(g, 8, 1, 7, 5, t === Tile.Bedrock ? '#242a32' : '#5a626c');
    r(g, 1, 8, 6, 6, PAL.stoneD);
    r(g, 9, 9, 6, 5, t === Tile.Bedrock ? '#343c46' : '#7a828c');
    r(g, 0, 7, 16, 1, '#3a424c');
    r(g, 7, 0, 1, 16, '#3a424c');
    p(g, 3, 3, '#d0d6dc');
    p(g, 12, 12, '#2a3038');
  } else if (t === Tile.Gold) {
    r(g, 0, 0, 16, 16, PAL.stone);
    r(g, 0, 0, 7, 6, PAL.stoneL);
    r(g, 8, 8, 7, 6, PAL.stoneD);
    r(g, 2, 3, 5, 4, PAL.goldD);
    r(g, 3, 4, 3, 2, PAL.gold);
    r(g, 9, 8, 5, 4, PAL.gold);
    p(g, 4, 4, PAL.white);
    p(g, 11, 9, '#fff2a0');
    p(g, 10, 11, PAL.goldD);
  } else if (t === Tile.Gem) {
    r(g, 0, 0, 16, 16, PAL.stoneD);
    r(g, 1, 1, 6, 5, '#4a5460');
    r(g, 4, 3, 6, 7, PAL.gemD);
    r(g, 5, 4, 4, 5, PAL.gem);
    p(g, 6, 5, PAL.white);
    r(g, 10, 10, 3, 3, PAL.gem);
    p(g, 11, 11, '#f0d0ff');
  } else if (t === Tile.Ladder) {
    r(g, 3, 0, 2, 16, PAL.wood);
    r(g, 11, 0, 2, 16, PAL.wood);
    for (let y = 2; y < 16; y += 4) r(g, 3, y, 10, 2, PAL.woodD);
  } else if (t === Tile.Rope) {
    r(g, 7, 0, 2, 16, '#c4a060');
  } else if (t === Tile.Platform || t === Tile.Bridge) {
    r(g, 0, 0, 16, 4, PAL.wood);
    r(g, 0, 0, 16, 1, '#c49252');
    r(g, 0, 3, 16, 1, PAL.woodD);
    if (t === Tile.Bridge) {
      r(g, 1, 4, 2, 8, PAL.woodD);
      r(g, 13, 4, 2, 8, PAL.woodD);
    }
  } else if (t === Tile.Water) {
    r(g, 0, 0, 16, 16, PAL.water);
    r(g, 0, 0, 16, 2, PAL.waterL);
    p(g, 4, 6, PAL.waterL);
    p(g, 11, 10, '#1a4a80');
  } else if (t === Tile.Root) {
    r(g, 0, 0, 16, 16, PAL.dirt);
    r(g, 7, 0, 2, 16, PAL.woodD);
    r(g, 4, 6, 8, 2, PAL.woodD);
  } else if (t === Tile.Moss) {
    r(g, 0, 0, 16, 16, PAL.stone);
    r(g, 0, 0, 16, 3, PAL.grassD);
    p(g, 5, 2, PAL.grass);
  } else if (t === Tile.Wood) {
    r(g, 0, 0, 16, 16, PAL.wood);
    r(g, 0, 0, 16, 1, PAL.woodD);
    r(g, 7, 0, 1, 16, PAL.woodD);
  }
  return c;
}

function drawUnitSheet(faction: FactionId, kind: UnitKind): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < 8; f++) frames.push(drawUnit(faction, kind, f));
  return frames;
}

function drawUnit(faction: FactionId, kind: UnitKind, frame: number): HTMLCanvasElement {
  const troll = kind === 'heavy' && faction === 'orcs';
  const rider = kind === 'heavy' && faction === 'humans';
  const tall = troll ? 34 : kind === 'hero' ? 32 : rider ? 28 : 28;
  const wide = troll ? 28 : rider ? 30 : 20;
  const { c, g } = make(wide, tall);
  const orc = faction === 'orcs';
  const skin = orc ? PAL.orc : PAL.skin;
  const skinD = orc ? PAL.orcD : PAL.skinD;
  const team = orc ? PAL.red : PAL.blue;
  const teamD = orc ? PAL.redD : PAL.blueD;
  const walk = frame % 4;
  const attacking = frame >= 6;
  const bob = !attacking && (walk === 1 || walk === 3) ? 1 : 0;
  const y0 = tall - 24 + bob;

  if (rider) {
    const step = walk === 1 ? 1 : walk === 3 ? -1 : 0;
    r(g, 3, 16, 22, 8, PAL.out);
    r(g, 4, 17, 20, 6, '#8a5a30');
    r(g, 5, 18, 8, 3, '#a87440');
    r(g, 22, 14, 6, 6, '#8a5a30');
    r(g, 24, 12, 4, 4, '#6a4220');
    r(g, 6, 23 + step, 3, 5, PAL.out);
    r(g, 18, 23 - step, 3, 5, PAL.out);
    r(g, 10, 8, 8, 8, skin);
    r(g, 9, 6, 10, 3, '#3a2a18');
    r(g, 9, 14, 10, 6, team);
    r(g, 18, 12, 10, 2, PAL.steel);
    p(g, 15, 11, PAL.out);
    return c;
  }

  if (troll) {
    const step = walk === 1 ? 1 : 0;
    r(g, 4, 10, 20, 16, PAL.out);
    r(g, 5, 11, 18, 14, skin);
    r(g, 6, 4, 16, 10, PAL.out);
    r(g, 7, 5, 14, 8, skin);
    r(g, 8, 3, 12, 3, '#d8c8a0');
    r(g, 6, 2, 16, 3, skinD);
    p(g, 11, 8, PAL.out);
    p(g, 16, 8, PAL.out);
    r(g, 13, 11, 3, 4, PAL.white);
    r(g, 4, 18, 20, 3, team);
    r(g, 6, 26 + step, 6, 7, PAL.out);
    r(g, 16, 26 - step, 6, 7, PAL.out);
    r(g, 7, 27 + step, 4, 5, skinD);
    r(g, 17, 27 - step, 4, 5, skinD);
    if (attacking) r(g, 20, 14, 7, 3, PAL.woodD);
    return c;
  }

  const leg = walk === 1 ? 1 : walk === 3 ? -1 : 0;
  r(g, 5, y0 + 16, 4, 7, PAL.out);
  r(g, 11, y0 + 16, 4, 7, PAL.out);
  r(g, 6 + (leg > 0 ? 1 : 0), y0 + 17, 2, 5, '#3a2a20');
  r(g, 12 - (leg > 0 ? 1 : 0), y0 + 17, 2, 5, '#3a2a20');
  r(g, 4, y0 + 8, 12, 10, PAL.out);
  r(g, 5, y0 + 9, 10, 8, team);
  r(g, 6, y0 + 10, 8, 5, teamD);
  r(g, 5, y0 + 2, 10, 8, PAL.out);
  r(g, 6, y0 + 3, 8, 6, skin);
  r(g, 6, y0 + 2, 8, 2, orc ? '#2a2018' : kind === 'builder' ? '#c4a15a' : '#3a2a18');
  p(g, 11, y0 + 5, PAL.out);
  p(g, 8, y0 + 5, PAL.out);
  if (orc) {
    p(g, 7, y0 + 7, PAL.white);
    p(g, 12, y0 + 7, PAL.white);
    r(g, 5, y0 + 4, 2, 2, skinD);
  }
  if (kind === 'builder') {
    const swing = attacking ? (frame % 2 === 0 ? 0 : 3) : 0;
    r(g, 14, y0 + 8 - swing, 2, 9, PAL.wood);
    r(g, 12, y0 + 6 - swing, 6, 3, PAL.steel);
    r(g, 4, y0 + 8, 3, 4, '#c4a15a');
  } else if (kind === 'archer') {
    r(g, 15, y0 + 4, 2, 14, PAL.wood);
    r(g, 14, y0 + 4, 4, 1, PAL.woodD);
    r(g, 14, y0 + 17, 4, 1, PAL.woodD);
    if (attacking) r(g, 16, y0 + 10, 4, 1, PAL.steel);
  } else if (kind === 'infantry' && !orc) {
    r(g, 15, y0 + 2, 2, 16, PAL.woodD);
    r(g, 14, y0 + 1, 4, 3, PAL.steel);
  } else if (kind === 'hero') {
    r(g, 5, y0, 10, 3, PAL.gold);
    r(g, 8, y0 - 1, 4, 2, '#fff2a0');
    r(g, 4, y0 + 9, 12, 2, PAL.gold);
    if (attacking) {
      r(g, 15, y0 + 6, 4, 2, PAL.steel);
      r(g, 16, y0 + 4, 2, 8, PAL.steel);
    } else {
      r(g, 15, y0 + 8, 3, 8, PAL.steel);
    }
  } else {
    const swing = attacking ? 2 : 0;
    r(g, 15, y0 + 7 - swing, 3, 2, PAL.steel);
    r(g, 16, y0 + 5 - swing, 2, 8, PAL.steel);
  }
  return c;
}

function drawBuilding(faction: FactionId, kind: BuildingKind, stage: number): HTMLCanvasElement {
  const w = kind === 'townhall' ? 64 : kind === 'wall' || kind === 'gate' ? 20 : 48;
  const h = kind === 'townhall' ? 56 : kind === 'tower' ? 64 : kind === 'wall' ? 28 : 40;
  const { c, g } = make(w, h);
  const team = faction === 'orcs' ? PAL.red : PAL.blue;
  if (stage === 0) {
    for (let x = 4; x < w - 4; x += 7) {
      r(g, x, h - 30, 2, 28, PAL.woodD);
      r(g, x, h - 30, 2, 28, PAL.wood);
    }
    r(g, 2, h - 30, w - 4, 2, PAL.woodD);
    r(g, 2, h - 18, w - 4, 2, PAL.wood);
    r(g, 2, h - 8, w - 4, 2, PAL.woodD);
    r(g, 6, h - 6, 8, 4, PAL.dirt);
    return c;
  }
  if (stage === 1) {
    r(g, 4, h - 16, w - 8, 14, faction === 'orcs' ? '#5a4030' : '#c4a070');
    r(g, 4, h - 16, w - 8, 2, PAL.woodD);
    for (let x = 6; x < w - 6; x += 8) r(g, x, 8, 2, h - 16, PAL.wood);
    r(g, 3, 8, w - 6, 2, PAL.woodD);
    r(g, 0, h - 2, w, 2, PAL.out);
    return c;
  }
  if (kind === 'townhall') {
    r(g, 2, 22, 60, 32, faction === 'orcs' ? '#6a4030' : '#c4a070');
    r(g, 0, 18, 64, 6, PAL.woodD);
    r(g, 6, 8, 52, 12, team);
    r(g, 4, 6, 8, 16, PAL.stone);
    r(g, 52, 6, 8, 16, PAL.stone);
    r(g, 28, 0, 8, 10, PAL.gold);
    r(g, 10, 28, 8, 8, '#8ec8ea');
    r(g, 46, 28, 8, 8, '#8ec8ea');
    r(g, 26, 34, 12, 20, PAL.woodD);
    r(g, 0, 52, 64, 4, PAL.stoneD);
  } else if (kind === 'mine') {
    r(g, 6, 18, 36, 20, PAL.wood);
    r(g, 4, 14, 40, 6, PAL.woodD);
    r(g, 18, 22, 12, 16, '#1a1210');
    r(g, 8, 8, 10, 8, PAL.gold);
    r(g, 20, 36, 8, 4, PAL.stone);
  } else if (kind === 'sawmill') {
    r(g, 4, 16, 40, 22, PAL.wood);
    r(g, 2, 12, 44, 6, PAL.woodD);
    r(g, 30, 6, 12, 12, PAL.steel);
    r(g, 8, 24, 10, 12, '#2a2018');
  } else if (kind === 'barracks') {
    r(g, 4, 14, 40, 24, faction === 'orcs' ? '#6a4030' : '#8a7050');
    r(g, 2, 10, 44, 6, team);
    r(g, 20, 22, 10, 16, PAL.woodD);
  } else if (kind === 'archery') {
    r(g, 6, 16, 36, 22, PAL.wood);
    r(g, 4, 12, 40, 6, team);
    r(g, 10, 20, 8, 8, '#d8c8a0');
    r(g, 30, 8, 3, 16, PAL.woodD);
  } else if (kind === 'heavy') {
    r(g, 4, 16, 40, 22, faction === 'orcs' ? '#4a3020' : '#7a5a38');
    r(g, 2, 12, 44, 6, team);
    r(g, 16, 22, 16, 16, '#1a1210');
  } else if (kind === 'tower') {
    r(g, 14, 16, 20, 46, PAL.stone);
    r(g, 10, 10, 28, 10, team);
    r(g, 18, 4, 12, 8, PAL.stoneL);
    r(g, 20, 28, 8, 10, '#1a1210');
  } else if (kind === 'house') {
    r(g, 6, 16, 36, 22, faction === 'orcs' ? '#5a4030' : '#c4a070');
    r(g, 2, 8, 44, 10, faction === 'orcs' ? '#6a3020' : '#8a4030');
    r(g, 20, 24, 8, 14, PAL.woodD);
    r(g, 10, 22, 6, 6, '#8ec8ea');
  } else if (kind === 'crystal') {
    r(g, 16, 10, 16, 26, PAL.gem);
    r(g, 20, 4, 8, 10, PAL.gemD);
    p(g, 22, 12, PAL.white);
    r(g, 12, 34, 24, 6, PAL.stoneD);
  } else if (kind === 'wall') {
    r(g, 2, 4, 16, 24, PAL.stone);
    r(g, 2, 4, 16, 3, PAL.stoneL);
  } else if (kind === 'gate') {
    r(g, 1, 2, 18, 26, PAL.wood);
    r(g, 4, 8, 12, 20, '#1a1210');
    r(g, 1, 2, 18, 4, team);
  }
  r(g, 0, h - 2, w, 2, PAL.out);
  return c;
}

function drawTree(): HTMLCanvasElement {
  const { c, g } = make(32, 64);
  r(g, 14, 30, 5, 34, PAL.out);
  r(g, 15, 30, 3, 34, PAL.woodD);
  r(g, 3, 12, 26, 22, PAL.out);
  r(g, 4, 13, 24, 20, PAL.grassD);
  r(g, 7, 6, 18, 16, PAL.grass);
  r(g, 10, 2, 12, 10, PAL.grassL);
  p(g, 12, 8, '#d8f0a0');
  return c;
}

function drawPine(): HTMLCanvasElement {
  const { c, g } = make(24, 56);
  r(g, 10, 36, 4, 20, PAL.woodD);
  r(g, 4, 22, 16, 16, PAL.grassD);
  r(g, 6, 12, 12, 14, PAL.grass);
  r(g, 8, 4, 8, 12, PAL.grassL);
  return c;
}

function drawTorch(): HTMLCanvasElement {
  const { c, g } = make(8, 16);
  r(g, 3, 6, 2, 10, PAL.woodD);
  r(g, 2, 2, 4, 5, '#f0a030');
  r(g, 3, 1, 2, 3, '#ffe080');
  return c;
}

function drawBanner(col: string): HTMLCanvasElement {
  const { c, g } = make(10, 28);
  r(g, 1, 0, 2, 28, PAL.woodD);
  r(g, 3, 2, 7, 10, col);
  return c;
}

function drawShroom(): HTMLCanvasElement {
  const { c, g } = make(10, 12);
  r(g, 4, 6, 2, 6, '#e8d6b0');
  r(g, 1, 2, 8, 5, '#c070f0');
  r(g, 2, 1, 6, 2, '#e0a0ff');
  p(g, 3, 3, PAL.white);
  return c;
}

function drawStalag(): HTMLCanvasElement {
  const { c, g } = make(8, 14);
  r(g, 3, 0, 2, 10, PAL.stoneL);
  r(g, 2, 4, 4, 6, PAL.stone);
  r(g, 1, 8, 6, 6, PAL.stoneD);
  return c;
}

function drawPlot(): HTMLCanvasElement {
  const { c, g } = make(32, 8);
  r(g, 0, 4, 32, 3, '#e0c48a');
  r(g, 0, 4, 32, 1, PAL.white);
  return c;
}

export function iconUrl(atlas: Atlas, faction: FactionId, kind: BuildingKind): string {
  return atlas.buildings.get(`${faction}:${kind}:2`)?.toDataURL() ?? '';
}
