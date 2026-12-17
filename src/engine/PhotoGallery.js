/**
 * 3D Framed Polaroid Photo Gallery Wall (3.0 Edition)
 * - Automatic client-side `createImageBitmap` downsampling to 1024px (prevents mobile VRAM crashes)
 * - Optional engraved gold Polaroid caption plate on the bottom chin of each frame
 * - Seamless Gift Card photo loading from Cloudflare R2 (`/api/photos/...`)
 */

import * as THREE from 'three';
import { CONFIG, SCENIC_PRESETS, THEMES, normalizeScenicId } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint } from '../utils/math.js';
import { createFallbackCardTexture } from '../utils/textures.js';
import { compressImageFile } from '../utils/image.js';

const _targetPos = new THREE.Vector3();
const _worldTarget = new THREE.Vector3();
const _invMainMatrix = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();

const FALLBACK_CARDS = [
  { title: 'MERRY', subtitle: 'CHRISTMAS 2026', palette: ['#16263d', '#09111f', '#e5c158'] },
  { title: 'WINTER', subtitle: 'MAGIC & LIGHT', palette: ['#112f3b', '#06151f', '#8ee5f5'] },
  { title: 'WARM', subtitle: 'HOLIDAY WISHES', palette: ['#3b1220', '#14050b', '#f2b880'] },
];

function createCaptionPlateTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = 'rgba(235, 198, 108, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 84);

  ctx.fillStyle = '#f9e7b2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 32px "Cinzel", "PingFang SC", Georgia, serif';
  ctx.fillText(text.slice(0, 26), 256, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PhotoGallery {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.items = [];
    this.onCountChange = null;
    this.currentScenicId = CONFIG.defaults.scenicStyle;
    this.currentThemeId = CONFIG.defaults.theme;

    this.frameGeo = new THREE.BoxGeometry(1.42, 1.42, 0.06);
    this.frameMat = new THREE.MeshStandardMaterial({
      color: THEMES.champagne.gold,
      metalness: 0.84,
      roughness: 0.36,
      envMapIntensity: 0.55,
    });
    this.backingMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.85,
      metalness: 0.15,
    });

    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');
  }

  applyScenicPreset(scenicId) {
    const id = normalizeScenicId(scenicId);
    const preset = SCENIC_PRESETS[id] ?? SCENIC_PRESETS.nebula;
    this.currentScenicId = preset.id;
    this.frameMat.envMapIntensity = preset.materials.frameEnv ?? 0.55;
    this.frameMat.roughness = preset.id === 'patisserie' ? 0.44 : preset.id === 'cosmic' ? 0.28 : 0.36;
    this.#syncFrameColor();
  }

  applyTheme(themeId) {
    this.currentThemeId = THEMES[themeId] ? themeId : 'aurora';
    this.#syncFrameColor();
  }

  #syncFrameColor() {
    const theme = THEMES[this.currentThemeId] ?? THEMES.aurora;
    if (this.currentScenicId === 'nebula') {
      this.frameMat.color.setHex(0xd8e8f8).lerp(new THREE.Color(theme.gold), 0.42);
    } else if (this.currentScenicId === 'patisserie') {
      this.frameMat.color.setHex(0xf8d9c8).lerp(new THREE.Color(theme.gold), 0.5);
    } else {
      this.frameMat.color.setHex(theme.gold);
    }
  }

  clearAll() {
    for (const item of this.items) {
      this.group.remove(item.mesh);
    }
    this.items = [];
    this.onCountChange?.(0);
  }

  preloadDefaults() {
    CONFIG.preloadImages.forEach((entry, idx) => {
      const url = typeof entry === 'string' ? entry : entry.url;
      const caption = typeof entry === 'string' ? '' : entry.caption;
      this.#loadUrlWithFallback(url, caption, idx);
    });
  }

  loadGiftPhotos(photoEntries) {
    if (!Array.isArray(photoEntries) || photoEntries.length === 0) {
      this.preloadDefaults();
      return;
    }
    this.clearAll();
    photoEntries.forEach((entry, idx) => {
      this.#loadUrlWithFallback(entry.url, entry.caption || '', idx);
    });
  }

  #loadUrlWithFallback(url, caption, idx) {
    this.textureLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        this.addPhotoTexture(tex, caption);
      },
      undefined,
      () => {
        const card = FALLBACK_CARDS[idx % FALLBACK_CARDS.length];
        const fallbackTex = createFallbackCardTexture(card.title, card.subtitle, card.palette);
        this.addPhotoTexture(fallbackTex, caption || card.subtitle);
      }
    );
  }

  async addPhotoFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return 0;

    for (const file of files) {
      try {
        const { canvas } = await compressImageFile(file, { maxDim: 1024, quality: 0.86 });
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 22);
        this.addPhotoTexture(tex, cleanName);
      } catch {
        // Skip unreadable image file gracefully
      }
    }

    return files.length;
  }

  addPhotoTexture(texture, caption = '') {
    let width = 1.24;
    let height = 1.24;
    if (texture.image && texture.image.width && texture.image.height) {
      const aspect = texture.image.width / texture.image.height;
      if (aspect > 1) height = width / aspect;
      else width = height * aspect;
    }

    const chinExtra = caption ? 0.22 : 0;
    const holder = new THREE.Group();
    const frame = new THREE.Mesh(this.frameGeo, this.frameMat);
    frame.scale.set(width / 1.24, (height + chinExtra) / 1.24, 1);
    frame.position.y = -chinExtra * 0.5;

    const photoGeo = new THREE.PlaneGeometry(width, height);
    const photoMat = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.FrontSide,
      color: 0xb2b2b2,
    });
    const photoFront = new THREE.Mesh(photoGeo, photoMat);
    photoFront.position.z = 0.036;

    const backGeo = new THREE.PlaneGeometry(width, height + chinExtra);
    const photoBack = new THREE.Mesh(backGeo, this.backingMat);
    photoBack.position.set(0, -chinExtra * 0.5, -0.036);
    photoBack.rotation.y = Math.PI;

    holder.add(frame, photoFront, photoBack);

    if (caption) {
      const plateGeo = new THREE.PlaneGeometry(width * 0.94, 0.18);
      const plateMat = new THREE.MeshBasicMaterial({
        map: createCaptionPlateTexture(caption),
        color: 0xc2c2c2,
      });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(0, -height * 0.5 - 0.11, 0.037);
      holder.add(plate);
    }

    const baseScale = 0.85;
    holder.scale.setScalar(baseScale);

    const item = {
      mesh: holder,
      caption,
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

      const y = bottomY + stepY * i + stepY * 0.5;
      const normalizedH = (y + CONFIG.tree.height * 0.5) / CONFIG.tree.height;
      const rCone = Math.max(1.1, CONFIG.tree.radius * (1.0 - normalizedH));
      const rTree = rCone + 2.9;
      const angle = normalizedH * Math.PI * 2 * loops + Math.PI / 4;
      item.posTree.set(Math.cos(angle) * rTree, y, Math.sin(angle) * rTree);

      const ringAngle = (i / count) * Math.PI * 2 + Math.PI / 6;
      item.posTextRing.set(
        Math.cos(ringAngle) * 18.5,
        Math.sin(ringAngle) * 10.5 + 1.5,
        -4.5 + Math.sin(ringAngle * 2) * 1.8
      );
    });
  }

  getCount() {
    return this.items.length;
  }

  getCaptionAt(index) {
    return this.items[index]?.caption || '';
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

    if (mode === 'FOCUS' && focusIdx >= 0 && focusIdx < this.items.length) {
      this.parentGroup.updateMatrixWorld();
      _invMainMatrix.copy(this.parentGroup.matrixWorld).invert();
      const focusDist = Math.min(16, Math.max(11.5, camera.position.z * 0.3));
      _worldTarget.set(0, 1.8, camera.position.z - focusDist).applyMatrix4(_invMainMatrix);
    }

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const isFocused = mode === 'FOCUS' && i === focusIdx;

      if (isFocused) _targetPos.copy(_worldTarget);
      else if (isTextMode) _targetPos.copy(item.posTextRing);
      else if (mode === 'SCATTER' || mode === 'FOCUS') _targetPos.copy(item.posScatter);
      else _targetPos.copy(item.posTree);

      item.mesh.position.lerp(_targetPos, isFocused ? focusMoveAlpha : normalMoveAlpha);

      if (isFocused || isTextMode) {
        item.mesh.lookAt(camera.position);
      } else if (mode === 'SCATTER' || mode === 'FOCUS') {
        item.mesh.rotation.x += item.spin.x * dt;
        item.mesh.rotation.y += item.spin.y * dt;
        item.mesh.rotation.z += item.spin.z * dt;
      } else {
        item.mesh.lookAt(0, item.mesh.position.y, 0);
        item.mesh.rotateY(Math.PI);
      }

      let targetS = item.baseScale;
      if (isFocused) targetS = 4.15;
      else if (mode === 'SCATTER') targetS = item.baseScale * 2.1;
      else if (isTextMode) targetS = item.baseScale * 1.15;
      else if (mode === 'FOCUS') targetS = item.baseScale * 0.72;

      const nextS = damp(item.mesh.scale.x, targetS, 6.5, dt);
      _scaleVec.set(nextS, nextS, nextS);
      item.mesh.scale.lerp(_scaleVec, scaleAlpha);
    }
  }
}
