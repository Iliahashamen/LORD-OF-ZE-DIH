/** Uniform hash for neighbor and target queries. Cell size is in world units. */
export class SpatialHash<T extends { x: number; z: number }> {
  private buckets = new Map<number, T[]>();

  constructor(private cell = 6) {}

  clear(): void {
    this.buckets.clear();
  }

  insert(item: T): void {
    const key = this.key(item.x, item.z);
    const bucket = this.buckets.get(key);
    if (bucket) bucket.push(item);
    else this.buckets.set(key, [item]);
  }

  query(x: number, z: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const r = Math.ceil(radius / this.cell);
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    const r2 = radius * radius;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const bucket = this.buckets.get(this.pack(cx + dx, cz + dz));
        if (!bucket) continue;
        for (const item of bucket) {
          const ddx = item.x - x;
          const ddz = item.z - z;
          if (ddx * ddx + ddz * ddz <= r2) out.push(item);
        }
      }
    }
    return out;
  }

  private key(x: number, z: number): number {
    return this.pack(Math.floor(x / this.cell), Math.floor(z / this.cell));
  }

  private pack(cx: number, cz: number): number {
    return ((cx + 512) << 10) | (cz + 512);
  }
}
