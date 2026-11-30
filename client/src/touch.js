// On-screen touch controls: floating move stick (left), drag-to-look (right),
// action buttons with cooldowns, weapon strip, menu and scoreboard buttons.
import { ABILITIES, WEAPONS } from '../../shared/weapons.js';

const BUTTONS = [
  // id, label, action, css position class, kind
  ['fire', 'FIRE', 'fire', 'b-fire', 'hold-look'],
  ['jump', 'JUMP', 'jump', 'b-jump', 'hold'],
  ['crouch', 'SLIDE', 'crouch', 'b-crouch', 'hold'],
  ['grapple', 'GRAPPLE', 'grapple', 'b-grapple', 'hold-look'],
  ['dash', 'DASH', 'dash', 'b-dash', 'hold'],
  ['ab1', 'AB1', 'ability1', 'b-ab1', 'hold'],
  ['ab2', 'AB2', 'ability2', 'b-ab2', 'hold'],
  ['reload', 'R', 'reload', 'b-reload', 'hold'],
  ['ads', 'AIM', 'ads', 'b-ads', 'toggle'],
];

// A tap shorter than one game tick (or one slow frame) would otherwise be missed:
// every press is held for at least this long.
const MIN_PRESS_MS = 90;

export class TouchControls {
  constructor(root, input) {
    this.root = root;
    this.input = input;
    this.stick = null; // {id, x0, y0}
    this.look = new Map(); // pointerId -> {x, y}
    this.visible = false;
    root.innerHTML = `
      <div class="t-look"></div>
      <div class="t-stick hidden"><div class="t-knob"></div></div>
      <div class="t-stick-hint">MOVE</div>
      ${BUTTONS.map(([id, label, , cls]) => `<div class="t-btn ${cls}" data-id="${id}"><span>${label}</span><i class="t-cd"></i></div>`).join('')}
      <div class="t-slots"></div>
      <div class="t-top"><div class="t-small" data-ui="menu">❚❚</div><div class="t-small" data-ui="board">☰</div></div>
      <div class="t-rotate"><div>Rotate your device to landscape</div></div>`;
    this.el = {
      look: root.querySelector('.t-look'), stick: root.querySelector('.t-stick'), knob: root.querySelector('.t-knob'),
      slots: root.querySelector('.t-slots'), btns: {}, cds: {},
    };
    for (const b of root.querySelectorAll('.t-btn')) { this.el.btns[b.dataset.id] = b; this.el.cds[b.dataset.id] = b.querySelector('.t-cd'); }

    const opts = { passive: false };
    // move stick: anywhere on the left 40% of the screen
    root.addEventListener('pointerdown', (e) => this.down(e), opts);
    root.addEventListener('pointermove', (e) => this.move(e), opts);
    root.addEventListener('pointerup', (e) => this.up(e), opts);
    root.addEventListener('pointercancel', (e) => this.up(e), opts);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // Stop the browser's double-tap zoom, pinch zoom and long-press selection on the controls.
    // (pointer events above still fire; these only cancel the default gestures.)
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    root.addEventListener('touchstart', stop, opts);
    root.addEventListener('touchmove', stop, opts);
    root.addEventListener('touchend', stop, opts);
    root.addEventListener('dblclick', stop, opts);
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, (e) => { if (this.visible) stop(e); }, opts);
    document.addEventListener('dblclick', (e) => { if (this.visible) stop(e); }, opts);
    this.held = new Map(); // pointerId -> button def
    this.slotNames = '';
    this.adsKind = 'toggle';
  }

  show(on) {
    this.visible = on;
    this.root.classList.toggle('hidden', !on);
    if (!on) this.reset();
  }

  reset() {
    this.stick = null;
    this.look.clear();
    this.held.clear();
    this.input.touchHeld.clear();
    this.input.touchMove.x = this.input.touchMove.z = 0;
    this.el.stick.classList.add('hidden');
    for (const b of Object.values(this.el.btns)) b.classList.remove('on');
  }

  down(e) {
    if (e.pointerType === 'mouse' && !this.input.touchMode) return;
    e.preventDefault();
    const t = e.target.closest('[data-id],[data-ui],[data-slot]');
    try { this.root.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (t && t.dataset.ui) { if (this.onUi) this.onUi(t.dataset.ui); return; }
    if (t && t.dataset.slot !== undefined) { this.input.touchSlot = +t.dataset.slot; return; }
    if (t && t.dataset.id) {
      const def = BUTTONS.find((b) => b[0] === t.dataset.id);
      const [, , action] = def;
      const kind = def[0] === 'ads' ? this.adsKind : def[4];
      if (kind === 'toggle') {
        if (this.input.touchHeld.has(action)) { this.input.touchHeld.delete(action); t.classList.remove('on'); }
        else { this.input.touchHeld.add(action); t.classList.add('on'); }
        return;
      }
      this.input.touchHeld.add(action);
      this.input.touchPressed.add(action);
      t.classList.add('on');
      this.held.set(e.pointerId, { def, el: t, x: e.clientX, y: e.clientY, t: performance.now(), kind });
      return;
    }
    if (e.clientX < window.innerWidth * 0.4 && !this.stick) {
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
      this.el.stick.style.left = `${e.clientX}px`;
      this.el.stick.style.top = `${e.clientY}px`;
      this.el.stick.classList.remove('hidden');
      this.el.knob.style.transform = 'translate(-50%,-50%)';
      return;
    }
    this.look.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  move(e) {
    if (this.stick && e.pointerId === this.stick.id) {
      e.preventDefault();
      const R = 62;
      let dx = e.clientX - this.stick.x0, dy = e.clientY - this.stick.y0;
      const d = Math.hypot(dx, dy);
      // drag past the edge: the stick follows the finger
      if (d > R * 1.6) { const k = (d - R * 1.6) / d; this.stick.x0 += dx * k; this.stick.y0 += dy * k; dx -= dx * k; dy -= dy * k; this.el.stick.style.left = `${this.stick.x0}px`; this.el.stick.style.top = `${this.stick.y0}px`; }
      const l = Math.min(R, Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx);
      const kx = Math.cos(a) * l, ky = Math.sin(a) * l;
      this.el.knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
      const dead = 0.12;
      let mx = kx / R, mz = -ky / R;
      const m = Math.hypot(mx, mz);
      if (m < dead) { mx = mz = 0; } else { const s = (m - dead) / (1 - dead) / m; mx *= s; mz *= s; }
      this.input.touchMove.x = mx;
      this.input.touchMove.z = mz;
      return;
    }
    const lk = this.look.get(e.pointerId);
    if (lk) {
      e.preventDefault();
      this.input.tdx += e.clientX - lk.x; this.input.tdy += e.clientY - lk.y;
      lk.x = e.clientX; lk.y = e.clientY;
      return;
    }
    const h = this.held.get(e.pointerId);
    if (h && (h.kind === 'hold-look')) {
      // fire / hook buttons double as look pads: drag while holding to aim
      e.preventDefault();
      this.input.tdx += e.clientX - h.x; this.input.tdy += e.clientY - h.y;
      h.x = e.clientX; h.y = e.clientY;
    }
  }

  up(e) {
    if (this.stick && e.pointerId === this.stick.id) {
      this.stick = null;
      this.input.touchMove.x = this.input.touchMove.z = 0;
      this.el.stick.classList.add('hidden');
    }
    this.look.delete(e.pointerId);
    const h = this.held.get(e.pointerId);
    if (h) {
      this.held.delete(e.pointerId);
      const release = () => {
        if ([...this.held.values()].some((o) => o.def[2] === h.def[2])) return;
        this.input.touchHeld.delete(h.def[2]);
        h.el.classList.remove('on');
      };
      const age = performance.now() - h.t;
      if (age < MIN_PRESS_MS) setTimeout(release, MIN_PRESS_MS - age); else release();
    }
  }

  /** Per-frame: cooldown overlays, ability names, weapon strip. */
  update(f) {
    if (!this.visible) return;
    const cd = (id, v, max) => { const el = this.el.cds[id]; if (el) el.style.height = v > 0 ? `${Math.min(100, (v / max) * 100)}%` : '0%'; };
    cd('grapple', f.grapple.cd, f.grapple.max);
    cd('ab1', f.abilities.cd[0], f.abilities.max[0]);
    cd('ab2', f.abilities.cd[1], f.abilities.max[1]);
    this.el.btns.dash.classList.toggle('dim', f.dash.charges <= 0);
    this.el.btns.grapple.classList.toggle('active', f.grapple.active);
    const names = f.abilities.ids.join(',');
    if (names !== this.abNames) {
      this.abNames = names;
      f.abilities.ids.forEach((id, i) => { this.el.btns['ab' + (i + 1)].firstChild.textContent = (ABILITIES[id]?.name || id).toUpperCase().slice(0, 7); });
    }
    const slotsKey = f.slots.join(',') + ':' + f.cur;
    if (slotsKey !== this.slotNames) {
      this.slotNames = slotsKey;
      this.el.slots.innerHTML = f.slots.map((id, i) => `<div data-slot="${i}" class="${i === f.cur ? 'on' : ''}">${(WEAPONS[id]?.cls || '').toUpperCase()}</div>`).join('');
    }
    // AIM button adapts to the weapon: scope for the AWP, enemy hook for the Grapple Knife
    const adsLabel = f.grappleKnife ? 'HOOK ENEMY' : f.scope ? 'SCOPE' : 'AIM';
    const adsKind = f.grappleKnife ? 'hold-look' : 'toggle';
    if (adsLabel !== this.adsLabel) {
      this.adsLabel = adsLabel;
      this.adsKind = adsKind;
      this.el.btns.ads.firstChild.textContent = adsLabel;
      this.el.btns.ads.classList.toggle('hookbtn', !!f.grappleKnife);
      this.input.touchHeld.delete('ads');
      this.el.btns.ads.classList.remove('on');
    }
    cd('ads', f.grappleKnife ? f.hookCd : 0, f.hookMax || 1);
    this.el.btns.reload.classList.toggle('hidden', !f.hasMag);
  }
}
