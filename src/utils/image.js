/**
 * Client-Side Image Downsampling, Universal Live Photo / Motion Photo Parser
 * & High-Resolution Greeting Poster Exporter
 *
 * Supports 3 Live Photo (`实况照片`) formats automatically:
 * 1) Android Motion Photos (Xiaomi / Huawei / OPPO / vivo / Samsung / Pixel single `.jpg` with embedded MP4 trailer)
 * 2) Paired Apple Live Photos (`IMG_1234.JPG` + `IMG_1234.MOV` selected together from Mac / Files / folder)
 * 3) Direct short video clips (`.mov` / `.mp4` / `.webm`, including iOS Photos "Save as Video" Live Photos)
 */

const VALID_MP4_BRANDS = new Set([
  'mp41',
  'mp42',
  'isom',
  'iso2',
  'iso4',
  'iso5',
  'avc1',
  'hvc1',
  'qt  ',
  'M4V ',
  'MSNV',
  '3gp4',
  '3gp5',
]);

const MAX_LIVE_VIDEO_BYTES = 8 * 1024 * 1024; // 8 MB cloud upload cap per Live Photo video

function getFileStem(filename = '') {
  return filename.replace(/\.[^.]+$/, '');
}

function isImageCandidate(file) {
  if (!file) return false;
  if (file.type?.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name || '');
}

function isHeicCandidate(file) {
  if (!file) return false;
  if (/image\/hei[cf]/i.test(file.type || '')) return true;
  return /\.(heic|heif)$/i.test(file.name || '');
}

function isVideoCandidate(file) {
  if (!file) return false;
  if (file.type?.startsWith('video/')) return true;
  return /\.(mov|mp4|m4v|webm)$/i.test(file.name || '');
}

function inferVideoMime(file) {
  if (file.type && file.type.startsWith('video/')) {
    if (file.type === 'video/x-m4v') return 'video/mp4';
    return file.type;
  }
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.webm')) return 'video/webm';
  return 'video/mp4';
}

/**
 * Scans a JPEG file's binary bytes for an embedded Android Motion Photo MP4 stream.
 * Returns a sliced `Blob` (`video/mp4`) if found, or `null` if it's a normal static JPEG.
 */
