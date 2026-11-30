// Procedurally generated detail textures (no image assets needed).
import * as THREE from 'three';

const cache = new Map();

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function noise(ctx, size, r, amount, alpha = 0.08) {
  for (let i = 0; i < amount; i++) {
    const v = Math.floor(r() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = 1 + r() * 3;
    ctx.fillRect(r() * size, r() * size, s, s);
  }
}

const painters = {
  concrete(ctx, s, r) {
    ctx.fillStyle = '#c8c8c8'; ctx.fillRect(0, 0, s, s);
    noise(ctx, s, r, 5000, 0.07);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; ctx.beginPath(); ctx.arc(r() * s, r() * s, 10 + r() * 40, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, s - 2, s - 2);
    ctx.beginPath(); ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2); ctx.stroke();
  },
  asphalt(ctx, s, r) {
    ctx.fillStyle = '#b4b4b4'; ctx.fillRect(0, 0, s, s);
    noise(ctx, s, r, 9000, 0.1);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); let x = r() * s, y = r() * s; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; ctx.lineTo(x, y); } ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, s, s);
  },
  panel(ctx, s, r) {
    ctx.fillStyle = '#bdbdbd'; ctx.fillRect(0, 0, s, s);
    noise(ctx, s, r, 2500, 0.05);
    const n = 4, cs = s / n;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      const v = 175 + Math.floor(r() * 50);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x * cs + 3, y * cs + 3, cs - 6, cs - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x * cs + 3, y * cs + 3, cs - 6, 2);
      if (r() < 0.3) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x * cs + cs / 2 - 8, y * cs + cs / 2 - 2, 16, 4); }
    }
  },
  hull(ctx, s, r) {
    ctx.fillStyle = '#d0d0d0'; ctx.fillRect(0, 0, s, s);
    noise(ctx, s, r, 1500, 0.04);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath(); ctx.moveTo(s * 0.5, 0); ctx.lineTo(s * 0.5, s * 0.4); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(s, s * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, s * 0.75); ctx.lineTo(s * 0.3, s * 0.75); ctx.stroke();
    for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(10 + r() * (s - 20), 10 + r() * (s - 20), 2.5, 0, 7); ctx.fill(); }
  },
  metal(ctx, s, r) {
    ctx.fillStyle = '#b8b8b8'; ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) { const v = 150 + Math.floor(r() * 90); ctx.fillStyle = `rgba(${v},${v},${v},0.35)`; ctx.fillRect(0, y, s, 1); }
    noise(ctx, s, r, 800, 0.08);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (const [x, y] of [[8, 8], [s - 8, 8], [8, s - 8], [s - 8, s - 8]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
  },
  grate(ctx, s) {
    ctx.fillStyle = '#9a9a9a'; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#2a2a2a';
    const n = 16, cs = s / n;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) ctx.fillRect(x * cs + 2, y * cs + 2, cs - 4, cs - 4);
  },
  stripes(ctx, s, r) {
    ctx.fillStyle = '#c0c0c0'; ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 16, s);
    }
    noise(ctx, s, r, 2500, 0.08);
    for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(90,40,10,${0.08 + r() * 0.12})`; ctx.beginPath(); ctx.arc(r() * s, r() * s, 6 + r() * 20, 0, 7); ctx.fill(); }
  },
  rock(ctx, s, r) {
    ctx.fillStyle = '#a0a0a0'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) { const v = 100 + Math.floor(r() * 120); ctx.fillStyle = `rgba(${v},${v},${v},0.35)`; ctx.beginPath(); ctx.arc(r() * s, r() * s, 6 + r() * 30, 0, 7); ctx.fill(); }
    noise(ctx, s, r, 4000, 0.1);
  },
  windows(ctx, s, r) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s);
    const cols = 8, rows = 16;
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
      if (r() < 0.62) continue;
      const v = r();
      ctx.fillStyle = v < 0.82 ? `rgba(255,${170 + Math.floor(r() * 60)},${90 + Math.floor(r() * 60)},${0.25 + r() * 0.5})` : v < 0.92 ? 'rgba(80,220,255,0.6)' : 'rgba(255,80,220,0.6)';
      ctx.fillRect(x * (s / cols) + 5, y * (s / rows) + 4, s / cols - 10, s / rows - 8);
    }
  },
  soft(ctx, s) {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  },
  flash(ctx, s) {
    ctx.translate(s / 2, s / 2);
    for (let i = 0; i < 7; i++) {
      ctx.rotate((Math.PI * 2) / 7);
      const g = ctx.createLinearGradient(0, 0, s / 2, 0);
      g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(s / 2, 0); ctx.lineTo(0, 6); ctx.fill();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s / 4);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s / 4, 0, 7); ctx.fill();
  },
  decal(ctx, s) {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.25, 'rgba(10,10,10,0.8)'); g.addColorStop(0.5, 'rgba(30,30,30,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  },
};

export function texture(kind, { repeat = true, srgb = true, size = 256 } = {}) {
  const key = kind + size;
  if (cache.has(key)) return cache.get(key);
  const [c, ctx] = canvas(size);
  (painters[kind] || painters.concrete)(ctx, size, rng(kind.length * 9173 + size));
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  cache.set(key, t);
  return t;
}

/** Canvas sprite texture with text (name tags). */
export function textTexture(text, color = '#ffffff', sub = '') {
  const [c, ctx] = canvas(256);
  c.height = 64;
  ctx.font = '600 28px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  const w = Math.min(250, ctx.measureText(text).width + 20);
  ctx.fillRect(128 - w / 2, sub ? 18 : 12, w, 36);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, sub ? 46 : 40);
  if (sub) { ctx.font = '500 14px "Chakra Petch", sans-serif'; ctx.fillStyle = '#ffc83b'; ctx.fillText(sub, 128, 14); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
