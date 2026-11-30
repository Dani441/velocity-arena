// End-to-end prediction test: a headless client predicts its own movement with the
// shared sim over a laggy WebSocket, and we check the server agrees (tiny corrections only).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';
import { PROTOCOL_VERSION, BTN, DT } from '../shared/constants.js';
import { createPlayerSim, stepPlayerSim, deserializeSim } from '../shared/sim.js';
import { loadMap } from '../shared/maps/index.js';

let app, base;
before(async () => {
  app = createServer({
    port: 0, host: '127.0.0.1', databasePath: ':memory:', maxPlayers: 8,
    rooms: [{ id: 'neon-1', map: 'neon', maxPlayers: 8 }], allowedOrigins: ['*'], staticDir: './dist', serverName: 't', region: 't', trustProxy: false,
  });
  const addr = await app.listen(0, '127.0.0.1');
  base = `127.0.0.1:${addr.port}`;
});
after(async () => { await app.close(); });

test('client prediction stays in sync with the authoritative server under 80ms latency', async () => {
  const g = await (await fetch(`http://${base}/api/guest`, { method: 'POST', body: '{}' })).json();
  const ws = new WebSocket(`ws://${base}/ws`);
  const LAG = 40; // ms each way
  const { map, world } = loadMap('neon');
  let sim, salt, seq = 0;
  const pending = [];
  const errors = [];
  let snaps = 0;
  await new Promise((resolve) => {
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: g.token, room: 'neon-1' })));
    ws.on('message', (d) => setTimeout(() => {
      const m = JSON.parse(d.toString());
      if (m.t === 'welcome') {
        salt = m.salt;
        sim = createPlayerSim([0, 0, 0, 0], {});
        deserializeSim(sim, m.sim);
        resolve();
      } else if (m.t === 's' && m.me.alive && sim) {
        snaps++;
        while (pending.length && pending[0].seq <= m.a) pending.shift();
        const before = sim.m.pos.slice();
        deserializeSim(sim, m.me.s);
        for (const inp of pending) stepPlayerSim(sim, inp, world, map, DT, salt, { shots: [], actions: [] }, []);
        errors.push(Math.hypot(before[0] - sim.m.pos[0], before[1] - sim.m.pos[1], before[2] - sim.m.pos[2]));
      }
    }, LAG));
  });
  // 4 seconds of varied movement: sprint, jump, slide, strafe, dash, turn
  const start = Date.now();
  let tick = 0;
  await new Promise((resolve) => {
    const iv = setInterval(() => {
      const t = tick++;
      let b = BTN.SPRINT;
      if (t % 50 === 10) b |= BTN.JUMP;
      if (t % 50 === 20) b |= BTN.DASH;
      if (t % 90 > 60) b |= BTN.CROUCH;
      if (t % 70 < 5) b |= BTN.FIRE;
      const inp = { seq: ++seq, mx: Math.sin(t / 25), mz: 1, yaw: t * 0.012, pitch: 0, b, slot: 0, rt: 0 };
      stepPlayerSim(sim, inp, world, map, DT, salt, { shots: [], actions: [] }, []);
      pending.push(inp);
      setTimeout(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'i', d: [[inp.seq, inp.mx, inp.mz, inp.yaw, inp.pitch, inp.b, inp.slot, inp.rt]] })), LAG);
      if (Date.now() - start > 4000) { clearInterval(iv); resolve(); }
    }, 1000 / 60);
  });
  await new Promise((r) => setTimeout(r, 300));
  ws.close();
  assert.ok(snaps > 60, `received ${snaps} snapshots`);
  const sorted = errors.slice().sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const max = sorted[sorted.length - 1];
  assert.ok(p95 < 0.05, `95th percentile correction ${p95.toFixed(4)}m (max ${max.toFixed(3)}m)`);
});
