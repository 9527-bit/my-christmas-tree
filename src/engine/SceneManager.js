/**
 * Three.js Scene, Camera, Particle Stage Lighting, Environment IBL,
 * Selective Post-Processing Bloom & Adaptive DPR Governor
 */

import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, RoomEnvironment } from 'three-addons';
import { CONFIG, PARTICLE_STAGE_PROFILE, THEMES } from '../config.js';
import { damp } from '../utils/math.js';

const _colorTmp = new THREE.Color();

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(THEMES.aurora.fog, 0.011);

    this.currentThemeId = CONFIG.defaults.theme;
    this.customParticleColorA = new THREE.Color(CONFIG.defaults.particleColorA);

    const L = PARTICLE_STAGE_PROFILE.lighting;
    document.documentElement.style.setProperty('--stage-vignette', String(L.vignette));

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
    this.renderer.toneMappingExposure = L.exposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.045);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.mainGroup = new THREE.Group();
    this.mainGroup.position.y = CONFIG.tree.yOffset;
    this.scene.add(this.mainGroup);

    this.sceneDrawCalls = 0;
    this.scene.onAfterRender = () => {
      this.sceneDrawCalls = this.renderer.info.render.calls;
    };

    this.onDprScaleChange = null;
    this.#setupLights();
    this.#setupPostProcessing();
    this.applyTheme(this.currentThemeId);
  }

  #computeBaseZ() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.78) return CONFIG.camera.portraitZ;
    if (aspect < 1.1) return 56;
    return CONFIG.camera.desktopZ;
  }

  #setupLights() {
    const L = PARTICLE_STAGE_PROFILE.lighting;

    this.ambientLight = new THREE.AmbientLight(0xffffff, L.ambient);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xd8ebff, 0x081322, L.hemi);
    this.scene.add(this.hemiLight);

    this.innerLight = new THREE.PointLight(THEMES.aurora.innerLight, L.innerIntensity, L.innerDistance, 1.6);
    this.innerLight.position.set(0, 2.8, 0);
    this.mainGroup.add(this.innerLight);

    this.spotPrimary = new THREE.SpotLight(
      THEMES.aurora.spotPrimary,
      L.spotPrimaryIntensity,
      150,
      L.spotPrimaryAngle,
      L.spotPrimaryPenumbra,
      1.5
    );
    this.spotPrimary.position.set(...L.spotPrimaryPos);
    this.spotPrimary.target.position.set(0, CONFIG.tree.yOffset + 1.5, 0);
    this.scene.add(this.spotPrimary, this.spotPrimary.target);

    this.spotSecondary = new THREE.SpotLight(
      THEMES.aurora.spotSecondary,
      L.spotSecondaryIntensity,
      150,
      0.62,
      0.75,
      1.5
    );
    this.spotSecondary.position.set(...L.spotSecondaryPos);
    this.spotSecondary.target.position.set(0, CONFIG.tree.yOffset + 0.5, 0);
    this.scene.add(this.spotSecondary, this.spotSecondary.target);

    this.fillLight = new THREE.DirectionalLight(0xfff1d6, L.fill);
    this.fillLight.position.set(0, 8, 45);
    this.scene.add(this.fillLight);
  }

  #setupPostProcessing() {
    const L = PARTICLE_STAGE_PROFILE.lighting;
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      L.bloomStrength,
      L.bloomRadius,
      L.bloomThreshold
    );
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
  }

  applyTheme(themeId) {
    this.currentThemeId = THEMES[themeId] ? themeId : 'aurora';
    this.#syncLightColors();
  }

  applyParticleColors({ colorA }) {
    if (colorA) {
      this.customParticleColorA.set(colorA);
      this.#syncLightColors();
    }
  }

  #syncLightColors() {
    const theme = THEMES[this.currentThemeId] ?? THEMES.aurora;
    this.scene.fog.color.setHex(theme.fog);
    this.hemiLight.groundColor.setHex(theme.fog);

    _colorTmp.copy(this.customParticleColorA).lerp(new THREE.Color(theme.innerLight), 0.3);
    this.innerLight.color.copy(_colorTmp);
    this.spotPrimary.color.setHex(theme.spotPrimary);
    this.spotSecondary.color.setHex(theme.spotSecondary);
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
    const targetZ = THREE.MathUtils.clamp(
      this.baseCameraZ + state.cameraZoomOffset,
      CONFIG.camera.minZ,
      CONFIG.camera.maxZ
    );
    this.camera.position.z = damp(this.camera.position.z, targetZ, 7, dt);
    this.camera.position.x = damp(this.camera.position.x, state.tiltParallax.x * 1.8, 3.5, dt);
    this.camera.position.y = damp(this.camera.position.y, 2.2 + state.tiltParallax.y * 1.1, 3.5, dt);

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

    const L = PARTICLE_STAGE_PROFILE.lighting;
    const isFocus = state.mode === 'FOCUS';
    const isScatter = state.mode === 'SCATTER';
    const audioBoost = Math.min(1.15, audioEnergy * state.settings.audioReactivity);
    const breath = Math.sin(elapsedTime * 1.9) * 0.24;

    this.innerLight.intensity = L.innerIntensity + breath + audioBoost * L.audioInnerGain;

    const targetBloomStrength = isFocus
      ? state.settings.bloomStrength * 0.45 + audioBoost * 0.1
      : isScatter
        ? state.settings.bloomStrength * 0.82 + audioBoost * 0.18
        : state.settings.bloomStrength + audioBoost * L.audioBloomGain;
    const targetBloomThreshold = isFocus ? Math.max(0.94, L.bloomThreshold) : isScatter ? Math.max(0.86, L.bloomThreshold) : L.bloomThreshold;

    this.bloomPass.strength = damp(this.bloomPass.strength, targetBloomStrength, 6, dt);
    this.bloomPass.threshold = damp(this.bloomPass.threshold, targetBloomThreshold, 5, dt);
    this.bloomPass.radius = damp(this.bloomPass.radius, L.bloomRadius + audioBoost * 0.06, 5, dt);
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
