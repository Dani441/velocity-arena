import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';
import { Room } from '../server/room.js';
import { Accounts } from '../server/accounts.js';
import { Database } from '../server/db.js';
import { PROTOCOL_VERSION, BTN } from '../shared/constants.js';
import { createPlayerSim } from '../shared/sim.js';

let app, base;
before(async () => {
  app = createServer({
    port: 0, host: '127.0.0.1', databasePath: ':memory:', maxPlayers: 8,
    rooms: [{ id: 'neon-1', map: 'neon', maxPlayers: 8 }, { id: 'skyreach-1', map: 'skyreach', maxPlayers: 8 }],
    allowedOrigins: ['*'], staticDir: './dist', serverName: 'test', region: 'test', trustProxy: false,
  });
  const addr = await app.listen(0, '127.0.0.1');
  base = `127.0.0.1:${addr.port}`;
});
after(async () => { await app.close(); });

async function post(path, body, token) {
  const r = await fetch(`http://${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

function connect(token, room) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${base}/ws`);
    const msgs = [];
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token, room })));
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

test('accounts: guest, register, login, profile', async () => {
  const g = await post('/api/guest', { name: 'Tester_1' });
  assert.equal(g.status, 200);
  assert.ok(g.body.token);
  assert.equal(g.body.profile.name, 'Tester_1');
  const reg = await post('/api/register', { username: 'tester_one', password: 'hunter2hunter2' }, g.body.token);
  assert.equal(reg.status, 200, JSON.stringify(reg.body));
  const bad = await post('/api/login', { username: 'tester_one', password: 'wrongpassword' });
  assert.equal(bad.status, 401);
  const ok = await post('/api/login', { username: 'tester_one', password: 'hunter2hunter2' });
  assert.equal(ok.status, 200);
  const me = await fetch(`http://${base}/api/me`, { headers: { authorization: `Bearer ${ok.body.token}` } }).then((r) => r.json());
  assert.equal(me.profile.name, 'tester_one');
  assert.equal(me.profile.daily.length, 3);
});

test('two real clients join the same room and see each other move', async () => {
  const a = await post('/api/guest', { name: 'Alpha' });
  const b = await post('/api/guest', { name: 'Bravo' });
  const ca = await connect(a.body.token, 'neon-1');
  const cb = await connect(b.body.token, 'neon-1');
  assert.ok(ca.welcome.id !== cb.welcome.id);
  // A runs forward for half a second
  let seq = 0;
  for (let i = 0; i < 30; i++) {
    ca.ws.send(JSON.stringify({ t: 'i', d: [[++seq, 0, 1, 0, 0, BTN.SPRINT, 0, 0]] }));
    await wait(16);
  }
  await wait(150);
  const snaps = cb.msgs.filter((m) => m.t === 's');
  assert.ok(snaps.length > 5, 'B receives snapshots');
  const last = snaps[snaps.length - 1];
  const aEntry = last.p.find((p) => p[0] === ca.welcome.id);
  assert.ok(aEntry && aEntry[1] !== 0, 'B sees A alive');
  const first = snaps.find((s) => s.p.find((p) => p[0] === ca.welcome.id && p.length > 2)).p.find((p) => p[0] === ca.welcome.id);
  const moved = Math.hypot(aEntry[1] - first[1], aEntry[3] - first[3]);
  assert.ok(moved > 2, `A moved ${moved.toFixed(2)}m as seen by B`);
  const aSnaps = ca.msgs.filter((m) => m.t === 's');
  assert.ok(aSnaps[aSnaps.length - 1].a >= seq - 3, 'inputs acknowledged');
  const board = cb.msgs.find((m) => m.t === 'b');
  assert.ok(board === undefined || board.l.length === 2);
  ca.ws.close(); cb.ws.close();
  await wait(100);
});

