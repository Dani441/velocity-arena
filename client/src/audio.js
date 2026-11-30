// Procedural audio: every sound is synthesised with WebAudio (no asset files).
// Remote sounds go through HRTF panners for positional audio.
import { settings } from './settings.js';

const WEAPON_SOUNDS = {
  vx9: [{ n: 'bp', f: 2600, d: 0.05, g: 0.5 }, { n: 'lp', f: 1100, d: 0.14, g: 0.7 }, { s: 'sine', f: 130, f1: 45, d: 0.09, g: 0.8 }, { s: 'square', f: 900, f1: 420, d: 0.035, g: 0.08 }],
  hornet: [{ n: 'bp', f: 3400, d: 0.035, g: 0.5 }, { n: 'lp', f: 1500, d: 0.08, g: 0.5 }, { s: 'sine', f: 170, f1: 70, d: 0.05, g: 0.6 }],
  breacher: [{ n: 'hp', f: 2500, d: 0.06, g: 0.6 }, { n: 'lp', f: 700, d: 0.38, g: 1.2 }, { s: 'sine', f: 95, f1: 32, d: 0.22, g: 1.2 }],
  longbow: [{ n: 'hp', f: 4200, d: 0.09, g: 0.8 }, { n: 'lp', f: 650, d: 0.7, g: 1.1 }, { s: 'sine', f: 75, f1: 28, d: 0.4, g: 1.3 }, { s: 'sawtooth', f: 2400, f1: 300, d: 0.12, g: 0.06 }],
  trilance: [{ n: 'bp', f: 3000, d: 0.045, g: 0.5 }, { n: 'lp', f: 1300, d: 0.12, g: 0.6 }, { s: 'sine', f: 150, f1: 55, d: 0.08, g: 0.7 }, { s: 'triangle', f: 1400, f1: 700, d: 0.05, g: 0.15 }],
  juggernaut: [{ n: 'bp', f: 2000, d: 0.05, g: 0.5 }, { n: 'lp', f: 650, d: 0.16, g: 0.9 }, { s: 'sine', f: 105, f1: 38, d: 0.11, g: 0.9 }],
  arclancer: [{ s: 'sawtooth', f: 2200, f1: 180, d: 0.3, g: 0.22 }, { n: 'bp', f: 5200, d: 0.12, g: 0.5 }, { s: 'sine', f: 70, f1: 30, d: 0.3, g: 0.9 }, { s: 'square', f: 3300, f1: 600, d: 0.08, g: 0.06 }],
  prism: [{ s: 'square', f: 1150, f1: 1080, d: 0.04, g: 0.05, j: 120 }, { n: 'bp', f: 6000, d: 0.03, g: 0.08 }],
  p17: [{ n: 'bp', f: 2900, d: 0.04, g: 0.5 }, { n: 'lp', f: 1400, d: 0.09, g: 0.5 }, { s: 'sine', f: 190, f1: 80, d: 0.05, g: 0.6 }],
  widow: [{ n: 'hp', f: 3000, d: 0.05, g: 0.6 }, { n: 'lp', f: 1000, d: 0.3, g: 1.0 }, { s: 'sine', f: 110, f1: 38, d: 0.18, g: 1.1 }],
  viper: [{ n: 'bp', f: 3600, d: 0.03, g: 0.45 }, { n: 'lp', f: 1800, d: 0.06, g: 0.4 }, { s: 'sine', f: 210, f1: 90, d: 0.04, g: 0.45 }],
  thunder: [{ n: 'hp', f: 2600, d: 0.06, g: 0.7 }, { n: 'lp', f: 520, d: 0.5, g: 1.3 }, { s: 'sine', f: 62, f1: 24, d: 0.34, g: 1.4 }],
  havoc: [{ n: 'bpsweep', f: 350, f1: 1600, d: 0.45, g: 0.7 }, { s: 'sine', f: 120, f1: 50, d: 0.2, g: 0.9 }],
  bouncer: [{ s: 'sine', f: 220, f1: 60, d: 0.16, g: 1.0 }, { n: 'lp', f: 900, d: 0.12, g: 0.5 }],
  detonator: [{ s: 'triangle', f: 620, f1: 260, d: 0.14, g: 0.5 }, { n: 'hp', f: 3000, d: 0.04, g: 0.3 }],
  hookblade: [{ s: 'sawtooth', f: 280, f1: 1600, d: 0.18, g: 0.18 }, { n: 'bp', f: 4000, d: 0.05, g: 0.4 }],
};

