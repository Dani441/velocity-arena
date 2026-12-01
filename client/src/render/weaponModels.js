// Procedural weapon models built from primitives. Forward is -Z, origin = right hand grip.
// To add a weapon model: add an entry to MODELS keyed by the weapon id.
import * as THREE from 'three';
import { WEAPONS } from '../../../shared/weapons.js';
import { SKINS } from '../../../shared/progression.js';

// [shape, dims, pos, mat, rot?]  shape: b=box [w,h,d], c=cylinder along z [r,len], s=sphere [r], blade=thin box with bevel
const B = (w, h, d, x, y, z, m = 'body', r) => ['b', [w, h, d], [x, y, z], m, r];
const C = (rad, len, x, y, z, m = 'dark', r) => ['c', [rad, len], [x, y, z], m, r];

const MODELS = {
  ak47: { color: 0x3b3d42, parts: [
    B(0.04, 0.12, 0.07, 0, -0.08, -0.17, 'dark', [0.25, 0, 0]), // mag (index 0)
    B(0.04, 0.1, 0.07, 0, -0.18, -0.215, 'dark', [0.6, 0, 0]),
    B(0.065, 0.09, 0.34, 0, 0.03, -0.1), B(0.06, 0.03, 0.3, 0, 0.085, -0.1),
    B(0.07, 0.07, 0.22, 0, 0.02, -0.39, 'wood'), B(0.05, 0.035, 0.2, 0, 0.07, -0.38, 'wood'),
    C(0.014, 0.3, 0, 0.045, -0.6), C(0.012, 0.24, 0, 0.082, -0.42), B(0.012, 0.05, 0.02, 0, 0.08, -0.72),
    C(0.02, 0.06, 0, 0.045, -0.77), B(0.03, 0.02, 0.04, 0, 0.1, -0.22),
    B(0.04, 0.11, 0.05, 0, -0.06, 0.03, 'grip', [-0.35, 0, 0]), B(0.055, 0.09, 0.26, 0, 0.0, 0.2, 'wood', [-0.08, 0, 0]),
    B(0.008, 0.02, 0.07, 0, -0.03, -0.02),
  ], muzzle: [0, 0.045, -0.81], adsY: -0.142, mag: 0 },
  awp: { color: 0x3d5a3a, parts: [
    B(0.05, 0.08, 0.09, 0, -0.08, -0.1, 'dark'), // mag (index 0)
    B(0.07, 0.1, 0.55, 0, 0.0, -0.02), C(0.018, 0.6, 0, 0.04, -0.62), C(0.03, 0.09, 0, 0.04, -0.95),
    C(0.03, 0.32, 0, 0.135, -0.12), C(0.04, 0.03, 0, 0.135, -0.3, 'glass'), C(0.036, 0.04, 0, 0.135, 0.06),
    B(0.02, 0.05, 0.02, 0, 0.09, -0.2), B(0.02, 0.05, 0.02, 0, 0.09, -0.03),
    B(0.06, 0.015, 0.015, 0.05, 0.05, 0.0), ['s', [0.018], [0.08, 0.05, 0.0], 'dark'],
    B(0.045, 0.12, 0.06, 0, -0.08, 0.06, 'body', [-0.3, 0, 0]), B(0.065, 0.14, 0.2, 0, -0.02, 0.32),
    C(0.008, 0.25, 0.02, -0.03, -0.5), C(0.008, 0.25, -0.02, -0.03, -0.5),
  ], muzzle: [0, 0.04, -1.0], adsY: -0.135, mag: 0 },
  deagle: { color: 0xb8bcc4, parts: [
    B(0.04, 0.055, 0.24, 0, 0.045, -0.08), B(0.036, 0.04, 0.2, 0, 0.0, -0.07, 'dark'), C(0.012, 0.02, 0, 0.045, -0.205),
    B(0.038, 0.12, 0.055, 0, -0.06, 0.03, 'grip', [-0.25, 0, 0]), B(0.01, 0.015, 0.015, 0, 0.08, -0.19, 'accent'),
    B(0.03, 0.015, 0.015, 0, 0.08, 0.03, 'dark'), B(0.008, 0.025, 0.06, 0, -0.03, -0.03, 'dark'),
  ], muzzle: [0, 0.045, -0.22], adsY: -0.118, mag: -1 },
  gknife: { color: 0x2a2f3a, melee: true, dual: true, parts: [
    // blade (right hand)
    B(0.03, 0.035, 0.12, 0, 0, 0.04, 'grip'), B(0.05, 0.02, 0.02, 0, 0, -0.03, 'dark'),
    B(0.008, 0.045, 0.24, 0, 0.008, -0.16, 'blade'), B(0.009, 0.006, 0.24, 0, 0.032, -0.16, 'accent'),
    // grapple gun (left hand)
    B(0.06, 0.07, 0.2, -0.27, 0.02, -0.1), C(0.03, 0.12, -0.27, 0.03, -0.26),
    B(0.08, 0.015, 0.04, -0.27, 0.05, -0.33, 'accent', [0, 0, 0.6]), B(0.08, 0.015, 0.04, -0.27, 0.01, -0.33, 'accent', [0, 0, -0.6]),
    ['c', [0.035, 0.05], [-0.27, -0.02, -0.05], 'accent', [0, 0, 1.57]], B(0.035, 0.1, 0.045, -0.27, -0.06, -0.02, 'grip', [-0.3, 0, 0]),
    B(0.05, 0.06, 0.04, -0.27, -0.08, 0.04, 'glove'), B(0.05, 0.06, 0.08, 0, -0.04, 0.05, 'glove'),
  ], muzzle: [-0.27, 0.03, -0.36], mag: -1 },
};

