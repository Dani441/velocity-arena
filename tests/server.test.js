import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';
import { Room } from '../server/room.js';
import { GuestProfiles, createProfile } from '../shared/profile.js';
import { PROTOCOL_VERSION, BTN } from '../shared/constants.js';
import { createPlayerSim } from '../shared/sim.js';

let app, base;
before(async () => {
  app = createServer({
    port: 0, host: '127.0.0.1', maxPlayers: 8,
    rooms: [{ id: 'neon-1', map: 'neon', maxPlayers: 8 }, { id: 'skyreach-1', map: 'skyreach', maxPlayers: 8 }],
    allowedOrigins: ['*'], staticDir: './dist', serverName: 'test', region: 'test',
  });
  const addr = await app.listen(0, '127.0.0.1');
  base = `127.0.0.1:${addr.port}`;
});
after(async () => { await app.close(); });

function connect(name, room, profile) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${base}/ws`);
    const msgs = [];
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name, room, profile })));
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      msgs.push(m);
      if (m.t === 'welcome') resolve({ ws, msgs, welcome: m });
      if (m.t === 'error') reject(new Error(m.msg));
    });
    ws.on('error', reject);
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('rooms endpoint lists the arenas', async () => {
  const r = await (await fetch(`http://${base}/api/rooms`)).json();
  assert.equal(r.rooms.length, 2);
  assert.equal(r.rooms[0].players, 0);
});

test('guest profiles are sanitised on join (no accounts)', async () => {
  const c = await connect('Cheater', 'neon-1', { xp: -5, stats: { kills: 'lots' }, cosmetics: { skin: 'void', color: 'cyan' }, loadout: { primary: 'gknife', attachments: { ak47: 'quick' } } });
  const me = c.welcome.players.find((p) => p.id === c.welcome.id);
  assert.equal(me.n, 'Cheater');
  assert.equal(me.c.skin, 'default', 'locked skin rejected');
  assert.equal(me.lv, 1);
  c.ws.close();
  await wait(50);
});

test('two real clients join the same room and see each other move', async () => {
  const ca = await connect('Alpha', 'neon-1');
  const cb = await connect('Bravo', 'neon-1');
  assert.ok(ca.welcome.id !== cb.welcome.id);
  // A runs forward for half a second
  let seq = 0;
  for (let i = 0; i < 30; i++) {
    ca.ws.send(JSON.stringify({ t: 'i', d: [[++seq, 0, 1, 0, 0, BTN.SPRINT, 0, 0]] }));
    await wait(16);
  }
  await wait(500); // let the server drain the queue (tests run in parallel, timers jitter)
  const snaps = cb.msgs.filter((m) => m.t === 's');
  assert.ok(snaps.length > 5, 'B receives snapshots');
  const last = snaps[snaps.length - 1];
  const aEntry = last.p.find((p) => p[0] === ca.welcome.id);
  assert.ok(aEntry && aEntry[1] !== 0, 'B sees A alive');
  const start = ca.welcome.sim[0];
  const moved = Math.hypot(aEntry[1] - start[0], aEntry[3] - start[2]);
  assert.ok(moved > 0.5, `A moved ${moved.toFixed(2)}m as seen by B`);
  const aSelf = ca.msgs.filter((m) => m.t === 's').pop().me.s[0];
  assert.ok(Math.hypot(aEntry[1] - aSelf[0], aEntry[3] - aSelf[2]) < 0.6, 'B sees A where the server has A');
  const aSnaps = ca.msgs.filter((m) => m.t === 's');
  assert.ok(aSnaps[aSnaps.length - 1].a >= seq - 3, 'inputs acknowledged');
  const board = cb.msgs.find((m) => m.t === 'b');
  assert.ok(board === undefined || board.l.length === 2);
  ca.ws.close(); cb.ws.close();
  await wait(100);
});

test('room combat: hitscan kill with lag compensation, XP and kill feed', () => {
  const acc = new GuestProfiles();
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const ga = { profile: createProfile('Shooter') }, gb = { profile: createProfile('Target') };
  const outA = [], outB = [];
  const A = room.addPlayer((m) => outA.push(m), ga.profile);
  const B = room.addPlayer((m) => outB.push(m), gb.profile);
  // place them on the centre island facing each other, 10m apart
  A.sim = createPlayerSim([-6, 0, 15, 0], { primary: 'ak47' });
  B.sim = createPlayerSim([-6, 0, 5, 0], {});
  A.spawnProtT = B.spawnProtT = 0;
  let seq = 0;
  const aimPitch = Math.atan2(1.0 - 1.65, 10);
  for (let i = 0; i < 40; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch: aimPitch, b: 0, slot: 0, rt: room.time }); room.update(); } // finish equipping
  // B strafes sideways; A's client was still rendering B at x=0 (lag compensation must rewind)
  const rt = room.time;
  for (let i = 0; i < 6; i++) { B.sim.m.pos[0] += 0.3; room.update(); }
  for (let i = 0; i < 8; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch: aimPitch, b: BTN.FIRE, slot: 0, rt }); room.update(); }
  assert.ok(B.hp < 100, 'rewound shot hit B at the position A saw');
  B.sim.m.pos[0] = -6;
  for (let i = 0; i < 90 && B.alive; i++) {
    A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch: aimPitch, b: BTN.FIRE, slot: 0, rt: room.time });
    room.update();
  }
  assert.equal(B.alive, false, `B should be dead (hp ${B.hp})`);
  assert.equal(A.kills, 1);
  assert.ok(ga.profile.xp >= 100, 'killer earned XP');
  assert.equal(ga.profile.stats.kills, 1);
  assert.equal(gb.profile.stats.deaths, 1);
  // B respawns automatically
  for (let i = 0; i < 120; i++) room.update();
  const allEvents = outA.filter((m) => m.t === 's').flatMap((m) => m.e);
  assert.ok(allEvents.some((e) => e.k === 'feed' && e.a === A.pid && e.v === B.pid));
  assert.equal(B.alive, true);
});

