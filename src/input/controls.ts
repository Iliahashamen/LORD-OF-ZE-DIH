export interface ControlHandlers {
  onSelectClick: (x: number, y: number, additive: boolean) => void;
  onBox: (x0: number, y0: number, x1: number, y1: number, additive: boolean) => void;
  onOrder: (x: number, y: number) => void;
  onPan: (dx: number, dy: number) => void;
  onZoom: (delta: number) => void;
  onKey: (key: string, ctrl: boolean) => void;
}

export class Controls {
  private drag: { x: number; y: number; additive: boolean; moved: boolean } | null = null;
  private keys = new Set<string>();
  private pointer = { x: 0, y: 0 };
  private pinch = 0;
  readonly boxEl: HTMLDivElement;

  constructor(private canvas: HTMLCanvasElement, private handlers: ControlHandlers) {
    this.boxEl = document.createElement('div');
    this.boxEl.className = 'select-box hidden';
    document.body.appendChild(this.boxEl);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    canvas.addEventListener('gesturestart', (e) => this.gestureStart(e), { passive: false });
    canvas.addEventListener('gesturechange', (e) => this.gestureChange(e), { passive: false });
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
  }

  tick(dt: number): void {
    let dx = 0;
    let dy = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    const edge = 18;
    if (this.pointer.x < edge) dx -= 1;
    if (this.pointer.y < edge) dy -= 1;
    if (this.pointer.x > window.innerWidth - edge) dx += 1;
    if (this.pointer.y > window.innerHeight - edge) dy += 1;
    if (dx || dy) this.handlers.onPan(dx * 28 * dt, dy * 28 * dt);
  }

  private down(e: PointerEvent): void {
    this.canvas.setPointerCapture?.(e.pointerId);
    const order = e.button === 2 || e.ctrlKey || e.metaKey;
    if (order) {
      this.handlers.onOrder(e.clientX, e.clientY);
      return;
    }
    if (e.button !== 0) return;
    this.drag = { x: e.clientX, y: e.clientY, additive: e.shiftKey, moved: false };
  }

  private move(e: PointerEvent): void {
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    if (Math.hypot(dx, dy) > 6) this.drag.moved = true;
    if (!this.drag.moved) return;
    const x = Math.min(this.drag.x, e.clientX);
    const y = Math.min(this.drag.y, e.clientY);
    this.boxEl.classList.remove('hidden');
    this.boxEl.style.left = `${x}px`;
    this.boxEl.style.top = `${y}px`;
    this.boxEl.style.width = `${Math.abs(dx)}px`;
    this.boxEl.style.height = `${Math.abs(dy)}px`;
  }

  private up(e: PointerEvent): void {
    if (!this.drag) return;
    this.boxEl.classList.add('hidden');
    if (this.drag.moved) this.handlers.onBox(this.drag.x, this.drag.y, e.clientX, e.clientY, this.drag.additive);
    else this.handlers.onSelectClick(e.clientX, e.clientY, this.drag.additive);
    this.drag = null;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const pinch = e.ctrlKey || e.metaKey;
    const mouseWheel = e.deltaMode !== 0 || (Math.abs(e.deltaX) < 0.5 && Math.abs(e.deltaY) >= 40);
    if (pinch || mouseWheel) this.handlers.onZoom(e.deltaY * 0.04);
    else this.handlers.onPan(e.deltaX * 0.045, e.deltaY * 0.045);
  }

  private gestureStart(e: Event): void {
    e.preventDefault();
    this.pinch = (e as Event & { scale?: number }).scale ?? 1;
  }

  private gestureChange(e: Event): void {
    e.preventDefault();
    const scale = (e as Event & { scale?: number }).scale ?? 1;
    this.handlers.onZoom((this.pinch - scale) * 18);
    this.pinch = scale;
  }

  private key(e: KeyboardEvent, down: boolean): void {
    const key = e.key.toLowerCase();
    if (down) this.keys.add(key);
    else this.keys.delete(key);
    if (!down) return;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
    this.handlers.onKey(key, e.ctrlKey || e.metaKey);
  }
}
