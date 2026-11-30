// WebGL renderer + bloom post-processing, shared by the menu backdrop and the game.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { settings } from '../settings.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.0;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = null;
    this.camera = null;
    this.composer = null;
    // neutral studio environment so metallic surfaces have something to reflect
    const pmrem = new THREE.PMREMGenerator(this.r);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.applyQuality();
    window.addEventListener('resize', () => this.resize());
  }

  applyQuality() {
    const q = settings.quality;
    const pr = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.25 : 0.85);
    this.r.setPixelRatio(pr);
    this.r.shadowMap.enabled = q === 'high';
    this.bloom = q !== 'low';
    this.resize();
  }

  setScene(scene, camera, theme = {}) {
    this.r.toneMappingExposure = theme.exposure || 1.0;
    this.bloomStrength = theme.bloom ?? 0.5;
    this.scene = scene;
    this.camera = camera;
    scene.environment = this.envTex;
    scene.environmentIntensity = theme.envIntensity ?? 0.35;
    this.composer = null;
    if (this.bloom) {
      const c = new EffectComposer(this.r);
      c.addPass(new RenderPass(scene, camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(this.canvas.clientWidth, this.canvas.clientHeight), this.bloomStrength, 0.45, 0.85);
      c.addPass(this.bloomPass);
      c.addPass(new OutputPass());
      this.composer = c;
    }
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.r.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
    if (this.camera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    if (this.onResize) this.onResize(w / h);
  }

  render(overlay) {
    if (!this.scene) return;
    this.r.autoClear = true;
    if (this.composer) this.composer.render();
    else this.r.render(this.scene, this.camera);
    if (overlay) {
      this.r.autoClear = false;
      overlay(this.r);
      this.r.autoClear = true;
    }
  }
}
