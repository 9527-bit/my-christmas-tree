/**
 * 3D Framed Photo Gallery Wall
 * - Spiral arrangement around the Christmas tree in TREE mode
 * - Orbiting gallery cloud in SCATTER mode
 * - Wide artistic halo ring around sculpted 3D text in NUM/TEXT modes (fixes 2025 origin-collapse bug)
 * - Smooth hero zoom directly in front of camera in FOCUS mode with Prev/Next carousel
 * - Graceful offline fallback holiday cards if remote URLs fail
 */

import * as THREE from 'three';
import { CONFIG, THEMES } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint } from '../utils/math.js';
import { createFallbackCardTexture } from '../utils/textures.js';

const _targetPos = new THREE.Vector3();
const _worldTarget = new THREE.Vector3();
const _invMainMatrix = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();

const FALLBACK_CARDS = [
  { title: 'MERRY', subtitle: 'CHRISTMAS 2026', palette: ['#16263d', '#09111f', '#e5c158'] },
  { title: 'WINTER', subtitle: 'MAGIC & LIGHT', palette: ['#112f3b', '#06151f', '#8ee5f5'] },
  { title: 'WARM', subtitle: 'HOLIDAY WISHES', palette: ['#3b1220', '#14050b', '#f2b880'] },
];

export class PhotoGallery {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.items = [];
    this.onCountChange = null;

