import { paintFittedText } from './fit-text';

type Slice = { top: number; right: number; bottom: number; left: number };

type Skin = {
  image: string;
  slice: Slice;
  fill?: string;
  edgeLeft?: string;
  edgeRight?: string;
};

const SLICES = {
  wood: { top: 85, right: 84, bottom: 103, left: 84 },
  paper: { top: 44, right: 52, bottom: 45, left: 52 },
  btn: { top: 47, right: 45, bottom: 47, left: 45 },
  small: { top: 18, right: 18, bottom: 18, left: 18 },
  ribbon: { top: 0, right: 97, bottom: 0, left: 98 },
  ribbonSmall: { top: 0, right: 62, bottom: 0, left: 62 },
  bar: { top: 0, right: 24, bottom: 0, left: 24 },
} as const;

const images = new Map<string, HTMLImageElement>();
const pending = new Set<string>();

function asset(name: string): string {
  return new URL(`./assets/ui/${name}.png`, window.location.href).href;
}

function image(name: string): HTMLImageElement | null {
  const cached = images.get(name);
  if (cached) return cached.complete && cached.naturalWidth ? cached : null;
  if (pending.has(name)) return null;
  pending.add(name);
  const img = new Image();
  img.decoding = 'sync';
  img.onload = () => {
    pending.delete(name);
    const root = document.getElementById('ui');
    if (root) paintUi(root);
  };
  img.src = asset(name);
  images.set(name, img);
  return null;
}

function pixelRatio(): number {
  return Math.max(1, Math.round(window.devicePixelRatio || 1));
}

function tile(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;
  for (let y = 0; y < dh; y += sh) {
    const h = Math.min(sh, dh - y);
    for (let x = 0; x < dw; x += sw) {
      const w = Math.min(sw, dw - x);
      ctx.drawImage(img, sx, sy, w, h, dx + x, dy + y, w, h);
    }
  }
}

function drawNine(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  slice: Slice,
  width: number,
  height: number,
  fill: HTMLImageElement | null,
  edgeLeft: HTMLImageElement | null = null,
  edgeRight: HTMLImageElement | null = null,
): void {
  const { top, right, bottom, left } = slice;
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const midSrcW = Math.max(1, srcW - left - right);
  const midSrcH = Math.max(1, srcH - top - bottom);
  const midW = Math.max(0, width - left - right);
  const midH = Math.max(0, height - top - bottom);

  if (left && top) ctx.drawImage(img, 0, 0, left, top, 0, 0, left, top);
  if (right && top) ctx.drawImage(img, srcW - right, 0, right, top, width - right, 0, right, top);
  if (left && bottom) ctx.drawImage(img, 0, srcH - bottom, left, bottom, 0, height - bottom, left, bottom);
  if (right && bottom) ctx.drawImage(img, srcW - right, srcH - bottom, right, bottom, width - right, height - bottom, right, bottom);

  if (midW && top) tile(ctx, img, left, 0, midSrcW, top, left, 0, midW, top);
  if (midW && bottom) tile(ctx, img, left, srcH - bottom, midSrcW, bottom, left, height - bottom, midW, bottom);
  if (midH && left) {
    if (edgeLeft) tile(ctx, edgeLeft, 0, 0, edgeLeft.naturalWidth, edgeLeft.naturalHeight, 0, top, left, midH);
    else tile(ctx, img, 0, top, left, midSrcH, 0, top, left, midH);
  }
  if (midH && right) {
    if (edgeRight) tile(ctx, edgeRight, 0, 0, edgeRight.naturalWidth, edgeRight.naturalHeight, width - right, top, right, midH);
    else tile(ctx, img, srcW - right, top, right, midSrcH, width - right, top, right, midH);
  }

  if (midW && midH) {
    if (fill) tile(ctx, fill, 0, 0, fill.naturalWidth, fill.naturalHeight, left, top, midW, midH);
    else tile(ctx, img, left, top, midSrcW, midSrcH, left, top, midW, midH);
  }
}

function buttonSkin(button: HTMLButtonElement): Skin | null {
  if (button.closest('.td-dock') || button.closest('.td-hint')) return null;
  if (button.closest('.camp-bar, .camp-panel, .camp-build, .camp-modal, .camp-hint, .camp-toast, .camp-place-tip, .camp-hover-tip, .camp-coach, .koh-menu')) return null;
  const red = button.matches('.danger, .lose, .td-call');
  const pressed = button.matches(':active');
  const hover = button.matches(':hover');
  if (button.classList.contains('td-icon')) {
    let imageName = red ? 'tiny-red' : 'tiny-blue';
    if (pressed || hover) imageName = red ? 'tiny-red-hover' : 'tiny-blue-hover';
    return { image: imageName, slice: { top: 12, right: 12, bottom: 12, left: 12 } };
  }
  let imageName = red ? 'btn-small-red' : 'btn-small';
  if (button.disabled) imageName = red ? 'btn-small-red-off' : 'btn-small-off';
  else if (pressed) imageName = red ? 'btn-small-red-down' : 'btn-small-down';
  else if (hover) imageName = red ? 'btn-small-red-hover' : 'btn-small-hover';
  return { image: imageName, slice: SLICES.small };
}

