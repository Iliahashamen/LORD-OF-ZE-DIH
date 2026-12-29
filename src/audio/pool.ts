/** Fixed-size voice slot pool. Audio nodes are attached by the manager. */

export interface PoolSlot<T> {
  index: number;
  busy: boolean;
  payload: T | null;
  startedAt: number;
}

export class VoicePool<T> {
  readonly slots: PoolSlot<T>[];

  constructor(size: number) {
    const n = Math.max(1, Math.floor(size));
    this.slots = Array.from({ length: n }, (_, index) => ({
      index,
      busy: false,
      payload: null,
      startedAt: 0,
    }));
  }

  get activeCount(): number {
    return this.slots.reduce((n, slot) => n + (slot.busy ? 1 : 0), 0);
  }

  acquire(nowMs: number): PoolSlot<T> | null {
    const free = this.slots.find((slot) => !slot.busy);
    if (!free) return null;
    free.busy = true;
    free.startedAt = nowMs;
    return free;
  }

  /** Steal the oldest busy slot so a new sound can start. */
  stealOldest(): PoolSlot<T> | null {
    let oldest: PoolSlot<T> | null = null;
    for (const slot of this.slots) {
      if (!slot.busy) continue;
      if (!oldest || slot.startedAt < oldest.startedAt) oldest = slot;
    }
    return oldest;
  }

  release(slot: PoolSlot<T>): void {
    slot.busy = false;
    slot.payload = null;
    slot.startedAt = 0;
  }
}
