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
  ctx.fillStyle = '#3f5530';
  ctx.fillRect(0, 0, w, w);
  const scale = w / 192;
  for (const b of match.buildings) {
    if (!b.alive) continue;
    if (b.team === 1 && !match.fogExplored[Math.floor(b.z / 2.4) * 80 + Math.floor(b.x / 2.4)]) continue;
    ctx.fillStyle = b.team === 0 ? '#4d86ff' : b.team === 1 ? '#d45348' : '#d4b06a';
    ctx.fillRect(b.x * scale - 2, b.z * scale - 2, 4, 4);
  }
  for (const u of match.units) {
    if (!u.alive || (u.team === 1 && !match.visibleToPlayer(u.x, u.z))) continue;
    ctx.fillStyle = u.team === 0 ? '#9ec0ff' : '#ffb0a8';
    ctx.fillRect(u.x * scale, u.z * scale, 2, 2);
  }
  ctx.restore();
}
