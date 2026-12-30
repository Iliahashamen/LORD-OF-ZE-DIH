export const ZOOM_STEPS = [0.5, 1, 1.5, 2, 3] as const;

export function stepZoom(current: number, direction: 1 | -1): number {
  const index = ZOOM_STEPS.reduce((best, step, i) => Math.abs(step - current) < Math.abs(ZOOM_STEPS[best] - current) ? i : best, 0);
  return ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, index + direction))];
}

export function tweenZoom(zoom: number, goal: number, dt: number): number {
  const next = zoom + (goal - zoom) * Math.min(1, dt * 10);
  return Math.abs(next - goal) < 0.01 ? goal : next;
}

export function snapCamera(value: number): number {
  return Math.round(value);
}
