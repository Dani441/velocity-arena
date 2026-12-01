// First-person weapon + arms rendered in their own scene so they never clip into walls.
import * as THREE from 'three';
import { buildWeapon, disposeWeapon } from './weaponModels.js';
import { texture } from './textures.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.01, 20);
    this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight(0xe6ecff, 0x40405a, 2.6));
    this.key = new THREE.DirectionalLight(0xffffff, 2.4);
    const rim = new THREE.DirectionalLight(0x88ccff, 1.4);
    rim.position.set(-1.5, 0.5, -1);
    this.scene.add(rim);
    this.key.position.set(1, 2, 1);
    this.scene.add(this.key);
    this.fill = new THREE.PointLight(0xffaa66, 0, 3);
    this.camera.add(this.fill);
    this.fill.position.set(0.1, 0.0, -0.6);

    this.root = new THREE.Group();
    this.camera.add(this.root);
    this.holder = new THREE.Group();
    this.root.add(this.holder);

    const sleeve = new THREE.MeshStandardMaterial({ color: 0x2a2c36, roughness: 0.75, metalness: 0.2 });
    this.sleeveMat = new THREE.MeshStandardMaterial({ color: 0x22e0ff, roughness: 0.5, metalness: 0.3, emissive: 0x22e0ff, emissiveIntensity: 0.25 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x1d1f27, roughness: 0.8, metalness: 0.1 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    const mk = (mat, s, p, r = [0, 0, 0]) => { const m = new THREE.Mesh(box, mat); m.scale.set(...s); m.position.set(...p); m.rotation.set(...r); return m; };
    // right arm (moves with the weapon)
    this.rightArm = new THREE.Group();
    this.rightArm.add(mk(glove, [0.055, 0.065, 0.09], [0, -0.06, 0.035]));
    this.rightArm.add(mk(sleeve, [0.07, 0.075, 0.34], [0.03, -0.2, 0.16], [1.0, 0.05, 0]));
    this.rightArm.add(mk(this.sleeveMat, [0.074, 0.079, 0.04], [0.03, -0.12, 0.08], [1.0, 0.05, 0]));
    // left arm with wrist grapple launcher
    this.leftArm = new THREE.Group();
    this.leftHand = mk(glove, [0.06, 0.06, 0.1], [0, 0, 0]);
    this.leftArm.add(this.leftHand);
    this.leftArm.add(mk(sleeve, [0.07, 0.075, 0.36], [-0.05, -0.14, 0.14], [0.95, -0.3, 0]));
    const launcherMat = new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.4, metalness: 0.8 });
    this.launcher = mk(launcherMat, [0.05, 0.05, 0.12], [0, 0.045, 0.1]);
    this.leftArm.add(this.launcher);
    this.launchLight = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0xb6ff3b, toneMapped: false }));
    this.launchLight.scale.set(0.052, 0.01, 0.04);
    this.launchLight.position.set(0, 0.072, 0.1);
    this.leftArm.add(this.launchLight);
    this.root.add(this.leftArm);

    const flashMat = new THREE.SpriteMaterial({ map: texture('flash', { repeat: false }), color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    this.flash = new THREE.Sprite(flashMat);
    this.flash.visible = false;
    this.flashT = 0;

    this.weapon = null;
    this.cache = new Map();
    this.t = 0;
    this.bob = 0;
    this.recoil = { z: 0, rx: 0, vz: 0, vrx: 0 };
    this.sway = { x: 0, y: 0 };
    this.pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    this.dip = 0; this.dipV = 0;
    this.inspectT = 0;
    this.meleeT = 0;
    this.meleeDur = 0.3;
    this.switchT = 1;
    this.visible = true;
  }

  setColor(hex) { this.sleeveMat.color.setHex(hex); this.sleeveMat.emissive.setHex(hex); }

  setWeapon(id, skin) {
    const key = id + ':' + skin;
    if (this.weapon && this.weapon.userData.key === key) return;
    if (this.weapon) this.holder.remove(this.weapon);
    let w = this.cache.get(key);
    if (!w) {
      w = buildWeapon(id, skin);
      w.userData.key = key;
      w.add(this.rightArm);
      this.cache.set(key, w);
      if (this.cache.size > 12) {
        const [k0, w0] = this.cache.entries().next().value;
        if (w0 !== w) { this.cache.delete(k0); disposeWeapon(w0); }
      }
    }
    w.add(this.rightArm);
    w.add(this.flash);
    this.flash.position.copy(w.userData.muzzle).add(new THREE.Vector3(0, 0, -0.04));
    this.holder.add(w);
    this.weapon = w;
    this.switchT = 0;
    this.inspectT = 0;
  }

  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  fire(kick = 1, color = 0xffd9a0) {
    this.recoil.vz += 0.9 * kick;
    this.recoil.vrx += 2.2 * kick;
    if (!this.weapon.userData.melee) {
      this.flash.visible = true;
      this.flash.material.color.setHex(color);
      this.flash.material.rotation = Math.random() * 6;
      this.flash.scale.setScalar(0.12 + Math.random() * 0.08 + kick * 0.05);
      this.flashT = 0.045;
      this.fill.intensity = 3;
      this.fill.color.setHex(color);
    }
    this.inspectT = 0;
  }

  melee(dur = 0.3) { this.meleeT = dur; this.meleeDur = dur; this.inspectT = 0; }
  inspect() { if (this.inspectT <= 0) this.inspectT = 2.6; }
  land(v) { this.dipV -= Math.min(2.5, v * 0.12); }

  /** c: {dt, speed, onGround, sliding, wall, ads, reload, switchFrac, sprint, look:[dx,dy], grapple, charge, adsY} */
  update(c) {
    const dt = c.dt;
    this.t += dt;
    if (!this.weapon) return;
    const ud = this.weapon.userData;
    // recoil spring
    const r = this.recoil;
    // springs: semi-implicit Euler in small substeps so low frame rates stay stable
    const n = Math.ceil(dt / (1 / 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      r.vz += (-r.z * 160 - r.vz * 16) * h; r.z += r.vz * h;
      r.vrx += (-r.rx * 140 - r.vrx * 14) * h; r.rx += r.vrx * h;
      this.dipV += (-this.dip * 120 - this.dipV * 14) * h; this.dip += this.dipV * h;
    }
    // bob
    const moving = c.onGround && !c.sliding ? Math.min(1, c.speed / 9) : 0;
    this.bob += dt * (6 + c.speed * 0.9) * (moving > 0.05 ? 1 : 0);
    const ads = c.ads;
    const bobAmt = moving * (1 - ads * 0.85);
    const bx = Math.sin(this.bob) * 0.014 * bobAmt, by = -Math.abs(Math.cos(this.bob)) * 0.012 * bobAmt;
    // sway
    this.sway.x = damp(this.sway.x, Math.max(-0.05, Math.min(0.05, -c.look[0] * 0.0009)), 10, dt);
    this.sway.y = damp(this.sway.y, Math.max(-0.05, Math.min(0.05, c.look[1] * 0.0009)), 10, dt);

    // pose targets
    const P = { x: 0.19, y: -0.19, z: -0.38, rx: 0, ry: 0, rz: 0 };
    if (ud.melee) { P.x = 0.2; P.y = -0.2; P.z = -0.3; P.rx = 0.25; P.rz = -0.2; }
    if (ud.dual) { P.x = 0.2; P.y = -0.19; P.z = -0.36; P.rx = 0.15; P.rz = -0.08; }
    if (c.sprint && !ud.melee) { P.x = 0.1; P.y = -0.22; P.rx = -0.25; P.ry = 0.65; P.rz = 0.35; }
    if (c.sliding) { P.rz += 0.35; P.y -= 0.02; }
    if (c.wall) { P.rz += c.wall * 0.25; }
    if (!c.onGround && !c.wall) { P.y += Math.max(-0.03, Math.min(0.03, -c.vy * 0.003)); }
    // ads
    P.x += (-(ud.adsX || 0) - P.x) * ads;
    P.y += (ud.adsY - P.y) * ads;
    P.z += (-0.3 - P.z) * ads; // held a little further out so the sights sit just under the crosshair
    P.rx *= 1 - ads; P.ry *= 1 - ads; P.rz *= 1 - ads;
    // reload
    if (c.reload >= 0) {
      const f = c.reload;
      const k = Math.sin(Math.min(1, f) * Math.PI);
      P.rx -= 0.55 * k; P.rz += 0.5 * k; P.y -= 0.05 * k;
      if (ud.mag) {
        const drop = f < 0.25 ? f / 0.25 : f < 0.6 ? 1 : f < 0.85 ? 1 - (f - 0.6) / 0.25 : 0;
        ud.mag.position.copy(ud.magBase).add(new THREE.Vector3(0, -0.25 * drop, 0.05 * drop));
        ud.mag.visible = !(f > 0.3 && f < 0.55);
      }
    } else if (ud.mag) { ud.mag.position.copy(ud.magBase); ud.mag.visible = true; }
    // inspect
    if (this.inspectT > 0) {
      this.inspectT -= dt;
      const f = 1 - this.inspectT / 2.6;
      const k = Math.sin(f * Math.PI);
      P.ry -= 1.1 * k; P.rz += 0.4 * Math.sin(f * Math.PI * 2); P.x -= 0.08 * k; P.y += 0.04 * k; P.rx += 0.2 * k;
    }
    // melee
    if (this.meleeT > 0) {
      this.meleeT -= dt;
      const f = 1 - this.meleeT / this.meleeDur;
      const k = Math.sin(f * Math.PI);
      if (ud.dual) { P.x -= 0.06 * k; P.ry += 0.35 * k; P.rz -= 0.45 * k; P.z -= 0.1 * k; P.rx -= 0.15 * k; }
      else if (ud.melee) { P.x -= 0.22 * Math.sin(f * Math.PI * 0.9); P.ry += 0.9 * k; P.rz -= 1.0 * k; P.z -= 0.12 * k; P.rx -= 0.3 * k; }
      else { P.y -= 0.12 * k; P.rx -= 0.5 * k; }
    }
    // switch: come up from below
    this.switchT = Math.min(1, c.switchFrac);
    const sw = 1 - this.switchT;
    P.y -= 0.35 * sw * sw; P.rx -= 0.8 * sw * sw;
    // charge shake
    const shake = c.charge > 0 ? c.charge * 0.004 : 0;

    const k = 14;
    for (const key of Object.keys(P)) this.pose[key] = damp(this.pose[key], P[key], key === 'y' && this.switchT < 1 ? 30 : k, dt);
    const hd = this.holder;
    hd.position.set(this.pose.x + bx + this.sway.x + (Math.random() - 0.5) * shake, this.pose.y + by + this.sway.y + this.dip * 0.02 + (Math.random() - 0.5) * shake, this.pose.z + r.z * 0.05);
    hd.rotation.set(this.pose.rx + r.rx * 0.05 + this.sway.y * 1.5, this.pose.ry + this.sway.x * 2, this.pose.rz);

    // left arm: supports the weapon, or reaches forward to fire the grapple
    const la = this.leftArm;
    la.visible = !ud.dual; // the Grapple Knife has its own gun in the left hand
    const gr = c.grapple;
    const support = !ud.melee && !c.sprint;
    const target = gr
      ? { x: -0.14, y: -0.12, z: -0.42, rx: 0.15, ry: 0.05 }
      : support
        ? { x: hd.position.x - 0.06, y: hd.position.y - 0.02, z: hd.position.z - 0.22, rx: hd.rotation.x, ry: 0.3 }
        : { x: -0.22, y: -0.34, z: -0.2, rx: 0.4, ry: 0.3 };
    la.position.set(damp(la.position.x, target.x, 16, dt), damp(la.position.y, target.y, 16, dt), damp(la.position.z, target.z, 16, dt));
    la.rotation.x = damp(la.rotation.x, target.rx, 16, dt);
    la.rotation.y = damp(la.rotation.y, target.ry, 16, dt);
    this.launchLight.material.color.setHex(c.grappleReady ? 0xb6ff3b : 0xff3b4d);

    // flash
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; }
    this.fill.intensity = damp(this.fill.intensity, 0, 30, dt);
    if (ud.mats.accent && c.charge > 0) ud.mats.accent.emissiveIntensity = 1.6 + c.charge * 5;
    else if (ud.mats.accent) ud.mats.accent.emissiveIntensity = 1.6;
  }

  render(renderer) {
    if (!this.visible || !this.weapon) return;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
