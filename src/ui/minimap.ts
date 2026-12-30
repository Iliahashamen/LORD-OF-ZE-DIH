import { CELL, MAP_CELLS, WORLD } from '../data/balance';
import type { Match } from '../sim/match';

interface CameraView {
  x: number;
  z: number;
  dist: number;
  yaw?: number;
}

export function drawMinimap(root: HTMLElement, match: Match): void {
  const canvas = root.querySelector<HTMLCanvasElement>('#minimap');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const css = canvas.clientWidth || 220;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(css * dpr);
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  const w = canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, w);
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, w / 2, w / 2 - 1, 0, Math.PI * 2);
  ctx.clip();

  const cell = w / MAP_CELLS;
  for (let cz = 0; cz < MAP_CELLS; cz++) {
    for (let cx = 0; cx < MAP_CELLS; cx++) {
      const i = cz * MAP_CELLS + cx;
      if (match.fogVisible[i]) ctx.fillStyle = '#6f8a45';
      else if (match.fogExplored[i]) ctx.fillStyle = '#3d4f2c';
      else ctx.fillStyle = '#1a1610';
      ctx.fillRect(cx * cell, cz * cell, cell + 0.4, cell + 0.4);
    }
  }

  const scale = w / WORLD;
  for (const b of match.buildings) {
    if (!b.alive) continue;
    const i = Math.floor(b.z / CELL) * MAP_CELLS + Math.floor(b.x / CELL);
    if (b.team === 1 && !match.fogExplored[i]) continue;
    const size = (b.kind === 'townhall' ? 8 : 5) * dpr;
    ctx.fillStyle = b.team === 0 ? '#4d86ff' : b.team === 1 ? '#d45348' : '#d4b06a';
    ctx.beginPath();
    ctx.arc(b.x * scale, b.z * scale, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const u of match.units) {
    if (!u.alive || (u.team === 1 && !match.visibleToPlayer(u.x, u.z))) continue;
    ctx.fillStyle = u.team === 0 ? '#d6e6ff' : '#ffd0ca';
    ctx.beginPath();
    ctx.arc(u.x * scale, u.z * scale, 2.1 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCameraTrapezoid(ctx, w, scale);
  ctx.restore();
}

function drawCameraTrapezoid(ctx: CanvasRenderingContext2D, w: number, scale: number): void {
  const cam = (window as unknown as { __lozdCamera?: () => CameraView }).__lozdCamera?.();
  if (!cam) return;
  const yaw = cam.yaw ?? 0.7;
  const halfW = cam.dist * 0.42;
  const near = cam.dist * 0.22;
  const far = cam.dist * 0.58;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const corners = [
    local(-halfW * 0.72, far),
    local(halfW * 0.72, far),
    local(halfW, -near),
    local(-halfW, -near),
  ];
  ctx.beginPath();
  corners.forEach((pt, i) => {
    const x = pt.x * scale;
    const z = pt.z * scale;
    if (i === 0) ctx.moveTo(x, z);
    else ctx.lineTo(x, z);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(224, 196, 138, 0.92)';
  ctx.lineWidth = Math.max(1.5, w / 140);
  ctx.stroke();

  function local(lx: number, lz: number): { x: number; z: number } {
    return {
      x: cam!.x + lx * c - lz * s,
      z: cam!.z + lx * s + lz * c,
    };
  }
  void w;
}
