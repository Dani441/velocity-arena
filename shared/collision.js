// Axis-aligned box world: broadphase grid, player sweeps and raycasts.
// Everything in the arena is built from AABBs so that client and server
// resolve collisions identically (required for prediction/reconciliation).

import { PLAYER_RADIUS } from './constants.js';

const EPS = 1e-4;
const CELL = 8;

export class World {
  /** @param {Array<{min:number[],max:number[],mat?:string,noGrapple?:boolean}>} boxes */
  constructor(boxes) {
    this.boxes = boxes;
    this.grid = new Map();
    this._stamp = 0;
    boxes.forEach((b, i) => {
      b.id = i;
      b._q = 0;
      const x0 = Math.floor(b.min[0] / CELL), x1 = Math.floor(b.max[0] / CELL);
      const z0 = Math.floor(b.min[2] / CELL), z1 = Math.floor(b.max[2] / CELL);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const k = x * 73856093 ^ z * 19349663;
        let cell = this.grid.get(k);
        if (!cell) this.grid.set(k, (cell = []));
        cell.push(b);
      }
    });
    this._out = [];
  }

  /** Boxes overlapping the given AABB (shared result array — copy if you keep it). */
  query(minX, minY, minZ, maxX, maxY, maxZ) {
    const out = this._out;
    out.length = 0;
    const stamp = ++this._stamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const cell = this.grid.get(x * 73856093 ^ z * 19349663);
      if (!cell) continue;
      for (const b of cell) {
        if (b._q === stamp) continue;
        b._q = stamp;
        if (b.max[0] <= minX || b.min[0] >= maxX || b.max[1] <= minY || b.min[1] >= maxY || b.max[2] <= minZ || b.min[2] >= maxZ) continue;
        out.push(b);
      }
    }
    return out;
  }

  /** True if a player-sized box at feet position (x,y,z) with height h overlaps geometry. */
  playerBlocked(x, y, z, h, r = PLAYER_RADIUS) {
    return this.query(x - r + EPS, y + EPS, z - r + EPS, x + r - EPS, y + h - EPS, z + r - EPS).length > 0;
  }

  /**
   * Raycast against world boxes. Returns {t, normal:[x,y,z], box} or null.
   * dir must be normalised.
   */
  raycast(ox, oy, oz, dx, dy, dz, maxDist, filter) {
    // Broadphase: walk the ray in CELL-sized steps collecting candidate boxes once.
    let best = maxDist, hitBox = null, hitAxis = 0, hitSign = 0;
    const stamp = ++this._stamp;
    const steps = Math.ceil(maxDist / (CELL * 0.5)) + 1;
    let lastKey = null;
    for (let s = 0; s <= steps; s++) {
      const t = Math.min(maxDist, s * CELL * 0.5);
      if (t > best + CELL) break;
      const px = ox + dx * t, pz = oz + dz * t;
      const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
      for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const key = ix * 73856093 ^ iz * 19349663;
        if (key === lastKey) continue;
        const cell = this.grid.get(key);
        if (!cell) continue;
        for (const b of cell) {
          if (b._q === stamp) continue;
          b._q = stamp;
          if (filter && !filter(b)) continue;
          const r = rayBox(ox, oy, oz, dx, dy, dz, b.min, b.max, best);
          if (r !== null) { best = r.t; hitBox = b; hitAxis = r.axis; hitSign = r.sign; }
        }
      }
    }
    if (!hitBox) return null;
    const normal = [0, 0, 0];
    normal[hitAxis] = hitSign;
    return { t: best, normal, box: hitBox };
  }
}

/** Slab test. Returns {t, axis, sign} for the entry face, or null. */
export function rayBox(ox, oy, oz, dx, dy, dz, min, max, maxT) {
  let tmin = 0, tmax = maxT, axis = -1, sign = 0;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < min[a] || o[a] > max[a]) return null;
      continue;
    }
    const inv = 1 / d[a];
    let t1 = (min[a] - o[a]) * inv, t2 = (max[a] - o[a]) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = a; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (axis === -1) return null; // origin inside box
  return { t: tmin, axis, sign };
}

/**
 * Move a player AABB through the world with per-axis resolution.
 * Mutates p.pos / p.vel. Returns contact info.
 */
export function movePlayer(world, p, dx, dy, dz, h, canStep) {
  const contact = { ground: false, ceiling: false, wallX: 0, wallZ: 0, stepped: false };
  const maxStep = 0.3;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / maxStep));
  const sx = dx / n, sy = dy / n, sz = dz / n;
  for (let i = 0; i < n; i++) {
    axisMove(world, p, 0, sx, h, canStep, contact);
    axisMove(world, p, 2, sz, h, canStep, contact);
    axisMove(world, p, 1, sy, h, false, contact);
  }
  return contact;
}

const STEP_HEIGHT = 0.5;
const R = PLAYER_RADIUS;

function axisMove(world, p, axis, delta, h, canStep, contact) {
  if (delta === 0) return;
  const pos = p.pos;
  pos[axis] += delta;
  const hits = world.query(pos[0] - R + EPS, pos[1] + EPS, pos[2] - R + EPS, pos[0] + R - EPS, pos[1] + h - EPS, pos[2] + R - EPS);
  if (hits.length === 0) return;
  if (axis !== 1 && canStep) {
    // Try stepping onto low obstacles.
    let top = -Infinity;
    for (const b of hits) top = Math.max(top, b.max[1]);
    const rise = top - pos[1];
    if (rise > 0 && rise <= STEP_HEIGHT && !world.playerBlocked(pos[0], top + EPS * 2, pos[2], h)) {
      pos[1] = top + EPS * 2;
      contact.stepped = true;
      return;
    }
  }
  const list = hits.slice();
  for (const b of list) {
    if (axis === 1) {
      if (delta > 0) { pos[1] = Math.min(pos[1], b.min[1] - h - EPS); contact.ceiling = true; }
      else { pos[1] = Math.max(pos[1], b.max[1] + EPS); contact.ground = true; }
    } else {
      const r = R;
      if (delta > 0) pos[axis] = Math.min(pos[axis], b.min[axis] - r - EPS);
      else pos[axis] = Math.max(pos[axis], b.max[axis] + r + EPS);
      if (axis === 0) contact.wallX = delta > 0 ? -1 : 1; else contact.wallZ = delta > 0 ? -1 : 1;
    }
  }
  p.vel[axis] = 0; // kill velocity into the surface
}

/** Ray vs player hitboxes (body + head). Returns {t, head} or null. */
export function rayPlayer(ox, oy, oz, dx, dy, dz, px, py, pz, h, maxT) {
  const headSize = 0.42;
  const hr = headSize / 2;
  const headMin = [px - hr, py + h - headSize, pz - hr], headMax = [px + hr, py + h, pz + hr];
  const br = 0.42;
  const bodyMin = [px - br, py, pz - br], bodyMax = [px + br, py + h - headSize, pz + br];
  const a = rayBox(ox, oy, oz, dx, dy, dz, headMin, headMax, maxT);
  const b = rayBox(ox, oy, oz, dx, dy, dz, bodyMin, bodyMax, maxT);
  if (a && (!b || a.t <= b.t + 0.05)) return { t: a.t, head: true };
  if (b) return { t: b.t, head: false };
  return null;
}
