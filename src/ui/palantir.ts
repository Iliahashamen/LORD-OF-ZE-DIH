const images = new Map<string, HTMLImageElement>();

function art(src: string): HTMLImageElement | null {
  if (!src) return null;
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    images.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : img;
}

export function drawPalantir(root: HTMLElement, time = performance.now()): void {
  const canvas = root.querySelector<HTMLCanvasElement>('#palantir');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const css = canvas.clientWidth || 92;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(css * dpr);
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  const w = canvas.width;
  const t = time / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, w);
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, w / 2, w / 2 - 1, 0, Math.PI * 2);
  ctx.clip();

  const glow = ctx.createRadialGradient(w * 0.5, w * 0.42, w * 0.08, w * 0.5, w * 0.5, w * 0.52);
  glow.addColorStop(0, '#4a3424');
  glow.addColorStop(0.55, '#241810');
  glow.addColorStop(1, '#0e0a08');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, w);

  const src = canvas.dataset.art ?? '';
  const img = art(src);
  const bob = Math.sin(t * 2.1) * w * 0.012;
  if (img && img.complete && img.naturalWidth) {
    const size = w * 0.86;
    ctx.drawImage(img, (w - size) / 2, (hPad(w, size) + bob), size, size);
  } else {
    ctx.fillStyle = '#c4a15a';
    ctx.beginPath();
    ctx.arc(w / 2, w / 2 + bob, w * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  const blink = (Math.sin(t * 0.7) + 1) * 0.5;
  if (blink > 0.96) {
    ctx.fillStyle = 'rgba(18, 12, 8, 0.55)';
    ctx.fillRect(w * 0.28, w * 0.38, w * 0.44, w * 0.06);
  }

  ctx.strokeStyle = `rgba(224, 196, 138, ${0.18 + Math.sin(t * 1.6) * 0.08})`;
  ctx.lineWidth = w * 0.03;
  ctx.beginPath();
  ctx.arc(w / 2, w / 2, w * 0.42, t, t + Math.PI * 1.2);
  ctx.stroke();
  ctx.restore();
}

function hPad(w: number, size: number): number {
  return (w - size) / 2 + w * 0.02;
}
