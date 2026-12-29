export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dust' | 'spark' | 'blood' | 'fire' | 'smoke' | 'coin' | 'leaf' | 'bird';
}

export class Fx {
  parts: Particle[] = [];
  shake = 0;

  burst(x: number, y: number, color: string, n: number, kind: Particle['kind'], spd = 40): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = spd * (0.3 + Math.random());
      this.parts.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 20,
        life: 0.35 + Math.random() * 0.4,
        max: 0.7,
        size: kind === 'coin' ? 3 : 2,
        color,
        kind,
      });
    }
    if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420);
  }

  ambient(camX: number, camY: number, viewW: number, viewH: number, dt: number): void {
    if (Math.random() < 0.4) {
      this.parts.push({
        x: camX + Math.random() * viewW,
        y: camY + Math.random() * viewH * 0.45,
        vx: -12 - Math.random() * 10,
        vy: 8 + Math.random() * 10,
        life: 2.4,
        max: 2.4,
        size: 2,
        color: Math.random() < 0.5 ? '#c47838' : '#6a9a38',
        kind: 'leaf',
      });
    }
    if (Math.random() < 0.04) {
      this.parts.push({
        x: camX - 10,
        y: camY + 20 + Math.random() * 50,
        vx: 28 + Math.random() * 16,
        vy: Math.sin(performance.now() / 200) * 6,
        life: 8,
        max: 8,
        size: 2,
        color: '#2a2420',
        kind: 'bird',
      });
    }
    void dt;
  }

  tick(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 8);
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'dust' || p.kind === 'spark' || p.kind === 'blood' || p.kind === 'coin') p.vy += 80 * dt;
      if (p.kind === 'fire' || p.kind === 'smoke') p.vy -= 18 * dt;
      if (p.kind === 'leaf') p.vx += Math.sin(p.y * 0.1) * 8 * dt;
      if (p.kind === 'bird') p.vy = Math.sin(p.x * 0.05) * 10;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
  }
}
