// Weapon definitions and the shared (predicted) weapon state machine.
// To add a weapon: add an entry to WEAPONS, a model in client/src/render/weaponModels.js
// and (optionally) a sound preset in client/src/audio.js. Nothing else is required.

import { BTN } from './constants.js';
import { mulberry32, hash2 } from './rng.js';
import { lookDir } from './movement.js';

const rpm = (n) => 60 / n;

export const WEAPONS = {
  // ---------------- PRIMARY ----------------
  vx9: {
    name: 'VX-9 Pulse Rifle', slot: 'primary', cls: 'Assault Rifle', type: 'hitscan', fire: 'auto',
    damage: 21, head: 1.55, interval: rpm(620), mag: 30, reload: 1.9, pellets: 1,
    spread: 0.024, adsSpread: 0.004, moveSpread: 0.018, airSpread: 0.03, bloom: 0.004, bloomMax: 0.02,
    falloff: [28, 60, 0.7], recoil: [0.011, 0.004], adsZoom: 1.4, adsTime: 0.2, moveMul: 1.0, equip: 0.38,
    tracer: 0x7ff3ff,
  },
  hornet: {
    name: 'Hornet SMG', slot: 'primary', cls: 'SMG', type: 'hitscan', fire: 'auto',
    damage: 15, head: 1.4, interval: rpm(920), mag: 32, reload: 1.55, pellets: 1,
    spread: 0.032, adsSpread: 0.013, moveSpread: 0.008, airSpread: 0.012, bloom: 0.003, bloomMax: 0.02,
    falloff: [12, 32, 0.55], recoil: [0.007, 0.006], adsZoom: 1.2, adsTime: 0.14, moveMul: 1.08, equip: 0.28,
    tracer: 0xffe066,
  },
  breacher: {
    name: 'Breacher 12', slot: 'primary', cls: 'Shotgun', type: 'hitscan', fire: 'semi',
    damage: 11, head: 1.3, interval: 0.72, mag: 6, reload: 2.2, pellets: 10,
    spread: 0.08, adsSpread: 0.06, moveSpread: 0, airSpread: 0, bloom: 0, bloomMax: 0,
    falloff: [7, 22, 0.25], recoil: [0.06, 0.012], adsZoom: 1.15, adsTime: 0.18, moveMul: 1.03, equip: 0.4,
    tracer: 0xffaa55,
  },
  longbow: {
    name: 'Longbow .50', slot: 'primary', cls: 'Sniper Rifle', type: 'hitscan', fire: 'semi',
    damage: 92, head: 2.0, interval: 1.25, mag: 5, reload: 2.5, pellets: 1,
    spread: 0.07, adsSpread: 0.0, moveSpread: 0.02, airSpread: 0.04, bloom: 0, bloomMax: 0,
    falloff: null, recoil: [0.09, 0.01], adsZoom: 4, adsTime: 0.28, moveMul: 0.94, equip: 0.5, scope: true,
    tracer: 0xff4d6d,
  },
  trilance: {
    name: 'Tri-Lance', slot: 'primary', cls: 'Burst Rifle', type: 'hitscan', fire: 'burst',
    damage: 27, head: 1.6, interval: 0.34, burst: 3, burstInterval: 0.058, mag: 24, reload: 2.0, pellets: 1,
    spread: 0.016, adsSpread: 0.003, moveSpread: 0.015, airSpread: 0.025, bloom: 0.002, bloomMax: 0.008,
    falloff: [32, 64, 0.72], recoil: [0.012, 0.003], adsZoom: 1.6, adsTime: 0.22, moveMul: 0.99, equip: 0.4,
    tracer: 0xb388ff,
  },
  juggernaut: {
    name: 'Juggernaut LMG', slot: 'primary', cls: 'Heavy MG', type: 'hitscan', fire: 'auto',
    damage: 19, head: 1.4, interval: rpm(760), mag: 75, reload: 3.3, pellets: 1, spinup: 0.9,
    spread: 0.03, adsSpread: 0.009, moveSpread: 0.02, airSpread: 0.03, bloom: 0.002, bloomMax: 0.015,
    falloff: [26, 55, 0.7], recoil: [0.008, 0.006], adsZoom: 1.3, adsTime: 0.3, moveMul: 0.88, equip: 0.6,
    tracer: 0xff8c42,
  },
  arclancer: {
    name: 'Arc Lancer', slot: 'primary', cls: 'Energy Rifle', type: 'charge', fire: 'charge',
    damage: 40, chargeDamage: 75, chargeTime: 0.8, head: 1.5, interval: 0.3, mag: 8, reload: 2.1, pellets: 1, pierce: true,
    spread: 0.012, adsSpread: 0.0, moveSpread: 0.01, airSpread: 0.01, bloom: 0, bloomMax: 0,
    falloff: null, recoil: [0.05, 0.01], adsZoom: 1.8, adsTime: 0.22, moveMul: 0.97, equip: 0.45,
    tracer: 0x5cf2ff, beam: true,
  },
  prism: {
    name: 'Prism Beam', slot: 'primary', cls: 'Experimental', type: 'hitscan', fire: 'auto',
    damage: 7, rampDamage: 9, rampTime: 1.2, head: 1.25, interval: 0.05, mag: 100, reload: 2.4, pellets: 1,
    spread: 0.004, adsSpread: 0.002, moveSpread: 0.004, airSpread: 0.004, bloom: 0, bloomMax: 0,
    falloff: [20, 34, 0.0], recoil: [0.0015, 0.0015], adsZoom: 1.25, adsTime: 0.2, moveMul: 0.96, equip: 0.45,
    tracer: 0xff5cf0, beam: true, continuous: true,
  },

  // ---------------- SECONDARY ----------------
  p17: {
    name: 'P-17 Sidearm', slot: 'secondary', cls: 'Pistol', type: 'hitscan', fire: 'semi',
    damage: 24, head: 1.6, interval: 0.14, mag: 14, reload: 1.25, pellets: 1,
    spread: 0.016, adsSpread: 0.005, moveSpread: 0.006, airSpread: 0.01, bloom: 0.004, bloomMax: 0.012,
    falloff: [20, 40, 0.65], recoil: [0.025, 0.006], adsZoom: 1.25, adsTime: 0.12, moveMul: 1.08, equip: 0.22,
    tracer: 0xffffff,
  },
  widow: {
    name: 'Widowmaker', slot: 'secondary', cls: 'Revolver', type: 'hitscan', fire: 'semi',
    damage: 48, head: 1.75, interval: 0.46, mag: 6, reload: 2.0, pellets: 1,
    spread: 0.013, adsSpread: 0.002, moveSpread: 0.01, airSpread: 0.012, bloom: 0, bloomMax: 0,
    falloff: [30, 55, 0.7], recoil: [0.07, 0.012], adsZoom: 1.35, adsTime: 0.15, moveMul: 1.06, equip: 0.28,
    tracer: 0xffd166,
  },
  viper: {
    name: 'Viper MP', slot: 'secondary', cls: 'Machine Pistol', type: 'hitscan', fire: 'auto',
    damage: 11, head: 1.4, interval: 0.058, mag: 22, reload: 1.35, pellets: 1,
    spread: 0.04, adsSpread: 0.02, moveSpread: 0.004, airSpread: 0.008, bloom: 0.003, bloomMax: 0.02,
    falloff: [10, 25, 0.5], recoil: [0.006, 0.008], adsZoom: 1.15, adsTime: 0.12, moveMul: 1.1, equip: 0.2,
    tracer: 0x9cff57,
  },
  thunder: {
    name: 'Thunder .70', slot: 'secondary', cls: 'Hand Cannon', type: 'hitscan', fire: 'semi',
    damage: 68, head: 1.6, interval: 0.72, mag: 5, reload: 2.3, pellets: 1,
    spread: 0.02, adsSpread: 0.004, moveSpread: 0.012, airSpread: 0.02, bloom: 0, bloomMax: 0,
    falloff: [20, 42, 0.6], recoil: [0.13, 0.02], adsZoom: 1.3, adsTime: 0.18, moveMul: 1.03, equip: 0.35,
    tracer: 0xff6b35,
  },

  // ---------------- MELEE ----------------
  knife: {
    name: 'Combat Knife', slot: 'melee', cls: 'Knife', type: 'melee', fire: 'semi',
    damage: 100, interval: 0.45, range: 2.8, arc: 0.82, moveMul: 1.12, equip: 0.18,
  },
  dagger: {
    name: 'Tactical Dagger', slot: 'melee', cls: 'Dagger', type: 'melee', fire: 'auto',
    damage: 55, interval: 0.27, range: 2.5, arc: 0.85, moveMul: 1.16, equip: 0.15,
  },
  katana: {
    name: 'Vortex Katana', slot: 'melee', cls: 'Sword', type: 'melee', fire: 'semi',
    damage: 100, interval: 0.62, range: 3.7, arc: 0.6, moveMul: 1.08, equip: 0.3,
  },
  gauntlet: {
    name: 'Kinetic Gauntlet', slot: 'melee', cls: 'Special Melee', type: 'melee', fire: 'semi',
    damage: 70, interval: 0.75, range: 3.1, arc: 0.75, moveMul: 1.06, equip: 0.3, lunge: 11, knock: 16,
  },

  // ---------------- SPECIAL ----------------
  havoc: {
    name: 'Havoc RL', slot: 'special', cls: 'Rocket Launcher', type: 'projectile', fire: 'semi',
    interval: 0.85, mag: 2, reload: 2.5, equip: 0.5, moveMul: 0.95, adsZoom: 1.2, adsTime: 0.25, recoil: [0.05, 0.01],
    spread: 0, adsSpread: 0, moveSpread: 0, airSpread: 0, bloom: 0, bloomMax: 0,
    proj: { speed: 38, gravity: 0, radius: 4.4, damage: 100, direct: 25, minMult: 0.3, self: 0.35, knock: 13, life: 4, kind: 'rocket' },
  },
  bouncer: {
    name: 'Bouncer GL', slot: 'special', cls: 'Grenade Launcher', type: 'projectile', fire: 'semi',
    interval: 0.55, mag: 4, reload: 2.8, equip: 0.45, moveMul: 0.97, adsZoom: 1.2, adsTime: 0.25, recoil: [0.04, 0.01],
    spread: 0, adsSpread: 0, moveSpread: 0, airSpread: 0, bloom: 0, bloomMax: 0,
    proj: { speed: 27, gravity: 20, radius: 3.8, damage: 90, direct: 0, minMult: 0.3, self: 0.35, knock: 10, life: 1.5, bounce: 0.55, kind: 'grenade' },
  },
  detonator: {
    name: 'Detonator Bolt', slot: 'special', cls: 'Explosive Crossbow', type: 'projectile', fire: 'semi',
    interval: 0.5, mag: 1, reload: 1.35, equip: 0.4, moveMul: 1.0, adsZoom: 1.6, adsTime: 0.2, recoil: [0.03, 0.005],
    spread: 0, adsSpread: 0, moveSpread: 0, airSpread: 0, bloom: 0, bloomMax: 0,
    proj: { speed: 75, gravity: 7, radius: 3.4, damage: 70, direct: 50, headMult: 2, minMult: 0.35, self: 0.3, knock: 9, life: 5, stick: 0.85, kind: 'bolt' },
  },
  hookblade: {
    name: 'Hookblade', slot: 'special', cls: 'Grapple Knife', type: 'hook', fire: 'semi',
    interval: 0.5, mag: 1, reload: 4.5, equip: 0.3, moveMul: 1.1, recoil: [0.02, 0.0],
    spread: 0, adsSpread: 0, moveSpread: 0, airSpread: 0, bloom: 0, bloomMax: 0,
    hook: { speed: 95, range: 32, pullTime: 1.6, killRange: 2.6, breakDamage: 35 },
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
  const base = WEAPONS[id] || WEAPONS.vx9;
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

export const SLOT_ORDER = ['primary', 'secondary', 'melee', 'special'];

export const DEFAULT_LOADOUT = {
  primary: 'vx9', secondary: 'p17', melee: 'knife', special: 'hookblade',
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
    burst: 0, burstT: 0, charge: 0, ads: 0, bloom: 0, held: 0, melee: 0, btn: 0,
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
  if (w.switchT > 0) w.switchT -= dt;
  for (let i = 0; i < 2; i++) if (w.abCd[i] > 0) w.abCd[i] -= dt;
  w.bloom = Math.max(0, w.bloom - dt * 0.08);

  // Weapon switch
  const want = inp.slot | 0;
  if (want >= 0 && want < 4 && want !== w.cur && w.slots[want]) {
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
  return [w.cur, w.prev, w.ammo.slice(), r(w.cd), r(w.reload), r(w.switchT), w.burst, r(w.burstT), r(w.charge), r(w.ads), r(w.bloom), r(w.held), r(w.melee), w.btn, w.abCd.map(r), w.slots.slice(), w.atts.slice(), w.ab.slice()];
}

export function deserializeWeapon(w, a) {
  [w.cur, w.prev] = a;
  w.ammo = a[2].slice();
  w.cd = a[3]; w.reload = a[4]; w.switchT = a[5]; w.burst = a[6]; w.burstT = a[7]; w.charge = a[8]; w.ads = a[9];
  w.bloom = a[10]; w.held = a[11]; w.melee = a[12]; w.btn = a[13]; w.abCd = a[14].slice();
  if (a[15]) { w.slots = a[15].slice(); w.atts = a[16].slice(); w.ab = a[17].slice(); }
}
