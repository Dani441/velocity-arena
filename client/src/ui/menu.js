// Main menu: play / server browser, loadout, weapons, cosmetics, statistics, settings.
import * as THREE from 'three';
import { WEAPONS, WEAPON_IDS, ABILITIES, ABILITY_IDS, ATTACHMENTS, canAttach, SLOT_ORDER, DEFAULT_LOADOUT } from '../../../shared/weapons.js';
import { SKINS, KILL_FX, COLORS, TITLES, levelInfo, isUnlocked } from '../../../shared/progression.js';
import { MAP_IDS, loadMap, mapInfo } from '../../../shared/maps/index.js';
import { buildWorld } from '../render/world.js';
import { settings, saveSettings, BIND_LABELS, keyName, DEFAULTS, DEFAULT_BINDS } from '../settings.js';
import { api, saveProfile, validName } from '../api.js';
import { profileView, cleanLoadout } from '../../../shared/profile.js';
import { sanitizeCosmetics } from '../../../shared/progression.js';
import { audio } from '../audio.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = (n) => '#' + (n ?? 0x444444).toString(16).padStart(6, '0');
const SLOT_NAMES = { primary: 'Primary', secondary: 'Secondary', melee: 'Grapple Knife', special: 'Special' };

export class Backdrop {
  constructor(renderer) {
    this.R = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
    this.t = Math.random() * 10;
    this.mapId = null;
  }
  setMap(id) {
    if (this.mapId === id) return;
    if (this.view) { this.scene.remove(this.view.group); this.view.dispose(); }
    const { map } = loadMap(id);
    this.mapId = id;
    this.view = buildWorld(map, settings.quality === 'high' ? 'medium' : settings.quality);
    this.scene.fog = new THREE.Fog(map.theme.fog, map.theme.fogNear, map.theme.fogFar);
    this.scene.add(this.view.group);
  }
  activate() { this.R.setScene(this.scene, this.camera, loadMap(this.mapId).map.theme); this.active = true; this.last = performance.now(); requestAnimationFrame((t) => this.frame(t)); }
  deactivate() { this.active = false; }
  frame(now) {
    if (!this.active) return;
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt * 0.05;
    const cfg = { neon: [44, 24, 6], foundry: [34, 14, 4], skyreach: [62, 22, 4] }[this.mapId] || [48, 26, 8];
    this.camera.position.set(Math.cos(this.t) * cfg[0], cfg[1] + Math.sin(this.t * 2.3) * 3, Math.sin(this.t) * cfg[0]);
    this.camera.lookAt(0, cfg[2], 0);
    this.view.update(dt, this.camera.position);
    this.R.render();
  }
}

export class Menu {
  constructor({ root, renderer, input, onPlay, onPractice, state }) {
    this.root = root;
    this.input = input;
    this.onPlay = onPlay;
    this.onPractice = onPractice;
    this.state = state; // { profile, online }
    this.backdrop = new Backdrop(renderer);
    this.section = 'home';
    this.loadoutSlot = 'primary';
    this.lbSort = 'xp';
    this.inGame = null;
    root.addEventListener('click', (e) => { if (e.target.closest('button, .card, .room')) audio.play('click'); });
  }

  get profile() { return this.state.profile; }
  get view() { return profileView(this.state.profile); }

  show(section = this.section) {
    this.inGame = null;
    this.backdrop.setMap(this.state.backdropMap || 'neon');
    this.backdrop.activate();
    this.section = section;
    this.render();
  }

  hide() { this.backdrop.deactivate(); this.root.innerHTML = ''; }

  /** In-match overlay (Esc). */
  showInGame(game, section = 'pause') {
    this.inGame = game;
    this.section = section;
    this.render();
  }

