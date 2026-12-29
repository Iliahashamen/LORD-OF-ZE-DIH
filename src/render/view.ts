import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CELL, MAP_CELLS, WORLD } from '../data/balance';
import { heightAt, type ValleyMap } from '../data/map';
import type { Match } from '../sim/match';
import type { Settings } from '../save/storage';
import { makePlotMarker, makeSelectRing, makeUnit, teamColor } from './models';
import { bannerArt, billboard, buildingArt, setBillboard, tex, treeArt } from './sprites';

const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, uAmount: { value: 0.42 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAmount; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 p = vUv - 0.5;
      float v = smoothstep(0.95, 0.25, dot(p,p) * 1.6);
      c.rgb *= mix(1.0, v, uAmount);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.06, 0.98, 0.88), 0.18);
      gl_FragColor = c;
    }`,
};

interface Floater { el: HTMLDivElement; x: number; y: number; z: number; life: number; }

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  target = new THREE.Vector3(WORLD * 0.28, 0, WORLD * 0.72);
  yaw = 0.7;
  pitch = 0.92;
  dist = 42;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private sun: THREE.DirectionalLight;
  private water: THREE.Mesh;
  private waterMat: THREE.ShaderMaterial;
  private trees: THREE.Object3D[] = [];
  private units = new Map<number, THREE.Group>();
  private buildings = new Map<number, THREE.Group>();
  private rings = new Map<number, THREE.Mesh>();
  private projectiles = new Map<number, THREE.Mesh>();
  private particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
  private floaters: Floater[] = [];
  private overlay: HTMLDivElement;
  private clock = 0;
  private quality: Settings['quality'] = 'medium';
  private map: ValleyMap | null = null;
  private plotGroup = new THREE.Group();
  private worldRoot = new THREE.Group();
  selected = new Set<number>();

  constructor(canvas: HTMLCanvasElement, overlay: HTMLDivElement) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0xc98458, 1);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 420);
    this.scene.fog = new THREE.FogExp2(0xd7a06a, 0.0075);
    this.sun = new THREE.DirectionalLight(0xffd2a1, 2.4);
    this.sun.position.set(-40, 48, 24);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 180;
    this.sun.shadow.camera.left = -70;
    this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70;
    this.sun.shadow.camera.bottom = -70;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);
    this.scene.add(new THREE.HemisphereLight(0xffe1c2, 0x6a5340, 0.85));
    this.scene.add(new THREE.AmbientLight(0xffe6cc, 0.22));
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x1d5f78) }, uShallow: { value: new THREE.Color(0x6eb7b0) } },
      vertexShader: `
        uniform float uTime; varying vec2 vUv; varying float vWave;
        void main(){
          vUv = uv;
          vec3 p = position;
          float w = sin(p.x * 0.18 + uTime * 1.3) * 0.08 + cos(p.y * 0.22 + uTime) * 0.06;
          p.z += w; vWave = w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uDeep; uniform vec3 uShallow; uniform float uTime;
        varying vec2 vUv; varying float vWave;
        void main(){
          float fres = pow(1.0 - abs(vWave) * 3.0, 2.0);
          vec3 col = mix(uDeep, uShallow, 0.35 + vWave * 2.0);
          float foam = smoothstep(0.42, 0.5, abs(sin(vUv.x * 40.0 + uTime)) * abs(cos(vUv.y * 28.0 - uTime * 0.7)));
          col = mix(col, vec3(0.92, 0.95, 0.93), foam * 0.35);
          col += fres * 0.08;
          gl_FragColor = vec4(col, 0.86);
        }`,
    });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 1.1, WORLD * 1.1, 40, 40), this.waterMat);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(WORLD / 2, 0.42, WORLD / 2);
    this.scene.add(this.plotGroup);
    this.scene.add(this.worldRoot);
    this.resize();
  }

  setQuality(quality: Settings['quality']): void {
    this.quality = quality;
    const cap = quality === 'low' ? 1.25 : quality === 'medium' ? 1.6 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.sun.castShadow = quality !== 'low';
    this.sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.composer = null;
    if (quality !== 'low') this.buildComposer();
    this.resize();
  }

  private buildComposer(): void {
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.canvas.clientWidth, this.canvas.clientHeight), this.quality === 'high' ? 0.28 : 0.16, 0.7, 0.82);
    composer.addPass(this.bloom);
    composer.addPass(new ShaderPass(VignetteShader));
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  loadMap(map: ValleyMap): void {
    this.map = map;
    this.clearWorld();
    this.worldRoot.add(this.makeSky());
    this.worldRoot.add(this.makeTerrain(map));
    this.worldRoot.add(this.water);
    for (const tree of map.trees) {
      const sprite = billboard(treeArt(tree.kind), 3.4 * tree.s);
      sprite.position.set(tree.x, heightAt(map, tree.x, tree.z), tree.z);
      sprite.userData.phase = tree.x * 0.3 + tree.z;
      this.worldRoot.add(sprite);
      this.trees.push(sprite);
    }
    const propLimit = this.quality === 'low' ? 80 : 220;
    map.props.slice(0, propLimit).forEach((prop, i) => {
      const path = prop.kind === 'rock' ? './assets/craftpix/props/rock-1.webp' : prop.kind === 'bush' ? './assets/craftpix/props/bush-m.webp' : './assets/craftpix/props/bush-l.webp';
      const sprite = billboard(path, prop.kind === 'rock' ? 1.3 * prop.s : 1.6 * prop.s);
      sprite.position.set(prop.x, heightAt(map, prop.x, prop.z), prop.z);
      sprite.userData.phase = i;
      this.worldRoot.add(sprite);
      if (prop.kind !== 'rock') this.trees.push(sprite);
    });
    for (let cz = 0; cz < 80; cz++) {
      for (let cx = 0; cx < 80; cx++) {
        if (map.cells[cz * 80 + cx] !== 'bridge') continue;
        if ((cx + cz) % 3 !== 0) continue;
        const x = (cx + 0.5) * 2.4;
        const z = (cz + 0.5) * 2.4;
        const bridge = billboard('./assets/craftpix/props/bridge-v.webp', 3.2);
        bridge.position.set(x, heightAt(map, x, z), z);
        this.worldRoot.add(bridge);
      }
    }
    for (const plot of map.plots) {
      const marker = makePlotMarker();
      marker.position.set(plot.x, heightAt(map, plot.x, plot.z) + 0.08, plot.z);
      marker.userData.plotId = plot.id;
      this.plotGroup.add(marker);
    }
  }

  focusTown(x: number, z: number): void {
    this.target.set(x, 0, z);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
  }

  pan(dx: number, dz: number): void {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    this.target.x = THREE.MathUtils.clamp(this.target.x + dx * c + dz * s, 8, WORLD - 8);
    this.target.z = THREE.MathUtils.clamp(this.target.z + dz * c - dx * s, 8, WORLD - 8);
  }

  zoom(delta: number): void {
    this.dist = THREE.MathUtils.clamp(this.dist + delta, 18, 78);
  }

  screenPoint(x: number, z: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const y = this.map ? heightAt(this.map, x, z) : 0;
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  groundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    if (this.map) hit.y = heightAt(this.map, hit.x, hit.z);
    return { x: hit.x, z: hit.z };
  }

  sync(match: Match, dt: number, alpha: number): void {
    this.clock += dt;
    this.waterMat.uniforms.uTime.value = this.clock;
    const sway = this.quality === 'low' ? 0.02 : 0.05;
    for (const tree of this.trees) {
      tree.rotation.z = Math.sin(this.clock * 1.3 + (tree.userData.phase ?? 0)) * sway;
    }
    for (const cloth of this.scene.getObjectsByProperty('name', 'cloth')) {
      cloth.rotation.y = Math.sin(this.clock * 3 + cloth.id) * 0.25;
    }

    const seenU = new Set<number>();
    for (const u of match.units) {
      if (!u.alive) continue;
      if (u.team !== 0 && !match.visibleToPlayer(u.x, u.z)) continue;
      seenU.add(u.id);
      let g = this.units.get(u.id);
      if (!g) {
        g = makeUnit(u.faction, u.kind, u.team);
        this.units.set(u.id, g);
        this.scene.add(g);
      }
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const y = this.map ? heightAt(this.map, x, z) : 1;
      const moving = Math.hypot(u.x - u.px, u.z - u.pz) > 0.01;
      g.position.set(x, y + (moving ? Math.abs(Math.sin(this.clock * 10 + u.id)) * 0.08 : 0), z);
      g.rotation.y = u.facing;
      g.scale.setScalar(u.kind === 'hero' ? 1.8 : 1.55);
      this.placeRing(u.id, x, y, z, this.selected.has(u.id), teamColor(u.team));
    }
    for (const [id, g] of this.units) {
      if (!seenU.has(id)) {
        this.scene.remove(g);
        this.units.delete(id);
        this.dropRing(id);
      }
    }

    const seenB = new Set<number>();
    for (const b of match.buildings) {
      if (!b.alive) continue;
      if (b.team === 1 && !match.visibleToPlayer(b.x, b.z) && !match.fogExplored[0]) {
        // keep explored enemy buildings faintly? hide if never seen
      }
      if (b.team === 1 && !match.fogExplored[cellIndex(b.x, b.z)]) continue;
      seenB.add(b.id);
      let g = this.buildings.get(b.id);
      if (!g) {
        const faction = b.team === 1 ? match.players[1].faction : match.players[0].faction;
        g = new THREE.Group();
        const art = buildingArt(b.kind, faction, b.level);
        const sprite = billboard(art.path, art.height);
        sprite.name = 'art';
        g.add(sprite);
        if (b.team >= 0) {
          const banner = billboard(bannerArt(b.team), 2.4);
          banner.position.set(1.3, 0, 0.2);
          banner.name = 'banner';
          g.add(banner);
        }
        this.buildings.set(b.id, g);
        this.scene.add(g);
      }
      const factionNow = b.team === 1 ? match.players[1].faction : match.players[0].faction;
      const art = buildingArt(b.kind, factionNow, b.level);
      const sprite = g.getObjectByName('art') as THREE.Sprite | undefined;
      if (sprite) setBillboard(sprite, art.path, art.height * (b.progress < 1 ? 0.55 + b.progress * 0.45 : 1));
      const y = this.map ? heightAt(this.map, b.x, b.z) : 1;
      g.position.set(b.x, y, b.z);
      g.traverse((obj) => {
        if (obj instanceof THREE.Sprite) (obj.material as THREE.SpriteMaterial).opacity = b.progress < 1 ? 0.72 : 1;
      });
      const hurt = b.hp / b.maxHp < 0.55 && b.progress >= 1;
      if (hurt && this.quality !== 'low' && Math.random() < 0.2) this.burst(b.x, y + 1.6, b.z, 0xff6a2a, 1, 0.8);
      this.placeRing(b.id, b.x, y, b.z, this.selected.has(b.id), 0xf0d7a2);
    }
    for (const [id, g] of this.buildings) {
      if (!seenB.has(id)) {
        this.scene.remove(g);
        this.buildings.delete(id);
        this.dropRing(id);
      }
    }

    const seenP = new Set<number>();
    for (const p of match.projectiles) {
      seenP.add(p.id);
      let m = this.projectiles.get(p.id);
      if (!m) {
        m = new THREE.Mesh(new THREE.SphereGeometry(p.kind === 'fire' ? 0.16 : 0.1, 6, 6), new THREE.MeshBasicMaterial({ color: p.kind === 'fire' ? 0xff7a32 : 0xf2e2b0 }));
        this.projectiles.set(p.id, m);
        this.scene.add(m);
      }
      const y = (this.map ? heightAt(this.map, p.x, p.z) : 1) + p.y;
      m.position.set(p.x, y, p.z);
      if (this.quality !== 'low') this.burst(p.x, y, p.z, p.kind === 'fire' ? 0xff8a3a : 0xffe6b0, 1, 0.18);
    }
    for (const [id, m] of this.projectiles) {
      if (!seenP.has(id)) {
        this.scene.remove(m);
        this.projectiles.delete(id);
      }
    }

    this.stepParticles(dt);
    this.stepFloaters(dt);
    this.updateCamera();
  }

  burst(x: number, y: number, z: number, color: number, count: number, life: number): void {
    const n = this.quality === 'low' ? Math.min(2, count) : count;
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 4, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({ mesh, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life });
    }
  }

  floatText(text: string, x: number, z: number, color: string): void {
    const el = document.createElement('div');
    el.className = 'floater';
    el.textContent = text;
    el.style.color = color;
    this.overlay.appendChild(el);
    this.floaters.push({ el, x, y: (this.map ? heightAt(this.map, x, z) : 1) + 2.2, z, life: 1.1 });
  }

  renderMenu(dt: number): void {
    this.clock += dt;
    this.yaw += dt * 0.04;
    this.dist = 58;
    this.pitch = 0.78;
    this.target.set(WORLD * 0.42, 0, WORLD * 0.48);
    this.waterMat.uniforms.uTime.value = this.clock;
    for (const tree of this.trees) tree.rotation.z = Math.sin(this.clock * 1.2 + (tree.userData.phase ?? 0)) * 0.05;
    this.updateCamera();
    this.draw();
  }

  draw(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(): void {
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * this.dist * cp,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * this.dist * cp,
    );
    this.camera.lookAt(this.target.x, 1.2, this.target.z);
    this.sun.position.set(this.target.x - 36, 46, this.target.z + 18);
    this.sun.target.position.copy(this.target);
    this.scene.add(this.sun.target);
  }

  private placeRing(id: number, x: number, y: number, z: number, on: boolean, color: number): void {
    let ring = this.rings.get(id);
    if (!on) {
      if (ring) ring.visible = false;
      return;
    }
    if (!ring) {
      ring = makeSelectRing(color);
      this.rings.set(id, ring);
      this.scene.add(ring);
    }
    ring.visible = true;
    ring.position.set(x, y + 0.08, z);
  }

  private dropRing(id: number): void {
    const ring = this.rings.get(id);
    if (!ring) return;
    this.scene.remove(ring);
    this.rings.delete(id);
  }

  private stepParticles(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy -= 4 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life);
    }
    this.particles = this.particles.filter((p) => {
      if (p.life > 0) return true;
      this.scene.remove(p.mesh);
      return false;
    });
  }

  private stepFloaters(dt: number): void {
    const rect = this.canvas.getBoundingClientRect();
    for (const f of this.floaters) {
      f.life -= dt;
      f.y += dt * 1.4;
      const v = new THREE.Vector3(f.x, f.y, f.z).project(this.camera);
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

  private makeSky(): THREE.Mesh {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {},
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 top = vec3(0.45, 0.62, 0.86);
          vec3 mid = vec3(0.98, 0.72, 0.48);
          vec3 bot = vec3(0.86, 0.52, 0.38);
          vec3 col = mix(bot, mid, smoothstep(-0.05, 0.25, h));
          col = mix(col, top, smoothstep(0.2, 0.85, h));
          float sun = pow(max(0.0, dot(normalize(vP), normalize(vec3(-0.4, 0.35, 0.2)))), 80.0);
          col += vec3(1.0, 0.82, 0.5) * sun;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), mat);
  }

  private makeTerrain(map: ValleyMap): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(WORLD, WORLD, MAP_CELLS - 1, MAP_CELLS - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + WORLD / 2;
      const z = pos.getZ(i) + WORLD / 2;
      const cx = Math.max(0, Math.min(MAP_CELLS - 1, Math.round(x / CELL - 0.5)));
      const cz = Math.max(0, Math.min(MAP_CELLS - 1, Math.round(z / CELL - 0.5)));
      const h = map.height[cz * MAP_CELLS + cx];
      pos.setY(i, h);
      const s = (cz * MAP_CELLS + cx) * 4;
      const grass = map.splat[s];
      const dirt = map.splat[s + 1];
      const rock = map.splat[s + 2];
      const sand = map.splat[s + 3];
      const n = 0.92 + ((cx * 17 + cz * 9) % 7) * 0.012;
      colors[i * 3] = (0.42 * grass + 0.62 * dirt + 0.55 * rock + 0.82 * sand) * n;
      colors[i * 3 + 1] = (0.62 * grass + 0.48 * dirt + 0.52 * rock + 0.72 * sand) * n;
      colors[i * 3 + 2] = (0.28 * grass + 0.26 * dirt + 0.46 * rock + 0.46 * sand) * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, flatShading: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(WORLD / 2, 0, WORLD / 2);
    mesh.receiveShadow = true;
    return mesh;
  }

  private clearWorld(): void {
    for (const g of this.units.values()) this.scene.remove(g);
    for (const g of this.buildings.values()) this.scene.remove(g);
    this.units.clear();
    this.buildings.clear();
    this.trees = [];
    this.plotGroup.clear();
    this.worldRoot.clear();
  }
}

function cellIndex(x: number, z: number): number {
  const cx = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(x / CELL)));
  const cz = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(z / CELL)));
  return cz * MAP_CELLS + cx;
}
