// Tiny DSL for authoring box-based arenas. Collision boxes and decorative
// (non-colliding) geometry are both produced here so maps stay in one file.
import { mulberry32 } from '../rng.js';

export class MapBuilder {
  constructor(seed = 1) {
    this.boxes = [];
    this.decor = [];
    this.jumpPads = [];
    this.spawns = [];
    this.lights = [];
    this.rand = mulberry32(seed);
  }

  r(a, b) { return a + (b - a) * this.rand(); }
  ri(a, b) { return Math.floor(this.r(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.rand() * arr.length)]; }

  /** Collision box. (x,z) = centre, y = bottom. */
  box(x, y, z, w, h, d, mat = 'concrete', opts = {}) {
    const b = { min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2], mat, ...opts };
    this.boxes.push(b);
    return b;
  }

  /** Collision box from min/max corners. */
  mm(x0, y0, z0, x1, y1, z1, mat = 'concrete', opts = {}) {
    const b = { min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], mat, ...opts };
    this.boxes.push(b);
    return b;
  }

  /** Decorative, non-colliding box (rendered only). */
  deco(x, y, z, w, h, d, mat) {
    this.decor.push({ min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2], mat });
  }

  pad(x, y, z, w, d, vel) {
    this.jumpPads.push({ min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + 0.3, z + d / 2], vel });
    this.deco(x, y, z, w, 0.12, d, 'pad');
  }

  spawn(x, y, z, yaw = 0) { this.spawns.push([x, y + 0.05, z, yaw]); }

  light(x, y, z, color, intensity = 30, dist = 40) { this.lights.push({ pos: [x, y, z], color, intensity, dist }); }

  /** Stairs rising along +dir from (x,y,z). */
  stairs(x, y, z, width, rise, run, steps, dir, mat = 'metal') {
    const [dx, dz] = dir;
    for (let i = 0; i < steps; i++) {
      const cx = x + dx * run * (i + 0.5), cz = z + dz * run * (i + 0.5);
      const w = dx !== 0 ? run : width, d = dz !== 0 ? run : width;
      this.box(cx, y, cz, w, rise * (i + 1), d, mat);
    }
  }

  /** A building block with parapet, rooftop clutter and facade lights. */
  building(x, z, w, d, h, o = {}) {
    const mat = o.mat || 'concrete';
    this.box(x, 0, z, w, h, d, mat);
    const top = h;
    if (o.parapet !== false) {
      const t = 0.4, ph = 0.7;
      this.box(x, top, z - d / 2 + t / 2, w, ph, t, 'trim');
      this.box(x, top, z + d / 2 - t / 2, w, ph, t, 'trim');
      this.box(x - w / 2 + t / 2, top, z, t, ph, d - 2 * t, 'trim');
      this.box(x + w / 2 - t / 2, top, z, t, ph, d - 2 * t, 'trim');
    }
    if (o.clutter !== false && w > 7 && d > 7) {
      const n = this.ri(1, 3);
      for (let i = 0; i < n; i++) {
        const cw = this.r(1.6, 3.2), cd = this.r(1.6, 3.2), ch = this.r(0.9, 2.4);
        const cx = x + this.r(-w / 2 + 2.2, w / 2 - 2.2), cz = z + this.r(-d / 2 + 2.2, d / 2 - 2.2);
        this.box(cx, top, cz, cw, ch, cd, 'metal');
      }
      if (this.rand() < 0.5) this.box(x + this.r(-w / 4, w / 4), top, z + this.r(-d / 4, d / 4), 0.35, this.r(5, 9), 0.35, 'metal');
    }
    if (o.windows !== false) {
      const glow = o.glow || this.pick(['neonA', 'neonB', 'neonC', 'window']);
      for (let y = 3; o.strips && y < h - 1.5; y += 3.2) {
        this.deco(x, y, z - d / 2 - 0.03, w * 0.86, 0.35, 0.06, glow === 'window' || this.rand() < 0.75 ? 'window' : glow);
        this.deco(x, y, z + d / 2 + 0.03, w * 0.86, 0.35, 0.06, 'window');
        this.deco(x - w / 2 - 0.03, y, z, 0.06, 0.35, d * 0.86, 'window');
        this.deco(x + w / 2 + 0.03, y, z, 0.06, 0.35, d * 0.86, 'window');
      }
      // vertical neon edge strips
      if (this.rand() < 0.7) {
        this.deco(x - w / 2 - 0.04, 0.5, z - d / 2 - 0.04, 0.09, h - 0.5, 0.09, glow === 'window' ? 'neonA' : glow);
        this.deco(x + w / 2 + 0.04, 0.5, z + d / 2 + 0.04, 0.09, h - 0.5, 0.09, glow === 'window' ? 'neonB' : glow);
        // horizontal neon band near the roofline
        if (this.rand() < 0.5) this.deco(x, h - 1.2, z - d / 2 - 0.04, w * 0.9, 0.12, 0.06, glow === 'window' ? 'neonB' : glow);
      }
    }
    return top;
  }

  /** Call fn(sx, sz) for each quadrant: mirrored symmetry keeps layouts readable and fair. */
  mirror4(fn) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) fn(sx, sz); }

  /** Mirrored box helper: x/z are positive-quadrant centres. */
  box4(x, y, z, w, h, d, mat, opts) { this.mirror4((sx, sz) => this.box(sx * x, y, sz * z, w, h, d, mat, opts)); }

  /** Thin glowing line along the top edges of a box (visual only). */
  edgeGlow(b, mat, t = 0.08) {
    const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
    const y = y1 - 0.02;
    this.deco((x0 + x1) / 2, y, z0 - t / 2, x1 - x0 + t, t, t, mat);
    this.deco((x0 + x1) / 2, y, z1 + t / 2, x1 - x0 + t, t, t, mat);
    this.deco(x0 - t / 2, y, (z0 + z1) / 2, t, t, z1 - z0, mat);
    this.deco(x1 + t / 2, y, (z0 + z1) / 2, t, t, z1 - z0, mat);
    void y0;
  }

  build(meta) {
    return { ...meta, boxes: this.boxes, decor: this.decor, jumpPads: this.jumpPads, spawns: this.spawns, lights: this.lights };
  }
}
