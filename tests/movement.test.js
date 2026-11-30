import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../shared/collision.js';
import { createPlayerSim, stepPlayerSim, serializeSim, deserializeSim } from '../shared/sim.js';
import { BTN, DT, MOVE } from '../shared/constants.js';

function flatWorld(extra = []) {
  return new World([{ min: [-200, -1, -200], max: [200, 0, 200], mat: 'ground' }, ...extra]);
}
const map = { jumpPads: [] };

function run(p, world, n, inputFn, ev = []) {
  for (let i = 0; i < n; i++) {
    const inp = { seq: p._seq = (p._seq || 0) + 1, mx: 0, mz: 0, yaw: 0, pitch: 0, b: 0, slot: 0, ...inputFn(i) };
    stepPlayerSim(p, inp, world, map, DT, 7, { shots: [], actions: [] }, ev);
  }
  return ev;
}
const hspeed = (p) => Math.hypot(p.m.vel[0], p.m.vel[2]);

test('sprinting reaches sprint speed on flat ground', () => {
  const w = flatWorld();
  const p = createPlayerSim([0, 0, 0, 0], {});
  run(p, w, 120, () => ({ mz: 1, b: BTN.SPRINT }));
  assert.ok(p.m.onGround);
  assert.ok(Math.abs(hspeed(p) - MOVE.sprintSpeed) < 0.3, `speed ${hspeed(p)}`);
});

test('bunny hopping with air strafing gains speed', () => {
  const w = flatWorld();
  const p = createPlayerSim([0, 0, 0, 0], {});
  run(p, w, 90, () => ({ mz: 1, b: BTN.SPRINT }));
  let yaw = 0, dir = 1, t = 0;
  for (let i = 0; i < 600; i++) {
    t++;
    if (t % 40 === 0) dir = -dir;
    yaw += dir * 0.035;
    const b = p.m.onGround ? BTN.JUMP : 0;
    run(p, w, 1, () => ({ mx: dir > 0 ? -1 : 1, mz: 0, yaw, b }));
  }
  assert.ok(hspeed(p) > MOVE.sprintSpeed + 2, `bhop speed ${hspeed(p).toFixed(2)}`);
});

test('slide gives a boost and preserves momentum longer than walking', () => {
  const w = flatWorld();
  const p = createPlayerSim([0, 0, 0, 0], {});
  run(p, w, 90, () => ({ mz: 1, b: BTN.SPRINT }));
  const ev = run(p, w, 1, () => ({ mz: 1, b: BTN.SPRINT | BTN.CROUCH }));
  assert.ok(ev.includes('slide'));
  assert.ok(hspeed(p) > MOVE.sprintSpeed + 2);
  run(p, w, 30, () => ({ mz: 1, b: BTN.SPRINT | BTN.CROUCH }));
  assert.ok(p.m.sliding && hspeed(p) > 7, `slide speed ${hspeed(p)}`);
});

test('double jump and air dash work once per airtime', () => {
  const w = flatWorld();
  const p = createPlayerSim([0, 0, 0, 0], {});
  run(p, w, 10, () => ({}));
  const ev = [];
  run(p, w, 1, () => ({ b: BTN.JUMP }), ev);
  run(p, w, 15, () => ({}), ev);
  run(p, w, 1, () => ({ b: BTN.JUMP }), ev);
  run(p, w, 2, () => ({}), ev);
  run(p, w, 1, () => ({ b: BTN.JUMP }), ev);
  assert.equal(ev.filter((e) => e === 'djump').length, 1);
  run(p, w, 1, () => ({ mz: 1, b: BTN.DASH }), ev);
  assert.ok(ev.includes('dash'));
  assert.ok(hspeed(p) >= MOVE.dashSpeed - 0.5);
});