test('room combat: hitscan kill with lag compensation, XP and kill feed', () => {
  const db = new Database(':memory:');
  const acc = new Accounts(db);
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const ga = acc.createGuest('Shooter'), gb = acc.createGuest('Target');
  const outA = [], outB = [];
  const A = room.addPlayer((m) => outA.push(m), ga.profile);
  const B = room.addPlayer((m) => outB.push(m), gb.profile);
  // place them on the centre island facing each other, 10m apart
  A.sim = createPlayerSim([-6, 0, 15, 0], { primary: 'vx9' });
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

test('rocket jump: self knockback launches the shooter', () => {
  const db = new Database(':memory:');
  const acc = new Accounts(db);
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const g = acc.createGuest('Jumper');
  const P = room.addPlayer(() => {}, g.profile);
  P.sim = createPlayerSim([8, 0, 8, 0], { special: 'havoc' });
  P.spawnProtT = 0;
  for (let i = 0; i < 40; i++) { P.queue.push({ seq: i + 1, mx: 0, mz: 0, yaw: 0, pitch: -1.5, b: 0, slot: 3, rt: room.time }); room.update(); }
  P.queue.push({ seq: 41, mx: 0, mz: 0, yaw: 0, pitch: -1.5, b: BTN.FIRE, slot: 3, rt: room.time });
  let maxY = 0;
  for (let i = 0; i < 60; i++) { room.update(); maxY = Math.max(maxY, P.sim.m.pos[1]); if (!P.queue.length) P.queue.push({ seq: 42 + i, mx: 0, mz: 0, yaw: 0, pitch: -1.5, b: 0, slot: 3, rt: room.time }); }
  assert.ok(maxY > 2.5, `rocket jump height ${maxY.toFixed(2)}`);
  assert.ok(P.alive && P.hp < 100 && P.hp > 40, `self damage applied (hp ${P.hp})`);
});

test('hookblade: hook an enemy, get pulled in and execute them', () => {
  const db = new Database(':memory:');
  const acc = new Accounts(db);
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const ga = acc.createGuest('Hooker'), gb = acc.createGuest('Victim');
  const A = room.addPlayer(() => {}, ga.profile);
  const B = room.addPlayer(() => {}, gb.profile);
  A.sim = createPlayerSim([-6, 0, 15, 0], { special: 'hookblade' });
  B.sim = createPlayerSim([-6, 0, 3, 0], {});
  A.spawnProtT = B.spawnProtT = 0;
  const pitch = Math.atan2(1.0 - 1.65, 12);
  let seq = 0;
  for (let i = 0; i < 30; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 3, rt: room.time }); room.update(); }
  A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: BTN.FIRE, slot: 3, rt: room.time });
  room.update();
  let hooked = false;
  for (let i = 0; i < 150 && B.alive; i++) {
    A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 3, rt: room.time });
    room.update();
    if (A.hook) hooked = true;
  }
  assert.ok(hooked, 'hook connected');
  assert.equal(B.alive, false, 'victim executed');
  assert.equal(ga.profile.stats.executes, 1);
  assert.ok(ga.profile.stats.grappleKills >= 1);
});

test('hookblade counterplay: victim breaks the tether with an air dash', () => {
  const db = new Database(':memory:');
  const acc = new Accounts(db);
  const room = new Room({ id: 't', map: 'skyreach', maxPlayers: 8 }, acc);
  const A = room.addPlayer(() => {}, acc.createGuest('Hooker').profile);
  const B = room.addPlayer(() => {}, acc.createGuest('Dodger').profile);
  A.sim = createPlayerSim([-6, 0, 15, 0], { special: 'hookblade' });
  B.sim = createPlayerSim([-6, 0, -1, 0], {});
  A.spawnProtT = B.spawnProtT = 0;
  const pitch = Math.atan2(1.0 - 1.65, 16);
  let seq = 0, bseq = 0;
  for (let i = 0; i < 30; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 3, rt: room.time }); room.update(); }
  A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: BTN.FIRE, slot: 3, rt: room.time });
  for (let i = 0; i < 60 && !A.hook; i++) { A.queue.push({ seq: ++seq, mx: 0, mz: 0, yaw: 0, pitch, b: 0, slot: 3, rt: room.time }); room.update(); }
  assert.ok(A.hook, 'hook connected');
  // B jumps then dashes sideways
  B.queue.push({ seq: ++bseq, mx: 0, mz: 0, yaw: 0, pitch: 0, b: BTN.JUMP, slot: 0, rt: room.time });
  room.update();
  B.queue.push({ seq: ++bseq, mx: 1, mz: 0, yaw: 0, pitch: 0, b: BTN.DASH, slot: 0, rt: room.time });
  room.update();
  assert.equal(A.hook, null, 'dash broke the hook');
  assert.equal(B.alive, true);
});
