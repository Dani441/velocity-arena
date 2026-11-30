// Builds the visual scene for a map: merged box geometry per material,
// sky, fog, lights, jump-pad beams and ambient weather.
import * as THREE from 'three';
import { texture } from './textures.js';

const TEX_FOR = {
  ground: 'asphalt', concrete: 'concrete', dark: 'concrete', trim: 'panel', metal: 'metal', panel: 'panel', car: 'metal',
  wall: 'concrete', grate: 'grate', tank: 'metal', beam: 'metal', crate: 'stripes', crateB: 'stripes', crateC: 'stripes',
  plate: 'hull', hull: 'hull', rock: 'rock',
};
const TILE = { ground: 6, concrete: 5, dark: 6, wall: 6, plate: 4, hull: 3, crate: 2.6, crateB: 2.6, crateC: 2.6, grate: 2, rock: 8 };

function boxGeometry(boxes, flatCaps = false) {
  const pos = [], nor = [], uv = [], idx = [];
  let v = 0;
  const face = (corners, n, us, vs, tile) => {
    for (const c of corners) {
      pos.push(c[0], c[1], c[2]);
      nor.push(n[0], n[1], n[2]);
      if (flatCaps && n[1] !== 0) uv.push(0.002, 0.002);
      else uv.push(c[us] / tile, c[vs] / tile);
    }
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    v += 4;
  };
  for (const { min: a, max: b, tile = 4 } of boxes) {
    face([[b[0], a[1], b[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]]], [1, 0, 0], 2, 1, tile);
    face([[a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]]], [-1, 0, 0], 2, 1, tile);
    face([[a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]]], [0, 1, 0], 0, 2, tile);
    face([[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]], [0, -1, 0], 0, 2, tile);
    face([[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]], [0, 0, 1], 0, 1, tile);
    face([[b[0], a[1], a[2]], [a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], b[1], a[2]]], [0, 0, -1], 0, 1, tile);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function makeMaterial(theme, mat) {
  const def = theme.mats[mat] || [0x808080, 0.8, 0.1];
  const [color, rough = 0.8, metal = 0.1, emissive, ei, extra] = def;
  if (emissive !== undefined && rough === 0 && metal === 0) {
    // pure emissive light strips
    return new THREE.MeshBasicMaterial({ color: new THREE.Color(emissive).multiplyScalar(ei || 1), toneMapped: false, fog: true });
  }
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const tk = TEX_FOR[mat];
  if (tk) m.map = texture(tk);
  if (emissive !== undefined) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei || 1; }
  if (extra === 'windows') {
    m.map = null;
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveMap = texture('windows');
    m.emissiveIntensity = ei || 0.8;
    m.userData.flatCaps = true;
  }
  return m;
}

