/** Square-grid top-down 3/4 view. World units are pixels; tile (tx, ty) is a TILE square. */
export const TILE = 48;
/** Kept for callers that still name the old steps. Zoom itself is continuous. */
export const ZOOM_STEPS = [0.5, 1, 2, 3] as const;
export const ZOOM_MIN = 0.45;
export const ZOOM_MAX = 2.4;
export const ZOOM_FACTOR = 1.12;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  goalX: number;
  goalY: number;
  zoomGoal: number;
}

export interface ViewSize {
  width: number;
  height: number;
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

/** Continuous camera zoom. No integer snap. */
export function drawZoom(zoom: number): number {
  return clampZoom(zoom);
}

export function stepZoom(current: number, direction: 1 | -1): number {
  return clampZoom(current * (direction > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR));
}

export function tweenZoom(zoom: number, goal: number, dt: number): number {
  const next = zoom + (goal - zoom) * Math.min(1, dt * 10);
  return Math.abs(next - goal) < 0.01 ? goal : next;
}

/** Smooth camera. Pixel snapping is intentionally off. */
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

export function worldToScreen(cam: Camera, viewW: number, viewH: number, wx: number, wy: number): { x: number; y: number } {
  const zoom = drawZoom(cam.zoom);
  return {
    x: (wx - cam.x) * zoom + viewW / 2,
    y: (wy - cam.y) * zoom + viewH / 2,
  };
}

export function screenToWorld(cam: Camera, viewW: number, viewH: number, sx: number, sy: number): { x: number; y: number } {
  const zoom = drawZoom(cam.zoom);
  return {
    x: (sx - viewW / 2) / zoom + cam.x,
    y: (sy - viewH / 2) / zoom + cam.y,
  };
}

export function createCamera(mapW: number, mapH: number, viewW: number, viewH: number): Camera {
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

export function clampCamera(cam: Camera, mapW: number, mapH: number, viewW: number, viewH: number): void {
  const zoom = drawZoom(cam.zoomGoal || cam.zoom);
  const halfW = viewW / (2 * zoom);
  const halfH = viewH / (2 * zoom);
  if (mapW <= halfW * 2) cam.goalX = mapW / 2;
  else cam.goalX = Math.max(halfW, Math.min(mapW - halfW, cam.goalX));
  if (mapH <= halfH * 2) cam.goalY = mapH / 2;
  else cam.goalY = Math.max(halfH, Math.min(mapH - halfH, cam.goalY));
}

export function panCamera(cam: Camera, dx: number, dy: number): void {
  const zoom = drawZoom(cam.zoom);
  cam.goalX -= dx / zoom;
  cam.goalY -= dy / zoom;
}

export function zoomCameraAt(cam: Camera, viewW: number, viewH: number, screenX: number, screenY: number, direction: 1 | -1): void {
  const before = drawZoom(cam.zoom);
  const worldX = (screenX - viewW / 2) / before + cam.x;
  const worldY = (screenY - viewH / 2) / before + cam.y;
  cam.zoomGoal = stepZoom(cam.zoomGoal, direction);
  const after = cam.zoomGoal;
  cam.goalX = worldX - (screenX - viewW / 2) / after;
  cam.goalY = worldY - (screenY - viewH / 2) / after;
}

export function jumpCamera(cam: Camera, wx: number, wy: number): void {
  cam.goalX = wx;
  cam.goalY = wy;
}

export function tickCamera(cam: Camera, dt: number, mapW: number, mapH: number, viewW: number, viewH: number): void {
  cam.zoom = tweenZoom(cam.zoom, cam.zoomGoal, dt);
  clampCamera(cam, mapW, mapH, viewW, viewH);
  cam.x = cam.x + (cam.goalX - cam.x) * Math.min(1, dt * 8);
  cam.y = cam.y + (cam.goalY - cam.y) * Math.min(1, dt * 8);
  clampCamera(cam, mapW, mapH, viewW, viewH);
  cam.x = cam.goalX;
  cam.y = cam.goalY;
}

/** World size that never draws a source sprite larger than 1x on screen. */
export function fitSource(wantWorld: number, sourcePx: number, zoom: number): number {
  const maxWorld = sourcePx / Math.max(0.001, zoom);
  return Math.min(wantWorld, maxWorld);
}

export function viewRect(cam: Camera, viewW: number, viewH: number): { x: number; y: number; w: number; h: number } {
  const zoom = drawZoom(cam.zoom);
  return {
    x: cam.x - viewW / (2 * zoom),
    y: cam.y - viewH / (2 * zoom),
    w: viewW / zoom,
    h: viewH / zoom,
  };
}
