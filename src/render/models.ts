import * as THREE from 'three';
import type { BuildingKind, FactionId, UnitKind } from '../data/ids';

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

export function makeUnit(faction: FactionId, kind: UnitKind, team: number): THREE.Group {
  const g = new THREE.Group();
  const skin = faction === 'humans' ? 0xe2b48a : 0x6f8f45;
  const cloth = teamColor(team);
  const dark = faction === 'humans' ? 0x2c3d66 : 0x3a2418;
  const scale = kind === 'hero' ? 1.35 : kind === 'heavy' && faction === 'orcs' ? 1.7 : 1;
  const bodyH = kind === 'heavy' && faction === 'humans' ? 0.7 : 0.85;

  if (kind === 'heavy' && faction === 'humans') {
    const horse = mesh(geo.box, mat(0x6a4630), 0, 0.55, 0, 0.55, 0.45, 1.15);
    const neck = mesh(geo.box, mat(0x6a4630), 0, 0.85, 0.5, 0.28, 0.45, 0.28);
    g.add(horse, neck);
  }

  const body = mesh(geo.box, mat(cloth), 0, kind === 'heavy' && faction === 'humans' ? 1.15 : 0.7, 0, 0.42 * scale, bodyH * scale, 0.32 * scale);
  const head = mesh(geo.sph, mat(skin), 0, (kind === 'heavy' && faction === 'humans' ? 1.7 : 1.25) * scale, 0, 0.32 * scale, 0.32 * scale, 0.32 * scale);
  g.add(body, head);

  if (faction === 'orcs') {
    const earL = mesh(geo.cone, mat(skin), -0.2 * scale, 1.28 * scale, 0, 0.1, 0.28, 0.08);
    const earR = mesh(geo.cone, mat(skin), 0.2 * scale, 1.28 * scale, 0, 0.1, 0.28, 0.08);
    earL.rotation.z = 0.8;
    earR.rotation.z = -0.8;
    g.add(earL, earR);
  }

  if (kind === 'heavy' && faction === 'orcs') {
    const tooth = mesh(geo.cone, mat(0xf4efe2), 0.05, 1.55, 0.22, 0.08, 0.28, 0.08);
    tooth.rotation.x = 0.4;
    g.add(tooth);
  }

  if (kind === 'hero') {
    const crown = mesh(geo.cyl, mat(0xe0b15a, { metalness: 0.45, roughness: 0.35 }), 0, 1.55 * scale, 0, 0.28, 0.12, 0.28);
    g.add(crown);
    const cape = mesh(geo.box, mat(dark), 0, 0.85, -0.22, 0.5, 0.9, 0.08);
    g.add(cape);
  }

  if (kind === 'archer') {
    const bow = mesh(geo.cyl, mat(0x6b4428), 0.28, 0.85, 0.1, 0.05, 0.7, 0.05);
    bow.rotation.z = 0.4;
    g.add(bow);
  } else if (kind !== 'builder') {
    const sword = mesh(geo.box, mat(0xd5dbe3, { metalness: 0.5, roughness: 0.3 }), 0.32, 0.85, 0.05, 0.06, 0.7, 0.06);
    g.add(sword);
  } else {
    const hammer = mesh(geo.box, mat(0x8a6238), 0.28, 0.7, 0.1, 0.12, 0.45, 0.12);
    g.add(hammer);
  }

  if (kind !== 'builder') g.add(makeBanner(team));
  g.userData.kind = kind;
  return g;
}