  render() {
    if (this.inGame) return this.renderInGame();
    const p = this.profile;
    const li = levelInfo(p.xp);
    this.root.innerHTML = `
      <div class="menu">
        <div class="menu-top">
          <div class="logo"><b>VELOCITY</b> ARENA<small>MOVEMENT · SHOOTER · NO ROUNDS</small></div>
          <div class="profile-chip" data-act="account">
            <div><div class="name">${esc(p.name)}</div><div class="title">${esc(TITLES[p.cosmetics.title]?.name || 'Rookie')}${this.state.online ? ' · click to rename' : ' · OFFLINE'}</div></div>
            <div class="lvl-badge" style="--p:${Math.round((li.into / li.next) * 100)}%"><span>${li.level}</span></div>
          </div>
        </div>
        <div class="nav">
          ${['home', 'play', 'loadout', 'weapons', 'cosmetics', 'stats', 'settings'].map((s) => `<button data-nav="${s}" class="${s === this.section ? 'active' : ''} ${s === 'play' ? 'play-btn' : ''}">${{ home: 'Home', play: 'Play', loadout: 'Loadout', weapons: 'Weapons', cosmetics: 'Cosmetics', stats: 'Statistics', settings: 'Settings' }[s]}</button>`).join('')}
        </div>
        <div class="panel-area">${this.sectionHtml()}</div>
      </div>`;
    this.bind();
  }

  renderInGame() {
    const inner = this.section === 'pause'
      ? `<div class="esc-menu"><div class="col">
          <h2>PAUSED</h2>
          <button class="btn primary big" data-act="resume">Resume</button>
          <button class="btn" data-ig="loadout">Loadout</button>
          <button class="btn" data-ig="cosmetics">Cosmetics</button>
          <button class="btn" data-ig="settings">Settings</button>
          <button class="btn" data-act="leave">Leave match</button>
          ${this.input.touchMode ? '<div class="controls-help"><div><b>Left side</b> move (push far to sprint)</div><div><b>Right side</b> drag to look</div><div><b>FIRE / HOOK</b> hold, drag to aim</div><div><b>SLIDE</b> while running; hold on a grapple to swing</div><div><b>DASH</b> in the air</div><div><b>JUMP</b> near walls to wall-jump</div></div>' : `<div class="controls-help">${this.controlsHelp()}</div>`}
        </div></div>`
      : `<div class="esc-menu"><div style="width:min(1100px,92vw);max-height:90vh;overflow:auto">
          <div class="row" style="justify-content:space-between;margin-bottom:10px"><button class="btn" data-ig="pause">◂ Back</button><button class="btn primary" data-act="resume">Resume</button></div>
          ${this.sectionHtml()}
        </div></div>`;
    this.root.innerHTML = inner;
    this.bind();
  }

  controlsHelp() {
    const b = settings.binds;
    return [['Move', `${keyName(b.forward)}${keyName(b.left)}${keyName(b.back)}${keyName(b.right)}`], ['Jump / Wall jump / Double jump', keyName(b.jump)], ['Slide / Crouch', keyName(b.crouch)], ['Air dash', keyName(b.sprint) + ' (in air)'], ['Grapple (hold)', keyName(b.grapple)], ['Swing on grapple', 'hold ' + keyName(b.crouch)], ['Abilities', keyName(b.ability1) + ' / ' + keyName(b.ability2)], ['Melee', keyName(b.melee)], ['Weapons', '1-4 / wheel'], ['Scoreboard', keyName(b.scoreboard)]]
      .map(([a, k]) => `<div><b>${k}</b> ${a}</div>`).join('');
  }

  sectionHtml() {
    switch (this.section) {
      case 'home': return this.homeHtml();
      case 'play': return this.playHtml();
      case 'loadout': return this.loadoutHtml();
      case 'weapons': return this.weaponsHtml();
      case 'cosmetics': return this.cosmeticsHtml();
      case 'stats': return this.statsHtml();
      case 'settings': return this.settingsHtml();
      default: return '';
    }
  }

  homeHtml() {
    const p = this.profile;
    const daily = this.view.dailyView.map((c) => `<div class="chal ${c.done ? 'done' : ''}"><span>${c.done ? '✓ ' : ''}${esc(c.name)}</span><div class="bar"><i style="width:${(c.progress / c.n) * 100}%"></i></div><span class="xp">+${c.xp}</span></div>`).join('');
    return `<div class="home-hero">
      <h1>MOVE <span>FAST.</span><br>SHOOT <span>FASTER.</span></h1>
      <p>A continuous free-for-all. No rounds, no lobbies, no waiting — drop in, wall-run, grapple, slide and fight. Respawn instantly. Every elimination earns XP.</p>
      <div class="row" style="margin-top:22px">
        <button class="btn primary big" data-act="quick" ${this.state.online ? '' : 'disabled'}>Quick Play</button>
        <button class="btn big" data-act="practice">Practice Range</button>
      </div>
      <p style="color:var(--dim);font-size:13px;margin-top:12px">Playing as <b style="color:var(--ink)">${esc(p.name)}</b> · <a href="#" data-act="rename" style="color:var(--cyan)">change name</a></p>
      ${this.state.online ? '' : '<p style="color:var(--gold);font-size:13px;margin-top:14px">Game server unreachable — online play is unavailable. Practice runs fully in your browser.</p>'}
      ${daily ? `<div class="panel" style="margin-top:28px;padding:16px 20px"><h3 style="margin-top:0">Daily challenges</h3>${daily}</div>` : ''}
    </div>`;
  }