    // Shared frame geometry and brushed satin metallic bezel material
    this.frameGeo = new THREE.BoxGeometry(1.42, 1.42, 0.06);
    this.frameMat = new THREE.MeshStandardMaterial({
      color: THEMES.champagne.gold,
      metalness: 0.86,
      roughness: 0.3,
      envMapIntensity: 0.85,
    });
    this.backingMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.8,
      metalness: 0.2,
    });

    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.champagne;
    this.frameMat.color.setHex(theme.gold);
  }

  preloadDefaults() {
    CONFIG.preloadImages.forEach((url, idx) => {
      this.textureLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          this.addPhotoTexture(tex);
        },
        undefined,
        () => {
          // Graceful offline fallback so the photo carousel always works
          const card = FALLBACK_CARDS[idx % FALLBACK_CARDS.length];
          const fallbackTex = createFallbackCardTexture(card.title, card.subtitle, card.palette);
          this.addPhotoTexture(fallbackTex);
        }
      );
    });
  }

  addPhotoFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return 0;

    files.forEach((file) => {
      const objectUrl = URL.createObjectURL(file);
      this.textureLoader.load(
        objectUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          this.addPhotoTexture(tex);
          URL.revokeObjectURL(objectUrl);
        },
        undefined,
        () => {
          URL.revokeObjectURL(objectUrl);
        }
      );
    });

    return files.length;
  }

  addPhotoTexture(texture) {
    let width = 1.24;
    let height = 1.24;
    if (texture.image && texture.image.width && texture.image.height) {
      const aspect = texture.image.width / texture.image.height;
      if (aspect > 1) {
        height = width / aspect;
      } else {
        width = height * aspect;
      }
    }

    const holder = new THREE.Group();
    const frame = new THREE.Mesh(this.frameGeo, this.frameMat);
    frame.scale.set(width / 1.24, height / 1.24, 1);

    // Calibrated matte albedo keeps white photo highlights crisp under UnrealBloomPass
    const photoGeo = new THREE.PlaneGeometry(width, height);
    const photoMat = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.FrontSide,
      color: 0xb2b2b2,
    });
    const photoFront = new THREE.Mesh(photoGeo, photoMat);
    photoFront.position.z = 0.036;

    const photoBack = new THREE.Mesh(photoGeo, this.backingMat);
    photoBack.position.z = -0.036;
    photoBack.rotation.y = Math.PI;

    holder.add(frame, photoFront, photoBack);

    const baseScale = 0.85;
    holder.scale.setScalar(baseScale);

    const item = {
      mesh: holder,
      posTree: new THREE.Vector3(),
      posScatter: sampleScatterPoint(new THREE.Vector3(), 10, 21),
      posTextRing: new THREE.Vector3(),
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 0.35,
        (Math.random() - 0.5) * 0.35,
        (Math.random() - 0.5) * 0.25
      ),
      baseScale,
    };

    holder.userData.photoIndex = this.items.length;
    this.group.add(holder);
    this.items.push(item);
    this.#layoutPhotos();
    holder.position.copy(item.posTree);

    this.onCountChange?.(this.items.length);
  }

  #layoutPhotos() {
    const count = this.items.length;
    if (count === 0) return;

    const treeH = CONFIG.tree.height * 0.86;
    const bottomY = -treeH * 0.5;
    const stepY = treeH / count;
    const loops = 3;

    this.items.forEach((item, i) => {
      item.mesh.userData.photoIndex = i;

      // 1. TREE spiral position
      const y = bottomY + stepY * i + stepY * 0.5;
      const normalizedH = (y + CONFIG.tree.height * 0.5) / CONFIG.tree.height;
      const rCone = Math.max(1.1, CONFIG.tree.radius * (1.0 - normalizedH));
      const rTree = rCone + 2.9;
      const angle = normalizedH * Math.PI * 2 * loops + Math.PI / 4;
      item.posTree.set(Math.cos(angle) * rTree, y, Math.sin(angle) * rTree);

      // 2. TEXT / NUMBER framing halo ring (frames sculpted words without overlapping them)
      const ringAngle = (i / count) * Math.PI * 2 + Math.PI / 6;
      const ringRadiusX = 18.5;
      const ringRadiusY = 10.5;
      item.posTextRing.set(
        Math.cos(ringAngle) * ringRadiusX,
        Math.sin(ringAngle) * ringRadiusY + 1.5,
        -4.5 + Math.sin(ringAngle * 2) * 1.8
      );
    });
  }

  getCount() {
    return this.items.length;
  }

  resolveHitIndex(hitObject) {
    let obj = hitObject;
    while (obj && obj.parent && obj.parent !== this.group) {
      obj = obj.parent;
    }
    if (obj && obj.parent === this.group && typeof obj.userData.photoIndex === 'number') {
      return obj.userData.photoIndex;
    }
    return -1;
  }

  update(dt, state, camera) {
    if (this.items.length === 0) return;

    const mode = state.mode;
    const isTextMode = mode === 'TEXT' || mode.startsWith('NUM_');
    const focusIdx = state.focusIndex;

    const normalMoveAlpha = dampAlpha(2.8, dt);
    const focusMoveAlpha = dampAlpha(6.2, dt);
    const scaleAlpha = dampAlpha(6.5, dt);

    // Compute world-to-local inverse matrix once per frame when focusing
    if (mode === 'FOCUS' && focusIdx >= 0 && focusIdx < this.items.length) {
      this.parentGroup.updateMatrixWorld();
      _invMainMatrix.copy(this.parentGroup.matrixWorld).invert();
      const focusDist = Math.min(16, Math.max(11.5, camera.position.z * 0.3));
      _worldTarget.set(0, 1.8, camera.position.z - focusDist).applyMatrix4(_invMainMatrix);
    }

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const isFocused = mode === 'FOCUS' && i === focusIdx;

      if (isFocused) {
        _targetPos.copy(_worldTarget);
      } else if (isTextMode) {
        _targetPos.copy(item.posTextRing);
      } else if (mode === 'SCATTER' || mode === 'FOCUS') {
        _targetPos.copy(item.posScatter);
      } else {
        _targetPos.copy(item.posTree);
      }

      item.mesh.position.lerp(_targetPos, isFocused ? focusMoveAlpha : normalMoveAlpha);

      // Orientation per mode
      if (isFocused) {
        item.mesh.lookAt(camera.position);
      } else if (isTextMode) {
        item.mesh.lookAt(camera.position);
      } else if (mode === 'SCATTER' || mode === 'FOCUS') {
        item.mesh.rotation.x += item.spin.x * dt;
        item.mesh.rotation.y += item.spin.y * dt;
        item.mesh.rotation.z += item.spin.z * dt;
      } else {
        // Face cleanly outward from tree center axis
        item.mesh.lookAt(0, item.mesh.position.y, 0);
        item.mesh.rotateY(Math.PI);
      }

      // Target scale
      let targetS = item.baseScale;
      if (isFocused) {
        targetS = 4.2;
      } else if (mode === 'SCATTER') {
        targetS = item.baseScale * 2.1;
      } else if (isTextMode) {
        targetS = item.baseScale * 1.15;
      } else if (mode === 'FOCUS') {
        targetS = item.baseScale * 0.72;
      }

      const nextS = damp(item.mesh.scale.x, targetS, 6.5, dt);
      _scaleVec.set(nextS, nextS, nextS);
      item.mesh.scale.lerp(_scaleVec, scaleAlpha);
    }
  }
}
