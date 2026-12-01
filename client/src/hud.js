// In-game heads-up display (DOM overlay).
import { WEAPONS, ABILITIES, WEAPON_IDS } from '../../shared/weapons.js';
import { MOVE } from '../../shared/constants.js';
import { settings, keyName } from './settings.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FLAG_TAGS = { head: 'HEADSHOT', air: 'AIR', wall: 'WALL', grapple: 'GRAPPLE', exec: 'EXECUTE', melee: 'MELEE', long: 'LONG', noscope: 'NO-SCOPE', back: 'BACKSTAB', void: 'VOID' };

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="speedlines"></div>
      <div class="dmg-vig"></div>
      <div class="scope hidden"></div>
      <div class="xhair"><i class="dot"></i><i class="l"></i><i class="r"></i><i class="t"></i><i class="b"></i></div>
      <div class="hitmark"></div>
      <div class="dmg-arrow"></div>
      <div class="mini-board"></div>
      <div class="netinfo"></div>
      <div class="feed"></div>
      <div class="ann"></div>
      <div class="xp-pops"></div>
      <div class="banner-slot"></div>
      <div class="hp-box">
        <div class="hp-num"><span class="hpv">100</span><small class="shv"></small></div>
        <div class="hp-bar"><i class="hpi" style="width:100%"></i><i class="sh shi" style="width:0%"></i></div>
        <div class="abil"></div>
        <div class="dashpips"></div>
      </div>
      <div class="speed"><b>0.0</b><span>M/S</span></div>
      <div class="ammo-box">
        <div class="ammo-num"><span class="mag">30</span> <small>/ <span class="max">30</span></small></div>
        <div class="reload-txt hidden">RELOADING</div>
        <div class="reload-bar hidden"><i></i></div>
        <div class="wname">—</div>
        <div class="slots"></div>
      </div>
      <div class="hint hidden"></div>
      <div class="hooked hidden"><b>HOOKED — DASH OR BLINK TO BREAK FREE</b></div>
      <div class="death hidden"><div class="box"><h1>ELIMINATED</h1><p class="by"></p><div class="respawn"></div></div></div>
      <div class="board hidden"></div>
      <div class="center-msg hidden"><div></div></div>`;
    const q = (s) => root.querySelector(s);
    this.el = {
      xhair: q('.xhair'), xl: q('.xhair .l'), xr: q('.xhair .r'), xt: q('.xhair .t'), xb: q('.xhair .b'),
      hit: q('.hitmark'), arrow: q('.dmg-arrow'), vig: q('.dmg-vig'), scope: q('.scope'), lines: q('.speedlines'),
      hpBox: q('.hp-box'), hpv: q('.hpv'), shv: q('.shv'), hpi: q('.hpi'), shi: q('.shi'), abil: q('.abil'), pips: q('.dashpips'),
      speed: q('.speed'), speedV: q('.speed b'), mag: q('.mag'), max: q('.max'), ammo: q('.ammo-num'), reloadTxt: q('.reload-txt'), reloadBar: q('.reload-bar'), reloadFill: q('.reload-bar i'),
      wname: q('.wname'), slots: q('.slots'), feed: q('.feed'), ann: q('.ann'), xp: q('.xp-pops'), banner: q('.banner-slot'),
      mini: q('.mini-board'), net: q('.netinfo'), hooked: q('.hooked'), death: q('.death'), deathBy: q('.death .by'), respawn: q('.death .respawn'),
      board: q('.board'), hint: q('.hint'), center: q('.center-msg'),
    };
    this.hitT = 0;
    this.vig = 0;
    this.cache = {};
    this.buildAbilities(['stim', 'blink']);
  }

  set(key, el, value, prop = 'textContent') {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    el[prop] = value;
  }

  buildAbilities(ids) {
    const b = settings.binds;
    this.el.abil.innerHTML = `
      <div class="ab grapple" data-k="g"><span class="key">${keyName(b.grapple)}</span><span class="nm">GRAPPLE</span><div class="cd"></div><span class="t"></span></div>
      ${ids.map((id, i) => `<div class="ab" data-k="${i}"><span class="key">${keyName(b['ability' + (i + 1)])}</span><span class="nm">${esc(ABILITIES[id]?.name || id).toUpperCase()}</span><div class="cd"></div><span class="t"></span></div>`).join('')}`;
    this.abEls = [...this.el.abil.querySelectorAll('.ab')].map((e) => ({ e, cd: e.querySelector('.cd'), t: e.querySelector('.t') }));
    this.abIds = ids.join(',');
  }

  /** Per-frame update. */
  update(f) {
    const e = this.el;
    // health
    this.set('hp', e.hpv, String(Math.max(0, Math.ceil(f.hp))));
    this.set('sh', e.shv, f.shield > 0 ? `+${Math.ceil(f.shield)}` : '');
    this.set('hpw', e.hpi.style, `${Math.max(0, f.hp)}%`, 'width');
    this.set('shw', e.shi.style, `${Math.min(100, f.shield * 2)}%`, 'width');
    e.hpBox.classList.toggle('low', f.hp < 35);
    // weapon
    const w = f.weapon;
    if (w) {
      const st = WEAPONS[w.id];
      this.set('wn', e.wname, st.name);
      const melee = st.type === 'melee';
      this.set('mag', e.mag, melee ? '∞' : String(w.ammo));
      this.set('max', e.max, melee ? '' : String(w.mag));
      e.max.parentElement.style.display = melee ? 'none' : '';
      e.ammo.classList.toggle('low', !melee && w.ammo <= Math.ceil(w.mag * 0.25));
      const reloading = w.reload > 0;
      e.reloadTxt.classList.toggle('hidden', !reloading);
      e.reloadBar.classList.toggle('hidden', !reloading);
      if (reloading) e.reloadFill.style.width = `${(1 - w.reload / w.reloadTime) * 100}%`;
      const slotsKey = f.slots.join(',') + w.cur;
      if (this.cache.slots !== slotsKey) {
        this.cache.slots = slotsKey;
        e.slots.innerHTML = f.slots.map((id, i) => `<div class="${i === w.cur ? 'on' : ''}"><b>${i + 1}</b>${esc(WEAPONS[id]?.name || '')}</div>`).join('');
      }
    }
    // abilities & grapple
    if (f.abilities.ids.join(',') !== this.abIds) this.buildAbilities(f.abilities.ids);
    const gCd = f.grapple.cd, gMax = f.grapple.max;
    this.abState(0, gCd, gMax, f.grapple.active);
    for (let i = 0; i < 2; i++) this.abState(i + 1, f.abilities.cd[i], f.abilities.max[i], false);
    const pips = `${f.dash.charges}/${f.dash.max}`;
    if (this.cache.pips !== pips) {
      this.cache.pips = pips;
      e.pips.innerHTML = Array.from({ length: f.dash.max }, (_, i) => `<i class="${i < f.dash.charges ? 'on' : ''}"></i>`).join('');
    }
    // crosshair
    const gap = 4 + f.spread * 700;
    e.xl.style.left = `${-gap - 9}px`; e.xr.style.left = `${gap}px`; e.xt.style.top = `${-gap - 9}px`; e.xb.style.top = `${gap}px`;
    // keep the crosshair while aiming (the gun now sits below it); the AWP uses its scope reticle
    e.xhair.style.opacity = f.scoped ? 0 : f.melee ? 0.6 : 1 - f.ads * 0.3;
    e.scope.classList.toggle('hidden', !f.scoped);
    // speed
    e.speed.classList.toggle('hidden', !settings.speedometer);
    this.set('spd', e.speedV, f.speed.toFixed(1));
    const sl = Math.max(0, Math.min(1, (f.speed - 16) / 20));
    e.lines.style.opacity = String(sl * 0.9);
    e.lines.style.transform = `rotate(${(performance.now() / 40) % 360}deg)`;
    // hit marker fade
    if (this.hitT > 0) { this.hitT -= f.dt; if (this.hitT <= 0) e.hit.style.opacity = 0; }
    this.vig = Math.max(0, this.vig - f.dt * 1.5);
    const low = f.hp < 35 && f.alive ? 0.35 + Math.sin(performance.now() / 200) * 0.1 : 0;
    e.vig.style.boxShadow = `inset 0 0 ${120 + 80 * Math.max(this.vig, low)}px rgba(255,30,50,${Math.min(0.85, Math.max(this.vig, low))})`;
    this.set('net', e.net, settings.showFps ? `${f.fps} FPS · ${f.ping} MS` : '');
  }

  abState(i, cd, max, active) {
    const a = this.abEls[i];
    if (!a) return;
    const ready = cd <= 0;
    a.e.classList.toggle('ready', ready && !active);
    a.e.classList.toggle('active', active);
    a.cd.style.height = ready ? '0%' : `${Math.min(100, (cd / max) * 100)}%`;
    a.t.textContent = ready ? '' : cd.toFixed(cd < 1 ? 1 : 0);
  }

  hitmarker(kind) {
    const h = this.el.hit;
    h.className = 'hitmark' + (kind ? ' ' + kind : '');
    h.style.opacity = 1;
    this.hitT = kind === 'kill' ? 0.35 : 0.15;
  }

  damaged(amount, angle) {
    this.vig = Math.min(1, this.vig + amount / 60);
    if (angle !== null && angle !== undefined) {
      const i = document.createElement('i');
      this.el.arrow.style.transform = '';
      i.style.transform = `rotate(${angle}rad)`;
      i.style.transformOrigin = '40px 190px';
      this.el.arrow.appendChild(i);
      setTimeout(() => i.remove(), 1100);
    }
  }

  feed({ killer, victim, weapon, flags, mine, meDied }) {
    const d = document.createElement('div');
    if (mine) d.classList.add('mine');
    if (meDied) d.classList.add('me-died');
    const tags = (flags || []).map((f) => FLAG_TAGS[f] ? `<span class="tag">${FLAG_TAGS[f]}</span>` : '').join('');
    d.innerHTML = killer ? `<span>${esc(killer)}</span><span class="w">${esc(weapon)}</span>${tags}<span>${esc(victim)}</span>` : `<span>${esc(victim)}</span><span class="w">${esc(weapon || 'eliminated')}</span>${tags}`;
    this.el.feed.prepend(d);
    while (this.el.feed.children.length > 6) this.el.feed.lastChild.remove();
    setTimeout(() => d.remove(), 7000);
  }

  xp(lines) {
    for (const [i, l] of lines.entries()) {
      const d = document.createElement('div');
      if (i === 0) d.classList.add('big');
      d.textContent = l;
      d.style.animationDelay = `${i * 0.06}s`;
      this.el.xp.appendChild(d);
      setTimeout(() => d.remove(), 2000 + i * 60);
    }
    while (this.el.xp.children.length > 7) this.el.xp.firstChild.remove();
  }

  banner(text, sub) {
    this.el.banner.innerHTML = `<div class="banner">${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  }

  announce(text) {
    const d = document.createElement('div');
    d.textContent = text;
    this.el.ann.appendChild(d);
    setTimeout(() => d.remove(), 3600);
    while (this.el.ann.children.length > 3) this.el.ann.firstChild.remove();
  }

  hooked(on) { this.el.hooked.classList.toggle('hidden', !on); }

  death(show, by, weapon, respawnIn) {
    this.el.death.classList.toggle('hidden', !show);
    if (!show) return;
    this.set('dby', this.el.deathBy, by ? `by ${by}${weapon ? ' · ' + weapon : ''}` : 'You fell out of the arena');
    this.set('drs', this.el.respawn, respawnIn > 0.05 ? `RESPAWNING IN ${respawnIn.toFixed(1)}  ·  CLICK TO DEPLOY` : 'DEPLOYING…');
  }

  hint(text) {
    this.el.hint.classList.toggle('hidden', !text);
    if (text) this.el.hint.textContent = text;
  }

  centerMsg(text) {
    this.el.center.classList.toggle('hidden', !text);
    if (text) this.el.center.firstChild.innerHTML = text;
  }

  /** Compact top-centre status pill: your rank, K/D and streak. */
  miniBoard(rows, myId) {
    const i = rows.findIndex((r) => r.id === myId);
    if (i < 0) { this.el.mini.innerHTML = ''; return; }
    const me = rows[i];
    const leader = rows[0];
    const lead = i === 0 ? (rows[1] ? `+${me.score - rows[1].score}` : 'LEADING') : `${esc(leader.name)} ${leader.kills}`;
    this.el.mini.innerHTML = `<span class="rank">#${i + 1}<small>/${rows.length}</small></span><span><b>${me.kills}</b> K <b>${me.deaths}</b> D</span>${me.streak >= 2 ? `<span class="streak">${me.streak} STREAK</span>` : ''}<span class="lead">${i === 0 ? '' : 'TOP '}${lead}</span>`;
  }

  board(show, rows, myId, title) {
    this.el.board.classList.toggle('hidden', !show);
    if (!show) return;
    this.el.board.innerHTML = `<h2>${esc(title)} <small>${rows.length} PLAYERS · FREE FOR ALL</small></h2><table>
      <tr><th>#</th><th>Player</th><th class="n">Score</th><th class="n">Kills</th><th class="n">Deaths</th><th class="n">Streak</th><th class="n">Lvl</th><th class="n">Ping</th></tr>
      ${rows.map((r, i) => `<tr class="${r.id === myId ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}<span class="ttl">${esc(r.title && r.title !== 'Rookie' ? r.title : '')}</span></td><td class="n">${r.score}</td><td class="n">${r.kills}</td><td class="n">${r.deaths}</td><td class="n">${r.streak}</td><td class="n">${r.level}</td><td class="n">${r.ping}</td></tr>`).join('')}
    </table>`;
  }
}

export function weaponName(idx) {
  const id = WEAPON_IDS[idx];
  return id ? WEAPONS[id].name : idx === -1 ? '' : '';
}

export { MOVE };
