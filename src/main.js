/**
 * Grand Luxury Tree 2.0 — Main Application Entry & Orchestrator
 */

import * as THREE from 'three';
import { CONFIG, THEMES, createInitialState } from './config.js';
import { initModernWebPolyfills } from './utils/polyfills.js';
import { clampDt, damp, generateTextPositions } from './utils/math.js';
import { SceneManager } from './engine/SceneManager.js';
import { TreeInstances } from './engine/TreeInstances.js';
import { ShaderEffects } from './engine/ShaderEffects.js';
import { PhotoGallery } from './engine/PhotoGallery.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { GestureSystem } from './systems/GestureSystem.js';
import { InteractionController } from './ui/InteractionController.js';
import { ConsoleUI } from './ui/ConsoleUI.js';

initModernWebPolyfills();

const state = createInitialState();
const container = document.getElementById('canvas-container');
const sceneManager = new SceneManager(container);
const treeInstances = new TreeInstances(
  sceneManager.mainGroup,
  sceneManager.renderer.capabilities.getMaxAnisotropy()
);
const shaderEffects = new ShaderEffects(sceneManager.scene, sceneManager.mainGroup);
const photoGallery = new PhotoGallery(sceneManager.mainGroup);
const audioSystem = new AudioSystem(sceneManager.camera);

// Cache precomputed 3D coordinates for "1", "2", "3" and custom text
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
  };
  // Keep cache bounded
  if (textCache.size > 16) {
    const firstKey = textCache.keys().next().value;
    textCache.delete(firstKey);
  }
  textCache.set(key, bundle);
  return bundle;
}

function applySculptText(text) {
  const { tree, dust } = getSculptBuffers(text);
  treeInstances.setTextTargetPositions(tree);
  shaderEffects.setTextTargetPositions(dust);
}

// Pre-warm initial shape targets
applySculptText(state.customText);

let firstAudioTriggered = false;
let consoleUI;
let gestureSystem;

const actions = {
  onFirstUserGesture() {
    if (!firstAudioTriggered) {
      firstAudioTriggered = true;
      audioSystem.loadDefaultTrack(true);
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
    consoleUI.showToast(`Sculpted 3D Text: "${clean}"`);
  },

  focusPhoto(index) {
    const count = photoGallery.getCount();
    if (count === 0) {
      consoleUI.showToast('Upload photos from + Menu first');
      return;
    }
    state.focusIndex = ((index % count) + count) % count;
    state.mode = 'FOCUS';
    consoleUI.syncModeButtons('FOCUS');
  },

  focusRandom() {
    const count = photoGallery.getCount();
    if (count === 0) {
      consoleUI.showToast('Upload photos from + Menu first');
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

  setTheme(themeId) {
    if (!THEMES[themeId]) return;
    state.theme = themeId;
    sceneManager.applyTheme(themeId);
    treeInstances.applyTheme(themeId);
    shaderEffects.applyTheme(themeId);
    photoGallery.applyTheme(themeId);
    consoleUI.syncThemeButtons(themeId);
    consoleUI.showToast(`Theme: ${THEMES[themeId].label}`);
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
    state.settings = {
      bloomStrength: CONFIG.defaults.bloomStrength,
      autoSpinSpeed: CONFIG.defaults.autoSpinSpeed,
      snowDensity: CONFIG.defaults.snowDensity,
      ribbonGlow: CONFIG.defaults.ribbonGlow,
      audioReactivity: CONFIG.defaults.audioReactivity,
    };
    state.customText = CONFIG.defaults.customText;
    state.cameraZoomOffset = 0;
    actions.setTheme(CONFIG.defaults.theme);
    actions.setMode('TREE');
  },
};

// Wire subsystems
consoleUI = new ConsoleUI({ state, actions });
consoleUI.setStaticParticleCount(
  treeInstances.totalCount + CONFIG.counts.dust + CONFIG.counts.snow
);

photoGallery.onCountChange = (count) => consoleUI.updatePhotoCount(count);
photoGallery.preloadDefaults();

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

// Listen for viewport resize & OS reduced motion updates
window.addEventListener('resize', () => {
  sceneManager.handleResize();
  shaderEffects.handleResize();
});

const motionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
motionMedia?.addEventListener?.('change', (e) => {
  state.reducedMotion = e.matches;
});

// Dismiss splash loader smoothly once first frame is ready
const loader = document.getElementById('loader');
if (loader) {
  requestAnimationFrame(() => {
    loader.classList.add('is-done');
    setTimeout(() => loader.remove(), 650);
  });
}

// Frame-rate-independent main animation loop
const clock = new THREE.Clock();
let elapsedTime = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = clampDt(clock.getDelta());
  elapsedTime += dt;

  const audioEnergy = audioSystem.update(dt);

  // Rotation control: AI Hand steering > Pointer drag > Inertia + Auto-spin
  const hand = gestureSystem.handState;
  const isTextMode = state.mode === 'TEXT' || state.mode.startsWith('NUM_');

  if (state.mode === 'SCATTER' && hand.detected) {
    const targetRotY = hand.x * Math.PI * 0.85;
    const targetRotX = hand.y * Math.PI * 0.24;
    state.rotation.y = damp(state.rotation.y, targetRotY, 3.8, dt);
    state.rotation.x = damp(state.rotation.x, targetRotX, 3.8, dt);
  } else if (!state.pointer.active) {
    // Smooth inertial coasting after pointer release
    state.rotation.y += state.rotation.velY;
    state.rotation.x = THREE.MathUtils.clamp(state.rotation.x + state.rotation.velX, -0.58, 0.58);
    const friction = Math.exp(-5.5 * dt);
    state.rotation.velY *= friction;
    state.rotation.velX *= friction;

    const motionScale = state.reducedMotion ? 0.15 : 1.0;
    if (isTextMode) {
      // Gently face sculpted 3D text toward viewer with subtle breathing sway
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

  // Update all 3D layers
  treeInstances.update(
    dt,
    state.mode,
    audioEnergy,
    state.settings.audioReactivity,
    elapsedTime,
    sceneManager.camera
  );
  shaderEffects.update(dt, state, audioEnergy, elapsedTime);
  photoGallery.update(dt, state, sceneManager.camera);
  sceneManager.update(dt, state, audioEnergy, elapsedTime);

  sceneManager.render();
  consoleUI.updateTelemetry(dt, sceneManager.getDrawCalls());
}

animate();
