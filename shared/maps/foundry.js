// FOUNDRY — a mirrored industrial yard at sunset.
//   Centre: furnace pit with a smelter tower, cross bridges and pads out.
//   Quadrants: container rows forming clear lanes, a silo in each corner.
//   Upper level: perimeter catwalk (y=7), two crossing catwalks (y=13), roof trusses (y=22) to grapple.
import { MapBuilder } from './builder.js';

export default function buildFoundry() {
  const m = new MapBuilder(4242);
  const E = 48;

  // ---------- Ground with the pit cut out ----------
  m.mm(-E, -1, -E, E, 0, -8, 'ground');
  m.mm(-E, -1, 8, E, 0, E, 'ground');
  m.mm(-E, -1, -8, -8, 0, 8, 'ground');
  m.mm(8, -1, -8, E, 0, 8, 'ground');
  // painted lane lines on the two main axes
  for (const s of [-1, 1]) {
    m.deco(s * 28, 0.01, 0, 40, 0.02, 0.25, 'paint');
    m.deco(0, 0.01, s * 28, 0.25, 0.02, 40, 'paint');
  }

  // ---------- Furnace pit ----------
  m.mm(-8, -9, -8, 8, -8, 8, 'metal');
  m.mm(-9, -8, -9, 9, -1, -8, 'wall');
  m.mm(-9, -8, 8, 9, -1, 9, 'wall');
  m.mm(-9, -8, -8, -8, -1, 8, 'wall');
  m.mm(8, -8, -8, 9, -1, 8, 'wall');
  m.deco(0, -7.97, 0, 15.8, 0.04, 15.8, 'lava');
  m.box(0, -8, 0, 5, 28, 5, 'tank');
  const cap = m.box(0, 20, 0, 8, 0.5, 8, 'metal');
  m.edgeGlow(cap, 'glow');
  for (const s of [-1, 1]) {
    m.mm(s * 2.5, -0.4, -1.2, s * 8, 0, 1.2, 'grate');
    m.mm(-1.2, -0.4, s * 2.5, 1.2, 0, s * 8, 'grate');
  }
  m.mirror4((sx, sz) => m.pad(sx * 5.4, -8, sz * 5.4, 2.6, 2.6, [0, 22, 0]));
  m.light(0, -4, 0, 0xff5a1f, 50, 26);

  // ---------- Perimeter walls ----------
  for (const s of [-1, 1]) {
    m.mm(-E - 2, -1, s * E, E + 2, 18, s * (E + 2), 'wall');
    m.mm(s * E, -1, -E, s * (E + 2), 18, E, 'wall');
    m.mm(-E - 2, 18, s * E, E + 2, 120, s * (E + 2), 'invisible');
    m.mm(s * E, 18, -E, s * (E + 2), 120, E, 'invisible');
    m.deco(0, 12, s * (E - 0.03), 2 * E, 0.3, 0.06, 'glow');
    m.deco(s * (E - 0.03), 12, 0, 0.06, 0.3, 2 * E, 'glow');
  }

  // ---------- Perimeter catwalk (y = 7) ----------
  for (const s of [-1, 1]) {
    m.edgeGlow(m.mm(s * 45, 6.6, -E, s * E, 7, E, 'grate'), 'glow', 0.06);
    m.edgeGlow(m.mm(-45, 6.6, s * 45, 45, 7, s * E, 'grate'), 'glow', 0.06);
  }
  for (const a of [-36, -24, -12, 12, 24, 36]) {
    for (const s of [-1, 1]) { m.box(s * 46.5, 0, a, 0.5, 6.6, 0.5, 'metal'); m.box(a, 0, s * 46.5, 0.5, 6.6, 0.5, 'metal'); }
  }
  m.mirror4((sx, sz) => m.stairs(sx * 43.5, 0, sz * 6, 3, 0.5, 0.7, 14, [0, sz], 'grate'));
  // wall-side pads straight up onto the catwalk
  for (const [x, z, vx, vz] of [[42.8, 0, 3, 0], [-42.8, 0, -3, 0], [0, 42.8, 0, 3], [0, -42.8, 0, -3]]) m.pad(x, 0, z, 2.6, 2.6, [vx, 17, vz]);

  // ---------- Crossing catwalks (y = 13) and roof trusses (y = 22) ----------
  for (const s of [-1, 1]) {
    m.edgeGlow(m.mm(-45, 12.6, s * 20 - 1.25, 45, 13, s * 20 + 1.25, 'grate'), 'glow', 0.06);
    for (const x of [-30, -14, 14, 30]) m.box(x, 0, s * 20, 0.6, 12.6, 0.6, 'metal');
  }
  for (const z of [-24, 0, 24]) m.mm(-E, 22, z - 0.6, E, 23.2, z + 0.6, 'beam');
  for (const x of [-24, 24]) m.mm(x - 0.6, 23.2, -E, x + 0.6, 24.4, E, 'beam');
  for (const [x, z] of [[-24, -24], [24, 24], [-24, 24], [24, -24]]) m.light(x, 20, z, 0xffd28a, 16, 34);

  // ---------- Silos ----------
  m.mirror4((sx, sz) => {
    m.box(sx * 38, 0, sz * 38, 7, 16, 7, 'tank');
    m.deco(sx * 38, 15.6, sz * 38, 7.2, 0.4, 7.2, 'glow');
    for (let y = 4; y < 15; y += 4) m.box(sx * 33.9, y, sz * 38, 1.2, 0.35, 3, 'metal');
  });

  // ---------- Containers (mirrored rows) ----------
  const C = (x, y, z, alongZ, mat) => (alongZ ? m.box(x, y, z, 2.5, 2.6, 6.1, mat) : m.box(x, y, z, 6.1, 2.6, 2.5, mat));
  m.mirror4((sx, sz) => {
    const mat = sx * sz > 0 ? 'crate' : 'crateB';
    // row along x at z = 16: a two-high stack and a single, with a lane between
    C(sx * 17, 0, sz * 16, false, mat); C(sx * 17, 2.6, sz * 16, false, 'crateC');
    C(sx * 29, 0, sz * 16, false, mat);
    // row along z at x = 16 / 24 / 31
    C(sx * 16, 0, sz * 28, true, mat);
    C(sx * 24, 0, sz * 30, true, 'crateC'); C(sx * 24, 2.6, sz * 30, true, mat);
    C(sx * 31, 0, sz * 26, true, mat);
  });
  // low cover on the main lanes
  for (const [x, z] of [[24, 1.5], [24, -1.5], [-24, 1.5], [-24, -1.5], [1.5, 24], [-1.5, 24], [1.5, -24], [-1.5, -24]]) m.box(x, 0, z, 1.2, 1.2, 1.2, 'crateC');

  // ---------- Spawns ----------
  const face = (x, z) => Math.atan2(x, z);
  m.mirror4((sx, sz) => {
    m.spawn(sx * 24, 0, sz * 8, face(sx * 24, sz * 8));
    m.spawn(sx * 8, 0, sz * 24, face(sx * 8, sz * 24));
    m.spawn(sx * 46.5, 7, sz * 30, face(sx * 46.5, sz * 30));
    m.spawn(sx * 30, 7, sz * 46.5, face(sx * 30, sz * 46.5));
  });

  return m.build({
    id: 'foundry',
    name: 'Foundry',
    desc: 'Mirrored industrial yard: furnace pit, container lanes, catwalks and trusses.',
    killY: -30,
    theme: {
      skyTop: 0x22355e, skyBottom: 0xff9a5c, horizon: 0xffc58a, fog: 0x8a6a5c, fogNear: 50, fogFar: 200,
      ambient: 0xc8b2a0, ambientIntensity: 1.25, sun: 0xffcf9a, sunIntensity: 2.0, sunDir: [0.6, 0.55, -0.4], bloom: 0.35,
      stars: false, rain: false, dust: false,
      mats: {
        ground: [0x5b5650, 0.95, 0.05], wall: [0x8d857b, 0.85, 0.05], metal: [0x6f747c, 0.4, 0.8], grate: [0x454a52, 0.5, 0.8],
        tank: [0xa3a9b0, 0.35, 0.85], beam: [0xd9822b, 0.5, 0.6], crate: [0xb4452f, 0.7, 0.3], crateB: [0x2f6bb0, 0.7, 0.3],
        crateC: [0xd4a63e, 0.7, 0.3], glow: [0xffd28a, 0, 0, 0xffb347, 1.8], lava: [0xff5a1f, 0, 0, 0xff4a10, 2.5],
        paint: [0xf2e6c8, 0, 0, 0xf2e6c8, 0.35], pad: [0x00ffa3, 0, 0, 0x00ffa3, 2.5],
      },
    },
  });
}
