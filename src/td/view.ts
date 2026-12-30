export interface PlayfieldView {
  scale: number;
  x: number;
  y: number;
}

export function fitPlayfield(mapW: number, mapH: number, viewW: number, viewH: number, dpr = 1, insetTop = 0, insetBottom = 0): PlayfieldView {
  const innerH = Math.max(1, viewH - insetTop - insetBottom);
  const fit = Math.min(viewW / Math.max(1, mapW), innerH / Math.max(1, mapH));
  const device = fit * Math.max(1, dpr);
  const scale = device >= 1 ? Math.max(1 / Math.max(1, dpr), Math.floor(device) / Math.max(1, dpr)) : fit;
  const used = scale * mapW <= viewW + 0.01 && scale * mapH <= innerH + 0.01 ? scale : fit;
  return {
    scale: used,
    x: Math.round((viewW - mapW * used) / 2),
    y: Math.round(insetTop + (innerH - mapH * used) / 2),
  };
}

export function viewPoint(view: PlayfieldView, x: number, y: number): { x: number; y: number } {
  return { x: (x - view.x) / view.scale, y: (y - view.y) / view.scale };
}
