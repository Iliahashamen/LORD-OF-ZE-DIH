import * as THREE from 'three';
import type { FactionId, UnitKind } from '../data/ids';

const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  sph: new THREE.SphereGeometry(0.5, 8, 6),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
};

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.04, flatShading: true, ...extras });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function teamColor(team: number): number {
  return team === 0 ? 0x3d7dff : 0xd6453a;
}

export function makeBanner(team: number): THREE.Group {
  const g = new THREE.Group();
  const pole = mesh(geo.cyl, mat(0x5a4632), 0, 1.5, 0, 0.08, 3, 0.08);
  const cloth = mesh(geo.box, mat(teamColor(team), { emissive: teamColor(team), emissiveIntensity: 0.12 }), 0.38, 2.45, 0, 0.7, 0.42, 0.05);
  cloth.name = 'cloth';
  g.add(pole, cloth);
  return g;
}

export function makePlotMarker(fortress = false): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(fortress ? 1.55 : 1.72, fortress ? 2.18 : 2.08, 32),
    new THREE.MeshBasicMaterial({
      color: fortress ? 0xb7c0c8 : 0xc4a46a,
      transparent: true,
      opacity: fortress ? 0.55 : 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

export function makeSelectRing(color: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.08, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

export function makeScaffold(): THREE.Group {
  const g = new THREE.Group();
  const poleMat = mat(0xc2a06a);
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]] as const) {
    g.add(mesh(geo.cyl, poleMat, x, 1.5, z, 0.12, 3.0, 0.12));
  }
  g.add(mesh(geo.box, poleMat, 0, 1.4, 1.4, 2.9, 0.08, 0.08));
  g.add(mesh(geo.box, poleMat, 0, 2.5, -1.4, 2.9, 0.08, 0.08));
  g.add(mesh(geo.box, poleMat, 1.4, 2.0, 0, 0.08, 0.08, 2.9));
  g.add(mesh(geo.box, mat(0xb08958), 0, 2.55, 0, 2.6, 0.08, 2.6));
  return g;
}

export type UnitArchetype =
  | 'human-builder'
  | 'human-infantry'
  | 'human-archer'
  | 'human-heavy'
  | 'human-hero'
  | 'orc-builder'
  | 'orc-infantry'
  | 'orc-archer'
  | 'orc-heavy'
  | 'orc-hero';

export function archetypeOf(faction: FactionId, kind: UnitKind): UnitArchetype {
  const prefix = faction === 'humans' ? 'human' : 'orc';
  return `${prefix}-${kind}` as UnitArchetype;
}

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  rz?: number;
  emissive?: number;
}

function bake(parts: Part[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  for (const p of parts) {
    const g = p.geo.clone();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, 0, p.rz ?? 0));
    m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz));
    g.applyMatrix4(m);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color(p.color);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  merged.computeVertexNormals();
  return merged;
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  let indexCount = 0;
  for (const g of geos) {
    vertCount += g.attributes.position.count;
    indexCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const nrm = new Float32Array(vertCount * 3);
  const col = new Float32Array(vertCount * 3);
  const idx = new Uint32Array(indexCount);
  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const c = g.attributes.color;
    pos.set(p.array as Float32Array, vOff * 3);
    if (n) nrm.set(n.array as Float32Array, vOff * 3);
    if (c) col.set(c.array as Float32Array, vOff * 3);
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx[iOff + i] = g.index.array[i] + vOff;
      iOff += g.index.count;
    } else {
      for (let i = 0; i < p.count; i++) idx[iOff + i] = vOff + i;
      iOff += p.count;
    }
    vOff += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function humanSkin(): number { return 0xe2b48a; }
function orcSkin(): number { return 0x6f8f45; }

