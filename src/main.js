/**
 * Grand Luxury Tree 3.0 — Main Application Entry & Orchestrator
 */

import * as THREE from 'three';
import {
  CONFIG,
  PARTICLE_COLOR_PRESETS,
  SCENIC_ORDER,
  SCENIC_PRESETS,
  THEMES,
  createInitialState,
  normalizeScenicId,
} from './config.js';
import { initModernWebPolyfills } from './utils/polyfills.js';
import { clampDt, damp, generateTextPositions } from './utils/math.js';
import { exportHolidayPoster } from './utils/image.js';
import { SceneManager } from './engine/SceneManager.js';
import { TreeInstances } from './engine/TreeInstances.js';
import { ShaderEffects } from './engine/ShaderEffects.js';
import { PhotoGallery } from './engine/PhotoGallery.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { GestureSystem } from './systems/GestureSystem.js';
import { GiftService } from './systems/GiftService.js';
import { InteractionController } from './ui/InteractionController.js';
import { ConsoleUI } from './ui/ConsoleUI.js';

initModernWebPolyfills();

const state = createInitialState();
const container = document.getElementById('canvas-container');
const sceneManager = new SceneManager(container);
const treeInstances = new TreeInstances(sceneManager.mainGroup);
const shaderEffects = new ShaderEffects(sceneManager.scene, sceneManager.mainGroup);
const photoGallery = new PhotoGallery(sceneManager.mainGroup);
const audioSystem = new AudioSystem();
const giftService = new GiftService();

// Keep shader point sizes synchronized when adaptive DPR adjusts resolution
sceneManager.onDprScaleChange = (pr) => shaderEffects.setPixelRatio(pr);

const textCache = new Map();
function getSculptBuffers(text) {
  const key = text.trim() || '★';
  if (textCache.has(key)) return textCache.get(key);

  const bundle = {
    tree: generateTextPositions(key, treeInstances.totalCount, {
      maxWidth: 25,
      maxHeight: 13.5,
      depth: 2.0,
    }),
    dust: generateTextPositions(key, CONFIG.counts.dust, {
      maxWidth: 26,
      maxHeight: 14,
      depth: 2.8,
    }),
    nebula: generateTextPositions(key, CONFIG.counts.nebulaCore, {
      maxWidth: 25.5,
      maxHeight: 13.8,
      depth: 2.2,
    }),
  };
  if (textCache.size > 16) {
    textCache.delete(textCache.keys().next().value);
  }
  textCache.set(key, bundle);
  return bundle;
}

function applySculptText(text) {
  const { tree, dust, nebula } = getSculptBuffers(text);
  treeInstances.setTextTargetPositions(tree);
  shaderEffects.setTextTargetPositions(dust, nebula);
}

applySculptText(state.customText);

let firstAudioTriggered = false;
let hasLitUpThisSession = false;
let consoleUI;
let gestureSystem;

