# 🎄 Grand Luxury Tree 3.0 — Holiday Gift Edition

Live at **[https://christmas-gift.19980715.xyz](https://christmas-gift.19980715.xyz)**

A zero-build, full-stack Cloudflare Workers + WebGL 3D interactive Christmas gift experience combining **Three.js `InstancedMesh`**, **5 custom GLSL shaders**, **Cloudflare R2 + KV shareable photo gift links**, **zero-wait streaming audio**, and **100% same-origin MediaPipe AI hand gestures**.

---

## ✨ What's New in 3.0 (2026 Holiday Upgrade)

- **🚀 100% Same-Origin China-Fast Loading:** Self-hosted `three-bundle.min.js`, MediaPipe WASM & `hand_landmarker.task` model, `Cinzel` WOFF2 font, optimized default photos, and `_headers` immutable edge caching — zero `googleapis.com` / `jsdelivr.net` blocking in mainland China or restricted networks.
- **🎁 Cloud-Backed Personalized Gift Cards (Cloudflare Workers + R2 + KV):**
  - Click **🎁** (or press `G`) to wrap a custom 3D gift tree with recipient/sender names, holiday message, sculpted 3D particle word, and up to **6 framed photos** (automatically compressed client-side via `createImageBitmap` and stored in APAC Cloudflare R2).
  - Friends opening `?g=xxxxxxxx` receive a ceremonial wax-seal unwrap card that triggers BGM, increments the **Global Tree Light-Up Counter**, bursts particles into a tree, and morphs into their sculpted name.
- **🎵 Zero-Wait Streaming BGM & VRAM Protection:** Streaming `<audio>` + `MediaElementAudioSourceNode` starts playback immediately from the first buffered chunk; local folder photo imports auto-downsample 12MP+ photos to `1024px` to save ~90% mobile VRAM.
- **📱 Mobile Pinch-to-Zoom, Focus Swipe & Poster Export:** Two-finger pinch zoom, horizontal swipe in Focus mode to cycle Polaroid-captioned photos, subtle gyroscope/pointer parallax, high-res **Save Poster Card (`P`)**, and Open Graph social preview card.
- **❄️ Ice Mirror Pedestal, Helical Vortex Morphing & Adaptive DPR:** Added a crystalline frozen-lake reflection shader beneath the tree, helical vortex swirl trajectories during mode transitions, and an automatic FPS governor that adjusts pixelRatio smoothly on low-power GPUs.

---

## 🚀 Local Preview & Deployment

### Local Static Preview
```bash
python3 -m http.server 8080
```
*(In local static mode without Worker bindings, gift link creation automatically falls back to stateless `?card=...` URLs.)*

### Full Cloudflare Workers Local Dev / Deploy
```bash
npx wrangler dev
npx wrangler deploy
```

---

## 🎮 Controls & Gestures

| Input | Action |
| :--- | :--- |
| **Drag / Wheel / 2-Finger Pinch** | Orbit 3D tree with inertia / Zoom in & out |
| **Click Photo / Swipe in Focus** | Inspect Polaroid-captioned photo / Swipe left & right to cycle |
| **`G` / 🎁 Button** | Open Gift Card Creator (generate shareable cloud gift link) |
| **`P`** | Export & download high-res holiday greeting poster JPG |
| **`S`** | Toggle Luxury Studio Console |
| **`H` / Mobile Double-Tap** | Hide or restore all HUD overlays |
| **`Space` / `1` `2` `3`** | Toggle Tree ↔ Galaxy / Sculpt numerals `1`, `2`, `3` |
| **👌 / 🖐 / ☝️✌️🤟 / ✊ (AI)** | Focus photo / Scatter + palm orbit / Shapes 1·2·3 / Tree |

---

## 🙏 Acknowledgements & Credits

- **Original Core Concept:** `wp/electronicminer`
- **Grand Luxury Edition & Domain:** `9527-bit`
