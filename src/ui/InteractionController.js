/**
 * Unified Pointer, 3D Fluid Force-Field Wake, Click Shockwaves,
 * Multi-Touch Pinch-to-Zoom, Focus Swipe, Gyro Parallax & Keyboard Controller
 */

import * as THREE from 'three';

const _invGroupMat = new THREE.Matrix4();
const _localOrigin = new THREE.Vector3();
const _localDir = new THREE.Vector3();
const _localHit = new THREE.Vector3();
const _localVel = new THREE.Vector3();

export class InteractionController {
  constructor({ canvasContainer, sceneManager, shaderEffects, photoGallery, state, actions }) {
    this.container = canvasContainer;
    this.sceneManager = sceneManager;
    this.shaderEffects = shaderEffects;
    this.photoGallery = photoGallery;
    this.state = state;
    this.actions = actions;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.lastTapTime = 0;

    this.prevHitPoint = new THREE.Vector3();
    this.hasPrevHit = false;
    this.lastMoveTime = 0;

    this.activePointers = new Map();
    this.lastPinchDist = 0;
    this.wasMultiTouch = false;

    this.#bindPointerAndPinch();
    this.#bindParallax();
    this.#bindKeyboard();
  }

  #isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  #getPinchDistance() {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  /**
   * Projects screen (clientX, clientY) into `mainGroup` local 3D ray + plane intersection
   * so cursor/finger movement drives real 3D fluid ripples & vortex wakes through the particles.
   */
  #updateFluidForceRay(clientX, clientY, strength = 1.0) {
    if (!this.shaderEffects) return null;
    const rect = this.container.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;

    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.sceneManager.camera.updateMatrixWorld();
    this.sceneManager.mainGroup.updateMatrixWorld();
    _invGroupMat.copy(this.sceneManager.mainGroup.matrixWorld).invert();

    this.raycaster.setFromCamera(this.ndc, this.sceneManager.camera);
    _localOrigin.copy(this.raycaster.ray.origin).applyMatrix4(_invGroupMat);
    _localDir.copy(this.raycaster.ray.direction).transformDirection(_invGroupMat).normalize();

    // Estimate 3D intersection near the tree axis (closest point on ray to origin)
    const tClosest = -_localOrigin.dot(_localDir);
    _localHit.copy(_localOrigin).addScaledVector(_localDir, Math.max(0, tClosest));

    const now = performance.now();
    const dt = Math.max(0.008, Math.min(0.1, (now - this.lastMoveTime) * 0.001));
    if (this.hasPrevHit && now - this.lastMoveTime < 140) {
      _localVel.copy(_localHit).sub(this.prevHitPoint).divideScalar(dt);
      // Cap extreme flick speeds
      if (_localVel.lengthSq() > 2500) _localVel.setLength(50);
    } else {
      _localVel.set(0, 0, 0);
    }

    this.prevHitPoint.copy(_localHit);
    this.hasPrevHit = true;
    this.lastMoveTime = now;

