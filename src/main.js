/**
 * Grand Luxury Tree 4.1 — Pure Luminous Particle Edition Main Orchestrator
 */

import * as THREE from 'three';
import { CONFIG, PARTICLE_COLOR_PRESETS, THEMES, createInitialState } from './config.js';
import { initModernWebPolyfills } from './utils/polyfills.js';
import { clampDt, damp, generateTextPositions } from './utils/math.js';
import { exportHolidayPoster } from './utils/image.js';
import { SceneManager } from './engine/SceneManager.js';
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
const shaderEffects = new ShaderEffects(sceneManager.renderer, sceneManager.scene, sceneManager.mainGroup);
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
  const { dust, nebula } = getSculptBuffers(text);
  shaderEffects.setTextTargetPositions(dust, nebula);
}

applySculptText(state.customText);

let firstAudioTriggered = false;
let hasLitUpThisSession = false;
let currentColorPresetIdx = 0;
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
      consoleUI.showToast('请先从右上角 + 菜单添加照片或实况');
      return;
    }
    state.focusIndex = ((index % count) + count) % count;
    state.mode = 'FOCUS';
    consoleUI.syncModeButtons('FOCUS');
    photoGallery.notifyFocus(state.focusIndex);
    const caption = photoGallery.getCaptionAt(state.focusIndex);
    const isLive = photoGallery.isLiveAt(state.focusIndex);
    if (isLive) {
      consoleUI.showToast(caption ? `◉ 实况照片 · ${caption}` : '◉ 实况照片动态回放中', 2000);
    } else if (caption) {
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

  setParticleColors({ colorA, colorB, rainbow, silent = false, label = '' } = {}) {
    if (typeof colorA === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorA)) {
      state.particleColors.colorA = colorA.toLowerCase();
    }
    if (typeof colorB === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorB)) {
      state.particleColors.colorB = colorB.toLowerCase();
    }
    if (typeof rainbow === 'boolean') {
      state.particleColors.rainbow = rainbow;
    }

    sceneManager.applyParticleColors(state.particleColors);
    shaderEffects.applyParticleColors(state.particleColors);
    consoleUI?.syncParticleColorControls();

    if (!silent && label) {
      consoleUI?.showToast(`🎨 粒子光色：${label}`);
    }
  },

  applyColorPreset(presetId) {
    const idx = PARTICLE_COLOR_PRESETS.findIndex((p) => p.id === presetId);
    if (idx < 0) return;
    currentColorPresetIdx = idx;
    const found = PARTICLE_COLOR_PRESETS[idx];
    actions.setParticleColors({
      colorA: found.colorA,
      colorB: found.colorB,
      rainbow: found.rainbow,
      silent: false,
      label: found.label,
    });
  },

  cycleColorPreset() {
    currentColorPresetIdx = (currentColorPresetIdx + 1) % PARTICLE_COLOR_PRESETS.length;
    actions.applyColorPreset(PARTICLE_COLOR_PRESETS[currentColorPresetIdx].id);
  },

  setTheme(themeId, silent = false) {
    if (!THEMES[themeId]) return;
    state.theme = themeId;
    sceneManager.applyTheme(themeId);
    sceneManager.applyParticleColors(state.particleColors);
    shaderEffects.applyTheme(themeId);
    shaderEffects.applyParticleColors(state.particleColors);
    photoGallery.applyTheme(themeId);
    consoleUI?.syncThemeButtons(themeId);
    if (!silent) {
      consoleUI?.showToast(`夜幕背景氛围：${THEMES[themeId].label}`);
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
      theme: state.theme,
      particleColorA: state.particleColors.colorA,
      particleColorB: state.particleColors.colorB,
      particleRainbow: state.particleColors.rainbow,
      files,
    });
  },

  savePoster() {
    const theme = THEMES[state.theme] ?? THEMES.aurora;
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

  selectAudioTrack(trackMode) {
    firstAudioTriggered = true;
    state.audioMode = trackMode;
    audioSystem.setTrackMode(trackMode, true);
  },

  uploadMusic(file) {
    firstAudioTriggered = true;
    state.audioMode = 'custom';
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
    state.settings.particleScale = CONFIG.defaults.particleScale;
    state.settings.bloomStrength = CONFIG.defaults.bloomStrength;
    state.settings.autoSpinSpeed = CONFIG.defaults.autoSpinSpeed;
    state.settings.snowDensity = CONFIG.defaults.snowDensity;
    state.settings.ribbonGlow = CONFIG.defaults.ribbonGlow;
    state.settings.audioReactivity = CONFIG.defaults.audioReactivity;
    state.customText = CONFIG.defaults.customText;
    state.cameraZoomOffset = 0;
    currentColorPresetIdx = 0;

    actions.setTheme(CONFIG.defaults.theme, true);
    actions.setParticleColors({
      colorA: CONFIG.defaults.particleColorA,
      colorB: CONFIG.defaults.particleColorB,
      rainbow: CONFIG.defaults.particleRainbow,
      silent: true,
    });
    actions.setMode('TREE');
  },
};

