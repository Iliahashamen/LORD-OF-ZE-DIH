/**
 * Shared Wesnoth / Warcraft 2 camera. Square grid, 3/4 oblique, no diamond rotation.
 * Oblique math follows the Stratagus/Wesnoth camera port: x' = x * TILE, y' = y * TILE * 0.75 - z.
 */

export const TILE = 64;
export const TILT = 0.75;
export const ZOOM_STEPS = [0.5, 1, 1.5, 2, 3] as const;
export const EDGE_MARGIN = 28;
export const PAN_SPEED = 420;
export const DRAG_THRESHOLD = 6;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  zoomGoal: number;
}

export interface View {
  w: number;
  h: number;
}

export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function worldToScreen(x: number, y: number, z = 0): { x: number; y: number } {
  return { x: x * TILE, y: y * TILE * TILT - z };
}

export function screenToWorld(sx: number, sy: number, z = 0): { x: number; y: number } {
  return { x: sx / TILE, y: (sy + z) / (TILE * TILT) };
}

export function cameraToScreen(cam: Camera, view: View, x: number, y: number, z = 0): { x: number; y: number } {
  const world = worldToScreen(x, y, z);
  return {
    x: (world.x - cam.x) * cam.zoom + view.w / 2,
    y: (world.y - cam.y) * cam.zoom + view.h / 2,
  };
}

export function screenToWorldCam(cam: Camera, view: View, sx: number, sy: number, z = 0): { x: number; y: number } {
  const px = (sx - view.w / 2) / cam.zoom + cam.x;
  const py = (sy - view.h / 2) / cam.zoom + cam.y;
  return screenToWorld(px, py, z);
}

export function snap(value: number): number {
  return Math.round(value);
}

export function stepZoom(current: number, direction: 1 | -1): number {
  const index = ZOOM_STEPS.reduce((best, step, i) => (
    Math.abs(step - current) < Math.abs(ZOOM_STEPS[best] - current) ? i : best
  ), 0);
  return ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, index + direction))];
}

export function tweenZoom(zoom: number, goal: number, dt: number): number {
  const next = zoom + (goal - zoom) * Math.min(1, dt * 12);
  return Math.abs(next - goal) < 0.01 ? goal : next;
}

export function zoomAtCursor(cam: Camera, view: View, sx: number, sy: number, direction: 1 | -1): void {
  const world = screenToWorldCam(cam, view, sx, sy);
  cam.zoomGoal = stepZoom(cam.zoomGoal, direction);
  const projected = worldToScreen(world.x, world.y);
  cam.x = snap(projected.x - (sx - view.w / 2) / cam.zoom);
  cam.y = snap(projected.y - (sy - view.h / 2) / cam.zoom);
}

export function holdWorldUnderCursor(cam: Camera, view: View, sx: number, sy: number, x: number, y: number): void {
  const projected = worldToScreen(x, y);
  cam.x = snap(projected.x - (sx - view.w / 2) / cam.zoom);
  cam.y = snap(projected.y - (sy - view.h / 2) / cam.zoom);
}

export function lookAt(cam: Camera, x: number, y: number): void {
  const projected = worldToScreen(x, y);
  cam.x = snap(projected.x);
  cam.y = snap(projected.y);
}

export function edgePan(sx: number, sy: number, view: View, inside: boolean): { dx: number; dy: number } {
  if (!inside) return { dx: 0, dy: 0 };
  let dx = 0;
  let dy = 0;
  if (sx < EDGE_MARGIN) dx = -1;
  else if (sx > view.w - EDGE_MARGIN) dx = 1;
  if (sy < EDGE_MARGIN) dy = -1;
  else if (sy > view.h - EDGE_MARGIN) dy = 1;
  return { dx, dy };
}

export function keyPan(keys: Set<string>): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  return { dx, dy };
}

export function applyPan(cam: Camera, dx: number, dy: number, dt: number): void {
  if (!dx && !dy) return;
  cam.x = snap(cam.x + dx * PAN_SPEED * dt / cam.zoom);
  cam.y = snap(cam.y + dy * PAN_SPEED * dt / cam.zoom);
}

export function dragPan(cam: Camera, start: { x: number; y: number; cx: number; cy: number }, sx: number, sy: number): void {
  cam.x = snap(start.cx - (sx - start.x) / cam.zoom);
  cam.y = snap(start.cy - (sy - start.y) / cam.zoom);
}

export function clampCamera(cam: Camera, bounds: MapBounds, view: View): void {
  const min = worldToScreen(bounds.minX, bounds.minY);
  const max = worldToScreen(bounds.maxX, bounds.maxY);
  const halfW = view.w / (2 * cam.zoom);
  const halfH = view.h / (2 * cam.zoom);
  const loX = min.x + Math.min(halfW, (max.x - min.x) / 2);
  const hiX = max.x - Math.min(halfW, (max.x - min.x) / 2);
  const loY = min.y + Math.min(halfH, (max.y - min.y) / 2);
  const hiY = max.y - Math.min(halfH, (max.y - min.y) / 2);
  cam.x = snap(Math.min(hiX, Math.max(loX, cam.x)));
  cam.y = snap(Math.min(hiY, Math.max(loY, cam.y)));
}

export function depthByFootY<T extends { y: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.y - b.y);
}

export function createCamera(): Camera {
  return { x: 0, y: 0, zoom: 1, zoomGoal: 1 };
}