export function makeBuilding(kind: BuildingKind, faction: FactionId, team: number): THREE.Group {
  const g = new THREE.Group();
  const stone = faction === 'orcs' && team >= 0 ? 0x6a5344 : 0xb7aa96;
  const roof = team === 1 || faction === 'orcs' ? 0x7a3030 : 0x3d5f9a;
  const wood = 0x6e4a2c;

  if (kind === 'townhall') {
    g.add(mesh(geo.box, mat(stone), 0, 1.3, 0, 4.2, 2.6, 3.6));
    g.add(mesh(geo.cone, mat(roof), 0, 3.3, 0, 3.4, 1.8, 3.2));
    g.add(mesh(geo.box, mat(wood), 0, 0.7, 1.7, 1.1, 1.4, 0.3));
    if (team >= 0) g.add(makeBanner(team));
  } else if (kind === 'mine') {
    g.add(mesh(geo.ico, mat(0x7d756c), 0, 0.8, 0, 3.2, 2.2, 2.8));
    g.add(mesh(geo.box, mat(0x3a332c), 0, 0.7, 1.1, 1.2, 1.1, 0.4));
    const gold = mesh(geo.ico, mat(0xe0b15a, { emissive: 0xaa7722, emissiveIntensity: 0.35, metalness: 0.4 }), 0.8, 1.3, 0.4, 0.5, 0.4, 0.5);
    g.add(gold);
  } else if (kind === 'crystal') {
    for (let i = 0; i < 4; i++) {
      const c = mesh(geo.cone, mat(0xa45cff, { emissive: 0x6a22cc, emissiveIntensity: 0.55, roughness: 0.25 }), Math.cos(i) * 0.5, 1.1, Math.sin(i) * 0.5, 0.45, 2.1, 0.45);
      g.add(c);
    }
  } else if (kind === 'sawmill') {
    g.add(mesh(geo.box, mat(wood), 0, 0.9, 0, 3.2, 1.8, 2.6));
    g.add(mesh(geo.cone, mat(0x8a5a32), 0, 2.3, 0, 2.6, 1.2, 2.2));
    g.add(mesh(geo.cyl, mat(0xc4b49a), 1.4, 0.7, 0.8, 0.7, 0.5, 0.7));
  } else if (kind === 'barracks') {
    g.add(mesh(geo.box, mat(stone), 0, 1.0, 0, 3.6, 2.0, 2.8));
    g.add(mesh(geo.box, mat(roof), 0, 2.2, 0, 3.9, 0.35, 3.1));
  } else if (kind === 'archery') {
    g.add(mesh(geo.box, mat(wood), 0, 0.9, 0, 3.2, 1.8, 2.4));
    g.add(mesh(geo.cyl, mat(0xd9c7a2), -1.1, 1.5, 1.3, 0.7, 0.12, 0.7));
  } else if (kind === 'heavy') {
    g.add(mesh(geo.box, mat(faction === 'orcs' ? 0x4a3428 : stone), 0, 1.0, 0, 3.8, 2.0, 3.0));
    g.add(mesh(geo.cone, mat(roof), 0, 2.5, 0, 2.8, 1.3, 2.4));
  } else if (kind === 'tower') {
    g.add(mesh(geo.cyl, mat(stone), 0, 2.1, 0, 1.5, 4.2, 1.5));
    g.add(mesh(geo.cone, mat(roof), 0, 4.6, 0, 1.8, 1.2, 1.8));
    if (team >= 0) g.add(makeBanner(team));
  } else if (kind === 'house') {
    if (faction === 'orcs') {
      g.add(mesh(geo.sph, mat(0x5a4634), 0, 0.7, 0, 2.4, 1.6, 2.2));
      g.add(mesh(geo.box, mat(0x2a2018), 0, 0.45, 1.0, 0.7, 0.8, 0.2));
    } else {
      g.add(mesh(geo.box, mat(0xcbb89a), 0, 0.8, 0, 2.2, 1.6, 2.0));
      g.add(mesh(geo.cone, mat(roof), 0, 2.0, 0, 1.8, 1.1, 1.7));
    }
  } else if (kind === 'wall') {
    g.add(mesh(geo.box, mat(stone), 0, 0.85, 0, 2.3, 1.7, 0.7));
    g.add(mesh(geo.box, mat(stone), -0.7, 1.85, 0, 0.4, 0.4, 0.7));
    g.add(mesh(geo.box, mat(stone), 0.7, 1.85, 0, 0.4, 0.4, 0.7));
  } else if (kind === 'gate') {
    g.add(mesh(geo.box, mat(stone), -1.0, 1.1, 0, 0.55, 2.2, 0.7));
    g.add(mesh(geo.box, mat(stone), 1.0, 1.1, 0, 0.55, 2.2, 0.7));
    g.add(mesh(geo.box, mat(wood), 0, 1.0, 0, 1.5, 1.8, 0.25));
  }

  const scaffold = new THREE.Group();
  scaffold.name = 'scaffold';
  const poleMat = mat(0xc2a06a);
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
    scaffold.add(mesh(geo.cyl, poleMat, x, 1.4, z, 0.12, 2.8, 0.12));
  }
  scaffold.add(mesh(geo.box, poleMat, 0, 2.2, 0, 2.8, 0.1, 2.8));
  scaffold.visible = false;
  g.add(scaffold);
  g.userData.kind = kind;
  return g;
}

export function makeTree(kind: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = mesh(geo.cyl, mat(0x6a4630), 0, 0.7, 0, 0.28, 1.4, 0.28);
  g.add(trunk);
  if (kind === 2) {
    g.add(mesh(geo.cone, mat(0x2f6a38), 0, 2.0, 0, 1.3, 2.4, 1.3));
    g.add(mesh(geo.cone, mat(0x3d7d42), 0, 2.8, 0, 0.9, 1.6, 0.9));
  } else {
    const canopy = mesh(geo.ico, mat(kind === 0 ? 0x3f7a3a : 0x6a8a32), 0, 2.0, 0, 1.8, 1.5, 1.8);
    canopy.name = 'canopy';
    g.add(canopy);
  }
  return g;
}

export function makeProp(kind: 'rock' | 'bush' | 'reed'): THREE.Object3D {
  if (kind === 'rock') return mesh(geo.ico, mat(0x8a847c), 0, 0.35, 0, 1.1, 0.7, 0.9);
  if (kind === 'bush') return mesh(geo.ico, mat(0x3f6e34), 0, 0.4, 0, 1.0, 0.7, 1.0);
  const reed = mesh(geo.cyl, mat(0x6f8a3a), 0, 0.6, 0, 0.06, 1.2, 0.06);
  reed.name = 'reed';
  return reed;
}

export function makePlotMarker(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 1.85, 24),
    new THREE.MeshBasicMaterial({ color: 0xe7c98a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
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
