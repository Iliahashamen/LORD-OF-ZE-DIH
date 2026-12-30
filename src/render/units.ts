import * as THREE from 'three';
import { UNIT_STATS } from '../data/balance';
import { heightAt, type ValleyMap } from '../data/map';
import type { Match } from '../sim/match';
import type { Unit } from '../sim/types';
import { archetypeOf, teamColor, type UnitArchetype } from './models';
import type { QualityPreset } from './quality';
import { tex, textureReady, unitArt, unitAspect, unitHeight, type UnitPose } from './sprites';

const ARCHES: UnitArchetype[] = [
  'human-builder', 'human-infantry', 'human-archer', 'human-heavy', 'human-hero',
  'orc-builder', 'orc-infantry', 'orc-archer', 'orc-heavy', 'orc-hero',
];
const POSES: UnitPose[] = ['idle', 'walk', 'atk', 'die'];

interface Batch {
  mesh: THREE.InstancedMesh;
}

interface Dying {
  unit: Unit;
  until: number;
}

export class UnitRenderer {
  private batches = new Map<string, Batch>();
  private banners: THREE.InstancedMesh;
  private rings: THREE.InstancedMesh;
  private bars: HTMLDivElement[] = [];
  private dummy = new THREE.Object3D();
  private scene: THREE.Scene;
  private overlay: HTMLDivElement;
  private seen = new Map<number, Unit>();
  private dying: Dying[] = [];
  hoverId: number | null = null;
  private flings = new Map<number, { until: number; height: number }>();
  private lastPos = new Map<number, { x: number; z: number }>();

  constructor(scene: THREE.Scene, overlay: HTMLDivElement) {
    this.scene = scene;
    this.overlay = overlay;
    const bannerGeo = new THREE.PlaneGeometry(0.7, 0.42);
    bannerGeo.translate(0.38, 2.35, 0);
    this.banners = new THREE.InstancedMesh(
      bannerGeo,
      new THREE.MeshLambertMaterial({ vertexColors: false, side: THREE.DoubleSide }),
      256,
    );
    this.banners.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3);
    this.banners.count = 0;
    this.banners.frustumCulled = false;
    scene.add(this.banners);

