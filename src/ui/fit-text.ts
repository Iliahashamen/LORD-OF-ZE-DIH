export const OUTLINE = '#1b1b24';
export const LIGHT_FILL = '#f7f1df';
export const DARK_FILL = '#1b1b24';

export type TextTone = 'light' | 'dark';

export interface FitResult {
  size: number;
  width: number;
  height: number;
  fits: boolean;
}

const PAD = 2;

function familyOf(el: HTMLElement): string {
  return el.matches('.title, .result-word, .ui-ribbon span') ? 'Lozd Display' : 'Lozd Pixel';
}

export function contrastRatio(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const n = hex.replace('#', '');
    const ch = [0, 2, 4].map((i) => {
      const c = parseInt(n.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const a = lum(fg);
  const b = lum(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

export function fitText(
  measure: (size: number) => number,
  text: string,
  boxW: number,
  boxH: number,
  pad: number,
  maxSize: number,
): FitResult {
  const innerW = Math.max(1, boxW - pad * 2);
  const innerH = Math.max(1, boxH - pad * 2);
  let size = Math.max(8, Math.floor(maxSize));
  while (size > 8) {
    const width = measure(size);
    if (width <= innerW && size <= innerH) break;
    size -= 1;
  }
  const width = measure(size);
  return { size, width, height: size, fits: width <= innerW && size <= innerH };
}

export function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  tone: TextTone,
  family: string,
  maxSize: number,
  pad = 4,
): FitResult {
  const fit = fitText((size) => {
    ctx.font = `${size}px "${family}", monospace`;
    return ctx.measureText(text).width;
  }, text, w, h, pad, maxSize);
  ctx.font = `${fit.size}px "${family}", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(text);
  const ascent = metrics.actualBoundingBoxAscent || fit.size * 0.8;
  const descent = metrics.actualBoundingBoxDescent || fit.size * 0.2;
  const textH = ascent + descent;
  const tx = Math.round(x + (w - metrics.width) / 2);
  const ty = Math.round(y + (h - textH) / 2 + ascent);
  const fill = tone === 'dark' ? DARK_FILL : LIGHT_FILL;
  ctx.fillStyle = OUTLINE;
  ctx.fillText(text, tx + 1, ty + 1);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    ctx.fillText(text, tx + dx, ty + dy);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, tx, ty);
  return fit;
}

function toneFor(el: HTMLElement): TextTone {
  if (el.closest('.td-cost, .td-town, .paper, .td-hint-card')) return 'dark';
  if (el.matches('.td-cost') || el.closest('.ui-ribbon.gold')) return 'dark';
  return 'light';
}

function labelOf(el: HTMLElement): string {
  if (el instanceof HTMLLabelElement) {
    return [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
  }
  if (el.querySelector('img, canvas.nine-bg, input')) {
    return [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
  }
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function probeFor(family: string): CanvasRenderingContext2D | null {
  const probe = document.createElement('canvas').getContext('2d');
  if (probe) probe.font = `16px "${family}", monospace`;
  return probe;
}

function paintLabel(el: HTMLElement): void {
  if (el.closest('.camp-bar, .camp-panel, .camp-build, .camp-modal, .camp-hint, .camp-toast, .camp-place-tip, .camp-hover-tip, .camp-coach, .koh-menu')) return;
  const text = labelOf(el);
  if (!text) return;
  if (el instanceof HTMLButtonElement && el.classList.contains('td-icon') && !text.trim()) return;
  if (el instanceof HTMLButtonElement && el.querySelector('img') && text.length <= 1 && el.classList.contains('td-icon')) return;
  const family = familyOf(el);
  if (!document.fonts.check(`16px "${family}"`)) {
    void document.fonts.ready.then(() => paintLabel(el));
    return;
  }
  const maxSize = Math.max(8, Math.round(parseFloat(getComputedStyle(el).fontSize) || 16));
  const pad = el.matches('button, .td-cost, .td-preview, .td-hint, .ui-ribbon, .toast, .ui-tip') ? 8 : 4;
  const hint = el.closest<HTMLElement>('.td-hint');
  const probe = probeFor(family);
  if (!probe) return;
  probe.font = `${maxSize}px "${family}", monospace`;
  let boxW = Math.max(el.clientWidth || 0, el.offsetWidth || 0, Math.ceil(probe.measureText(text).width) + 8);
  let boxH = Math.max(el.clientHeight || 0, el.offsetHeight || 0, maxSize + 8);
  if (hint && el.matches('span')) {
    boxH = Math.max(boxH, hint.clientHeight);
    const need = Math.ceil(probe.measureText(text).width) + 16;
    hint.style.width = 'max-content';
    hint.style.minWidth = `${need + 120}px`;
    boxW = Math.max(boxW, need);
  }
  if (el instanceof HTMLLabelElement) {
    boxW = Math.max(boxW, 80);
    boxH = Math.max(24, boxH);
  }
  let fit = fitText((size) => {
    probe.font = `${size}px "${family}", monospace`;
    return probe.measureText(text).width;
  }, text, boxW, boxH, pad, maxSize);
  if (!fit.fits) {
    const need = Math.ceil(fit.width + pad * 2 + PAD);
    const host = el.closest<HTMLElement>('button, .td-hint, .td-preview, .td-cost, .ui-ribbon, .td-stats, .toast, .ui-tip, .td-town') ?? el;
    host.style.minWidth = `${Math.max(need, host.clientWidth)}px`;
    host.style.width = 'max-content';
    el.style.minWidth = `${need}px`;
    boxW = Math.max(boxW, need);
    fit = fitText((size) => {
      probe.font = `${size}px "${family}", monospace`;
      return probe.measureText(text).width;
    }, text, boxW, boxH, pad, maxSize);
  }
  const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
  let canvas = el.querySelector<HTMLCanvasElement>(':scope > canvas.fit-label');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'fit-label';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
  }
  const cssW = Math.max(boxW, Math.ceil(fit.width + pad * 2 + PAD));
  const cssH = Math.max(boxH, fit.size + pad * 2);
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cssW, cssH);
  drawFittedText(ctx, text, 0, 0, cssW, cssH, toneFor(el), family, fit.size, pad);
  el.classList.add('fit-text');
  el.style.minWidth = `${cssW}px`;
  el.style.minHeight = `${Math.min(cssH, Math.max(boxH, fit.size + 4))}px`;
}

const SELECTOR = [
  'button',
  '.title',
  '.result-word',
  '.td-stats > b',
  '.td-stat b',
  '.td-hint span',
  '.td-preview',
  '.td-cost',
  '.td-town > span',
  '.modal label',
  '.menu-card p',
  '.td-result p',
  '.td-loadout p',
  '.toast',
  '.ui-tip',
].join(',');

export function paintFittedText(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => paintLabel(el));
}
