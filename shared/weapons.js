// Weapon definitions and the shared (predicted) weapon state machine.
// To add a weapon: add an entry to WEAPONS, a model in client/src/render/weaponModels.js
// and (optionally) a sound preset in client/src/audio.js. Nothing else is required.

import { BTN } from './constants.js';
import { mulberry32, hash2 } from './rng.js';
import { lookDir } from './movement.js';

const rpm = (n) => 60 / n;

export const WEAPONS = {
  // ---------------- PRIMARY (pick one) ----------------
  ak47: {
    name: 'AK-47', slot: 'primary', cls: 'Assault Rifle', type: 'hitscan', fire: 'auto',
    damage: 27, head: 2.2, interval: rpm(600), mag: 30, reload: 2.4, pellets: 1,
    spread: 0.012, adsSpread: 0.002, moveSpread: 0.008, airSpread: 0.016, bloom: 0.0015, bloomMax: 0.008,
    falloff: [30, 70, 0.75], recoil: [0.0065, 0.0025], adsZoom: 1.35, adsTime: 0.2, moveMul: 0.97, equip: 0.4,
    tracer: 0xffb347,
  },
  awp: {
    name: 'AWP', slot: 'primary', cls: 'Sniper Rifle', type: 'hitscan', fire: 'semi',
    damage: 115, head: 1.5, interval: 1.45, mag: 5, reload: 3.0, pellets: 1,
    spread: 0.035, adsSpread: 0.0, moveSpread: 0.015, airSpread: 0.04, bloom: 0, bloomMax: 0,
    falloff: null, recoil: [0.035, 0.004], adsZoom: 4, adsTime: 0.3, moveMul: 0.85, equip: 0.6, scope: true,
    tracer: 0xff4d6d,
  },

  // ---------------- SECONDARY ----------------
  deagle: {
    name: 'Desert Eagle', slot: 'secondary', cls: 'Pistol', type: 'hitscan', fire: 'semi',
    damage: 52, head: 2.0, interval: 0.35, mag: 7, reload: 2.1, pellets: 1,
    spread: 0.008, adsSpread: 0.0015, moveSpread: 0.008, airSpread: 0.018, bloom: 0.003, bloomMax: 0.009,
    falloff: [25, 50, 0.7], recoil: [0.03, 0.006], adsZoom: 1.3, adsTime: 0.15, moveMul: 1.05, equip: 0.3,
    tracer: 0xffe066,
  },

  // ---------------- GRAPPLE KNIFE ----------------
  // A grapple gun in one hand, a blade in the other. Fire slashes; Aim fires the
  // hook: it latches onto walls (movement) or onto enemies, yanking you in for a
  // close-quarters execution. Built for movement + knife fights.
  gknife: {
    name: 'Grapple Knife', slot: 'melee', cls: 'Grapple Knife', type: 'melee', fire: 'semi',
    damage: 75, interval: 0.42, range: 3.0, arc: 0.78, moveMul: 1.15, equip: 0.2, lunge: 9,
    grappleOnAds: true,
    hook: { speed: 110, range: 40, pullTime: 1.4, killRange: 2.6, breakDamage: 40, cooldown: 3 },
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS);
for (const id of WEAPON_IDS) WEAPONS[id].id = id;

export const ATTACHMENTS = {
  extmag: { name: 'Extended Mag', desc: '+40% magazine, slightly slower reload', unlock: 10 },
  comp: { name: 'Compensator', desc: '-35% recoil', unlock: 25 },
  laser: { name: 'Laser Sight', desc: '-30% hip-fire spread', unlock: 50 },
  light: { name: 'Lightweight Stock', desc: '+5% move speed, faster ADS & swap', unlock: 75 },
  quick: { name: 'Quick Mag', desc: '-25% reload time', unlock: 100 },
};

const statCache = new Map();
/** Weapon stats with attachment applied (cached). */
export function weaponStats(id, att) {
  const key = id + ':' + (att || '');
  let s = statCache.get(key);
  if (s) return s;
  const base = WEAPONS[id] || WEAPONS.ak47;
  s = { ...base };
  if (att && canAttach(base, att)) {
    if (att === 'extmag') { s.mag = Math.round(base.mag * 1.4); s.reload = base.reload * 1.12; }
    if (att === 'comp') s.recoil = [base.recoil[0] * 0.65, base.recoil[1] * 0.65];
    if (att === 'laser') { s.spread = base.spread * 0.7; s.moveSpread = base.moveSpread * 0.7; }
    if (att === 'light') { s.moveMul = base.moveMul + 0.05; s.equip = base.equip * 0.7; s.adsTime = (base.adsTime || 0.2) * 0.7; }
    if (att === 'quick') s.reload = base.reload * 0.75;
    s.att = att;
  }
  statCache.set(key, s);
  return s;
}

export function canAttach(def, att) {
  return !!ATTACHMENTS[att] && (def.type === 'hitscan' || def.type === 'charge');
}

export const SLOT_ORDER = ['primary', 'secondary', 'melee'];

export const DEFAULT_LOADOUT = {
  primary: 'ak47', secondary: 'deagle', melee: 'gknife',
  abilities: ['stim', 'blink'],
  attachments: {},
};

export function sanitizeLoadout(l) {
  const out = { ...DEFAULT_LOADOUT, attachments: {} };
  if (!l || typeof l !== 'object') return out;
  for (const slot of SLOT_ORDER) {
    const id = l[slot];
    if (typeof id === 'string' && WEAPONS[id] && WEAPONS[id].slot === slot) out[slot] = id;
  }
  if (Array.isArray(l.abilities)) {
    const ab = l.abilities.filter((a) => typeof a === 'string' && ABILITY_IDS.includes(a));
    const uniq = [...new Set(ab)].slice(0, 2);
    while (uniq.length < 2) { const f = ABILITY_IDS.find((a) => !uniq.includes(a)); uniq.push(f); }
    out.abilities = uniq;
  }
  if (l.attachments && typeof l.attachments === 'object') {
    for (const [wid, att] of Object.entries(l.attachments)) {
      if (WEAPONS[wid] && typeof att === 'string' && canAttach(WEAPONS[wid], att)) out.attachments[wid] = att;
    }
  }
  return out;
}

// ---------------- Abilities ----------------
export const ABILITIES = {
  stim: { name: 'Overdrive', desc: 'Speed boost for 3.5s', cd: 12, key: 'stim' },
  blink: { name: 'Blink', desc: 'Teleport 10m in your look direction, keep momentum', cd: 7 },
  boom: { name: 'Blast Jump', desc: 'Explosive launch upward, damages nearby enemies', cd: 9 },
  smoke: { name: 'Smoke Bomb', desc: 'Throw a smoke screen', cd: 15 },
  decoy: { name: 'Holo Decoy', desc: 'Send a running hologram of yourself', cd: 14 },
  shield: { name: 'Barrier', desc: '+50 overshield for 5s', cd: 16 },
  tknife: { name: 'Throwing Knife', desc: 'Fast thrown blade, headshots kill', cd: 6 },
};
export const ABILITY_IDS = Object.keys(ABILITIES);

// ---------------- Weapon state ----------------
export function createWeaponState(loadout) {
  const l = sanitizeLoadout(loadout);
  const slots = SLOT_ORDER.map((s) => l[s]);
  const atts = slots.map((id) => l.attachments[id] || null);
  return {
    slots, atts,
    ammo: slots.map((id, i) => weaponStats(id, atts[i]).mag || 0),
    cur: 0, prev: 1,
    cd: 0, reload: 0, switchT: slots[0] ? weaponStats(slots[0]).equip : 0,
    burst: 0, burstT: 0, charge: 0, ads: 0, bloom: 0, held: 0, melee: 0, btn: 0, hookCd: 0,
    ab: [l.abilities[0], l.abilities[1]], abCd: [0, 0],
    shield: 0,
  };
}

export function curStats(w, i = w.cur) {
  return weaponStats(w.slots[i], w.atts[i]);
}

function startReload(w, st) {
  if (st.mag && w.ammo[w.cur] < st.mag && w.reload <= 0) { w.reload = st.reload; w.burst = 0; w.charge = 0; return true; }
  return false;
}

/**
 * Advance weapon + ability state. Pushes shots and ability actions into `out`.
 * m is the move state (used for spread and melee lunge), seed makes spread deterministic.
 */
export function stepWeapon(w, m, inp, dt, seed, out, ev) {
  const b = inp.b | 0;
  const pressed = b & ~w.btn;
  w.btn = b;
  w.cd -= dt; w.melee -= dt; w.burstT -= dt;
  if (w.hookCd > 0) w.hookCd -= dt;
  if (w.switchT > 0) w.switchT -= dt;
  for (let i = 0; i < 2; i++) if (w.abCd[i] > 0) w.abCd[i] -= dt;
  w.bloom = Math.max(0, w.bloom - dt * 0.05 - w.bloom * dt * 6);

  // Weapon switch
  const want = inp.slot | 0;
  if (want >= 0 && want < w.slots.length && want !== w.cur && w.slots[want]) {
    w.prev = w.cur;
    w.cur = want;
    w.switchT = curStats(w).equip;
    w.reload = 0; w.burst = 0; w.charge = 0; w.held = 0;
    ev.push('switch');
  }
  const st = curStats(w);

  // Reload progression
  if (w.reload > 0) {
    w.reload -= dt;
    if (w.reload <= 0) { w.reload = 0; w.ammo[w.cur] = st.mag; ev.push('reloaded'); }
  }

  // ADS
  const adsWanted = (b & BTN.ADS) && st.type !== 'melee' && w.reload <= 0 && w.switchT <= 0 && !m.sliding;
  const adsRate = dt / (st.adsTime || 0.2);
  w.ads = Math.max(0, Math.min(1, w.ads + (adsWanted ? adsRate : -adsRate)));
  m.moveMul = (st.moveMul || 1) * (1 - 0.25 * w.ads);

  if ((pressed & BTN.RELOAD) && st.mag) { if (startReload(w, st)) ev.push('reload'); }

  // Grapple Knife: Aim fires the enemy hook (the world grapple is handled by movement)
  if (st.grappleOnAds && (pressed & BTN.ADS) && w.hookCd <= 0 && w.switchT <= 0) {
    w.hookCd = st.hook.cooldown;
    out.shots.push({ wid: w.slots[w.cur], kind: 'hook', dirs: [lookDir(m.yaw, m.pitch)] });
    ev.push('hookfire');
  }

  // Abilities
  for (let i = 0; i < 2; i++) {
    const bit = i === 0 ? BTN.ABILITY1 : BTN.ABILITY2;
    if ((pressed & bit) && w.abCd[i] <= 0) {
      const id = w.ab[i];
      const def = ABILITIES[id];
      if (!def) continue;
      w.abCd[i] = def.cd;
      useAbility(id, m, out, ev);
    }
  }

  // Quick melee (uses the equipped melee weapon)
  if ((pressed & BTN.MELEE) && w.cd <= 0 && w.melee <= 0 && st.type !== 'melee') {
    const ms = weaponStats(w.slots[2]);
    w.melee = 0.55;
    w.cd = Math.max(w.cd, 0.5);
    w.reload = 0;
    out.shots.push({ wid: w.slots[2], kind: 'melee', dirs: [lookDir(m.yaw, m.pitch)] });
    ev.push('melee');
    if (ms.lunge) lunge(m, ms.lunge);
    return;
  }

  if (w.switchT > 0 || w.reload > 0 || w.melee > 0) { w.held = 0; return; }

  const fireDown = (b & BTN.FIRE) !== 0;
  // auto-reload an empty magazine once the trigger is released
  if (st.mag && w.ammo[w.cur] <= 0 && !fireDown && w.cd <= 0 && w.burst === 0) { if (startReload(w, st)) ev.push('reload'); return; }
  const firePressed = (pressed & BTN.FIRE) !== 0;
  const hasAmmo = !st.mag || w.ammo[w.cur] > 0;

  if (st.fire === 'charge') {
    if (fireDown && hasAmmo && w.cd <= 0) {
      w.charge = Math.min(1, w.charge + dt / st.chargeTime);
      if (w.charge > 0 && w.charge - dt / st.chargeTime <= 0) ev.push('charge');
    } else if (!fireDown && w.charge > 0) {
      fireShot(w, st, m, seed, out, ev, w.charge);
      w.charge = 0;
    }
    if (!hasAmmo && firePressed) { if (startReload(w, st)) ev.push('reload'); }
    return;
  }

  if (st.fire === 'burst') {
    if (w.burst > 0 && w.burstT <= 0) {
      if (w.ammo[w.cur] > 0) { fireShot(w, st, m, seed + w.burst, out, ev); w.burst--; w.burstT = st.burstInterval; }
      else w.burst = 0;
      if (w.burst === 0) w.cd = st.interval;
    } else if (w.burst === 0 && firePressed && w.cd <= 0) {
      if (hasAmmo) { w.burst = st.burst - 1; fireShot(w, st, m, seed, out, ev); w.burstT = st.burstInterval; if (w.burst === 0) w.cd = st.interval; }
      else if (startReload(w, st)) ev.push('reload');
    }
    return;
  }

  const trigger = st.fire === 'auto' ? fireDown : firePressed;
  if (fireDown) w.held += dt; else w.held = 0;
  if (trigger && w.cd <= 0) {
    if (!hasAmmo) {
      if (startReload(w, st)) ev.push('reload'); else if (firePressed) ev.push('dry');
      return;
    }
    if (st.type === 'melee') {
      out.shots.push({ wid: w.slots[w.cur], kind: 'melee', dirs: [lookDir(m.yaw, m.pitch)] });
      w.cd = st.interval;
      ev.push('swing');
      if (st.lunge) lunge(m, st.lunge);
      return;
    }
    let interval = st.interval;
    if (st.spinup) interval *= 1 + Math.max(0, 1 - w.held / st.spinup);
    fireShot(w, st, m, seed, out, ev, 1, w.held);
    // cd carries remainder so fire rate is exact regardless of tick alignment
    w.cd = (w.cd > -dt ? w.cd : 0) + interval;
  }
}

function lunge(m, speed) {
  const d = lookDir(m.yaw, Math.max(-0.4, Math.min(0.4, m.pitch)));
  const sp = Math.hypot(m.vel[0], m.vel[2]);
  const ns = Math.max(sp, speed);
  m.vel[0] = d[0] / Math.hypot(d[0], d[2]) * ns;
  m.vel[2] = d[2] / Math.hypot(d[0], d[2]) * ns;
  m.vel[1] = Math.max(m.vel[1], d[1] * speed);
}

function fireShot(w, st, m, seed, out, ev, charge = 1, held = 0) {
  if (st.mag) w.ammo[w.cur]--;
  const rnd = mulberry32(seed);
  const speedH = Math.hypot(m.vel[0], m.vel[2]);
  let spread = st.spread * (1 - w.ads) + st.adsSpread * w.ads;
  spread += Math.min(1, speedH / 10) * st.moveSpread * (1 - w.ads * 0.7);
  if (!m.onGround && !m.wall) spread += st.airSpread * (1 - w.ads * 0.5);
  if (m.sliding) spread *= 0.85;
  spread += w.bloom;
  w.bloom = Math.min(st.bloomMax || 0, w.bloom + (st.bloom || 0));

  const base = lookDir(m.yaw, m.pitch);
  // build an orthonormal basis around the aim direction
  const up = Math.abs(base[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
  let rx = base[1] * up[2] - base[2] * up[1], ry = base[2] * up[0] - base[0] * up[2], rz = base[0] * up[1] - base[1] * up[0];
  const rl = Math.hypot(rx, ry, rz); rx /= rl; ry /= rl; rz /= rl;
  const ux = ry * base[2] - rz * base[1], uy = rz * base[0] - rx * base[2], uz = rx * base[1] - ry * base[0];
  const dirs = [];
  const n = st.pellets || 1;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    // pellets use a uniform-ish disc, single bullets bias toward the centre
    const r = (n > 1 ? Math.sqrt(rnd()) : rnd()) * spread;
    const ox = Math.cos(a) * r, oy = Math.sin(a) * r;
    let dx = base[0] + rx * ox + ux * oy, dy = base[1] + ry * ox + uy * oy, dz = base[2] + rz * ox + uz * oy;
    const l = Math.hypot(dx, dy, dz);
    dirs.push([dx / l, dy / l, dz / l]);
  }
  const kind = st.type === 'projectile' ? 'proj' : st.type === 'hook' ? 'hook' : 'hit';
  out.shots.push({ wid: w.slots[w.cur], kind, dirs, charge, held });
  ev.push('fire');
}

function useAbility(id, m, out, ev) {
  ev.push('ab_' + id);
  if (id === 'stim') { m.boostT = 3.5; }
  else if (id === 'boom') {
    const d = lookDir(m.yaw, 0);
    m.vel[1] = Math.max(m.vel[1], 0) + 12.5;
    m.vel[0] += d[0] * 3; m.vel[2] += d[2] * 3;
    m.onGround = false;
    m.dashCharges = Math.max(m.dashCharges, 1);
  }
  out.actions.push({ id });
}

/** Blink is resolved by the shared sim after movement (needs the world). */
export function applyBlink(m, world, playerBlocked) {
  const d = lookDir(m.yaw, Math.max(-0.5, Math.min(0.5, m.pitch)));
  const eyeY = m.pos[1] + m.height * 0.5;
  const hit = world.raycast(m.pos[0], eyeY, m.pos[2], d[0], d[1], d[2], 10);
  let dist = hit ? Math.max(0, hit.t - 0.6) : 10;
  // back off until the destination is free
  for (; dist > 0; dist -= 0.5) {
    const x = m.pos[0] + d[0] * dist, y = m.pos[1] + d[1] * dist, z = m.pos[2] + d[2] * dist;
    if (!playerBlocked(x, y, z, m.height)) { m.pos[0] = x; m.pos[1] = y; m.pos[2] = z; break; }
  }
  if (m.vel[1] < 0) m.vel[1] = 0;
  m.g.s = 0;
}

export function serializeWeapon(w) {
  const r = (v) => Math.round(v * 1000) / 1000;
  return [w.cur, w.prev, w.ammo.slice(), r(w.cd), r(w.reload), r(w.switchT), w.burst, r(w.burstT), r(w.charge), r(w.ads), r(w.bloom), r(w.held), r(w.melee), w.btn, w.abCd.map(r), w.slots.slice(), w.atts.slice(), w.ab.slice(), r(w.hookCd)];
}

export function deserializeWeapon(w, a) {
  [w.cur, w.prev] = a;
  w.ammo = a[2].slice();
  w.cd = a[3]; w.reload = a[4]; w.switchT = a[5]; w.burst = a[6]; w.burstT = a[7]; w.charge = a[8]; w.ads = a[9];
  w.bloom = a[10]; w.held = a[11]; w.melee = a[12]; w.btn = a[13]; w.abCd = a[14].slice();
  if (a[15]) { w.slots = a[15].slice(); w.atts = a[16].slice(); w.ab = a[17].slice(); }
  w.hookCd = a[18] || 0;
}
