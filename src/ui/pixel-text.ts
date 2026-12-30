const NATIVE = 11;
const FILL = [247, 241, 223] as const;
const SHADE = [26, 48, 72] as const;

function pixelRatio(): number {
  return Math.max(1, Math.round(window.devicePixelRatio || 1));
}

function snap(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 140) {
      data[i + 3] = 0;
      continue;
    }
    data[i + 3] = 255;
    const lum = data[i] + data[i + 1] + data[i + 2];
    const tone = lum > 420 ? FILL : SHADE;
    data[i] = tone[0];
    data[i + 1] = tone[1];
    data[i + 2] = tone[2];
  }
  ctx.putImageData(img, 0, 0);
}

function paintTitle(el: HTMLElement): void {
  const text = [...el.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? '')
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return;
  if (!document.fonts.check(`${NATIVE}px "Lozd Display"`)) {
    void document.fonts.ready.then(() => paintTitle(el));
    return;
  }
  const size = Math.round(parseFloat(getComputedStyle(el).fontSize));
  const scale = Math.max(1, Math.round(size / NATIVE));
  const dpr = pixelRatio();
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return;
  probe.font = `${NATIVE}px "Lozd Display"`;
  const cssW = Math.ceil(probe.measureText(text).width) + 2;
  const cssH = NATIVE + 2;
  const src = document.createElement('canvas');
  src.width = cssW * dpr;
  src.height = cssH * dpr;
  const sctx = src.getContext('2d');
  if (!sctx) return;
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.font = `${NATIVE}px "Lozd Display"`;
  sctx.textBaseline = 'top';
  sctx.fillStyle = '#1a3048';
  sctx.fillText(text, 1, 1);
  sctx.fillStyle = '#f7f1df';
  sctx.fillText(text, 0, 0);
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  snap(sctx, src);

  let canvas = el.querySelector<HTMLCanvasElement>(':scope > canvas.pixel-label');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'pixel-label';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
  }
  canvas.width = src.width * scale;
  canvas.height = src.height * scale;
  canvas.style.width = `${cssW * scale}px`;
  canvas.style.height = `${cssH * scale}px`;
  el.style.minWidth = `${cssW * scale}px`;
  el.style.minHeight = `${cssH * scale}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  el.classList.add('pixel-title');
}

export function paintPixelTitles(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.title, .result-word').forEach((el) => paintTitle(el));
}
