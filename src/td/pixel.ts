export interface PixelView {
  scale: number;
  ox: number;
  oy: number;
  mapW: number;
  mapH: number;
}

/** Largest pixel-perfect scale that still shows the whole map. Integers up, or 1/n down. */
export function pixelScale(fit: number): number {
  if (!Number.isFinite(fit) || fit <= 0) return 1;
  if (fit >= 1) return Math.max(1, Math.floor(fit));
  return 1 / Math.max(1, Math.ceil(1 / fit - 1e-6));
}

export function fitPixelView(viewW: number, viewH: number, mapW: number, mapH: number): PixelView {
  const scale = pixelScale(Math.min(viewW / mapW, viewH / mapH));
  const drawW = mapW * scale;
  const drawH = mapH * scale;
  return {
    scale,
    ox: Math.floor((viewW - drawW) / 2),
    oy: Math.floor((viewH - drawH) / 2),
    mapW,
    mapH,
  };
}

export function screenToMap(view: PixelView, x: number, y: number): { x: number; y: number } {
  return {
    x: (x - view.ox) / view.scale,
    y: (y - view.oy) / view.scale,
  };
}

export function applyPixelView(ctx: CanvasRenderingContext2D, view: PixelView, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.scale, view.scale);
}

const ZOOM_STEPS = [1 / 8, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 6, 8];

export function snapZoom(zoom: number): number {
  let best = ZOOM_STEPS[0];
  let dist = Math.abs(zoom - best);
  for (const step of ZOOM_STEPS) {
    const next = Math.abs(zoom - step);
    if (next < dist) {
      best = step;
      dist = next;
    }
  }
  return best;
}

export function stepZoom(zoom: number, direction: 1 | -1): number {
  const current = snapZoom(zoom);
  const index = ZOOM_STEPS.indexOf(current);
  const next = Math.max(0, Math.min(ZOOM_STEPS.length - 1, index + direction));
  return ZOOM_STEPS[next];
}

export function preparePixelContext(ctx: CanvasRenderingContext2D): void {
  ctx.imageSmoothingEnabled = false;
}
