/**
 * Unified Pointer, Touch, Raycaster & Keyboard Interaction Controller
 * - Smooth momentum/inertia drag orbiting + mouse wheel zoom
 * - Click photo to focus, click empty canvas to return to Tree
 * - Mobile double-tap & PC 'H' key hide ALL HUD elements consistently
 * - 'S' toggles Luxury Console, Arrows cycle focused photos, 1/2/3/Space switch modes
 */

import * as THREE from 'three';

export class InteractionController {
  constructor({
    canvasContainer,
    sceneManager,
    photoGallery,
    state,
    actions,
  }) {
    this.container = canvasContainer;
    this.sceneManager = sceneManager;
    this.photoGallery = photoGallery;
    this.state = state;
    this.actions = actions;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.lastTapTime = 0;

    this.#bindPointer();
    this.#bindKeyboard();
  }

  #isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  #bindPointer() {
    const { state } = this;

    this.container.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      state.pointer.active = true;
      state.pointer.startX = e.clientX;
      state.pointer.startY = e.clientY;
      state.pointer.lastX = e.clientX;
      state.pointer.lastY = e.clientY;
      state.rotation.velX = 0;
      state.rotation.velY = 0;
      this.actions.onFirstUserGesture?.();
    });

    window.addEventListener('pointermove', (e) => {
      if (!state.pointer.active) return;
      const dx = e.clientX - state.pointer.lastX;
      const dy = e.clientY - state.pointer.lastY;

      state.rotation.y += dx * 0.0055;
      state.rotation.x = THREE.MathUtils.clamp(state.rotation.x + dy * 0.0024, -0.58, 0.58);

      state.rotation.velY = dx * 0.004;
      state.rotation.velX = dy * 0.0018;

      state.pointer.lastX = e.clientX;
      state.pointer.lastY = e.clientY;
    });

    window.addEventListener('pointerup', () => {
      state.pointer.active = false;
    });

    window.addEventListener('pointercancel', () => {
      state.pointer.active = false;
    });

    // Smooth scroll wheel zoom
    this.container.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        state.cameraZoomOffset = THREE.MathUtils.clamp(
          state.cameraZoomOffset + e.deltaY * 0.025,
          -22,
          28
        );
      },
      { passive: false }
    );

    // Click to inspect photo via Raycaster
    this.container.addEventListener('click', (e) => {
      const dist = Math.hypot(e.clientX - state.pointer.startX, e.clientY - state.pointer.startY);
      if (dist > 10) return;

      const rect = this.container.getBoundingClientRect();
      this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.ndc, this.sceneManager.camera);
      const hits = this.raycaster.intersectObjects(this.photoGallery.group.children, true);

      if (hits.length > 0) {
        const photoIdx = this.photoGallery.resolveHitIndex(hits[0].object);
        if (photoIdx >= 0) {
          this.actions.focusPhoto(photoIdx);
          return;
        }
      }

      if (state.mode === 'FOCUS') {
        this.actions.setMode('TREE');
      }
    });

    // Mobile double-tap to toggle full UI visibility
    this.container.addEventListener('touchend', (e) => {
      if (e.touches.length > 0) return;
      const now = performance.now();
      const delta = now - this.lastTapTime;
      if (delta > 40 && delta < 300) {
        this.actions.toggleUiHidden();
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = now;
      }
    });
  }

  #bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.#isTypingInInput(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'h') {
        e.preventDefault();
        this.actions.toggleUiHidden();
      } else if (key === 's') {
        e.preventDefault();
        this.actions.toggleConsole();
      } else if (key === 't') {
        this.actions.setMode('TREE');
      } else if (key === ' ') {
        e.preventDefault();
        this.actions.setMode(this.state.mode === 'TREE' ? 'SCATTER' : 'TREE');
      } else if (key === '1') {
        this.actions.setMode('NUM_1');
      } else if (key === '2') {
        this.actions.setMode('NUM_2');
      } else if (key === '3') {
        this.actions.setMode('NUM_3');
      } else if (key === 'arrowright') {
        e.preventDefault();
        this.actions.cyclePhoto(1);
      } else if (key === 'arrowleft') {
        e.preventDefault();
        this.actions.cyclePhoto(-1);
      } else if (key === 'escape') {
        this.actions.handleEscape();
      }
    });
  }
}
