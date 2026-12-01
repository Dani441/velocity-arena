// The in-match client: prediction + reconciliation for the local player,
// interpolation for everyone else, and all rendering/audio/HUD feedback.
import * as THREE from 'three';
import { loadMap } from '../../shared/maps/index.js';
import { createPlayerSim, stepPlayerSim, deserializeSim } from '../../shared/sim.js';
import { DT, BTN, INTERP_DELAY, EYE_OFFSET, MOVE } from '../../shared/constants.js';
import { WEAPONS, WEAPON_IDS, ABILITIES, weaponStats, curStats } from '../../shared/weapons.js';
import { COLORS, levelInfo } from '../../shared/progression.js';
import { buildWorld } from './render/world.js';
import { ViewModel } from './render/viewmodel.js';
import { PlayerModel, F } from './render/players.js';
import { Effects } from './render/effects.js';
import { Hud } from './hud.js';
import { audio } from './audio.js';
import { settings } from './settings.js';
import { NetClient, LocalTransport } from './net.js';
import { wsUrl } from './api.js';

const PROJ_KINDS = ['rocket', 'grenade', 'bolt', 'knife', 'hook', 'smoke'];
const tmp = new THREE.Vector3();
const lerpAngle = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const hfov2v = (h, aspect) => (2 * Math.atan(Math.tan((h * Math.PI) / 360) / aspect) * 180) / Math.PI;

export class Game {
  constructor({ renderer, input, touch, hudRoot, profile, mode, roomId, mapId, onExit, onProfile, onPauseRequest }) {
    this.R = renderer;
    this.input = input;
    this.touch = touch;
    this.onPauseRequest = onPauseRequest;
    this.showBoard = false;
    this.assistSlow = 1;
    this.hudRoot = hudRoot;
    this.profile = profile;
    this.mode = mode;
    this.roomId = roomId;
    this.mapId = mapId;
    this.onExit = onExit;
    this.onProfile = onProfile;
    this.players = new Map(); // pid -> {info, model, buf, dead}
    this.decoyModels = new Map();
    this.pending = [];
    this.outbox = [];
    this.seq = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.slot = 0;
    this.alive = false;
    this.hp = 100;
    this.shield = 0;
    this.board = [];
    this.timeOffset = null;
    this.rtt = 0.05;
    this.kick = 0;
    this.camRoll = 0;
    this.camHeight = 1.65;
    this.errOffset = new THREE.Vector3();
    this.prevPos = [0, 0, 0];
    this.acc = 0;
    this.fpsT = 0; this.fpsN = 0; this.fps = 0;
    this.stepT = 0;
    this.paused = false;
    this.grappleToggle = false;
    this.adsToggle = false;
    this.lastShots = { x: null, p: [], d: [], sm: [], t: 0 };
    this.deathInfo = null;
    this.running = false;
    this.hooked = false;
  }

  async start() {
    const { map, world } = loadMap(this.mapId);
    this.map = map;
    this.world = world;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(map.theme.fog, map.theme.fogNear, map.theme.fogFar);
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 1200);
    this.camera.rotation.order = 'YXZ';
    this.worldView = buildWorld(map, settings.quality);
    this.scene.add(this.worldView.group);
    this.fx = new Effects(this.scene, world);
    this.vm = new ViewModel();
    this.vm.scene.environment = this.R.envTex;
    this.vm.scene.environmentIntensity = 0.7;
    this.hud = new Hud(this.hudRoot);
    this.R.setScene(this.scene, this.camera, map.theme);
    this.R.onResize = (aspect) => this.vm.resize(aspect);
    this.R.resize();

