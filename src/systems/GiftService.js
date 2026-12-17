/**
 * Cloudflare Edge Gift Card & Global Light-Up Client Service
 * - Creates cloud-backed gift links (`?g=xxxxxxxx`) storing metadata in KV & compressed photos in R2
 * - Automatically falls back to stateless URL-encoded `?card=...` links if running on static-only dev servers
 */

import { CONFIG, normalizeScenicId } from '../config.js';
import { compressImageFile } from '../utils/image.js';

function cleanHex(val) {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim().toLowerCase() : '';
}

function encodeBase64UrlJson(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64UrlJson(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

export class GiftService {
  async fetchStats() {
    try {
      const res = await fetch('/api/stats', { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const data = await res.json();
      return data.ok ? data : null;
    } catch {
      return null;
    }
  }

  async lightUp() {
    try {
      const res = await fetch('/api/light', { method: 'POST' });
      if (!res.ok) return null;
      const data = await res.json();
      return data.ok ? data : null;
    } catch {
      return null;
    }
  }

  async resolveInitialGiftFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const giftId = params.get('g');
    if (giftId && /^[A-Za-z0-9]{6,16}$/.test(giftId)) {
      try {
        const res = await fetch(`/api/gifts/${encodeURIComponent(giftId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.ok && data.gift) {
            return {
              ...data.gift,
              scenicStyle: normalizeScenicId(data.gift.scenicStyle),
              particleColorA: cleanHex(data.gift.particleColorA),
              particleColorB: cleanHex(data.gift.particleColorB),
              particleRainbow: Boolean(data.gift.particleRainbow),
            };
          }
        }
      } catch {
        // Ignore network errors
      }
    }

    const cardParam = params.get('card');
    if (cardParam) {
      try {
        const parsed = decodeBase64UrlJson(cardParam);
        if (parsed && typeof parsed === 'object') {
          return {
            recipient: String(parsed.recipient || '').slice(0, 24),
            sender: String(parsed.sender || '').slice(0, 24),
            message: String(parsed.message || '').slice(0, 180),
            sculptText: String(parsed.sculptText || '2026').slice(0, 12),
            scenicStyle: normalizeScenicId(String(parsed.scenicStyle || CONFIG.defaults.scenicStyle)),
            theme: String(parsed.theme || CONFIG.defaults.theme),
            particleColorA: cleanHex(parsed.particleColorA),
            particleColorB: cleanHex(parsed.particleColorB),
            particleRainbow: Boolean(parsed.particleRainbow),
            photos: [],
          };
        }
      } catch {
        // Ignore malformed URL card param
      }
    }

    return null;
  }

  async createGift({
    recipient,
    sender,
    message,
    sculptText,
    scenicStyle = CONFIG.defaults.scenicStyle,
    theme = CONFIG.defaults.theme,
    particleColorA = CONFIG.defaults.particleColorA,
    particleColorB = CONFIG.defaults.particleColorB,
    particleRainbow = false,
    files = [],
  }) {
    const selectedFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 6);

    const normalizedScenic = normalizeScenicId(scenicStyle);
    const form = new FormData();
    form.append('recipient', recipient);
    form.append('sender', sender);
    form.append('message', message);
    form.append('sculptText', sculptText);
    form.append('scenicStyle', normalizedScenic);
    form.append('theme', theme);
    form.append('particleColorA', particleColorA);
    form.append('particleColorB', particleColorB);
    form.append('particleRainbow', String(Boolean(particleRainbow)));

    const captions = [];
    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      const { blob } = await compressImageFile(file, {
        maxDim: 1024,
        quality: 0.82,
        mimeType: 'image/jpeg',
      });
      const caption = recipient ? `${recipient} · #${i + 1}` : `圣诞记忆 #${i + 1}`;
      captions.push(caption);
      form.append('photos', blob, `photo-${i + 1}.jpg`);
    }
    form.append('captions', JSON.stringify(captions));

    try {
      const res = await fetch('/api/gifts', {
        method: 'POST',
        body: form,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.id) {
          const shareUrl = `${window.location.origin}${window.location.pathname}?g=${encodeURIComponent(data.id)}`;
          return { ok: true, url: shareUrl, cloudBacked: true, photoCount: selectedFiles.length };
        }
      } else {
        const errJson = await res.json().catch(() => null);
        if (errJson?.error) {
          return { ok: false, error: errJson.error };
        }
      }
    } catch {
      // Fall through to stateless URL fallback when running locally without Worker runtime
    }

    // Stateless URL fallback (for local python http.server or static-only hosts)
    const fallbackPayload = {
      recipient,
      sender,
      message,
      sculptText,
      scenicStyle: normalizedScenic,
      theme,
      particleColorA,
      particleColorB,
      particleRainbow: Boolean(particleRainbow),
    };
    const encoded = encodeBase64UrlJson(fallbackPayload);
    const fallbackUrl = `${window.location.origin}${window.location.pathname}?card=${encoded}`;
    return { ok: true, url: fallbackUrl, cloudBacked: false, photoCount: 0 };
  }
}