const RECIPES = {
  jump: [{ n: 'lp', f: 900, d: 0.07, g: 0.25 }],
  djump: [{ n: 'bpsweep', f: 500, f1: 1800, d: 0.18, g: 0.35 }, { s: 'sine', f: 480, f1: 920, d: 0.12, g: 0.12 }],
  walljump: [{ s: 'sine', f: 140, f1: 60, d: 0.08, g: 0.6 }, { n: 'bp', f: 1300, d: 0.08, g: 0.4 }, { n: 'bpsweep', f: 600, f1: 2200, d: 0.16, g: 0.3 }],
  wallrun: [{ n: 'bp', f: 2200, d: 0.12, g: 0.2 }],
  dash: [{ n: 'bpsweep', f: 300, f1: 3200, d: 0.28, g: 0.6 }, { s: 'sine', f: 200, f1: 90, d: 0.12, g: 0.4 }],
  slide: [{ n: 'bp', f: 1400, d: 0.32, g: 0.35 }],
  slidejump: [{ n: 'bpsweep', f: 700, f1: 2000, d: 0.15, g: 0.3 }],
  land: [{ n: 'lp', f: 500, d: 0.08, g: 0.45 }, { s: 'sine', f: 110, f1: 50, d: 0.07, g: 0.35 }],
  landhard: [{ n: 'lp', f: 400, d: 0.16, g: 0.8 }, { s: 'sine', f: 90, f1: 35, d: 0.14, g: 0.7 }],
  step: [{ n: 'lp', f: 700, d: 0.045, g: 0.18, j: 200 }],
  gfire: [{ s: 'sawtooth', f: 400, f1: 2200, d: 0.12, g: 0.15 }, { n: 'hp', f: 5000, d: 0.04, g: 0.3 }],
  gattach: [{ s: 'square', f: 1500, f1: 1300, d: 0.035, g: 0.2 }, { n: 'bp', f: 3200, d: 0.07, g: 0.5 }, { s: 'sine', f: 180, f1: 80, d: 0.08, g: 0.4 }],
  grelease: [{ n: 'bpsweep', f: 1600, f1: 500, d: 0.12, g: 0.2 }],
  gmiss: [{ s: 'square', f: 600, f1: 300, d: 0.06, g: 0.08 }],
  mantle: [{ n: 'lp', f: 700, d: 0.12, g: 0.35 }, { n: 'bp', f: 1800, d: 0.06, g: 0.15 }],
  vault: [{ n: 'lp', f: 800, d: 0.1, g: 0.3 }, { n: 'bpsweep', f: 800, f1: 1800, d: 0.12, g: 0.2 }],
  climb: [{ n: 'bp', f: 1000, d: 0.1, g: 0.2 }],
  pad: [{ s: 'sine', f: 140, f1: 700, d: 0.32, g: 0.5 }, { n: 'bpsweep', f: 400, f1: 2400, d: 0.35, g: 0.35 }],
  swing: [{ n: 'bpsweep', f: 600, f1: 2600, d: 0.18, g: 0.45 }],
  melee: [{ n: 'bpsweep', f: 700, f1: 2600, d: 0.16, g: 0.45 }],
  meleehit: [{ n: 'lp', f: 600, d: 0.12, g: 0.8 }, { s: 'sine', f: 160, f1: 60, d: 0.1, g: 0.6 }, { n: 'hp', f: 3500, d: 0.05, g: 0.3 }],
  reload: [{ n: 'hp', f: 3000, d: 0.03, g: 0.25 }, { s: 'square', f: 900, f1: 700, d: 0.02, g: 0.05 }],
  reloaded: [{ n: 'hp', f: 2400, d: 0.04, g: 0.3 }, { s: 'square', f: 1200, f1: 1000, d: 0.025, g: 0.06 }],
  switch: [{ n: 'bp', f: 2400, d: 0.06, g: 0.2 }, { n: 'hp', f: 4000, d: 0.02, g: 0.2 }],
  dry: [{ s: 'square', f: 2200, f1: 2000, d: 0.02, g: 0.08 }],
  charge: [{ s: 'sine', f: 220, f1: 1400, d: 0.8, g: 0.12 }],
  explosion: [{ n: 'lpsweep', f: 1800, f1: 90, d: 1.1, g: 1.4 }, { s: 'sine', f: 85, f1: 22, d: 0.7, g: 1.4 }, { n: 'hp', f: 2500, d: 0.25, g: 0.3 }],
  blast: [{ n: 'lpsweep', f: 1400, f1: 120, d: 0.6, g: 1.0 }, { s: 'sine', f: 110, f1: 30, d: 0.4, g: 1.0 }],
  bounce: [{ s: 'square', f: 700, f1: 500, d: 0.03, g: 0.08 }, { n: 'bp', f: 1600, d: 0.03, g: 0.15 }],
  stick: [{ n: 'hp', f: 2000, d: 0.05, g: 0.3 }, { s: 'square', f: 1800, f1: 1800, d: 0.3, g: 0.05, beep: 1 }],
  impact: [{ n: 'hp', f: 3000, d: 0.04, g: 0.2, j: 800 }],
  hit: [{ s: 'sine', f: 1700, f1: 1500, d: 0.035, g: 0.22 }],
  hithead: [{ s: 'sine', f: 2600, f1: 2500, d: 0.06, g: 0.25 }, { s: 'triangle', f: 3900, f1: 3800, d: 0.1, g: 0.12 }],
  hitshield: [{ s: 'triangle', f: 1100, f1: 900, d: 0.06, g: 0.2 }],
  kill: [{ s: 'triangle', f: 660, f1: 660, d: 0.08, g: 0.2 }, { s: 'triangle', f: 990, f1: 990, d: 0.14, g: 0.2, t: 0.06 }, { s: 'sine', f: 1320, f1: 1320, d: 0.22, g: 0.15, t: 0.12 }],
  hurt: [{ s: 'sine', f: 90, f1: 50, d: 0.12, g: 0.6 }, { n: 'lp', f: 500, d: 0.08, g: 0.4 }],
  xp: [{ s: 'sine', f: 1200, f1: 1500, d: 0.05, g: 0.06 }],
  levelup: [{ s: 'triangle', f: 523, f1: 523, d: 0.15, g: 0.2 }, { s: 'triangle', f: 659, f1: 659, d: 0.15, g: 0.2, t: 0.1 }, { s: 'triangle', f: 784, f1: 784, d: 0.15, g: 0.2, t: 0.2 }, { s: 'triangle', f: 1047, f1: 1047, d: 0.4, g: 0.22, t: 0.3 }],
  streak: [{ s: 'sawtooth', f: 110, f1: 110, d: 0.5, g: 0.12 }, { s: 'sawtooth', f: 165, f1: 165, d: 0.5, g: 0.1 }, { s: 'sawtooth', f: 220, f1: 220, d: 0.5, g: 0.08 }, { n: 'lpsweep', f: 3000, f1: 200, d: 0.5, g: 0.3 }],
  hooked: [{ s: 'square', f: 900, f1: 900, d: 0.09, g: 0.12 }, { s: 'square', f: 650, f1: 650, d: 0.09, g: 0.12, t: 0.1 }, { s: 'square', f: 900, f1: 900, d: 0.09, g: 0.12, t: 0.2 }],
  execute: [{ n: 'bpsweep', f: 3000, f1: 500, d: 0.3, g: 0.6 }, { s: 'sine', f: 60, f1: 30, d: 0.6, g: 1.4 }, { n: 'lp', f: 900, d: 0.3, g: 0.8, t: 0.05 }],
  blink: [{ s: 'sine', f: 1800, f1: 200, d: 0.25, g: 0.25 }, { s: 'sine', f: 200, f1: 1600, d: 0.2, g: 0.2, t: 0.08 }],
  stim: [{ s: 'sawtooth', f: 200, f1: 900, d: 0.4, g: 0.12 }, { s: 'sine', f: 60, f1: 60, d: 0.1, g: 0.6, t: 0.0 }, { s: 'sine', f: 60, f1: 60, d: 0.1, g: 0.5, t: 0.18 }],
  shield: [{ s: 'sine', f: 600, f1: 640, d: 0.6, g: 0.12 }, { s: 'sine', f: 903, f1: 960, d: 0.6, g: 0.1 }, { n: 'hp', f: 6000, d: 0.3, g: 0.1 }],
  smoke: [{ n: 'lp', f: 2500, d: 1.4, g: 0.45 }],
  decoy: [{ s: 'square', f: 400, f1: 1200, d: 0.15, g: 0.08 }],
  decoypop: [{ s: 'square', f: 1200, f1: 200, d: 0.2, g: 0.1 }, { n: 'hp', f: 5000, d: 0.1, g: 0.2 }],
  boom: [{ s: 'sine', f: 300, f1: 80, d: 0.2, g: 0.6 }],
  throw: [{ n: 'bpsweep', f: 900, f1: 3000, d: 0.12, g: 0.35 }],
  spawn: [{ s: 'sine', f: 300, f1: 900, d: 0.3, g: 0.12 }, { n: 'hp', f: 4000, d: 0.2, g: 0.08 }],
  click: [{ s: 'square', f: 2400, f1: 2400, d: 0.015, g: 0.05 }],
  hover: [{ s: 'sine', f: 1800, f1: 1800, d: 0.012, g: 0.03 }],
  hookbreak: [{ s: 'square', f: 500, f1: 150, d: 0.15, g: 0.1 }],
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.loops = {};
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolume();
    this.startLoops();
  }

  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = settings.masterVolume;
    this.sfx.gain.value = settings.sfxVolume;
  }

  setListener(pos, fwd) {
    if (!this.ctx) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(pos.x, t); l.positionY.setValueAtTime(pos.y, t); l.positionZ.setValueAtTime(pos.z, t);
      l.forwardX.setValueAtTime(fwd.x, t); l.forwardY.setValueAtTime(fwd.y, t); l.forwardZ.setValueAtTime(fwd.z, t);
      l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
    }
  }

  dest(pos, gain = 1) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = gain;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 4;
      p.rolloffFactor = 1.1;
      p.maxDistance = 200;
      if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(pos[0], pos[1], pos[2]);
      g.connect(p).connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }

  layer(out, L, t0) {
    const ctx = this.ctx;
    const t = t0 + (L.t || 0);
    const jit = L.j ? (Math.random() - 0.5) * L.j : 0;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(L.g, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + L.d);
    env.connect(out);
    if (L.n) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ctx.createBiquadFilter();
      const type = L.n.replace('sweep', '');
      f.type = type === 'bp' ? 'bandpass' : type === 'lp' ? 'lowpass' : 'highpass';
      f.frequency.setValueAtTime(L.f + jit, t);
      if (L.f1) f.frequency.exponentialRampToValueAtTime(L.f1, t + L.d);
      f.Q.value = type === 'bp' ? 1.2 : 0.7;
      src.connect(f).connect(env);
      src.start(t, Math.random() * 1.5);
      src.stop(t + L.d + 0.05);
    } else {
      const o = ctx.createOscillator();
      o.type = L.s;
      o.frequency.setValueAtTime(L.f + jit, t);
      if (L.f1 && L.f1 !== L.f) o.frequency.exponentialRampToValueAtTime(L.f1, t + L.d);
      if (L.beep) {
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = 12;
        lg.gain.value = 0.5;
        lfo.connect(lg).connect(env.gain);
        lfo.start(t); lfo.stop(t + L.d);
      }
      o.connect(env);
      o.start(t);
      o.stop(t + L.d + 0.05);
    }
  }

  play(name, pos, gain = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const recipe = RECIPES[name];
    if (!recipe) return;
    const out = this.dest(pos, gain);
    const t = this.ctx.currentTime;
    for (const L of recipe) this.layer(out, L, t);
  }

  weapon(wid, pos, gain = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const recipe = WEAPON_SOUNDS[wid] || WEAPON_SOUNDS.vx9;
    const out = this.dest(pos, gain * (pos ? 1.6 : 0.85));
    const t = this.ctx.currentTime;
    for (const L of recipe) this.layer(out, L, t);
  }

  startLoops() {
    const ctx = this.ctx;
    const mk = (type, f, q) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = type;
      filt.frequency.value = f;
      filt.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(filt).connect(g).connect(this.sfx);
      src.start();
      return { g, filt };
    };
    this.loops.wind = mk('lowpass', 400, 0.5);
    this.loops.slide = mk('bandpass', 1300, 0.9);
    this.loops.wall = mk('bandpass', 2600, 1.5);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 90;
    const og = ctx.createGain();
    og.gain.value = 0;
    const of = ctx.createBiquadFilter();
    of.type = 'lowpass';
    of.frequency.value = 600;
    o.connect(of).connect(og).connect(this.sfx);
    o.start();
    this.loops.reel = { g: og, o };
  }

  /** Continuous movement audio for the local player. */
  updateLoops(speed, sliding, wallrun, grappling, dt) {
    if (!this.ctx || !this.loops.wind) return;
    const t = this.ctx.currentTime;
    const k = Math.min(1, dt * 8);
    const set = (param, v) => param.setTargetAtTime(v, t, 0.06);
    const wind = Math.max(0, Math.min(1, (speed - 7) / 25));
    set(this.loops.wind.g.gain, wind * wind * 0.55);
    set(this.loops.wind.filt.frequency, 300 + wind * 1800);
    set(this.loops.slide.g.gain, sliding ? 0.18 + Math.min(0.2, speed / 80) : 0);
    set(this.loops.wall.g.gain, wallrun ? 0.12 : 0);
    set(this.loops.reel.g.gain, grappling ? 0.05 : 0);
    if (grappling) set(this.loops.reel.o.frequency, 70 + speed * 4);
    void k;
  }
}

export const audio = new AudioEngine();
