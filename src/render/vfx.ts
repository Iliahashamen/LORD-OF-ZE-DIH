import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  grow: number;
}

interface Floater {
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  life: number;
}

interface Arrow {
  mesh: THREE.Mesh;
  trail: THREE.Line;
  id: number;
  sx: number;
  sy: number;
  sz: number;
}

const particleGeo = new THREE.SphereGeometry(0.16, 5, 4);
const pillarGeo = new THREE.CylinderGeometry(0.28, 0.62, 5.4, 7);
const arrowGeo = new THREE.CylinderGeometry(0.045, 0.025, 0.85, 5);
arrowGeo.rotateX(Math.PI / 2);

export class VfxPool {
  private particles: Particle[] = [];
  private free: THREE.Mesh[] = [];
  private floaters: Floater[] = [];
  private arrows = new Map<number, Arrow>();
  private freeArrows: Arrow[] = [];
  private cap: number;
  private scene: THREE.Scene;
  private overlay: HTMLDivElement;
  rallyFlags: THREE.Group[] = [];

  constructor(scene: THREE.Scene, overlay: HTMLDivElement, cap: number) {
    this.scene = scene;
    this.overlay = overlay;
    this.cap = cap;
  }

  setCap(cap: number): void {
    this.cap = cap;
  }

  burst(x: number, y: number, z: number, color: number, count: number, life: number, grow = 0, size = 1): void {
    const n = Math.min(count, Math.max(0, this.cap - this.particles.length));
    for (let i = 0; i < n; i++) {
      const mesh = this.alloc(color);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(size);
      mesh.userData.baseScale = size;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 1.1 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 3.2,
        life,
        maxLife: life,
        grow,
      });
    }
  }

  dust(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0xb08958, 7, 0.95, 2.0, 3.1);
  }

  fire(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0xff6a2a, 4, 0.55, 1.1);
    this.burst(x, y + 0.35, z, 0x6a625c, 2, 1.05, 2.0);
  }

  smoke(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0x6a6258, 4, 1.45, 2.2, 3.4);
    this.burst(x + 0.25, y + 0.35, z, 0x8d8478, 3, 1.15, 1.8, 2.8);
  }

  blood(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0x8e1d1d, 5, 0.42, 0.4);
    this.burst(x, y + 0.15, z, 0x5a1010, 3, 0.55, 0.2);
  }

  explosion(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0xff8a32, 8, 0.38, 1.4);
    this.burst(x, y + 0.2, z, 0xffe08a, 4, 0.28, 0.8);
    this.burst(x, y + 0.1, z, 0x6d6256, 6, 0.55, 0.3);
    this.smoke(x, y + 0.4, z);
    this.dust(x, y, z);
  }

  summon(x: number, y: number, z: number): void {
    this.burst(x, y + 1.2, z, 0xff6a22, 16, 1.45, 1.6);
    this.burst(x, y + 2.4, z, 0xffd27a, 10, 1.15, 1.2);
    this.burst(x, y + 0.4, z, 0x6a625c, 8, 1.5, 2.0);
    for (let i = 0; i < 5; i++) {
      const mesh = this.free.pop() ?? new THREE.Mesh(pillarGeo, new THREE.MeshBasicMaterial({ color: 0xff7a32, transparent: true, opacity: 0.9, depthWrite: false }));
      mesh.geometry = pillarGeo;
      const fire = i % 2 === 0;
      (mesh.material as THREE.MeshBasicMaterial).color.set(fire ? 0xff6a22 : 0x6d6258);
      (mesh.material as THREE.MeshBasicMaterial).opacity = fire ? 0.82 : 0.95;
      const a = (i / 5) * Math.PI * 2;
      mesh.position.set(x + Math.cos(a) * 0.45, y + 2.4, z + Math.sin(a) * 0.45);
      mesh.scale.set(fire ? 0.7 : 1, 0.35 + i * 0.08, fire ? 0.7 : 1);
      mesh.userData.keepScale = true;
      mesh.userData.pillar = true;
      mesh.visible = true;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * 0.15,
        vy: 2.6,
        vz: Math.sin(a) * 0.15,
        life: 1.85,
        maxLife: 1.85,
        grow: 0.2,
      });
    }
  }

  collapse(x: number, y: number, z: number): void {
    this.burst(x, y + 0.6, z, 0xc2a27a, 14, 0.9, 1.2);
    this.burst(x, y + 0.4, z, 0x6a625c, 10, 1.2, 1.8);
    this.burst(x, y + 0.3, z, 0x8e1d1d, 4, 0.5, 0.3);
  }

  sparkle(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0xd7a6ff, 8, 0.7, 0.4);
  }

  levelGlow(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0xffe08a, 14, 0.8, 0.8);
  }

  floatText(text: string, x: number, y: number, z: number, color: string): void {
    const el = document.createElement('div');
    el.className = 'floater';
    el.textContent = text;
    el.style.color = color;
    this.overlay.appendChild(el);
    this.floaters.push({ el, x, y, z, life: 1.15 });
  }

  syncArrow(id: number, x: number, y: number, z: number, tx: number, tz: number, fire: boolean, time: number): void {
    let arrow = this.arrows.get(id);
    if (!arrow) {
      arrow = this.freeArrows.pop() ?? this.makeArrow();
      arrow.id = id;
      arrow.sx = x;
      arrow.sy = y;
      arrow.sz = z;
      this.arrows.set(id, arrow);
      this.scene.add(arrow.mesh);
      this.scene.add(arrow.trail);
    }
    const dx = tx - arrow.sx;
    const dz = tz - arrow.sz;
    const dist = Math.hypot(dx, dz) || 1;
    const traveled = Math.hypot(x - arrow.sx, z - arrow.sz);
    const t = Math.min(1, traveled / dist);
    const peak = Math.min(4.2, 1.2 + dist * 0.18);
    const arc = Math.sin(t * Math.PI) * peak;
    const py = y + arc;
    arrow.mesh.position.set(x, py, z);
    arrow.mesh.scale.set(fire ? 1.35 : 1.15, fire ? 1.35 : 1.15, fire ? 1.8 : 1.45);
    const yaw = Math.atan2(tx - x, tz - z);
    const pitch = Math.atan2(peak * Math.cos(t * Math.PI) * Math.PI / Math.max(dist, 1), 1);
    arrow.mesh.rotation.set(-pitch, yaw, 0);
    (arrow.mesh.material as THREE.MeshBasicMaterial).color.set(fire ? 0xff7a32 : 0xf7f1de);
    const positions = arrow.trail.geometry.attributes.position as THREE.BufferAttribute;
    positions.setXYZ(0, arrow.sx, arrow.sy, arrow.sz);
    positions.setXYZ(1, x, py, z);
    positions.needsUpdate = true;
    (arrow.trail.material as THREE.LineBasicMaterial).color.set(fire ? 0xff9a4a : 0xffffff);
    (arrow.trail.material as THREE.LineBasicMaterial).opacity = fire ? 0.9 : 0.82;
    arrow.mesh.userData.fire = fire;
    arrow.mesh.userData.hx = x;
    arrow.mesh.userData.hy = py;
    arrow.mesh.userData.hz = z;
    void time;
  }

  dropMissingArrows(seen: Set<number>): void {
    for (const [id, arrow] of this.arrows) {
      if (seen.has(id)) continue;
      if (arrow.mesh.userData.fire) {
        this.explosion(arrow.mesh.userData.hx ?? arrow.mesh.position.x, arrow.mesh.userData.hy ?? arrow.mesh.position.y, arrow.mesh.userData.hz ?? arrow.mesh.position.z);
      }
      this.scene.remove(arrow.mesh);
      this.scene.remove(arrow.trail);
      this.arrows.delete(id);
      this.freeArrows.push(arrow);
    }
  }

  step(dt: number, camera: THREE.Camera, canvas: HTMLCanvasElement): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy -= 4.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const k = Math.max(0, p.life / p.maxLife);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = k;
      if (!p.mesh.userData.keepScale) {
        const base = (p.mesh.userData.baseScale as number | undefined) ?? 1;
        const s = base * (1 + (1 - k) * p.grow);
        p.mesh.scale.setScalar(s);
      } else if (p.mesh.userData.pillar) {
        p.mesh.scale.y = Math.min(1.35, p.mesh.scale.y + dt * 1.8);
        p.mesh.position.y += dt * 1.1;
      } else {
        p.mesh.scale.y += dt * 1.6;
      }
    }
    this.particles = this.particles.filter((p) => {
      if (p.life > 0) return true;
      this.scene.remove(p.mesh);
      this.free.push(p.mesh);
      return false;
    });

    const rect = canvas.getBoundingClientRect();
    for (const f of this.floaters) {
      f.life -= dt;
      f.y += dt * 1.5;
      const v = new THREE.Vector3(f.x, f.y, f.z).project(camera);
      f.el.style.left = `${(v.x * 0.5 + 0.5) * rect.width}px`;
      f.el.style.top = `${(-v.y * 0.5 + 0.5) * rect.height}px`;
      f.el.style.opacity = String(Math.max(0, f.life));
    }
    this.floaters = this.floaters.filter((f) => {
      if (f.life > 0) return true;
      f.el.remove();
      return false;
    });
  }

  private alloc(color: number): THREE.Mesh {
    const mesh = this.free.pop() ?? new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    mesh.geometry = particleGeo;
    (mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
    mesh.scale.setScalar(1);
    mesh.userData.keepScale = false;
    mesh.userData.pillar = false;
    mesh.visible = true;
    return mesh;
  }

  private makeArrow(): Arrow {
    const mesh = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xf2e2b0 }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const trail = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    return { mesh, trail, id: 0, sx: 0, sy: 0, sz: 0 };
  }
}