    this.rings = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.9, 1.15, 24),
      new THREE.MeshBasicMaterial({ color: 0xf0d7a2, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      128,
    );
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    scene.add(this.rings);

    for (const arch of ARCHES) {
      for (const pose of POSES) this.ensure(`${arch}:${pose}`, arch, pose);
    }
  }

  sync(
    match: Match,
    map: ValleyMap | null,
    clock: number,
    alpha: number,
    selected: Set<number>,
    preset: QualityPreset,
    camera: THREE.Camera,
    canvas: HTMLCanvasElement,
  ): number {
    const counts = new Map<string, number>();
    for (const key of this.batches.keys()) counts.set(key, 0);
    let bannerCount = 0;
    let ringCount = 0;
    let visible = 0;
    const barTargets: { unit: Unit; x: number; y: number; z: number }[] = [];
    const live = new Set<number>();
    const cam = camera.position;

    const drawUnit = (u: Unit, pose: UnitPose, fade: number) => {
      const arch = archetypeOf(u.faction, u.kind);
      const key = `${arch}:${pose}`;
      const batch = this.ensure(key, arch, pose);
      const formed = typeof hordeField(u, 'formSlot') === 'number';
      const members = pose === 'die' || formed ? 1 : Math.max(1, Math.min(preset.squadCap, UNIT_STATS[u.faction][u.kind].members));
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const ground = map ? heightAt(map, x, z) : 1;
      const flingY = hordeField<number>(u, 'flingY') ?? this.visualFling(u, clock);
      const y = ground + flingY;
      const moving = pose === 'walk';
      const attacking = pose === 'atk';
      const veteran = (hordeField<number>(u, 'armorTier') ?? 1) > 1;
      const height = unitHeight(arch) * (hordeField(u, 'bannerBearer') ? 1.08 : 1);
      const aspect = unitAspect(arch, pose);
      const faceCam = Math.atan2(cam.x - x, cam.z - z);
      const facingLeft = Math.sin(u.facing - faceCam) < 0;
      const mat = batch.mesh.material as THREE.MeshBasicMaterial;
      if (!textureReady(mat.map)) mat.opacity = 0;
      else mat.opacity = 1;
      const tint = veteran ? 0.62 : hordeField(u, 'carrying') ? 0.92 : 1;

      for (let i = 0; i < members; i++) {
        const idx = counts.get(key) ?? 0;
        if (idx >= batch.mesh.instanceMatrix.count) break;
        const ox = members === 1 ? 0 : ((i % 4) - 1.5) * 0.62;
        const oz = members === 1 ? 0 : (Math.floor(i / 4) - 0.5) * 0.62;
        const bob = moving ? Math.abs(Math.sin(clock * 10 + u.id + i)) * 0.11 : 0;
        const lean = attacking ? 0.12 : flingY > 0.05 ? 0.55 : 0;
        this.dummy.position.set(x + ox, y + bob, z + oz);
        this.dummy.rotation.set(lean, faceCam, flingY > 0.05 ? 0.35 : 0);
        this.dummy.scale.set(facingLeft ? -height * aspect : height * aspect, height, 1);
        this.dummy.updateMatrix();
        batch.mesh.setMatrixAt(idx, this.dummy.matrix);
        batch.mesh.setColorAt(idx, new THREE.Color(tint, tint, tint));
        counts.set(key, idx + 1);
      }
      void fade;
      return { x, y, z, height, members };
    };

    for (const u of match.units) {
      if (!u.alive) continue;
      if (u.team !== 0 && !match.visibleToPlayer(u.x, u.z)) continue;
      live.add(u.id);
      this.seen.set(u.id, { ...u });
      visible += 1;
      const moving = Math.hypot(u.x - u.px, u.z - u.pz) > 0.01;
      const attacking = u.cooldown > UNIT_STATS[u.faction][u.kind].cooldown * 0.55;
      const chopping = (hordeField(u, 'chopId') ?? null) !== null && !hordeField(u, 'carrying') && !moving;
      const pose: UnitPose = attacking || chopping ? 'atk' : moving || hordeField(u, 'carrying') ? 'walk' : 'idle';
      const placed = drawUnit(u, pose, 1);
      const x = placed.x;
      const y = placed.y;
      const z = placed.z;

      const showBanner = hordeField(u, 'bannerBearer') === true || (hordeField(u, 'formSlot') === undefined && u.kind !== 'builder');
      if (showBanner && bannerCount < 256) {
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0, u.facing + Math.sin(clock * 3 + u.id) * 0.2, 0);
        this.dummy.scale.setScalar(u.kind === 'hero' ? 1.25 : 1);
        this.dummy.updateMatrix();
        this.banners.setMatrixAt(bannerCount, this.dummy.matrix);
        this.banners.setColorAt(bannerCount, new THREE.Color(teamColor(u.team)));
        bannerCount += 1;
      }

      const show = selected.has(u.id) || this.hoverId === u.id;
      if (show && ringCount < 128) {
        this.dummy.position.set(x, y + 0.08, z);
        this.dummy.rotation.set(-Math.PI / 2, 0, 0);
        this.dummy.scale.setScalar(u.kind === 'hero' ? 1.5 : placed.members > 1 ? 1.7 : 1);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringCount, this.dummy.matrix);
        ringCount += 1;
        barTargets.push({ unit: u, x, y: y + placed.height + 0.25, z });
      }

      if (u.rallyBuff > 0 && bannerCount < 256) {
        this.dummy.position.set(x, y + 0.2, z);
        this.dummy.rotation.set(0, clock * 0.8, 0);
        this.dummy.scale.setScalar(0.7);
        this.dummy.updateMatrix();
        this.banners.setMatrixAt(bannerCount, this.dummy.matrix);
        this.banners.setColorAt(bannerCount, new THREE.Color(0xf0d27a));
        bannerCount += 1;
      }
    }

    for (const [id, unit] of this.seen) {
      if (live.has(id)) continue;
      this.dying.push({ unit, until: clock + 0.85 });
      this.seen.delete(id);
    }
    this.dying = this.dying.filter((d) => d.until > clock);
    for (const d of this.dying) drawUnit(d.unit, 'die', 1);

    for (const [key, batch] of this.batches) {
      const n = counts.get(key) ?? 0;
      batch.mesh.count = n;
      batch.mesh.instanceMatrix.needsUpdate = true;
      if (batch.mesh.instanceColor) batch.mesh.instanceColor.needsUpdate = true;
    }
    this.banners.count = bannerCount;
    this.banners.instanceMatrix.needsUpdate = true;
    if (this.banners.instanceColor) this.banners.instanceColor.needsUpdate = true;
    this.rings.count = ringCount;
    this.rings.instanceMatrix.needsUpdate = true;
    this.drawBars(barTargets, camera, canvas);
    return visible;
  }

  pick(match: Match, x: number, z: number): number | null {
    let best: { id: number; d: number } | null = null;
    for (const u of match.units) {
      if (!u.alive) continue;
      if (u.team !== 0 && !match.visibleToPlayer(u.x, u.z)) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d < 2.6 && (!best || d < best.d)) best = { id: u.id, d };
    }
    return best?.id ?? null;
  }

  private drawBars(targets: { unit: Unit; x: number; y: number; z: number }[], camera: THREE.Camera, canvas: HTMLCanvasElement): void {
    while (this.bars.length < targets.length) {
      const el = document.createElement('div');
      el.style.cssText = 'position:absolute;width:42px;height:5px;background:rgba(20,12,8,0.7);border:1px solid rgba(240,215,162,0.7);transform:translate(-50%,-100%);pointer-events:none;';
      const fill = document.createElement('i');
      fill.style.cssText = 'display:block;height:100%;background:#7dce6a;';
      el.appendChild(fill);
      this.overlay.appendChild(el);
      this.bars.push(el);
    }
    const rect = canvas.getBoundingClientRect();
    this.bars.forEach((el, i) => {
      const t = targets[i];
      if (!t) {
        el.style.display = 'none';
        return;
      }
      const v = new THREE.Vector3(t.x, t.y, t.z).project(camera);
      el.style.display = 'block';
      el.style.left = `${(v.x * 0.5 + 0.5) * rect.width}px`;
      el.style.top = `${(-v.y * 0.5 + 0.5) * rect.height}px`;
      const fill = el.firstElementChild as HTMLElement;
      const pct = Math.max(0, Math.min(1, t.unit.hp / t.unit.maxHp));
      fill.style.width = `${pct * 100}%`;
      fill.style.background = pct > 0.45 ? '#7dce6a' : pct > 0.2 ? '#e0b15a' : '#d45348';
    });
  }

  private ensure(key: string, arch: UnitArchetype, pose: UnitPose): Batch {
    const hit = this.batches.get(key);
    if (hit) return hit;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: tex(unitArt(arch, pose)),
      transparent: true,
      alphaTest: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, 512);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(512 * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    this.scene.add(mesh);
    const batch = { mesh };
    this.batches.set(key, batch);
    return batch;
  }

  private visualFling(unit: Unit, clock: number): number {
    const prev = this.lastPos.get(unit.id);
    this.lastPos.set(unit.id, { x: unit.x, z: unit.z });
    const jump = prev ? Math.hypot(unit.x - prev.x, unit.z - prev.z) : 0;
    if (jump > 0.85) this.flings.set(unit.id, { until: clock + 0.46, height: Math.min(2.4, 0.8 + jump * 0.35) });
    const fling = this.flings.get(unit.id);
    if (!fling || fling.until <= clock) {
      this.flings.delete(unit.id);
      return 0;
    }
    const t = 1 - (fling.until - clock) / 0.46;
    const arc = Math.sin(Math.min(1, t) * Math.PI) * fling.height;
    const bounce = t > 0.72 ? Math.sin((t - 0.72) / 0.28 * Math.PI) * fling.height * 0.28 : 0;
    return arc + bounce;
  }
}

function hordeField<T>(unit: Unit, key: string): T | undefined {
  return (unit as unknown as Record<string, T | undefined>)[key];
}
