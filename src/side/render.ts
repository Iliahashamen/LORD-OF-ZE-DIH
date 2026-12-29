import { CHUNK, TILE, WORLD_H, WORLD_W, Tile } from './const';
import type { Cam } from './camera';
import type { Fx } from './fx';
import type { Atlas } from './sprites';
import { PAL } from './sprites';
import type { SideMatch } from './sim';

export class SideRenderer {
  chunks: (HTMLCanvasElement | null)[] = [];
  cols = Math.ceil(WORLD_W / CHUNK);
  rows = Math.ceil(WORLD_H / CHUNK);
  sky: HTMLCanvasElement;
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  near: HTMLCanvasElement;
  dirty = true;

  constructor(private atlas: Atlas) {
    this.chunks = Array(this.cols * this.rows).fill(null);
    this.sky = this.paintSky();
    this.far = this.paintMountains('#6a88a0', 90, 0.4);
    this.mid = this.paintForest();
    this.near = this.paintHills();
  }

  invalidate(): void {
    this.dirty = true;
    this.chunks.fill(null);
  }

  draw(ctx: CanvasRenderingContext2D, match: SideMatch, cam: Cam, fx: Fx, viewW: number, viewH: number, selected: Set<number>, hoverPlot: number | null, time: number): void {
    const z = cam.zoom;
    ctx.imageSmoothingEnabled = false;
    const day = 0.5 + 0.5 * Math.sin(time * 0.035);
    this.drawSky(ctx, viewW, viewH, day, cam);
    const horizon = (match.world.surfaceY(Math.floor((cam.x + viewW / z / 2) / TILE)) * TILE - cam.y) * z;
    this.blitParallax(ctx, this.far, cam.x * 0.18, horizon - 150, viewW);
    this.blitParallax(ctx, this.mid, cam.x * 0.34, horizon - 110, viewW);
    this.blitParallax(ctx, this.near, cam.x * 0.52, horizon - 70, viewW);

    const x0 = Math.max(0, Math.floor(cam.x / (CHUNK * TILE)));
    const y0 = Math.max(0, Math.floor(cam.y / (CHUNK * TILE)));
    const x1 = Math.min(this.cols - 1, Math.floor((cam.x + viewW / z) / (CHUNK * TILE)));
    const y1 = Math.min(this.rows - 1, Math.floor((cam.y + viewH / z) / (CHUNK * TILE)));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const chunk = this.chunk(match, cx, cy);
        ctx.drawImage(chunk, Math.round((cx * CHUNK * TILE - cam.x) * z), Math.round((cy * CHUNK * TILE - cam.y) * z), CHUNK * TILE * z, CHUNK * TILE * z);
      }
    }

    this.drawWaterShine(ctx, match, cam, z, time);
    for (const tree of match.world.trees) {
      const img = tree.h > 6 ? this.atlas.props.get('tree')! : this.atlas.props.get('pine')!;
      const sx = (tree.x * TILE - 8 - cam.x) * z;
      const sy = ((tree.y - img.height / TILE) * TILE - cam.y) * z;
      if (sx > -80 && sx < viewW + 80) ctx.drawImage(img, sx, sy, img.width * z, img.height * z);
    }
    for (const d of match.world.decor) {
      const img = this.atlas.props.get(d.kind)!;
      const sx = (d.x * TILE - cam.x) * z;
      const sy = ((d.kind === 'stalag' ? d.y : d.y - 0.4) * TILE - cam.y) * z;
      if (sx > -40 && sx < viewW + 40) ctx.drawImage(img, sx, sy, img.width * z, img.height * z);
    }
    for (const torch of match.world.torches) {
      const img = this.atlas.props.get('torch')!;
      const flicker = 0.7 + 0.3 * Math.sin(time * 9 + torch.x);
      ctx.globalAlpha = flicker;
      ctx.drawImage(img, (torch.x * TILE - cam.x) * z, ((torch.y - 1) * TILE - cam.y) * z, 8 * z, 16 * z);
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255,180,60,${0.08 * flicker})`;
      ctx.beginPath();
      ctx.arc((torch.x * TILE + 4 - cam.x) * z, (torch.y * TILE - cam.y) * z, 18 * z, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const plot of match.world.plots) {
      if (match.buildings.some((b) => b.alive && b.plotId === plot.id)) continue;
      const pulse = 0.55 + 0.45 * Math.sin(time * 4);
      ctx.globalAlpha = hoverPlot === plot.id ? 1 : pulse;
      const img = this.atlas.props.get('plot')!;
      ctx.drawImage(img, (plot.x * TILE - 8 - cam.x) * z, (plot.y * TILE - 6 - cam.y) * z, 32 * z, 8 * z);
      ctx.globalAlpha = 1;
    }

    for (const b of match.buildings) {
      if (!b.alive) continue;
      const faction = b.team === 1 ? match.players[1].faction : match.players[0].faction;
      const stage = b.state === 'scaffolding' ? (b.progress < 0.45 ? 0 : 1) : 2;
      const img = this.atlas.buildings.get(`${faction}:${b.kind}:${stage}`) ?? this.atlas.buildings.get(`humans:${b.kind}:2`)!;
      const sx = (b.x - img.width / 2 - cam.x) * z;
      const sy = (b.y - img.height - cam.y) * z;
      ctx.drawImage(img, sx, sy, img.width * z, img.height * z);
      if (selected.has(b.id)) {
        ctx.strokeStyle = '#f0d27a';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, sy, img.width * z, img.height * z);
      }
      this.hpBar(ctx, sx, sy - 6, img.width * z, b.hp / b.maxHp, b.team === 1 ? PAL.red : PAL.blue);
      if (b.kind === 'mine' && b.level > 0) {
        ctx.fillStyle = PAL.gold;
        ctx.font = `${8 * z}px sans-serif`;
        ctx.fillText(`L${b.level}`, sx, sy - 8);
      }
    }

    for (const u of match.units) {
      if (!u.alive) continue;
      const sheet = this.atlas.units.get(`${u.faction}:${u.kind}`)!;
      const moving = Math.abs(u.vx) > 4 || u.climbing;
      let fi = Math.floor(u.anim) % 2;
      if (u.order === 'build' || (u.order === 'attack' && u.cooldown > 0.15)) fi = 6 + (Math.floor(u.anim) % 2);
      else if (moving) fi = 2 + (Math.floor(u.anim) % 4);
      const img = sheet[fi] ?? sheet[0]!;
      const sx = (u.x - img.width / 2 - cam.x) * z;
      const sy = (u.y - img.height - cam.y) * z;
      ctx.save();
      if (u.facing < 0) {
        ctx.translate(sx + img.width * z, sy);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, img.width * z, img.height * z);
      } else ctx.drawImage(img, sx, sy, img.width * z, img.height * z);
      ctx.restore();
      if (selected.has(u.id)) {
        ctx.strokeStyle = '#f0d27a';
        ctx.strokeRect(sx - 1, sy - 1, img.width * z + 2, img.height * z + 2);
      }
      this.hpBar(ctx, sx, sy - 4, img.width * z, u.hp / u.maxHp, u.team === 0 ? '#6ad46a' : '#e07070');
      if (u.kind === 'hero' && u.stanceCd > 0) {
        ctx.strokeStyle = '#f0d27a';
        ctx.beginPath();
        ctx.arc(sx + img.width * z * 0.5, sy - 10, 7, -Math.PI / 2, -Math.PI / 2 + (1 - u.stanceCd / 4) * Math.PI * 2);
        ctx.stroke();
      }
    }

    for (const s of match.shots) {
      ctx.save();
      ctx.translate((s.x - cam.x) * z, (s.y - cam.y) * z);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      ctx.fillStyle = s.fire ? '#ff8030' : '#e8d8a0';
      ctx.fillRect(0, -1, 8 * z * 0.5, 2);
      ctx.restore();
    }

    for (const p of fx.parts) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect((p.x - cam.x) * z, (p.y - cam.y) * z, p.size * z * 0.6, p.size * z * 0.6);
    }
    ctx.globalAlpha = 1;

    for (const f of match.floaters) {
      ctx.fillStyle = f.color;
      ctx.font = `700 ${Math.round(8 * z)}px 'Lozd Text', serif`;
      ctx.fillText(f.text, (f.x - cam.x) * z, (f.y - cam.y - (1.1 - f.life) * 18) * z);
    }

    const dusk = 1 - day;
    if (dusk > 0.35) {
      ctx.fillStyle = `rgba(20,16,48,${(dusk - 0.35) * 0.45})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    const midX = Math.floor((cam.x + viewW / z / 2) / TILE);
    const midY = Math.floor((cam.y + viewH / z / 2) / TILE);
    if (midY > match.world.surfaceY(midX) + 2) {
      ctx.fillStyle = 'rgba(6, 8, 14, 0.42)';
      ctx.fillRect(0, 0, viewW, viewH);
      for (const torch of match.world.torches) {
        const gx = (torch.x * TILE + 4 - cam.x) * z;
        const gy = (torch.y * TILE - cam.y) * z;
        const glow = ctx.createRadialGradient(gx, gy, 4, gx, gy, 46 * z);
        glow.addColorStop(0, 'rgba(255, 190, 80, 0.28)');
        glow.addColorStop(1, 'rgba(255, 190, 80, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(gx, gy, 46 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawMinimap(ctx: CanvasRenderingContext2D, match: SideMatch, cam: Cam, viewW: number, viewH: number): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#1a2830';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < WORLD_W; x++) {
      const sy = match.world.surfaceY(x);
      ctx.fillStyle = '#3d8c3a';
      ctx.fillRect((x / WORLD_W) * w, (sy / WORLD_H) * h, Math.ceil(w / WORLD_W) + 0.5, 2);
      ctx.fillStyle = '#5a4030';
      ctx.fillRect((x / WORLD_W) * w, ((sy + 2) / WORLD_H) * h, Math.ceil(w / WORLD_W) + 0.5, ((WORLD_H - sy) / WORLD_H) * h);
    }
    ctx.fillStyle = '#2a6cb0';
    ctx.fillRect((114 / WORLD_W) * w, (28 / WORLD_H) * h, (14 / WORLD_W) * w, 8);
    ctx.fillStyle = '#6a5430';
    ctx.fillRect((30 / WORLD_W) * w, (54 / WORLD_H) * h, (180 / WORLD_W) * w, 3);
    for (const b of match.buildings) {
      if (!b.alive) continue;
      ctx.fillStyle = b.team === 0 ? '#4d86ff' : b.team === 1 ? '#d45348' : '#d4b06a';
      ctx.fillRect((b.x / (WORLD_W * TILE)) * w - 1, (b.y / (WORLD_H * TILE)) * h - 1, 3, 3);
    }
    for (const u of match.units) {
      if (!u.alive) continue;
      ctx.fillStyle = u.team === 0 ? '#9ec0ff' : '#ffb0a8';
      ctx.fillRect((u.x / (WORLD_W * TILE)) * w, (u.y / (WORLD_H * TILE)) * h, 2, 2);
    }
    ctx.strokeStyle = '#f0d27a';
    ctx.strokeRect((cam.x / (WORLD_W * TILE)) * w, (cam.y / (WORLD_H * TILE)) * h, (viewW / cam.zoom / (WORLD_W * TILE)) * w, (viewH / cam.zoom / (WORLD_H * TILE)) * h);
  }

  private chunk(match: SideMatch, cx: number, cy: number): HTMLCanvasElement {
    const i = cy * this.cols + cx;
    if (this.chunks[i] && !this.dirty) return this.chunks[i]!;
    const c = document.createElement('canvas');
    c.width = CHUNK * TILE;
    c.height = CHUNK * TILE;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    for (let y = 0; y < CHUNK; y++) {
      for (let x = 0; x < CHUNK; x++) {
        const tx = cx * CHUNK + x;
        const ty = cy * CHUNK + y;
        if (tx >= WORLD_W || ty >= WORLD_H) continue;
        const t = match.world.get(tx, ty);
        if (t === Tile.Air) {
          if (ty > match.world.surfaceY(tx)) {
            const deep = ty > 50;
            g.fillStyle = deep ? '#1c2228' : '#3a2818';
            g.fillRect(x * TILE, y * TILE, TILE, TILE);
            g.fillStyle = deep ? '#2a323c' : '#4a3420';
            g.fillRect(x * TILE + ((tx * 3 + ty) % 5), y * TILE + ((tx + ty * 2) % 6), 3, 2);
            g.fillStyle = 'rgba(0,0,0,0.18)';
            g.fillRect(x * TILE, y * TILE, TILE, 1);
          }
          continue;
        }
        const img = this.atlas.tiles[t];
        if (img) g.drawImage(img, x * TILE, y * TILE);
        if (t === Tile.Grass && match.world.get(tx, ty - 1) === Tile.Air) {
          g.fillStyle = (tx + ty) % 2 ? '#9adf62' : '#6fbf4a';
          g.fillRect(x * TILE + (tx % 5), y * TILE - 2, 2, 3);
        }
        if (t === Tile.Dirt || t === Tile.Stone) {
          g.fillStyle = ((tx * 13 + ty * 7) % 4 === 0) ? 'rgba(255,220,160,0.10)' : 'rgba(0,0,0,0.10)';
          g.fillRect(x * TILE + (tx % 7), y * TILE + (ty % 5) + 4, 2, 2);
        }
      }
    }
    this.chunks[i] = c;
    if (cx === this.cols - 1 && cy === this.rows - 1) this.dirty = false;
    return c;
  }

  private hpBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, pct: number, col: string): void {
    ctx.fillStyle = '#1a1210';
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, pct)), 3);
  }

  private drawSky(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, day: number, cam: Cam): void {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    if (day > 0.45) {
      g.addColorStop(0, PAL.sky0);
      g.addColorStop(0.55, PAL.sky1);
      g.addColorStop(1, PAL.sky2);
    } else {
      g.addColorStop(0, PAL.dusk0);
      g.addColorStop(0.5, '#6a4060');
      g.addColorStop(1, PAL.dusk1);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.fillStyle = day > 0.45 ? '#ffe9a0' : '#e8e0c0';
    const sunX = viewW * (0.2 + day * 0.6) - cam.x * 0.02;
    ctx.beginPath();
    ctx.arc(sunX, 36 + cam.y * 0.02, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  private blitParallax(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, ox: number, y: number, viewW: number): void {
    const x = -((ox) % img.width);
    ctx.drawImage(img, x, y);
    ctx.drawImage(img, x + img.width, y);
    if (x + img.width < viewW) ctx.drawImage(img, x + img.width * 2, y);
  }

  private paintSky(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    return c;
  }

  private paintMountains(col: string, h: number, jag: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 180;
    const g = c.getContext('2d')!;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, 180);
    for (let x = 0; x <= 640; x += 8) {
      const y = 180 - h - Math.sin(x * 0.02) * 30 - Math.sin(x * 0.07) * 18 * jag;
      g.lineTo(x, y);
    }
    g.lineTo(640, 180);
    g.fill();
    return c;
  }

  private paintForest(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = '#2d5a30';
    for (let x = 0; x < 640; x += 14) {
      const h = 40 + ((x * 13) % 28);
      g.fillRect(x + 5, 160 - h, 4, h);
      g.beginPath();
      g.moveTo(x, 160 - h + 10);
      g.lineTo(x + 7, 160 - h - 16);
      g.lineTo(x + 14, 160 - h + 10);
      g.fill();
    }
    return c;
  }

  private paintHills(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 120;
    const g = c.getContext('2d')!;
    g.fillStyle = '#3a6a38';
    g.beginPath();
    g.moveTo(0, 120);
    for (let x = 0; x <= 640; x += 6) g.lineTo(x, 70 - Math.sin(x * 0.03) * 16);
    g.lineTo(640, 120);
    g.fill();
    return c;
  }

  private drawWaterShine(ctx: CanvasRenderingContext2D, match: SideMatch, cam: Cam, z: number, time: number): void {
    ctx.fillStyle = `rgba(180,220,255,${0.18 + 0.1 * Math.sin(time * 3)})`;
    for (let x = 114; x <= 126; x++) {
      const y = match.world.surfaceY(x) - 4;
      ctx.fillRect((x * TILE - cam.x) * z, (y * TILE - cam.y + Math.sin(time * 4 + x) * 1.5) * z, TILE * z, 2);
    }
  }
}