export async function extractEmbeddedMotionVideo(file) {
  if (!file || file.size < 32 * 1024 || file.size > 35 * 1024 * 1024) return null;
  const isJpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name || '');
  if (!isJpeg) return null;

  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    // Verify JPEG SOI marker (0xFF 0xD8) so we never mistake an HEIC header's `ftyp` at byte 4
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

    // Embedded Motion Photo MP4 sits after the primary JPEG payload (start scanning after 4 KB)
    const limit = bytes.length - 16;
    for (let i = 4096; i < limit; i++) {
      // Match ASCII 'ftyp' (0x66 0x74 0x79 0x70)
      if (
        bytes[i] === 0x66 &&
        bytes[i + 1] === 0x74 &&
        bytes[i + 2] === 0x79 &&
        bytes[i + 3] === 0x70
      ) {
        const boxStart = i - 4;
        const boxSize =
          ((bytes[boxStart] << 24) >>> 0) +
          (bytes[boxStart + 1] << 16) +
          (bytes[boxStart + 2] << 8) +
          bytes[boxStart + 3];
        if (boxSize < 16 || boxSize > 128) continue;

        const brand = String.fromCharCode(
          bytes[i + 4],
          bytes[i + 5],
          bytes[i + 6],
          bytes[i + 7]
        );
        if (!VALID_MP4_BRANDS.has(brand)) continue;

        const mp4Length = bytes.length - boxStart;
        if (mp4Length < 8 * 1024) continue;
        return file.slice(boxStart, file.size, 'video/mp4');
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Extracts a downsampled 1024px JPEG cover frame & dimensions from a video Blob/File
 */
export async function extractVideoCoverFrame(videoBlob, { maxDim = 1024, quality = 0.84 } = {}) {
  const objectUrl = URL.createObjectURL(videoBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Video metadata timeout')), 6000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Unplayable video'));
      };
    });

    // Seek slightly past 0.0s (e.g. 0.08s) to avoid dark fade-in frames if possible
    if (Number.isFinite(video.duration) && video.duration > 0.15) {
      video.currentTime = 0.08;
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 400);
        video.onseeked = () => {
          clearTimeout(t);
          resolve();
        };
      });
    }

    const vw = video.videoWidth || 720;
    const vh = video.videoHeight || 960;
    const scale = Math.min(1, maxDim / Math.max(vw, vh, 1));
    const targetW = Math.max(1, Math.round(vw * scale));
    const targetH = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return {
      blob,
      canvas,
      width: targetW,
      height: targetH,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Parses a mixed selection of images, paired Live Photos (`.jpg + .mov`),
 * Android Motion Photos (`.jpg` with embedded MP4), and standalone short videos (`.mov/.mp4`)
 * into normalized gallery/gift items:
 * `{ caption, coverBlob, coverCanvas, width, height, isLive, videoBlob, videoMime }`
 */
export async function parseMediaInputs(fileList, { maxItems = 24, maxDim = 1024, quality = 0.84 } = {}) {
  const rawFiles = Array.from(fileList || []);
  if (!rawFiles.length) return [];

  const imagesByStem = new Map();
  const videosByStem = new Map();
  const orderedStems = [];

  for (const file of rawFiles) {
    const isImg = isImageCandidate(file);
    const isVid = !isImg && isVideoCandidate(file);
    if (!isImg && !isVid) continue;

    const rawStem = getFileStem(file.name || 'memory');
    const key = rawStem.trim().toLowerCase();
    if (!imagesByStem.has(key) && !videosByStem.has(key)) {
      orderedStems.push({ key, cleanName: rawStem.replace(/[_-]+/g, ' ').trim().slice(0, 22) });
    }
    if (isImg && !imagesByStem.has(key)) imagesByStem.set(key, file);
    if (isVid && !videosByStem.has(key)) videosByStem.set(key, file);
  }

  const results = [];
  let unsupportedHeicCount = 0;

  for (const { key, cleanName } of orderedStems) {
    if (results.length >= maxItems) break;

    const imgFile = imagesByStem.get(key) || null;
    const vidFile = videosByStem.get(key) || null;

    try {
      if (imgFile && vidFile) {
        // 1) Paired Apple / Mac Live Photo (e.g. IMG_001.HEIC/.JPG + IMG_001.MOV)
        // If a non-Safari browser (Chrome/Edge) cannot decode .HEIC directly, fall back to extracting cover from .MOV!
        let cover = null;
        try {
          cover = await compressImageFile(imgFile, { maxDim, quality });
        } catch {
          cover = await extractVideoCoverFrame(vidFile, { maxDim, quality });
        }
        results.push({
          caption: cleanName,
          coverBlob: cover.blob,
          coverCanvas: cover.canvas,
          width: cover.width,
          height: cover.height,
          isLive: true,
          videoBlob: vidFile,
          videoMime: inferVideoMime(vidFile),
          cloudVideoEligible: vidFile.size <= MAX_LIVE_VIDEO_BYTES,
        });
      } else if (imgFile) {
        // 2) Single image — check for Android embedded Motion Photo MP4 first!
        const [cover, embeddedVideo] = await Promise.all([
          compressImageFile(imgFile, { maxDim, quality }),
          extractEmbeddedMotionVideo(imgFile),
        ]);
        results.push({
          caption: cleanName,
          coverBlob: cover.blob,
          coverCanvas: cover.canvas,
          width: cover.width,
          height: cover.height,
          isLive: Boolean(embeddedVideo),
          videoBlob: embeddedVideo,
          videoMime: embeddedVideo ? 'video/mp4' : '',
          cloudVideoEligible: Boolean(embeddedVideo && embeddedVideo.size <= MAX_LIVE_VIDEO_BYTES),
        });
      } else if (vidFile) {
        // 3) Standalone short video / iOS Live Photo "Saved as Video" (.mov / .mp4)
        const cover = await extractVideoCoverFrame(vidFile, { maxDim, quality });
        results.push({
          caption: cleanName,
          coverBlob: cover.blob,
          coverCanvas: cover.canvas,
          width: cover.width,
          height: cover.height,
          isLive: true,
          videoBlob: vidFile,
          videoMime: inferVideoMime(vidFile),
          cloudVideoEligible: vidFile.size <= MAX_LIVE_VIDEO_BYTES,
        });
      }
    } catch {
      if (imgFile && !vidFile && isHeicCandidate(imgFile)) {
        unsupportedHeicCount += 1;
      }
    }
  }

  results.unsupportedHeicCount = unsupportedHeicCount;
  return results;
}

export async function compressImageFile(file, options = {}) {
  const maxDim = options.maxDim ?? 1024;
  const quality = options.quality ?? 0.84;
  const mimeType = options.mimeType ?? 'image/jpeg';

  let bitmap = null;
  try {
    if ('createImageBitmap' in window) {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    }
  } catch {
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      bitmap = null;
    }
  }

  let source = bitmap;
  let width = bitmap?.width ?? 0;
  let height = bitmap?.height ?? 0;
  let tempUrl = null;

  if (!source) {
    tempUrl = URL.createObjectURL(file);
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = tempUrl;
    });
    width = source.naturalWidth || source.width;
    height = source.naturalHeight || source.height;
  }

  try {
    const scale = Math.min(1, maxDim / Math.max(width, height, 1));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality));
    return {
      blob: blob || file,
      canvas,
      width: targetW,
      height: targetH,
    };
  } finally {
    bitmap?.close?.();
    if (tempUrl) URL.revokeObjectURL(tempUrl);
  }
}

