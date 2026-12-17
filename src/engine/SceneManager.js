/**
 * Three.js Scene, Camera, Scenic Lighting Ratios, Environment IBL,
 * Selective Post-Processing Bloom & Adaptive DPR Governor
 */

import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, RoomEnvironment } from 'three-addons';
import { CONFIG, SCENIC_PRESETS, THEMES, normalizeScenicId } from '../config.js';
import { damp } from '../utils/math.js';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorTmp = new THREE.Color();

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(THEMES.aurora.fog, 0.0115);

    this.currentThemeId = CONFIG.defaults.theme;
    this.currentScenicId = CONFIG.defaults.scenicStyle;
    this.customParticleColorA = new THREE.Color(CONFIG.defaults.particleColorA);
    this.vignetteStrength = SCENIC_PRESETS[this.currentScenicId].lighting.vignette;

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
    this.renderer.toneMappingExposure = SCENIC_PRESETS[this.currentScenicId].lighting.exposure;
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

    // Capture true 3D scene draw calls before post-processing composer passes overwrite renderer.info
    this.sceneDrawCalls = 0;
    this.scene.onAfterRender = () => {
      this.sceneDrawCalls = this.renderer.info.render.calls;
    };

    this.onDprScaleChange = null;
    this.#setupLights();
    this.#setupPostProcessing();
    this.applyScenicPreset(this.currentScenicId, true);
    this.applyTheme(this.currentThemeId);
  }

  #computeBaseZ() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.78) return CONFIG.camera.portraitZ;
    if (aspect < 1.1) return 56;
    return CONFIG.camera.desktopZ;
  }

  #setupLights() {
    const L = SCENIC_PRESETS[this.currentScenicId].lighting;

    this.ambientLight = new THREE.AmbientLight(0xffffff, L.ambient);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffeec8, 0x081322, L.hemi);
    this.scene.add(this.hemiLight);

    this.innerLight = new THREE.PointLight(THEMES.champagne.innerLight, L.innerIntensity, L.innerDistance, 1.6);
    this.innerLight.position.set(0, 2.8, 0);
    this.mainGroup.add(this.innerLight);

    this.spotPrimary = new THREE.SpotLight(
      THEMES.champagne.spotPrimary,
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
      THEMES.champagne.spotSecondary,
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
    const L = SCENIC_PRESETS[this.currentScenicId].lighting;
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

  applyScenicPreset(scenicId, immediate = false) {
    const id = normalizeScenicId(scenicId);
    const preset = SCENIC_PRESETS[id] ?? SCENIC_PRESETS.nebula;
    this.currentScenicId = preset.id;
    const L = preset.lighting;
    this.vignetteStrength = L.vignette;
    document.documentElement.style.setProperty('--stage-vignette', String(L.vignette));

    if (immediate) {
      this.renderer.toneMappingExposure = L.exposure;
      this.ambientLight.intensity = L.ambient;
      this.hemiLight.intensity = L.hemi;
      this.fillLight.intensity = L.fill;
      this.innerLight.distance = L.innerDistance;
      this.spotPrimary.intensity = L.spotPrimaryIntensity;
      this.spotPrimary.position.set(...L.spotPrimaryPos);
      this.spotPrimary.angle = L.spotPrimaryAngle;
      this.spotPrimary.penumbra = L.spotPrimaryPenumbra;
      this.spotSecondary.intensity = L.spotSecondaryIntensity;
      this.spotSecondary.position.set(...L.spotSecondaryPos);
      this.bloomPass.threshold = L.bloomThreshold;
      this.bloomPass.radius = L.bloomRadius;
    }

    this.#syncLightColors();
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
    const L = (SCENIC_PRESETS[this.currentScenicId] ?? SCENIC_PRESETS.nebula).lighting;

    this.scene.fog.color.setHex(theme.fog);
    this.hemiLight.groundColor.setHex(theme.fog);
    this.hemiLight.color.setHex(this.currentScenicId === 'nebula' ? 0xd8ebff : 0xffeec8);

    if (this.currentScenicId === 'nebula') {
      _colorTmp.copy(this.customParticleColorA).lerp(new THREE.Color(theme.innerLight), 0.32);
      this.innerLight.color.copy(_colorTmp);
    } else if (L.innerColorOverride != null) {
      _colorTmp.setHex(L.innerColorOverride).lerp(new THREE.Color(theme.innerLight), 0.28);
      this.innerLight.color.copy(_colorTmp);
    } else {
      this.innerLight.color.setHex(theme.innerLight);
    }

    if (L.spotPrimaryColorOverride != null) {
      _colorTmp.setHex(L.spotPrimaryColorOverride).lerp(new THREE.Color(theme.spotPrimary), 0.25);
      this.spotPrimary.color.copy(_colorTmp);
    } else {
      this.spotPrimary.color.setHex(theme.spotPrimary);
    }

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

    // Smoothly transition scenic lighting rig & exposure across the 4 Creative Tree Worlds
    const preset = SCENIC_PRESETS[this.currentScenicId] ?? SCENIC_PRESETS.nebula;
    const L = preset.lighting;
    const lightRate = 3.6;

    this.renderer.toneMappingExposure = damp(this.renderer.toneMappingExposure, L.exposure, lightRate, dt);
    this.ambientLight.intensity = damp(this.ambientLight.intensity, L.ambient, lightRate, dt);
    this.hemiLight.intensity = damp(this.hemiLight.intensity, L.hemi, lightRate, dt);
    this.fillLight.intensity = damp(this.fillLight.intensity, L.fill, lightRate, dt);
    this.innerLight.distance = damp(this.innerLight.distance, L.innerDistance, lightRate, dt);

    this.spotPrimary.intensity = damp(this.spotPrimary.intensity, L.spotPrimaryIntensity, lightRate, dt);
    this.spotPrimary.angle = damp(this.spotPrimary.angle, L.spotPrimaryAngle, lightRate, dt);
    this.spotPrimary.penumbra = damp(this.spotPrimary.penumbra, L.spotPrimaryPenumbra, lightRate, dt);
    _vec3A.set(L.spotPrimaryPos[0], L.spotPrimaryPos[1], L.spotPrimaryPos[2]);
    this.spotPrimary.position.lerp(_vec3A, 1 - Math.exp(-lightRate * dt));

    this.spotSecondary.intensity = damp(this.spotSecondary.intensity, L.spotSecondaryIntensity, lightRate, dt);
    _vec3B.set(L.spotSecondaryPos[0], L.spotSecondaryPos[1], L.spotSecondaryPos[2]);
    this.spotSecondary.position.lerp(_vec3B, 1 - Math.exp(-lightRate * dt));

    // Gentle candle breath vs hearth warmth + controlled audio reactivity (no harsh glare!)
    const isFocus = state.mode === 'FOCUS';
    const audioBoost = Math.min(1.15, audioEnergy * state.settings.audioReactivity);
    const breath = L.candleFlicker
      ? Math.sin(elapsedTime * 2.3) * 0.16 + Math.sin(elapsedTime * 5.7 + 1.1) * 0.07
      : Math.sin(elapsedTime * 1.9) * 0.24;

    this.innerLight.intensity = L.innerIntensity + breath + audioBoost * L.audioInnerGain;

    const targetBloomStrength = isFocus
      ? state.settings.bloomStrength * 0.45 + audioBoost * 0.1
      : state.settings.bloomStrength + audioBoost * L.audioBloomGain;
    const targetBloomThreshold = isFocus ? Math.max(0.94, L.bloomThreshold) : L.bloomThreshold;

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
