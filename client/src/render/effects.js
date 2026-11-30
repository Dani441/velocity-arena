// Pooled visual effects: particles, tracers, beams, decals, explosions, ropes,
// projectiles, smoke and kill effects.
import * as THREE from 'three';
import { texture } from './textures.js';
import { KILL_FX } from '../../../shared/progression.js';

const MAX_P = 4000;
const tmpV = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Effects {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    // ---------- particles
    const g = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_P * 3);
    this.pCol = new Float32Array(MAX_P * 3);
    this.pSize = new Float32Array(MAX_P);
    this.pAlpha = new Float32Array(MAX_P);
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.pAlpha, 1));
    const pm = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture('soft', { repeat: false }) }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); if (vA <= 0.0) discard; gl_FragColor = vec4(vC * t.rgb, t.a * vA); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, pm);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.parts = [];
    this.free = [];
    for (let i = MAX_P - 1; i >= 0; i--) this.free.push(i);

    // smoke particles (normal blending)
    const sg = new THREE.BufferGeometry();
    this.sPos = new Float32Array(600 * 3);
    this.sSize = new Float32Array(600);
    this.sAlpha = new Float32Array(600);
    this.sCol = new Float32Array(600 * 3).fill(0.75);
    sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    sg.setAttribute('size', new THREE.BufferAttribute(this.sSize, 1));
    sg.setAttribute('alpha', new THREE.BufferAttribute(this.sAlpha, 1));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sCol, 3));
    const sm = pm.clone();
    sm.blending = THREE.NormalBlending;
    sm.uniforms.map.value = pm.uniforms.map.value;
    this.smokePts = new THREE.Points(sg, sm);
    this.smokePts.frustumCulled = false;
    this.smokePts.renderOrder = 5;
    scene.add(this.smokePts);
    this.smokeParts = [];
    this.sFree = [];
    for (let i = 599; i >= 0; i--) this.sFree.push(i);

    // ---------- cubes (voxel / debris)
    this.cubeMax = 400;
    this.cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), this.cubeMax);
    this.cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cubes.count = 0;
    this.cubes.frustumCulled = false;
    scene.add(this.cubes);
    this.cubeList = [];

    // ---------- tracers & beams
    this.tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    this.tracerGeo.rotateX(Math.PI / 2);
    this.tracers = [];
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.tracers.push({ m, t: 0, life: 0 });
    }
    this.tracerIdx = 0;

    // ---------- decals
    const dg = new THREE.PlaneGeometry(0.16, 0.16);
    const dm = new THREE.MeshBasicMaterial({ map: texture('decal', { repeat: false }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.decals = [];
    for (let i = 0; i < 150; i++) { const d = new THREE.Mesh(dg, dm); d.visible = false; scene.add(d); this.decals.push(d); }
    this.decalIdx = 0;

    // ---------- flashes (spheres) & lights
    this.flashes = [];
    this.sphereGeo = new THREE.SphereGeometry(1, 16, 12);
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40);
    this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa55, 0, 20, 2); scene.add(l); this.lights.push({ l, t: 0, life: 1, i0: 0 }); }
    this.lightIdx = 0;

    // ---------- ropes, projectiles, smoke clouds
    this.ropes = new Map();
    this.projMeshes = new Map();
    this.clouds = new Map();
    this.projGeo = {
      rocket: new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8).rotateX(Math.PI / 2),
      grenade: new THREE.SphereGeometry(0.11, 10, 8),
      bolt: new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6).rotateX(Math.PI / 2),
      knife: new THREE.BoxGeometry(0.03, 0.04, 0.3),
      hook: new THREE.ConeGeometry(0.08, 0.25, 6).rotateX(-Math.PI / 2),
      smoke: new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8),
    };
    this.projMat = {
      rocket: new THREE.MeshStandardMaterial({ color: 0x555a60, metalness: 0.7, roughness: 0.4, emissive: 0xff5a1f, emissiveIntensity: 0.4 }),
      grenade: new THREE.MeshStandardMaterial({ color: 0x3a4a2a, emissive: 0xff3b4d, emissiveIntensity: 1.2 }),
      bolt: new THREE.MeshStandardMaterial({ color: 0xff3b4d, emissive: 0xff3b4d, emissiveIntensity: 2 }),
      knife: new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.2 }),
      hook: new THREE.MeshStandardMaterial({ color: 0xff2b5a, emissive: 0xff2b5a, emissiveIntensity: 2 }),
      smoke: new THREE.MeshStandardMaterial({ color: 0x999999 }),
    };
    this.ropeMat = new THREE.MeshBasicMaterial({ color: 0xb6ff3b, toneMapped: false });
    this.tetherMat = new THREE.MeshBasicMaterial({ color: 0xff2b5a, toneMapped: false });
    this.hookMesh = (mat) => { const m = new THREE.Mesh(this.projGeo.hook, mat); return m; };
    this.shake = 0;
  }

  // ------------------------------------------------------------------ particles
  particle(pos, vel, color, size, life, gravity = 0, drag = 0) {
    const i = this.free.pop();
    if (i === undefined) return;
    const c = new THREE.Color(color);
    this.parts.push({ i, p: [pos[0], pos[1], pos[2]], v: [vel[0], vel[1], vel[2]], c, size, life, t: 0, g: gravity, drag });
  }

  burst(pos, color, n, speed, size = 0.15, life = 0.5, gravity = 6, spread = 1) {
    for (let k = 0; k < n; k++) {
      const v = [(Math.random() - 0.5) * 2 * spread, Math.random() * 2 - 0.5, (Math.random() - 0.5) * 2 * spread];
      const l = Math.hypot(...v) || 1;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particle(pos, [v[0] / l * s, v[1] / l * s, v[2] / l * s], color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.8), gravity, 1.5);
    }
  }

  smokePuff(pos, n = 1, size = 3, life = 2, spread = 0.5, rise = 0.6, gray = 0.7) {
    for (let k = 0; k < n; k++) {
      const i = this.sFree.pop();
      if (i === undefined) return;
      this.sCol[i * 3] = this.sCol[i * 3 + 1] = this.sCol[i * 3 + 2] = gray;
      this.smokeParts.push({ i, p: [pos[0] + (Math.random() - 0.5) * spread, pos[1] + (Math.random() - 0.5) * spread, pos[2] + (Math.random() - 0.5) * spread], v: [(Math.random() - 0.5) * 0.6, rise * Math.random(), (Math.random() - 0.5) * 0.6], size: size * (0.7 + Math.random() * 0.6), life: life * (0.7 + Math.random() * 0.6), t: 0, a: 0.55 });
    }
  }

  cube(pos, vel, color, size, life) {
    if (this.cubeList.length >= this.cubeMax) this.cubeList.shift();
    this.cubeList.push({ p: pos.slice(), v: vel.slice(), c: new THREE.Color(color), s: size, life, t: 0, rot: [Math.random() * 6, Math.random() * 6, Math.random() * 6], rv: [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12] });
  }

  // ------------------------------------------------------------------ shots
  tracer(from, to, color, width = 0.012, life = 0.09) {
    const tr = this.tracers[this.tracerIdx++ % this.tracers.length];
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    if (len < 0.1) return;
    tr.m.position.copy(a).add(b).multiplyScalar(0.5);
    tr.m.lookAt(b);
    tr.m.scale.set(width, width, len);
    tr.m.material.color.setHex(color);
    tr.m.material.opacity = 1;
    tr.m.visible = true;
    tr.t = 0;
    tr.life = life;
    tr.w = width;
  }

  beam(from, to, color, width = 0.06, life = 0.25) {
    this.tracer(from, to, color, width, life);
    this.tracer(from, to, 0xffffff, width * 0.35, life * 0.8);
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const n = Math.min(40, Math.floor(a.distanceTo(b) / 1.5));
    for (let i = 0; i < n; i++) {
      tmpV.lerpVectors(a, b, Math.random());
      this.particle([tmpV.x, tmpV.y, tmpV.z], [(Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2], color, 0.12, 0.35, 0, 1);
    }
  }

  impact(pos, normal, color = 0xffd27a, decal = true) {
    const n = normal || [0, 1, 0];
    for (let k = 0; k < 7; k++) {
      const v = [n[0] * 4 + (Math.random() - 0.5) * 6, n[1] * 4 + (Math.random() - 0.3) * 5, n[2] * 4 + (Math.random() - 0.5) * 6];
      this.particle(pos, v, color, 0.06, 0.25 + Math.random() * 0.2, 14, 2);
    }
    this.smokePuff(pos, 1, 0.6, 0.6, 0.1, 0.4, 0.6);
    if (decal && normal) {
      const d = this.decals[this.decalIdx++ % this.decals.length];
      d.position.set(pos[0] + n[0] * 0.012, pos[1] + n[1] * 0.012, pos[2] + n[2] * 0.012);
      d.lookAt(d.position.x + n[0], d.position.y + n[1], d.position.z + n[2]);
      d.rotateZ(Math.random() * 6);
      d.scale.setScalar(0.7 + Math.random() * 0.6);
      d.visible = true;
    }
  }

  bloodHit(pos, head) {
    this.burst(pos, head ? 0xff4060 : 0xffa060, head ? 14 : 7, head ? 6 : 4, 0.09, 0.3, 10);
  }

  flash(pos, color, radius, life, ring = false) {
    const m = new THREE.Mesh(ring ? this.ringGeo : this.sphereGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.position.set(...pos);
    if (ring) m.rotation.x = -Math.PI / 2;
    this.scene.add(m);
    this.flashes.push({ m, t: 0, life, r: radius, ring });
  }

  light(pos, color, intensity, life, dist = 20) {
    const L = this.lights[this.lightIdx++ % this.lights.length];
    L.l.position.set(...pos);
    L.l.color.setHex(color);
    L.l.distance = dist;
    L.i0 = intensity;
    L.l.intensity = intensity;
    L.t = 0;
    L.life = life;
  }

  explosion(pos, radius, kind, camPos) {
    const big = kind === 'rocket' || kind === 'grenade' || kind === 'bolt';
    const col = kind === 'blast' ? 0x7ad8ff : 0xff8a3d;
    this.flash(pos, kind === 'blast' ? 0x9be8ff : 0xffd08a, radius * 0.9, 0.28);
    this.flash([pos[0], pos[1] + 0.1, pos[2]], col, radius * 1.6, 0.45, true);
    this.light(pos, col, big ? 60 : 30, 0.35, radius * 6);
    this.burst(pos, 0xffc060, big ? 40 : 20, radius * 4, 0.25, 0.6, 8);
    this.burst(pos, 0xff5a1f, big ? 30 : 10, radius * 2.5, 0.35, 0.5, 2);
    for (let k = 0; k < (big ? 10 : 4); k++) this.cube(pos, [(Math.random() - 0.5) * 14, Math.random() * 10, (Math.random() - 0.5) * 14], 0x2a2a2a, 0.08 + Math.random() * 0.1, 1.2);
    this.smokePuff(pos, big ? 10 : 5, radius * 1.1, 2.4, radius * 0.6, 1.2, 0.35);
    if (camPos) {
      const d = camPos.distanceTo(tmpV.set(...pos));
      this.shake = Math.max(this.shake, Math.max(0, 1 - d / (radius * 8)) * (big ? 1 : 0.6));
    }
  }

  killEffect(pos, fx) {
    const def = KILL_FX[fx] || KILL_FX.sparks;
    const c = [pos[0], pos[1] + 1, pos[2]];
    switch (fx) {
      case 'voxel': case 'glitch':
        for (let k = 0; k < 40; k++) this.cube(c, [(Math.random() - 0.5) * 8, Math.random() * 8, (Math.random() - 0.5) * 8], fx === 'glitch' ? (Math.random() < 0.5 ? 0x9cff3b : 0xff2bd6) : def.color, 0.08 + Math.random() * 0.14, 1.6);
        this.flash(c, def.color, 1.2, 0.2);
        break;
      case 'neon':
        this.flash(c, def.color, 2.5, 0.4, true);
        this.flash(c, 0xffffff, 0.8, 0.15);
        this.burst(c, def.color, 60, 9, 0.18, 0.7, 0);
        break;
      case 'inferno':
        for (let k = 0; k < 60; k++) this.particle([c[0] + (Math.random() - 0.5) * 0.6, pos[1] + Math.random() * 1.8, c[2] + (Math.random() - 0.5) * 0.6], [(Math.random() - 0.5), 2 + Math.random() * 4, (Math.random() - 0.5)], Math.random() < 0.5 ? 0xff5a1f : 0xffc060, 0.35, 0.9, -2, 1);
        this.smokePuff(c, 4, 1.4, 1.6, 0.6, 1.5, 0.25);
        break;
      case 'void':
        this.flash(c, 0x7a3cff, 2.2, 0.5);
        for (let k = 0; k < 60; k++) { const a = Math.random() * 6.28, r = 2.5; this.particle([c[0] + Math.cos(a) * r, c[1] + (Math.random() - 0.5) * 2, c[2] + Math.sin(a) * r], [-Math.cos(a) * 5, 0, -Math.sin(a) * 5], 0x7a3cff, 0.2, 0.5, 0, 0); }
        break;
      case 'gold':
        for (let k = 0; k < 30; k++) this.cube(c, [(Math.random() - 0.5) * 6, 3 + Math.random() * 6, (Math.random() - 0.5) * 6], 0xffd700, 0.1, 1.8);
        this.burst(c, 0xffe680, 40, 7, 0.15, 0.8, 4);
        break;
      default:
        this.burst(c, def.color, 45, 8, 0.14, 0.6, 10);
        this.flash(c, 0xffe0a0, 1, 0.15);
    }
  }

  blink(from, to) {
    this.tracer(from.map((v, i) => (i === 1 ? v + 1 : v)), to.map((v, i) => (i === 1 ? v + 1 : v)), 0x9be8ff, 0.25, 0.35);
    this.burst([from[0], from[1] + 1, from[2]], 0x9be8ff, 20, 3, 0.15, 0.4, 0);
    this.burst([to[0], to[1] + 1, to[2]], 0x9be8ff, 20, 3, 0.15, 0.4, 0);
  }

  // ------------------------------------------------------------------ persistent things
  rope(key, from, to, tether) {
    let r = this.ropes.get(key);
    if (!r) {
      const mat = tether ? this.tetherMat : this.ropeMat;
      const line = new THREE.Mesh(this.tracerGeo, mat);
      line.frustumCulled = false;
      const hook = this.hookMesh(tether ? this.projMat.hook : new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 1, roughness: 0.3, emissive: 0xb6ff3b, emissiveIntensity: 0.6 }));
      this.scene.add(line, hook);
      r = { line, hook };
      this.ropes.set(key, r);
    }
    r.seen = true;
    const a = tmpV.set(...from);
    const b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    r.line.position.copy(a).add(b).multiplyScalar(0.5);
    r.line.lookAt(b);
    r.line.scale.set(0.018, 0.018, Math.max(0.01, len));
    r.hook.position.copy(b);
    r.hook.lookAt(b.clone().add(b.clone().sub(a)));
  }

  projectile(id, kind, pos, vel) {
    let m = this.projMeshes.get(id);
    if (!m) {
      m = new THREE.Mesh(this.projGeo[kind] || this.projGeo.grenade, this.projMat[kind] || this.projMat.grenade);
      this.scene.add(m);
      this.projMeshes.set(id, m);
      m.userData.kind = kind;
    }
    m.userData.seen = true;
    m.position.set(...pos);
    const sp = Math.hypot(...vel);
    if (sp > 0.5) m.lookAt(pos[0] + vel[0], pos[1] + vel[1], pos[2] + vel[2]);
    if (kind === 'rocket' && sp > 1) {
      this.particle(pos, [-vel[0] * 0.05, -vel[1] * 0.05, -vel[2] * 0.05], 0xffa040, 0.3, 0.15, 0, 3);
      if (Math.random() < 0.6) this.smokePuff(pos, 1, 0.9, 1.0, 0.1, 0.3, 0.55);
    } else if (kind === 'grenade' && Math.random() < 0.3) this.particle(pos, [0, 0.5, 0], 0xff3b4d, 0.12, 0.2, 0, 1);
    else if (kind === 'bolt') this.particle(pos, [0, 0, 0], 0xff3b4d, 0.1, 0.15, 0, 0);
  }

  smoke(id, pos, remaining) {
    let c = this.clouds.get(id);
    if (!c) { c = { t: 0 }; this.clouds.set(id, c); }
    c.seen = true;
    c.t += 1;
    if (remaining > 1 && c.t % 2 === 0) this.smokePuff([pos[0], pos[1] + 1, pos[2]], 3, 5.5, 3.0, 5, 0.25, 0.72);
  }

  beginFrame() {
    for (const r of this.ropes.values()) r.seen = false;
    for (const m of this.projMeshes.values()) m.userData.seen = false;
    for (const c of this.clouds.values()) c.seen = false;
  }

  endFrame() {
    for (const [k, r] of this.ropes) if (!r.seen) { this.scene.remove(r.line, r.hook); this.ropes.delete(k); }
    for (const [k, m] of this.projMeshes) if (!m.userData.seen) { this.scene.remove(m); this.projMeshes.delete(k); }
    for (const [k, c] of this.clouds) if (!c.seen) this.clouds.delete(k);
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    const pos = this.pPos, col = this.pCol, size = this.pSize, alpha = this.pAlpha;
    const alive = [];
    for (const p of this.parts) {
      p.t += dt;
      if (p.t >= p.life) { alpha[p.i] = 0; this.free.push(p.i); continue; }
      p.v[1] -= p.g * dt;
      const dr = Math.exp(-p.drag * dt);
      p.v[0] *= dr; p.v[1] *= dr; p.v[2] *= dr;
      p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
      const f = 1 - p.t / p.life;
      pos[p.i * 3] = p.p[0]; pos[p.i * 3 + 1] = p.p[1]; pos[p.i * 3 + 2] = p.p[2];
      col[p.i * 3] = p.c.r; col[p.i * 3 + 1] = p.c.g; col[p.i * 3 + 2] = p.c.b;
      size[p.i] = p.size;
      alpha[p.i] = f;
      alive.push(p);
    }
    this.parts = alive;
    const ga = this.points.geometry.attributes;
    ga.position.needsUpdate = ga.color.needsUpdate = ga.size.needsUpdate = ga.alpha.needsUpdate = true;

    const sAlive = [];
    for (const p of this.smokeParts) {
      p.t += dt;
      if (p.t >= p.life) { this.sAlpha[p.i] = 0; this.sFree.push(p.i); continue; }
      p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
      const f = p.t / p.life;
      this.sPos[p.i * 3] = p.p[0]; this.sPos[p.i * 3 + 1] = p.p[1]; this.sPos[p.i * 3 + 2] = p.p[2];
      this.sSize[p.i] = p.size * (0.6 + f * 0.8);
      this.sAlpha[p.i] = p.a * Math.min(1, f * 6) * (1 - f);
      sAlive.push(p);
    }
    this.smokeParts = sAlive;
    const sa = this.smokePts.geometry.attributes;
    sa.position.needsUpdate = sa.size.needsUpdate = sa.alpha.needsUpdate = sa.color.needsUpdate = true;

    // cubes
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pv = new THREE.Vector3();
    this.cubeList = this.cubeList.filter((c) => (c.t += dt) < c.life);
    let n = 0;
    for (const c of this.cubeList) {
      c.v[1] -= 16 * dt;
      c.p[0] += c.v[0] * dt; c.p[1] += c.v[1] * dt; c.p[2] += c.v[2] * dt;
      if (this.world && c.v[1] < 0 && this.world.query(c.p[0] - 0.05, c.p[1] - 0.05, c.p[2] - 0.05, c.p[0] + 0.05, c.p[1] + 0.05, c.p[2] + 0.05).length) { c.v[1] *= -0.4; c.v[0] *= 0.6; c.v[2] *= 0.6; c.p[1] += 0.06; }
      c.rot[0] += c.rv[0] * dt; c.rot[1] += c.rv[1] * dt;
      const k = c.s * Math.min(1, (c.life - c.t) * 3);
      m4.compose(pv.set(...c.p), q.setFromEuler(e.set(...c.rot)), s.set(k, k, k));
      this.cubes.setMatrixAt(n, m4);
      this.cubes.setColorAt(n, c.c);
      n++;
    }
    this.cubes.count = n;
    this.cubes.instanceMatrix.needsUpdate = true;
    if (this.cubes.instanceColor) this.cubes.instanceColor.needsUpdate = true;

    for (const tr of this.tracers) {
      if (!tr.m.visible) continue;
      tr.t += dt;
      const f = 1 - tr.t / tr.life;
      if (f <= 0) { tr.m.visible = false; continue; }
      tr.m.material.opacity = f;
      tr.m.scale.x = tr.m.scale.y = tr.w * (0.5 + f * 0.5);
    }
    this.flashes = this.flashes.filter((fl) => {
      fl.t += dt;
      const f = fl.t / fl.life;
      if (f >= 1) { this.scene.remove(fl.m); fl.m.material.dispose(); return false; }
      const sc = fl.r * (fl.ring ? 0.3 + f * 1.2 : 0.4 + f * 0.8);
      fl.m.scale.setScalar(sc);
      fl.m.material.opacity = 1 - f;
      return true;
    });
    for (const L of this.lights) {
      if (L.l.intensity <= 0) continue;
      L.t += dt;
      L.l.intensity = Math.max(0, L.i0 * (1 - L.t / L.life));
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }
}
