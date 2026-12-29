import { TILE, WORLD_H, WORLD_W } from './const';

export const MIN_ZOOM = 2;
export const MAX_ZOOM = 4;
export const EDGE = 28;

export interface Cam {
  x: number;
  y: number;
  zoom: number;
}

export function worldPx(): { w: number; h: number } {
  return { w: WORLD_W * TILE, h: WORLD_H * TILE };
}

export function clampCam(cam: Cam, viewW: number, viewH: number): Cam {
  const { w, h } = worldPx();
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(cam.zoom)));
  const vw = viewW / zoom;
  const vh = viewH / zoom;
  const x = Math.min(Math.max(0, cam.x), Math.max(0, w - vw));
  const y = Math.min(Math.max(0, cam.y), Math.max(0, h - vh));
  return { x, y, zoom };
}

export function edgePan(mx: number, my: number, viewW: number, viewH: number, inside: boolean): { dx: number; dy: number } {
  if (!inside) return { dx: 0, dy: 0 };
  let dx = 0;
  let dy = 0;
  if (mx >= 0 && mx < EDGE) dx = -1;
  else if (mx > viewW - EDGE && mx <= viewW) dx = 1;
  if (my >= 0 && my < EDGE) dy = -1;
  else if (my > viewH - EDGE && my <= viewH) dy = 1;
  return { dx, dy };
}

export function screenToWorld(sx: number, sy: number, cam: Cam): { x: number; y: number } {
  return { x: cam.x + sx / cam.zoom, y: cam.y + sy / cam.zoom };
}

export function worldToScreen(x: number, y: number, cam: Cam): { x: number; y: number } {
  return { x: (x - cam.x) * cam.zoom, y: (y - cam.y) * cam.zoom };
}

export function minimapJump(mx: number, my: number, mw: number, mh: number, viewW: number, viewH: number, zoom: number): Cam {
  const { w, h } = worldPx();
  const x = (mx / mw) * w - viewW / zoom / 2;
  const y = (my / mh) * h - viewH / zoom / 2;
  return clampCam({ x, y, zoom }, viewW, viewH);
}
