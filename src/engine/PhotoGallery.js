/**
 * 3D Framed Polaroid & Live Photo (`实况照片`) Gallery Wall (4.2 Edition)
 * - Supports static photos AND dynamic 3D Live Photos (`THREE.VideoTexture`) with `◉ 实况` badge:
 *   1) Android Motion Photos (auto-extracted embedded MP4 from `.jpg`)
 *   2) Paired Apple Live Photos (`IMG_xxxx.JPG` + `IMG_xxxx.MOV`)
 *   3) Direct short video clips (`.mov` / `.mp4` / `.webm`, including iOS "Save as Video" Live Photos)
 * - Automatic client-side `createImageBitmap` downsampling to 1024px (prevents mobile VRAM crashes)
 * - Instant static cover display with seamless hot-swap to `VideoTexture` once buffered (zero black frames!)
 */

import * as THREE from 'three';
import { CONFIG, PARTICLE_STAGE_PROFILE, THEMES } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint } from '../utils/math.js';
import { createFallbackCardTexture } from '../utils/textures.js';
import { parseMediaInputs } from '../utils/image.js';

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

function createLiveBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');

  // Rounded frosted pill
  const r = 34;
  ctx.beginPath();
  ctx.roundRect(4, 4, 232, 68, r);
  ctx.fillStyle = 'rgba(10, 16, 28, 0.78)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 226, 138, 0.75)';
  ctx.stroke();

  // Concentric Live Photo icon rings
  const cx = 44;
  const cy = 38;
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffe28a';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([4, 3.5]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe28a';
  ctx.fill();

  // Label text
  ctx.fillStyle = '#fff6dc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 28px ui-sans-serif, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('实况 LIVE', 72, 39);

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
    this.currentThemeId = CONFIG.defaults.theme;

    this.frameGeo = new THREE.BoxGeometry(1.42, 1.42, 0.06);
    this.frameMat = new THREE.MeshStandardMaterial({
      color: THEMES.aurora.gold,
      metalness: 0.84,
      roughness: 0.34,
      envMapIntensity: PARTICLE_STAGE_PROFILE.materials.frameEnv,
    });
    this.backingMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.85,
      metalness: 0.15,
    });

    this.liveBadgeGeo = new THREE.PlaneGeometry(0.36, 0.114);
    this.liveBadgeMat = new THREE.MeshBasicMaterial({
      map: createLiveBadgeTexture(),
      transparent: true,
      depthWrite: false,
    });

    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');

    // Resume any paused Live Photo videos when browser tab becomes active again
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        for (const item of this.items) {
          item.videoEl?.play?.().catch(() => {});
        }
      }
    });
  }

  applyTheme(themeId) {
    this.currentThemeId = THEMES[themeId] ? themeId : 'aurora';
    this.#syncFrameColor();
  }

  #syncFrameColor() {
    const theme = THEMES[this.currentThemeId] ?? THEMES.aurora;
    this.frameMat.color.setHex(0xd8e8f8).lerp(new THREE.Color(theme.gold), 0.45);
  }

  #disposeItemMedia(item) {
    if (item.videoEl) {
      item.videoEl.pause();
      item.videoEl.removeAttribute('src');
      item.videoEl.load();
      item.videoEl = null;
    }
    if (item.videoTexture) {
      item.videoTexture.dispose();
      item.videoTexture = null;
    }
    if (item.ownedVideoUrl) {
      URL.revokeObjectURL(item.ownedVideoUrl);
      item.ownedVideoUrl = null;
    }
  }

  clearAll() {
    for (const item of this.items) {
      this.#disposeItemMedia(item);
      this.group.remove(item.mesh);
    }
    this.items = [];
    this.onCountChange?.(0);
  }

  preloadDefaults() {
    CONFIG.preloadImages.forEach((entry, idx) => {
      const url = typeof entry === 'string' ? entry : entry.url;
      const caption = typeof entry === 'string' ? '' : entry.caption;
      this.#loadUrlWithFallback({ url, caption }, idx);
    });
  }

  loadGiftPhotos(photoEntries) {
    if (!Array.isArray(photoEntries) || photoEntries.length === 0) {
      this.preloadDefaults();
      return;
    }
    this.clearAll();
    photoEntries.forEach((entry, idx) => {
      this.#loadUrlWithFallback(
        {
          url: entry.url,
          caption: entry.caption || '',
          videoUrl: entry.videoUrl || '',
        },
        idx
      );
    });
  }

  #loadUrlWithFallback({ url, caption = '', videoUrl = '' }, idx) {
    this.textureLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const item = this.addPhotoTexture(tex, caption, { isLive: Boolean(videoUrl) });
        if (videoUrl) {
          this.#attachLiveVideo(item, videoUrl, false);
        }
      },
      undefined,
      () => {
        const card = FALLBACK_CARDS[idx % FALLBACK_CARDS.length];
        const fallbackTex = createFallbackCardTexture(card.title, card.subtitle, card.palette);
        const item = this.addPhotoTexture(fallbackTex, caption || card.subtitle, {
          isLive: Boolean(videoUrl),
        });
        if (videoUrl) {
          this.#attachLiveVideo(item, videoUrl, false);
        }
      }
    );
  }

  #attachLiveVideo(item, videoUrl, isOwnedObjectUrl = false) {
    if (!item || !videoUrl) return;
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';
    if (!videoUrl.startsWith('blob:')) {
      video.crossOrigin = 'anonymous';
    }
    video.src = videoUrl;

    item.videoEl = video;
    item.ownedVideoUrl = isOwnedObjectUrl ? videoUrl : null;

    let swapped = false;
    const activateVideoTexture = () => {
      if (swapped || !item.videoEl) return;
      swapped = true;
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      vTex.generateMipmaps = false;

      item.videoTexture = vTex;
      item.photoMat.map = vTex;
      item.photoMat.needsUpdate = true;
      video.play().catch(() => {});
    };

    video.addEventListener('loadeddata', activateVideoTexture, { once: true });
    video.addEventListener(
      'error',
      () => {
        // Keep static cover texture intact if browser lacks codec support
      },
      { once: true }
    );
    video.load();
  }

  async addPhotoFiles(fileList) {
    const parsedItems = await parseMediaInputs(fileList, { maxItems: 30, maxDim: 1024, quality: 0.86 });
    if (!parsedItems.length) return { total: 0, liveCount: 0 };

    let liveCount = 0;
    for (const entry of parsedItems) {
      const tex = new THREE.CanvasTexture(entry.coverCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const item = this.addPhotoTexture(tex, entry.caption, { isLive: entry.isLive });

      if (entry.isLive && entry.videoBlob) {
        liveCount += 1;
        const videoObjUrl = URL.createObjectURL(entry.videoBlob);
        this.#attachLiveVideo(item, videoObjUrl, true);
      }
    }

    return { total: parsedItems.length, liveCount };
  }

  addPhotoTexture(texture, caption = '', { isLive = false } = {}) {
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

    // Mount frosted-gold `◉ 实况 LIVE` badge on top-left corner of Live Photos
    if (isLive) {
      const badge = new THREE.Mesh(this.liveBadgeGeo, this.liveBadgeMat);
      badge.position.set(-width * 0.5 + 0.22, height * 0.5 - 0.095, 0.039);
      holder.add(badge);
    }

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
      photoMat,
      caption,
      isLive,
      livePulse: 0,
      videoEl: null,
      videoTexture: null,
      ownedVideoUrl: null,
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
    return item;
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

  isLiveAt(index) {
    return Boolean(this.items[index]?.isLive);
  }

  /**
   * Triggers a gentle Apple Live-Photo replay & optical micro-bounce when focused
   */
  notifyFocus(index) {
    const item = this.items[index];
    if (!item) return;
    if (item.isLive && item.videoEl) {
      try {
        item.videoEl.currentTime = 0;
      } catch {
        // Ignore seek before metadata ready
      }
      item.videoEl.play().catch(() => {});
      item.livePulse = 1.0;
    }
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

      if (item.livePulse > 0.005) {
        item.livePulse = damp(item.livePulse, 0, 3.6, dt);
      } else {
        item.livePulse = 0;
      }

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
      if (isFocused) targetS = 4.15 * (1 + item.livePulse * 0.055);
      else if (mode === 'SCATTER') targetS = item.baseScale * 2.1;
      else if (isTextMode) targetS = item.baseScale * 1.15;
      else if (mode === 'FOCUS') targetS = item.baseScale * 0.72;

      const nextS = damp(item.mesh.scale.x, targetS, 6.5, dt);
      _scaleVec.set(nextS, nextS, nextS);
      item.mesh.scale.lerp(_scaleVec, scaleAlpha);
    }
  }
}