const actions = {
  onFirstUserGesture() {
    if (!firstAudioTriggered) {
      firstAudioTriggered = true;
      audioSystem.play();
    }
    if (!hasLitUpThisSession) {
      actions.triggerLightUp(true);
    }
  },

  async triggerLightUp(silent = false) {
    if (!silent) {
      shaderEffects.triggerVortexImpulse(0.95);
    }
    if (hasLitUpThisSession) {
      if (!silent && state.gift.lightsCount) {
        consoleUI.showToast(`圣诞树已点亮 · 全球第 #${state.gift.lightsCount.toLocaleString()} 位点灯人`);
      }
      return;
    }
    hasLitUpThisSession = true;
    const res = await giftService.lightUp();
    if (res?.lights) {
      state.gift.lightsCount = res.lights;
      consoleUI.updateLightUpCount(res.lights);
      if (!silent) {
        consoleUI.showToast(`你是全球第 #${res.lights.toLocaleString()} 位点亮星光的人 ✨`);
      }
    }
  },

  setMode(mode) {
    if (mode === 'NUM_1') applySculptText('1');
    else if (mode === 'NUM_2') applySculptText('2');
    else if (mode === 'NUM_3') applySculptText('3');
    else if (mode === 'TEXT') applySculptText(state.customText);

    state.mode = mode;
    if (mode !== 'FOCUS') state.focusIndex = -1;
    consoleUI.syncModeButtons(mode);
  },

  sculptText(text) {
    const clean = text.trim().slice(0, 12);
    if (!clean) return;
    state.customText = clean;
    applySculptText(clean);
    state.mode = 'TEXT';
    state.focusIndex = -1;
    consoleUI.syncModeButtons('TEXT');
    consoleUI.showToast(`已生成 3D 粒子文字：“${clean}”`);
  },

  focusPhoto(index) {
    const count = photoGallery.getCount();
    if (count === 0) {
      consoleUI.showToast('请先从右上角 + 菜单添加照片');
      return;
    }
    state.focusIndex = ((index % count) + count) % count;
    state.mode = 'FOCUS';
    consoleUI.syncModeButtons('FOCUS');
    const caption = photoGallery.getCaptionAt(state.focusIndex);
    if (caption) {
      consoleUI.showToast(`📷 ${caption}`, 1800);
    }
  },

  focusRandom() {
    const count = photoGallery.getCount();
    if (count === 0) {
      consoleUI.showToast('请先从右上角 + 菜单添加照片');
      return;
    }
    let next = Math.floor(Math.random() * count);
    if (count > 1 && next === state.focusIndex) {
      next = (next + 1) % count;
    }
    actions.focusPhoto(next);
  },

  cyclePhoto(delta) {
    const count = photoGallery.getCount();
    if (count === 0) return;
    const base = state.focusIndex < 0 ? 0 : state.focusIndex + delta;
    actions.focusPhoto(base);
  },

  setScenicStyle(scenicId, { preserveTheme = false, preserveColors = false, silent = false, immediate = false } = {}) {
    const normalizedId = normalizeScenicId(scenicId);
    const preset = SCENIC_PRESETS[normalizedId];
    if (!preset) return;

    state.scenicStyle = preset.id;
    state.settings.bloomStrength = preset.lighting.bloomStrength;
    state.settings.ribbonGlow = preset.shaders.ribbonGlow;
    state.settings.snowDensity = preset.shaders.snowDensity;
    state.settings.audioReactivity = preset.shaders.audioReactivity;

    if (!preserveTheme && THEMES[preset.defaultTheme]) {
      state.theme = preset.defaultTheme;
    }

    if (!preserveColors && !state.particleColors.customLocked && preset.defaultParticleColors) {
      state.particleColors.colorA = preset.defaultParticleColors.colorA;
      state.particleColors.colorB = preset.defaultParticleColors.colorB;
      state.particleColors.rainbow = Boolean(preset.defaultParticleColors.rainbow);
    }

    sceneManager.applyScenicPreset(preset.id, immediate);
    sceneManager.applyTheme(state.theme);
    sceneManager.applyParticleColors(state.particleColors);
    treeInstances.applyScenicPreset(preset.id, immediate);
    treeInstances.applyTheme(state.theme);
    treeInstances.applyParticleColors(state.particleColors);
    shaderEffects.applyScenicPreset(preset.id, immediate);
    shaderEffects.applyTheme(state.theme);
    shaderEffects.applyParticleColors(state.particleColors);
    photoGallery.applyScenicPreset(preset.id);
    photoGallery.applyTheme(state.theme);

    const activeParticles =
      preset.id === 'nebula'
        ? CONFIG.counts.nebulaCore + CONFIG.counts.dust + CONFIG.counts.snow
        : treeInstances.totalCount + CONFIG.counts.fairyLights + CONFIG.counts.dust + CONFIG.counts.snow;
    consoleUI?.setStaticParticleCount(activeParticles);
    consoleUI?.syncScenicButtons(preset.id);
    consoleUI?.syncThemeButtons(state.theme);
    consoleUI?.syncParticleColorControls();
    consoleUI?.syncSlidersFromState();

    if (!silent) {
      consoleUI?.showToast(`${preset.icon} 创意树体：${preset.label}`);
    }
  },

  cycleScenicStyle() {
    const idx = SCENIC_ORDER.indexOf(state.scenicStyle);
    const nextId = SCENIC_ORDER[(idx + 1) % SCENIC_ORDER.length];
    actions.setScenicStyle(nextId);
  },

  setParticleColors({ colorA, colorB, rainbow, lockCustom = true, silent = false, label = '' } = {}) {
    if (typeof colorA === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorA)) {
      state.particleColors.colorA = colorA.toLowerCase();
    }
    if (typeof colorB === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorB)) {
      state.particleColors.colorB = colorB.toLowerCase();
    }
    if (typeof rainbow === 'boolean') {
      state.particleColors.rainbow = rainbow;
    }
    state.particleColors.customLocked = lockCustom;

    sceneManager.applyParticleColors(state.particleColors);
    treeInstances.applyParticleColors(state.particleColors);
    shaderEffects.applyParticleColors(state.particleColors);
    consoleUI?.syncParticleColorControls();

    if (!silent && label) {
      consoleUI?.showToast(`🎨 粒子光色：${label}`);
    }
  },

  applyColorPreset(presetId) {
    const found = PARTICLE_COLOR_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    actions.setParticleColors({
      colorA: found.colorA,
      colorB: found.colorB,
      rainbow: found.rainbow,
      lockCustom: true,
      silent: false,
      label: found.label,
    });
  },

  setTheme(themeId, silent = false) {
    if (!THEMES[themeId]) return;
    state.theme = themeId;
    sceneManager.applyTheme(themeId);
    sceneManager.applyParticleColors(state.particleColors);
    treeInstances.applyTheme(themeId);
    shaderEffects.applyTheme(themeId);
    shaderEffects.applyParticleColors(state.particleColors);
    photoGallery.applyTheme(themeId);
    consoleUI.syncThemeButtons(themeId);
    if (!silent) {
      consoleUI.showToast(`环境天幕配色：${THEMES[themeId].label}`);
    }
  },

  openGiftModal() {
    consoleUI.openGiftModal();
  },

  async createGiftLink({ recipient, sender, message, sculptText, files }) {
    return giftService.createGift({
      recipient,
      sender,
      message,
      sculptText,
      scenicStyle: state.scenicStyle,
      theme: state.theme,
      particleColorA: state.particleColors.colorA,
      particleColorB: state.particleColors.colorB,
      particleRainbow: state.particleColors.rainbow,
      files,
    });
  },

  savePoster() {
    const theme = THEMES[state.theme] ?? THEMES.champagne;
    const gift = state.gift.data;
    const titleText = gift?.recipient ? `MERRY CHRISTMAS, ${gift.recipient.toUpperCase()}` : 'MERRY CHRISTMAS';
    const subtitleText = gift?.message || `3D Starlight Wishes · ${state.customText}`;

    exportHolidayPoster({
      sceneManager,
      titleText,
      subtitleText,
      accentHex: theme.uiAccent,
    });
    consoleUI.showToast('已保存高清圣诞祝福海报 📸');
  },

  toggleGesture() {
    gestureSystem.toggle();
  },

  toggleMusic() {
    firstAudioTriggered = true;
    audioSystem.togglePlay();
  },

  uploadMusic(file) {
    firstAudioTriggered = true;
    audioSystem.loadCustomFile(file);
  },

  addPhotoFiles(files) {
    return photoGallery.addPhotoFiles(files);
  },

  toggleUiHidden(force) {
    state.uiHidden = typeof force === 'boolean' ? force : !state.uiHidden;
    consoleUI.setUiHidden(state.uiHidden);
  },

  toggleConsole() {
    consoleUI.toggleConsole();
  },

  handleEscape() {
    if (consoleUI.isConsoleOpen()) {
      consoleUI.closeConsole();
    } else if (state.mode === 'FOCUS') {
      actions.setMode('TREE');
    } else if (state.uiHidden) {
      actions.toggleUiHidden(false);
    }
  },

  resetDefaults() {
    state.settings.autoSpinSpeed = CONFIG.defaults.autoSpinSpeed;
    state.customText = CONFIG.defaults.customText;
    state.cameraZoomOffset = 0;
    state.particleColors.customLocked = false;
    actions.setScenicStyle(CONFIG.defaults.scenicStyle, { silent: true });
    actions.setMode('TREE');
  },
};

