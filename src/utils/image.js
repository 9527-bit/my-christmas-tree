/**
 * Client-Side Image Downsampling & High-Resolution Greeting Poster Exporter
 * - Downsamples large 12MP+ mobile photos via `createImageBitmap` before GPU texture upload
 *   or Cloudflare R2 upload (cuts VRAM & network payload by ~90%).
 * - Renders & downloads a luxury framed Christmas greeting card PNG from the live 3D scene.
 */

export async function compressImageFile(file, options = {}) {
  const maxDim = options.maxDim ?? 1024;
  const quality = options.quality ?? 0.84;
  const mimeType = options.mimeType ?? 'image/jpeg';

  let bitmap = null;
  try {
    if ('createImageBitmap' in window) {
      bitmap = await createImageBitmap(file);
    }
  } catch {
    bitmap = null;
  }

  let source = bitmap;
  let width = bitmap?.width ?? 0;
  let height = bitmap?.height ?? 0;
  let tempUrl = null;

  if (!source) {
    // Fallback for older browsers or exotic image formats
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
  // Force a synchronous render immediately prior to reading the WebGL drawing buffer
  sceneManager.render();
  const glCanvas = sceneManager.renderer.domElement;

  const w = glCanvas.width;
  const h = glCanvas.height;
  const poster = document.createElement('canvas');
  poster.width = w;
  poster.height = h;
  const ctx = poster.getContext('2d');

  // 1. Base 3D render
  ctx.drawImage(glCanvas, 0, 0, w, h);

  // 1b. Scenic radial film/stage vignette matching active Set Design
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

  // 2. Subtle top & bottom vignette for legible gold typography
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

  // 3. Hairline double luxury frame border
  const pad = Math.round(Math.min(w, h) * 0.032);
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.0022);
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.globalAlpha = 0.25;
  ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);
  ctx.globalAlpha = 1;

  // 4. Header & custom holiday message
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

  // Trigger download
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
