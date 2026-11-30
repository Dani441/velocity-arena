// NEON DISTRICT — dense cyberpunk city blocks, alleys built for wall-running,
// a metro tunnel underneath and holo-billboards to grapple between.
import { MapBuilder } from './builder.js';

export default function buildNeon() {
  const m = new MapBuilder(1337);
  const E = 66;

  // ---------- Ground with openings down into the metro ----------
  m.mm(-E, -1, -E, E, 0, -4, 'ground');
  m.mm(-E, -1, 4, E, 0, E, 'ground');
  const segs = [[-E, -59], [-55, -24], [-16, -5], [5, 16], [24, 55], [59, E]];
  for (const [a, b] of segs) m.mm(a, -1, -4, b, 0, 4, 'ground');

  // ---------- Metro tunnel ----------
  m.mm(-60, -8, -5, 60, -7, 5, 'metal');
  m.mm(-60, -7, -5, 60, -1, -4, 'panel');
  m.mm(-60, -7, 4, 60, -1, 5, 'panel');
  m.mm(-60, -7, -4, -59, -1, 4, 'dark');
  m.mm(59, -7, -4, 60, -1, 4, 'dark');
  for (const x of [0, -20, 20]) m.pad(x, -7, 0, 3.5, 3.5, [0, 23, 0]);
  m.pad(-57, -7, 0, 3, 3.5, [0, 22, 0]);
  m.pad(57, -7, 0, 3, 3.5, [0, 22, 0]);
  // a parked train car and pillars for cover
  m.box(-38, -7, -2.2, 14, 3.2, 3.2, 'panel');
  m.box(38, -7, 2.2, 14, 3.2, 3.2, 'panel');
  for (const x of [-48, -30, -10, 10, 30, 48]) m.box(x, -7, (x / 10) % 2 === 0 ? 3 : -3, 1, 6, 1, 'trim');
  for (const z of [-3.95, 3.95]) {
    m.deco(0, -2.2, z, 118, 0.12, 0.08, 'neonA');
    m.deco(0, -6.3, z, 118, 0.08, 0.08, 'neonB');
  }
  for (let x = -54; x <= 54; x += 6) m.deco(x, -1.08, 0, 2.5, 0.08, 1.2, 'window');
  m.light(0, -3, 0, 0x22e0ff, 25, 30);
  m.light(-40, -3, 0, 0xff2bd6, 20, 25);
  m.light(40, -3, 0, 0xff2bd6, 20, 25);

  // ---------- Central plaza ----------
  m.mm(-5, 0, -4.4, 5, 1.0, -4.1, 'trim');
  m.mm(-5, 0, 4.1, 5, 1.0, 4.4, 'trim');
  for (const [x, z] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) {
    m.pad(x, 0, z, 3, 3, [Math.sign(x) * 7, 21, Math.sign(z) * 7]);
  }
  // planters (vault over these)
  for (const [x, z] of [[0, 10], [0, -10], [10, 0], [-10, 0]]) m.box(x, 0, z, 4, 1.1, 1.6, 'trim');
  // kiosks with roofs
  for (const [x, z] of [[-6, 11.5], [6, -11.5]]) {
    m.box(x, 0, z, 3, 2.6, 2.4, 'panel');
    m.box(x, 2.6, z, 4.2, 0.3, 3.4, 'metal');
  }
  m.box(12.5, 0, 4.5, 1.6, 2.2, 3, 'panel');
  m.box(-12.5, 0, -4.5, 1.6, 2.2, 3, 'panel');
  // floating holo ring above the plaza (grapple anchor)
  m.box(0, 25, 0, 7, 0.6, 7, 'anchor');
  m.light(0, 22, 0, 0xff2bd6, 40, 50);
  m.light(0, 4, 0, 0x22e0ff, 25, 30);

  // ---------- City blocks ----------
  const quad = (cx, cz, hs) => {
    let i = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.building(cx + sx * 8.75, cz + sz * 8.75, 12.5, 12.5, hs[i++]);
  };
  const tower = (cx, cz, h) => {
    m.building(cx, cz, 10, 10, h, { glow: 'neonB' });
    let i = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.building(cx + sx * 11.5, cz + sz * 11.5, 7, 7, [7, 9, 8, 10][i++], { clutter: false });
    // ledges up the tower for climbing
    for (let y = 9; y < h - 3; y += 7) m.box(cx, y, cz - 5.6, 6, 0.4, 1.2, 'metal');
  };
  const twin = (cx, cz, alongX, h1, h2) => {
    if (alongX) {
      m.building(cx, cz - 9.5, 30, 11, h1);
      m.building(cx, cz + 9.5, 30, 11, h2);
      m.box(cx, h1 - 0.5, cz, 3, 0.5, 8, 'metal'); // skybridge
      m.box(cx - 10, h1 - 0.5, cz, 3, 0.5, 8, 'metal');
    } else {
      m.building(cx - 9.5, cz, 11, 30, h1);
      m.building(cx + 9.5, cz, 11, 30, h2);
      m.box(cx, h1 - 0.5, cz, 8, 0.5, 3, 'metal');
      m.box(cx, h1 - 0.5, cz + 10, 8, 0.5, 3, 'metal');
    }
  };
  const stepped = (cx, cz, flip) => {
    const hs = flip ? [21, 14, 7] : [7, 14, 21];
    for (let i = 0; i < 3; i++) m.building(cx + (i - 1) * 10.5, cz + (flip ? -4 : 4), 9, 22, hs[i]);
    // cover in the forecourt
    m.box(cx - 6, 0, cz + (flip ? 10.5 : -10.5), 5, 1.2, 1.2, 'trim');
    m.box(cx + 6, 0, cz + (flip ? 10.5 : -10.5), 5, 1.2, 1.2, 'trim');
  };

  quad(-40, -40, [14, 24, 19, 30]);
  twin(0, -40, true, 16, 22);
  tower(40, -40, 40);
  stepped(-40, 0, false);
  stepped(40, 0, true);
  tower(-40, 40, 36);
  twin(0, 40, true, 18, 12);
  quad(40, 40, [26, 12, 20, 16]);

  // ---------- Boundary skyline ----------
  for (let a = -E; a < E; a += 12) {
    for (const [x, z, w, d] of [[a + 6, -E + 3, 12, 6], [a + 6, E - 3, 12, 6], [-E + 3, a + 6, 6, 12], [E - 3, a + 6, 6, 12]]) {
      m.building(x, z, w, d, m.r(42, 70), { clutter: false, parapet: false, mat: 'dark' });
    }
  }
  for (const s of [-1, 1]) {
    m.mm(-E - 2, -20, s * E, E + 2, 140, s * (E + 2), 'invisible');
    m.mm(s * E, -20, -E - 2, s * (E + 2), 140, E + 2, 'invisible');
  }

  // ---------- Street furniture ----------
  const cars = [[20, 34, 0], [-20, -30, 0], [34, 20, 1], [-32, -20, 1], [20, -46, 0], [-46, 20, 1], [50, -20, 1], [-20, 50, 0], [57, 36, 0], [-57, -36, 0]];
  for (const [x, z, rot] of cars) m.box(x + 3, 0, z, rot ? 4.4 : 2, 1.5, rot ? 2 : 4.4, 'car');
  for (const [x, z] of [[17, 20], [-17, -20], [23, -20], [-23, 20], [20, 17], [-20, -17]]) m.box(x, 0, z, 0.6, 1.1, 2.6, 'trim');

  // ---------- Holo billboards (grapple anchors) ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    m.box(sx * 20, 30, sz * 20, 7, 3.5, 0.6, 'anchor');
    m.light(sx * 20, 28, sz * 20, sx * sz > 0 ? 0x22e0ff : 0xff2bd6, 30, 40);
  }
  for (const [x, z] of [[0, -20], [0, 20], [-20, 0], [20, 0]]) m.box(x, 22, z, 3, 3, 3, 'anchor');
  for (const [x, z] of [[0, -57], [0, 57], [-57, 0], [57, 0]]) m.box(x, 18, z, 2.5, 2.5, 2.5, 'anchor');
  // floating platforms between the blocks
  m.box(-20, 12, -40, 6, 0.6, 6, 'metal');
  m.box(20, 12, 40, 6, 0.6, 6, 'metal');
  m.box(40, 16, -20, 6, 0.6, 6, 'metal');
  m.box(-40, 16, 20, 6, 0.6, 6, 'metal');

  // ---------- Spawns ----------
  const sp = [
    [20, 0, 32, 0], [-20, 0, -32, Math.PI], [32, 0, 20, -Math.PI / 2], [-32, 0, -20, Math.PI / 2],
    [20, 0, -34, Math.PI], [-20, 0, 34, 0], [34, 0, -20, -Math.PI / 2], [-34, 0, 20, Math.PI / 2],
    [8, 0, 6, 0], [-8, 0, -6, Math.PI], [-30, -7, 0, -Math.PI / 2], [30, -7, 0, Math.PI / 2],
    [57, 0, -10, 0], [-57, 0, 10, Math.PI], [10, 0, 57, Math.PI / 2], [-10, 0, -57, -Math.PI / 2],
  ];
  for (const s of sp) m.spawn(...s);

  return m.build({
    id: 'neon',
    name: 'Neon District',
    desc: 'Rain-slick cyberpunk blocks, wall-run alleys and a metro tunnel below.',
    killY: -30,
    theme: {
      skyTop: 0x05010f, skyBottom: 0x2a0b3d, horizon: 0xff2bd6, fog: 0x140724, fogNear: 30, fogFar: 170,
      ambient: 0x6a5a9a, ambientIntensity: 1.1, sun: 0x9fb4ff, sunIntensity: 0.6, sunDir: [-0.4, 1, 0.3], bloom: 0.6, envIntensity: 0.2,
      stars: true, rain: true, tiles: { concrete: 14, dark: 16 },
      mats: {
        ground: [0x2a2a36, 0.85, 0.2], concrete: [0x1c1a2c, 0.9, 0.0, 0xffffff, 0.75, 'windows'], dark: [0x141320, 0.9, 0.0, 0xffffff, 0.55, 'windows'], trim: [0x3b3555, 0.6, 0.3],
        metal: [0x4a4a5e, 0.45, 0.8], panel: [0x4a5878, 0.6, 0.4], car: [0x1d2a44, 0.3, 0.7],
        window: [0xffc46b, 0, 0, 0xffb347, 1.1], neonA: [0x22e0ff, 0, 0, 0x22e0ff, 1.6], neonB: [0xff2bd6, 0, 0, 0xff2bd6, 1.6],
        neonC: [0xb6ff3b, 0, 0, 0xb6ff3b, 1.4], anchor: [0x22e0ff, 0.2, 0.2, 0x0fa8d6, 1.6], pad: [0x00ffa3, 0, 0, 0x00ffa3, 3],
      },
    },
  });
}
