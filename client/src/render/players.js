// Third-person player avatars with procedural animation (run, slide, wall-run, air, climb).
import * as THREE from 'three';
import { buildWeapon } from './weaponModels.js';
import { textTexture } from './textures.js';
import { COLORS } from '../../../shared/progression.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export const F = { ALIVE: 1, GROUND: 2, CROUCH: 4, SLIDE: 8, WALL: 16, GFLY: 32, GATT: 64, PROT: 128, ADS: 256, RELOAD: 512, SHIELD: 1024, BOOST: 2048, CLIMB: 4096, MANTLE: 8192, CHARGE: 16384 };

export class PlayerModel {
  constructor(info, shadows) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.shadows = shadows;
    const color = (COLORS[info.c?.color] || COLORS.cyan).hex;
    this.suit = new THREE.MeshStandardMaterial({ color: 0x23252f, roughness: 0.7, metalness: 0.3 });
    this.armor = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.5, emissive: color, emissiveIntensity: 0.12 });
    this.visor = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 2.2, roughness: 0.2 });
    const part = (mat, s, p, parent = this.body) => {
      const m = new THREE.Mesh(box, mat);
      m.scale.set(...s);
      m.position.set(...p);
      m.castShadow = shadows;
      parent.add(m);
      return m;
    };
    // hips pivot at y=0.95
    this.hips = new THREE.Group(); this.hips.position.y = 0.95; this.body.add(this.hips);
    this.torso = new THREE.Group(); this.hips.add(this.torso);
    part(this.suit, [0.5, 0.6, 0.28], [0, 0.32, 0], this.torso);
    part(this.armor, [0.52, 0.32, 0.31], [0, 0.45, 0], this.torso);
    part(this.armor, [0.36, 0.16, 0.12], [0, 0.4, 0.18], this.torso); // backpack
    this.headPivot = new THREE.Group(); this.headPivot.position.y = 0.66; this.torso.add(this.headPivot);
    part(this.suit, [0.3, 0.3, 0.3], [0, 0.17, 0], this.headPivot);
    part(this.visor, [0.26, 0.08, 0.04], [0, 0.2, -0.155], this.headPivot);
    part(this.armor, [0.32, 0.06, 0.32], [0, 0.33, 0], this.headPivot);
    const limb = (x, y, parent, len, w, mat) => {
      const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g);
      part(mat, [w, len, w], [0, -len / 2, 0], g);
      return g;
    };
    this.armL = limb(-0.33, 0.56, this.torso, 0.62, 0.13, this.suit);
    this.armR = limb(0.33, 0.56, this.torso, 0.62, 0.13, this.suit);
    this.legL = limb(-0.13, 0, this.hips, 0.5, 0.17, this.suit);
    this.legR = limb(0.13, 0, this.hips, 0.5, 0.17, this.suit);
    this.shinL = limb(0, -0.5, this.legL, 0.47, 0.15, this.armor);
    this.shinR = limb(0, -0.5, this.legR, 0.47, 0.15, this.armor);
    this.gunHolder = new THREE.Group();
    this.gunHolder.position.set(0.18, 0.38, -0.3);
    this.torso.add(this.gunHolder);
    this.weaponId = null;
    this.skin = info.c?.skin || 'default';

    this.tagSprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: true, transparent: true }));
    this.tagSprite.scale.set(2.2, 0.55, 1);
    this.tagSprite.position.y = 2.35;
    this.root.add(this.tagSprite);
    this.setInfo(info);

    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12), new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.shield.position.y = 0.95;
    this.shield.visible = false;
    this.root.add(this.shield);
    this.phase = 0;
    this.lean = 0;
    this.roll = 0;
  }

  setInfo(info) {
    this.info = info;
    const color = (COLORS[info.c?.color] || COLORS.cyan).hex;
    this.armor.color.setHex(color); this.armor.emissive.setHex(color); this.visor.emissive.setHex(color);
    if (this.tagSprite.material.map) this.tagSprite.material.map.dispose();
    this.tagSprite.material.map = textTexture(info.n || '?', '#ffffff', info.ti && info.ti !== 'Rookie' ? info.ti : '');
    this.tagSprite.material.needsUpdate = true;
    if (info.c?.skin && info.c.skin !== this.skin) { this.skin = info.c.skin; this.weaponId = null; }
  }

  setWeapon(id) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    this.gunHolder.clear();
    const w = buildWeapon(id, this.skin, { shadows: this.shadows });
    w.scale.setScalar(1.15);
    this.gunHolder.add(w);
    this.gun = w;
  }

  /** s: interpolated state {pos, yaw, pitch, flags, vel, wall, height} */
  update(s, dt, camPos) {
    const f = s.flags;
    this.root.position.set(s.pos[0], s.pos[1], s.pos[2]);
    this.root.rotation.y = s.yaw;
    const speed = Math.hypot(s.vel[0], s.vel[2]);
    const ground = (f & F.GROUND) !== 0;
    const slide = (f & F.SLIDE) !== 0;
    const crouch = (f & F.CROUCH) !== 0;
    const wall = (f & F.WALL) !== 0;
    const climb = (f & F.CLIMB) !== 0;
    // local-space velocity for direction of running
    const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
    const fwdV = -(s.vel[0] * sy + s.vel[2] * cy);
    const dir = fwdV >= -0.5 ? 1 : -1;
    if (ground && !slide) this.phase += dt * speed * 1.25 * dir;
    const run = ground && !slide ? Math.min(1, speed / 7) : 0;
    const sw = Math.sin(this.phase);
    let legL = sw * 0.9 * run, legR = -sw * 0.9 * run, shinL = -Math.max(0, -Math.cos(this.phase)) * 1.1 * run, shinR = -Math.max(0, Math.cos(this.phase)) * 1.1 * run;
    let hipY = 0.95 - Math.abs(Math.cos(this.phase)) * 0.05 * run, lean = run * 0.15, armSwing = sw * 0.6 * run;
    if (!ground && !wall) { legL = 0.55; legR = -0.25; shinL = -0.9; shinR = -0.4; hipY = 0.95; lean = 0.05; armSwing = 0; }
    if (crouch && !slide) { hipY = 0.62; legL += 0.9; legR += 0.9; shinL -= 1.5; shinR -= 1.5; lean = 0.3; }
    if (slide) { hipY = 0.45; legL = 1.0; legR = 0.75; shinL = -0.15; shinR = -0.5; lean = -0.5; armSwing = 0; }
    if (climb) { legL = 0.6 + sw * 0.4; legR = 0.6 - sw * 0.4; shinL = shinR = -0.6; this.phase += dt * 10; lean = -0.1; }
    if (wall) { this.phase += dt * speed * 1.2; legL = Math.sin(this.phase) * 1.0; legR = -Math.sin(this.phase) * 1.0; shinL = shinR = -0.6; }
    const wallSide = wall ? (s.wallLocal || 0) : 0;
    this.lean = damp(this.lean, lean, 12, dt);
    this.roll = damp(this.roll, wallSide * 0.5 + (slide ? 0 : 0), 10, dt);
    this.hips.position.y = damp(this.hips.position.y, hipY, 14, dt);
    this.hips.rotation.x = -this.lean;
    this.body.rotation.z = this.roll;
    this.legL.rotation.x = damp(this.legL.rotation.x, legL, 18, dt);
    this.legR.rotation.x = damp(this.legR.rotation.x, legR, 18, dt);
    this.shinL.rotation.x = damp(this.shinL.rotation.x, shinL, 18, dt);
    this.shinR.rotation.x = damp(this.shinR.rotation.x, shinR, 18, dt);
    // arms hold the weapon and follow pitch
    const pitch = s.pitch + this.lean;
    this.torso.rotation.x = 0;
    this.headPivot.rotation.x = Math.max(-0.8, Math.min(0.8, s.pitch));
    this.gunHolder.rotation.x = pitch;
    this.armR.rotation.x = 1.45 + pitch * 0.9 + armSwing * 0.2;
    this.armL.rotation.x = 1.3 + pitch * 0.9 - armSwing * 0.2;
    this.armL.rotation.z = -0.5;
    if ((f & F.GATT) || (f & F.GFLY)) { this.armL.rotation.x = 2.6 + pitch; this.armL.rotation.z = -0.1; }
    if (climb) { this.armL.rotation.x = 2.9; this.armR.rotation.x = 2.9; }
    // effects
    const prot = (f & F.PROT) !== 0;
    this.armor.emissiveIntensity = (f & F.BOOST) ? 0.8 + Math.sin(performance.now() / 60) * 0.3 : prot ? 0.5 + Math.sin(performance.now() / 90) * 0.4 : 0.12;
    this.shield.visible = (f & F.SHIELD) !== 0;
    // name tag fades with distance
    const d = camPos.distanceTo(this.root.position);
    this.tagSprite.visible = d < 70;
    this.tagSprite.material.opacity = Math.max(0, Math.min(1, (70 - d) / 20));
    this.tagSprite.position.y = (crouch || slide ? 1.6 : 2.25);
  }

  dispose() {
    this.root.traverse((o) => { if (o.material && o.material.map) o.material.map.dispose(); });
    this.suit.dispose(); this.armor.dispose(); this.visor.dispose();
  }
}
