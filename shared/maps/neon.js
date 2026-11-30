// NEON PLAZA — a symmetrical night-city square.
//   Centre: sunken plaza, jump pads onto the rooftops and a floating halo ring.
//   Ring 1: inner street with low cover.   Ring 2: four rooftop blocks (y=10) and
//   four corner towers (y=26) linked by balconies, with 6 m wall-run alleys between.
//   Ring 3: outer street. Below: a straight metro tunnel with pads back up.
import { MapBuilder } from './builder.js';

export default function buildNeon() {
  const m = new MapBuilder(1337);
  const E = 56;

  // ---------- Ground (3 m slab) with the plaza and tunnel openings cut out ----------
  m.mm(-E, -3, -E, E, 0, -12, 'ground');
  m.mm(-E, -3, 12, E, 0, E, 'ground');
  for (const s of [-1, 1]) {
    const a = (v) => s * v;
    m.mm(a(12), -3, -12, a(E), 0, -3, 'ground');
    m.mm(a(12), -3, 3, a(E), 0, 12, 'ground');
    m.mm(a(12), -3, -3, a(14), 0, 3, 'ground');
    m.mm(a(18), -3, -3, a(46), 0, 3, 'ground');
    m.mm(a(50), -3, -3, a(E), 0, 3, 'ground');
    // guard rails along the tunnel openings
    for (const [x0, x1] of [[14, 18], [46, 50]]) {
      m.mm(a(x0), 0, -3.3, a(x1), 0.9, -3, 'trim');
      m.mm(a(x0), 0, 3, a(x1), 0.9, 3.3, 'trim');
    }
  }

  // ---------- Metro tunnel ----------
  m.mm(-52, -10, -3, 52, -9, 3, 'metal');
  m.mm(-52, -9, -4, 52, -3, -3, 'panel');
  m.mm(-52, -9, 3, 52, -3, 4, 'panel');
  m.mm(-52, -9, -3, -51, -3, 3, 'panel');
  m.mm(51, -9, -3, 52, -3, 3, 'panel');
  for (const x of [-48, -16, 16, 48]) m.pad(x, -9, 0, 3, 3, [0, 21, 0]);
  for (const z of [-2.95, 2.95]) m.deco(0, -4.2, z, 102, 0.1, 0.06, z < 0 ? 'neonA' : 'neonB');
  for (let x = -44; x <= 44; x += 8) m.deco(x, -3.06, 0, 3, 0.06, 1, 'shop');
  for (const x of [-32, 0, 32]) m.box(x, -9, 0, 1.2, 1.1, 3.6, 'trim'); // cover blocks in the tunnel
  m.light(-30, -5, 0, 0x22e0ff, 18, 26);
  m.light(30, -5, 0, 0xff2bd6, 18, 26);

  // ---------- Sunken plaza ----------
  m.mm(-12, -3, -12, 12, -2, 12, 'plaza');
  m.pad(0, -2, 0, 3, 3, [0, 27, 0]); // up to the halo
  m.pad(0, -2, -9, 2.6, 2.6, [0, 24, -13]); // onto the rooftop blocks
  m.pad(0, -2, 9, 2.6, 2.6, [0, 24, 13]);
  m.pad(-9, -2, 0, 2.6, 2.6, [-13, 24, 0]);
  m.pad(9, -2, 0, 2.6, 2.6, [13, 24, 0]);
  // pinwheel stairs out of the plaza
  m.stairs(-7, -2, -8, 4, 0.5, 0.9, 4, [0, -1], 'trim');
  m.stairs(7, -2, 8, 4, 0.5, 0.9, 4, [0, 1], 'trim');
  m.stairs(8, -2, -7, 4, 0.5, 0.9, 4, [1, 0], 'trim');
  m.stairs(-8, -2, 7, 4, 0.5, 0.9, 4, [-1, 0], 'trim');
  m.box4(5.5, -2, 5.5, 2.6, 1.1, 2.6, 'planter');
  // halo ring above the plaza (dash or grapple onto it from the centre pad)
  for (const [x, z, w, d] of [[0, -5.5, 13, 3], [0, 5.5, 13, 3], [-5.5, 0, 3, 8], [5.5, 0, 3, 8]]) {
    const b = m.box(x, 12.6, z, w, 0.4, d, 'halo');
    m.edgeGlow(b, 'neonA');
  }
  m.light(0, 10, 0, 0x22e0ff, 40, 45);

  // ---------- Inner street cover ----------
  m.box4(16, 0, 9, 1, 1.1, 3.4, 'trim');
  m.box4(9, 0, 16, 3.4, 1.1, 1, 'trim');
  m.mirror4((sx, sz) => { m.deco(sx * 12.15, 0, sz * 12.15, 0.3, 0.3, 0.3, 'neonA'); });

  // ---------- Rooftop blocks (y = 10) ----------
  const blocks = [
    m.box(32, 0, 0, 16, 10, 40, 'concrete'), m.box(-32, 0, 0, 16, 10, 40, 'concrete'),
    m.box(0, 0, 32, 40, 10, 16, 'concrete'), m.box(0, 0, -32, 40, 10, 16, 'concrete'),
  ];
  blocks.forEach((b, i) => m.edgeGlow(b, i < 2 ? 'neonA' : 'neonB'));
  // shopfronts on the plaza-facing side of each block
  for (let a = -15; a <= 15; a += 6) {
    for (const s of [-1, 1]) {
      m.deco(s * 23.97, 0.5, a, 0.06, 2.1, 3.6, 'shop');
      m.deco(a, 0.5, s * 23.97, 3.6, 2.1, 0.06, 'shop');
    }
  }
  for (const s of [-1, 1]) { // sign band above the shops
    m.deco(s * 23.96, 3.2, 0, 0.06, 0.14, 34, s > 0 ? 'neonA' : 'neonB');
    m.deco(0, 3.2, s * 23.96, 34, 0.14, 0.06, s > 0 ? 'neonB' : 'neonA');
  }
  // rooftop cover: a stair hut and two vents per roof
  for (const [x, z, rot] of [[32, 0, 0], [-32, 0, 0], [0, 32, 1], [0, -32, 1]]) {
    m.box(x, 10, z, rot ? 5 : 4, 2.6, rot ? 4 : 5, 'panel');
    for (const o of [-12, 12]) m.box(rot ? x + o : x, 10, rot ? z : z + o, 2, 1.2, 2, 'metal');
  }

  // ---------- Corner towers (y = 26) with balconies at y = 10 ----------
  m.mirror4((sx, sz) => {
    const t = m.box(sx * 35, 0, sz * 35, 18, 26, 18, 'tower');
    m.edgeGlow(t, sx * sz > 0 ? 'neonB' : 'neonA');
    // balconies facing the alleys, joined at the corner
    m.box(sx * 34, 9.6, sz * 25, 16, 0.4, 2, 'trim');
    m.box(sx * 25, 9.6, sz * 34, 2, 0.4, 16, 'trim');
    m.box(sx * 25, 9.6, sz * 25, 2, 0.4, 2, 'trim');
    // alley-junction pad up to the balcony corner
    m.pad(sx * 22.6, 0, sz * 22.6, 2.4, 2.4, [sx * 1.6, 21, sz * 1.6]);
    // antenna mast on the roof: a grapple point
    m.box(sx * 35, 26, sz * 35, 0.5, 9, 0.5, 'metal');
    m.deco(sx * 35, 34.8, sz * 35, 0.7, 0.4, 0.7, sx * sz > 0 ? 'neonB' : 'neonA');
    // vertical light strips on the outer corners
    m.deco(sx * 44.05, 0.5, sz * 44.05, 0.12, 25, 0.12, 'neonA');
  });
  for (const [x, z] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) {
    const b = m.box(x, 20, z, 3.2, 0.5, 3.2, 'anchor');
    m.edgeGlow(b, 'neonB');
  }

  // ---------- Outer street ----------
  m.box4(50, 0, 22, 2, 1.5, 4.4, 'car');
  m.box4(22, 0, 50, 4.4, 1.5, 2, 'car');
  for (const [x, z, w, d] of [[0, 50.5, 6, 1.6], [0, -50.5, 6, 1.6], [52.5, 0, 1.6, 6], [-52.5, 0, 1.6, 6]]) {
    m.box(x, 0, z, w, 2.4, d, 'panel');
    m.box(x, 2.4, z, w + 0.6, 0.25, d + 0.6, 'metal');
  }

  // ---------- Boundary ----------
  for (const s of [-1, 1]) {
    m.mm(-E - 2, -3, s * E, E + 2, 22, s * (E + 2), 'wall');
    m.mm(s * E, -3, -E, s * (E + 2), 22, E, 'wall');
    m.deco(0, 8, s * (E - 0.03), 2 * E, 0.12, 0.06, 'neonB');
    m.deco(s * (E - 0.03), 8, 0, 0.06, 0.12, 2 * E, 'neonA');
    m.mm(-E - 2, 22, s * E, E + 2, 140, s * (E + 2), 'invisible');
    m.mm(s * E, 22, -E, s * (E + 2), 140, E, 'invisible');
  }
  m.light(32, 14, 32, 0xff2bd6, 30, 40);
  m.light(-32, 14, -32, 0xff2bd6, 30, 40);
  m.light(-32, 14, 32, 0x22e0ff, 30, 40);
  m.light(32, 14, -32, 0x22e0ff, 30, 40);

  // ---------- Spawns (all facing the centre) ----------
  const face = (x, z) => Math.atan2(x, z);
  for (const [x, z] of [[16, 5], [5, 16], [50, 10], [10, 50]]) {
    m.mirror4((sx, sz) => m.spawn(sx * x, 0, sz * z, face(sx * x, sz * z)));
  }

  return m.build({
    id: 'neon',
    name: 'Neon Plaza',
    desc: 'Night-city square: sunken plaza, rooftop loop, wall-run alleys and a metro below.',
    killY: -30,
    theme: {
      skyTop: 0x070818, skyBottom: 0x1d1440, horizon: 0xff3fa4, fog: 0x15112b, fogNear: 45, fogFar: 210,
      ambient: 0x8a86c0, ambientIntensity: 1.2, sun: 0xb0bcff, sunIntensity: 0.7, sunDir: [-0.4, 1, 0.3], bloom: 0.5, envIntensity: 0.25,
      stars: true, rain: false, tiles: { tower: 14 },
      mats: {
        ground: [0x2a2e44, 0.85, 0.15], plaza: [0x3a3f5e, 0.7, 0.2], concrete: [0x30345a, 0.8, 0.1],
        tower: [0x1f2238, 0.7, 0.2, 0xffffff, 0.4, 'windows'], wall: [0x1b1d30, 0.85, 0.1], trim: [0x4c5280, 0.55, 0.35],
        metal: [0x707898, 0.4, 0.7], panel: [0x404a70, 0.6, 0.3], car: [0x2c3c60, 0.3, 0.6], plate: [0xa9b3e0, 0.35, 0.4],
        planter: [0x2f6b5a, 0.8, 0.1], halo: [0x3c4470, 0.4, 0.5],
        neonA: [0x22e0ff, 0, 0, 0x22e0ff, 1.5], neonB: [0xff2bd6, 0, 0, 0xff2bd6, 1.5], shop: [0xffb56b, 0, 0, 0xc9772e, 0.6],
        anchor: [0x22e0ff, 0.2, 0.2, 0x0fa8d6, 1.2], pad: [0x00ffa3, 0, 0, 0x00ffa3, 2.5],
      },
    },
  });
}
