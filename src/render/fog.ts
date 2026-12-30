import * as THREE from 'three';
import { CELL, MAP_CELLS, WORLD } from '../data/balance';
import { heightAt, type ValleyMap } from '../data/map';
import type { Match } from '../sim/match';

type FogState = 'hidden' | 'explored' | 'visible';

interface FogMatch {
  fogAt?: (x: number, z: number) => FogState;
  exploredToPlayer?: (x: number, z: number) => boolean;
  visibleToPlayer: (x: number, z: number) => boolean;
  fogExplored: Uint8Array;
}

export class FogShroud {
  readonly mesh: THREE.Mesh;
  private canvas: HTMLCanvasElement;
  private texture: THREE.CanvasTexture;
  private clock = 0;

  constructor(map: ValleyMap) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = MAP_CELLS;
    this.canvas.height = MAP_CELLS;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.flipY = false;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;

    const segs = MAP_CELLS - 1;
    const geo = new THREE.PlaneGeometry(WORLD, WORLD, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + WORLD / 2;
      const z = pos.getZ(i) + WORLD / 2;
      pos.setY(i, heightAt(map, x, z) + 0.55);
    }

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uFog: { value: this.texture },
        uWorld: { value: WORLD },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main(){
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform sampler2D uFog; uniform float uWorld;
        varying vec3 vWorld;
        void main(){
          vec4 fog = texture2D(uFog, vec2(vWorld.x / uWorld, vWorld.z / uWorld));
          if (fog.a < 0.02) discard;
          gl_FragColor = fog;
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(WORLD / 2, 0, WORLD / 2);
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
  }

  update(match: Match, dt: number): void {
    this.clock += dt;
    if (this.clock < 0.12 && this.mesh.userData.painted) return;
    this.mesh.userData.painted = true;
    this.clock = 0;
    const fog = match as unknown as FogMatch;
    const ctx = this.canvas.getContext('2d')!;
    const image = ctx.createImageData(MAP_CELLS, MAP_CELLS);
    for (let cz = 0; cz < MAP_CELLS; cz++) {
      for (let cx = 0; cx < MAP_CELLS; cx++) {
        const x = (cx + 0.5) * CELL;
        const z = (cz + 0.5) * CELL;
        const state = fogState(fog, x, z);
        const i = (cz * MAP_CELLS + cx) * 4;
        if (state === 'visible') {
          image.data[i + 3] = 0;
        } else if (state === 'explored') {
          image.data[i] = 28;
          image.data[i + 1] = 24;
          image.data[i + 2] = 30;
          image.data[i + 3] = 110;
        } else {
          image.data[i] = 10;
          image.data[i + 1] = 9;
          image.data[i + 2] = 12;
          image.data[i + 3] = 220;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    this.texture.needsUpdate = true;
  }
}

export function fogState(match: FogMatch, x: number, z: number): FogState {
  if (typeof match.fogAt === 'function') return match.fogAt(x, z);
  if (match.visibleToPlayer(x, z)) return 'visible';
  if (typeof match.exploredToPlayer === 'function') return match.exploredToPlayer(x, z) ? 'explored' : 'hidden';
  const cx = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(x / CELL)));
  const cz = Math.max(0, Math.min(MAP_CELLS - 1, Math.floor(z / CELL)));
  return match.fogExplored[cz * MAP_CELLS + cx] ? 'explored' : 'hidden';
}
