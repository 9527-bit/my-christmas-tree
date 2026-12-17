/**
 * 3D Artisanal Slender Walnut Wood Picture Frame & Live Photo (`实况照片`) Gallery (5.1 Edition)
 *
 * - True 4-bar mitered 3D Walnut Wood Picture Frames (`border = 0.044`) with procedural wood-grain
 *   albedo + fiber bump map, recessed inner rabbet, warm antique-brass inner liner, and wood backplate
 *   (eliminates thick white Polaroid slabs while keeping uniform slender borders on ALL aspect ratios!)
 * - Equal-visual-area sizing for Portrait (`9:16`, `3:4`), Square (`1:1`), and Landscape (`4:3`, `16:9`, `21:9`)
 * - Viewport-aware `FOCUS` (`特写`) frustum fitting so wide landscape photos never clip on mobile portrait
 *   and tall portrait photos never collide with top/bottom HUD on desktop widescreen
 * - Full 3D Live Photo (`THREE.VideoTexture`) support with frosted-gold `◉ 实况 LIVE` badge
 */

import * as THREE from 'three';
import { CONFIG, THEMES } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint } from '../utils/math.js';
import { createFallbackCardTexture } from '../utils/textures.js';
import { parseMediaInputs } from '../utils/image.js';

const _targetPos = new THREE.Vector3();
const _worldTarget = new THREE.Vector3();
const _invMainMatrix = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();

const FRAME_BORDER = 0.044; // Slender, realistic uniform wood molding width
const FRAME_DEPTH = 0.054;  // True 3D wood profile depth
const INNER_TRIM = 0.008;   // Delicate warm-brass inner fillet

const FALLBACK_CARDS = [
  { title: 'MERRY', subtitle: 'CHRISTMAS 2026', palette: ['#16263d', '#09111f', '#e5c158'] },
  { title: 'WINTER', subtitle: 'MAGIC & LIGHT', palette: ['#112f3b', '#06151f', '#8ee5f5'] },
  { title: 'WARM', subtitle: 'HOLIDAY WISHES', palette: ['#3b1220', '#14050b', '#f2b880'] },
];

/**
 * Generates procedural warm American Walnut wood-grain albedo + micro-fiber bump textures
 * in both horizontal-grain (top/bottom rails) and vertical-grain (left/right stiles) orientations.
 */