function skinFor(el: HTMLElement): Skin | null {
  if (el instanceof HTMLButtonElement) return buttonSkin(el);
  if (el instanceof HTMLInputElement && el.type === 'range') {
    if (el.closest('.koh-menu')) return null;
    return { image: 'bar', slice: SLICES.bar };
  }
  if (el.classList.contains('ui-ribbon')) {
    const imageName = el.classList.contains('gold') ? 'ribbon-gold' : el.classList.contains('red') ? 'ribbon-red' : 'ribbon';
    return { image: imageName, slice: SLICES.ribbon };
  }
  if (el.matches('.ui-tip, .toast')) return { image: 'ribbon-small', slice: SLICES.ribbonSmall };
  if (el.matches('.td-stats, .td-hint, .td-preview, .td-cost')) {
    const gold = el.classList.contains('td-cost') || el.classList.contains('gold');
    return { image: gold ? 'ribbon-small-gold' : 'ribbon-small', slice: SLICES.ribbonSmall };
  }
  if (el.matches('.td-town')) return { image: 'paper', slice: SLICES.paper, fill: 'paper-fill' };
  if (el.matches('.panel, .modal, .menu-card')) {
    if (el.closest('.koh-menu')) return null;
    return { image: 'wood', slice: SLICES.wood, fill: 'wood-fill', edgeLeft: 'wood-edge-left', edgeRight: 'wood-edge-right' };
  }
  if (el.matches('.paper, .td-hint-card')) return { image: 'paper', slice: SLICES.paper, fill: 'paper-fill' };
  return null;
}

function ensureCanvas(el: HTMLElement): HTMLCanvasElement {
  let canvas = el.querySelector<HTMLCanvasElement>(':scope > canvas.nine-bg');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'nine-bg';
    canvas.setAttribute('aria-hidden', 'true');
    el.prepend(canvas);
  }
  return canvas;
}

function paintElement(el: HTMLElement): void {
  const skin = skinFor(el);
  if (!skin) return;
  const img = image(skin.image);
  const fill = skin.fill ? image(skin.fill) : null;
  const edgeLeft = skin.edgeLeft ? image(skin.edgeLeft) : null;
  const edgeRight = skin.edgeRight ? image(skin.edgeRight) : null;
  if (!img || (skin.fill && !fill) || (skin.edgeLeft && !edgeLeft) || (skin.edgeRight && !edgeRight)) return;
  const width = Math.max(1, Math.round(el.offsetWidth));
  const height = Math.max(1, Math.round(el.offsetHeight));
  const dpr = pixelRatio();
  const canvas = el instanceof HTMLInputElement ? document.createElement('canvas') : ensureCanvas(el);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  drawNine(ctx, img, skin.slice, width, height, fill, edgeLeft, edgeRight);
  if (el instanceof HTMLInputElement) {
    el.style.backgroundImage = `url("${canvas.toDataURL('image/png')}")`;
    el.style.backgroundSize = `${width}px ${height}px`;
    el.style.backgroundRepeat = 'no-repeat';
  } else {
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
}

const SELECTOR = [
  '.panel',
  '.modal',
  '.menu-card',
  '.ui-ribbon',
  '.ui-tip',
  '.toast',
  '.td-preview',
  '.td-stats',
  '.td-hint',
  '.td-cost',
  '.td-town',
  '.paper',
  'button',
  'input[type="range"]',
].join(',');

export function paintUi(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => paintElement(el));
  paintFittedText(root);
}

let watching = false;

export function watchUi(root: HTMLElement): void {
  if (watching) return;
  watching = true;
  const observer = new MutationObserver(() => repaintSafe());
  const watch = () => observer.observe(root, { childList: true, subtree: true });
  const repaintSafe = () => {
    observer.disconnect();
    paintUi(root);
    watch();
  };
  watch();
  const resize = new ResizeObserver(() => repaintSafe());
  resize.observe(root);
  root.addEventListener('pointerover', repaintSafe);
  root.addEventListener('pointerout', repaintSafe);
  root.addEventListener('pointerdown', repaintSafe);
  root.addEventListener('pointerup', repaintSafe);
  window.addEventListener('resize', repaintSafe);
}

function repaint(): void {
  const root = document.getElementById('ui');
  if (!root) return;
  paintUi(root);
}
