// Keyboard + mouse input with pointer lock and rebindable keys.
import { settings } from './settings.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressedQueue = new Set();
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
    this.locked = false;
    this.enabled = false;
    this.grappleToggled = false;
    this.adsToggled = false;
    this.onKey = null; // (code) => void, for UI shortcuts
    this.captureNext = null; // keybind capture callback

    const keyDown = (code, e) => {
      if (this.captureNext) { const cb = this.captureNext; this.captureNext = null; cb(code); e && e.preventDefault(); return; }
      if (!this.down.has(code)) this.pressedQueue.add(code);
      this.down.add(code);
      if (this.onKey) this.onKey(code, e);
    };
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (this.enabled && (e.code === 'Tab' || e.code === 'Space' || (e.ctrlKey && /Key[WSAD]/.test(e.code)) || e.code.startsWith('Arrow'))) e.preventDefault();
      if (e.repeat) return;
      keyDown(e.code, e);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.locked) { this.lock(); return; }
      keyDown('Mouse' + e.button, e);
    });
    window.addEventListener('mousedown', (e) => {
      if (this.captureNext && e.target.classList.contains('keybind')) { e.preventDefault(); keyDown('Mouse' + e.button, e); }
    });
    window.addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // ignore absurd spikes some browsers produce on lock
      if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    window.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.down.clear();
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  lock() {
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => this.canvas.requestPointerLock());
    } catch { this.canvas.requestPointerLock(); }
  }

  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  held(action) {
    const code = settings.binds[action];
    return code ? this.down.has(code) : false;
  }

  /** True once per key press (consumed). */
  pressed(action) {
    const code = settings.binds[action];
    if (code && this.pressedQueue.has(code)) { this.pressedQueue.delete(code); return true; }
    return false;
  }

  pressedCode(code) {
    if (this.pressedQueue.has(code)) { this.pressedQueue.delete(code); return true; }
    return false;
  }

  consumeLook() {
    const r = [this.dx, this.dy];
    this.dx = this.dy = 0;
    return r;
  }

  consumeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  clearPressed() { this.pressedQueue.clear(); }
}
