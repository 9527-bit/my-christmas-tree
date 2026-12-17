# 🎄 Grand Luxury Tree 4.0 — Creative Worlds Edition

Live at **[https://christmas-tree.19980715.xyz](https://christmas-tree.19980715.xyz)**

A zero-build, full-stack Cloudflare Workers + WebGL 3D interactive Christmas gift experience combining **4 avant-garde non-traditional 3D Tree Worlds**, **6 custom GLSL shaders (13,000+ GPU light particles with live custom color pickers)**, **Cloudflare R2 + KV shareable photo gift links**, **zero-wait streaming audio**, and **100% same-origin MediaPipe AI hand gestures**.

---

## ✨ Four Creative 3D Tree Worlds & Custom Particle Colors

- **✨ 流光幻彩粒子树 (`nebula`):** Pure GPU light-particle tree with 9,000+ braided double-helix streams, 15 scalloped light-wave bough rings, rising fireflies, and **live dual color pickers + rainbow spectrum flow**.
- **🪐 星际天体星盘树 (`cosmic`):** Ringed mini-Saturns, 3D beveled golden crescent moons, precessing dual-ring brass astrolabe gyros, meteorite star-crystals, and an engraved astronomical dial base.
- **🍬 法式甜品马卡龙塔 (`patisserie`):** Double-shell cream macarons, iced gingerbread cookie stars, glossy caramel profiteroles, fluted meringue drops, and a porcelain gold-filigree cake platter.
- **🦢 折纸飞鸟与许愿灯 (`origami`):** Low-poly folded paper cranes banking along an upward spiral flight path, warm glowing hexagonal Kongming sky wish lanterns, stained-glass diamonds, puffy lucky paper stars, and a Zen water ripple mirror.

## 🚀 Full-Stack Architecture Highlights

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
| **`V`** | Cycle across the 4 Creative 3D Tree Worlds |
| **`G` / 🎁 Button** | Open Gift Card Creator (saves tree world, custom particle colors & photos) |
| **`P`** | Export & download high-res holiday greeting poster JPG |
| **`S`** | Toggle Luxury Studio Console |
| **`H` / Mobile Double-Tap** | Hide or restore all HUD overlays |
| **`Space` / `1` `2` `3`** | Toggle Tree ↔ Galaxy / Sculpt numerals `1`, `2`, `3` |
| **👌 / 🖐 / ☝️✌️🤟 / ✊ (AI)** | Focus photo / Scatter + palm orbit / Shapes 1·2·3 / Tree |

---

## 🙏 Acknowledgements & Credits

- **Original Core Concept:** `wp/electronicminer`
- **Grand Luxury Edition & Domain:** `9527-bit`