export function buildWorld(map, quality) {
  const group = new THREE.Group();
  const theme = map.theme;
  const byMat = new Map();
  const add = (list, solid) => {
    for (const b of list) {
      if (b.mat === 'invisible') continue;
      const key = b.mat + (solid ? '' : '_d');
      if (!byMat.has(key)) byMat.set(key, { mat: b.mat, solid, boxes: [] });
      byMat.get(key).boxes.push({ min: b.min, max: b.max, tile: (theme.tiles && theme.tiles[b.mat]) || TILE[b.mat] || 4 });
    }
  };
  add(map.boxes, true);
  add(map.decor, false);
  const materials = {};
  const animated = [];
  for (const { mat, solid, boxes } of byMat.values()) {
    if (!materials[mat]) materials[mat] = makeMaterial(theme, mat);
    const mesh = new THREE.Mesh(boxGeometry(boxes, !!materials[mat].userData.flatCaps), materials[mat]);
    const emissiveOnly = materials[mat].isMeshBasicMaterial;
    mesh.castShadow = solid && !emissiveOnly && quality === 'high';
    mesh.receiveShadow = !emissiveOnly && quality === 'high';
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    if (mat === 'anchor') animated.push({ kind: 'pulse', mat: materials[mat] });
  }

  // Jump pad beams
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x00ffa3, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const p of map.jumpPads) {
    const w = p.max[0] - p.min[0], d = p.max[2] - p.min[2];
    const h = Math.min(14, p.vel[1] * 0.4);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.45, Math.min(w, d) * 0.5, h, 20, 1, true), beamMat);
    beam.position.set((p.min[0] + p.max[0]) / 2, p.min[1] + h / 2, (p.min[2] + p.max[2]) / 2);
    group.add(beam);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.42, 0.06, 6, 24), new THREE.MeshBasicMaterial({ color: 0x7affd0, toneMapped: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(beam.position.x, p.min[1] + 0.3, beam.position.z);
    group.add(ring);
    animated.push({ kind: 'ring', mesh: ring, base: p.min[1] + 0.3, h, phase: Math.random() * 3 });
  }

  // Sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(theme.skyTop) }, bottom: { value: new THREE.Color(theme.skyBottom) }, horizon: { value: new THREE.Color(theme.horizon) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 horizon; varying vec3 vP;
        void main(){ float h = vP.y; vec3 c = mix(bottom, top, smoothstep(-0.05, 0.6, h));
          c += horizon * 0.55 * exp(-abs(h - 0.02) * 9.0); gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  group.add(sky);

  if (theme.stars) {
    const n = 1500, pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(Math.random() * 0.95);
      pts[i * 3] = Math.sin(v) * Math.cos(u) * 800; pts[i * 3 + 1] = Math.cos(v) * 800; pts[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 800;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
    group.add(stars);
  }

  if (map.id === 'neon') {
    // distant skyline silhouettes with lit windows
    const winTex = texture('windows').clone();
    winTex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b0a16, roughness: 0.9, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.9 });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const n = 90;
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.05;
      const r = 110 + Math.random() * 120;
      const w = 12 + Math.random() * 20, h = 60 + Math.random() * 150;
      m4.compose(new THREE.Vector3(Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a), new THREE.Vector3(w, h, w));
      inst.setMatrixAt(i, m4);
    }
    winTex.repeat.set(2, 6);
    group.add(inst);
  }

  if (theme.clouds) {
    const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: true });
    const cg = new THREE.SphereGeometry(1, 12, 8);
    for (let i = 0; i < 40; i++) {
      const c = new THREE.Mesh(cg, cm);
      const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 200;
      c.position.set(Math.cos(a) * r, -30 - Math.random() * 40, Math.sin(a) * r);
      c.scale.set(20 + Math.random() * 30, 4 + Math.random() * 5, 15 + Math.random() * 25);
      group.add(c);
    }
  }

  // Lights
  const hemi = new THREE.HemisphereLight(theme.ambient, 0x101018, theme.ambientIntensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(theme.sun, theme.sunIntensity);
  const sd = new THREE.Vector3(...theme.sunDir).normalize();
  sun.userData.dir = sd;
  if (quality === 'high') {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.near = 1; c.far = 300;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  group.add(sun);
  group.add(sun.target);
  const maxLights = quality === 'low' ? 4 : 10;
  for (const l of map.lights.slice(0, maxLights)) {
    const pl = new THREE.PointLight(l.color, l.intensity, l.dist, 1.6);
    pl.position.set(...l.pos);
    group.add(pl);
  }

  // Weather
  let weather = null;
  if (theme.rain || theme.dust) {
    const n = theme.rain ? 2500 : 700;
    const g = new THREE.BufferGeometry();
    const arr = new Float32Array(n * (theme.rain ? 6 : 3));
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const obj = theme.rain
      ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb8ff, transparent: true, opacity: 0.35 }))
      : new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.08, transparent: true, opacity: 0.6 }));
    obj.frustumCulled = false;
    const seeds = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { seeds[i * 3] = Math.random() * 80 - 40; seeds[i * 3 + 1] = Math.random() * 40; seeds[i * 3 + 2] = Math.random() * 80 - 40; }
    group.add(obj);
    weather = { obj, arr, seeds, n, rain: !!theme.rain };
  }

  let t = 0;
  return {
    group, sun, materials,
    update(dt, camPos) {
      t += dt;
      for (const a of animated) {
        if (a.kind === 'pulse') a.mat.emissiveIntensity = 1.2 + Math.sin(t * 3) * 0.5;
        else if (a.kind === 'ring') {
          const f = ((t * 0.8 + a.phase) % 1);
          a.mesh.position.y = a.base + f * a.h * 0.8;
          a.mesh.material.opacity = 1 - f;
          a.mesh.material.transparent = true;
        }
      }
      sky.position.copy(camPos);
      sun.position.set(camPos.x + sun.userData.dir.x * 120, camPos.y + sun.userData.dir.y * 120, camPos.z + sun.userData.dir.z * 120);
      sun.target.position.copy(camPos);
      if (weather) {
        const { arr, seeds, n, rain } = weather;
        for (let i = 0; i < n; i++) {
          const fall = rain ? 26 : 0.6;
          const y = ((seeds[i * 3 + 1] - t * fall) % 40 + 40) % 40;
          const x = camPos.x + ((seeds[i * 3] + (rain ? 0 : Math.sin(t * 0.3 + i) * 2) - camPos.x) % 80 + 120) % 80 - 40;
          const z = camPos.z + ((seeds[i * 3 + 2] - camPos.z) % 80 + 120) % 80 - 40;
          const yy = camPos.y - 15 + y;
          if (rain) { arr[i * 6] = x; arr[i * 6 + 1] = yy; arr[i * 6 + 2] = z; arr[i * 6 + 3] = x + 0.05; arr[i * 6 + 4] = yy + 0.7; arr[i * 6 + 5] = z; }
          else { arr[i * 3] = x; arr[i * 3 + 1] = yy; arr[i * 3 + 2] = z; }
        }
        weather.obj.geometry.attributes.position.needsUpdate = true;
      }
    },
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      Object.values(materials).forEach((m) => m.dispose());
    },
  };
}
