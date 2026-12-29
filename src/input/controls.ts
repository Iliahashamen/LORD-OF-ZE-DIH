import { DRAG_THRESHOLD, EDGE_MARGIN, PAN_SPEED, applyInertia, edgeScroll, pastDragThreshold, wheelIntent } from './camera';

export interface ControlHandlers {
  onSelectClick: (x: number, y: number, additive: boolean) => void;
  onBox: (x0: number, y0: number, x1: number, y1: number, additive: boolean) => void;
  onOrder: (x: number, y: number) => void;
  onPan: (dx: number, dy: number) => void;
  onZoom: (delta: number, x: number, y: number) => void;
  onKey: (key: string, ctrl: boolean) => void;
}

type DragMode = 'select' | 'pan' | 'order';

export class Controls {
  private drag: { mode: DragMode; x: number; y: number; lastX: number; lastY: number; additive: boolean; moved: boolean } | null = null;
  private keys = new Set<string>();
  private pointer = { x: 0, y: 0, inside: false };
  private pinch = 0;
  private velocity = { x: 0, y: 0 };
  readonly boxEl: HTMLDivElement;

  constructor(private canvas: HTMLCanvasElement, private handlers: ControlHandlers) {
    this.boxEl = document.createElement('div');
    this.boxEl.className = 'select-box hidden';
    document.body.appendChild(this.boxEl);
    canvas.tabIndex = 0;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    document.addEventListener('pointerleave', () => { this.pointer.inside = false; });
    window.addEventListener('blur', () => { this.pointer.inside = false; this.keys.clear(); });
    window.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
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
    const edge = edgeScroll(this.pointer.x, this.pointer.y, window.innerWidth, window.innerHeight, this.pointer.inside);
    dx += edge.dx;
    dy += edge.dy;
    if (dx || dy) {
      this.velocity.x += dx * PAN_SPEED * dt;
      this.velocity.y += dy * PAN_SPEED * dt;
    }
    if (this.velocity.x || this.velocity.y) {
      this.handlers.onPan(this.velocity.x, this.velocity.y);
      const next = applyInertia(this.velocity, dt);
      this.velocity = next;
      if (Math.hypot(this.velocity.x, this.velocity.y) < 0.02) this.velocity = { x: 0, y: 0 };
    }
    void EDGE_MARGIN;
    void DRAG_THRESHOLD;
  }

  private down(e: PointerEvent): void {
    this.canvas.focus();
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointer = { x: e.clientX, y: e.clientY, inside: true };
    const spacePan = e.button === 0 && this.keys.has(' ');
    if (e.button === 1 || spacePan) {
      e.preventDefault();
      this.drag = { mode: 'pan', x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, additive: false, moved: false };
      return;
    }
    if (e.button === 2 || e.ctrlKey || e.metaKey) {
      this.drag = { mode: 'order', x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, additive: false, moved: false };
      return;
    }
    if (e.button !== 0) return;
    this.drag = { mode: 'select', x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, additive: e.shiftKey, moved: false };
  }

  private move(e: PointerEvent): void {
    this.pointer = { x: e.clientX, y: e.clientY, inside: true };
    if (!this.drag) return;
    if (pastDragThreshold(this.drag.x, this.drag.y, e.clientX, e.clientY)) this.drag.moved = true;
    if (this.drag.mode === 'order' && this.drag.moved) this.drag.mode = 'pan';
    if (this.drag.mode === 'pan') {
      const dx = e.clientX - this.drag.lastX;
      const dy = e.clientY - this.drag.lastY;
      this.handlers.onPan(-dx * 0.08, -dy * 0.08);
      this.velocity = { x: -dx * 0.35, y: -dy * 0.35 };
      this.drag.lastX = e.clientX;
      this.drag.lastY = e.clientY;
      return;
    }
    if (this.drag.mode !== 'select' || !this.drag.moved) return;
    const x = Math.min(this.drag.x, e.clientX);
    const y = Math.min(this.drag.y, e.clientY);
    this.boxEl.classList.remove('hidden');
    this.boxEl.style.left = `${x}px`;
    this.boxEl.style.top = `${y}px`;
    this.boxEl.style.width = `${Math.abs(e.clientX - this.drag.x)}px`;
    this.boxEl.style.height = `${Math.abs(e.clientY - this.drag.y)}px`;
  }

  private up(e: PointerEvent): void {
    if (!this.drag) return;
    this.boxEl.classList.add('hidden');
    if (this.drag.mode === 'select') {
      if (this.drag.moved) this.handlers.onBox(this.drag.x, this.drag.y, e.clientX, e.clientY, this.drag.additive);
      else this.handlers.onSelectClick(e.clientX, e.clientY, this.drag.additive);
    } else if (this.drag.mode === 'order' && !this.drag.moved) {
      this.handlers.onOrder(e.clientX, e.clientY);
    }
    this.drag = null;
  }

  private wheel(e: WheelEvent): void {
    if (this.isUiTarget(e.target)) return;
    e.preventDefault();
    this.pointer = { x: e.clientX, y: e.clientY, inside: true };
    if (wheelIntent(e.deltaX, e.deltaY, e.deltaMode, e.ctrlKey, e.metaKey) === 'zoom') {
      this.handlers.onZoom(e.deltaY * 0.04, e.clientX, e.clientY);
    } else {
      this.handlers.onPan(e.deltaX * 0.045, e.deltaY * 0.045);
    }
  }

  private gestureStart(e: Event): void {
    e.preventDefault();
    this.pinch = (e as Event & { scale?: number }).scale ?? 1;
  }

  private gestureChange(e: Event): void {
    e.preventDefault();
    const scale = (e as Event & { scale?: number }).scale ?? 1;
    const point = e as Event & { clientX?: number; clientY?: number };
    this.handlers.onZoom((this.pinch - scale) * 18, point.clientX ?? this.pointer.x, point.clientY ?? this.pointer.y);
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

  private isUiTarget(target: EventTarget | null): boolean {
    return target instanceof Element && !!target.closest('#ui button, #ui input, #ui textarea, #ui .hud-card, #ui .modal, #ui .menu-card, #ui .minimap, #ui .minimap-wrap, #ui .build-ring');
  }
}