    this.net = this.mode === 'practice' ? new LocalTransport(this.mapId) : new NetClient();
    this.net.onMessage = (m) => this.onMessage(m);
    this.net.onClose = (reason) => this.disconnected(reason);
    const welcome = await this.net.connect(wsUrl(), this.profile, this.roomId);
    this.myId = welcome.id;
    this.salt = welcome.salt;
    this.roomName = this.mode === 'practice' ? 'PRACTICE RANGE' : `${welcome.room.mapName.toUpperCase()} · ${welcome.room.id}`;
    for (const p of welcome.players) this.addPlayerInfo(p);
    this.sim = createPlayerSim([0, 0, 0, 0], this.profile.loadout);
    deserializeSim(this.sim, welcome.sim);
    this.yaw = this.sim.m.yaw;
    this.alive = true;
    this.timeOffset = welcome.time - performance.now() / 1000;
    this.vm.setColor((COLORS[this.profile.cosmetics.color] || COLORS.cyan).hex);
    this.syncWeaponModel();
    this.hudRoot.classList.remove('hidden');
    this.running = true;
    this.last = performance.now();
    this.pingTimer = setInterval(() => this.net.send({ t: 'ping', c: performance.now(), r: Math.round(this.rtt * 1000) }), 1000);
    this.input.enabled = true;
    this.setTouchMode(this.input.touchMode);
    if (this.touch) this.touch.onUi = (k) => { if (k === 'menu') this.onPauseRequest && this.onPauseRequest(); else if (k === 'board') this.showBoard = !this.showBoard; };
    this.input.lock(); // only succeeds if still inside the click that started the match
    requestAnimationFrame((t) => this.frame(t));
    audio.play('spawn');
  }

  stop() {
    this.running = false;
    clearInterval(this.pingTimer);
    this.net.close();
    this.input.enabled = false;
    this.input.unlock();
    if (this.touch) this.touch.show(false);
    document.getElementById('app').classList.remove('touch-ui');
    this.hudRoot.classList.add('hidden');
    this.hudRoot.innerHTML = '';
    for (const p of this.players.values()) if (p.model) { this.scene.remove(p.model.root); p.model.dispose(); }
    this.worldView.dispose();
    audio.updateLoops(0, false, false, false, 0.1);
  }

  disconnected(reason) {
    if (!this.running) return;
    this.hud.centerMsg(`Disconnected: ${reason}<br><small>Returning to menu…</small>`);
    setTimeout(() => this.onExit && this.onExit(reason), 2500);
  }

  setTouchMode(on) {
    if (this.touch) this.touch.show(on && this.running !== false);
    document.getElementById('app').classList.toggle('touch-ui', on);
  }

  serverNow() { return performance.now() / 1000 + (this.timeOffset || 0); }

  addPlayerInfo(info) {
    let p = this.players.get(info.id);
    if (!p) { p = { info, buf: [], model: null }; this.players.set(info.id, p); }
    else { p.info = info; if (p.model) p.model.setInfo(info); }
    return p;
  }

  nameOf(id) { if (id === this.myId) return this.profile.name; return this.players.get(id)?.info.n || '?'; }

  syncWeaponModel() {
    const w = this.sim.w;
    this.vm.setWeapon(w.slots[w.cur], this.profile.cosmetics.skin);
  }

  setLoadout(l) { this.net.send({ t: 'loadout', l }); this.profile.loadout = l; }
  setCosmetics(c) { this.net.send({ t: 'cos', c }); this.profile.cosmetics = c; this.vm.setColor((COLORS[c.color] || COLORS.cyan).hex); this.syncWeaponModel(); }

  // ---------------------------------------------------------------- input
  buildInput() {
    const I = this.input;
    const active = (I.locked || I.touchMode) && !this.paused;
    let mx = 0, mz = 0, b = 0;
    if (active) {
      mz = (I.held('forward') ? 1 : 0) - (I.held('back') ? 1 : 0);
      mx = (I.held('right') ? 1 : 0) - (I.held('left') ? 1 : 0);
      if (I.touchMode && (I.touchMove.x || I.touchMove.z)) { mx = I.touchMove.x; mz = I.touchMove.z; }
      if (I.held('jump')) b |= BTN.JUMP;
      if (I.held('crouch') || I.held('crouchAlt')) b |= BTN.CROUCH;
      if ((settings.autoSprint && mz > 0) || I.held('sprint') || (I.touchMode && mz > 0.85)) b |= BTN.SPRINT;
      if (I.held('sprint') || I.held('dash')) b |= BTN.DASH;
      if (I.held('reload')) b |= BTN.RELOAD;
      if (I.held('ability1')) b |= BTN.ABILITY1;
      if (I.held('ability2')) b |= BTN.ABILITY2;
      if (I.held('melee')) b |= BTN.MELEE;
      if (I.down.has('Mouse0') || I.touchHeld.has('fire')) b |= BTN.FIRE;
      if (I.touchHeld.has('ads')) b |= BTN.ADS;
      // ADS
      if (settings.toggleAds) { if (I.pressedCode('Mouse2')) this.adsToggle = !this.adsToggle; if (this.adsToggle) b |= BTN.ADS; }
      else if (I.down.has('Mouse2')) b |= BTN.ADS;
      // grapple
      if (settings.toggleGrapple) {
        if (I.pressed('grapple')) this.grappleToggle = !this.grappleToggle;
        if (this.grappleToggle && this.sim.m.g.s === 0 && this.sim.m.g.cd > 0 && this.grappleWasActive) this.grappleToggle = false;
        if (this.grappleToggle) b |= BTN.GRAPPLE;
      } else if (I.held('grapple')) b |= BTN.GRAPPLE;
      this.grappleWasActive = this.sim.m.g.s !== 0;
      // weapon slots
      const nSlots = this.sim.w.slots.length;
      for (let i = 0; i < 4; i++) if (I.pressed('slot' + (i + 1)) && i < nSlots) this.slot = i;
      if (I.touchSlot !== undefined) { this.slot = I.touchSlot; I.touchSlot = undefined; }
      const wheel = I.consumeWheel();
      if (wheel) this.slot = (this.slot + (wheel > 0 ? 1 : nSlots - 1)) % nSlots;
      if (I.pressed('inspect')) this.vm.inspect();
    }
    return { seq: ++this.seq, mx, mz, yaw: this.yaw, pitch: this.pitch, b, slot: this.slot, rt: this.serverNow() - INTERP_DELAY };
  }

  tick() {
    const inp = this.buildInput();
    if (this.alive) {
      const out = { shots: [], actions: [] }, ev = [];
      this.prevPos = this.sim.m.pos.slice();
      const wasGround = this.sim.m.onGround;
      const fallV = this.sim.m.vel[1];
      stepPlayerSim(this.sim, inp, this.world, this.map, DT, this.salt, out, ev);
      this.localEvents(ev, out, wasGround, fallV);
      this.pending.push(inp);
      if (this.pending.length > 240) this.pending.shift();
    }
    this.outbox.push([inp.seq, inp.mx, inp.mz, Math.round(inp.yaw * 1e4) / 1e4, Math.round(inp.pitch * 1e4) / 1e4, inp.b, inp.slot, Math.round(inp.rt * 1000) / 1000]);
  }

  localEvents(ev, out, wasGround, fallV) {
    const m = this.sim.m, w = this.sim.w;
    for (const e of ev) {
      switch (e) {
        case 'fire': break;
        case 'land': case 'landhard': audio.play(e); this.vm.land(-fallV); break;
        case 'switch': audio.play('switch'); this.syncWeaponModel(); break;
        case 'wallrun': audio.play('wallrun'); break;
        default:
          if (e.startsWith('ab_')) audio.play(e.slice(3) === 'tknife' ? 'throw' : e.slice(3));
          else audio.play(e);
      }
      if (e === 'melee') this.vm.melee(0.4);
      if (e === 'gfire') this.vm.melee(0);
    }
    for (const shot of out.shots) {
      const st = weaponStats(shot.wid, w.atts[w.slots.indexOf(shot.wid)]);
      if (shot.kind === 'melee') { this.vm.melee(st.interval ? Math.min(0.45, st.interval * 0.8) : 0.35); continue; }
      const eye = [m.pos[0], m.pos[1] + m.height - EYE_OFFSET, m.pos[2]];
      audio.weapon(shot.wid);
      const kick = st.recoil ? Math.min(2, st.recoil[0] * 25) : 0.5;
      this.vm.fire(kick, st.tracer || 0xffd9a0);
      if (st.recoil) {
        // Aim recoil climbs a little per shot and is recovered automatically once you stop firing
        // (pulling down while spraying cancels it immediately).
        const adsK = 1 - 0.4 * w.ads;
        const up = st.recoil[0] * adsK * (0.9 + Math.random() * 0.2);
        this.pitch = Math.min(1.5, this.pitch + up);
        this.recoilDebt = (this.recoilDebt || 0) + up;
        this.yaw += (Math.random() - 0.5) * 2 * st.recoil[1] * adsK;
        this.kick += st.recoil[0] * 0.8; // camera-only punch, decays on its own
        this.lastShotT = performance.now();
      }
      const muzzle = this.muzzleWorld();
      for (const d of shot.dirs) {
        if (shot.kind === 'hit') {
          const hit = this.world.raycast(eye[0], eye[1], eye[2], d[0], d[1], d[2], 400);
          const t = hit ? hit.t : 400;
          const end = [eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t];
          if (st.beam) this.fx.beam(muzzle, end, st.tracer, st.continuous ? 0.03 : 0.05 + shot.charge * 0.08, st.continuous ? 0.06 : 0.3);
          else if (Math.random() < (shot.dirs.length > 1 ? 0.35 : 0.8)) this.fx.tracer(muzzle, end, st.tracer || 0xffe9a8, 0.012, 0.07);
          if (hit) this.fx.impact(end, hit.normal, st.tracer || 0xffd27a);
        }
      }
      if (shot.kind === 'proj') this.fx.smokePuff(muzzle, 3, 0.8, 0.8, 0.2, 0.5, 0.6);
    }
  }

  muzzleWorld() {
    const w = this.vm.weapon;
    if (!w) return [this.camera.position.x, this.camera.position.y, this.camera.position.z];
    // project the viewmodel muzzle into world space through the main camera
    tmp.copy(w.userData.muzzle);
    w.localToWorld(tmp);
    tmp.project(this.vm.camera);
    tmp.z = 0.9;
    const v = tmp.clone().unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const p = this.camera.position.clone().addScaledVector(dir, 0.8);
    return [p.x, p.y, p.z];
  }

  // ---------------------------------------------------------------- network
  onMessage(m) {
    if (m.t === 's') this.onSnapshot(m);
    else if (m.t === 'b') this.onBoard(m);
    else if (m.t === 'pong') {
      const now = performance.now();
      const rtt = (now - m.c) / 1000;
      this.rtt = this.rtt * 0.8 + rtt * 0.2;
    } else if (m.t === 'error') this.disconnected(m.msg);
  }

  onSnapshot(s) {
    const nowS = performance.now() / 1000;
    const sample = s.tm - nowS;
    if (this.timeOffset === null || Math.abs(sample - this.timeOffset) > 0.35) this.timeOffset = sample;
    else this.timeOffset += (sample - this.timeOffset) * 0.05;
    this.lastSnapTime = s.tm;

    // ---- local player reconciliation
    const me = s.me;
    this.hp = me.hp;
    this.shield = me.sh;
    this.spawnProt = me.sp;
    if (me.alive) {
      const ack = s.a;
      while (this.pending.length && this.pending[0].seq <= ack) this.pending.shift();
      const before = this.sim.m.pos.slice();
      const prevSlots = this.sim.w.slots.join();
      const prevCur = this.sim.w.cur;
      deserializeSim(this.sim, me.s);
      this.sim.m.pull = me.pull || null;
      const out = { shots: [], actions: [] }, ev = [];
      for (const inp of this.pending) { out.shots.length = 0; out.actions.length = 0; ev.length = 0; stepPlayerSim(this.sim, inp, this.world, this.map, DT, this.salt, out, ev); }
      if (!this.alive) {
        // just respawned
        this.alive = true;
        this.yaw = this.sim.m.yaw;
        this.pitch = 0;
        this.recoilDebt = 0;
        this.slot = 0;
        this.errOffset.set(0, 0, 0);
        this.prevPos = this.sim.m.pos.slice();
        this.hud.death(false);
        this.deathInfo = null;
        audio.play('spawn');
        this.syncWeaponModel();
      } else {
        const dx = before[0] - this.sim.m.pos[0], dy = before[1] - this.sim.m.pos[1], dz = before[2] - this.sim.m.pos[2];
        if (Math.hypot(dx, dy, dz) < 3) this.errOffset.add(tmp.set(dx, dy, dz));
        else this.errOffset.set(0, 0, 0);
        this.prevPos[0] -= dx; this.prevPos[1] -= dy; this.prevPos[2] -= dz;
      }
      if (prevSlots !== this.sim.w.slots.join() || prevCur !== this.sim.w.cur) { this.slot = this.sim.w.cur; this.syncWeaponModel(); }
    } else if (this.alive) {
      this.alive = false;
      this.pending.length = 0;
    }
    this.respawnIn = me.rs;

    // ---- remote players
    const seen = new Set();
    for (const e of s.p) {
      const pid = e[0];
      if (pid === this.myId) continue;
      seen.add(pid);
      const p = this.players.get(pid) || this.addPlayerInfo({ id: pid, n: '?', c: {} });
      if (e[1] === 0 && e.length === 2) { p.dead = true; p.buf.length = 0; continue; }
      p.dead = false;
      p.buf.push({ t: s.tm, pos: [e[1], e[2], e[3]], yaw: e[4], pitch: e[5], flags: e[6], wi: e[7], vel: [e[8], e[9], e[10]], g: e[11] || null, ht: e[12], wall: e[13], h: e[14] });
      if (p.buf.length > 30) p.buf.shift();
    }
    for (const [pid, p] of this.players) if (!seen.has(pid) && p.model) { p.model.root.visible = false; }
    this.lastShots = { x: s.x, d: s.d, sm: s.sm, t: s.tm };

    for (const e of s.e) this.onEvent(e);
    for (const e of s.pe) this.onPrivate(e);
  }

  onBoard(b) {
    this.board = b.l.map(([id, kills, deaths, score, streak, ping]) => {
      const info = id === this.myId ? { n: this.profile.name, lv: levelInfo(this.profile.xp).level, ti: null } : this.players.get(id)?.info || {};
      return { id, name: info.n || '?', kills, deaths, score, streak, ping, level: info.lv || 1, title: info.ti };
    }).sort((a, b2) => b2.score - a.score || b2.kills - a.kills);
    this.hud.miniBoard(this.board, this.myId);
  }

  posOf(id) {
    if (id === this.myId) return this.sim.m.pos;
    const p = this.players.get(id);
    const last = p && p.buf[p.buf.length - 1];
    return last ? last.pos : null;
  }

  onEvent(e) {
    const me = this.myId;
    switch (e.k) {
      case 'join': this.addPlayerInfo(e); if (e.id !== me) this.hud.announce(`${e.n} joined`); break;
      case 'leave': {
        const p = this.players.get(e.id);
        if (p) { if (p.model) { this.scene.remove(p.model.root); p.model.dispose(); } this.hud.announce(`${p.info.n} left`); this.players.delete(e.id); }
        break;
      }
      case 'info': if (e.id !== me) this.addPlayerInfo(e); break;
      case 'mv': if (e.id !== me) { const pos = this.posOf(e.id); if (pos) audio.play(e.e, pos, 0.8); } break;
      case 'shot': {
        if (e.id === me) {
          for (const end of e.e) if (end[3] === 2) this.fx.bloodHit(end, false);
          break;
        }
        const wid = WEAPON_IDS[e.w];
        const st = WEAPONS[wid] || {};
        const p = this.players.get(e.id);
        const o = e.o;
        const muzzle = this.remoteMuzzle(p, o);
        audio.weapon(wid, o);
        this.fx.particle(muzzle, [0, 0, 0], st.tracer || 0xffd9a0, 0.5, 0.05, 0, 0);
        for (const end of e.e) {
          if (st.beam) this.fx.beam(muzzle, end, st.tracer, st.continuous ? 0.03 : 0.08, st.continuous ? 0.06 : 0.3);
          else this.fx.tracer(muzzle, end, st.tracer || 0xffe9a8, 0.02, 0.1);
          if (end[3] === 1) {
            const d = [end[0] - o[0], end[1] - o[1], end[2] - o[2]];
            const l = Math.hypot(...d) || 1;
            const hit = this.world.raycast(o[0], o[1], o[2], d[0] / l, d[1] / l, d[2] / l, l + 0.5);
            this.fx.impact(end, hit ? hit.normal : null, st.tracer || 0xffd27a, !!hit);
          } else if (end[3] === 2) this.fx.bloodHit(end, false);
        }
        if (p) p.firedT = performance.now();
        break;
      }
      case 'swing': if (e.id !== me) { const pos = this.posOf(e.id); if (pos) audio.play(e.h ? 'meleehit' : 'swing', pos); } else if (e.h) audio.play('meleehit'); break;
      case 'pfire': if (e.id !== me) { const pos = this.posOf(e.id); if (pos) audio.weapon(WEAPON_IDS[e.w], [pos[0], pos[1] + 1.5, pos[2]]); } break;
      case 'boom': this.fx.explosion(e.p, e.r, e.t, this.camera.position); audio.play(e.t === 'blast' ? 'blast' : 'explosion', e.p); break;
      case 'bounce': audio.play('bounce', e.p); break;
      case 'stick': audio.play('stick', this.projPos(e.id)); break;
      case 'impact': this.fx.impact(e.p, null, 0xdddddd, false); audio.play('impact', e.p); break;
      case 'feed': {
        const victim = this.nameOf(e.v);
        const killer = e.a ? this.nameOf(e.a) : null;
        const weapon = e.w >= 0 ? WEAPONS[WEAPON_IDS[e.w]].name : (e.f || []).includes('void') ? 'void' : '';
        this.hud.feed({ killer, victim, weapon, flags: e.f, mine: e.a === me, meDied: e.v === me });
        break;
      }
      case 'death': {
        this.fx.killEffect(e.p, e.fx);
        audio.play('decoypop', e.p, 0.6);
        const p = this.players.get(e.id);
        if (p && p.model) p.model.root.visible = false;
        if (e.id < 0) { const dm = this.decoyModels.get(-e.id); if (dm) dm.root.visible = false; }
        break;
      }
      case 'streak':
        if (e.id === me) { this.hud.banner(e.m, `${e.n} KILL STREAK`); audio.play('streak'); }
        else this.hud.announce(`${this.nameOf(e.id)} — ${e.m} (${e.n})`);
        break;
      case 'ann': this.hud.announce(e.m); break;
      case 'hooked': audio.play('hooked', this.posOf(e.v)); break;
      case 'hookbreak': if (e.id === me) { audio.play('hookbreak'); this.hud.xp([`Hook broken (${e.why})`]); } if (this.hooked) { this.hooked = false; this.hud.hooked(false); } break;
      case 'hookmiss': if (e.id === me) audio.play('gmiss'); break;
      case 'execute': {
        const vp = this.posOf(e.v);
        if (vp) { this.fx.flash([vp[0], vp[1] + 1, vp[2]], 0xff2b5a, 2, 0.3, true); this.fx.burst([vp[0], vp[1] + 1, vp[2]], 0xff2b5a, 50, 9, 0.2, 0.6, 4); }
        audio.play('execute', e.a === me || e.v === me ? null : vp);
        if (e.a === me) { this.hud.banner('EXECUTION', 'GRAPPLE KNIFE'); this.fx.shake = 0.8; this.vm.melee(0.45); this.kick -= 0.08; }
        this.hooked = false; this.hud.hooked(false);
        break;
      }
      case 'ab': if (e.id !== me) { const pos = this.posOf(e.id); if (pos) audio.play(e.a === 'tknife' ? 'throw' : e.a, pos); } break;
      case 'blink': this.fx.blink(e.f, e.t); break;
      case 'smoke': audio.play('smoke', e.p); break;
      case 'decoypop': if (!e.quiet) { this.fx.burst([e.p[0], e.p[1] + 1, e.p[2]], 0x9be8ff, 30, 5, 0.15, 0.5, 0); audio.play('decoypop', e.p); } { const dm = this.decoyModels.get(e.id); if (dm) dm.root.visible = false; } break;
      default: break;
    }
  }

  onPrivate(e) {
    switch (e.k) {
      case 'hit':
        if (e.decoy) { this.hud.hitmarker(''); audio.play('hitshield'); this.hud.xp(['Decoy']); break; }
        this.hud.hitmarker(e.x ? 'kill' : e.s ? 'shield' : e.h ? 'head' : '');
        audio.play(e.s ? 'hitshield' : e.h ? 'hithead' : 'hit');
        break;
      case 'dmg': {
        let ang = null;
        if (e.f) {
          const m = this.sim.m;
          const dx = e.f[0] - m.pos[0], dz = e.f[2] - m.pos[2];
          ang = Math.atan2(dx, -dz) + this.yaw;
        }
        this.hud.damaged(e.d, ang);
        audio.play('hurt');
        this.fx.shake = Math.max(this.fx.shake, Math.min(0.5, e.d / 80));
        break;
      }
      case 'kill': {
        audio.play('kill');
        const lines = [`+${e.xp} ${e.r[0]}`];
        for (const r of e.r.slice(1)) lines.push(r);
        this.hud.xp(lines);
        break;
      }
      case 'assist': this.hud.xp([`+${e.xp} Assist`]); audio.play('xp'); break;
      case 'died': {
        this.deathInfo = { by: e.by ? this.nameOf(e.by) : null, byId: e.by, weapon: e.w >= 0 ? WEAPONS[WEAPON_IDS[e.w]].name : '' };
        this.alive = false;
        this.hooked = false; this.hud.hooked(false);
        this.deathPos = this.sim.m.pos.slice();
        break;
      }
      case 'challenge': this.toast(`<b>Challenge complete</b><br>${e.n} · +${e.xp} XP`); audio.play('levelup'); break;
      case 'levelup': this.toast(`<b>LEVEL UP</b> — you reached level ${e.l}`); this.hud.banner(`LEVEL ${e.l}`, 'NEW UNLOCKS MAY BE AVAILABLE'); audio.play('levelup'); break;
      case 'hookedyou': this.hooked = true; this.hud.hooked(true); audio.play('hooked'); break;
      case 'kicked': this.disconnected(e.reason); break;
      case 'profile': {
        // server-validated progression; keep the local loadout/cosmetics the player just picked
        this.profile = { ...e.p, loadout: this.profile.loadout, cosmetics: this.profile.cosmetics };
        if (this.onProfile) this.onProfile(this.profile);
        break;
      }
      default: break;
    }
  }

  toast(html) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.remove(), 4600);
  }

  projPos(id) {
    const x = this.lastShots.x || [];
    const p = x.find((q) => q[0] === id);
    return p ? [p[2], p[3], p[4]] : null;
  }

  remoteMuzzle(p, o) {
    if (p && p.model && p.model.gun && p.model.root.visible) {
      const v = p.model.gun.userData.muzzle.clone();
      p.model.gun.localToWorld(v);
      return [v.x, v.y, v.z];
    }
    return o;
  }

  // ---------------------------------------------------------------- frame
  frame(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsN = 0; this.fpsT = 0; }

    // mouse look every frame
    const [lx, ly] = this.input.consumeLook();
    const w = this.sim.w;
    const st = curStats(w);
    const adsZoom = 1 + ((st.adsZoom || 1) - 1) * w.ads;
    const sens = 0.0022 * settings.sensitivity * (w.ads > 0.5 ? settings.adsSensitivity / Math.sqrt(adsZoom) : 1);
    const [tx, ty] = this.input.consumeTouchLook();
    if (this.alive && (this.input.locked || this.input.touchMode) && !this.paused) {
      const tsens = 0.0048 * settings.touchSensitivity * this.assistSlow * (w.ads > 0.5 ? settings.adsSensitivity / Math.sqrt(adsZoom) : 1);
      this.yaw -= lx * sens + tx * tsens;
      this.pitch -= (ly * sens + ty * tsens) * (settings.invertY ? -1 : 1);
      this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
      if (this.input.touchMode) this.aimAssist(dt, Math.hypot(tx, ty), adsZoom);
      // recoil recovery
      if (this.recoilDebt > 0) {
        const pulledDown = (ly * sens + ty * 0.0048 * settings.touchSensitivity) * (settings.invertY ? -1 : 1);
        if (pulledDown > 0) this.recoilDebt = Math.max(0, this.recoilDebt - pulledDown);
        if (performance.now() - (this.lastShotT || 0) > 110) {
          const r = this.recoilDebt * (1 - Math.exp(-dt * 9));
          this.pitch -= r;
          this.recoilDebt -= r;
          if (this.recoilDebt < 1e-4) this.recoilDebt = 0;
        }
      }
    }
    if (!this.alive && this.input.down.has('Mouse0') && this.respawnIn !== undefined) { /* server handles early respawn via FIRE */ }

    this.acc += dt;
    let n = 0;
    while (this.acc >= DT && n < 6) { this.tick(); this.acc -= DT; n++; }
    if (n === 6) this.acc = 0;
    if (this.outbox.length) { this.net.send({ t: 'i', d: this.outbox }); this.outbox = []; }
    const alpha = this.acc / DT;
    if (n > 0) this.input.clearPressed();

    this.renderFrame(dt, alpha, lx, ly, adsZoom, st);
  }

  renderFrame(dt, alpha, lx, ly, adsZoom, st) {
    const m = this.sim.m, w = this.sim.w;
    this.errOffset.multiplyScalar(Math.exp(-dt * 14));
    // ---- camera
    let px, py, pz;
    if (this.alive) {
      px = this.prevPos[0] + (m.pos[0] - this.prevPos[0]) * alpha + this.errOffset.x;
      py = this.prevPos[1] + (m.pos[1] - this.prevPos[1]) * alpha + this.errOffset.y;
      pz = this.prevPos[2] + (m.pos[2] - this.prevPos[2]) * alpha + this.errOffset.z;
    } else {
      const d = this.deathPos || m.pos;
      px = d[0]; py = d[1] + 1.2; pz = d[2];
    }
    const targetH = m.height - EYE_OFFSET;
    this.camHeight += (targetH - this.camHeight) * (1 - Math.exp(-dt * 18));
    const speed = Math.hypot(m.vel[0], m.vel[2]);
    const wallSide = m.wall ? (m.wallN[0] * Math.cos(this.yaw) - m.wallN[1] * Math.sin(this.yaw)) : 0;
    const targetRoll = this.alive ? (m.wall ? -wallSide * 0.14 : m.sliding ? 0.05 : 0) : 0;
    this.camRoll += (targetRoll - this.camRoll) * (1 - Math.exp(-dt * 8));
    this.kick *= Math.exp(-dt * 18);
    const shake = this.fx.shake * settings.screenShake;
    const cam = this.camera;
    if (this.alive) {
      cam.position.set(px, py + this.camHeight + this.vm.dip * 0.05, pz);
      cam.rotation.set(this.pitch + this.kick + (Math.random() - 0.5) * shake * 0.03, this.yaw + (Math.random() - 0.5) * shake * 0.03, this.camRoll);
    } else {
      cam.position.set(px, py + 1.5, pz);
      const killer = this.deathInfo && this.deathInfo.byId ? this.posOf(this.deathInfo.byId) : null;
      if (killer) { tmp.set(killer[0], killer[1] + 1.4, killer[2]); const q = cam.quaternion.clone(); cam.lookAt(tmp); const t = cam.quaternion.clone(); cam.quaternion.copy(q).slerp(t, 1 - Math.exp(-dt * 4)); }
    }
    const baseV = hfov2v(settings.fov, cam.aspect);
    const speedFov = Math.min(10, Math.max(0, speed - 9) * 0.45);
    const targetFov = (baseV + speedFov) / adsZoom;
    cam.fov += (targetFov - cam.fov) * (1 - Math.exp(-dt * 12));
    cam.updateProjectionMatrix();

    // ---- remote players
    const renderT = this.serverNow() - INTERP_DELAY;
    for (const [pid, p] of this.players) {
      if (pid === this.myId) continue;
      const s = this.interp(p, renderT);
      if (!s || p.dead) { p.rs = null; if (p.model) p.model.root.visible = false; continue; }
      if (!p.model) { p.model = new PlayerModel(p.info, settings.quality === 'high'); this.scene.add(p.model.root); }
      p.model.root.visible = true;
      p.rs = s;
      p.model.setWeapon(WEAPON_IDS[s.wi] || 'ak47');
      const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
      if (s.wall) { const n = [[-1, 0], [0, -1], [0, 0], [0, 1], [1, 0]][s.wall - 1] || [0, 0]; s.wallLocal = n[0] * cy - n[1] * sy; }
      p.model.update(s, dt, cam.position);
      if (s.g) { tmp.set(0, 1.45, -0.1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, s.yaw).add(p.model.root.position); this.fx.rope('g' + pid, [tmp.x, tmp.y, tmp.z], s.g, false); }
      if (s.ht) { const tp = this.posOf(s.ht) || null; const vp = s.ht === this.myId ? [cam.position.x, cam.position.y - 0.4, cam.position.z] : tp && [tp[0], tp[1] + 1, tp[2]]; if (vp) this.fx.rope('h' + pid, [s.pos[0], s.pos[1] + 1.3, s.pos[2]], vp, true); }
    }
    // ---- decoys / dummies
    const snapAge = Math.max(0, this.serverNow() - (this.lastShots.t || 0));
    const seenD = new Set();
    for (const d of this.lastShots.d || []) {
      const [id, owner, x, y, z, yaw, og] = d;
      seenD.add(id);
      let dm = this.decoyModels.get(id);
      if (!dm) {
        const info = owner ? (owner === this.myId ? { n: this.profile.name, c: this.profile.cosmetics } : this.players.get(owner)?.info) : { n: 'TARGET', c: { color: 'red' } };
        dm = new PlayerModel(info || { n: '?', c: {} }, false);
        dm.setWeapon(owner ? 'ak47' : 'deagle');
        dm.decoy = !!owner;
        dm.s = { pos: [x, y, z], yaw, pitch: 0, flags: 0, vel: [0, 0, 0] };
        this.scene.add(dm.root);
        this.decoyModels.set(id, dm);
      }
      dm.root.visible = true;
      const vx = (x - dm.s.pos[0]) / Math.max(dt, 0.001);
      dm.s.pos = [dm.s.pos[0] + (x - dm.s.pos[0]) * 0.3, dm.s.pos[1] + (y - dm.s.pos[1]) * 0.3, dm.s.pos[2] + (z - dm.s.pos[2]) * 0.3];
      dm.s.vel = owner ? [-Math.sin(yaw) * 9, 0, -Math.cos(yaw) * 9] : [0, 0, 0];
      dm.s.yaw = yaw;
      dm.s.flags = F.ALIVE | (og ? F.GROUND : 0);
      dm.update(dm.s, dt, cam.position);
      void vx;
    }
    for (const [id, dm] of this.decoyModels) if (!seenD.has(id)) { this.scene.remove(dm.root); dm.dispose(); this.decoyModels.delete(id); }

    // ---- projectiles & smoke
    this.fx.beginFrame();
    const lead = snapAge + this.rtt * 0.5;
    for (const pr of this.lastShots.x || []) {
      const [id, kind, x, y, z, vx, vy, vz, owner] = pr;
      const ext = owner === this.myId ? lead : snapAge;
      const g = PROJ_KINDS[kind] === 'grenade' ? 20 : PROJ_KINDS[kind] === 'bolt' ? 7 : 0;
      const pos = [x + vx * ext, y + vy * ext - 0.5 * g * ext * ext, z + vz * ext];
      this.fx.projectile(id, PROJ_KINDS[kind], pos, [vx, vy - g * ext, vz]);
      if (PROJ_KINDS[kind] === 'hook') this.fx.rope('ph' + id, owner === this.myId ? this.handWorld() : this.handOf(owner, pos), pos, true);
    }
    for (const sm of this.lastShots.sm || []) this.fx.smoke(sm[0], [sm[1], sm[2], sm[3]], sm[4]);
    // own grapple rope
    if (this.alive && m.g.s !== 0) this.fx.rope('me', this.handWorld(), m.g.hp, false);
    this.fx.endFrame();

    this.fx.update(dt);
    this.worldView.update(dt, cam.position);

    // ---- viewmodel
    const scoped = !!st.scope && w.ads > 0.6 && this.alive;
    this.vm.visible = this.alive && !scoped;
    this.vm.update({
      dt, speed, onGround: m.onGround, sliding: m.sliding, wall: m.wall ? wallSide : 0, vy: m.vel[1], ads: w.ads,
      reload: w.reload > 0 ? 1 - w.reload / st.reload : -1, switchFrac: 1 - Math.max(0, w.switchT) / (st.equip || 0.3),
      sprint: m.onGround && speed > 8 && !m.sliding && w.ads < 0.1 && w.cd < -0.25 && !(m.btn & BTN.FIRE), look: [lx, ly],
      grapple: m.g.s !== 0, grappleReady: m.g.cd <= 0, charge: w.charge,
    });
    this.vm.camera.fov = 58 / Math.sqrt(1 + (adsZoom - 1) * 0.4);
    this.vm.camera.updateProjectionMatrix();
    this.vm.camera.rotation.z = 0;

    // ---- audio
    cam.getWorldDirection(tmp);
    audio.setListener(cam.position, tmp);
    audio.updateLoops(this.alive ? Math.hypot(m.vel[0], m.vel[1], m.vel[2]) : 0, this.alive && m.sliding, this.alive && !!m.wall, this.alive && m.g.s === 2, dt);
    if (this.alive && m.onGround && !m.sliding && speed > 2) {
      this.stepT -= dt * speed;
      if (this.stepT <= 0) { audio.play('step', null, 0.6); this.stepT = 2.4; }
    }

    // ---- HUD
    const spreadNow = st.spread !== undefined ? (st.spread * (1 - w.ads) + st.adsSpread * w.ads + Math.min(1, speed / 10) * st.moveSpread + (!m.onGround && !m.wall ? st.airSpread : 0) + w.bloom) : 0.01;
    this.hud.update({
      dt, hp: this.alive ? this.hp : 0, shield: this.shield, alive: this.alive,
      weapon: { id: w.slots[w.cur], ammo: w.ammo[w.cur], mag: st.mag || 0, reload: w.reload, reloadTime: st.reload || 1, cur: w.cur },
      slots: w.slots,
      abilities: { ids: w.ab, cd: w.abCd, max: w.ab.map((a) => ABILITIES[a]?.cd || 1) },
      grapple: { cd: Math.max(0, m.g.cd), max: MOVE.grappleCooldown, active: m.g.s !== 0 },
      dash: { charges: m.dashCharges, max: MOVE.dashCharges },
      spread: spreadNow, ads: w.ads, scoped, melee: st.type === 'melee', speed: this.alive ? speed : 0,
      fps: this.fps, ping: Math.round(this.rtt * 1000), roomName: this.roomName,
    });
    if (this.touch) this.touch.update({
      grapple: { cd: Math.max(0, m.g.cd), max: MOVE.grappleCooldown, active: m.g.s !== 0 },
      abilities: { ids: w.ab, cd: w.abCd, max: w.ab.map((a) => ABILITIES[a]?.cd || 1) },
      dash: { charges: m.dashCharges }, slots: w.slots, cur: w.cur, ads: w.ads > 0.5, melee: st.type === 'melee',
      grappleKnife: !!st.grappleOnAds, scope: !!st.scope, hookCd: w.hookCd, hookMax: st.hook ? st.hook.cooldown : 1, hasMag: !!st.mag,
    });
    if (!this.alive && this.deathInfo) this.hud.death(true, this.deathInfo.by, this.deathInfo.weapon, this.respawnIn || 0);
    else this.hud.death(false);
    const tab = (this.input.held('scoreboard') && (this.input.locked || this.input.touchMode)) || this.showBoard;
    this.hud.board(tab, this.board, this.myId, this.roomName);
    this.hud.hint(!this.input.locked && !this.input.touchMode && !this.paused ? 'CLICK TO PLAY' : this.spawnProt && this.alive ? 'SPAWN PROTECTION — FIRE TO DROP IT' : '');

    this.R.render((r) => this.vm.render(r));
  }

  /**
   * Touch-only aim assist: slows the look speed while the crosshair is over an
   * enemy ("friction") and gently pulls toward the nearest visible enemy while the
   * player is actively aiming, moving or shooting ("magnetism"). Never snaps.
   */
  aimAssist(dt, lookMag, adsZoom) {
    this.assistSlow = 1;
    if (!settings.aimAssist || !this.alive) return;
    const m = this.sim.m;
    const eye = [m.pos[0], m.pos[1] + m.height - EYE_OFFSET, m.pos[2]];
    const cp = Math.cos(this.pitch);
    const fwd = [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
    const st = curStats(this.sim.w);
    const maxDist = st.type === 'melee' ? 8 : 70;
    let best = null, bestScore = Infinity;
    const consider = (pos, h) => {
      const t = [pos[0], pos[1] + (h || 1.8) * 0.68, pos[2]];
      const d = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]];
      const dist = Math.hypot(...d);
      if (dist < 0.5 || dist > maxDist) return;
      const cos = (d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2]) / dist;
      const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
      // cone: roughly the target's body width, widened up close, tighter when zoomed
      const cone = (Math.atan2(0.9, dist) + 0.035) / Math.sqrt(adsZoom);
      if (ang > cone * 2.5) return;
      if (this.world.raycast(eye[0], eye[1], eye[2], d[0] / dist, d[1] / dist, d[2] / dist, dist - 0.3)) return;
      const score = ang / cone;
      if (score < bestScore) { bestScore = score; best = { t, d, dist, ang, cone }; }
    };
    for (const [pid, p] of this.players) {
      if (pid === this.myId || !p.rs || (p.rs.flags & F.PROT)) continue;
      consider(p.rs.pos, p.rs.h);
    }
    for (const dm of this.decoyModels.values()) if (dm.root.visible && dm.s) consider(dm.s.pos, 1.8);
    if (!best) return;
    const strength = settings.aimAssistStrength;
    if (best.ang < best.cone) this.assistSlow = 1 - 0.45 * strength;
    const I = this.input;
    const engaged = lookMag > 0.5 || I.touchHeld.has('fire') || I.touchMove.x || I.touchMove.z || this.sim.w.ads > 0.5;
    if (!engaged) return;
    const wantYaw = Math.atan2(-best.d[0], -best.d[2]);
    const wantPitch = Math.atan2(best.d[1], Math.hypot(best.d[0], best.d[2]));
    let dy = wantYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const dp = wantPitch - this.pitch;
    const falloff = 1 - Math.min(1, best.ang / (best.cone * 2.5));
    const rate = (0.2 + 1.0 * falloff) * strength * dt; // rad/s toward the target
    const len = Math.hypot(dy, dp) || 1;
    const step = Math.min(len, rate);
    this.yaw += (dy / len) * step;
    this.pitch += (dp / len) * step * 0.7;
  }

  handWorld() {
    const c = this.camera;
    tmp.set(-0.22, -0.28, -0.4).applyQuaternion(c.quaternion).add(c.position);
    return [tmp.x, tmp.y, tmp.z];
  }

  handOf(pid, fallback) {
    const p = this.players.get(pid);
    if (p && p.model && p.model.root.visible) return [p.model.root.position.x, p.model.root.position.y + 1.4, p.model.root.position.z];
    return fallback;
  }

  interp(p, t) {
    const b = p.buf;
    if (!b.length) return null;
    if (t <= b[0].t) return b[0];
    for (let i = b.length - 1; i >= 0; i--) {
      if (b[i].t <= t) {
        const a = b[i], c = b[i + 1];
        if (!c) {
          // extrapolate briefly
          const e = Math.min(0.12, t - a.t);
          return { ...a, pos: [a.pos[0] + a.vel[0] * e, a.pos[1] + a.vel[1] * e, a.pos[2] + a.vel[2] * e] };
        }
        const f = (t - a.t) / Math.max(1e-4, c.t - a.t);
        if (Math.hypot(c.pos[0] - a.pos[0], c.pos[1] - a.pos[1], c.pos[2] - a.pos[2]) > 12) return c; // teleport / respawn
        return {
          pos: [a.pos[0] + (c.pos[0] - a.pos[0]) * f, a.pos[1] + (c.pos[1] - a.pos[1]) * f, a.pos[2] + (c.pos[2] - a.pos[2]) * f],
          yaw: lerpAngle(a.yaw, c.yaw, f), pitch: a.pitch + (c.pitch - a.pitch) * f,
          flags: c.flags, wi: c.wi, vel: c.vel, g: c.g, ht: c.ht, wall: c.wall, h: c.h,
        };
      }
    }
    return b[b.length - 1];
  }
}
