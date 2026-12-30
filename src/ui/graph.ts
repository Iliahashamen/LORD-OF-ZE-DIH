import { t } from '../i18n';
import type { StatSample } from './timeline';

export function drawStatGraph(root: HTMLElement, samples: StatSample[]): void {
  const canvas = root.querySelector<HTMLCanvasElement>('#stat-graph');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 520;
  const cssH = canvas.clientHeight || 132;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = '#2a1a12';
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.strokeStyle = 'rgba(196,161,90,0.35)';
  ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);

  const pad = { l: 10, r: 10, t: 12, b: 22 };
  const w = cssW - pad.l - pad.r;
  const h = cssH - pad.t - pad.b;
  const data = samples.length ? samples : [{ t: 0, gold: 0, gems: 0, army: 0, kills: 0 }];
  const maxT = Math.max(1, data[data.length - 1].t);
  const series = [
    { key: 'gold' as const, color: '#e0c48a', label: t('hud.gold') },
    { key: 'gems' as const, color: '#b07ad4', label: t('hud.gems') },
    { key: 'army' as const, color: '#3d6cb3', label: t('hud.cap') },
    { key: 'kills' as const, color: '#a33b32', label: t('end.kills') },
  ];

  for (const line of series) {
    const maxV = Math.max(1, ...data.map((s) => s[line.key]));
    ctx.beginPath();
    data.forEach((sample, i) => {
      const x = pad.l + (sample.t / maxT) * w;
      const y = pad.t + h - (sample[line.key] / maxV) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.font = '12px "Lozd Text", serif';
  let lx = pad.l;
  for (const line of series) {
    ctx.fillStyle = line.color;
    ctx.fillRect(lx, cssH - 14, 10, 3);
    ctx.fillStyle = '#e8d6b0';
    ctx.fillText(line.label, lx + 14, cssH - 10);
    lx += ctx.measureText(line.label).width + 28;
  }
}