test('wall run along a wall, then wall jump away', () => {
  // wall at x = 1.0 .. 2 along z
  const w = flatWorld([{ min: [1, 0, -100], max: [2, 20, 100] }]);
  const p = createPlayerSim([0.45, 0, 0, 0], {});
  // run forward (−z) sprinting, then jump next to the wall
  run(p, w, 60, () => ({ mz: 1, b: BTN.SPRINT }));
  const ev = run(p, w, 1, () => ({ mz: 1, b: BTN.SPRINT | BTN.JUMP }));
  run(p, w, 20, () => ({ mz: 1, mx: 0.3, b: BTN.SPRINT }), ev);
  assert.ok(ev.includes('wallrun'), 'should start wall run: ' + ev.join(','));
  assert.equal(p.m.wall, 1);
  const y = p.m.pos[1];
  assert.ok(y > 0.5, 'should be off the ground while wall running');
  run(p, w, 1, () => ({ mz: 1, b: BTN.SPRINT | BTN.JUMP }), ev);
  assert.ok(ev.includes('walljump'));
  assert.ok(p.m.vel[0] < -3, 'pushed away from wall');
});

test('mantles onto a ledge in front', () => {
  const w = flatWorld([{ min: [-3, 0, -5], max: [3, 1.8, -3] }]);
  const p = createPlayerSim([0, 0, 0, 0], {});
  const ev = [];
  run(p, w, 40, () => ({ mz: 1 }), ev); // walk up against the ledge
  run(p, w, 1, () => ({ mz: 1, b: BTN.JUMP }), ev);
  run(p, w, 22, () => ({ mz: 1 }), ev);
  assert.ok(ev.includes('mantle') || ev.includes('vault'), ev.join(','));
  assert.ok(p.m.pos[1] > 1.7, `y=${p.m.pos[1]}`);
});

test('vaults over low cover while sprinting', () => {
  const w = flatWorld([{ min: [-3, 0, -6], max: [3, 1.1, -5.4] }]);
  const p = createPlayerSim([0, 0, 0, 0], {});
  const ev = run(p, w, 80, () => ({ mz: 1, b: BTN.SPRINT }));
  assert.ok(ev.includes('vault'), ev.join(','));
  assert.ok(p.m.pos[2] < -6, 'ended past the obstacle');
});

test('grapple attaches to geometry and pulls toward it', () => {
  const w = flatWorld([{ min: [-5, 20, -30], max: [5, 22, -28] }]);
  const p = createPlayerSim([0, 0, 0, 0], {});
  run(p, w, 5, () => ({}));
  const pitch = Math.atan2(20.5 - 1.65, 28);
  const ev = run(p, w, 45, () => ({ pitch, b: BTN.GRAPPLE }));
  assert.ok(ev.includes('gattach'), ev.join(','));
  assert.ok(p.m.pos[1] > 2 && p.m.pos[2] < -5, `pos ${p.m.pos}`);
  run(p, w, 1, () => ({ pitch, b: 0 }), ev);
  assert.equal(p.m.g.s, 0);
  assert.ok(Math.hypot(...p.m.vel) > 10, 'momentum preserved after release');
});

test('simulation is deterministic and survives serialize/deserialize', () => {
  const w = flatWorld([{ min: [1, 0, -100], max: [2, 20, 100] }]);
  const inputs = [];
  for (let i = 0; i < 300; i++) inputs.push({ seq: i + 1, mx: Math.sin(i / 20), mz: 1, yaw: i * 0.01, pitch: 0, b: (i % 37 === 0 ? BTN.JUMP : 0) | BTN.SPRINT | (i % 53 < 10 ? BTN.CROUCH : 0) | (i % 3 ? BTN.FIRE : 0), slot: 0 });
  const a = createPlayerSim([0, 0, 0, 0], {});
  const b = createPlayerSim([0, 0, 0, 0], {});
  for (let i = 0; i < 300; i++) {
    stepPlayerSim(a, inputs[i], w, map, DT, 3, { shots: [], actions: [] }, []);
    if (i === 150) {
      const snap = JSON.parse(JSON.stringify(serializeSim(a)));
      deserializeSim(b, snap);
    }
    if (i > 150) stepPlayerSim(b, inputs[i], w, map, DT, 3, { shots: [], actions: [] }, []);
  }
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(a.m.pos[k] - b.m.pos[k]) < 0.05, `axis ${k}: ${a.m.pos[k]} vs ${b.m.pos[k]}`);
  assert.deepEqual(a.w.ammo, b.w.ammo);
});
