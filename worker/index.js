/**
 * Grand Luxury Tree 4.2 — Cloudflare Worker Edge Backend
 * - POST /api/gifts            Create custom holiday gift card + upload compressed photos & Live Photo videos to R2
 * - GET  /api/gifts/:id        Retrieve gift metadata from Workers KV
 * - GET  /api/photos/:id/:file Stream gift photo or Live Photo video (HTTP 206 Range) directly from R2
 * - GET  /api/stats            Read global Christmas tree light-up & gift counters
 * - POST /api/light            Increment global light-up counter (rate-limited per IP)
 */

const VALID_THEMES = new Set(['champagne', 'aurora', 'crimson', 'emerald']);
const ALLOWED_MIME = new Map([
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/png', 'png'],
]);
const ALLOWED_VIDEO_MIME = new Map([
  ['video/mp4', 'mp4'],
  ['video/quicktime', 'mov'],
  ['video/webm', 'webm'],
]);

const MAX_PHOTOS_PER_GIFT = 6;
const MAX_PHOTO_BYTES = 650 * 1024; // 650 KB per pre-compressed cover photo
const MAX_VIDEO_BYTES = 8 * 1024 * 1024; // 8 MB per companion Live Photo short video
const GIFT_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 days
const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const MEDIA_FILENAME_RE = /^(?:p[1-6]\.(?:jpg|webp|png)|v[1-6]\.(?:mp4|mov|webm))$/;

