// SKYREACH — floating sci-fi islands over the void. Jump pads, a broken bridge
// with wall-run panels, and holo rings everywhere to grapple through.
import { MapBuilder } from './builder.js';

export default function buildSkyreach() {
  const m = new MapBuilder(777);

  const island = (x, y, z, w, d, rocky = true) => {
    m.box(x, y - 2, z, w, 2, d, 'plate');
    m.deco(x, y - 0.02, z - d / 2 + 0.6, w - 1.2, 0.06, 0.15, 'glow');
    m.deco(x, y - 0.02, z + d / 2 - 0.6, w - 1.2, 0.06, 0.15, 'glow');
    if (rocky) {
      m.deco(x, y - 6, z, w * 0.8, 4, d * 0.8, 'rock');
      m.deco(x, y - 10, z, w * 0.5, 4, d * 0.5, 'rock');
      m.deco(x, y - 13, z, w * 0.25, 3, d * 0.25, 'rock');
    }
  };

  // ---------- Central island + spire ----------
  island(0, 0, 0, 34, 34);
  m.box(0, 0, 0, 8, 12, 8, 'hull');
  m.box(0, 12, 0, 5, 10, 5, 'hull');
  m.box(0, 22, 0, 9, 0.6, 9, 'plate');
  for (const [x, z] of [[-4.6, 0], [4.6, 0], [0, -4.6], [0, 4.6]]) m.box(x, 6, z, x ? 1.2 : 3, 0.4, z ? 1.2 : 3, 'plate');
  for (const [x, z] of [[-3.1, 2], [3.1, -2]]) m.box(x, 14, z, 1.2, 0.4, 2, 'plate');
  // L-shaped cover around the spire
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    m.box(sx * 11, 0, sz * 9, 5, 1.6, 0.8, 'hull');
    m.box(sx * 13.1, 0, sz * 11, 0.8, 1.6, 4.8, 'hull');
  }
  m.light(0, 24, 0, 0x7ffcff, 40, 40);

  // ---------- Satellites ----------
  island(50, 0, 0, 22, 22);   // East — bridge
  island(-50, 0, 0, 22, 22);  // West — broken bridge
  island(0, 8, -50, 22, 22);  // North — high
  island(0, -6, 50, 22, 22);  // South — low

  // East: bunker
  m.box(52, 0, 0, 8, 3.2, 8, 'hull');
  m.box(52, 3.2, 0, 10, 0.5, 10, 'plate');
  m.box(44, 0, 6, 0.8, 1.4, 5, 'hull');
  m.box(44, 0, -6, 0.8, 1.4, 5, 'hull');
  // West: twin pillars
  m.box(-53, 0, -5, 3, 9, 3, 'hull');
  m.box(-53, 0, 5, 3, 9, 3, 'hull');
  m.box(-53, 9, 0, 3, 0.6, 13, 'plate');
  m.box(-45, 0, 0, 1, 1.5, 6, 'hull');
  // North: sniper nest
  m.box(0, 8, -54, 12, 4, 1, 'hull');
  m.box(0, 12, -54, 12, 0.5, 6, 'plate');
  m.box(-6, 8, -47, 1, 1.4, 4, 'hull');
  m.box(6, 8, -47, 1, 1.4, 4, 'hull');
  // South: ring of blocks
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.box(Math.cos(a) * 7, -6, 50 + Math.sin(a) * 7, 2, 2 + (i % 2) * 1.5, 2, 'hull');
  }

  // ---------- Bridges ----------
  m.mm(17, -0.5, -1.5, 39, 0, 1.5, 'plate');
  m.deco(28, 0, -1.5, 22, 0.05, 0.1, 'glow');
  m.deco(28, 0, 1.5, 22, 0.05, 0.1, 'glow');
  // broken west bridge with wall-run panels over the gap
  m.mm(-25, -0.5, -1.5, -17, 0, 1.5, 'plate');
  m.mm(-39, -0.5, -1.5, -32, 0, 1.5, 'plate');
  for (const z of [-4, 4]) m.mm(-35, 0.8, z - 0.25, -22, 6.5, z + 0.25, 'panel');

  // ---------- Jump pads ----------
  m.pad(0, 0, -14, 3, 3, [0, 20, -24]);
  m.pad(0, 0, 14, 3, 3, [0, 14, 20]);
  m.pad(0, 8, -42, 3, 3, [0, 16, 24]);
  m.pad(0, -6, 42, 3, 3, [0, 24, -22]);
  m.pad(-42, 0, 0, 3, 3, [22, 14, 0]);
  m.pad(42, 0, 8, 3, 3, [-21, 16, 0]);
  m.pad(14, 0, -14, 2.5, 2.5, [0, 25, 0]);
  m.pad(-14, 0, 14, 2.5, 2.5, [0, 25, 0]);

  // ---------- Floating rocks (diagonals) ----------
  for (const [x, y, z] of [[35, 14, 35], [-35, 18, -35], [35, 12, -35], [-35, 16, 35]]) {
    m.box(x, y - 1.5, z, 9, 1.5, 9, 'plate');
    m.deco(x, y - 5, z, 7, 3.5, 7, 'rock');
    m.box(x + 2.5, y, z + 2.5, 1, 7, 1, 'hull');
    m.light(x, y + 7, z, 0xb47cff, 18, 25);
  }

  // ---------- Wall-run gauntlet between centre and North ----------
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    m.mm(side * 5 - 0.25, 4 + i * 1.5, -21 - i * 6, side * 5 + 0.25, 9 + i * 1.5, -16 - i * 6, 'panel');
  }

  // ---------- Holo rings / anchors ----------
  for (const [x, y, z] of [[0, 26, -25], [0, 24, 25], [25, 28, 0], [-25, 26, 0], [0, 36, 0], [30, 30, 30], [-30, 32, -30], [30, 30, -30], [-30, 28, 30]]) {
    m.box(x, y, z, 3.5, 0.5, 3.5, 'anchor');
  }

  // Invisible ceiling so nobody leaves the arena upward forever
  m.mm(-120, 90, -120, 120, 91, 120, 'invisible');

  // ---------- Spawns ----------
  const sp = [
    [12, 0, 12, Math.PI * 0.75], [-12, 0, -12, -Math.PI / 4], [12, 0, -5, Math.PI / 2], [-12, 0, 5, -Math.PI / 2],
    [55, 0, -7, Math.PI / 2], [-55, 0, -8, -Math.PI / 2], [-5, 8, -45, 0], [9, -6, 56, Math.PI],
    [48, 0, 8, Math.PI / 2], [-48, 0, 7, -Math.PI / 2], [6, 8, -58, 0], [-6, -6, 46, Math.PI],
  ];
  for (const s of sp) m.spawn(...s);

  return m.build({
    id: 'skyreach',
    name: 'Skyreach',
    desc: 'Floating islands above a bottomless void. Grapple or fall.',
    killY: -40,
    theme: {
      skyTop: 0x0b3d91, skyBottom: 0x9fe8ff, horizon: 0xe8fbff, fog: 0x7fc0e0, fogNear: 70, fogFar: 300,
      ambient: 0xbfd6ff, ambientIntensity: 0.85, sun: 0xfff2dd, sunIntensity: 1.7, sunDir: [0.4, 0.8, 0.5], bloom: 0.22, exposure: 0.85,
      stars: false, clouds: true,
      mats: {
        plate: [0xb9c4d3, 0.55, 0.35], hull: [0x5b6b82, 0.4, 0.7], panel: [0x2bd9ff, 0.2, 0.3, 0x1ab8e6, 0.9],
        rock: [0x6d6a7c, 0.95, 0.0], glow: [0x7ffcff, 0, 0, 0x7ffcff, 3], anchor: [0xffb84d, 0.3, 0.4, 0xff9e1a, 1.4],
        pad: [0x00ffa3, 0, 0, 0x00ffa3, 3],
      },
    },
  });
}
