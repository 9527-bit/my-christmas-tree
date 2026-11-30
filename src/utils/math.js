/**
 * Math helpers, frame-rate-independent damping, and offscreen Canvas 3D text sampler
 */

import * as THREE from 'three';

/**
 * Exact frame-rate-independent exponential smoothing factor.
 * Safe across 60Hz / 120Hz / 144Hz monitors and background tab resumes.
 */
export function dampAlpha(lambda, dt) {
  return 1 - Math.exp(-lambda * dt);
}

export function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, dampAlpha(lambda, dt));
}

export function clampDt(dt) {
  return Math.min(Math.max(dt, 0.0001), 0.05);
}

/**
 * Generate uniformly distributed 3D coordinates sculpted from arbitrary text
 * (numbers, words, emoji, CJK). Shuffles valid pixels so particles cover
 * every glyph evenly rather than crowding top rows.
 */
export function generateTextPositions(text, count, options = {}) {
  const cleanText = (text || '★').trim().slice(0, 12) || '★';
  const maxWidthWorld = options.maxWidth ?? 26;
  const maxHeightWorld = options.maxHeight ?? 14;
  const depthSpread = options.depth ?? 2.2;

  const canvas = document.createElement('canvas');
  const cw = 512;
  const ch = 220;
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // Adapt font size to fit canvas comfortably regardless of string length
  let fontSize = 156;
  const fontFamily = '"Cinzel", "PingFang SC", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  while (fontSize > 42) {
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    const metrics = ctx.measureText(cleanText);
    if (metrics.width <= cw * 0.86) break;
    fontSize -= 8;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cleanText, cw / 2, ch / 2 + fontSize * 0.04);

  const { data } = ctx.getImageData(0, 0, cw, ch);
  const points = [];
  let minX = cw;
  let maxX = 0;
  let minY = ch;
  let maxY = 0;

  // Step by 2 pixels for fast, crisp sampling
  for (let y = 0; y < ch; y += 2) {
    for (let x = 0; x < cw; x += 2) {
      const alpha = data[(y * cw + x) * 4 + 3];
      if (alpha > 110) {
        points.push(x, y);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const numPixels = points.length / 2;
  const out = new Float32Array(count * 3);

  if (numPixels === 0) {
    // Fallback golden circle if font rendered nothing
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      out[i * 3] = Math.cos(a) * 8;
      out[i * 3 + 1] = Math.sin(a) * 8 + 1.5;
      out[i * 3 + 2] = (Math.random() - 0.5) * depthSpread;
    }
    return out;
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  const scale = Math.min(maxWidthWorld / spanX, maxHeightWorld / spanY);

  // Build deterministic-ish shuffled index order via Fisher-Yates
  const indices = new Uint32Array(numPixels);
  for (let i = 0; i < numPixels; i++) indices[i] = i;
  for (let i = numPixels - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  for (let i = 0; i < count; i++) {
    const idx = indices[i % numPixels];
    const px = points[idx * 2];
    const py = points[idx * 2 + 1];
    // Slight jitter prevents moiré grids when particles outnumber sampled pixels
    const jitter = i >= numPixels ? 0.28 : 0.08;
    out[i * 3] = (px - centerX) * scale + (Math.random() - 0.5) * jitter;
    out[i * 3 + 1] = -(py - centerY) * scale + 1.5 + (Math.random() - 0.5) * jitter;
    out[i * 3 + 2] = (Math.random() - 0.5) * depthSpread;
  }

  return out;
}

/**
 * Sample a point on a festive tapered Christmas tree cone with golden-angle spiral clustering
 */
export function sampleTreeConePoint(out, index, total, height, maxRadius, radialBias = 1.0, layerFactor = 0.0) {
  const halfH = height * 0.5;
  // Slight bottom bias for fuller base
  const t = Math.pow((index + Math.random() * 0.85) / total, 0.82);
  const y = t * height - halfH;

  // Optional tiered pine bough silhouette modulation
  const tierWave = layerFactor > 0 ? 1 + layerFactor * Math.sin(t * Math.PI * 12) * 0.16 : 1;
  const rMax = Math.max(0.35, maxRadius * (1.0 - t) * tierWave);

  const goldenAngle = 2.399963229728653;
  const angle = index * goldenAngle + Math.random() * 0.65;
  const r = rMax * radialBias * (0.78 + Math.random() * 0.28);

  out.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
  return out;
}

/**
 * Sample a point inside a 3D spherical galaxy shell
 */
export function sampleScatterPoint(out, minR = 9, maxR = 23) {
  const r = minR + Math.random() * (maxR - minR);
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  out.set(
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta) * 0.85 + 1.0,
    r * Math.cos(phi)
  );
  return out;
}