  playHtml() {
    const rooms = this.state.rooms;
    const list = !this.state.online
      ? '<p class="sub">The game server is offline or unreachable from this page.</p>'
      : !rooms ? '<p class="sub">Loading servers…</p>'
        : rooms.rooms.map((r) => {
          const mi = mapInfo(r.map);
          return `<div class="room"><div><div class="map">${esc(r.mapName)}</div><div class="desc">${esc(mi.desc)}</div></div>
            <div><div class="bar"><i style="width:${(r.players / r.max) * 100}%"></i></div><div class="desc" style="margin-top:4px">${r.players} / ${r.max} players</div></div>
            <div class="desc">${esc(r.id)}</div>
            <button class="btn ${r.players < r.max ? 'primary' : ''}" data-join="${esc(r.id)}" ${r.players >= r.max ? 'disabled' : ''}>${r.players >= r.max ? 'Full' : 'Join'}</button></div>`;
        }).join('');
    return `<div class="panel"><h2>Play</h2><p class="sub">Continuous free-for-all arenas. Join any time — no account needed, your XP and stats are saved in this browser.${rooms ? ` Server region: <b>${esc(rooms.region)}</b>.` : ''}</p>
      <div class="row"><button class="btn primary big" data-act="quick" ${this.state.online ? '' : 'disabled'}>Quick Play</button><button class="btn" data-act="refresh">Refresh</button></div>
      <h3>Server browser</h3><div class="rooms">${list}</div>
      <h3>Practice range (offline)</h3>
      <p class="sub">Solo movement and weapon practice with target dummies. Runs in your browser; no XP is awarded.</p>
      <div class="row">${MAP_IDS.map((id) => `<button class="btn" data-practice="${id}">${esc(mapInfo(id).name)}</button>`).join('')}</div></div>`;
  }

  weaponStatsBars(id) {
    const w = WEAPONS[id];
    const bars = [];
    const dps = w.type === 'melee' ? w.damage / w.interval : w.type === 'projectile' ? (w.proj.damage + (w.proj.direct || 0)) / w.interval : (w.damage + (w.chargeDamage || 0) + (w.rampDamage || 0)) * (w.pellets || 1) / (w.burst ? w.interval / w.burst : w.interval);
    const dmg = w.type === 'melee' ? w.damage : w.type === 'projectile' ? w.proj.damage + (w.proj.direct || 0) : (w.damage + (w.chargeDamage || 0)) * (w.pellets || 1);
    bars.push(['Damage', Math.min(1, dmg / 130)]);
    bars.push(['Fire rate', Math.min(1, dps / 400)]);
    bars.push(['Range', w.type === 'melee' ? (w.range / 4) * 0.3 : w.falloff ? Math.min(1, w.falloff[1] / 70) : 1]);
    bars.push(['Mobility', Math.min(1, Math.max(0, (w.moveMul - 0.85) / 0.33))]);
    return `<div class="statbars">${bars.map(([n, v]) => `<div><span>${n}</span><div class="bar"><i style="width:${Math.round(v * 100)}%"></i></div></div>`).join('')}</div>`;
  }