consoleUI = new ConsoleUI({ state, actions });
consoleUI.setStaticParticleCount(
  CONFIG.counts.nebulaCore + CONFIG.counts.heroSparks + CONFIG.counts.dust + CONFIG.counts.snow
);
actions.setTheme(state.theme, true);
actions.setParticleColors({
  colorA: state.particleColors.colorA,
  colorB: state.particleColors.colorB,
  rainbow: state.particleColors.rainbow,
  silent: true,
});

photoGallery.onCountChange = (count) => consoleUI.updatePhotoCount(count);
audioSystem.onStateChange = (info) => {
  if (info.mode) state.audioMode = info.mode;
  consoleUI.updateMusicState(info);
};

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
  shaderEffects,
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
    if (incomingGift.theme && THEMES[incomingGift.theme]) {
      actions.setTheme(incomingGift.theme, true);
    }

    if (incomingGift.particleColorA || incomingGift.particleColorB || incomingGift.particleRainbow) {
      actions.setParticleColors({
        colorA: incomingGift.particleColorA || state.particleColors.colorA,
        colorB: incomingGift.particleColorB || state.particleColors.colorB,
        rainbow: Boolean(incomingGift.particleRainbow),
        silent: true,
      });
    }

    if (incomingGift.sculptText) {
      state.customText = incomingGift.sculptText;
      applySculptText(incomingGift.sculptText);
      consoleUI.syncSlidersFromState();
    }
    photoGallery.loadGiftPhotos(incomingGift.photos);

    consoleUI.showGiftUnwrapScreen(incomingGift, () => {
      firstAudioTriggered = true;
      audioSystem.play();
      actions.triggerLightUp(false);
      shaderEffects.triggerUnwrapBurst();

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
const _handRayOrigin = new THREE.Vector3();
const _handRayDir = new THREE.Vector3(0, 0, -1);

function animate() {
  requestAnimationFrame(animate);

  const dt = clampDt(clock.getDelta());
  elapsedTime += dt;

  const audioEnergy = audioSystem.update(dt);
  const hand = gestureSystem.handState;
  const isTextMode = state.mode === 'TEXT' || state.mode.startsWith('NUM_');

  if (hand.detected) {
    _handRayOrigin.set(hand.x * 11.5, -hand.y * 10.5 + 1.0, 28.0);
    _handRayDir.set(0, 0, -1);
    shaderEffects.setPointerForceRay(_handRayOrigin, _handRayDir, null, 0.92);
  }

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

  shaderEffects.update(dt, state, audioEnergy, elapsedTime, sceneManager.camera);
  photoGallery.update(dt, state, sceneManager.camera);
  sceneManager.update(dt, state, audioEnergy, elapsedTime);

  sceneManager.render();
  consoleUI.updateTelemetry(dt, sceneManager.getDrawCalls());
}

animate();
