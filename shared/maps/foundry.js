// FOUNDRY — a sunset-lit industrial yard: furnace pit, container stacks,
// catwalks, drainage trenches and roof trusses to swing from.
import { MapBuilder } from './builder.js';

export default function buildFoundry() {
  const m = new MapBuilder(4242);
  const E = 54;

  // ---------- Ground with pit and trenches cut out ----------
  m.mm(-E, -1, -E, E, 0, -34, 'ground');
  m.mm(-E, -1, -34, -40, 0, -30, 'ground');
  m.mm(40, -1, -34, E, 0, -30, 'ground');
  m.mm(-E, -1, -30, E, 0, -10, 'ground');
  m.mm(-E, -1, -10, -10, 0, 10, 'ground');
  m.mm(10, -1, -10, E, 0, 10, 'ground');
  m.mm(-E, -1, 10, E, 0, 30, 'ground');
  m.mm(-E, -1, 30, -40, 0, 34, 'ground');
  m.mm(40, -1, 30, E, 0, 34, 'ground');
  m.mm(-E, -1, 34, E, 0, E, 'ground');

  // ---------- Perimeter walls ----------
  m.mm(-E - 2, -1, -E - 2, E + 2, 22, -E, 'wall');
  m.mm(-E - 2, -1, E, E + 2, 22, E + 2, 'wall');
  m.mm(-E - 2, -1, -E, -E, 22, E, 'wall');
  m.mm(E, -1, -E, E + 2, 22, E, 'wall');
  for (const s of [-1, 1]) {
    m.mm(-E - 2, 22, s * E, E + 2, 120, s * (E + 2), 'invisible');
    m.mm(s * E, 22, -E, s * (E + 2), 120, E, 'invisible');
  }
  m.mm(-E, 60, -E, E, 61, E, 'invisible'); // ceiling
  for (let a = -48; a <= 48; a += 16) {
    for (const z of [-E + 0.02, E - 0.02]) m.deco(a, 14, z, 10, 0.4, 0.1, 'glow');
    for (const x of [-E + 0.02, E - 0.02]) m.deco(x, 14, a, 0.1, 0.4, 10, 'glow');
  }

  // ---------- Furnace pit ----------
  m.mm(-10, -11, -10, 10, -10, 10, 'metal');
  m.mm(-11, -10, -11, 11, -1, -10, 'wall');
  m.mm(-11, -10, 10, 11, -1, 11, 'wall');
  m.mm(-11, -10, -10, -10, -1, 10, 'wall');
  m.mm(10, -10, -10, 11, -1, 10, 'wall');
  m.box(0, -10, 0, 6, 36, 6, 'tank'); // smelter stack
  m.box(0, 26, 0, 8, 0.6, 8, 'metal'); // stack cap platform
  m.mm(-10, -0.5, -1.25, -3, 0, 1.25, 'grate');
  m.mm(3, -0.5, -1.25, 10, 0, 1.25, 'grate');
  m.mm(-1.25, -0.5, -10, 1.25, 0, -3, 'grate');
  m.mm(-1.25, -0.5, 3, 1.25, 0, 10, 'grate');
  for (const [x, z] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) m.pad(x, -10, z, 3, 3, [0, 24, 0]);
  m.deco(0, -9.95, 0, 19.8, 0.05, 19.8, 'lava');
  m.light(0, -6, 0, 0xff5a1f, 60, 30);
  m.light(0, 20, 0, 0xff8a3d, 30, 30);

  // ---------- Trenches ----------
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? 30 : -34, z1 = z0 + 4;
    m.mm(-40, -5, z0, 40, -4, z1, 'metal');
    m.mm(-40, -4, z0 - 1, 40, -1, z0, 'wall');
    m.mm(-40, -4, z1, 40, -1, z1 + 1, 'wall');
    m.mm(-41, -4, z0, -40, -1, z1, 'wall');
    m.mm(40, -4, z0, 41, -1, z1, 'wall');
    m.stairs(-40, -4, z0 + 2, 4, 0.5, 0.7, 8, [1, 0], 'grate');
    m.stairs(40, -4, z0 + 2, 4, 0.5, 0.7, 8, [-1, 0], 'grate');
    m.pad(0, -4, z0 + 2, 3, 3, [0, 15, 0]);
    m.deco(0, -3.2, z0 + 0.02, 78, 0.1, 0.05, 'glow');
  }

  // ---------- Perimeter catwalks (y=8) ----------
  m.mm(-52, 7.6, -52, -49, 8, 52, 'grate');
  m.mm(49, 7.6, -52, 52, 8, 52, 'grate');
  m.mm(-49, 7.6, -52, 49, 8, -49, 'grate');
  m.mm(-49, 7.6, 49, 49, 8, 52, 'grate');
  m.stairs(-47.5, 0, 0, 3, 0.5, 0.6, 16, [0, 1], 'grate');
  m.stairs(47.5, 0, 0, 3, 0.5, 0.6, 16, [0, -1], 'grate');
  for (let a = -40; a <= 40; a += 20) {
    for (const [x, z] of [[-50.5, a], [50.5, a], [a, -50.5], [a, 50.5]]) m.box(x, 0, z, 0.6, 7.6, 0.6, 'metal');
  }

  // ---------- Upper crossing catwalks (y=14) ----------
  for (const z of [-20, 20]) {
    m.mm(-49, 13.6, z - 1.25, 49, 14, z + 1.25, 'grate');
    for (const x of [-12, 12, -36, 36]) m.box(x, 0, z, 0.8, 13.6, 0.8, 'metal');
  }

  // ---------- Roof trusses (grapple) ----------
  for (const z of [-30, 0, 30]) m.mm(-E, 24, z - 0.6, E, 25.2, z + 0.6, 'beam');
  for (const x of [-30, 30]) m.mm(x - 0.6, 25.2, -E, x + 0.6, 26.4, E, 'beam');
  for (const x of [-30, 0, 30]) for (const z of [-30, 0, 30]) m.light(x, 23, z, 0xffd28a, 14, 30);

  // ---------- Silos ----------
  m.box(-42, 0, -42, 9, 18, 9, 'tank');
  m.box(42, 0, 42, 9, 18, 9, 'tank');
  for (const [x, z] of [[-42, -42], [42, 42]]) {
    for (let y = 4; y < 17; y += 4.5) m.box(x + (x > 0 ? -5.1 : 5.1), y, z, 1.2, 0.35, 3, 'metal');
  }

  // ---------- Hollow climbing shafts ----------
  const shaft = (cx, cz, doorSide) => {
    const o = 2.2, t = 0.6, H = 20;
    const walls = {
      nx: [cx - o, cx - o + t, cz - o, cz + o],
      px: [cx + o - t, cx + o, cz - o, cz + o],
      nz: [cx - o + t, cx + o - t, cz - o, cz - o + t],
      pz: [cx - o + t, cx + o - t, cz + o - t, cz + o],
    };
    for (const [k, [x0, x1, z0, z1]] of Object.entries(walls)) {
      if (k === doorSide) {
        if (k === 'nx' || k === 'px') {
          m.mm(x0, 0, z0, x1, H, cz - 0.8, 'wall');
          m.mm(x0, 0, cz + 0.8, x1, H, z1, 'wall');
          m.mm(x0, 2.4, cz - 0.8, x1, H, cz + 0.8, 'wall');
        } else {
          m.mm(x0, 0, z0, cx - 0.8, H, z1, 'wall');
          m.mm(cx + 0.8, 0, z0, x1, H, z1, 'wall');
          m.mm(cx - 0.8, 2.4, z0, cx + 0.8, H, z1, 'wall');
        }
      } else m.mm(x0, 0, z0, x1, H, z1, 'wall');
    }
    m.deco(cx, 0.05, cz, 2.8, 0.05, 2.8, 'pad');
    m.light(cx, 18, cz, 0x6cf2ff, 12, 14);
  };
  shaft(42, -42, 'nx');
  shaft(-42, 42, 'px');

  // ---------- Containers ----------
  const C = (x, y, z, rotZ, mat = 'crate') => (rotZ ? m.box(x, y, z, 2.5, 2.6, 6.1, mat) : m.box(x, y, z, 6.1, 2.6, 2.5, mat));
  C(-30, 0, -20, 0); C(-30, 2.6, -20, 0, 'crateB');
  C(-22, 0, -14, 0, 'crateC');
  C(-38, 0, -12, 1);
  C(30, 0, 20, 0, 'crateB'); C(30, 2.6, 20, 0);
  C(22, 0, 14, 0, 'crateC');
  C(38, 0, 12, 1, 'crateB');
  C(-25, 0, 18, 1, 'crateC'); C(-21.5, 0, 22, 1);
  C(25, 0, -18, 0); C(25, 2.6, -18, 0, 'crateC'); C(25, 5.2, -18, 0, 'crateB');
  C(-44, 0, -8, 1, 'crateB'); C(44, 0, 8, 1);
  C(0, 0, 46, 0, 'crateC'); C(0, 0, -46, 0);
  C(-14, 0, 40, 1); C(14, 0, -40, 1, 'crateC');
  C(-36, 0, 22, 0, 'crateB'); C(36, 0, -24, 0, 'crateC');
  // low cover blocks for vaulting
  for (const [x, z] of [[-18, 0], [18, 0], [0, -18], [0, 18]]) m.box(x, 0, z, 1.2, 1.1, 4, 'wall');

  // ---------- Spawns ----------
  const sp = [
    [-16, 0, -5, Math.PI / 2], [16, 0, 5, -Math.PI / 2], [-5, 0, -16, 0], [5, 0, 16, Math.PI],
    [-46, 0, -24, -Math.PI / 2], [46, 0, 24, Math.PI / 2], [-24, 0, 46, Math.PI], [24, 0, -46, 0],
    [-50.5, 8, -30, 0], [50.5, 8, 30, Math.PI], [-30, 8, 50.5, Math.PI], [30, 8, -50.5, 0],
    [-46, 0, 32, -Math.PI / 2], [46, 0, -32, Math.PI / 2],
  ];
  for (const s of sp) m.spawn(...s);

  return m.build({
    id: 'foundry',
    name: 'Foundry',
    desc: 'Industrial yard at dusk: furnace pit, container lanes, catwalks and trusses.',
    killY: -30,
    theme: {
      skyTop: 0x1b2a4a, skyBottom: 0xff8a4c, horizon: 0xffb36b, fog: 0x6b4a46, fogNear: 40, fogFar: 190,
      ambient: 0xb89c8a, ambientIntensity: 1.2, sun: 0xffc48a, sunIntensity: 2.2, sunDir: [0.6, 0.55, -0.4], bloom: 0.45,
      stars: false, rain: false, dust: true,
      mats: {
        ground: [0x4a4440, 0.95, 0.05], wall: [0x5a5450, 0.85, 0.1], metal: [0x6c6f75, 0.4, 0.85], grate: [0x3c4046, 0.5, 0.8],
        tank: [0x8a8f96, 0.35, 0.9], beam: [0xd9822b, 0.5, 0.7], crate: [0xb8452c, 0.7, 0.3], crateB: [0x2c6db8, 0.7, 0.3],
        crateC: [0xd0a23a, 0.7, 0.3], glow: [0xffd28a, 0, 0, 0xffb347, 2.5], lava: [0xff5a1f, 0, 0, 0xff4a10, 3],
        pad: [0x00ffa3, 0, 0, 0x00ffa3, 3],
      },
    },
  });
}
