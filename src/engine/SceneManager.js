/**
 * Three.js Scene, Camera, Lighting, Environment IBL, Post-Processing & Adaptive DPR Governor
 */

import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, RoomEnvironment } from 'three-addons';
import { CONFIG, THEMES } from '../config.js';
import { damp } from '../utils/math.js';

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(THEMES.champagne.fog, 0.0115);

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      500
    );
    this.baseCameraZ = this.#computeBaseZ();
    this.camera.position.set(0, 2.2, this.baseCameraZ);

    // Adaptive resolution scaling state (protects low-end mobile & integrated GPUs)
    this.maxDeviceDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dprScale = 1.0;
    this.perfMonitor = { accum: 0, frames: 0, cooldown: 3.0 };

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.maxDeviceDpr * this.dprScale);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.mainGroup = new THREE.Group();
    this.mainGroup.position.y = CONFIG.tree.yOffset;
    this.scene.add(this.mainGroup);

    // Capture true 3D scene draw calls before post-processing composer passes overwrite renderer.info
    this.sceneDrawCalls = 0;
    this.scene.onAfterRender = () => {
      this.sceneDrawCalls = this.renderer.info.render.calls;
    };

    this.onDprScaleChange = null;
    this.#setupLights();
    this.#setupPostProcessing();
  }

  #computeBaseZ() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.78) return CONFIG.camera.portraitZ;
    if (aspect < 1.1) return 56;
    return CONFIG.camera.desktopZ;
  }

  #setupLights() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffeec8, 0x0b1a2e, 0.6);
    this.scene.add(this.hemiLight);

    this.innerLight = new THREE.PointLight(THEMES.champagne.innerLight, 3.2, 26, 1.5);
    this.innerLight.position.set(0, 3.5, 0);
    this.mainGroup.add(this.innerLight);

    this.spotPrimary = new THREE.SpotLight(THEMES.champagne.spotPrimary, 650, 140, 0.55, 0.65, 1.5);
    this.spotPrimary.position.set(28, 38, 36);
    this.scene.add(this.spotPrimary);

    this.spotSecondary = new THREE.SpotLight(THEMES.champagne.spotSecondary, 420, 140, 0.6, 0.7, 1.5);
    this.spotSecondary.position.set(-28, 22, -26);
    this.scene.add(this.spotSecondary);

    this.fillLight = new THREE.DirectionalLight(0xfff1d6, 0.65);
    this.fillLight.position.set(0, 8, 45);
    this.scene.add(this.fillLight);
  }

  #setupPostProcessing() {
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      CONFIG.defaults.bloomStrength,
      0.45,
      0.76
    );
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.champagne;
    this.scene.fog.color.setHex(theme.fog);
    this.innerLight.color.setHex(theme.innerLight);
    this.spotPrimary.color.setHex(theme.spotPrimary);
    this.spotSecondary.color.setHex(theme.spotSecondary);
    this.hemiLight.groundColor.setHex(theme.fog);
  }

  getEffectivePixelRatio() {
    return Math.max(0.85, this.maxDeviceDpr * this.dprScale);
  }

  #applyPixelRatio() {
    const pr = this.getEffectivePixelRatio();
    this.renderer.setPixelRatio(pr);
    this.composer.setPixelRatio?.(pr);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.onDprScaleChange?.(pr);
  }

  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.maxDeviceDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.baseCameraZ = this.#computeBaseZ();
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.#applyPixelRatio();
  }

  update(dt, state, audioEnergy, elapsedTime) {
    // Smooth zoom + subtle mobile gyroscope / pointer parallax
    const targetZ = THREE.MathUtils.clamp(
      this.baseCameraZ + state.cameraZoomOffset,
      CONFIG.camera.minZ,
      CONFIG.camera.maxZ
    );
    this.camera.position.z = damp(this.camera.position.z, targetZ, 7, dt);
    this.camera.position.x = damp(this.camera.position.x, state.tiltParallax.x * 1.8, 3.5, dt);
    this.camera.position.y = damp(this.camera.position.y, 2.2 + state.tiltParallax.y * 1.1, 3.5, dt);

    // Adaptive DPR governor: keeps low-end devices silky smooth without manual tuning
    if (this.perfMonitor.cooldown > 0) {
      this.perfMonitor.cooldown -= dt;
    } else {
      this.perfMonitor.accum += dt;
      this.perfMonitor.frames += 1;
      if (this.perfMonitor.accum >= 2.2) {
        const avgFps = this.perfMonitor.frames / this.perfMonitor.accum;
        if (avgFps < 32 && this.dprScale > 0.65) {
          this.dprScale = Math.max(0.65, this.dprScale - 0.18);
          this.#applyPixelRatio();
          this.perfMonitor.cooldown = 3.0;
        } else if (avgFps > 57 && this.dprScale < 1.0) {
          this.dprScale = Math.min(1.0, this.dprScale + 0.12);
          this.#applyPixelRatio();
          this.perfMonitor.cooldown = 5.0;
        }
        this.perfMonitor.accum = 0;
        this.perfMonitor.frames = 0;
      }
    }

    // Audio-reactive bloom (automatically calmed in FOCUS mode so photos stay razor-sharp)
    const isFocus = state.mode === 'FOCUS';
    const audioBoost = audioEnergy * state.settings.audioReactivity;
    this.innerLight.intensity = 2.8 + Math.sin(elapsedTime * 2.2) * 0.45 + audioBoost * 3.5;

    const targetBloomStrength = isFocus
      ? state.settings.bloomStrength * 0.5 + audioBoost * 0.25
      : state.settings.bloomStrength + audioBoost * 0.72;
    const targetBloomThreshold = isFocus ? 0.92 : 0.76;

    this.bloomPass.strength = damp(this.bloomPass.strength, targetBloomStrength, 6, dt);
    this.bloomPass.threshold = damp(this.bloomPass.threshold, targetBloomThreshold, 6, dt);
    this.bloomPass.radius = 0.42 + audioBoost * 0.16;
  }

  render() {
    this.composer.render();
  }

  getDrawCalls() {
    return this.sceneDrawCalls || this.renderer.info.render.calls;
  }

  dispose() {
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
  }
}
