// One predicted player step = weapon/abilities + movement.
// The server calls this for every received input; the client calls it for
// prediction and for replaying unacknowledged inputs after a correction.

import { createMoveState, stepMovement, serializeMove, deserializeMove } from './movement.js';
import { createWeaponState, stepWeapon, applyBlink, serializeWeapon, deserializeWeapon, WEAPONS } from './weapons.js';
import { BTN } from './constants.js';
import { hash2 } from './rng.js';

export function createPlayerSim(spawn, loadout) {
  return {
    m: createMoveState(spawn[0], spawn[1], spawn[2], spawn[3] || 0),
    w: createWeaponState(loadout),
  };
}

/**
 * @param p player sim {m, w}
 * @param inp input {seq, mx, mz, yaw, pitch, b, slot}
 * @param out {shots:[], actions:[]} receives shots fired and abilities used
 * @param ev  array of event strings (sounds / stats)
 */
export function stepPlayerSim(p, inp, world, map, dt, salt, out, ev) {
  p.m.yaw = inp.yaw;
  p.m.pitch = Math.max(-1.55, Math.min(1.55, inp.pitch));
  stepWeapon(p.w, p.m, inp, dt, hash2(salt, inp.seq), out, ev);
  const st = WEAPONS[p.w.slots[p.w.cur]];
  const mi = st && st.grappleOnAds && (inp.b & BTN.ADS) ? { ...inp, b: inp.b | BTN.GRAPPLE } : inp;
  stepMovement(p.m, mi, world, map, dt, ev);
  for (const a of out.actions) {
    if (a.id === 'blink' && !a.done) {
      a.from = p.m.pos.slice();
      applyBlink(p.m, world, (x, y, z, h) => world.playerBlocked(x, y, z, h));
      a.to = p.m.pos.slice();
      a.done = true;
    }
  }
}

export function serializeSim(p) {
  return [serializeMove(p.m), serializeWeapon(p.w)];
}

export function deserializeSim(p, a) {
  deserializeMove(p.m, a[0]);
  deserializeWeapon(p.w, a[1]);
}
