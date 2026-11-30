// A continuous free-for-all arena. Runs the authoritative simulation for every
// connected player: inputs → shared sim → shots/abilities → damage → snapshots.
import { loadMap } from '../shared/maps/index.js';
import { createPlayerSim, stepPlayerSim, serializeSim } from '../shared/sim.js';
import { createMoveState, stepMovement, eyePos } from '../shared/movement.js';
import { rayPlayer } from '../shared/collision.js';
import { weaponStats, WEAPON_IDS, WEAPONS, sanitizeLoadout } from '../shared/weapons.js';
import { XP, levelInfo, TITLES } from '../shared/progression.js';
import {
  DT, BTN, SNAPSHOT_EVERY, MAX_REWIND, MAX_HEALTH, RESPAWN_TIME, SPAWN_PROTECTION, REGEN_DELAY, REGEN_RATE, PLAYER_RADIUS,
} from '../shared/constants.js';

const WIDX = Object.fromEntries(WEAPON_IDS.map((id, i) => [id, i]));
const PROJ_KINDS = ['rocket', 'grenade', 'bolt', 'knife', 'hook', 'smoke'];
const MOVE_SOUNDS = new Set(['jump', 'djump', 'walljump', 'dash', 'slide', 'gfire', 'gattach', 'landhard', 'mantle', 'vault', 'pad', 'reload', 'switch', 'swing', 'melee', 'charge', 'slidejump', 'climb']);
const STREAK_NAMES = { 3: 'Killing Spree', 5: 'Rampage', 7: 'Dominating', 10: 'Unstoppable', 15: 'Godlike', 20: 'Velocity Demon', 25: 'Beyond Physics' };
const r2 = (v) => Math.round(v * 100) / 100;
const r1 = (v) => Math.round(v * 10) / 10;

export class Room {
  constructor({ id, map, maxPlayers }, profiles) {
    this.id = id;
    this.mapId = map;
    const loaded = loadMap(map);
    this.map = loaded.map;
    this.world = loaded.world;
    this.maxPlayers = maxPlayers;
    this.profiles = profiles;
    this.players = new Map();
    this.nextPid = 1;
    this.tick = 0;
    this.time = 0;
    this.history = [];
    this.projectiles = [];
    this.smokes = [];
    this.decoys = [];
    this.nextEnt = 1;
    this.events = [];
  }

  get count() { return this.players.size; }

  info() {
    return { id: this.id, map: this.mapId, mapName: this.map.name, players: this.players.size, max: this.maxPlayers };
  }

  // ------------------------------------------------------------ players
  addPlayer(send, profile) {
    const pid = this.nextPid++;
    if (this.nextPid > 60000) this.nextPid = 1;
    const lvl = levelInfo(profile.xp).level;
    const p = {
      pid, send, profile, name: profile.name, profDirty: false, profSent: 0,
      cos: profile.cosmetics, level: lvl, title: (TITLES[profile.cosmetics.title] || TITLES.rookie).name,
      loadout: sanitizeLoadout(profile.loadout), pendingLoadout: null,
      salt: (Math.random() * 0x7fffffff) | 0,
      sim: null, alive: false, hp: 0, shield: 0, shieldT: 0, respawnT: 0, spawnProtT: 0, deadT: 0,
      lastDamageT: -99, damageLog: new Map(), lastKiller: 0, lastHitBy: 0,
      kills: 0, deaths: 0, streak: 0, score: 0, lastKillT: -99, multi: 0,
      queue: [], ackSeq: 0, budget: 4, lastSeqQueued: 0, lastButtons: 0,
      hook: null, pulledBy: 0, events: [], ping: 0,
      distAcc: 0, lastPos: null, statT: 0, lastActive: this.time, lastYaw: 0, joinT: this.time,
    };
    this.players.set(pid, p);
    this.respawn(p);
    send({
      t: 'welcome', id: pid, salt: p.salt, room: this.info(), tick: this.tick, time: this.time,
      players: [...this.players.values()].map((o) => this.playerInfo(o)),
      sim: serializeSim(p.sim),
    });
    this.events.push({ k: 'join', ...this.playerInfo(p) });
    return p;
  }

  playerInfo(p) {
    return { id: p.pid, n: p.name, c: p.cos, lv: p.level, ti: p.title };
  }

  removePlayer(p) {
    if (!this.players.has(p.pid)) return;
    this.breakHooksInvolving(p);
    this.players.delete(p.pid);
    this.flushPlayerStats(p);
    this.events.push({ k: 'leave', id: p.pid });
  }

  setLoadout(p, l) {
    const clean = this.profiles.setLoadout(p.profile, l);
    p.profDirty = true;
    // apply instantly if just spawned, otherwise on next respawn
    if (p.alive && this.time - p.spawnT < 3 && p.spawnProtT > 0) { p.loadout = clean; this.respawn(p, p.sim.m.pos.concat([p.sim.m.yaw])); }
    else p.pendingLoadout = clean;
  }

  setCosmetics(p, c) {
    p.cos = this.profiles.setCosmetics(p.profile, c);
    p.profDirty = true;
    p.title = (TITLES[p.cos.title] || TITLES.rookie).name;
    this.events.push({ k: 'info', ...this.playerInfo(p) });
  }

