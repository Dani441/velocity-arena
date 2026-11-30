// Network transports. NetClient talks to the real server over WebSockets.
// LocalTransport runs the exact same authoritative Room code in the browser for
// offline practice (solo movement training with target dummies — never a
// substitute for online play).
import { PROTOCOL_VERSION, DT } from '../../shared/constants.js';
import { Room } from '../../server/room.js';
import { sanitizeLoadout } from '../../shared/weapons.js';
import { sanitizeCosmetics } from '../../shared/progression.js';
import { createMoveState } from '../../shared/movement.js';

export class NetClient {
  constructor() {
    this.ws = null;
    this.onMessage = null;
    this.onClose = null;
    this.online = true;
  }

  connect(url, token, room) {
    return new Promise((resolve, reject) => {
      const ws = (this.ws = new WebSocket(url));
      let welcomed = false;
      const timer = setTimeout(() => { if (!welcomed) { ws.close(); reject(new Error('Connection timed out')); } }, 10000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token, room }));
      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (!welcomed) {
          if (m.t === 'welcome') { welcomed = true; clearTimeout(timer); resolve(m); return; }
          if (m.t === 'error') { clearTimeout(timer); reject(new Error(m.msg)); return; }
        }
        if (this.onMessage) this.onMessage(m);
      };
      ws.onerror = () => { if (!welcomed) { clearTimeout(timer); reject(new Error('Could not reach the game server')); } };
      ws.onclose = (e) => { clearTimeout(timer); if (welcomed && this.onClose) this.onClose(e.reason || 'Disconnected'); };
    });
  }

  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  close() { if (this.ws) { this.onClose = null; this.ws.close(); } }
}

class LocalAccounts {
  record() { return []; }
  grantXp(p, n) { p.xp += n; return null; }
  markDirty() {}
  setLoadout(p, l) { p.loadout = sanitizeLoadout(l); return p.loadout; }
  setCosmetics(p, c) { p.cosmetics = sanitizeCosmetics(c, p); return p.cosmetics; }
}

export class LocalTransport {
  constructor(mapId) {
    this.mapId = mapId;
    this.onMessage = null;
    this.onClose = null;
    this.online = false;
  }

  async connect(_url, _token, _room, profile) {
    const accounts = new LocalAccounts();
    this.room = new Room({ id: 'practice', map: this.mapId, maxPlayers: 1 }, accounts);
    this.room.mapName = 'Practice';
    const p = JSON.parse(JSON.stringify({ id: 'local', name: profile.name, xp: profile.xp, cosmetics: profile.cosmetics, loadout: profile.loadout, weaponKills: profile.weaponKills || {}, stats: {} }));
    let welcome = null;
    this.player = this.room.addPlayer((m) => {
      if (m.t === 'welcome') { welcome = m; return; }
      if (this.onMessage) queueMicrotask(() => this.onMessage && this.onMessage(m));
    }, p);
    this.player.spawnProtT = 0;
    this.dummies = this.room.map.spawns.slice(0, 8).map((s, i) => ({ s, t: i * 0.1 }));
    this.timer = setInterval(() => this.step(), DT * 1000);
    this.last = performance.now();
    this.acc = 0;
    return welcome;
  }

  step() {
    const now = performance.now();
    this.acc += Math.min(250, now - this.last);
    this.last = now;
    while (this.acc >= DT * 1000) {
      this.acc -= DT * 1000;
      // keep target dummies standing on the spawn points the player isn't using
      for (const d of this.dummies) {
        if (d.ent && !d.ent.dead) continue;
        d.t -= DT;
        if (d.t > 0) continue;
        const m = createMoveState(d.s[0], d.s[1], d.s[2], d.s[3]);
        const me = this.player.sim && this.player.sim.m.pos;
        if (me && Math.hypot(me[0] - d.s[0], me[2] - d.s[2]) < 4) { d.t = 1; continue; }
        d.ent = { id: this.room.nextEnt++, owner: 0, m, t: 1e9, yaw: d.s[3], jumpT: 0, dummy: true };
        this.room.decoys.push(d.ent);
        d.t = 2.5;
      }
      for (const dcy of this.room.decoys) if (dcy.dummy) { dcy.t = 1e9; dcy.m.vel[0] = dcy.m.vel[2] = 0; dcy.yaw = dcy.m.yaw; }
      this.room.update();
    }
  }

  send(obj) {
    const r = this.room, p = this.player;
    if (!r) return;
    switch (obj.t) {
      case 'i': r.queueInputs(p, obj.d); break;
      case 'ping': queueMicrotask(() => this.onMessage && this.onMessage({ t: 'pong', c: obj.c, s: r.time })); break;
      case 'loadout': r.setLoadout(p, obj.l); break;
      case 'cos': r.setCosmetics(p, obj.c); break;
      default: break;
    }
  }

  close() { clearInterval(this.timer); this.room = null; }
}
