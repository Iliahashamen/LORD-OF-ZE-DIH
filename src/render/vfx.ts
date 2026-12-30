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

const particleGeo = new THREE.SphereGeometry(0.08, 5, 4);
const arrowGeo = new THREE.CylinderGeometry(0.035, 0.02, 0.7, 5);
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

  burst(x: number, y: number, z: number, color: number, count: number, life: number, grow = 0): void {
    const n = Math.min(count, Math.max(0, this.cap - this.particles.length));
    for (let i = 0; i < n; i++) {
      const mesh = this.alloc(color);
      mesh.position.set(x, y, z);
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
    this.burst(x, y, z, 0xc2b08a, 5, 0.45, 1.8);
  }

  fire(x: number, y: number, z: number): void {
    this.burst(x, y, z, 0xff6a2a, 2, 0.55, 0.6);
    this.burst(x, y + 0.3, z, 0x6a625c, 1, 0.9, 1.4);
  }

  collapse(x: number, y: number, z: number): void {
    this.burst(x, y + 0.6, z, 0xc2a27a, 14, 0.9, 1.2);
    this.burst(x, y + 0.4, z, 0x6a625c, 8, 1.1, 1.6);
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
    const yaw = Math.atan2(tx - x, tz - z);
    const pitch = Math.atan2(peak * Math.cos(t * Math.PI) * Math.PI / Math.max(dist, 1), 1);
    arrow.mesh.rotation.set(-pitch, yaw, 0);
    (arrow.mesh.material as THREE.MeshBasicMaterial).color.set(fire ? 0xff7a32 : 0xf2e2b0);
    const positions = arrow.trail.geometry.attributes.position as THREE.BufferAttribute;
    positions.setXYZ(0, arrow.sx, arrow.sy, arrow.sz);
    positions.setXYZ(1, x, py, z);
    positions.needsUpdate = true;
    (arrow.trail.material as THREE.LineBasicMaterial).color.set(fire ? 0xff9a4a : 0xffe6b0);
    (arrow.trail.material as THREE.LineBasicMaterial).opacity = 0.55;
    void time;
  }

  dropMissingArrows(seen: Set<number>): void {
    for (const [id, arrow] of this.arrows) {
      if (seen.has(id)) continue;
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
      const s = 1 + (1 - k) * p.grow;
      p.mesh.scale.setScalar(s);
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
    (mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
    mesh.scale.setScalar(1);
    mesh.visible = true;
    return mesh;
  }

  private makeArrow(): Arrow {
    const mesh = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xf2e2b0 }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const trail = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.55 }));
    return { mesh, trail, id: 0, sx: 0, sy: 0, sz: 0 };
  }
}