export function buildUnitGeometry(arch: UnitArchetype, team: number): THREE.BufferGeometry {
  const cloth = teamColor(team);
  const dark = arch.startsWith('human') ? 0x2c3d66 : 0x3a2418;
  const steel = 0xd5dbe3;
  const wood = 0x6b4428;
  const parts: Part[] = [];

  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => {
    parts.push({ geo, color, x, y, z, sx, sy, sz, rx, rz });
  };

  if (arch === 'human-builder') {
    add(geo.box, 0xc4a574, 0, 0.62, 0, 0.38, 0.7, 0.28);
    add(geo.sph, humanSkin(), 0, 1.12, 0, 0.3, 0.3, 0.3);
    add(geo.box, 0x8a6238, 0.28, 0.62, 0.08, 0.1, 0.42, 0.1);
    add(geo.box, 0x5a4632, 0, 0.95, 0, 0.42, 0.08, 0.32);
  } else if (arch === 'human-infantry') {
    add(geo.box, cloth, 0, 0.68, 0, 0.4, 0.78, 0.3);
    add(geo.sph, humanSkin(), 0, 1.22, 0, 0.28, 0.28, 0.28);
    add(geo.cyl, 0xb8c0cc, 0, 1.38, 0, 0.3, 0.16, 0.3);
    add(geo.box, 0x8aa0c8, -0.28, 0.7, 0.08, 0.08, 0.55, 0.38);
    add(geo.box, steel, 0.3, 0.78, 0.06, 0.06, 0.72, 0.06);
  } else if (arch === 'human-archer') {
    add(geo.box, 0x3f6a48, 0, 0.66, 0, 0.34, 0.74, 0.26);
    add(geo.sph, humanSkin(), 0, 1.18, 0, 0.26, 0.26, 0.26);
    add(geo.cyl, wood, 0.26, 0.82, 0.08, 0.05, 0.78, 0.05, 0, 0.35);
    add(geo.box, 0x5a3a22, -0.16, 0.78, -0.16, 0.12, 0.42, 0.1);
  } else if (arch === 'human-heavy') {
    add(geo.box, 0x6a4630, 0, 0.48, 0, 0.5, 0.42, 1.05);
    add(geo.box, 0x6a4630, 0, 0.78, 0.48, 0.26, 0.42, 0.26);
    add(geo.box, cloth, 0, 1.05, 0, 0.38, 0.55, 0.3);
    add(geo.sph, humanSkin(), 0, 1.46, 0.04, 0.26, 0.26, 0.26);
    add(geo.box, steel, 0.28, 1.05, 0.1, 0.06, 0.7, 0.06);
    add(geo.box, dark, 0, 1.18, -0.18, 0.42, 0.5, 0.08);
  } else if (arch === 'human-hero') {
    add(geo.box, cloth, 0, 0.78, 0, 0.48, 0.9, 0.34);
    add(geo.sph, humanSkin(), 0, 1.42, 0, 0.32, 0.32, 0.32);
    add(geo.cyl, 0xe0b15a, 0, 1.64, 0, 0.3, 0.12, 0.3);
    add(geo.box, dark, 0, 0.9, -0.24, 0.55, 0.95, 0.08);
    add(geo.box, steel, 0.34, 0.9, 0.08, 0.07, 0.85, 0.07);
  } else if (arch === 'orc-builder') {
    add(geo.box, 0x5a4634, 0, 0.6, 0, 0.42, 0.68, 0.32);
    add(geo.sph, orcSkin(), 0, 1.1, 0.02, 0.32, 0.3, 0.32);
    add(geo.cone, orcSkin(), -0.2, 1.16, 0, 0.1, 0.26, 0.08, 0, 0.8);
    add(geo.cone, orcSkin(), 0.2, 1.16, 0, 0.1, 0.26, 0.08, 0, -0.8);
    add(geo.box, wood, 0.28, 0.58, 0.08, 0.12, 0.4, 0.12);
  } else if (arch === 'orc-infantry') {
    add(geo.box, cloth, 0, 0.66, 0.02, 0.48, 0.74, 0.36);
    add(geo.sph, orcSkin(), 0, 1.18, 0.04, 0.34, 0.3, 0.32);
    add(geo.cone, orcSkin(), -0.22, 1.24, 0, 0.12, 0.3, 0.08, 0, 0.85);
    add(geo.cone, orcSkin(), 0.22, 1.24, 0, 0.12, 0.3, 0.08, 0, -0.85);
    add(geo.box, 0xf4efe2, 0.08, 1.05, 0.18, 0.06, 0.16, 0.06, 0.5);
    add(geo.box, 0x8a6238, 0.32, 0.78, 0.08, 0.08, 0.7, 0.08);
    add(geo.box, 0x6a6a6a, 0.32, 1.12, 0.08, 0.22, 0.12, 0.1);
  } else if (arch === 'orc-archer') {
    add(geo.box, 0x4a5a32, 0, 0.62, 0, 0.38, 0.7, 0.28);
    add(geo.sph, orcSkin(), 0, 1.12, 0.02, 0.3, 0.28, 0.3);
    add(geo.cone, orcSkin(), -0.18, 1.18, 0, 0.1, 0.26, 0.08, 0, 0.8);
    add(geo.cone, orcSkin(), 0.18, 1.18, 0, 0.1, 0.26, 0.08, 0, -0.8);
    add(geo.cyl, wood, 0.26, 0.78, 0.08, 0.05, 0.72, 0.05, 0, 0.35);
  } else if (arch === 'orc-heavy') {
    add(geo.sph, orcSkin(), 0, 0.72, 0.04, 0.95, 0.85, 0.9);
    add(geo.sph, orcSkin(), 0, 1.28, 0.08, 0.55, 0.48, 0.52);
    add(geo.box, 0xf4efe2, 0.08, 1.12, 0.28, 0.08, 0.28, 0.08, 0.45);
    add(geo.box, cloth, 0, 0.55, 0, 0.7, 0.22, 0.55);
    add(geo.cyl, wood, 0.42, 0.85, 0.1, 0.1, 1.05, 0.1);
    add(geo.box, 0x5a4632, 0.42, 1.38, 0.1, 0.28, 0.22, 0.28);
  } else {
    add(geo.box, cloth, 0, 0.8, 0, 0.55, 0.95, 0.4);
    add(geo.sph, orcSkin(), 0, 1.46, 0.04, 0.38, 0.34, 0.36);
    add(geo.cone, orcSkin(), -0.24, 1.52, 0, 0.12, 0.32, 0.1, 0, 0.8);
    add(geo.cone, orcSkin(), 0.24, 1.52, 0, 0.12, 0.32, 0.1, 0, -0.8);
    add(geo.cyl, 0xe0b15a, 0, 1.7, 0, 0.32, 0.12, 0.32);
    add(geo.box, dark, 0, 0.95, -0.26, 0.62, 1.0, 0.08);
    add(geo.box, steel, 0.38, 0.95, 0.08, 0.08, 0.9, 0.08);
  }

  return bake(parts);
}

export function unitScale(arch: UnitArchetype): number {
  if (arch.endsWith('hero')) return 2.15;
  if (arch === 'orc-heavy') return 2.35;
  if (arch === 'human-heavy') return 1.9;
  return 1.75;
}
