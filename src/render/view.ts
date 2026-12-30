import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { WORLD } from '../data/balance';
import { heightAt, type ValleyMap } from '../data/map';
import type { Match } from '../sim/match';
import type { Settings } from '../save/storage';
import { makePlotMarker, makeScaffold, teamColor } from './models';
import { exposeQualityApi, QUALITY_PRESETS, QualityController, type QualityLevel } from './quality';
import { bannerArt, billboard, buildingArt, preloadArt, setBillboard, textureReady } from './sprites';
import { FogShroud, fogState } from './fog';
import { buildWorld, swayInstances, syncTrees, tickAmbient, type WorldBuild } from './terrain';
import { UnitRenderer } from './units';
import { VfxPool } from './vfx';

const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, uAmount: { value: 0.38 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAmount; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 p = vUv - 0.5;
      float v = smoothstep(0.95, 0.25, dot(p,p) * 1.6);
      c.rgb *= mix(1.0, v, uAmount);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.06, 0.98, 0.88), 0.16);
      gl_FragColor = c;
    }`,
};

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  target = new THREE.Vector3(WORLD * 0.28, 0, WORLD * 0.72);
  yaw = 0.7;
  pitch = 0.78;
  dist = 36;
  selected = new Set<number>();

  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private sun: THREE.DirectionalLight;
  private waterMat: THREE.ShaderMaterial | null = null;
  private buildings = new Map<number, THREE.Group>();
  private rings = new Map<number, THREE.Mesh>();
  private overlay: HTMLDivElement;
  private clock = 0;
  private quality: Settings['quality'] = 'medium';
  private qualityCtl = new QualityController();
  private map: ValleyMap | null = null;
  private plotGroup = new THREE.Group();
  private worldRoot = new THREE.Group();
  private world: WorldBuild | null = null;
  private units: UnitRenderer;
  private vfx: VfxPool;
  private lastMatch: Match | null = null;
  private hoverBuilding: number | null = null;
  private collapsing = new Set<number>();
  private lastMenuDraw = 0;
  private worldBooted = false;
  private pendingWorld: Promise<void> = Promise.resolve();
  private baking = false;
  private fog: FogShroud | null = null;
  private seenHeroes = new Set<number>();
  private summonsPrimed = false;
  private seenLevels = new Map<number, number>();
  private burstShots = new Set<number>();

  constructor(canvas: HTMLCanvasElement, overlay: HTMLDivElement) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0xc98458, 1);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 460);
    this.scene.fog = new THREE.FogExp2(0xe0a56a, 0.0064);
    this.sun = new THREE.DirectionalLight(0xffc98a, 2.7);
    this.sun.position.set(-40, 48, 24);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 180;
    this.sun.shadow.camera.left = -70;
    this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70;
    this.sun.shadow.camera.bottom = -70;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(new THREE.HemisphereLight(0xffe1c2, 0x5d6a48, 0.9));
    this.scene.add(new THREE.AmbientLight(0xffe6cc, 0.2));
    this.scene.add(this.plotGroup);
    this.scene.add(this.worldRoot);
    this.units = new UnitRenderer(this.scene, overlay);
    this.vfx = new VfxPool(this.scene, overlay, 140);
    preloadArt();
    this.canvas.addEventListener('pointermove', (ev) => this.onHover(ev));
    (window as unknown as { lozdView?: View }).lozdView = this;
    exposeQualityApi({
      getQuality: () => this.qualityCtl.level,
      setQuality: (level) => this.setQuality(level),
      setAdaptive: (on) => this.qualityCtl.setAdaptive(on),
      getPerf: () => this.qualityCtl.sample(),
      presets: QUALITY_PRESETS,
    });
    this.resize();
  }

  setQuality(quality: Settings['quality']): void {
    this.quality = quality;
    this.qualityCtl.setLevel(quality);
    this.applyPreset();
  }

  setAdaptive(on: boolean): void {
    this.qualityCtl.setAdaptive(on);
  }

  getPerf(): ReturnType<QualityController['sample']> {
    return this.qualityCtl.sample();
  }

  terrainReady(): Promise<void> {
    return this.pendingWorld.then(() => this.world?.terrainReady ?? Promise.resolve());
  }

  loadMap(map: ValleyMap): void {
    this.map = map;
    this.clearWorld();
    if (!this.worldBooted) {
      // The opening menu covers the canvas, so leave the valley unbuilt until a match starts.
      this.worldBooted = true;
      this.pendingWorld = Promise.resolve();
      return;
    }
    this.finishLoad(map);
  }

  private finishLoad(map: ValleyMap): void {
    this.world = buildWorld(map, this.qualityCtl.preset());
    this.baking = true;
    void this.world.terrainReady.finally(() => {
      this.baking = false;
    });
    this.worldRoot.add(this.world.root);
    this.waterMat = this.world.waterMat;
    this.fog = new FogShroud(map);
    this.scene.add(this.fog.mesh);
    this.updateCamera();
    swayInstances(this.world.sway, 0, this.qualityCtl.preset().sway, this.camera);
    for (const plot of map.plots) {
      const fortress = (plot as { role?: string }).role === 'fortress';
      const marker = makePlotMarker(fortress);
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
    this.lastMatch = match;
    this.clock += dt;
    if (this.waterMat) this.waterMat.uniforms.uTime.value = this.clock;
    const preset = this.qualityCtl.preset();
    if (this.world) {
      syncTrees(this.world, match.map);
      swayInstances(this.world.sway, this.clock, preset.sway, this.camera);
      tickAmbient(this.world, this.clock);
    }

    const unitCount = this.units.sync(match, this.map, this.clock, alpha, this.selected, preset, this.camera, this.canvas);
    this.syncBuildings(match);
    this.syncProjectiles(match);
    this.syncRally(match);
    this.syncSummons(match);
    this.fog?.update(match, dt);

    this.vfx.step(dt, this.camera, this.canvas);
    this.updateCamera();

    const dropped = this.qualityCtl.tick(dt, unitCount);
    if (dropped) {
      this.quality = dropped;
      this.applyPreset();
    }
  }

  burst(x: number, y: number, z: number, color: number, count: number, life: number): void {
    const yy = this.map ? heightAt(this.map, x, z) + y : y;
    if (color === 0xff7a32 || color === 0xff8a3a) this.vfx.fire(x, yy, z);
    else if (color === 0xffe08a) this.vfx.levelGlow(x, yy, z);
    else if (color === 0xc2a27a) this.vfx.collapse(x, yy, z);
    else if (color === 0xffe0a0) {
      this.vfx.blood(x, yy, z);
      this.vfx.burst(x, yy, z, color, Math.max(2, count - 2), life);
    } else {
      this.vfx.burst(x, yy, z, color, count, life);
      this.vfx.dust(x, yy - 0.6, z);
    }
  }

  floatText(text: string, x: number, z: number, color: string): void {
    const y = (this.map ? heightAt(this.map, x, z) : 1) + 2.2;
    this.vfx.floatText(text, x, y, z, color);
    if (color === '#d7a6ff') this.vfx.sparkle(x, y - 0.6, z);
  }

  renderMenu(dt: number): void {
    this.clock += dt;
    this.yaw += dt * 0.04;
    this.dist = 58;
    this.pitch = 0.78;
    this.target.set(WORLD * 0.42, 0, WORLD * 0.48);
    if (this.waterMat) this.waterMat.uniforms.uTime.value = this.clock;
    // Menus and results paint an opaque backdrop over the canvas.
    void dt;
  }

  draw(): void {
    if (this.baking) return;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private applyPreset(): void {
    const preset = this.qualityCtl.preset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dprCap));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.sun.castShadow = preset.shadows;
    this.sun.shadow.mapSize.set(preset.shadowMap, preset.shadowMap);
    this.scene.fog = new THREE.FogExp2(0xd7a06a, preset.fog);
    this.vfx.setCap(preset.particles);
    this.composer = null;
    if (preset.bloom) this.buildComposer(preset.bloomStrength);
    this.resize();
  }

  private buildComposer(strength: number): void {
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.canvas.clientWidth, this.canvas.clientHeight), strength, 0.7, 0.82);
    composer.addPass(this.bloom);
    composer.addPass(new ShaderPass(VignetteShader));
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  private syncBuildings(match: Match): void {
    const seenB = new Set<number>();
    for (const b of match.buildings) {
      if (!b.alive) continue;
      if (b.team === 1 && fogState(match, b.x, b.z) === 'hidden') continue;
      seenB.add(b.id);
      let g = this.buildings.get(b.id);
      const faction = b.team === 1 ? match.players[1].faction : match.players[0].faction;
      if (!g) {
        g = new THREE.Group();
        const art = buildingArt(b.kind, faction, b.level, b.progress);
        const sprite = billboard(art.path, art.height);
        sprite.name = 'art';
        g.add(sprite);
        const blob = new THREE.Mesh(
          new THREE.CircleGeometry(1, 18),
          new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.3, depthWrite: false }),
        );
        blob.rotation.x = -Math.PI / 2;
        blob.position.y = 0.05;
        blob.name = 'blob';
        g.add(blob);
        const scaffold = makeScaffold();
        scaffold.name = 'scaffold';
        g.add(scaffold);
        if (b.team >= 0) {
          const banner = billboard(bannerArt(b.team), 2.5);
          banner.position.set(1.4, 0, 0.2);
          banner.name = 'banner';
          g.add(banner);
        }
        this.buildings.set(b.id, g);
        this.scene.add(g);
      }
      const art = buildingArt(b.kind, faction, b.level, b.progress);
      const sprite = g.getObjectByName('art') as THREE.Sprite | undefined;
      const rise = b.progress < 1 ? 0.45 + b.progress * 0.55 : 1;
      if (sprite) {
        setBillboard(sprite, art.path, art.height * rise);
        const hurt = b.hp / b.maxHp;
        const mat = sprite.material as THREE.SpriteMaterial;
        mat.color.set(hurt < 0.55 ? 0xb8a090 : 0xffffff);
        const ready = textureReady(mat.map);
        sprite.userData.baseOpacity = b.progress < 1 ? 0.82 : 1;
        mat.opacity = ready ? sprite.userData.baseOpacity : 0;
      }
      const blob = g.getObjectByName('blob') as THREE.Mesh | undefined;
      if (blob) blob.scale.setScalar(Math.max(1.8, art.height * 0.38));
      const scaffold = g.getObjectByName('scaffold');
      if (scaffold) scaffold.visible = b.progress < 1;
      const y = this.map ? heightAt(this.map, b.x, b.z) : 1;
      g.position.set(b.x, y, b.z);
      this.dressUpgrade(g, b.kind, b.team, b.level, b.progress);
      if (b.progress < 1) {
        const lastDust = (g.userData.dustAt as number | undefined) ?? 0;
        if (this.clock - lastDust > (this.quality === 'low' ? 0.28 : 0.16)) {
          g.userData.dustAt = this.clock;
          this.vfx.smoke(b.x, y + 0.8, b.z);
          this.vfx.dust(b.x + 0.4, y + 0.25, b.z);
        }
      }
      const burning = b.burn > 0 || b.state === 'burning' || (b.hp / b.maxHp < 0.55 && b.progress >= 1);
      if (burning && this.quality !== 'low' && Math.random() < 0.28) {
        this.vfx.fire(b.x, y + 1.8, b.z);
        this.vfx.smoke(b.x + 0.3, y + 2.4, b.z);
      }
      const prevLevel = this.seenLevels.get(b.id) ?? b.level;
      if (b.level > prevLevel) this.vfx.levelGlow(b.x, y + 1.6, b.z);
      this.seenLevels.set(b.id, b.level);
      const selected = this.selected.has(b.id) || this.hoverBuilding === b.id;
      this.placeRing(b.id, b.x, y, b.z, selected, b.team >= 0 ? teamColor(b.team) : 0xf0d7a2);
    }
    for (const [id, g] of this.buildings) {
      if (seenB.has(id)) continue;
      const y = g.position.y;
      this.vfx.collapse(g.position.x, y, g.position.z);
      this.scene.remove(g);
      this.buildings.delete(id);
      this.dropRing(id);
      this.collapsing.add(id);
    }
  }

  private dressUpgrade(group: THREE.Group, kind: string, team: number, level: number, progress: number): void {
    let kit = group.getObjectByName('upgrade') as THREE.Group | undefined;
    if (!kit) {
      kit = new THREE.Group();
      kit.name = 'upgrade';
      group.add(kit);
    }
    const want = progress >= 1 ? Math.max(0, level - 1) : 0;
    if (kit.userData.level === want && kit.userData.kind === kind) return;
    kit.userData.level = want;
    kit.userData.kind = kind;
    while (kit.children.length) kit.remove(kit.children[0]);
    if (want <= 0) return;
    const banner = billboard(bannerArt(team === 1 ? 1 : 0), 1.6 + want * 0.25);
    banner.position.set(-1.3, 0, 0.2);
    kit.add(banner);
    const spikeMat = new THREE.MeshStandardMaterial({ color: kind === 'mine' ? 0x8d8478 : 0x6a4324, roughness: 0.7 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x8a8174, roughness: 0.78 });
    for (let i = 0; i < want; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7 + i * 0.12, 5), spikeMat);
      spike.position.set(-0.8 + i * 0.55, 1.1 + i * 0.15, 0.7);
      spike.castShadow = true;
      kit.add(spike);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.08), plateMat);
      plate.position.set(-0.7 + i * 0.5, 0.85, -0.55);
      kit.add(plate);
    }
  }

  private syncSummons(match: Match): void {
    if (!this.summonsPrimed) {
      for (const unit of match.units) {
        if (unit.alive && (unit.kind === 'hero' || (unit.kind as string) === 'giant')) this.seenHeroes.add(unit.id);
      }
      this.summonsPrimed = true;
      return;
    }
    for (const unit of match.units) {
      if (!unit.alive || this.seenHeroes.has(unit.id)) continue;
      if (unit.kind !== 'hero' && (unit.kind as string) !== 'giant') continue;
      this.seenHeroes.add(unit.id);
      const y = this.map ? heightAt(this.map, unit.x, unit.z) : 1;
      this.vfx.summon(unit.x, y, unit.z);
    }
  }

  private syncProjectiles(match: Match): void {
    const seen = new Set<number>();
    for (const p of match.projectiles) {
      seen.add(p.id);
      const ground = this.map ? heightAt(this.map, p.x, p.z) : 1;
      const fire = p.fire || p.kind === 'fire';
      this.vfx.syncArrow(p.id, p.x, ground + p.y, p.z, p.tx, p.tz, fire, this.clock);
      const catapult = fire && (p.kind === 'tower' || (p as { kind?: string }).kind === 'catapult');
      if (catapult && Math.hypot(p.x - p.tx, p.z - p.tz) < 1.4 && !this.burstShots.has(p.id)) {
        this.burstShots.add(p.id);
        this.vfx.explosion(p.tx, ground + 0.4, p.tz);
      }
    }
    for (const id of this.burstShots) if (!seen.has(id)) this.burstShots.delete(id);
    this.vfx.dropMissingArrows(seen);
  }

  private syncRally(match: Match): void {
    for (const flag of this.vfx.rallyFlags) this.scene.remove(flag);
    this.vfx.rallyFlags = [];
    for (const id of this.selected) {
      const b = match.building(id);
      if (!b || !b.alive) continue;
      const flag = billboard(bannerArt(b.team === 1 ? 1 : 0), 2.2);
      const y = this.map ? heightAt(this.map, b.rallyX, b.rallyZ) : 1;
      flag.position.set(b.rallyX, y, b.rallyZ);
      this.scene.add(flag);
      this.vfx.rallyFlags.push(flag as unknown as THREE.Group);
    }
  }

  private onHover(ev: PointerEvent): void {
    if (!this.lastMatch) return;
    const ground = this.groundPoint(ev.clientX, ev.clientY);
    if (!ground) return;
    this.units.hoverId = this.units.pick(this.lastMatch, ground.x, ground.z);
    this.hoverBuilding = null;
    if (this.units.hoverId) return;
    for (const b of this.lastMatch.buildings) {
      if (!b.alive) continue;
      if (Math.hypot(b.x - ground.x, b.z - ground.z) < 3.2) this.hoverBuilding = b.id;
    }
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
      ring = new THREE.Mesh(
        new THREE.RingGeometry(1.6, 1.95, 28),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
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

  private clearWorld(): void {
    for (const g of this.buildings.values()) this.scene.remove(g);
    this.buildings.clear();
    this.plotGroup.clear();
    this.worldRoot.clear();
    this.world = null;
    this.waterMat = null;
    this.summonsPrimed = false;
    this.seenHeroes.clear();
    if (this.fog) {
      this.scene.remove(this.fog.mesh);
      this.fog = null;
    }
  }
}

export type { QualityLevel };
