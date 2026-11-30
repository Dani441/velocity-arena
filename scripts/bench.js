// Server load benchmark: N simulated connections sending varied inputs into one room.
import { Room } from '../server/room.js';
import { Accounts } from '../server/accounts.js';
import { Database } from '../server/db.js';
import { BTN } from '../shared/constants.js';

const N = +(process.argv[2] || 16);
const acc = new Accounts(new Database(':memory:'));
const room = new Room({ id: 'b', map: process.argv[3] || 'neon', maxPlayers: 32 }, acc);
let bytes = 0;
const players = [];
for (let i = 0; i < N; i++) players.push(room.addPlayer((m) => { bytes += JSON.stringify(m).length; }, acc.createGuest('Bot' + i).profile));
const seqs = players.map(() => 0);
const t0 = performance.now();
const TICKS = 1200;
for (let t = 0; t < TICKS; t++) {
  players.forEach((p, i) => {
    let b = BTN.SPRINT;
    if ((t + i * 7) % 45 === 0) b |= BTN.JUMP;
    if ((t + i * 3) % 30 < 12) b |= BTN.FIRE;
    if ((t + i) % 200 === 50) b |= BTN.GRAPPLE;
    p.queue.push({ seq: ++seqs[i], mx: Math.sin((t + i * 20) / 40), mz: 1, yaw: (t * 0.02 + i) % 6.28, pitch: Math.sin(t / 60) * 0.3, b, slot: (t / 300 + i) % 4 | 0, rt: room.time - 0.1 });
  });
  room.update();
}
const ms = (performance.now() - t0) / TICKS;
console.log(`${N} players: ${ms.toFixed(3)} ms/tick (budget 16.7), ${(bytes / (TICKS / 60) / N / 1024).toFixed(1)} KB/s per client, kills ${players.reduce((a, p) => a + p.kills, 0)}`);