function cleanHexColor(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function generateGiftId(length = 8) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = '';
  for (let i = 0; i < length; i++) {
    id += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return id;
}

async function hashClientIp(request) {
  const rawIp = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`xmas2026:${rawIp}`));
  return Array.from(new Uint8Array(digest).subarray(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function cleanText(value, maxLen, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, maxLen) || fallback;
}

async function readCounter(kv, key, baseOffset = 0) {
  const raw = await kv.get(key);
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return (Number.isFinite(parsed) ? parsed : 0) + baseOffset;
}

async function handleGetStats(env) {
  const [lights, gifts] = await Promise.all([
    readCounter(env.GIFTS_KV, 'stats:lights', 1225),
    readCounter(env.GIFTS_KV, 'stats:gifts', 0),
  ]);
  return Response.json(
    { ok: true, lights, gifts },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

async function handleLightUp(request, env) {
  const ipHash = await hashClientIp(request);
  const rlKey = `rl:light:${ipHash}`;
  const existing = await env.GIFTS_KV.get(rlKey);

  const currentRaw = await env.GIFTS_KV.get('stats:lights');
  let count = currentRaw ? Number.parseInt(currentRaw, 10) : 0;
  if (!Number.isFinite(count)) count = 0;

  let incremented = false;
  if (!existing) {
    count += 1;
    incremented = true;
    await Promise.all([
      env.GIFTS_KV.put('stats:lights', String(count)),
      env.GIFTS_KV.put(rlKey, '1', { expirationTtl: 1800 }),
    ]);
  }

  return Response.json({
    ok: true,
    incremented,
    lights: count + 1225,
  });
}

async function handleCreateGift(request, env, ctx) {
  const contentType = request.headers.get('Content-Type') || '';
  if (!contentType.includes('multipart/form-data')) {
    return Response.json({ ok: false, error: 'Expected multipart/form-data' }, { status: 400 });
  }

  // Per-IP hourly rate limit (max 15 gifts/hour)
  const ipHash = await hashClientIp(request);
  const rlKey = `rl:gift:${ipHash}`;
  const usedRaw = await env.GIFTS_KV.get(rlKey);
  const used = usedRaw ? Number.parseInt(usedRaw, 10) : 0;
  if (used >= 15) {
    return Response.json(
      { ok: false, error: 'Too many gifts created recently. Please try again in an hour.' },
      { status: 429 }
    );
  }

  const form = await request.formData();
  const recipient = cleanText(form.get('recipient'), 24, '');
  const sender = cleanText(form.get('sender'), 24, '');
  const message = cleanText(
    form.get('message'),
    180,
    '愿星光与温暖伴你度过美好的圣诞与新年！'
  );
  const sculptText = cleanText(form.get('sculptText'), 12, recipient || '2026');
  const rawTheme = cleanText(form.get('theme'), 16, 'aurora');
  const theme = VALID_THEMES.has(rawTheme) ? rawTheme : 'aurora';
  const particleColorA = cleanHexColor(form.get('particleColorA'), '#38f9d7');
  const particleColorB = cleanHexColor(form.get('particleColorB'), '#9d4edd');
  const particleRainbow = form.get('particleRainbow') === 'true';

  let captions = [];
  try {
    const rawCaptions = form.get('captions');
    if (typeof rawCaptions === 'string') {
      const parsed = JSON.parse(rawCaptions);
      if (Array.isArray(parsed)) {
        captions = parsed.slice(0, MAX_PHOTOS_PER_GIFT).map((c) => cleanText(String(c ?? ''), 40, ''));
      }
    }
  } catch {
    captions = [];
  }

  const rawFiles = form.getAll('photos').filter((item) => item && typeof item === 'object' && 'size' in item);
  if (rawFiles.length > MAX_PHOTOS_PER_GIFT) {
    return Response.json(
      { ok: false, error: `Maximum ${MAX_PHOTOS_PER_GIFT} photos allowed per gift.` },
      { status: 400 }
    );
  }

  const giftId = generateGiftId(8);
  const uploadedPhotos = [];
  let liveVideoCount = 0;

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    if (file.size === 0) continue;
    if (file.size > MAX_PHOTO_BYTES) {
      return Response.json(
        { ok: false, error: `Photo #${i + 1} exceeds 650 KB compressed limit.` },
        { status: 413 }
      );
    }
    const ext = ALLOWED_MIME.get(file.type);
    if (!ext) {
      return Response.json(
        { ok: false, error: `Unsupported image type: ${file.type}` },
        { status: 415 }
      );
    }

    const filename = `p${i + 1}.${ext}`;
    const objectKey = `gifts/${giftId}/${filename}`;
    await env.GIFTS_BUCKET.put(objectKey, file.stream(), {
      httpMetadata: {
        contentType: file.type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });

    let videoUrl = '';
    const companionVideo = form.get(`video_${i}`);
    if (companionVideo && typeof companionVideo === 'object' && 'size' in companionVideo && companionVideo.size > 0) {
      if (companionVideo.size > MAX_VIDEO_BYTES) {
        return Response.json(
          { ok: false, error: `实况视频 #${i + 1} 超过 8 MB 大小限制，请裁剪为短视频后重试。` },
          { status: 413 }
        );
      }
      const vExt = ALLOWED_VIDEO_MIME.get(companionVideo.type);
      if (vExt) {
        const videoFilename = `v${i + 1}.${vExt}`;
        const videoObjectKey = `gifts/${giftId}/${videoFilename}`;
        await env.GIFTS_BUCKET.put(videoObjectKey, companionVideo.stream(), {
          httpMetadata: {
            contentType: companionVideo.type,
            cacheControl: 'public, max-age=31536000, immutable',
          },
        });
        videoUrl = `/api/photos/${giftId}/${videoFilename}`;
        liveVideoCount += 1;
      }
    }

    const entry = {
      url: `/api/photos/${giftId}/${filename}`,
      caption: captions[i] || '',
    };
    if (videoUrl) {
      entry.videoUrl = videoUrl;
      entry.isLive = true;
    }
    uploadedPhotos.push(entry);
  }

  const giftRecord = {
    id: giftId,
    recipient,
    sender,
    message,
    sculptText,
    theme,
    particleColorA,
    particleColorB,
    particleRainbow,
    photos: uploadedPhotos,
    createdAt: new Date().toISOString(),
  };

  await Promise.all([
    env.GIFTS_KV.put(`gift:${giftId}`, JSON.stringify(giftRecord), {
      expirationTtl: GIFT_TTL_SECONDS,
    }),
    env.GIFTS_KV.put(rlKey, String(used + 1), { expirationTtl: 3600 }),
  ]);

  ctx.waitUntil(
    (async () => {
      const raw = await env.GIFTS_KV.get('stats:gifts');
      const cur = raw ? Number.parseInt(raw, 10) : 0;
      await env.GIFTS_KV.put('stats:gifts', String((Number.isFinite(cur) ? cur : 0) + 1));
      console.log(
        JSON.stringify({
          message: 'gift_created',
          giftId,
          theme,
          photoCount: uploadedPhotos.length,
          liveVideoCount,
        })
      );
    })()
  );

  const origin = new URL(request.url).origin;
  return Response.json(
    {
      ok: true,
      id: giftId,
      url: `${origin}/?g=${giftId}`,
      gift: giftRecord,
    },
    { status: 201 }
  );
}

async function handleGetGift(giftId, env) {
  if (!/^[A-Za-z0-9]{6,16}$/.test(giftId)) {
    return Response.json({ ok: false, error: 'Invalid gift ID' }, { status: 400 });
  }
  const data = await env.GIFTS_KV.get(`gift:${giftId}`, 'json');
  if (!data) {
    return Response.json({ ok: false, error: 'Gift not found or expired' }, { status: 404 });
  }
  return Response.json(
    { ok: true, gift: data },
    { headers: { 'Cache-Control': 'public, max-age=300' } }
  );
}

async function handleGetPhoto(giftId, filename, request, env) {
  if (!/^[A-Za-z0-9]{6,16}$/.test(giftId) || !MEDIA_FILENAME_RE.test(filename)) {
    return new Response('Not found', { status: 404 });
  }

  const objectKey = `gifts/${giftId}/${filename}`;
  const hasRangeHeader = request.headers.has('Range') && !request.headers.has('If-Range');
  const rangeOption = hasRangeHeader ? request.headers : undefined;

  let object;
  try {
    object = await env.GIFTS_BUCKET.get(objectKey, rangeOption ? { range: rangeOption } : undefined);
  } catch (error) {
    if (error instanceof Error && error.message.endsWith('(10039)')) {
      const head = await env.GIFTS_BUCKET.head(objectKey);
      if (!head) return new Response('Media not found', { status: 404 });
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${head.size}` },
      });
    }
    throw error;
  }

  if (!object) {
    return new Response('Media not found', { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');

  if (!hasRangeHeader && request.headers.get('If-None-Match') === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }

  let status = 200;
  const range = object.range;
  if (
    hasRangeHeader &&
    range &&
    'offset' in range &&
    typeof range.offset === 'number' &&
    typeof range.length === 'number'
  ) {
    headers.set(
      'Content-Range',
      `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`
    );
    headers.set('Content-Length', String(range.length));
    status = 206;
  } else {
    headers.set('Content-Length', String(object.size));
  }

  return new Response(object.body, { status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      if (pathname === '/api/stats' && request.method === 'GET') {
        return await handleGetStats(env);
      }

      if (pathname === '/api/light' && request.method === 'POST') {
        return await handleLightUp(request, env);
      }

      if (pathname === '/api/gifts' && request.method === 'POST') {
        return await handleCreateGift(request, env, ctx);
      }

      const giftMatch = pathname.match(/^\/api\/gifts\/([A-Za-z0-9]{6,16})$/);
      if (giftMatch && request.method === 'GET') {
        return await handleGetGift(giftMatch[1], env);
      }

      const mediaMatch = pathname.match(
        /^\/api\/photos\/([A-Za-z0-9]{6,16})\/((?:p[1-6]\.(?:jpg|webp|png))|(?:v[1-6]\.(?:mp4|mov|webm)))$/
      );
      if (mediaMatch && request.method === 'GET') {
        return await handleGetPhoto(mediaMatch[1], mediaMatch[2], request, env);
      }

      return Response.json({ ok: false, error: 'API route not found' }, { status: 404 });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ message: 'api_unhandled_error', path: pathname, error: msg }));
      return Response.json({ ok: false, error: 'Internal server error' }, { status: 500 });
    }
  },
};
