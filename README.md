# 🎄 Grand Luxury Tree 4.1 — Pure Luminous Particle Edition

Live at **[https://christmas-tree.19980715.xyz](https://christmas-tree.19980715.xyz)**

A zero-build, full-stack Cloudflare Workers + WebGL 3D interactive Christmas gift experience dedicated 100% to **high-visibility GPU particle artistry (14,420 luminous particles)**, **live dual-color & rainbow aurora shaders**, **Hi-Fi dual-engine audio (Remastered BGM + 48kHz Lossless Crystal Celesta)**, **Cloudflare R2 + KV shareable photo gift links**, and **same-origin MediaPipe AI hand gestures**.

---

## ✨ Key Highlights

- **✨ 14,420 Multi-Layered GPU Light Particles:**
  - **10,000 Core Nebula Particles:** 4 braided double-helix streams, 16 star-scalloped light-wave bough rings, and rising diamond fireflies, with dynamic apex density compensation and **2.3× bokeh expansion in Scatter Galaxy (`星河`) mode** so every star shines vividly across the screen.
  - **420 Hero Diamond Star-Sparks + 2,600 Bokeh Stardust + 1,400 Snowflakes:** Live **Particle Size (`0.65× – 2.4×`)**, **Primary/Secondary Color Pickers**, and **Prismatic Rainbow Flow (`C`)**.
- **🎵 Hi-Fi Dual-Engine Audio:**
  - **Remastered `bgm.mp3` (`喜帖街 · 精修母带`):** 64-bit float de-clipped (`-1.4 dBTP` true-peak headroom, `~220 kbps V0`) routed through a glitch-free `latencyHint: 'playback'` Web Audio mastering chain with parallel sidechain spectral analysis.
  - **Lossless Crystal Celesta (`水晶八音盒 · 无损圣诞组曲`):** Pure 48kHz polyphonic stereo synthesis (*Silent Night* & *We Wish You a Merry Christmas*) with native `ConvolverNode` concert-hall reverb.
- **🎁 Cloud-Backed Personalized Gift Cards & 3D Live Photos (Cloudflare Workers + R2 + KV):**
  - Wrap a custom 3D particle gift tree (`G` / 🎁) saving your custom particle colors, 3D sculpted word, holiday message, and up to **6 framed photos or 3D Live Photos (`◉ 实况 LIVE`)** in Cloudflare R2 + KV (with HTTP `206 Partial Content` byte-range video streaming).
  - Supports **Android Motion Photos** (auto-extracting embedded MP4 from `.jpg`), **paired Apple Live Photos** (`IMG_xxxx.JPG` + `IMG_xxxx.MOV`), and **direct short `.mov` / `.mp4` clips**.

---

## 🚀 Local Preview & Deployment

```bash
python3 -m http.server 8080
# or full Worker + KV + R2 local runtime:
npx wrangler dev
npx wrangler deploy
```

---

## 🎮 Controls & Gestures

| Input | Action |
| :--- | :--- |
| **Drag / Wheel / 2-Finger Pinch** | Orbit 3D particle tree with inertia / Zoom in & out |
| **Click Photo / Swipe in Focus** | Inspect Polaroid-captioned photo / Swipe left & right to cycle |
| **`C`** | Cycle across 6 Particle Color & Rainbow Presets |
| **`Space` / `1` `2` `3`** | Toggle Tree ↔ Luminous Scatter Galaxy / Sculpt numerals `1`, `2`, `3` |
| **`G` / 🎁 Button** | Open Gift Card Creator (saves custom particle colors, 3D word & photos) |
| **`P`** | Export & download high-res holiday greeting poster JPG |
| **`S` / `H`** | Toggle Particle Studio Console / Hide or restore HUD overlays |
| **👌 / 🖐 / ☝️✌️🤟 / ✊ (AI)** | Focus photo / Scatter + palm orbit / Shapes 1·2·3 / Tree |

---

## 🙏 Acknowledgements & Credits

- **Original Core Concept:** `wp/electronicminer`
- **Grand Luxury Edition & Domain:** `9527-bit`
