// SKYREACH — symmetrical floating islands above the void.
//   Centre island with a two-tier spire. East/West islands at the same height,
//   reached over broken bridges with wall-run panels. North/South islands are
//   high sniper perches reached by jump pads. Four rocks and holo rings to grapple.
import { MapBuilder } from './builder.js';

export default function buildSkyreach() {
  const m = new MapBuilder(777);

  const island = (x, y, z, w, d) => {
    const top = m.box(x, y - 2, z, w, 2, d, 'plate');
    m.edgeGlow(top, 'glow', 0.1);
    m.deco(x, y - 6, z, w * 0.8, 4, d * 0.8, 'rock');
    m.deco(x, y - 10, z, w * 0.5, 4, d * 0.5, 'rock');
    m.deco(x, y - 13, z, w * 0.25, 3, d * 0.25, 'rock');
  };

  // ---------- Centre island + spire ----------
  island(0, 0, 0, 34, 34);
  m.box(0, 0, 0, 8, 12, 8, 'hull');
  m.box(0, 12, 0, 5, 10, 5, 'hull');
  const cap = m.box(0, 22, 0, 9, 0.6, 9, 'plate');
  m.edgeGlow(cap, 'glow');
  for (const [x, z, w, d] of [[-4.6, 0, 1.2, 3], [4.6, 0, 1.2, 3], [0, -4.6, 3, 1.2], [0, 4.6, 3, 1.2]]) m.box(x, 6, z, w, 0.4, d, 'plate');
  m.mirror4((sx, sz) => {
    m.box(sx * 11, 0, sz * 9, 5, 1.6, 0.8, 'hull');
    m.box(sx * 13.1, 0, sz * 11, 0.8, 1.6, 4.8, 'hull');
  });
  m.light(0, 24, 0, 0x7ffcff, 36, 40);

  // ---------- East / West islands: broken bridges with wall-run panels ----------
  for (const s of [-1, 1]) {
    island(s * 50, 0, 0, 22, 22);
    m.box(s * 52, 0, 0, 8, 3.2, 8, 'hull');
    m.box(s * 52, 3.2, 0, 10, 0.5, 10, 'plate');
    m.box(s * 44, 0, 6, 0.8, 1.4, 5, 'hull');
    m.box(s * 44, 0, -6, 0.8, 1.4, 5, 'hull');
    m.mm(s * 17, -0.5, -1.5, s * 24, 0, 1.5, 'plate');
    m.mm(s * 32, -0.5, -1.5, s * 39, 0, 1.5, 'plate');
    for (const z of [-4, 4]) m.edgeGlow(m.mm(s * 21, 0.8, z - 0.25, s * 35, 6.5, z + 0.25, 'panel'), 'glow', 0.06);
    m.pad(s * 42, 0, 0, 3, 3, [-s * 22, 14, 0]); // straight back to the centre
  }

  // ---------- North / South perches (y = 8) ----------
  for (const s of [-1, 1]) {
    island(0, 8, s * 50, 22, 22);
    m.box(0, 8, s * 54, 12, 4, 1, 'hull');
    m.box(0, 12, s * 54, 12, 0.5, 6, 'plate');
    m.box(-6, 8, s * 47, 1, 1.4, 4, 'hull');
    m.box(6, 8, s * 47, 1, 1.4, 4, 'hull');
    m.pad(0, 0, s * 14, 3, 3, [0, 20, s * 24]); // centre → perch
    m.pad(0, 8, s * 42, 3, 3, [0, 16, -s * 24]); // perch → centre
  }
  // corner pads straight up for height
  m.mirror4((sx, sz) => m.pad(sx * 14, 0, sz * 14, 2.5, 2.5, [0, 25, 0]));

  // ---------- Floating rocks and holo rings (grapple) ----------
  m.mirror4((sx, sz) => {
    m.box(sx * 35, 12.5, sz * 35, 9, 1.5, 9, 'plate');
    m.deco(sx * 35, 9, sz * 35, 7, 3.5, 7, 'rock');
    m.box(sx * 37.5, 14, sz * 37.5, 1, 7, 1, 'hull');
    m.box(sx * 30, 30, sz * 30, 3.5, 0.5, 3.5, 'anchor');
  });
  for (const [x, z] of [[0, -25], [0, 25], [25, 0], [-25, 0]]) m.box(x, 26, z, 3.5, 0.5, 3.5, 'anchor');
  m.box(0, 36, 0, 3.5, 0.5, 3.5, 'anchor');
  m.mm(-120, 90, -120, 120, 91, 120, 'invisible');

  // ---------- Spawns ----------
  const face = (x, z) => Math.atan2(x, z);
  m.mirror4((sx, sz) => m.spawn(sx * 12, 0, sz * 12, face(sx * 12, sz * 12)));
  for (const s of [-1, 1]) {
    m.spawn(s * 55, 0, -7, face(s * 55, -7));
    m.spawn(s * 55, 0, 7, face(s * 55, 7));
    m.spawn(-5, 8, s * 45, face(-5, s * 45));
    m.spawn(5, 8, s * 45, face(5, s * 45));
  }

  return m.build({
    id: 'skyreach',
    name: 'Skyreach',
    desc: 'Symmetrical floating islands over the void. Grapple, wall-run or fall.',
    killY: -40,
    theme: {
      skyTop: 0x1450b8, skyBottom: 0x8fd4f5, horizon: 0xd8f4ff, fog: 0x78b4dc, fogNear: 110, fogFar: 380,
      ambient: 0xbfd6ff, ambientIntensity: 0.85, sun: 0xfff2dd, sunIntensity: 1.5, sunDir: [0.4, 0.8, 0.5], bloom: 0.15, exposure: 0.72,
      stars: false, clouds: true,
      mats: {
        plate: [0x9ca8b8, 0.6, 0.3], hull: [0x5b6b82, 0.4, 0.7], panel: [0x2bd9ff, 0.2, 0.3, 0x1ab8e6, 0.8],
        rock: [0x6d6a7c, 0.95, 0.0], glow: [0x7ffcff, 0, 0, 0x7ffcff, 2], anchor: [0xffb84d, 0.3, 0.4, 0xff9e1a, 1.3],
        pad: [0x00ffa3, 0, 0, 0x00ffa3, 2.5],
      },
    },
  });
}
