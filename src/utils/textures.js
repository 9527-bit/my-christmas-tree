/**
 * Procedural Canvas textures (Candy cane stripes, fallback holiday Polaroid cards)
 */

import * as THREE from 'three';

export function createCandyCaneTexture(maxAnisotropy = 4) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Warm peppermint cream base
  ctx.fillStyle = '#fff9f2';
  ctx.fillRect(0, 0, size, size);

  // Diagonal crimson stripes + fine gold accent pinstripes
  const stripeWidth = size / 8;
  for (let i = -size; i < size * 2; i += stripeWidth * 2) {
    ctx.fillStyle = '#cc0e20';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeWidth, 0);
    ctx.lineTo(i + size + stripeWidth, size);
    ctx.lineTo(i + size, size);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e5b84b';
    ctx.beginPath();
    ctx.moveTo(i + stripeWidth + 5, 0);
    ctx.lineTo(i + stripeWidth + 11, 0);
    ctx.lineTo(i + size + stripeWidth + 11, size);
    ctx.lineTo(i + size + stripeWidth + 5, size);
    ctx.closePath();
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 5);
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  return texture;
}

/**
 * Generates an elegant fallback holiday card texture if remote preload photos
 * fail to load (e.g., offline or firewall).
 */
export function createFallbackCardTexture(title, subtitle, palette = ['#16263d', '#09111f', '#e5c158']) {
  const w = 640;
  const h = 800;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep luxury card gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(1, palette[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle gold inner border
  ctx.strokeStyle = palette[2];
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, w - 56, h - 56);
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, w - 80, h - 80);
  ctx.globalAlpha = 1;

  // Decorative bokeh stars
  for (let i = 0; i < 42; i++) {
    const x = 60 + Math.random() * (w - 120);
    const y = 60 + Math.random() * (h - 120);
    const r = 1.5 + Math.random() * 5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
    g.addColorStop(0, 'rgba(255, 240, 195, 0.85)');
    g.addColorStop(1, 'rgba(255, 240, 195, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center stylized star emblem
  ctx.save();
  ctx.translate(w / 2, h * 0.38);
  ctx.fillStyle = palette[2];
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8 - Math.PI / 2;
    const radius = i % 2 === 0 ? (i % 4 === 0 ? 74 : 46) : 16;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Typography
  ctx.fillStyle = '#fff8e1';
  ctx.textAlign = 'center';
  ctx.font = '700 50px "Cinzel", Georgia, serif';
  ctx.fillText(title, w / 2, h * 0.65);

  ctx.fillStyle = palette[2];
  ctx.font = '400 26px "Cinzel", Georgia, serif';
  ctx.fillText(subtitle, w / 2, h * 0.73);

  ctx.globalAlpha = 0.55;
  ctx.font = '400 18px sans-serif';
  ctx.fillText('Upload your own photos via + Menu', w / 2, h * 0.86);
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
