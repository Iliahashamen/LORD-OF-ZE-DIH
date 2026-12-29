export const EDGE_MARGIN = 28;
export const EDGE_DEAD = 2;
export const DRAG_THRESHOLD = 6;
export const PAN_SPEED = 34;
export const MIN_ZOOM = 18;
export const MAX_ZOOM = 78;
export const MAP_MIN = 8;

export interface CameraPose {
  x: number;
  z: number;
  dist: number;
}

export function edgeScroll(x: number, y: number, width: number, height: number, inside: boolean): { dx: number; dy: number } {
  if (!inside) return { dx: 0, dy: 0 };
  let dx = 0;
  let dy = 0;
  if (x >= EDGE_DEAD && x < EDGE_MARGIN) dx = -1;
  else if (x <= width - EDGE_DEAD && x > width - EDGE_MARGIN) dx = 1;
  if (y >= EDGE_DEAD && y < EDGE_MARGIN) dy = -1;
  else if (y <= height - EDGE_DEAD && y > height - EDGE_MARGIN) dy = 1;
  return { dx, dy };
}

export function pastDragThreshold(x0: number, y0: number, x1: number, y1: number, threshold = DRAG_THRESHOLD): boolean {
  return Math.hypot(x1 - x0, y1 - y0) > threshold;
}

export function clampCamera(pose: CameraPose, world: number): CameraPose {
  const max = world - MAP_MIN;
  return {
    x: Math.min(max, Math.max(MAP_MIN, pose.x)),
    z: Math.min(max, Math.max(MAP_MIN, pose.z)),
    dist: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pose.dist)),
  };
}

export function applyInertia(velocity: { x: number; y: number }, dt: number, damping = 8): { x: number; y: number } {
  const decay = Math.exp(-damping * dt);
  return { x: velocity.x * decay, y: velocity.y * decay };
}

/** Convert a world-space pan into the screen-relative deltas View.pan expects. */
export function worldPanToView(dx: number, dz: number, yaw: number): { dx: number; dy: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { dx: dx * c - dz * s, dy: dx * s + dz * c };
}

export function minimapToWorld(localX: number, localY: number, size: number, world: number): { x: number; z: number } {
  return {
    x: (localX / size) * world,
    z: (localY / size) * world,
  };
}

export function wheelIntent(deltaX: number, deltaY: number, deltaMode: number, ctrlKey: boolean, metaKey: boolean): 'zoom' | 'pan' {
  if (ctrlKey || metaKey) return 'zoom';
  if (deltaMode !== 0) return 'zoom';
  if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) >= 40) return 'zoom';
  return 'pan';
}
