// Procedural weapon models built from primitives. Forward is -Z, origin = right hand grip.
// To add a weapon model: add an entry to MODELS keyed by the weapon id.
import * as THREE from 'three';
import { WEAPONS } from '../../../shared/weapons.js';
import { SKINS } from '../../../shared/progression.js';

// [shape, dims, pos, mat, rot?]  shape: b=box [w,h,d], c=cylinder along z [r,len], s=sphere [r], blade=thin box with bevel
const B = (w, h, d, x, y, z, m = 'body', r) => ['b', [w, h, d], [x, y, z], m, r];
const C = (rad, len, x, y, z, m = 'dark', r) => ['c', [rad, len], [x, y, z], m, r];

const MODELS = {
  vx9: { color: 0x3a4250, parts: [
    B(0.07, 0.1, 0.42, 0, 0.03, -0.14), B(0.065, 0.07, 0.24, 0, 0.03, -0.44, 'dark'), C(0.016, 0.22, 0, 0.04, -0.66),
    B(0.045, 0.15, 0.075, 0, -0.07, -0.13, 'dark', [0.25, 0, 0]), B(0.04, 0.11, 0.05, 0, -0.06, 0.03, 'grip', [-0.3, 0, 0]),
    B(0.055, 0.085, 0.22, 0, 0.02, 0.18), B(0.035, 0.05, 0.07, 0, 0.115, -0.08, 'dark'), B(0.03, 0.035, 0.005, 0, 0.12, -0.115, 'glass'),
    B(0.074, 0.012, 0.3, 0, 0.065, -0.2, 'accent'), C(0.022, 0.05, 0, 0.04, -0.78, 'dark'),
  ], muzzle: [0, 0.04, -0.8], adsY: -0.118, mag: 3 },
  hornet: { color: 0xd8b13a, parts: [
    B(0.065, 0.1, 0.3, 0, 0.02, -0.1), C(0.018, 0.14, 0, 0.03, -0.32), B(0.04, 0.2, 0.05, 0, -0.1, -0.05, 'dark'),
    B(0.04, 0.1, 0.045, 0, -0.06, 0.04, 'grip', [-0.25, 0, 0]), B(0.03, 0.05, 0.16, 0, 0.0, 0.14, 'dark'), B(0.028, 0.03, 0.05, 0, 0.09, -0.05, 'dark'),
    B(0.067, 0.012, 0.2, 0, 0.05, -0.12, 'accent'), C(0.024, 0.06, 0, 0.03, -0.42, 'dark'),
  ], muzzle: [0, 0.03, -0.46], adsY: -0.1, mag: 2 },
  breacher: { color: 0x5a3a2a, parts: [
    B(0.075, 0.1, 0.32, 0, 0.02, -0.08), C(0.025, 0.5, 0, 0.05, -0.45), C(0.02, 0.42, 0, 0.0, -0.4, 'body'),
    B(0.07, 0.06, 0.18, 0, 0.0, -0.4, 'grip'), B(0.045, 0.12, 0.05, 0, -0.07, 0.05, 'grip', [-0.3, 0, 0]),
    B(0.06, 0.1, 0.26, 0, -0.01, 0.24, 'body'), B(0.077, 0.015, 0.2, 0, 0.075, -0.1, 'accent'), B(0.01, 0.02, 0.02, 0, 0.09, -0.62, 'accent'),
  ], muzzle: [0, 0.05, -0.72], adsY: -0.1, mag: 2 },
  longbow: { color: 0x2c3a2e, parts: [
    B(0.07, 0.09, 0.4, 0, 0.02, -0.1), C(0.017, 0.62, 0, 0.04, -0.6), C(0.028, 0.1, 0, 0.04, -0.94, 'dark'),
    C(0.032, 0.28, 0, 0.12, -0.1, 'dark'), C(0.036, 0.02, 0, 0.12, -0.25, 'glass'), C(0.036, 0.02, 0, 0.12, 0.05, 'dark'),
    B(0.045, 0.12, 0.06, 0, -0.07, 0.03, 'grip', [-0.3, 0, 0]), B(0.06, 0.12, 0.3, 0, -0.01, 0.27), B(0.04, 0.07, 0.08, 0, -0.07, -0.12, 'dark'),
    B(0.072, 0.012, 0.26, 0, 0.065, -0.18, 'accent'), B(0.02, 0.06, 0.03, 0.05, 0.05, 0.0, 'dark'),
  ], muzzle: [0, 0.04, -1.0], adsY: -0.12, mag: 8 },
  trilance: { color: 0x4a3a6a, parts: [
    B(0.075, 0.12, 0.46, 0, 0.03, -0.15), B(0.05, 0.05, 0.2, 0, 0.0, -0.48, 'dark'), C(0.015, 0.2, 0, 0.05, -0.55),
    B(0.045, 0.14, 0.07, 0, -0.08, -0.1, 'dark', [0.2, 0, 0]), B(0.04, 0.11, 0.05, 0, -0.06, 0.05, 'grip', [-0.3, 0, 0]),
    B(0.06, 0.1, 0.22, 0, 0.03, 0.2), B(0.04, 0.05, 0.1, 0, 0.12, -0.1, 'dark'), B(0.034, 0.03, 0.005, 0, 0.125, -0.15, 'glass'),
    B(0.077, 0.02, 0.38, 0, 0.09, -0.16, 'accent'), B(0.077, 0.02, 0.1, 0, -0.03, -0.32, 'accent'),
  ], muzzle: [0, 0.05, -0.66], adsY: -0.13, mag: 3 },
  juggernaut: { color: 0x4d4f2e, parts: [
    B(0.1, 0.13, 0.5, 0, 0.02, -0.14), C(0.025, 0.4, 0, 0.04, -0.58), C(0.04, 0.3, 0, 0.04, -0.52, 'dark'),
    B(0.12, 0.14, 0.14, -0.02, -0.1, -0.12, 'dark'), B(0.045, 0.12, 0.05, 0, -0.07, 0.07, 'grip', [-0.3, 0, 0]),
    B(0.07, 0.11, 0.26, 0, 0.01, 0.26), B(0.04, 0.04, 0.12, 0, 0.11, -0.05, 'dark'), B(0.1, 0.03, 0.14, 0, -0.09, -0.46, 'grip'),
    B(0.102, 0.014, 0.3, 0, 0.09, -0.16, 'accent'),
  ], muzzle: [0, 0.04, -0.8], adsY: -0.13, mag: 3 },
  arclancer: { color: 0xdfe6ee, parts: [
    B(0.08, 0.12, 0.5, 0, 0.03, -0.18), B(0.03, 0.03, 0.4, 0.03, 0.03, -0.55, 'dark'), B(0.03, 0.03, 0.4, -0.03, 0.03, -0.55, 'dark'),
    B(0.02, 0.06, 0.36, 0, 0.03, -0.55, 'accent'), B(0.04, 0.11, 0.05, 0, -0.07, 0.04, 'grip', [-0.3, 0, 0]),
    B(0.06, 0.08, 0.2, 0, 0.03, 0.2), B(0.05, 0.1, 0.12, 0, -0.06, -0.15, 'accent'), B(0.04, 0.05, 0.1, 0, 0.12, -0.1, 'dark'),
    C(0.012, 0.3, 0.045, 0.08, -0.25, 'accent'), C(0.012, 0.3, -0.045, 0.08, -0.25, 'accent'),
  ], muzzle: [0, 0.03, -0.76], adsY: -0.13, mag: 6 },
  prism: { color: 0x2a2440, parts: [
    B(0.09, 0.12, 0.42, 0, 0.03, -0.12), ['s', [0.07], [0, 0.04, -0.42], 'accent'], C(0.02, 0.2, 0, 0.04, -0.56, 'glass'),
    ['b', [0.12, 0.12, 0.012], [0, 0.04, -0.5], 'accent', [0, 0, 0.785]], B(0.045, 0.12, 0.05, 0, -0.07, 0.05, 'grip', [-0.3, 0, 0]),
    B(0.07, 0.09, 0.22, 0, 0.02, 0.2), B(0.05, 0.09, 0.09, 0, -0.08, -0.15, 'accent'), B(0.04, 0.05, 0.1, 0, 0.12, -0.08, 'dark'),
  ], muzzle: [0, 0.04, -0.68], adsY: -0.13, mag: 6 },
  p17: { color: 0x2a2d35, parts: [
    B(0.04, 0.05, 0.2, 0, 0.04, -0.06), B(0.036, 0.04, 0.17, 0, 0.0, -0.06, 'dark'), B(0.036, 0.11, 0.05, 0, -0.05, 0.02, 'grip', [-0.25, 0, 0]),
    B(0.042, 0.008, 0.16, 0, 0.068, -0.06, 'accent'), C(0.008, 0.02, 0, 0.04, -0.17),
  ], muzzle: [0, 0.04, -0.18], adsY: -0.075, mag: 1 },
  widow: { color: 0x6b5a44, parts: [
    C(0.03, 0.08, 0, 0.03, -0.06, 'dark'), C(0.014, 0.22, 0, 0.05, -0.2, 'body'), B(0.03, 0.04, 0.12, 0, 0.05, -0.04),
    B(0.036, 0.12, 0.05, 0, -0.04, 0.04, 'grip', [-0.45, 0, 0]), B(0.006, 0.02, 0.01, 0, 0.08, -0.3, 'accent'), B(0.032, 0.01, 0.1, 0, 0.07, -0.05, 'accent'),
  ], muzzle: [0, 0.05, -0.32], adsY: -0.08, mag: -1 },
  viper: { color: 0x2e4a2a, parts: [
    B(0.045, 0.07, 0.22, 0, 0.03, -0.07), C(0.012, 0.06, 0, 0.04, -0.2), B(0.04, 0.2, 0.045, 0, -0.08, 0.0, 'dark'),
    B(0.036, 0.1, 0.04, 0, -0.06, -0.12, 'grip', [0.2, 0, 0]), B(0.047, 0.01, 0.18, 0, 0.068, -0.07, 'accent'),
  ], muzzle: [0, 0.04, -0.24], adsY: -0.085, mag: 2 },
  thunder: { color: 0x8a8f99, parts: [
    B(0.055, 0.075, 0.28, 0, 0.04, -0.1), B(0.05, 0.05, 0.24, 0, -0.01, -0.1, 'dark'), C(0.02, 0.06, 0, 0.04, -0.25, 'dark'),
    B(0.042, 0.13, 0.055, 0, -0.05, 0.03, 'grip', [-0.25, 0, 0]), B(0.057, 0.012, 0.22, 0, 0.085, -0.1, 'accent'), B(0.01, 0.025, 0.02, 0, 0.09, -0.22, 'accent'),
  ], muzzle: [0, 0.04, -0.28], adsY: -0.095, mag: 1 },
  knife: { color: 0x2b2b33, melee: true, parts: [
    B(0.03, 0.035, 0.12, 0, 0, 0.04, 'grip'), B(0.05, 0.02, 0.02, 0, 0, -0.03, 'dark'), B(0.008, 0.04, 0.2, 0, 0.005, -0.14, 'blade'), B(0.009, 0.006, 0.2, 0, 0.025, -0.14, 'accent'),
  ], muzzle: [0, 0, -0.24] },
  dagger: { color: 0x40302a, melee: true, parts: [
    B(0.028, 0.03, 0.1, 0, 0, 0.03, 'grip'), B(0.045, 0.015, 0.015, 0, 0, -0.025, 'accent'), B(0.006, 0.035, 0.16, 0, 0, -0.11, 'blade'),
  ], muzzle: [0, 0, -0.19] },
  katana: { color: 0x1a1a22, melee: true, parts: [
    B(0.03, 0.035, 0.24, 0, 0, 0.08, 'grip'), B(0.07, 0.012, 0.07, 0, 0, -0.05, 'accent'), B(0.008, 0.045, 0.78, 0, 0.01, -0.45, 'blade'), B(0.009, 0.008, 0.78, 0, 0.035, -0.45, 'accent'),
  ], muzzle: [0, 0, -0.84] },
  gauntlet: { color: 0x3a3f4a, melee: true, parts: [
    B(0.1, 0.1, 0.18, 0, 0, -0.04), B(0.11, 0.05, 0.06, 0, 0.0, -0.15, 'dark'), B(0.112, 0.02, 0.16, 0, 0.055, -0.04, 'accent'),
    C(0.03, 0.12, 0.04, -0.05, -0.02, 'accent'), C(0.03, 0.12, -0.04, -0.05, -0.02, 'accent'),
  ], muzzle: [0, 0, -0.2] },
  havoc: { color: 0x3f4a38, parts: [
    C(0.06, 0.8, 0.0, 0.08, -0.15, 'body'), C(0.068, 0.1, 0, 0.08, -0.55, 'dark'), C(0.07, 0.08, 0, 0.08, 0.24, 'dark'),
    B(0.045, 0.12, 0.06, 0, -0.04, -0.05, 'grip', [-0.2, 0, 0]), B(0.04, 0.1, 0.05, 0, -0.03, -0.3, 'grip'), B(0.05, 0.06, 0.12, -0.08, 0.12, -0.15, 'dark'),
    B(0.03, 0.03, 0.005, -0.08, 0.13, -0.21, 'glass'), B(0.124, 0.015, 0.3, 0, 0.14, -0.15, 'accent'),
  ], muzzle: [0, 0.08, -0.6], adsY: -0.2, adsX: 0.08, mag: -1 },
  bouncer: { color: 0x6a4a2a, parts: [
    C(0.045, 0.38, 0, 0.04, -0.3, 'dark'), ['c', [0.07, 0.14], [0, 0.0, -0.06], 'body'], B(0.06, 0.08, 0.2, 0, 0.05, 0.05),
    B(0.045, 0.12, 0.05, 0, -0.07, 0.08, 'grip', [-0.3, 0, 0]), B(0.05, 0.08, 0.24, 0, 0.03, 0.26), B(0.062, 0.012, 0.22, 0, 0.09, -0.05, 'accent'),
  ], muzzle: [0, 0.04, -0.5], adsY: -0.12, mag: 1 },
  detonator: { color: 0x2c2c34, parts: [
    B(0.05, 0.07, 0.5, 0, 0.03, -0.15), B(0.5, 0.02, 0.04, 0, 0.05, -0.38, 'dark'), B(0.012, 0.012, 0.42, 0, 0.065, -0.22, 'accent'),
    B(0.04, 0.12, 0.05, 0, -0.06, 0.03, 'grip', [-0.3, 0, 0]), B(0.05, 0.09, 0.2, 0, 0.0, 0.2), B(0.012, 0.012, 0.3, 0, 0.07, -0.5, 'blade'),
  ], muzzle: [0, 0.07, -0.65], adsY: -0.115, mag: -1 },
  hookblade: { color: 0x2a1a1f, melee: false, parts: [
    B(0.06, 0.07, 0.2, 0, 0.02, -0.04), C(0.03, 0.16, 0, 0.03, -0.2, 'dark'), ['b', [0.08, 0.02, 0.08], [0, 0.03, -0.3], 'accent', [0, 0.785, 0]],
    B(0.006, 0.03, 0.18, 0.05, -0.03, -0.12, 'blade'), B(0.04, 0.1, 0.05, 0, -0.05, 0.03, 'grip', [-0.25, 0, 0]),
  ], muzzle: [0, 0.03, -0.32], adsY: -0.09, mag: -1 },
};

