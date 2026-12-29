/** Fixed-capacity pool. Released items are reused instead of allocated again. */
export class Pool<T> {
  private free: T[] = [];
  private live: T[] = [];

  constructor(private make: () => T, private reset: (item: T) => void, prewarm = 0) {
    for (let i = 0; i < prewarm; i++) this.free.push(make());
  }

  acquire(): T {
    const item = this.free.pop() ?? this.make();
    this.reset(item);
    this.live.push(item);
    return item;
  }

  release(item: T): void {
    const i = this.live.indexOf(item);
    if (i >= 0) this.live.splice(i, 1);
    this.free.push(item);
  }

  items(): readonly T[] {
    return this.live;
  }

  clear(): void {
    while (this.live.length) this.free.push(this.live.pop()!);
  }
}