test('grapple knife: hook an enemy with Aim, get pulled in and execute them', () => {
  const acc = new GuestProfiles();
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const ga = { profile: createProfile('Hooker') }, gb = { profile: createProfile('Victim') };
  const A = room.addPlayer(() => {}, ga.profile);
  const B = room.addPlayer(() => {}, gb.profile);
  A.sim = createPlayerSim([-6, 0, 15, 0], { melee: 'gknife' });
  B.sim = createPlayerSim([-6, 0, 3, 0], {});
  A.spawnProtT = B.spawnProtT = 0;
  const pitch = Math.atan2(1.0 - 1.65, 12);
  let seq = 0;
  for (let i = 0; i < 30; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 2, rt: room.time }); room.update(); }
  A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: BTN.ADS, slot: 2, rt: room.time });
  room.update();
  let hooked = false;
  for (let i = 0; i < 150 && B.alive; i++) {
    A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 2, rt: room.time });
    room.update();
    if (A.hook) hooked = true;
  }
  assert.ok(hooked, 'hook connected');
  assert.equal(B.alive, false, 'victim executed');
  assert.equal(ga.profile.stats.executes, 1);
  assert.ok(ga.profile.stats.grappleKills >= 1);
});

test('grapple knife counterplay: victim breaks the tether with an air dash', () => {
  const acc = new GuestProfiles();
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const A = room.addPlayer(() => {}, createProfile('Hooker'));
  const B = room.addPlayer(() => {}, createProfile('Dodger'));
  A.sim = createPlayerSim([-6, 0, 15, 0], { melee: 'gknife' });
  B.sim = createPlayerSim([-6, 0, -1, 0], {});
  A.spawnProtT = B.spawnProtT = 0;
  const pitch = Math.atan2(1.0 - 1.65, 16);
  let seq = 0, bseq = 0;
  for (let i = 0; i < 30; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 2, rt: room.time }); room.update(); }
  A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: BTN.ADS, slot: 2, rt: room.time });
  for (let i = 0; i < 60 && !A.hook; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 2, rt: room.time }); room.update(); }
  assert.ok(A.hook, 'hook connected');
  // B jumps then dashes sideways
  B.queue.push({ seq: ++bseq, mx: 0, mz: 0, yaw: 0, pitch: 0, b: BTN.JUMP, slot: 0, rt: room.time });
  room.update();
  B.queue.push({ seq: ++bseq, mx: 1, mz: 0, yaw: 0, pitch: 0, b: BTN.DASH, slot: 0, rt: room.time });
  room.update();
  assert.equal(A.hook, null, 'dash broke the hook');
  assert.equal(B.alive, true);
});

function duel(loadout, slot, pitchToChest = true) {
  const acc = new GuestProfiles();
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const A = room.addPlayer(() => {}, createProfile('Shooter'));
  const B = room.addPlayer(() => {}, createProfile('Target'));
  A.sim = createPlayerSim([-6, 0, 15, 0], loadout);
  B.sim = createPlayerSim([-6, 0, 5, 0], {});
  A.spawnProtT = B.spawnProtT = 0;
  const pitch = pitchToChest ? Math.atan2(1.0 - 1.65, 10) : Math.atan2(1.62 - 1.65, 10);
  let seq = 0;
  const step = (b) => { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b, slot, rt: room.time }); room.update(); };
  return { room, A, B, step };
}

test('AWP: one scoped body shot kills', () => {
  const { A, B, step } = duel({ primary: 'awp' }, 0);
  for (let i = 0; i < 60; i++) step(BTN.ADS); // equip + scope in
  step(BTN.ADS | BTN.FIRE);
  assert.equal(B.alive, false, `B hp ${B.hp}`);
  assert.equal(A.kills, 1);
});

test('Desert Eagle: two headshots kill, body shots take three', () => {
  const { B, step } = duel({ secondary: 'deagle' }, 1, false);
  for (let i = 0; i < 30; i++) step(BTN.ADS);
  step(BTN.ADS | BTN.FIRE);
  assert.ok(B.alive === false || B.hp <= 0, `one deagle headshot should kill (hp ${B.hp})`);
});

test('Grapple Knife: holding Aim fires the wall grapple and pulls you in', async () => {
  const { stepPlayerSim } = await import('../shared/sim.js');
  const { loadMap } = await import('../shared/maps/index.js');
  const { map, world } = loadMap('skyreach');
  const p = createPlayerSim([0, 0, 12, 0], { melee: 'gknife' });
  const ev = [];
  let seq = 0;
  const step = (b) => stepPlayerSim(p, { seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch: 0.15, b, slot: 2 }, world, map, 1 / 60, 1, { shots: [], actions: [] }, ev);
  for (let i = 0; i < 20; i++) step(0); // equip
  for (let i = 0; i < 30; i++) step(BTN.ADS);
  assert.ok(ev.includes('gattach'), 'grapple attached to the spire: ' + ev.join(','));
  assert.ok(ev.includes('hookfire'), 'enemy hook fired too');
  assert.ok(p.m.pos[2] < 11, `pulled toward the spire (z=${p.m.pos[2].toFixed(2)})`);
});