  loadoutHtml() {
    const l = this.profile.loadout;
    const slot = this.loadoutSlot;
    const tabs = SLOT_ORDER.map((s) => `<button data-lslot="${s}" class="${s === slot ? 'active' : ''}">${SLOT_NAMES[s]}<small>${esc(WEAPONS[l[s]]?.name)}</small></button>`).join('')
      + `<button data-lslot="abilities" class="${slot === 'abilities' ? 'active' : ''}">Abilities<small>${l.abilities.map((a) => esc(ABILITIES[a].name)).join(' + ')}</small></button>`;
    let body;
    if (slot === 'abilities') {
      body = `<p class="sub">Pick two. Grapple and air dash are built into every loadout.</p><div class="cards">${ABILITY_IDS.map((a) => `<div class="card ${l.abilities.includes(a) ? 'sel' : ''}" data-ability="${a}"><div class="cname">${esc(ABILITIES[a].name)}</div><div class="ccls">${ABILITIES[a].cd}s cooldown</div><div class="cdesc">${esc(ABILITIES[a].desc)}</div></div>`).join('')}</div>`;
    } else {
      const ids = WEAPON_IDS.filter((id) => WEAPONS[id].slot === slot);
      const sel = l[slot];
      const kills = this.profile.weaponKills?.[sel] || 0;
      const atts = canAttach(WEAPONS[sel], 'extmag') ? `<h3>Attachment for ${esc(WEAPONS[sel].name)} · ${kills} kills</h3><div class="cards">
        <div class="card ${!l.attachments[sel] ? 'sel' : ''}" data-att="">None</div>
        ${Object.entries(ATTACHMENTS).map(([k, a]) => { const ok = kills >= a.unlock; return `<div class="card ${l.attachments[sel] === k ? 'sel' : ''} ${ok ? '' : 'locked'}" data-att="${k}" data-ok="${ok ? 1 : 0}">${ok ? '' : `<span class="lock">🔒 ${a.unlock} kills</span>`}<div class="cname">${esc(a.name)}</div><div class="cdesc">${esc(a.desc)}</div></div>`; }).join('')}
      </div>` : '';
      body = `<div class="cards">${ids.map((id) => `<div class="card ${id === sel ? 'sel' : ''}" data-weapon="${id}"><div class="cname">${esc(WEAPONS[id].name)}</div><div class="ccls">${esc(WEAPONS[id].cls)}</div>${this.weaponStatsBars(id)}</div>`).join('')}</div>${atts}`;
    }
    return `<div class="panel"><h2>Loadout</h2><p class="sub">Changes apply on your next respawn (instantly if you just spawned).</p><div class="slot-tabs">${tabs}</div>${body}</div>`;
  }

  weaponsHtml() {
    const wk = this.profile.weaponKills || {};
    const rows = WEAPON_IDS.map((id) => {
      const w = WEAPONS[id];
      const k = wk[id] || 0;
      const next = Object.values(ATTACHMENTS).find((a) => a.unlock > k);
      const fire = w.grappleOnAds ? `Slash ${w.damage} (backstab ${w.damage * 2}) · Aim: hook walls or enemies — reach them to execute` : w.type === 'melee' ? `${w.damage} dmg · ${w.range}m reach` : w.type === 'projectile' ? `${w.proj.damage} splash · ${w.proj.radius}m radius` : `${w.damage}${w.pellets > 1 ? '×' + w.pellets : ''}${w.chargeDamage ? '+' + w.chargeDamage : ''} dmg · ${Math.round(60 / (w.burst ? w.interval / w.burst : w.interval))} rpm · ${w.mag} mag`;
      return `<tr><td><b>${esc(w.name)}</b><div class="desc" style="font-size:11px;color:var(--dim)">${esc(SLOT_NAMES[w.slot])} · ${esc(w.cls)}</div></td><td>${esc(fire)}</td><td class="num">${k}</td><td>${canAttach(w, 'extmag') ? (next ? `${esc(next.name)} at ${next.unlock}` : 'All attachments') : '—'}${k >= 100 ? ' · <span style="color:var(--gold)">Mastered</span>' : ''}</td></tr>`;
    }).join('');
    return `<div class="panel"><h2>Weapons</h2><p class="sub">${WEAPON_IDS.length} weapons. Earn kills to master them: attachments unlock at 10 / 25 / 50 / 75 / 100 kills, and 100 kills on any weapon unlocks the Mastery Gold skin.</p>
      <table class="lb"><tr><th>Weapon</th><th>Profile</th><th class="num">Kills</th><th>Next unlock</th></tr>${rows}</table></div>`;
  }

