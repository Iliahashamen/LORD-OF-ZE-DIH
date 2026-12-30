/**
 * Shared square-grid camera.
 * Battle and town maps use pixel world units on a TILE square.
 * The RIZHON campaign uses a Wesnoth / Warcraft 2 3/4 oblique:
 * x' = x * TOWN_TILE, y' = y * TOWN_TILE * TILT - z.
 */

export const TILE = 48;
export const TOWN_TILE = 64;
export const TILT = 0.75;
/** Kept for callers that still name the old steps. Battle zoom itself is continuous. */
export const ZOOM_STEPS = [0.5, 1, 2, 3] as const;
export const ZOOM_MIN = 0.45;
export const ZOOM_MAX = 2.4;
export const ZOOM_FACTOR = 1.12;
export const TOWN_ZOOM_STEPS = [0.5, 1, 1.5, 2, 3] as const;
export const EDGE_MARGIN = 28;
export const PAN_SPEED = 420;
export const DRAG_THRESHOLD = 6;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  goalX: number;
  goalY: number;
  zoomGoal: number;
}

export interface TownCamera {
  x: number;
  y: number;
  zoom: number;
  zoomGoal: number;
}

export interface View {
  w: number;
  h: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ViewInset {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
}

export function tileToWorld(tx: number, ty: number): { x: number; y: number } {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

export function worldToTile(wx: number, wy: number): { x: number; y: number } {
  return { x: (wx - TILE / 2) / TILE, y: (wy - TILE / 2) / TILE };
}

export function mapPixels(width: number, height: number): { w: number; h: number } {
  return { w: width * TILE, h: height * TILE };
}

export function clampZoom(zoom: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
}

/** Continuous battle zoom. No integer snap. */
export function drawZoom(zoom: number): number {
  return clampZoom(zoom);
}

export function stepZoom(current: number, direction: 1 | -1): number {
  return clampZoom(current * (direction > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR));
}

export function stepTownZoom(current: number, direction: 1 | -1): number {
  const index = TOWN_ZOOM_STEPS.reduce((best, step, i) => (
    Math.abs(step - current) < Math.abs(TOWN_ZOOM_STEPS[best] - current) ? i : best
  ), 0);
  return TOWN_ZOOM_STEPS[Math.max(0, Math.min(TOWN_ZOOM_STEPS.length - 1, index + direction))];
}

export function tweenZoom(zoom: number, goal: number, dt: number): number {
  const next = zoom + (goal - zoom) * Math.min(1, dt * 10);
  return Math.abs(next - goal) < 0.01 ? goal : next;
}

export function snap(value: number): number {
  return Math.round(value);
}

/** Smooth battle camera. Pixel snapping stays on the town camera only. */
export function snapCamera(value: number): number {
  return value;
}

export function facing8(dx: number, dy: number, fallback = 2): number {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallback;
  const dir = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return (dir + 8) % 8;
}

/** Painter depth: larger world Y is closer to the camera. */
export function depthOf(_x: number, y: number): number {
  return y;
}

export function depthByFootY<T extends { y: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.y - b.y);
}

export function townWorldToScreen(x: number, y: number, z = 0): { x: number; y: number } {
  return { x: x * TOWN_TILE, y: y * TOWN_TILE * TILT - z };
}

export function townScreenToWorld(sx: number, sy: number, z = 0): { x: number; y: number } {
  return { x: sx / TOWN_TILE, y: (sy + z) / (TOWN_TILE * TILT) };
}

export function worldToScreen(x: number, y: number, z?: number): { x: number; y: number };
export function worldToScreen(cam: Camera, viewW: number, viewH: number, wx: number, wy: number): { x: number; y: number };
export function worldToScreen(
  a: number | Camera,
  b: number,
  c = 0,
  d?: number,
  e?: number,
): { x: number; y: number } {
  if (typeof a !== 'number') {
    const zoom = drawZoom(a.zoom);
    return {
      x: (d! - a.x) * zoom + b / 2,
      y: (e! - a.y) * zoom + c / 2,
    };
  }
  return townWorldToScreen(a, b, c);
}

export function screenToWorld(sx: number, sy: number, z?: number): { x: number; y: number };
export function screenToWorld(cam: Camera, viewW: number, viewH: number, sx: number, sy: number): { x: number; y: number };
export function screenToWorld(
  a: number | Camera,
  b: number,
  c = 0,
  d?: number,
  e?: number,
): { x: number; y: number } {
  if (typeof a !== 'number') {
    const zoom = drawZoom(a.zoom);
    return {
      x: (d! - b / 2) / zoom + a.x,
      y: (e! - c / 2) / zoom + a.y,
    };
  }
  return townScreenToWorld(a, b, c);
}

export function cameraToScreen(cam: TownCamera, view: View, x: number, y: number, z = 0): { x: number; y: number } {
  const world = townWorldToScreen(x, y, z);
  return {
    x: (world.x - cam.x) * cam.zoom + view.w / 2,
    y: (world.y - cam.y) * cam.zoom + view.h / 2,
  };
}

export function screenToWorldCam(cam: TownCamera, view: View, sx: number, sy: number, z = 0): { x: number; y: number } {
  const px = (sx - view.w / 2) / cam.zoom + cam.x;
  const py = (sy - view.h / 2) / cam.zoom + cam.y;
  return townScreenToWorld(px, py, z);
}

export function zoomAtCursor(cam: TownCamera, view: View, sx: number, sy: number, direction: 1 | -1): void {
  const world = screenToWorldCam(cam, view, sx, sy);
  cam.zoomGoal = stepTownZoom(cam.zoomGoal, direction);
  const projected = townWorldToScreen(world.x, world.y);
  cam.x = snap(projected.x - (sx - view.w / 2) / cam.zoom);
  cam.y = snap(projected.y - (sy - view.h / 2) / cam.zoom);
}

export function holdWorldUnderCursor(cam: TownCamera, view: View, sx: number, sy: number, x: number, y: number): void {
  const projected = townWorldToScreen(x, y);
  cam.x = snap(projected.x - (sx - view.w / 2) / cam.zoom);
  cam.y = snap(projected.y - (sy - view.h / 2) / cam.zoom);
}

export function lookAt(cam: TownCamera, x: number, y: number): void {
  const projected = townWorldToScreen(x, y);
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

export function applyPan(cam: TownCamera, dx: number, dy: number, dt: number): void {
  if (!dx && !dy) return;
  cam.x = snap(cam.x + dx * PAN_SPEED * dt / cam.zoom);
  cam.y = snap(cam.y + dy * PAN_SPEED * dt / cam.zoom);
}

export function dragPan(cam: TownCamera, start: { x: number; y: number; cx: number; cy: number }, sx: number, sy: number): void {
  cam.x = snap(start.cx - (sx - start.x) / cam.zoom);
  cam.y = snap(start.cy - (sy - start.y) / cam.zoom);
}

export function clampTownCamera(cam: TownCamera, bounds: MapBounds, view: View, inset: ViewInset = {}): void {
  const left = inset.left ?? 0;
  const top = inset.top ?? 0;
  const right = inset.right ?? 0;
  const bottom = inset.bottom ?? 0;
  const playW = Math.max(1, view.w - left - right);
  const playH = Math.max(1, view.h - top - bottom);
  const min = townWorldToScreen(bounds.minX, bounds.minY);
  const max = townWorldToScreen(bounds.maxX, bounds.maxY);
  const halfW = playW / (2 * cam.zoom);
  const halfH = playH / (2 * cam.zoom);
  const shiftX = (left + playW / 2 - view.w / 2) / cam.zoom;
  const shiftY = (top + playH / 2 - view.h / 2) / cam.zoom;
  const loX = min.x + Math.min(halfW, (max.x - min.x) / 2);
  const hiX = max.x - Math.min(halfW, (max.x - min.x) / 2);
  const loY = min.y + Math.min(halfH, (max.y - min.y) / 2);
  const hiY = max.y - Math.min(halfH, (max.y - min.y) / 2);
  cam.x = snap(Math.min(hiX, Math.max(loX, cam.x + shiftX)) - shiftX);
  cam.y = snap(Math.min(hiY, Math.max(loY, cam.y + shiftY)) - shiftY);
}

export function createCamera(): TownCamera;
export function createCamera(mapW: number, mapH: number, viewW: number, viewH: number): Camera;
export function createCamera(mapW?: number, mapH?: number, viewW?: number, viewH?: number): Camera | TownCamera {
  if (mapW === undefined || mapH === undefined || viewW === undefined || viewH === undefined) {
    return { x: 0, y: 0, zoom: 1, zoomGoal: 1 };
  }
  const cam: Camera = {
    x: mapW / 2,
    y: mapH / 2,
    zoom: 1,
    goalX: mapW / 2,
    goalY: mapH / 2,
    zoomGoal: 1,
  };
  clampCamera(cam, mapW, mapH, viewW, viewH);
  cam.x = cam.goalX;
  cam.y = cam.goalY;
  return cam;
}

export function clampCamera(cam: TownCamera, bounds: MapBounds, view: View, inset?: ViewInset): void;
export function clampCamera(cam: Camera, mapW: number, mapH: number, viewW: number, viewH: number, inset?: ViewInset): void;
export function clampCamera(
  cam: Camera | TownCamera,
  a: number | MapBounds,
  b: number | View,
  c?: number | ViewInset,
  d?: number,
  e?: ViewInset,
): void {
  if (typeof a !== 'number') {
    clampTownCamera(cam as TownCamera, a, b as View, typeof c === 'object' && c ? c : {});
    return;
  }
  const battle = cam as Camera;
  const zoom = drawZoom(battle.zoomGoal || battle.zoom);
  const viewW = typeof c === 'number' ? c : 0;
  const viewH = d ?? 0;
  const mapH = b as number;
  const inset = e ?? {};
  const left = inset.left ?? 0;
  const top = inset.top ?? 0;
  const right = inset.right ?? 0;
  const bottom = inset.bottom ?? 0;
  const playW = Math.max(1, viewW - left - right);
  const playH = Math.max(1, viewH - top - bottom);
  const halfW = playW / (2 * zoom);
  const halfH = playH / (2 * zoom);
  const shiftX = (left + playW / 2 - viewW / 2) / zoom;
  const shiftY = (top + playH / 2 - viewH / 2) / zoom;
  const pad = inset.top || inset.bottom || inset.left || inset.right ? 40 / zoom : 0;
  const minX = -pad;
  const maxX = a + pad;
  const minY = -pad;
  const maxY = mapH + pad;
  let playCX = battle.goalX + shiftX;
  let playCY = battle.goalY + shiftY;
  if (maxX - minX <= halfW * 2) playCX = (minX + maxX) / 2;
  else playCX = Math.max(minX + halfW, Math.min(maxX - halfW, playCX));
  if (maxY - minY <= halfH * 2) playCY = (minY + maxY) / 2;
  else playCY = Math.max(minY + halfH, Math.min(maxY - halfH, playCY));
  battle.goalX = playCX - shiftX;
  battle.goalY = playCY - shiftY;
}

export function panCamera(cam: Camera, dx: number, dy: number): void {
  const zoom = drawZoom(cam.zoom);
  cam.goalX -= dx / zoom;
  cam.goalY -= dy / zoom;
}

export function zoomCameraAt(cam: Camera, viewW: number, viewH: number, screenX: number, screenY: number, direction: 1 | -1): void {
  zoomCameraBy(cam, viewW, viewH, screenX, screenY, direction > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR);
}

/** Continuous wheel zoom. `factor` is a multiplier on the current goal. */
export function zoomCameraBy(cam: Camera, viewW: number, viewH: number, screenX: number, screenY: number, factor: number): void {
  const before = drawZoom(cam.zoom);
  const worldX = (screenX - viewW / 2) / before + cam.x;
  const worldY = (screenY - viewH / 2) / before + cam.y;
  cam.zoomGoal = clampZoom(cam.zoomGoal * factor);
  const after = cam.zoomGoal;
  cam.goalX = worldX - (screenX - viewW / 2) / after;
  cam.goalY = worldY - (screenY - viewH / 2) / after;
}

/** Keep one world point under a screen pixel while zoom interpolates. */
export function holdBattlePoint(cam: Camera, viewW: number, viewH: number, screenX: number, screenY: number, worldX: number, worldY: number): void {
  const zoom = drawZoom(cam.zoom);
  cam.x = worldX - (screenX - viewW / 2) / zoom;
  cam.y = worldY - (screenY - viewH / 2) / zoom;
  cam.goalX = cam.x;
  cam.goalY = cam.y;
}

export function jumpCamera(cam: Camera, wx: number, wy: number): void {
  cam.goalX = wx;
  cam.goalY = wy;
}

export function tickCamera(cam: Camera, dt: number, mapW: number, mapH: number, viewW: number, viewH: number, inset?: ViewInset): void {
  cam.zoom = tweenZoom(cam.zoom, cam.zoomGoal, dt);
  clampCamera(cam, mapW, mapH, viewW, viewH, inset);
  cam.x = cam.x + (cam.goalX - cam.x) * Math.min(1, dt * 10);
  cam.y = cam.y + (cam.goalY - cam.y) * Math.min(1, dt * 10);
  clampCamera(cam, mapW, mapH, viewW, viewH, inset);
}

/** World size that never draws a source sprite larger than 1x on screen. */
export function fitSource(wantWorld: number, sourcePx: number, zoom: number): number {
  const maxWorld = sourcePx / Math.max(0.001, zoom);
  return Math.min(wantWorld, maxWorld);
}

export function viewRect(cam: Camera, viewW: number, viewH: number, inset: ViewInset = {}): { x: number; y: number; w: number; h: number } {
  const zoom = drawZoom(cam.zoom);
  const left = inset.left ?? 0;
  const top = inset.top ?? 0;
  const right = inset.right ?? 0;
  const bottom = inset.bottom ?? 0;
  return {
    x: cam.x + (left - viewW / 2) / zoom,
    y: cam.y + (top - viewH / 2) / zoom,
    w: Math.max(1, viewW - left - right) / zoom,
    h: Math.max(1, viewH - top - bottom) / zoom,
  };
}

export function createTownCamera(): TownCamera {
  return { x: 0, y: 0, zoom: 1, zoomGoal: 1 };
}