consoleUI = new ConsoleUI({ state, actions });
actions.setScenicStyle(state.scenicStyle, { immediate: true, silent: true });

photoGallery.onCountChange = (count) => consoleUI.updatePhotoCount(count);
audioSystem.onStateChange = (info) => consoleUI.updateMusicState(info);

gestureSystem = new GestureSystem({
  wrapperEl: document.getElementById('webcam-wrapper'),
  videoEl: document.getElementById('webcam'),
  canvasEl: document.getElementById('webcam-preview'),
  debugEl: document.getElementById('debug-info'),
  onGestureMode: (mode, label) => {
    if (mode === 'FOCUS') {
      if (state.mode !== 'FOCUS') actions.focusRandom();
    } else {
      actions.setMode(mode);
    }
    consoleUI.showToast(label, 1400);
  },
  onStatusChange: (status) => {
    state.hand.enabled = status.running;
    consoleUI.updateGestureState(status);
  },
});

new InteractionController({
  canvasContainer: container,
  sceneManager,
  photoGallery,
  state,
  actions,
});

window.addEventListener('resize', () => {
  sceneManager.handleResize();
});

const motionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
motionMedia?.addEventListener?.('change', (e) => {
  state.reducedMotion = e.matches;
});

// Initialize Global Stats + Check for Incoming Shared Gift Card (`?g=...` or `?card=...`)
(async function bootstrapGiftAndStats() {
  const [stats, incomingGift] = await Promise.all([
    giftService.fetchStats(),
    giftService.resolveInitialGiftFromUrl(),
  ]);

  if (stats?.lights) {
    state.gift.lightsCount = stats.lights;
    consoleUI.updateLightUpCount(stats.lights);
  }

  if (incomingGift) {
    state.gift.data = incomingGift;
    const targetScenic = normalizeScenicId(incomingGift.scenicStyle);
    const hasCustomGiftColors = Boolean(
      incomingGift.particleColorA || incomingGift.particleColorB || incomingGift.particleRainbow
    );

    actions.setScenicStyle(targetScenic, {
      preserveTheme: Boolean(incomingGift.theme && THEMES[incomingGift.theme]),
      preserveColors: hasCustomGiftColors,
      silent: true,
      immediate: true,
    });

    if (incomingGift.theme && THEMES[incomingGift.theme]) {
      actions.setTheme(incomingGift.theme, true);
    }

    if (hasCustomGiftColors) {
      actions.setParticleColors({
        colorA: incomingGift.particleColorA || state.particleColors.colorA,
        colorB: incomingGift.particleColorB || state.particleColors.colorB,
        rainbow: Boolean(incomingGift.particleRainbow),
        lockCustom: true,
        silent: true,
      });
    }
    if (incomingGift.sculptText) {
      state.customText = incomingGift.sculptText;
      applySculptText(incomingGift.sculptText);
      consoleUI.syncSlidersFromState();
    }
    photoGallery.loadGiftPhotos(incomingGift.photos);

    // Present ceremonial gift unwrap card
    consoleUI.showGiftUnwrapScreen(incomingGift, () => {
      firstAudioTriggered = true;
      audioSystem.play();
      actions.triggerLightUp(false);
      treeInstances.triggerUnwrapBurst();
      shaderEffects.triggerVortexImpulse(1.3);

      // Reveal their custom 3D sculpted word after a dramatic 2.4s tree entrance
      if (incomingGift.sculptText) {
        setTimeout(() => {
          if (state.mode === 'TREE') {
            actions.sculptText(incomingGift.sculptText);
          }
        }, 2600);
      }
    });
  } else {
    photoGallery.preloadDefaults();
  }

  const loader = document.getElementById('loader');
  if (loader) {
    requestAnimationFrame(() => {
      loader.classList.add('is-done');
      setTimeout(() => loader.remove(), 600);
    });
  }
})();