const sharedGeo = { b: new THREE.BoxGeometry(1, 1, 1), c: new THREE.CylinderGeometry(1, 1, 1, 14), s: new THREE.SphereGeometry(1, 14, 10) };

export function weaponMaterials(id, skinId) {
  const def = MODELS[id] || MODELS.vx9;
  const skin = SKINS[skinId] && SKINS[skinId].color !== null ? SKINS[skinId] : null;
  const tracer = (WEAPONS[id] && WEAPONS[id].tracer) || 0x22e0ff;
  const accent = skin && skin.emissive ? skin.emissive : tracer;
  return {
    body: new THREE.MeshStandardMaterial({ color: skin ? skin.color : def.color, roughness: skin?.rough ?? 0.45, metalness: skin?.metal ?? 0.55, emissive: skin?.emissive ? new THREE.Color(skin.emissive).multiplyScalar(0.08) : 0x000000 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.38, metalness: 0.75 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x33353f, roughness: 0.85, metalness: 0.1 }),
    accent: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.6, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x66ffee, emissive: 0x22ccbb, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7 }),
    blade: new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.18, metalness: 1.0 }),
  };
}

/** Build a weapon mesh. Returns a Group with userData.muzzle (local Vector3) and handling offsets. */
export function buildWeapon(id, skinId = 'default', { shadows = false } = {}) {
  const def = MODELS[id] || MODELS.vx9;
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
    id, muzzle: new THREE.Vector3(...def.muzzle), adsY: def.adsY ?? -0.1, adsX: def.adsX || 0, melee: !!def.melee,
    mag: magMesh, magBase: magMesh ? magMesh.position.clone() : null, mats,
  };
  return g;
}

export function disposeWeapon(g) {
  for (const m of Object.values(g.userData.mats || {})) m.dispose();
}