/**
 * Capture the live 3D WebGL frame and composite a luxury holiday poster card for download
 */
export function exportHolidayPoster({ sceneManager, titleText, subtitleText, accentHex = '#e2bf65' }) {
  sceneManager.render();
  const glCanvas = sceneManager.renderer.domElement;

  const w = glCanvas.width;
  const h = glCanvas.height;
  const poster = document.createElement('canvas');
  poster.width = w;
  poster.height = h;
  const ctx = poster.getContext('2d');

  ctx.drawImage(glCanvas, 0, 0, w, h);

  const vig = sceneManager.vignetteStrength ?? 0.34;
  if (vig > 0.02) {
    const rad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.48,
      Math.min(w, h) * 0.28,
      w * 0.5,
      h * 0.5,
      Math.hypot(w, h) * 0.54
    );
    rad.addColorStop(0, 'rgba(2, 5, 14, 0)');
    rad.addColorStop(1, `rgba(2, 5, 14, ${Math.min(0.85, vig * 0.95).toFixed(2)})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);
  }

  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.22);
  topGrad.addColorStop(0, 'rgba(3, 7, 18, 0.72)');
  topGrad.addColorStop(1, 'rgba(3, 7, 18, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.22);

  const botGrad = ctx.createLinearGradient(0, h * 0.76, 0, h);
  botGrad.addColorStop(0, 'rgba(3, 7, 18, 0)');
  botGrad.addColorStop(1, 'rgba(3, 7, 18, 0.82)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.76, w, h * 0.24);

  const pad = Math.round(Math.min(w, h) * 0.032);
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.0022);
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.globalAlpha = 0.25;
  ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);
  ctx.globalAlpha = 1;

  const titleSize = Math.round(Math.min(w * 0.068, h * 0.062));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6dc';
  ctx.font = `600 ${titleSize}px "Cinzel", Georgia, serif`;
  ctx.fillText(titleText || 'MERRY CHRISTMAS', w / 2, pad + titleSize * 1.35);

  if (subtitleText) {
    const subSize = Math.max(16, Math.round(titleSize * 0.36));
    ctx.fillStyle = accentHex;
    ctx.font = `400 ${subSize}px ui-sans-serif, "PingFang SC", sans-serif`;
    ctx.fillText(subtitleText.slice(0, 72), w / 2, h - pad - subSize * 1.7);
  }

  const wmSize = Math.max(12, Math.round(titleSize * 0.24));
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#f6f2e8';
  ctx.font = `400 ${wmSize}px "Cinzel", Georgia, serif`;
  ctx.fillText('GRAND LUXURY EDITION · CHRISTMAS-TREE.19980715.XYZ', w / 2, h - pad - wmSize * 0.55);
  ctx.globalAlpha = 1;

  poster.toBlob(
    (blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Merry-Christmas-${Date.now().toString().slice(-5)}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    },
    'image/jpeg',
    0.93
  );
}
