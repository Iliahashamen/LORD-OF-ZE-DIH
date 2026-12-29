import { CELL, MAP_CELLS } from '../data/balance';
import type { Match } from '../sim/match';

export function drawMinimap(root: HTMLElement, match: Match): void {
  const canvas = root.querySelector<HTMLCanvasElement>('#minimap');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  ctx.clearRect(0, 0, w, w);
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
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

  const scale = w / (MAP_CELLS * CELL);
  for (const b of match.buildings) {
    if (!b.alive) continue;
    const i = Math.floor(b.z / CELL) * MAP_CELLS + Math.floor(b.x / CELL);
    if (b.team === 1 && !match.fogExplored[i]) continue;
    const size = b.kind === 'townhall' ? 7 : 5;
    ctx.fillStyle = b.team === 0 ? '#4d86ff' : b.team === 1 ? '#d45348' : '#d4b06a';
    ctx.fillRect(b.x * scale - size / 2, b.z * scale - size / 2, size, size);
    ctx.strokeStyle = '#f3e6c8';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x * scale - size / 2, b.z * scale - size / 2, size, size);
  }
  for (const u of match.units) {
    if (!u.alive || (u.team === 1 && !match.visibleToPlayer(u.x, u.z))) continue;
    ctx.fillStyle = u.team === 0 ? '#d6e6ff' : '#ffd0ca';
    ctx.fillRect(u.x * scale - 1, u.z * scale - 1, 3, 3);
  }
  ctx.restore();
}