  cosmeticsHtml() {
    const p = this.profile, c = p.cosmetics;
    const group = (title, kind, defs, sw) => `<h3>${title}</h3><div class="cards">${Object.entries(defs).map(([id, d]) => {
      const ok = isUnlocked(kind, id, p);
      const req = d.mastery ? `${d.mastery} kills with any weapon` : d.level ? `Level ${d.level}` : d.req ? `${d.req[1]} ${d.req[0]}` : '';
      return `<div class="card ${c[kind] === id ? 'sel' : ''} ${ok ? '' : 'locked'}" data-cos="${kind}" data-id="${id}" data-ok="${ok ? 1 : 0}">${ok ? '' : `<span class="lock">🔒 ${esc(req)}</span>`}${sw ? sw(d) : ''}<div class="cname">${esc(d.name)}</div></div>`;
    }).join('')}</div>`;
    return `<div class="panel"><h2>Cosmetics</h2><p class="sub">Unlock cosmetics by levelling up, mastering weapons and hitting lifetime milestones.</p>
      ${group('Suit color', 'color', COLORS, (d) => `<div class="swatch" style="background:${hex(d.hex)}"></div>`)}
      ${group('Weapon skin', 'skin', SKINS, (d) => `<div class="swatch" style="background:${d.color === null ? 'linear-gradient(90deg,#3a4250,#5a3a2a,#2c3a2e)' : `linear-gradient(135deg, ${hex(d.color)} 60%, ${hex(d.emissive || d.color)})`}"></div>`)}
      ${group('Elimination effect', 'killFx', KILL_FX, (d) => `<div class="swatch" style="background:radial-gradient(circle, ${hex(d.color)}, #0b0c1e 70%)"></div>`)}
      ${group('Title', 'title', TITLES)}</div>`;
  }

  statsHtml() {
    const s = this.profile.stats || {};
    const kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : (s.kills || 0).toFixed(2);
    const stat = (v, n) => `<div class="stat"><b>${v}</b><span>${n}</span></div>`;
    const km = (s.distance || 0) / 1000;
    const milestones = this.view.milestoneView.map((c) => `<div class="chal ${c.done ? 'done' : ''}"><span>${c.done ? '✓ ' : ''}${esc(c.name)}</span><div class="bar"><i style="width:${(c.progress / c.n) * 100}%"></i></div><span class="xp">+${c.xp}</span></div>`).join('');
    const daily = this.view.dailyView.map((c) => `<div class="chal ${c.done ? 'done' : ''}"><span>${c.done ? '✓ ' : ''}${esc(c.name)}</span><div class="bar"><i style="width:${(c.progress / c.n) * 100}%"></i></div><span class="xp">+${c.xp}</span></div>`).join('');
    return `<div class="panel"><h2>Statistics</h2><p class="sub">Lifetime stats for ${esc(this.profile.name)}.</p>
      <div class="stat-grid">
        ${stat(s.kills || 0, 'Eliminations')}${stat(s.deaths || 0, 'Deaths')}${stat(kd, 'K/D ratio')}${stat(s.headshots || 0, 'Headshot kills')}
        ${stat(s.bestStreak || 0, 'Best killstreak')}${stat(s.mostKillsLife || 0, 'Most kills, one life')}${stat(s.assists || 0, 'Assists')}${stat((s.longestKill || 0) + ' m', 'Longest kill')}
        ${stat(s.airKills || 0, 'Airborne kills')}${stat(s.wallrunKills || 0, 'Wall-run kills')}${stat(s.grappleKills || 0, 'Grapple kills')}${stat(s.executes || 0, 'Executions')}
        ${stat(s.meleeKills || 0, 'Melee kills')}${stat(s.wallJumps || 0, 'Wall jumps')}${stat(s.grapples || 0, 'Grapples')}${stat(s.slides || 0, 'Slides')}
        ${stat(s.dashes || 0, 'Air dashes')}${stat(km.toFixed(1) + ' km', 'Distance travelled')}${stat(Math.round((s.playTime || 0) / 60) + ' min', 'Time played')}${stat(levelInfo(this.profile.xp).level, 'Level')}
      </div>
      <h3>Daily challenges</h3>${daily}
      <h3>Movement & combat milestones</h3>${milestones}
      <p class="sub" style="margin-top:18px">Your progress is saved in this browser. Clearing site data resets it.</p>
    </div>`;
  }

