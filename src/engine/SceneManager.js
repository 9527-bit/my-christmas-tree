/**
 * Three.js Scene, Camera, Lighting, Environment IBL & UnrealBloom Post-Processing
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CONFIG, THEMES } from '../config.js';
import { damp } from '../utils/math.js';

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(THEMES.champagne.fog, 0.0115);

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov,
      window.innerWidth / window.innerHeight,
      0.1,
      500
    );
    this.baseCameraZ = this.#computeBaseZ();
    this.camera.position.set(0, 2.2, this.baseCameraZ);

    // Performance: disable unnecessary shadowMap on glowing particle scene
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    // Environment reflection map (PMREM)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Primary rotatable group holding tree ornaments, ribbon, star, dust & photos
    this.mainGroup = new THREE.Group();
    this.mainGroup.position.y = CONFIG.tree.yOffset;
    this.scene.add(this.mainGroup);

    // Capture true 3D scene draw calls before post-processing composer passes overwrite renderer.info
    this.sceneDrawCalls = 0;
    this.scene.onAfterRender = () => {
      this.sceneDrawCalls = this.renderer.info.render.calls;
    };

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

  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.baseCameraZ = this.#computeBaseZ();
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(w, h);
  }

  update(dt, state, audioEnergy, elapsedTime) {
    // Smooth zoom target with portrait/landscape adaptation
    const targetZ = THREE.MathUtils.clamp(
      this.baseCameraZ + state.cameraZoomOffset,
      CONFIG.camera.minZ,
      CONFIG.camera.maxZ
    );
    this.camera.position.z = damp(this.camera.position.z, targetZ, 7, dt);

    // Subtle breathing on inner core light & audio-reactive bloom
    // In FOCUS mode, gently calm bloom threshold & strength so inspected photos stay crisp without glare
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