  /** Validate and queue client inputs: [[seq, mx, mz, yaw, pitch, b, slot, rt], ...] */
  queueInputs(p, arr) {
    if (!Array.isArray(arr)) return;
    for (const a of arr.slice(0, 30)) {
      if (!Array.isArray(a) || a.length < 8) continue;
      const seq = a[0];
      if (!Number.isInteger(seq) || seq <= p.lastSeqQueued) continue;
      const nums = a.slice(1, 8);
      if (!nums.every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
      if (p.queue.length >= 120) break;
      p.lastSeqQueued = seq;
      p.queue.push({
        seq,
        mx: Math.max(-1, Math.min(1, a[1])),
        mz: Math.max(-1, Math.min(1, a[2])),
        yaw: a[3] % (Math.PI * 64),
        pitch: Math.max(-1.55, Math.min(1.55, a[4])),
        b: a[5] & 0xffff,
        slot: Math.max(0, Math.min(3, a[6] | 0)),
        rt: a[7],
      });
    }
  }

  respawn(p, at) {
    if (p.pendingLoadout) { p.loadout = p.pendingLoadout; p.pendingLoadout = null; }
    const s = at || this.chooseSpawn(p);
    p.sim = createPlayerSim(s, p.loadout);
    p.sim.m.btn = p.lastButtons;
    p.sim.w.btn = p.lastButtons;
    p.alive = true;
    p.hp = MAX_HEALTH;
    p.shield = 0;
    p.shieldT = 0;
    p.spawnProtT = SPAWN_PROTECTION;
    p.spawnT = this.time;
    p.lastPos = p.sim.m.pos.slice();
    p.damageLog.clear();
    p.hook = null;
    p.pulledBy = 0;
    p.lifeKills = 0;
    p.events.push({ k: 'spawn' });
    this.events.push({ k: 'spawned', id: p.pid });
  }

  chooseSpawn(p) {
    const enemies = [...this.players.values()].filter((o) => o !== p && o.alive && o.sim);
    let best = null, bestScore = -Infinity;
    for (const s of this.map.spawns) {
      let minD = 200;
      for (const e of enemies) {
        const m = e.sim.m;
        minD = Math.min(minD, Math.hypot(m.pos[0] - s[0], m.pos[1] - s[1], m.pos[2] - s[2]));
      }
      const score = Math.min(minD, 60) + Math.random() * 15;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    return best || this.map.spawns[0];
  }

  // ------------------------------------------------------------ tick
  update() {
    this.tick++;
    this.time += DT;
    for (const p of this.players.values()) {
      // 3% slack absorbs client clock drift; a long backlog (stalled tab, network burst) is trimmed
      p.budget = Math.min(p.budget + 1.03, 10);
      if (p.queue.length > 24) {
        const drop = p.queue.splice(0, p.queue.length - 6);
        const last = drop[drop.length - 1];
        if (p.sim) { p.sim.m.btn = last.b; p.sim.w.btn = last.b; }
      }
      while (p.queue.length && p.budget >= 1) {
        p.budget -= 1;
        this.processInput(p, p.queue.shift());
      }
    }
    this.updateHooks();
    this.updateProjectiles();
    this.updateEntities();
    for (const p of this.players.values()) this.updatePlayer(p);
    this.recordHistory();
    if (this.tick % SNAPSHOT_EVERY === 0) this.sendSnapshots();
    if (this.tick % 60 === 0) this.sendBoard();
  }

  processInput(p, inp) {
    p.ackSeq = inp.seq;
    p.lastButtons = inp.b;
    if (inp.b || inp.mx || inp.mz || Math.abs(inp.yaw - p.lastYaw) > 0.01) p.lastActive = this.time;
    p.lastYaw = inp.yaw;
    p.lastRt = inp.rt;
    if (!p.alive) {
      if ((inp.b & (BTN.FIRE | BTN.JUMP)) && this.time - p.deadT > 0.7) p.respawnT = 0;
      return;
    }
    const out = { shots: [], actions: [] }, ev = [];
    if (p.hook && p.hook.state === 'pull') {
      const v = this.players.get(p.hook.target);
      if (v && v.alive) p.sim.m.pull = [v.sim.m.pos[0], v.sim.m.pos[1] + 0.9, v.sim.m.pos[2]];
    } else p.sim.m.pull = null;
    stepPlayerSim(p.sim, inp, this.world, this.map, DT, p.salt, out, ev);
    for (const e of ev) {
      if (MOVE_SOUNDS.has(e)) this.events.push({ k: 'mv', id: p.pid, e });
      if (e === 'walljump') this.stat(p, 'wallJumps', 1);
      else if (e === 'slide') this.stat(p, 'slides', 1);
      else if (e === 'gattach') this.stat(p, 'grapples', 1);
      else if (e === 'dash') { this.stat(p, 'dashes', 1); if (p.pulledBy) this.breakHook(this.players.get(p.pulledBy), 'dash'); }
    }
    if (out.shots.length && p.spawnProtT > 0) p.spawnProtT = 0;
    for (const shot of out.shots) this.fire(p, shot, inp);
    for (const a of out.actions) this.ability(p, a);
  }

  updatePlayer(p) {
    if (!p.alive) {
      p.respawnT -= DT;
      if (p.respawnT <= 0) this.respawn(p);
      return;
    }
    const m = p.sim.m;
    if (p.spawnProtT > 0) p.spawnProtT -= DT;
    if (p.shieldT > 0) { p.shieldT -= DT; if (p.shieldT <= 0) p.shield = 0; }
    if (this.time - p.lastDamageT > REGEN_DELAY && p.hp < MAX_HEALTH) p.hp = Math.min(MAX_HEALTH, p.hp + REGEN_RATE * DT);
    if (m.pos[1] < this.map.killY) {
      const by = this.time - p.lastDamageT < 5 ? this.players.get(p.lastHitBy) : null;
      this.kill(p, by && by !== p ? by : null, { wid: by ? 'void' : null, kind: 'void' });
      return;
    }
    if (p.lastPos) {
      const d = Math.hypot(m.pos[0] - p.lastPos[0], m.pos[1] - p.lastPos[1], m.pos[2] - p.lastPos[2]);
      if (d < 3) p.distAcc += d;
    }
    p.lastPos = m.pos.slice();
    p.statT += DT;
    if (p.statT >= 5) {
      p.statT = 0;
      if (p.distAcc >= 1) { const n = Math.floor(p.distAcc); p.distAcc -= n; this.stat(p, 'distance', n); }
      this.stat(p, 'playTime', 5);
    }
    if (this.time - p.lastActive > 240) { p.events.push({ k: 'kicked', reason: 'Idle for too long' }); p.kick = true; }
  }

  flushPlayerStats(p) {
    if (p.distAcc >= 1) { this.stat(p, 'distance', Math.floor(p.distAcc)); p.distAcc = 0; }
  }

  /** Record a lifetime stat and grant XP for completed challenges. */
  stat(p, key, n, mode) {
    p.profDirty = true;
    const rewards = this.profiles.record(p.profile, key, n, mode);
    for (const r of rewards) {
      p.events.push({ k: 'challenge', n: r.name, xp: r.xp });
      this.giveXp(p, r.xp);
    }
  }

  giveXp(p, n) {
    p.profDirty = true;
    const lvl = this.profiles.grantXp(p.profile, n);
    if (lvl) {
      p.level = lvl;
      p.events.push({ k: 'levelup', l: lvl });
      this.events.push({ k: 'info', ...this.playerInfo(p) });
    }
  }

  recordHistory() {
    const ps = new Map();
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const m = p.sim.m;
      ps.set(p.pid, [m.pos[0], m.pos[1], m.pos[2], m.height]);
    }
    this.history.push({ time: this.time, ps });
    while (this.history.length > 40) this.history.shift();
  }

  /** Hitbox positions of everyone except `exclude`, rewound to time t (lag compensation). */
  targetsAt(t, exclude) {
    const h = this.history;
    t = Math.max(this.time - MAX_REWIND, Math.min(this.time, t));
    let a = null, b = null;
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].time <= t) { a = h[i]; b = h[i + 1] || h[i]; break; }
    }
    const out = [];
    for (const p of this.players.values()) {
      if (p === exclude || !p.alive) continue;
      let pos = null;
      if (a && a.ps.has(p.pid)) {
        const pa = a.ps.get(p.pid), pb = b.ps.get(p.pid) || pa;
        const f = b.time > a.time ? (t - a.time) / (b.time - a.time) : 0;
        pos = [pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f, pa[2] + (pb[2] - pa[2]) * f, pa[3]];
      } else {
        const m = p.sim.m;
        pos = [m.pos[0], m.pos[1], m.pos[2], m.height];
      }
      out.push({ p, pos });
    }
    for (const d of this.decoys) out.push({ decoy: d, pos: [d.m.pos[0], d.m.pos[1], d.m.pos[2], d.m.height] });
    return out;
  }

  // ------------------------------------------------------------ combat
  fire(p, shot, inp) {
    const st = weaponStats(shot.wid, p.loadout.attachments[shot.wid]);
    const m = p.sim.m;
    const eye = eyePos(m);
    if (shot.kind === 'hit') {
      p.shotCount = (p.shotCount || 0) + 1;
      const targets = this.targetsAt(inp.rt, p);
      const acc = new Map();
      const ends = [];
      for (const d of shot.dirs) {
        const wall = this.world.raycast(eye[0], eye[1], eye[2], d[0], d[1], d[2], 400);
        const wallT = wall ? wall.t : 400;
        const hits = [];
        for (const t of targets) {
          const r = rayPlayer(eye[0], eye[1], eye[2], d[0], d[1], d[2], t.pos[0], t.pos[1], t.pos[2], t.pos[3], wallT);
          if (r) hits.push({ t, r });
        }
        hits.sort((x, y) => x.r.t - y.r.t);
        const use = st.pierce ? hits : hits.slice(0, 1);
        for (const { t, r } of use) {
          let dmg = st.damage;
          if (st.chargeDamage) dmg += st.chargeDamage * shot.charge;
          if (st.rampDamage) dmg += st.rampDamage * Math.min(1, (shot.held || 0) / st.rampTime);
          if (st.falloff) {
            const [s0, s1, mn] = st.falloff;
            const f = Math.max(0, Math.min(1, (r.t - s0) / (s1 - s0)));
            dmg *= 1 + (mn - 1) * f;
          }
          if (r.head) dmg *= st.head;
          const key = t.p || t.decoy;
          const e = acc.get(key) || { t, dmg: 0, head: false, dist: r.t };
          e.dmg += dmg; e.head = e.head || r.head;
          acc.set(key, e);
        }
        const endT = use.length && !st.pierce ? use[0].r.t : wallT;
        ends.push([r2(eye[0] + d[0] * endT), r2(eye[1] + d[1] * endT), r2(eye[2] + d[2] * endT), use.length && !st.pierce ? 2 : wall ? 1 : 0]);
      }
      if (acc.size) p.hitCount = (p.hitCount || 0) + 1;
      for (const e of acc.values()) {
        if (e.t.decoy) { this.popDecoy(e.t.decoy, p, e.dmg, e.head); continue; }
        this.damage(e.t.p, p, e.dmg, { wid: shot.wid, head: e.head, kind: 'bullet', dist: e.dist, noscope: !!st.scope && p.sim.w.ads < 0.5 });
      }
      this.events.push({ k: 'shot', id: p.pid, w: WIDX[shot.wid], o: [r2(eye[0]), r2(eye[1]), r2(eye[2])], e: ends });
    } else if (shot.kind === 'melee') {
      const targets = this.targetsAt(inp.rt, p);
      const d = shot.dirs[0];
      let best = null, bestD = Infinity;
      for (const t of targets) {
        const cx = t.pos[0], cy = t.pos[1] + t.pos[3] * 0.6, cz = t.pos[2];
        const dx = cx - eye[0], dy = cy - eye[1], dz = cz - eye[2];
        const dist = Math.hypot(dx, dy, dz);
        if (dist > st.range + PLAYER_RADIUS) continue;
        const dot = (dx * d[0] + dy * d[1] + dz * d[2]) / (dist || 1);
        if (dot < st.arc && dist > 1.0) continue;
        const wall = this.world.raycast(eye[0], eye[1], eye[2], dx / dist, dy / dist, dz / dist, dist);
        if (wall) continue;
        if (dist < bestD) { bestD = dist; best = t; }
      }
      this.events.push({ k: 'swing', id: p.pid, w: WIDX[shot.wid], h: best ? 1 : 0 });
      if (best) {
        if (best.decoy) this.popDecoy(best.decoy, p, st.damage);
        else {
          const v = best.p;
          // backstabs always kill
          const vf = [-Math.sin(v.sim.m.yaw), -Math.cos(v.sim.m.yaw)];
          const back = (d[0] * vf[0] + d[2] * vf[1]) / (Math.hypot(d[0], d[2]) || 1) > 0.5;
          let dmg = st.damage * (back ? 2 : 1);
          if (st.knock) {
            const k = st.knock;
            v.sim.m.vel[0] += d[0] * k; v.sim.m.vel[1] += Math.max(0.35, d[1]) * k * 0.7; v.sim.m.vel[2] += d[2] * k;
            v.sim.m.onGround = false;
          }
          this.damage(v, p, dmg, { wid: shot.wid, head: back, kind: 'melee', dist: bestD, backstab: back });
        }
      }
    } else if (shot.kind === 'proj') {
      const pr = st.proj;
      const d = shot.dirs[0];
      const proj = {
        id: this.nextEnt++, owner: p.pid, wid: shot.wid, kind: pr.kind, def: pr,
        pos: [eye[0] + d[0] * 0.5, eye[1] + d[1] * 0.5 - 0.1, eye[2] + d[2] * 0.5],
        vel: [d[0] * pr.speed, d[1] * pr.speed + (pr.gravity ? 2.5 : 0), d[2] * pr.speed],
        life: pr.life, stuck: null, age: 0, seq: inp.seq,
      };
      this.projectiles.push(proj);
      // forward-compensate a little so remote players see it close to where the shooter did
      this.stepProjectile(proj, Math.min(0.1, Math.max(0, this.time - inp.rt - 0.1)));
      this.events.push({ k: 'pfire', id: p.pid, w: WIDX[shot.wid] });
    } else if (shot.kind === 'hook') {
      const h = st.hook;
      const d = shot.dirs[0];
      this.projectiles.push({
        id: this.nextEnt++, owner: p.pid, wid: shot.wid, kind: 'hook', def: { gravity: 0, ...h },
        pos: [eye[0] + d[0] * 0.5, eye[1] + d[1] * 0.5 - 0.15, eye[2] + d[2] * 0.5], vel: [d[0] * h.speed, d[1] * h.speed, d[2] * h.speed],
        life: h.range / h.speed, stuck: null, age: 0, seq: inp.seq,
      });
      this.events.push({ k: 'mv', id: p.pid, e: 'hookfire' });
    }
  }

  damage(v, a, amount, info) {
    if (!v.alive) return 0;
    if (v.spawnProtT > 0 && info.kind !== 'void') return 0;
    amount = Math.max(1, Math.round(amount));
    if (v.shield > 0 && info.kind !== 'execute') {
      const abs = Math.min(v.shield, amount);
      v.shield -= abs;
      amount -= abs;
      if (a && a !== v) a.events.push({ k: 'hit', d: abs, h: info.head ? 1 : 0, s: 1 });
      if (amount <= 0) return 0;
    }
    v.hp -= amount;
    v.lastDamageT = this.time;
    if (v.hook) v.hook.dmg += amount;
    if (a && a !== v) {
      v.lastHitBy = a.pid;
      const rec = v.damageLog.get(a.pid) || { dmg: 0, t: 0 };
      rec.dmg += amount; rec.t = this.time;
      v.damageLog.set(a.pid, rec);
      const ae = eyePos(a.sim.m);
      v.events.push({ k: 'dmg', d: amount, f: [r1(ae[0]), r1(ae[1]), r1(ae[2])] });
      a.events.push({ k: 'hit', d: amount, h: info.head ? 1 : 0, x: v.hp <= 0 ? 1 : 0 });
    } else {
      v.events.push({ k: 'dmg', d: amount });
    }
    if (v.hp <= 0) this.kill(v, a && a !== v ? a : null, info);
    return amount;
  }

  kill(v, a, info) {
    if (!v.alive) return;
    const vm = v.sim.m;
    v.alive = false;
    v.hp = 0;
    v.deadT = this.time;
    v.respawnT = RESPAWN_TIME;
    v.deaths++;
    this.breakHooksInvolving(v);
    const prevStreak = v.streak;
    v.streak = 0;
    this.stat(v, 'deaths', 1);
    const flags = [];
    let wid = info.wid;
    if (a) {
      const am = a.sim.m;
      a.kills++;
      a.streak++;
      a.lifeKills = (a.lifeKills || 0) + 1;
      let xp = XP.kill + XP.perStreak * Math.min(10, a.streak - 1);
      const reasons = ['Elimination'];
      if (info.head && info.kind !== 'melee') { flags.push('head'); xp += XP.headshot; reasons.push('Headshot'); this.stat(a, 'headshots', 1); }
      if (info.backstab) { flags.push('back'); reasons.push('Backstab'); }
      if (info.kind === 'execute') { flags.push('exec'); xp += XP.execute; reasons.push('EXECUTION'); this.stat(a, 'executes', 1); this.stat(a, 'grappleKills', 1); }
      else if (am.g.s === 2) { flags.push('grapple'); xp += XP.grapple; reasons.push('Grapple Kill'); this.stat(a, 'grappleKills', 1); }
      if (info.kind === 'melee') { flags.push('melee'); xp += XP.melee; reasons.push('Melee'); this.stat(a, 'meleeKills', 1); }
      if (!am.onGround && am.airTime > 0.3 && info.kind !== 'void') { flags.push('air'); xp += XP.airborne; reasons.push('Airborne'); this.stat(a, 'airKills', 1); }
      if (am.wall) { flags.push('wall'); xp += XP.wallrun; reasons.push('Wall-run Kill'); this.stat(a, 'wallrunKills', 1); }
      if (info.dist >= 45) { flags.push('long'); xp += XP.longshot; reasons.push(`Longshot ${Math.round(info.dist)}m`); }
      if (info.dist) this.stat(a, 'longestKill', Math.round(info.dist), 'max');
      if (info.noscope) { flags.push('noscope'); xp += XP.noscope; reasons.push('No-scope'); }
      if (info.kind === 'void') { flags.push('void'); reasons.push('Into the Void'); }
      if (a.lastKiller === v.pid) { xp += XP.revenge; reasons.push('Revenge'); a.lastKiller = 0; }
      if (this.time - a.lastKillT < 3) { a.multi++; xp += XP.multikill * (a.multi - 1); reasons.push(['', '', 'Double Kill', 'Triple Kill', 'Quad Kill'][Math.min(4, a.multi)] || 'Multi Kill'); }
      else a.multi = 1;
      a.lastKillT = this.time;
      if (prevStreak >= 5) { xp += XP.streakEnd; reasons.push(`Ended ${prevStreak} streak`); this.events.push({ k: 'ann', m: `${a.name} ended ${v.name}'s ${prevStreak} killstreak` }); }
      a.score += Math.round(xp / 10) * 10;
      this.stat(a, 'kills', 1);
      this.stat(a, 'bestStreak', a.streak, 'max');
      this.stat(a, 'mostKillsLife', a.lifeKills, 'max');
      if (wid && WEAPONS[wid]) {
        a.profile.weaponKills[wid] = (a.profile.weaponKills[wid] || 0) + 1;
        this.profiles.markDirty(a.profile);
      }
      this.giveXp(a, xp);
      a.events.push({ k: 'kill', v: v.name, xp, r: reasons, s: a.streak });
      if (STREAK_NAMES[a.streak]) this.events.push({ k: 'streak', id: a.pid, n: a.streak, m: STREAK_NAMES[a.streak] });
      v.lastKiller = a.pid;
      // assists
      for (const [pid, rec] of v.damageLog) {
        if (pid === a.pid || this.time - rec.t > 10 || rec.dmg < 20) continue;
        const o = this.players.get(pid);
        if (!o) continue;
        o.score += 40;
        this.stat(o, 'assists', 1);
        this.giveXp(o, XP.assist);
        o.events.push({ k: 'assist', v: v.name, xp: XP.assist });
      }
    }
    v.damageLog.clear();
    this.events.push({ k: 'feed', a: a ? a.pid : 0, v: v.pid, w: wid && WIDX[wid] !== undefined ? WIDX[wid] : -1, f: flags });
    this.events.push({ k: 'death', id: v.pid, p: [r2(vm.pos[0]), r2(vm.pos[1]), r2(vm.pos[2])], fx: a ? a.cos.killFx : 'sparks', by: a ? a.pid : 0 });
    v.events.push({ k: 'died', by: a ? a.pid : 0, w: wid && WIDX[wid] !== undefined ? WIDX[wid] : -1, f: flags });
  }

  // ------------------------------------------------------------ projectiles
  updateProjectiles() {
    for (const pr of this.projectiles) this.stepProjectile(pr, DT);
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  stepProjectile(pr, dt) {
    if (pr.dead || dt <= 0) return;
    const def = pr.def;
    pr.age += dt;
    pr.life -= dt;
    if (pr.stuck) {
      if (pr.stuck.pid) {
        const v = this.players.get(pr.stuck.pid);
        if (v && v.alive) { const m = v.sim.m; pr.pos = [m.pos[0] + pr.stuck.off[0], m.pos[1] + pr.stuck.off[1], m.pos[2] + pr.stuck.off[2]]; }
      }
      pr.stuck.t -= dt;
      if (pr.stuck.t <= 0) this.explode(pr);
      return;
    }
    if (pr.life <= 0) {
      if (pr.kind === 'hook') { pr.dead = true; this.hookMiss(pr); return; }
      if (pr.kind === 'smoke') { this.deploySmoke(pr.pos); pr.dead = true; return; }
      if (pr.kind === 'knife') { pr.dead = true; return; }
      this.explode(pr);
      return;
    }
    if (def.gravity) pr.vel[1] -= def.gravity * dt;
    const sp = Math.hypot(pr.vel[0], pr.vel[1], pr.vel[2]);
    if (sp < 0.01) return;
    const dist = sp * dt;
    const d = [pr.vel[0] / sp, pr.vel[1] / sp, pr.vel[2] / sp];
    const wall = this.world.raycast(pr.pos[0], pr.pos[1], pr.pos[2], d[0], d[1], d[2], dist);
    const wallT = wall ? wall.t : dist;
    let hitP = null, hitT = wallT, hitHead = false;
    for (const t of this.targetsAt(this.time, null)) {
      if (t.p && t.p.pid === pr.owner && pr.age < 0.4) continue;
      if (t.p && t.p.pid === pr.owner && (pr.kind === 'hook' || pr.kind === 'knife' || pr.kind === 'smoke')) continue;
      const r = rayPlayer(pr.pos[0], pr.pos[1], pr.pos[2], d[0], d[1], d[2], t.pos[0], t.pos[1], t.pos[2], t.pos[3], hitT);
      if (r && r.t < hitT) { hitT = r.t; hitP = t; hitHead = r.head; }
    }
    const at = [pr.pos[0] + d[0] * hitT, pr.pos[1] + d[1] * hitT, pr.pos[2] + d[2] * hitT];
    const owner = this.players.get(pr.owner) || null;
    if (hitP) {
      pr.pos = at;
      if (hitP.decoy) {
        const pd = pr.kind === 'knife' ? 65 * (hitHead ? 2 : 1) : pr.kind === 'bolt' ? def.direct : pr.kind === 'hook' ? 0 : (def.direct || 0);
        this.popDecoy(hitP.decoy, owner, pd, hitHead);
        if (pr.kind !== 'rocket' && pr.kind !== 'grenade') { pr.dead = true; return; }
      }
      const v = hitP.p;
      if (pr.kind === 'hook') { pr.dead = true; if (v) this.hookHit(pr, v); return; }
      if (pr.kind === 'knife') {
        pr.dead = true;
        if (v && owner) this.damage(v, owner, 65 * (hitHead ? 2 : 1), { wid: 'tknife', head: hitHead, kind: 'bullet', dist: pr.age * 55 });
        this.events.push({ k: 'impact', p: at.map(r2) });
        return;
      }
      if (pr.kind === 'smoke') { this.deploySmoke(at); pr.dead = true; return; }
      if (pr.kind === 'bolt') {
        if (v && owner) this.damage(v, owner, def.direct * (hitHead ? def.headMult || 1 : 1), { wid: pr.wid, head: hitHead, kind: 'bullet', dist: pr.age * def.speed });
        if (v && v.alive) pr.stuck = { pid: v.pid, off: [at[0] - v.sim.m.pos[0], at[1] - v.sim.m.pos[1], at[2] - v.sim.m.pos[2]], t: def.stick };
        else pr.stuck = { t: 0.01 };
        this.events.push({ k: 'stick', id: pr.id });
        return;
      }
      if (v && owner && def.direct) this.damage(v, owner, def.direct, { wid: pr.wid, head: false, kind: 'explosive', dist: pr.age * def.speed });
      this.explode(pr);
      return;
    }
    if (wall) {
      pr.pos = [at[0] + wall.normal[0] * 0.05, at[1] + wall.normal[1] * 0.05, at[2] + wall.normal[2] * 0.05];
      if (pr.kind === 'hook') { pr.dead = true; this.hookMiss(pr); return; }
      if (pr.kind === 'knife') { pr.dead = true; this.events.push({ k: 'impact', p: pr.pos.map(r2) }); return; }
      if (pr.kind === 'smoke') { this.deploySmoke(pr.pos); pr.dead = true; return; }
      if (pr.kind === 'bolt') { pr.stuck = { t: def.stick }; this.events.push({ k: 'stick', id: pr.id }); return; }
      if (pr.kind === 'grenade') {
        const n = wall.normal;
        const dot = pr.vel[0] * n[0] + pr.vel[1] * n[1] + pr.vel[2] * n[2];
        pr.vel = [(pr.vel[0] - 2 * dot * n[0]) * def.bounce, (pr.vel[1] - 2 * dot * n[1]) * def.bounce, (pr.vel[2] - 2 * dot * n[2]) * def.bounce];
        if (n[1] > 0.5 && Math.abs(pr.vel[1]) < 2.5) { pr.vel[1] = 0; pr.vel[0] *= 0.8; pr.vel[2] *= 0.8; }
        this.events.push({ k: 'bounce', p: pr.pos.map(r2) });
        return;
      }
      this.explode(pr);
      return;
    }
    pr.pos = at;
  }

  explode(pr) {
    pr.dead = true;
    const def = pr.def;
    const owner = this.players.get(pr.owner) || null;
    this.blast(pr.pos, owner, pr.wid, def.radius, def.damage, def.minMult, def.self, def.knock, pr.kind);
  }

  blast(c, owner, wid, radius, damage, minMult, selfMult, knock, kind) {
    for (const v of this.players.values()) {
      if (!v.alive) continue;
      const m = v.sim.m;
      const chest = [m.pos[0], m.pos[1] + m.height * 0.55, m.pos[2]];
      const dx = chest[0] - c[0], dy = chest[1] - c[1], dz = chest[2] - c[2];
      const d = Math.hypot(dx, dy, dz);
      if (d > radius + 0.5) continue;
      if (d > 0.3) {
        const wall = this.world.raycast(c[0], c[1], c[2], dx / d, dy / d, dz / d, d);
        if (wall) continue;
      }
      const f = Math.max(0, 1 - d / radius);
      const self = owner === v;
      if (selfMult === 0 && self) continue;
      let dmg = damage * (minMult + (1 - minMult) * f);
      if (self) dmg *= selfMult;
      const k = knock * (0.35 + 0.65 * f) * (self ? 1.15 : 1);
      const nx = d > 0.3 ? dx / d : 0, ny = d > 0.3 ? dy / d : 1, nz = d > 0.3 ? dz / d : 0;
      m.vel[0] += nx * k; m.vel[1] += Math.max(0.45, ny) * k; m.vel[2] += nz * k;
      m.onGround = false;
      if (dmg > 0.5 && (owner || self)) this.damage(v, owner, dmg, { wid, head: false, kind: 'explosive', dist: owner ? Math.hypot(owner.sim.m.pos[0] - c[0], owner.sim.m.pos[2] - c[2]) : 0 });
    }
    for (const dcy of this.decoys) {
      const dd = Math.hypot(dcy.m.pos[0] - c[0], dcy.m.pos[1] + 0.9 - c[1], dcy.m.pos[2] - c[2]);
      if (dd < radius) this.popDecoy(dcy, owner, damage * (minMult + (1 - minMult) * (1 - dd / radius)));
    }
    this.events.push({ k: 'boom', p: c.map(r2), r: radius, t: kind });
  }

  // ------------------------------------------------------------ hookblade
  hookHit(pr, v) {
    const a = this.players.get(pr.owner);
    if (!a || !a.alive || !v.alive) return;
    if (v.shieldT > 0) { this.events.push({ k: 'hookbreak', id: a.pid, why: 'shield' }); return; }
    if (v.hook && v.hook.target === a.pid) this.breakHook(v, 'clash');
    a.hook = { state: 'pull', target: v.pid, t: 0, dmg: 0, def: pr.def, wid: pr.wid };
    // the enemy hook overrides any wall grapple that was flying alongside it
    if (a.sim.m.g.s !== 0) { a.sim.m.g.s = 0; a.sim.m.g.cd = 0.3; }
    v.pulledBy = a.pid;
    this.events.push({ k: 'hooked', a: a.pid, v: v.pid });
    v.events.push({ k: 'hookedyou', by: a.pid });
  }

  hookMiss(pr) {
    this.events.push({ k: 'hookmiss', id: pr.owner, p: pr.pos.map(r2) });
  }

  updateHooks() {
    for (const a of this.players.values()) {
      if (!a.hook || a.hook.state !== 'pull') continue;
      const v = this.players.get(a.hook.target);
      const h = a.hook;
      if (!v || !v.alive || !a.alive) { this.breakHook(a, 'gone'); continue; }
      h.t += DT;
      const am = a.sim.m, vm = v.sim.m;
      const ax = am.pos[0], ay = am.pos[1] + 1.2, az = am.pos[2];
      const vx = vm.pos[0], vy = vm.pos[1] + 1.0, vz = vm.pos[2];
      const dx = vx - ax, dy = vy - ay, dz = vz - az;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= h.def.killRange) {
        this.breakHook(a, null);
        am.vel[0] *= 0.25; am.vel[1] = Math.max(am.vel[1] * 0.25, 2); am.vel[2] *= 0.25;
        this.events.push({ k: 'execute', a: a.pid, v: v.pid });
        this.damage(v, a, 999, { wid: h.wid || 'gknife', head: false, kind: 'execute', dist });
        continue;
      }
      if (h.t > h.def.pullTime) { this.breakHook(a, 'timeout'); continue; }
      if (h.dmg >= h.def.breakDamage) { this.breakHook(a, 'damage'); continue; }
      if (v.shieldT > 0) { this.breakHook(a, 'shield'); continue; }
      const wall = this.world.raycast(ax, ay, az, dx / dist, dy / dist, dz / dist, dist - 0.4);
      if (wall) { this.breakHook(a, 'los'); continue; }
    }
  }

  breakHook(a, why) {
    if (!a || !a.hook) return;
    const v = this.players.get(a.hook.target);
    if (v && v.pulledBy === a.pid) v.pulledBy = 0;
    a.hook = null;
    if (a.sim) a.sim.m.pull = null;
    if (why) this.events.push({ k: 'hookbreak', id: a.pid, why });
  }

  breakHooksInvolving(p) {
    if (p.hook) this.breakHook(p, 'gone');
    if (p.pulledBy) this.breakHook(this.players.get(p.pulledBy), 'gone');
  }

  // ------------------------------------------------------------ abilities
  ability(p, a) {
    const m = p.sim.m;
    const eye = eyePos(m);
    const look = [-Math.sin(m.yaw) * Math.cos(m.pitch), Math.sin(m.pitch), -Math.cos(m.yaw) * Math.cos(m.pitch)];
    this.events.push({ k: 'ab', id: p.pid, a: a.id });
    switch (a.id) {
      case 'blink':
        this.events.push({ k: 'blink', id: p.pid, f: (a.from || m.pos).map(r2), t: (a.to || m.pos).map(r2) });
        if (p.pulledBy) this.breakHook(this.players.get(p.pulledBy), 'blink');
        break;
      case 'boom':
        this.blast([m.pos[0], m.pos[1] + 0.2, m.pos[2]], p, 'boom', 4.5, 40, 0.4, 0, 9, 'blast');
        break;
      case 'shield':
        p.shield = 50;
        p.shieldT = 5;
        if (p.pulledBy) this.breakHook(this.players.get(p.pulledBy), 'shield');
        break;
      case 'smoke':
        this.projectiles.push({ id: this.nextEnt++, owner: p.pid, wid: 'smoke', kind: 'smoke', def: { gravity: 18 }, pos: [eye[0] + look[0] * 0.6, eye[1] + look[1] * 0.6, eye[2] + look[2] * 0.6], vel: [look[0] * 24 + m.vel[0] * 0.5, look[1] * 24 + 3, look[2] * 24 + m.vel[2] * 0.5], life: 1.2, age: 0 });
        break;
      case 'tknife':
        this.projectiles.push({ id: this.nextEnt++, owner: p.pid, wid: 'tknife', kind: 'knife', def: { gravity: 5 }, pos: [eye[0] + look[0] * 0.5, eye[1] + look[1] * 0.5, eye[2] + look[2] * 0.5], vel: [look[0] * 55, look[1] * 55 + 1, look[2] * 55], life: 2, age: 0 });
        break;
      case 'decoy': {
        const dm = createMoveState(m.pos[0], m.pos[1], m.pos[2], m.yaw);
        dm.vel = [-Math.sin(m.yaw) * 9, Math.max(0, m.vel[1]), -Math.cos(m.yaw) * 9];
        this.decoys.push({ id: this.nextEnt++, owner: p.pid, m: dm, t: 6, yaw: m.yaw, jumpT: 0 });
        break;
      }
      default: break;
    }
  }

  deploySmoke(pos) {
    this.smokes.push({ id: this.nextEnt++, pos: pos.slice(), t: 7 });
    this.events.push({ k: 'smoke', p: pos.map(r2) });
  }

  popDecoy(d, by, dmg = 999, head = false) {
    if (d.dead) return;
    if (d.dummy) {
      // practice-range target: takes real damage numbers
      d.hp = (d.hp ?? 100) - dmg;
      if (by) by.events.push({ k: 'hit', d: Math.round(Math.min(dmg, 999)), h: head ? 1 : 0, x: d.hp <= 0 ? 1 : 0 });
      if (d.hp > 0) return;
      d.dead = true;
      this.events.push({ k: 'death', id: -d.id, p: d.m.pos.map(r2), fx: by ? by.cos.killFx : 'sparks', by: by ? by.pid : 0 });
      if (by) by.events.push({ k: 'kill', v: 'Target', xp: 0, r: ['Target down'], s: 0 });
      return;
    }
    d.dead = true;
    this.events.push({ k: 'decoypop', id: d.id, p: d.m.pos.map(r2) });
    if (by) by.events.push({ k: 'hit', d: 0, h: 0, decoy: 1 });
  }

  updateEntities() {
    for (const s of this.smokes) s.t -= DT;
    this.smokes = this.smokes.filter((s) => s.t > 0);
    for (const d of this.decoys) {
      if (d.dummy) { stepMovement(d.m, { mx: 0, mz: 0, yaw: d.yaw, pitch: 0, b: 0 }, this.world, this.map, DT, []); continue; }
      d.t -= DT;
      if (d.t <= 0 || d.m.pos[1] < this.map.killY) { d.dead = true; this.events.push({ k: 'decoypop', id: d.id, p: d.m.pos.map(r2), quiet: 1 }); continue; }
      const ahead = this.world.playerBlocked(d.m.pos[0] - Math.sin(d.yaw) * 0.6, d.m.pos[1] + 0.3, d.m.pos[2] - Math.cos(d.yaw) * 0.6, 1.2);
      d.jumpT -= DT;
      let b = BTN.SPRINT;
      if (ahead && d.jumpT <= 0) { b |= BTN.JUMP; d.jumpT = 0.4; }
      stepMovement(d.m, { mx: 0, mz: 1, yaw: d.yaw, pitch: 0, b }, this.world, this.map, DT, []);
    }
    this.decoys = this.decoys.filter((d) => !d.dead);
  }

  // ------------------------------------------------------------ network
  sendSnapshots() {
    const players = [];
    for (const p of this.players.values()) {
      if (!p.alive) { players.push([p.pid, 0]); continue; }
      const m = p.sim.m, w = p.sim.w;
      let flags = 1;
      if (m.onGround) flags |= 2;
      if (m.crouching) flags |= 4;
      if (m.sliding) flags |= 8;
      if (m.wall) flags |= 16;
      if (m.g.s === 1) flags |= 32;
      if (m.g.s === 2) flags |= 64;
      if (p.spawnProtT > 0) flags |= 128;
      if (w.ads > 0.5) flags |= 256;
      if (w.reload > 0) flags |= 512;
      if (p.shield > 0) flags |= 1024;
      if (m.boostT > 0) flags |= 2048;
      if (m.climbing) flags |= 4096;
      if (m.mantleT >= 0) flags |= 8192;
      if (w.charge > 0) flags |= 16384;
      const wall = m.wall ? (m.wallN[0] * 2 + m.wallN[1] + 3) : 0; // 1..5 encodes normal
      players.push([
        p.pid, r2(m.pos[0]), r2(m.pos[1]), r2(m.pos[2]), r2(m.yaw), r2(m.pitch), flags, WIDX[w.slots[w.cur]],
        r1(m.vel[0]), r1(m.vel[1]), r1(m.vel[2]), m.g.s ? m.g.hp.map(r2) : 0, p.hook ? p.hook.target : 0, wall, r2(m.height),
      ]);
    }
    const projs = this.projectiles.map((pr) => [pr.id, PROJ_KINDS.indexOf(pr.kind), r2(pr.pos[0]), r2(pr.pos[1]), r2(pr.pos[2]), pr.stuck ? 0 : r1(pr.vel[0]), pr.stuck ? 0 : r1(pr.vel[1]), pr.stuck ? 0 : r1(pr.vel[2]), pr.owner, pr.seq || 0]);
    const decoys = this.decoys.map((d) => [d.id, d.owner, r2(d.m.pos[0]), r2(d.m.pos[1]), r2(d.m.pos[2]), r2(d.yaw), d.m.onGround ? 1 : 0]);
    const smokes = this.smokes.map((s) => [s.id, r2(s.pos[0]), r2(s.pos[1]), r2(s.pos[2]), r1(s.t)]);
    const events = this.events;
    this.events = [];
    for (const p of this.players.values()) {
      const me = { alive: p.alive ? 1 : 0, hp: Math.ceil(p.hp), sh: Math.ceil(p.shield), rs: p.alive ? 0 : Math.max(0, r1(p.respawnT)), sp: p.spawnProtT > 0 ? 1 : 0 };
      if (p.alive) {
        me.s = serializeSim(p.sim);
        me.pull = p.sim.m.pull ? p.sim.m.pull.map(r2) : 0;
      }
      if (p.profDirty && this.tick - p.profSent >= 30) {
        // the player's browser keeps their progression; push it whenever it changes
        p.events.push({ k: 'profile', p: p.profile });
        p.profDirty = false;
        p.profSent = this.tick;
      }
      const msg = { t: 's', k: this.tick, tm: Math.round(this.time * 1000) / 1000, a: p.ackSeq, me, p: players, x: projs, d: decoys, sm: smokes, e: events, pe: p.events };
      p.events = [];
      p.send(msg);
      if (p.kick) p.close && p.close();
    }
  }

  sendBoard() {
    const rows = [...this.players.values()].map((p) => [p.pid, p.kills, p.deaths, p.score, p.streak, Math.round(p.ping)]);
    for (const p of this.players.values()) p.send({ t: 'b', l: rows });
  }
}