    this.shaderEffects.setPointerForceRay(_localOrigin, _localDir, _localVel, strength);
    return _localHit;
  }

  #bindPointerAndPinch() {
    const { state } = this;

    this.container.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        this.wasMultiTouch = true;
        this.lastPinchDist = this.#getPinchDistance();
        state.pointer.active = false;
        this.shaderEffects?.clearPointerForce();
      } else if (this.activePointers.size === 1) {
        this.wasMultiTouch = false;
        state.pointer.active = true;
        state.pointer.startX = e.clientX;
        state.pointer.startY = e.clientY;
        state.pointer.lastX = e.clientX;
        state.pointer.lastY = e.clientY;
        state.rotation.velX = 0;
        state.rotation.velY = 0;
        this.#updateFluidForceRay(e.clientX, e.clientY, 0.9);
      }

      this.actions.onFirstUserGesture?.();
    });

    window.addEventListener('pointermove', (e) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // 2-finger Pinch-to-Zoom on touchscreens
      if (this.activePointers.size >= 2) {
        const dist = this.#getPinchDistance();
        if (this.lastPinchDist > 0 && dist > 0) {
          const delta = this.lastPinchDist - dist;
          state.cameraZoomOffset = THREE.MathUtils.clamp(
            state.cameraZoomOffset + delta * 0.11,
            -22,
            30
          );
        }
        this.lastPinchDist = dist;
        return;
      }

      // Desktop hover: drive 3D fluid force-field wake + gentle camera parallax!
      if (!state.pointer.active) {
        if (e.pointerType === 'mouse' && e.target === this.container.firstElementChild) {
          state.tiltParallax.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.85;
          state.tiltParallax.y = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.65;
          this.#updateFluidForceRay(e.clientX, e.clientY, 0.88);
        } else if (e.pointerType === 'mouse') {
          this.shaderEffects?.clearPointerForce();
        }
        return;
      }

      // Active drag / touch-move: orbit scene + gentle fluid trail
      this.#updateFluidForceRay(e.clientX, e.clientY, 0.65);

      const dx = e.clientX - state.pointer.lastX;
      const dy = e.clientY - state.pointer.lastY;

      const spinMult = state.mode === 'FOCUS' ? 0.35 : 1.0;
      state.rotation.y += dx * 0.0055 * spinMult;
      state.rotation.x = THREE.MathUtils.clamp(
        state.rotation.x + dy * 0.0024 * spinMult,
        -0.58,
        0.58
      );

      state.rotation.velY = dx * 0.004 * spinMult;
      state.rotation.velX = dy * 0.0018 * spinMult;

      state.pointer.lastX = e.clientX;
      state.pointer.lastY = e.clientY;
    });

    this.container.addEventListener('pointerleave', () => {
      this.hasPrevHit = false;
      this.shaderEffects?.clearPointerForce();
    });

    const onPointerEnd = (e) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) {
        this.lastPinchDist = 0;
      }

      if (
        !this.wasMultiTouch &&
        state.pointer.active &&
        state.mode === 'FOCUS' &&
        e.type === 'pointerup'
      ) {
        const totalDx = e.clientX - state.pointer.startX;
        const totalDy = e.clientY - state.pointer.startY;
        if (Math.abs(totalDx) > 48 && Math.abs(totalDx) > Math.abs(totalDy) * 1.45) {
          this.actions.cyclePhoto(totalDx < 0 ? 1 : -1);
        }
      }

      if (this.activePointers.size === 0) {
        state.pointer.active = false;
        if (e.pointerType !== 'mouse') {
          this.hasPrevHit = false;
          this.shaderEffects?.clearPointerForce();
        }
      }
    };

    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);

    // Mouse wheel zoom
    this.container.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        state.cameraZoomOffset = THREE.MathUtils.clamp(
          state.cameraZoomOffset + e.deltaY * 0.025,
          -22,
          30
        );
      },
      { passive: false }
    );

    // Single click / tap: inspect Polaroid/Live Photo frame OR launch 3D Spherical Shockwave Ring!
    this.container.addEventListener('click', (e) => {
      if (this.wasMultiTouch) return;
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
        return;
      }

      // Clicked empty 3D space -> fire an expanding spherical shockwave ring from the click point!
      const hitCenter = this.#updateFluidForceRay(e.clientX, e.clientY, 1.0);
      this.shaderEffects?.triggerShockwave(hitCenter);
    });

    // Mobile double-tap to hide/restore HUD
    this.container.addEventListener('touchend', (e) => {
      if (e.touches.length > 0 || this.wasMultiTouch) return;
      const now = performance.now();
      const delta = now - this.lastTapTime;
      if (delta > 40 && delta < 290) {
        this.actions.toggleUiHidden();
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = now;
      }
    });
  }

  #bindParallax() {
    window.addEventListener(
      'deviceorientation',
      (e) => {
        if (e.gamma == null || e.beta == null || this.state.reducedMotion) return;
        this.state.tiltParallax.x = THREE.MathUtils.clamp(e.gamma / 35, -1, 1);
        this.state.tiltParallax.y = THREE.MathUtils.clamp((e.beta - 45) / 35, -1, 1);
      },
      { passive: true }
    );
  }

  #bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.#isTypingInInput(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;

      const key = e.key.toLowerCase();
      if (key === 'h') {
        e.preventDefault();
        this.actions.toggleUiHidden();
      } else if (key === 's') {
        e.preventDefault();
        this.actions.toggleConsole();
      } else if (key === 'c' || key === 'v') {
        e.preventDefault();
        this.actions.cycleColorPreset();
      } else if (key === 'g') {
        e.preventDefault();
        this.actions.openGiftModal();
      } else if (key === 'p') {
        e.preventDefault();
        this.actions.savePoster();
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