function createWalnutWoodMaterials() {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;

      // Layered longitudinal walnut wood grain running along X axis
      const ringWave =
        Math.sin(ny * 38.0 + Math.sin(nx * 6.28318) * 1.6) * 0.5 +
        Math.sin(ny * 92.0 + Math.cos(nx * 12.566) * 0.9) * 0.3 +
        Math.sin(ny * 210.0 + nx * 18.85) * 0.2;

      // Fine wood pore fibers
      const poreHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const finePore = (poreHash - Math.floor(poreHash) - 0.5) * 0.16;

      const grain = Math.max(-1, Math.min(1, ringWave + finePore));
      const t = grain * 0.5 + 0.5; // 0..1

      // Rich satin walnut palette: deep espresso grain lines (#361e10) -> warm walnut heartwood (#754829)
      const r = Math.round(54 + t * 66);
      const g = Math.round(30 + t * 43);
      const b = Math.round(16 + t * 25);

      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      const bumpVal = Math.round(128 + grain * 95);
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const makeTexPair = (rotate90) => {
    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bump = new THREE.CanvasTexture(bumpCanvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;

    if (rotate90) {
      map.center.set(0.5, 0.5);
      map.rotation = Math.PI * 0.5;
      bump.center.set(0.5, 0.5);
      bump.rotation = Math.PI * 0.5;
    }
    return { map, bump };
  };

  const horiz = makeTexPair(false);
  const vert = makeTexPair(true);

  const matCommon = {
    roughness: 0.58,
    metalness: 0.05,
    bumpScale: 0.014,
    envMapIntensity: 0.28,
  };

  return {
    railMat: new THREE.MeshStandardMaterial({
      ...matCommon,
      map: horiz.map,
      bumpMap: horiz.bump,
    }),
    stileMat: new THREE.MeshStandardMaterial({
      ...matCommon,
      map: vert.map,
      bumpMap: vert.bump,
    }),
    backMat: new THREE.MeshStandardMaterial({
      ...matCommon,
      color: 0xc8b29e,
      map: vert.map,
      roughness: 0.76,
      bumpScale: 0.008,
    }),
    brassTrimMat: new THREE.MeshStandardMaterial({
      color: 0xcfa358,
      metalness: 0.74,
      roughness: 0.36,
      envMapIntensity: 0.45,
    }),
  };
}

function createCaptionPlaqueTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');

  ctx.beginPath();
  ctx.roundRect(3, 3, 434, 62, 14);
  ctx.fillStyle = 'rgba(26, 16, 10, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(218, 175, 102, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f8e6be';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 26px "Cinzel", "PingFang SC", Georgia, serif';
  ctx.fillText(text.slice(0, 24), 220, 35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLiveBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');

  const r = 34;
  ctx.beginPath();
  ctx.roundRect(4, 4, 232, 68, r);
  ctx.fillStyle = 'rgba(14, 12, 10, 0.74)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 226, 138, 0.72)';
  ctx.stroke();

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

  ctx.fillStyle = '#fff6dc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 27px ui-sans-serif, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('实况 LIVE', 72, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Equal-visual-area sizing so Portrait (3:4, 9:16), Square (1:1), and Landscape (4:3, 16:9)
 * all share balanced visual weight on the tree with identical slender wood borders!
 */
function computeBalancedPhotoSize(texture) {
  const targetArea = 1.28;
  let aspect = 1.0;
  const img = texture?.image;
  const rawW = img?.videoWidth || img?.naturalWidth || img?.width || 0;
  const rawH = img?.videoHeight || img?.naturalHeight || img?.height || 0;
  if (rawW > 0 && rawH > 0) {
    aspect = THREE.MathUtils.clamp(rawW / rawH, 0.44, 2.28);
  }
  const width = Math.sqrt(targetArea * aspect);
  const height = Math.sqrt(targetArea / aspect);
  return { width, height, aspect };
}

export class PhotoGallery {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.items = [];
    this.onCountChange = null;
    this.currentThemeId = CONFIG.defaults.theme;

    this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.woodMats = createWalnutWoodMaterials();

    this.liveBadgeGeo = new THREE.PlaneGeometry(0.32, 0.102);
    this.liveBadgeMat = new THREE.MeshBasicMaterial({
      map: createLiveBadgeTexture(),
      transparent: true,
      depthWrite: false,
    });

    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');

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
    const theme = THEMES[this.currentThemeId] ?? THEMES.aurora;
    // Subtly harmonize the inner antique-brass fillet with the active theme's gold tone
    this.woodMats.brassTrimMat.color.setHex(0xcfa358).lerp(new THREE.Color(theme.gold), 0.25);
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
      const caption = typeof entry === 'string' ? '' : entry.caption || '';
      const videoUrl = typeof entry === 'object' && entry.videoUrl ? entry.videoUrl : '';
      this.#loadUrlWithFallback({ url, caption, videoUrl }, idx);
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
    const unsupportedHeicCount = parsedItems.unsupportedHeicCount || 0;
    if (!parsedItems.length) return { total: 0, liveCount: 0, unsupportedHeicCount };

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

    return { total: parsedItems.length, liveCount, unsupportedHeicCount };
  }

  /**
   * Builds a true 4-bar slender walnut wood frame around (width × height)
   * so portrait & landscape photos always have uniform, realistic wood moldings.
   */
  #buildWoodFrameMeshes(holder, width, height) {
    const b = FRAME_BORDER;
    const d = FRAME_DEPTH;
    const outerW = width + b * 2;
    const outerH = height + b * 2;
    const zFrameCenter = 0.008;

    // Top & Bottom Horizontal-Grain Walnut Rails
    const topRail = new THREE.Mesh(this.unitBoxGeo, this.woodMats.railMat);
    topRail.scale.set(outerW, b, d);
    topRail.position.set(0, height * 0.5 + b * 0.5, zFrameCenter);

    const botRail = new THREE.Mesh(this.unitBoxGeo, this.woodMats.railMat);
    botRail.scale.set(outerW, b, d);
    botRail.position.set(0, -height * 0.5 - b * 0.5, zFrameCenter);

    // Left & Right Vertical-Grain Walnut Stiles
    const leftStile = new THREE.Mesh(this.unitBoxGeo, this.woodMats.stileMat);
    leftStile.scale.set(b, height, d);
    leftStile.position.set(-width * 0.5 - b * 0.5, 0, zFrameCenter);

    const rightStile = new THREE.Mesh(this.unitBoxGeo, this.woodMats.stileMat);
    rightStile.scale.set(b, height, d);
    rightStile.position.set(width * 0.5 + b * 0.5, 0, zFrameCenter);

    // Delicate 1mm Antique-Brass Inner Fillet Liner inside the wood rabbet
    const t = INNER_TRIM;
    const zTrim = 0.022;
    const trimTop = new THREE.Mesh(this.unitBoxGeo, this.woodMats.brassTrimMat);
    trimTop.scale.set(width + t * 2, t, 0.012);
    trimTop.position.set(0, height * 0.5 + t * 0.5, zTrim);

    const trimBot = new THREE.Mesh(this.unitBoxGeo, this.woodMats.brassTrimMat);
    trimBot.scale.set(width + t * 2, t, 0.012);
    trimBot.position.set(0, -height * 0.5 - t * 0.5, zTrim);

    const trimLeft = new THREE.Mesh(this.unitBoxGeo, this.woodMats.brassTrimMat);
    trimLeft.scale.set(t, height, 0.012);
    trimLeft.position.set(-width * 0.5 - t * 0.5, 0, zTrim);

    const trimRight = new THREE.Mesh(this.unitBoxGeo, this.woodMats.brassTrimMat);
    trimRight.scale.set(t, height, 0.012);
    trimRight.position.set(width * 0.5 + t * 0.5, 0, zTrim);

    // Solid Dark-Walnut Wood Backboard (no grey/white slab when seen from behind!)
    const backBoard = new THREE.Mesh(this.unitBoxGeo, this.woodMats.backMat);
    backBoard.scale.set(outerW - 0.008, outerH - 0.008, 0.016);
    backBoard.position.set(0, 0, -0.011);

    holder.add(
      topRail,
      botRail,
      leftStile,
      rightStile,
      trimTop,
      trimBot,
      trimLeft,
      trimRight,
      backBoard
    );

    return { outerW, outerH };
  }

  addPhotoTexture(texture, caption = '', { isLive = false } = {}) {
    const { width, height } = computeBalancedPhotoSize(texture);
    const holder = new THREE.Group();

    const { outerW, outerH } = this.#buildWoodFrameMeshes(holder, width, height);

    // Photo recessed slightly inside the walnut molding lip (z = 0.019 vs wood face z = 0.035)
    const photoGeo = new THREE.PlaneGeometry(width + 0.004, height + 0.004);
    const photoMat = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.FrontSide,
      color: 0xb8b8b8,
    });
    const photoFront = new THREE.Mesh(photoGeo, photoMat);
    photoFront.position.z = 0.019;
    holder.add(photoFront);

    if (isLive) {
      const badge = new THREE.Mesh(this.liveBadgeGeo, this.liveBadgeMat);
      badge.position.set(-width * 0.5 + 0.19, height * 0.5 - 0.08, 0.025);
      holder.add(badge);
    }

    if (caption) {
      const plaqueW = Math.min(width * 0.82, 0.86);
      const plaqueH = plaqueW * (68 / 440);
      const plateGeo = new THREE.PlaneGeometry(plaqueW, plaqueH);
      const plateMat = new THREE.MeshBasicMaterial({
        map: createCaptionPlaqueTexture(caption),
        transparent: true,
        color: 0xd0d0d0,
      });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(0, -height * 0.5 - FRAME_BORDER * 0.45, 0.038);
      holder.add(plate);
    }

    const baseScale = 0.86;
    holder.scale.setScalar(baseScale);

    const item = {
      mesh: holder,
      photoMat,
      caption,
      isLive,
      outerW,
      outerH,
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

    const treeH = CONFIG.tree.height * 0.84;
    const bottomY = -treeH * 0.5;
    const stepY = treeH / count;
    const loops = 3;

    this.items.forEach((item, i) => {
      item.mesh.userData.photoIndex = i;

      const y = bottomY + stepY * i + stepY * 0.5;
      const normalizedH = (y + CONFIG.tree.height * 0.5) / CONFIG.tree.height;
      const rCone = Math.max(1.1, CONFIG.tree.radius * (1.0 - normalizedH));
      const rTree = rCone + 2.7;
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

  /**
   * Computes a viewport-safe Focus scale so both tall portrait (9:16, 3:4) and
   * wide landscape (16:9, 4:3) wooden frames fit comfortably on mobile & desktop screens.
   */
  #computeFocusScale(item, camera, focusDist) {
    const halfFovRad = THREE.MathUtils.degToRad((camera.fov || 42) * 0.5);
    const visH = 2 * focusDist * Math.tan(halfFovRad);
    const visW = visH * (camera.aspect || 1);

    const maxAllowedW = visW * 0.78;
    const maxAllowedH = visH * 0.56;
    return THREE.MathUtils.clamp(
      Math.min(maxAllowedW / Math.max(0.4, item.outerW), maxAllowedH / Math.max(0.4, item.outerH)),
      1.8,
      4.55
    );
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

    const focusDist = Math.min(16, Math.max(11.5, camera.position.z * 0.3));
    if (mode === 'FOCUS' && focusIdx >= 0 && focusIdx < this.items.length) {
      this.parentGroup.updateMatrixWorld();
      _invMainMatrix.copy(this.parentGroup.matrixWorld).invert();
      _worldTarget.set(0, 1.35, camera.position.z - focusDist).applyMatrix4(_invMainMatrix);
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
      if (isFocused) {
        targetS = this.#computeFocusScale(item, camera, focusDist) * (1 + item.livePulse * 0.05);
      } else if (mode === 'SCATTER') {
        targetS = item.baseScale * 1.95;
      } else if (isTextMode) {
        targetS = item.baseScale * 1.12;
      } else if (mode === 'FOCUS') {
        targetS = item.baseScale * 0.72;
      }

      const nextS = damp(item.mesh.scale.x, targetS, 6.5, dt);
      _scaleVec.set(nextS, nextS, nextS);
      item.mesh.scale.lerp(_scaleVec, scaleAlpha);
    }
  }
}