  settingsHtml() {
    const s = settings;
    const range = (k, label, min, max, step, fmt = (v) => v) => `<div class="setting"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${s[k]}" data-set="${k}"><span class="val">${fmt(s[k])}</span></div>`;
    const tog = (k, label) => `<div class="setting"><span>${label}</span><span></span><button class="toggle ${s[k] ? 'on' : ''}" data-tog="${k}"></button></div>`;
    const binds = Object.keys(BIND_LABELS).map((k) => `<div class="setting"><span>${BIND_LABELS[k]}</span><span></span><button class="keybind" data-bind="${k}">${keyName(s.binds[k])}</button></div>`).join('');
    return `<div class="panel"><h2>Settings</h2>
      <div class="settings">
        <div>
          <h3>Controls</h3>
          <div class="setting"><span>Control scheme</span><select data-sel="controls">${[['auto', 'Auto-detect'], ['desktop', 'Mouse & keyboard'], ['touch', 'Touchscreen']].map(([v, l]) => `<option value="${v}" ${s.controls === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span></span></div>
          ${range('sensitivity', 'Mouse sensitivity', 0.1, 4, 0.05, (v) => (+v).toFixed(2))}
          ${range('touchSensitivity', 'Touch look sensitivity', 0.2, 3, 0.05, (v) => (+v).toFixed(2))}
          ${tog('aimAssist', 'Aim assist (touch only)')}
          ${range('aimAssistStrength', 'Aim assist strength', 0.1, 1, 0.05, (v) => (+v).toFixed(2))}
          ${range('adsSensitivity', 'ADS sensitivity', 0.2, 1.5, 0.05, (v) => (+v).toFixed(2))}
          ${tog('invertY', 'Invert Y')}
          ${tog('autoSprint', 'Auto-sprint')}
          ${tog('toggleGrapple', 'Toggle grapple (instead of hold)')}
          ${tog('toggleAds', 'Toggle aim (instead of hold)')}
          <h3>Video</h3>
          ${range('fov', 'Field of view (horizontal)', 80, 130, 1)}
          <div class="setting"><span>Graphics quality</span><select data-sel="quality">${['low', 'medium', 'high'].map((q) => `<option ${s.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select><span></span></div>
          ${range('screenShake', 'Screen shake', 0, 1.5, 0.1, (v) => (+v).toFixed(1))}
          ${tog('showFps', 'Show FPS / ping')}
          ${tog('speedometer', 'Speedometer')}
          <h3>Audio</h3>
          ${range('masterVolume', 'Master volume', 0, 1, 0.05, (v) => Math.round(v * 100))}
          ${range('sfxVolume', 'Effects volume', 0, 1, 0.05, (v) => Math.round(v * 100))}
        </div>
        <div><h3>Key bindings <button class="btn small" data-act="resetbinds" style="float:right">Reset</button></h3>${binds}</div>
      </div></div>`;
  }

  nameModal() {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal"><h2>Your name</h2>
      <p class="sub" style="color:var(--dim)">No account needed. Your name and progress are saved in this browser.</p>
      <div class="form"><input id="m-name" maxlength="16" value="${esc(this.profile.name)}">
      <div class="row"><button class="btn primary" data-m="save">Save</button><button class="btn" data-m="close">Cancel</button></div></div>
      <div class="err"></div></div>`;
    this.root.appendChild(back);
    const input = back.querySelector('#m-name');
    input.focus();
    input.select();
    const save = () => {
      const n = input.value.trim();
      if (!validName(n)) { back.querySelector('.err').textContent = '3-16 letters, numbers or _'; return; }
      this.state.profile.name = n;
      saveProfile(this.state.profile);
      back.remove();
      this.render();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    back.addEventListener('click', (e) => {
      const m = e.target.dataset.m;
      if (m === 'save') save();
      else if (m === 'close' || e.target === back) back.remove();
    });
  }

  saveLoadout(l) {
    const clean = cleanLoadout(this.state.profile, l);
    this.state.profile.loadout = clean;
    saveProfile(this.state.profile);
    if (this.inGame) this.inGame.setLoadout(clean);
    this.render();
  }

  saveCosmetics(c) {
    const clean = sanitizeCosmetics(c, this.state.profile);
    this.state.profile.cosmetics = clean;
    saveProfile(this.state.profile);
    if (this.inGame) this.inGame.setCosmetics(clean);
    this.render();
  }

  bind() {
    const r = this.root;
    r.querySelectorAll('[data-nav]').forEach((b) => b.onclick = () => this.go(b.dataset.nav));
    r.querySelectorAll('[data-ig]').forEach((b) => b.onclick = () => { this.section = b.dataset.ig; this.render(); });
    r.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => this.act(b.dataset.act));
    r.querySelectorAll('[data-join]').forEach((b) => b.onclick = () => this.onPlay(b.dataset.join));
    r.querySelectorAll('[data-practice]').forEach((b) => b.onclick = () => this.onPractice(b.dataset.practice));
    r.querySelectorAll('[data-lslot]').forEach((b) => b.onclick = () => { this.loadoutSlot = b.dataset.lslot; this.render(); });
    r.querySelectorAll('[data-weapon]').forEach((b) => b.onclick = () => {
      const l = { ...this.profile.loadout, attachments: { ...this.profile.loadout.attachments } };
      l[this.loadoutSlot] = b.dataset.weapon;
      this.saveLoadout(l);
    });
    r.querySelectorAll('[data-att]').forEach((b) => b.onclick = () => {
      if (b.dataset.ok === '0') return;
      const l = { ...this.profile.loadout, attachments: { ...this.profile.loadout.attachments } };
      const sel = l[this.loadoutSlot];
      if (b.dataset.att) l.attachments[sel] = b.dataset.att; else delete l.attachments[sel];
      this.saveLoadout(l);
    });
    r.querySelectorAll('[data-ability]').forEach((b) => b.onclick = () => {
      const a = b.dataset.ability;
      let ab = this.profile.loadout.abilities.slice();
      if (ab.includes(a)) return;
      ab = [ab[1], a];
      this.saveLoadout({ ...this.profile.loadout, abilities: ab });
    });
    r.querySelectorAll('[data-cos]').forEach((b) => b.onclick = () => {
      if (b.dataset.ok === '0') return;
      this.saveCosmetics({ ...this.profile.cosmetics, [b.dataset.cos]: b.dataset.id });
    });
    r.querySelectorAll('[data-set]').forEach((inp) => inp.oninput = () => {
      settings[inp.dataset.set] = parseFloat(inp.value);
      inp.nextElementSibling.textContent = inp.dataset.set.includes('Volume') ? Math.round(inp.value * 100) : (+inp.value).toFixed(inp.step < 1 ? 2 : 0);
      saveSettings();
    });
    r.querySelectorAll('[data-tog]').forEach((b) => b.onclick = () => { settings[b.dataset.tog] = !settings[b.dataset.tog]; saveSettings(); b.classList.toggle('on'); });
    r.querySelectorAll('[data-sel]').forEach((sel) => sel.onchange = () => {
      settings[sel.dataset.sel] = sel.value;
      saveSettings();
      if (sel.dataset.sel === 'controls') this.input.setMode(sel.value === 'touch' || (sel.value === 'auto' && this.input.touchMode));
    });
    r.querySelectorAll('[data-bind]').forEach((b) => b.onclick = () => {
      b.classList.add('listening');
      b.textContent = 'Press a key…';
      this.input.captureNext = (code) => {
        if (code !== 'Escape') { settings.binds[b.dataset.bind] = code; saveSettings(); }
        this.render();
      };
    });
    const chip = r.querySelector('[data-act="account"]');
    if (chip) chip.onclick = () => this.nameModal();
  }

  act(a) {
    if (a === 'quick') this.onPlay(null);
    else if (a === 'practice') this.onPractice(this.state.backdropMap || 'neon');
    else if (a === 'refresh') { this.state.rooms = null; this.render(); this.loadRooms(); }
    else if (a === 'resume') { this.root.innerHTML = ''; this.inGame && this.inGame.resume(); }
    else if (a === 'leave') { this.inGame && this.inGame.leave(); }
    else if (a === 'rename') this.nameModal();
    else if (a === 'resetbinds') { settings.binds = { ...DEFAULT_BINDS }; saveSettings(); this.render(); }
  }

  go(section) {
    this.section = section;
    if (section === 'play') this.loadRooms();
    this.render();
  }

  async loadRooms() {
    if (!this.state.online) return;
    try { this.state.rooms = await api.rooms(); } catch { this.state.rooms = { rooms: [], region: '?' }; }
    if (this.section === 'play' && !this.inGame) this.render();
  }

}

export { DEFAULTS, DEFAULT_LOADOUT };
