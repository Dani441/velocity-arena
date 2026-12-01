// Keyboard + mouse (with pointer lock) and touch input, with automatic device detection.
import { settings } from './settings.js';

/** True on phones/tablets (coarse pointer + touch points). */
export function isTouchDevice() {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return (navigator.maxTouchPoints || 0) > 0 && coarse;
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressedQueue = new Set();
    this.dx = 0; this.dy = 0; // mouse look (pixels)
    this.tdx = 0; this.tdy = 0; // touch look (pixels)
    this.wheel = 0;
    this.locked = false;
    this.enabled = false;
    this.adsToggled = false;
    this.onKey = null;
    this.captureNext = null;
    this.onModeChange = null;
    // touch state written by TouchControls
    this.touchHeld = new Set();
    this.touchPressed = new Set();
    this.touchMove = { x: 0, z: 0 };
    this.lastTouchT = -1e9;
    this.touchMode = settings.controls === 'touch' || (settings.controls !== 'desktop' && isTouchDevice());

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
      // A keyboard never changes the control scheme: an iPad with a keyboard keeps
      // touch aiming while WASD/Space/etc. work at the same time.
      keyDown(e.code, e);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.touchHeld.clear(); });
    // browsers emulate mouse events after a tap: ignore those
    const fromTouch = () => performance.now() - this.lastTouchT < 800;
    window.addEventListener('touchstart', () => { this.lastTouchT = performance.now(); this.setMode(true, 'touch'); }, { passive: true, capture: true });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || fromTouch() || this.touchMode) return;
      if (!this.locked) { this.lock(); return; }
      keyDown('Mouse' + e.button, e);
    });
    window.addEventListener('mousedown', (e) => {
      if (this.captureNext && e.target.classList.contains('keybind')) { e.preventDefault(); keyDown('Mouse' + e.button, e); }
    });
    window.addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !fromTouch() && Math.abs(e.movementX) + Math.abs(e.movementY) > 6 && !this.enabledTouchOnly()) this.setMode(false, 'mouse');
    });
    window.addEventListener('mousemove', (e) => {
      if (fromTouch()) return;
      if (!this.locked) return;
      if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; // spikes some browsers produce on lock
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    window.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.down.clear();
      if (this.onLockChange) this.onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.locked = false; });
  }

  /** While playing on a touch device, don't let a stray trackpad nudge hide the touch controls. */
  enabledTouchOnly() { return this.enabled && this.touchMode && isTouchDevice(); }

  get canLock() { return typeof this.canvas.requestPointerLock === 'function' && !this.touchMode; }

  /** Switch between touch and desktop controls (respects the Controls setting). */
  setMode(touch, _why) {
    if (settings.controls === 'touch') touch = true;
    else if (settings.controls === 'desktop') touch = false;
    if (touch === this.touchMode) return;
    this.touchMode = touch;
    if (touch) this.unlock();
    this.down.clear();
    this.touchHeld.clear();
    if (this.onModeChange) this.onModeChange(touch);
  }

  /**
   * Request pointer lock. Must be called from a click/keypress handler; any refusal
   * (no user gesture, unsupported browser, iframe sandbox) is swallowed and the game
   * simply shows "click to play" until the next click.
   */
  lock() {
    if (!this.canLock || this.locked) return;
    const quiet = (p) => { if (p && typeof p.catch === 'function') p.catch(() => {}); };
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && typeof p.catch === 'function') {
        // some platforms don't support unadjustedMovement: retry plain, still inside the gesture
        p.catch((e) => { if (e && e.name === 'NotSupportedError') { try { quiet(this.canvas.requestPointerLock()); } catch { /* ignore */ } } });
      }
    } catch {
      try { quiet(this.canvas.requestPointerLock()); } catch { /* unsupported */ }
    }
  }

  unlock() {
    try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch { /* ignore */ }
  }

  held(action) {
    if (this.touchHeld.has(action)) return true;
    const code = settings.binds[action];
    return code ? this.down.has(code) : false;
  }

  /** True once per key/button press (consumed). */
  pressed(action) {
    if (this.touchPressed.has(action)) { this.touchPressed.delete(action); return true; }
    const code = settings.binds[action];
    if (code && this.pressedQueue.has(code)) { this.pressedQueue.delete(code); return true; }
    return false;
  }

  pressedCode(code) {
    if (this.pressedQueue.has(code)) { this.pressedQueue.delete(code); return true; }
    return false;
  }

  consumeLook() { const r = [this.dx, this.dy]; this.dx = this.dy = 0; return r; }
  consumeTouchLook() { const r = [this.tdx, this.tdy]; this.tdx = this.tdy = 0; return r; }
  consumeWheel() { const w = this.wheel; this.wheel = 0; return w; }
  clearPressed() { this.pressedQueue.clear(); this.touchPressed.clear(); }
}