const sharedGeo = { b: new THREE.BoxGeometry(1, 1, 1), c: new THREE.CylinderGeometry(1, 1, 1, 14), s: new THREE.SphereGeometry(1, 14, 10) };

export function weaponMaterials(id, skinId) {
  const def = MODELS[id] || MODELS.ak47;
  const skin = SKINS[skinId] && SKINS[skinId].color !== null ? SKINS[skinId] : null;
  const tracer = (WEAPONS[id] && WEAPONS[id].tracer) || 0xb6ff3b;
  const accent = skin && skin.emissive ? skin.emissive : tracer;
  return {
    body: new THREE.MeshStandardMaterial({ color: skin ? skin.color : def.color, roughness: skin?.rough ?? 0.45, metalness: skin?.metal ?? 0.55, emissive: skin?.emissive ? new THREE.Color(skin.emissive).multiplyScalar(0.08) : 0x000000 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.38, metalness: 0.75 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x33353f, roughness: 0.85, metalness: 0.1 }),
    accent: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.6, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x66ffee, emissive: 0x22ccbb, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7 }),
    blade: new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.18, metalness: 1.0 }),
    wood: new THREE.MeshStandardMaterial({ color: skin ? skin.color : 0x8a5228, roughness: 0.65, metalness: 0.05 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x1d1f27, roughness: 0.8, metalness: 0.1 }),
  };
}

/** Build a weapon mesh. Returns a Group with userData.muzzle (local Vector3) and handling offsets. */
export function buildWeapon(id, skinId = 'default', { shadows = false } = {}) {
  const def = MODELS[id] || MODELS.ak47;
  const mats = weaponMaterials(id, skinId);
  const g = new THREE.Group();
  let magMesh = null;
  def.parts.forEach((p, i) => {
    const [shape, dims, pos, mat, rot] = p;
    const mesh = new THREE.Mesh(sharedGeo[shape], mats[mat] || mats.body);
    if (shape === 'b') mesh.scale.set(dims[0], dims[1], dims[2]);
    else if (shape === 'c') { mesh.scale.set(dims[0], dims[1], dims[0]); mesh.rotation.x = Math.PI / 2; }
    else mesh.scale.setScalar(dims[0]);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) { mesh.rotation.x += rot[0]; mesh.rotation.y += rot[1]; mesh.rotation.z += rot[2]; }
    mesh.castShadow = shadows;
    g.add(mesh);
    if (def.mag === i) magMesh = mesh;
  });
  g.userData = {
    id, muzzle: new THREE.Vector3(...def.muzzle), adsY: def.adsY ?? -0.1, adsX: def.adsX || 0, melee: !!def.melee, dual: !!def.dual,
    mag: magMesh, magBase: magMesh ? magMesh.position.clone() : null, mats,
  };
  return g;
}

export function disposeWeapon(g) {
  for (const m of Object.values(g.userData.mats || {})) m.dispose();
}
