# 🎄 Grand Luxury Tree 2.0 — Christmas Edition

A zero-build, modular WebGL 3D interactive Christmas tree combining **Three.js `InstancedMesh`**, **custom GLSL shaders**, **audio-reactive bloom**, **3D photo gallery**, and **MediaPipe AI hand gesture tracking**.

---

## ✨ What's New in 2.0 (2026 Refactor)

- **⚡ 300× Fewer Draw Calls (`InstancedMesh` Engine):** Replaced 5,300+ individual ornament/dust meshes with 8 shared `InstancedMesh` batches (2,100+ ornaments including evergreen foliage, ribboned gifts, metallic baubles, faceted crystals, and candy canes) + zero-GC animation loop and `dt`-independent exponential damping.
- **🌌 Custom GLSL Shader Suite:**
  - **Midnight Aurora & Starfield Sky Dome**
  - **Luminous Golden Spiral Light Ribbon** with audio-reactive energy pulses
  - **GPU-Morphed Fairy Stardust Field (2,600 particles)** — seamlessly morphs across Tree, Galaxy, Numbers, and Custom Text (fixes the 2025 origin-collapse bug)
  - **GPU Volumetric Bokeh Snowfall (1,400 flakes)** — 100% frame-rate-independent across 60Hz/120Hz displays
- **🎛️ Luxury Studio Console (`S` Key):** Live engine telemetry (FPS / Draw Calls / Particles / Photos), 4 luxury color themes (*Champagne*, *Frost Aurora*, *Crimson Velvet*, *Emerald Royal*), **Custom 3D Text Sculptor** (type any text such as `2026`, `LOVE`, or `圣诞快乐`), real-time shader sliders, and photo carousel controls.
- **🖐️ Upgraded AI Hand Gestures:** Live 21-point golden hand skeleton overlay, multi-frame gesture stabilization (no flickering), and clear loading/error status feedback.
- **🖼️ Smarter 3D Photo Wall:** Wide framing ring around sculpted text/numbers, graceful offline holiday card fallbacks, folder/multi-file upload with automatic `ObjectURL` cleanup.
- **🌐 Modern Web Standards:** Native `[popover]` + Invoker Commands (`commandfor`/`command`) with conditional polyfills, `@starting-style` top-layer transitions, `dvw`/`dvh` viewport units, keyboard focus management, and `prefers-reduced-motion` support.

---

## 🚀 Quick Start

Because the app uses native ES Modules (`src/`) and loads `./bgm.mp3`, serve it over any local HTTP server (no `npm install` or build step required):

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

---

## 🎮 Controls & Gestures

| Input | Action |
| :--- | :--- |
| **Drag / Wheel** | Orbit 3D tree with smooth inertia / Zoom in & out |
| **Click Photo** | Focus & inspect photo (click background to return) |
| **`S`** | Toggle Luxury Studio Console |
| **`H` / Mobile Double-Tap** | Hide or restore all HUD overlays |
| **`Space`** | Toggle Tree ↔ Scatter Galaxy |
| **`1` / `2` / `3`** | Sculpt 3D numerals `1`, `2`, `3` |
| **`←` / `→`** | Cycle through framed photos |
| **👌 Pinch (AI Gesture)** | Focus a random photo |
| **🖐 5 Fingers (AI Gesture)** | Scatter galaxy + steer rotation with palm |
| **☝️ ✌️ 🤟 (AI Gesture)** | Sculpt shapes `1` / `2` / `3` |
| **✊ Fist (AI Gesture)** | Gather back into Christmas Tree |

---

## 📁 Project Structure

```text
├── index.html                  # Semantic HTML5 shell, importmap & declarative popovers
├── styles/main.css             # Modern CSS themes, top-layer transitions & responsive HUD
├── src/
│   ├── main.js                 # Application orchestrator & frame-rate-independent loop
│   ├── config.js               # Theme palettes, particle counts & default state
│   ├── utils/                  # Polyfills, damping/text-to-3D sampler & procedural textures
│   ├── engine/                 # SceneManager, TreeInstances, ShaderEffects, PhotoGallery
│   ├── systems/                # AudioSystem (FFT analyser) & GestureSystem (MediaPipe)
│   └── ui/                     # InteractionController & ConsoleUI (S-key studio)
└── bgm.mp3                     # Default background music
```

---

## 🙏 Acknowledgements & Credits

- **Original Core Concept:** `wp/electronicminer`
- **2025 Grand Luxury Edition:** `9527-bit`
- **2026 v2.0 Refactor:** Modular `InstancedMesh` + GLSL Shader + Luxury Studio architecture