// Main render loop
const clock = new THREE.Clock();
let elapsedTime = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = clampDt(clock.getDelta());
  elapsedTime += dt;

  const audioEnergy = audioSystem.update(dt);
  const hand = gestureSystem.handState;
  const isTextMode = state.mode === 'TEXT' || state.mode.startsWith('NUM_');

  if (state.mode === 'SCATTER' && hand.detected) {
    const targetRotY = hand.x * Math.PI * 0.85;
    const targetRotX = hand.y * Math.PI * 0.24;
    state.rotation.y = damp(state.rotation.y, targetRotY, 3.8, dt);
    state.rotation.x = damp(state.rotation.x, targetRotX, 3.8, dt);
  } else if (!state.pointer.active) {
    state.rotation.y += state.rotation.velY;
    state.rotation.x = THREE.MathUtils.clamp(state.rotation.x + state.rotation.velX, -0.58, 0.58);
    const friction = Math.exp(-5.5 * dt);
    state.rotation.velY *= friction;
    state.rotation.velX *= friction;

    const motionScale = state.reducedMotion ? 0.15 : 1.0;
    if (isTextMode) {
      const targetAngle = Math.round(state.rotation.y / (Math.PI * 2)) * (Math.PI * 2);
      state.rotation.y = damp(state.rotation.y, targetAngle + Math.sin(elapsedTime * 0.7) * 0.14, 2.2, dt);
      state.rotation.x = damp(state.rotation.x, 0, 3.0, dt);
    } else if (state.mode === 'TREE') {
      state.rotation.y += state.settings.autoSpinSpeed * motionScale * dt;
      state.rotation.x = damp(state.rotation.x, 0, 2.0, dt);
    } else if (state.mode === 'SCATTER') {
      state.rotation.y += state.settings.autoSpinSpeed * 0.4 * motionScale * dt;
    }
  }

  sceneManager.mainGroup.rotation.y = state.rotation.y;
  sceneManager.mainGroup.rotation.x = state.rotation.x;

  treeInstances.update(
    dt,
    state.mode,
    audioEnergy,
    state.settings.audioReactivity,
    elapsedTime,
    sceneManager.camera,
    state.reducedMotion
  );
  shaderEffects.update(dt, state, audioEnergy, elapsedTime);
  photoGallery.update(dt, state, sceneManager.camera);
  sceneManager.update(dt, state, audioEnergy, elapsedTime);

  sceneManager.render();
  consoleUI.updateTelemetry(dt, sceneManager.getDrawCalls());
}

animate();
