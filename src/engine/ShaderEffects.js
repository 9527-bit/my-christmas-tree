/**
 * Creative Worlds Custom GLSL Shader Suite (4.0 Edition):
 * 1) ★ Pure Light-Particle Nebula Tree (9,000 GPU particles in 1 draw call!
 *      6 braided double-helix streams + 14 tiered light-wave bough rings + ascending firefly core,
 *      with real-time Custom Dual-Color Gradient & Prismatic Rainbow Aurora Flow!)
 * 2) Starry Midnight Aurora Sky Dome
 * 3) 4-in-1 Creative Stage Pedestal:
 *    - Nebula:     Holographic Energy Ripple Rings synced to custom particle colors
 *    - Cosmic:     Engraved Brass Astronomical Star-Chart & Zodiac Dial
 *    - Patisserie: Porcelain Cake Platter with Gold Filigree Rim
 *    - Origami:    Tranquil Zen Water Pond with Expanding Golden Ripples
 * 4) Spiral Energy / Caramel-Silk Ribbon + Floating Fairy Sparks
 * 5) Overhead Volumetric Light Shaft + GPU-Morphed Stardust + Atmospheric Bokeh Snowfall
 */

import * as THREE from 'three';
import { CONFIG, SCENIC_PRESETS, THEMES, normalizeScenicId } from '../config.js';
import { damp, sampleScatterPoint } from '../utils/math.js';

export class ShaderEffects {
  constructor(scene, mainGroup) {
    this.scene = scene;
    this.mainGroup = mainGroup;
    this.currentScenicId = CONFIG.defaults.scenicStyle;
    this.currentThemeId = CONFIG.defaults.theme;

    this.customColors = {
      colorA: new THREE.Color(CONFIG.defaults.particleColorA),
      colorB: new THREE.Color(CONFIG.defaults.particleColorB),
      rainbow: CONFIG.defaults.particleRainbow ? 1.0 : 0.0,
    };

    this.styleWeights = { nebula: 1, cosmic: 0, patisserie: 0, origami: 0 };
    this.nebulaVis = 1.0;

    this.#createSkyDome();
    this.#createStagePedestal();
    this.#createNebulaParticleTree();
    this.#createSpiralRibbon();
    this.#createFairyLights();
    this.#createSpotlightBeam();
    this.#createStardustField();
    this.#createSnowfall();

    this.applyScenicPreset(this.currentScenicId, true);
    this.applyTheme(this.currentThemeId);
    this.applyParticleColors({
      colorA: CONFIG.defaults.particleColorA,
      colorB: CONFIG.defaults.particleColorB,
      rainbow: CONFIG.defaults.particleRainbow,
    });
  }

  /* --------------------------------------------------------------------------
   * 1. ★ PURE LIGHT-PARTICLE NEBULA TREE (9,000 GPU Particles, 1 Draw Call!)
   *    Sculpts an entire holographic Christmas tree purely out of flowing light,
   *    and morphs all 9,000 light particles into 3D Text / Numbers / Galaxy!
   * ----------------------------------------------------------------------- */
  #createNebulaParticleTree() {
    const count = CONFIG.counts.nebulaCore;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    // aMeta: [heightNorm (0..1), role (0=helix, 0.5=ring, 1.0=firefly), phase, sizeMult]
    const metaAttr = new Float32Array(count * 4);

    const helixCut = Math.floor(count * 0.44); // 3,960 braided helix stream particles
    const ringCut = Math.floor(count * 0.78); // 3,060 tiered bough halo ring particles
    const tmp = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      let t, x, y, z, role, sizeMult;

      if (i < helixCut) {
        // A) 6 Intertwined Spiral Starlight Streams
        const arm = i % 6;
        const u = i / helixCut;
        t = Math.pow(u, 0.88);
        y = t * height - halfH;
        const rCone = Math.max(0.22, radius * (1.0 - t * 0.97));
        const dir = arm % 2 === 0 ? 1 : -0.5;
        const armAngle = (arm / 6) * Math.PI * 2 + t * Math.PI * 2 * 3.8 * dir;
        const jitterR = (Math.random() - 0.5) * 0.52 * (1.0 - t * 0.6);
        const jitterY = (Math.random() - 0.5) * 0.42;
        const r = Math.max(0.1, rCone + jitterR);
        x = Math.cos(armAngle) * r;
        y += jitterY;
        z = Math.sin(armAngle) * r;
        role = 0.0;
        sizeMult = 0.75 + Math.random() * 0.95;
      } else if (i < ringCut) {
        // B) 15 Architectural Tiered Light-Wave Bough Rings
        const tiers = 15;
        const localIdx = i - helixCut;
        const tier = localIdx % tiers;
        const baseT = (tier + 0.35) / (tiers + 0.4);
        t = THREE.MathUtils.clamp(baseT + (Math.random() - 0.5) * 0.032, 0, 1);
        y = t * height - halfH;
        const rMax = Math.max(0.3, radius * 1.04 * (1.0 - t * 0.95));
        // Concentrate particles toward outer glowing bough rim with soft inner fill
        const rimBias = 0.45 + 0.58 * Math.pow(Math.random(), 0.38);
        const angle = Math.random() * Math.PI * 2;
        // Subtle 7-petal festive star-scallop modulation on each bough tier
        const scallop = 1.0 + 0.07 * Math.cos(angle * 7.0 + tier);
        const r = rMax * rimBias * scallop;
        x = Math.cos(angle) * r;
        y -= Math.pow(rimBias, 2.0) * 0.38; // Natural graceful bough droop at tips
        z = Math.sin(angle) * r;
        role = 0.5;
        sizeMult = 0.65 + Math.random() * 0.9;
      } else {
        // C) Ascending Inner Firefly Core & Diamond Tip Sparks
        t = Math.random();
        y = t * height - halfH;
        const rCone = radius * (1.0 - t * 0.94);
        const r = Math.sqrt(Math.random()) * rCone * 0.88;
        const angle = Math.random() * Math.PI * 2;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        role = 1.0;
        sizeMult = 0.85 + Math.random() * 1.35;
      }

      posTree[i3] = x;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = z;

      sampleScatterPoint(tmp, 8, 28);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      metaAttr[i4] = t;
      metaAttr[i4 + 1] = role;
      metaAttr[i4 + 2] = Math.random() * Math.PI * 2;
      metaAttr[i4 + 3] = sizeMult;
    }

    this.nebulaGeo = new THREE.BufferGeometry();
    this.nebulaGeo.setAttribute('position', new THREE.BufferAttribute(posTree, 3));
    this.nebulaGeo.setAttribute('aPosScatter', new THREE.BufferAttribute(posScatter, 3));
    this.nebulaGeo.setAttribute('aPosText', new THREE.BufferAttribute(posText, 3));
    this.nebulaGeo.setAttribute('aMeta', new THREE.BufferAttribute(metaAttr, 4));

    this.nebulaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uVisibility: { value: 1.0 },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uAudio: { value: 0.0 },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPosScatter;
        attribute vec3 aPosText;
        attribute vec4 aMeta;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uVisibility;
        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uSwirlImpulse;
        uniform float uAudio;

        varying float vHeight;
        varying float vRole;
        varying float vEnergy;
        varying float vPhase;

        void main() {
          float hNorm = aMeta.x;
          float role = aMeta.y;
          float phase = aMeta.z;
          float sizeMult = aMeta.w;

          vec3 treeP = position;

          // Living light motion in TREE mode:
          // - Firefly core particles gently rise along the cone
          // - Helix & ring particles ripple with traveling audio-harmonic waves
          float wave = sin(hNorm * 18.0 - uTime * 2.8 + phase);
          treeP.xz *= 1.0 + (wave * 0.035 + uAudio * 0.06) * (1.0 - hNorm * 0.4);
          if (role > 0.8) {
            treeP.y += sin(uTime * 1.3 + phase) * 0.55;
          } else {
            treeP.y += cos(uTime * 1.6 + hNorm * 10.0 + phase) * 0.08;
          }

          vec3 p = treeP * uWeightTree + aPosScatter * uWeightScatter + aPosText * uWeightText;

          // Helical magic vortex transition
          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (2.0 + hNorm * 1.5);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.24);
            p.y += sin(phase + uTime * 3.2) * uSwirlImpulse * 1.4;
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float pulseWave = 0.55 + 0.45 * sin(hNorm * 22.0 - uTime * 3.4 + phase * 2.0);
          vEnergy = pulseWave * (1.0 + uAudio * 0.48);
          vHeight = hNorm;
          vRole = role;
          vPhase = phase;

          float apexTaper = mix(1.0, 0.54, pow(hNorm, 1.25));
          float baseSize = mix(136.0 * apexTaper, 112.0, uWeightText) * sizeMult;
          float ptSize = (baseSize * (0.88 + pulseWave * 0.32 + uAudio * 0.3) * uPixelRatio) / max(-mvPosition.z, 1.0);
          gl_PointSize = uVisibility > 0.01 ? clamp(ptSize, 2.0, 22.0) : 0.0;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uVisibility;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uRainbow;

        varying float vHeight;
        varying float vRole;
        varying float vEnergy;
        varying float vPhase;

        vec3 spectralAurora(float t) {
          return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          if (uVisibility < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          // Bright photonic core + soft aura + delicate starlight cross spikes on larger sparks
          float core = exp(-d * 7.8);
          float halo = exp(-d * 3.3) * 0.56;
          float spikes = (exp(-abs(uv.x) * 22.0) * exp(-abs(uv.y) * 5.5)
                        + exp(-abs(uv.y) * 22.0) * exp(-abs(uv.x) * 5.5)) * step(0.75, vRole) * 0.42;
          float shape = clamp(core + halo + spikes, 0.0, 1.0);

          // Rich dual-color gradient from base/outer (uColorB) to crown/core (uColorA)
          float gradT = clamp(vHeight * 0.72 + (0.28 * sin(vPhase + uTime * 0.8) + 0.14), 0.0, 1.0);
          vec3 col = mix(uColorB, uColorA, gradT);

          if (uRainbow > 0.5) {
            vec3 rainbowCol = spectralAurora(vHeight * 0.85 - uTime * 0.16 + vPhase * 0.08);
            col = mix(col, rainbowCol, 0.85);
          }

          // Hot white-tinted incandescent center, damped near narrow cone apex to prevent additive blowout
          col = mix(col, vec3(1.0), core * 0.24 * (1.0 - hNorm * 0.65));

          float densityGuard = mix(0.76, 0.28, pow(hNorm, 1.3));
          float alpha = shape * (0.52 + 0.48 * vEnergy) * densityGuard * uVisibility;
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col * (0.92 + vEnergy * 0.36), clamp(alpha, 0.0, 0.92));
        }
      `,
    });

    this.nebulaPoints = new THREE.Points(this.nebulaGeo, this.nebulaMat);
    this.nebulaPoints.frustumCulled = false;
    this.mainGroup.add(this.nebulaPoints);
  }

  /* --------------------------------------------------------------------------
   * 2. Starry Midnight Sky Dome
   * ----------------------------------------------------------------------- */
  #createSkyDome() {
    const geo = new THREE.SphereGeometry(220, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uAuroraStrength: { value: 0.14 },
        uSkyBrightness: { value: 0.86 },
        uColorTop: { value: new THREE.Color(THEMES.aurora.bgTop) },
        uColorMid: { value: new THREE.Color(THEMES.aurora.bgMid) },
        uColorHorizon: { value: new THREE.Color(THEMES.aurora.bgHorizon) },
        uAuroraA: { value: new THREE.Color(THEMES.aurora.auroraA) },
        uAuroraB: { value: new THREE.Color(THEMES.aurora.auroraB) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldDir;
        uniform float uTime;
        uniform float uAudio;
        uniform float uAuroraStrength;
        uniform float uSkyBrightness;
        uniform vec3 uColorTop;
        uniform vec3 uColorMid;
        uniform vec3 uColorHorizon;
        uniform vec3 uAuroraA;
        uniform vec3 uAuroraB;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

          vec3 col = mix(uColorHorizon, uColorMid, smoothstep(0.22, 0.58, h));
          col = mix(col, uColorTop, smoothstep(0.55, 0.95, h));
          col *= uSkyBrightness;

          float az = atan(d.z, d.x);
          float wave1 = sin(az * 3.0 + uTime * 0.14 + d.y * 5.0);
          float wave2 = cos(az * 5.0 - uTime * 0.11 + wave1 * 1.4);
          float curtain = smoothstep(0.05, 0.42, d.y) * smoothstep(0.88, 0.22, d.y);
          float band = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(wave1 * 1.8 + wave2));
          vec3 auroraCol = mix(uAuroraA, uAuroraB, 0.5 + 0.5 * sin(az * 2.0 + uTime * 0.1));
          col += auroraCol * curtain * band * (uAuroraStrength + uAudio * uAuroraStrength * 0.65);

          vec2 starUv = vec2(az * 18.0, asin(clamp(d.y, -1.0, 1.0)) * 18.0);
          vec2 cell = floor(starUv);
          vec2 gv = fract(starUv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.945 && d.y > -0.12) {
            vec2 offset = vec2(hash21(cell + 19.3) - 0.5, hash21(cell + 73.1) - 0.5) * 0.65;
            float dist = length(gv - offset);
            float twinkle = 0.5 + 0.5 * sin(uTime * (1.5 + rnd * 3.2) + rnd * 40.0);
            float star = smoothstep(0.075, 0.0, dist) * twinkle;
            col += vec3(1.0, 0.95, 0.86) * star * (0.55 * uSkyBrightness + 0.15);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(geo, this.skyMat);
    this.scene.add(this.skyDome);
  }

  /* --------------------------------------------------------------------------
   * 3. Four-World Creative Stage Pedestal
   *    (0) Nebula:     Holographic Energy Ripple Waves synced to custom particle colors
   *    (1) Cosmic:     Obsidian & Engraved Brass Astronomical Star-Chart Dial
   *    (2) Patisserie: Ivory Porcelain Tier Platter with Rose-Gold Filigree Rim
   *    (3) Origami:    Tranquil Zen Water Pond with Expanding Golden Ripples
   * ----------------------------------------------------------------------- */
  #createStagePedestal() {
    const geo = new THREE.CircleGeometry(14.5, 72);
    geo.rotateX(-Math.PI / 2);

    this.iceMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uVisibility: { value: 1.0 },
        uStyleWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
        uCoreColor: { value: new THREE.Color(THEMES.aurora.iceCore) },
        uRimColor: { value: new THREE.Color(THEMES.aurora.iceRim) },
        uCustomA: { value: this.customColors.colorA.clone() },
        uCustomB: { value: this.customColors.colorB.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz / 14.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vLocal;
        uniform float uTime;
        uniform float uAudio;
        uniform float uVisibility;
        uniform vec4 uStyleWeights;
        uniform vec3 uCoreColor;
        uniform vec3 uRimColor;
        uniform vec3 uCustomA;
        uniform vec3 uCustomB;

        void main() {
          float r = length(vLocal);
          if (r > 1.0 || uVisibility < 0.01) discard;

          float angle = atan(vLocal.y, vLocal.x);
          float outerFade = smoothstep(1.0, 0.64, r);

          // (0) Nebula: Holographic Energy Ripple Waves
          float pulseWave = sin(r * 28.0 - uTime * 2.6) * 0.5 + 0.5;
          float holoRings = pow(pulseWave, 6.0) * smoothstep(0.95, 0.15, r) * (0.45 + uAudio * 0.35);
          float coreGlow0 = exp(-r * r * 5.2) * (0.36 + uAudio * 0.22);
          float orbitLine = smoothstep(0.014, 0.0, abs(r - 0.68));
          vec3 col0 = mix(uCustomB * 0.55, uCustomA, clamp(holoRings + orbitLine, 0.0, 1.0)) + uCustomA * coreGlow0;
          float alpha0 = clamp((coreGlow0 + holoRings * 0.65 + orbitLine * 0.55) * outerFade, 0.0, 0.78);

          // (1) Cosmic Orrery: Engraved Brass Astronomical Star-Chart Dial
          float chartDisk = smoothstep(0.86, 0.82, r);
          vec3 obsidian = vec3(0.03, 0.05, 0.1);
          float ringOuter = smoothstep(0.011, 0.0, abs(r - 0.8));
          float ringMid = smoothstep(0.008, 0.0, abs(r - 0.58));
          float ringInner = smoothstep(0.008, 0.0, abs(r - 0.32));
          float degreeTicks = smoothstep(0.68, 0.7, r) * smoothstep(0.78, 0.76, r) * smoothstep(0.88, 0.98, cos(angle * 36.0 + uTime * 0.15)) * 0.65;
          float meridian = smoothstep(0.01, 0.0, abs(sin(angle * 4.0))) * smoothstep(0.8, 0.2, r) * 0.22;
          vec3 brass = vec3(0.88, 0.71, 0.38);
          float brassMask = clamp(ringOuter + ringMid * 0.75 + ringInner * 0.65 + degreeTicks + meridian, 0.0, 1.0);
          vec3 col1 = mix(obsidian + uCustomA * exp(-r * r * 5.0) * 0.2, brass, brassMask);
          float alpha1 = chartDisk * 0.88;

          // (2) Patisserie: Porcelain Tier Platter with Gold Filigree Scallop Rim
          float scallopR = r + sin(angle * 24.0) * 0.012;
          float platter = smoothstep(0.82, 0.79, scallopR);
          vec3 porcelain = vec3(0.18, 0.11, 0.15) + exp(-r * r * 4.0) * vec3(0.16, 0.09, 0.11);
          float goldRim = smoothstep(0.015, 0.0, abs(scallopR - 0.785));
          float innerFiligree = smoothstep(0.009, 0.0, abs(r - 0.64));
          vec3 roseGold = vec3(0.95, 0.76, 0.56);
          vec3 col2 = mix(porcelain, roseGold, clamp(goldRim + innerFiligree * 0.65, 0.0, 1.0));
          float alpha2 = platter * 0.86;

          // (3) Origami: Zen Water Pond with Expanding Golden Lotus Ripples
          vec3 pondBase = mix(vec3(0.02, 0.07, 0.07), uCoreColor * 0.5, 0.4);
          float waterRipples = pow(sin(r * 22.0 - uTime * 1.4) * 0.5 + 0.5, 7.0) * smoothstep(0.95, 0.12, r);
          float lanternPool = exp(-r * r * 6.0) * (0.34 + uAudio * 0.15);
          vec3 col3 = pondBase + vec3(1.0, 0.75, 0.38) * (lanternPool + waterRipples * 0.42);
          float alpha3 = outerFade * 0.82;

          vec4 w = uStyleWeights;
          vec3 finalCol = col0 * w.x + col1 * w.y + col2 * w.z + col3 * w.w;
          float finalAlpha = (alpha0 * w.x + alpha1 * w.y + alpha2 * w.z + alpha3 * w.w) * uVisibility;

          if (finalAlpha < 0.005) discard;
          gl_FragColor = vec4(finalCol, clamp(finalAlpha, 0.0, 0.94));
        }
      `,
    });

    this.iceBaseMesh = new THREE.Mesh(geo, this.iceMat);
    this.iceBaseMesh.position.y = -CONFIG.tree.height * 0.5 - 0.85;
    this.iceBaseMesh.renderOrder = -1;
    this.mainGroup.add(this.iceBaseMesh);
  }

  /* --------------------------------------------------------------------------
   * 4A. Spiral Stream / Caramel Silk Ribbon
   * ----------------------------------------------------------------------- */
  #createSpiralRibbon() {
    const points = [];
    const totalSteps = 180;
    const loops = 4.6;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;

    for (let i = 0; i <= totalSteps; i++) {
      const t = i / totalSteps;
      const y = t * (height + 0.8) - halfH - 0.4;
      const r = (radius + 1.15) * (1.0 - t * 0.94) + 0.32;
      const angle = t * Math.PI * 2 * loops;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }

    const curve = new THREE.CatmullRomCurve3(points);
    const tubeGeo = new THREE.TubeGeometry(curve, 240, 0.115, 8, false);

    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uVisibility: { value: 1.0 },
        uTubeFactor: { value: 0.0 },
        uSilkMode: { value: 0.0 },
        uGlowIntensity: { value: CONFIG.defaults.ribbonGlow },
        uColorA: { value: new THREE.Color(THEMES.aurora.ribbonA) },
        uColorB: { value: new THREE.Color(THEMES.aurora.ribbonB) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uVisibility;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float expand = 1.0 + (1.0 - uVisibility) * 0.55;
          pos.xz *= expand;
          pos.y += sin(uv.x * 24.0 - uTime * 1.8) * 0.06;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uAudio;
        uniform float uVisibility;
        uniform float uTubeFactor;
        uniform float uSilkMode;
        uniform float uGlowIntensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;

        void main() {
          float effVis = uVisibility * uTubeFactor * clamp(uGlowIntensity, 0.0, 1.6);
          if (effVis < 0.01) discard;

          float flow1 = sin(vUv.x * 36.0 - uTime * 2.4) * 0.5 + 0.5;
          float flow2 = sin(vUv.x * 14.0 - uTime * 1.2 + 1.5) * 0.5 + 0.5;
          float endFade = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
          float across = sin(vUv.y * 3.14159);

          float silkSheen = pow(across, 0.65) * (0.45 + 0.38 * pow(flow2, 2.0));
          vec3 silkCol = mix(uColorB * 0.55, uColorA * 0.88, silkSheen);
          float silkAlpha = (0.46 + silkSheen * 0.36) * endFade;

          float shimmer = pow(flow1, 3.5) * 0.65 + flow2 * 0.3 + 0.2;
          vec3 streamCol = mix(uColorB, uColorA, clamp(flow1 + 0.18, 0.0, 1.0)) * (0.72 + flow1 * 0.28) * (1.0 + uAudio * 0.35);
          float streamAlpha = clamp(shimmer * (0.45 + 0.55 * across) * endFade * 0.72, 0.0, 0.82);

          vec3 col = mix(streamCol, silkCol, uSilkMode);
          float alpha = mix(streamAlpha, silkAlpha, uSilkMode) * clamp(effVis, 0.0, 1.15);

          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
        }
      `,
    });

    this.ribbonMesh = new THREE.Mesh(tubeGeo, this.ribbonMat);
    this.mainGroup.add(this.ribbonMesh);
  }

  /* --------------------------------------------------------------------------
   * 4B. Floating Fairy Sparks Garland
   * ----------------------------------------------------------------------- */
  #createFairyLights() {
    const count = CONFIG.counts.fairyLights;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;
    const loops = 8.5;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    const bulbAttr = new Float32Array(count * 3);

    const tmp = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const t = (i + 0.5) / count;
      const y = t * (height * 0.94) - halfH + 0.35 + (Math.random() - 0.5) * 0.38;
      const rCone = Math.max(0.45, radius * (1.0 - t * 0.95));
      const r = rCone * (0.85 + (i % 5) * 0.045);
      const angle = t * Math.PI * 2 * loops + (Math.random() - 0.5) * 0.16;

      posTree[i3] = Math.cos(angle) * r;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = Math.sin(angle) * r;

      sampleScatterPoint(tmp, 9, 24);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      bulbAttr[i3] = 0.78 + Math.random() * 0.55;
      bulbAttr[i3 + 1] = Math.random() * Math.PI * 2;
      bulbAttr[i3 + 2] = Math.random();
    }

    this.fairyGeo = new THREE.BufferGeometry();
    this.fairyGeo.setAttribute('position', new THREE.BufferAttribute(posTree, 3));
    this.fairyGeo.setAttribute('aPosScatter', new THREE.BufferAttribute(posScatter, 3));
    this.fairyGeo.setAttribute('aPosText', new THREE.BufferAttribute(posText, 3));
    this.fairyGeo.setAttribute('aBulb', new THREE.BufferAttribute(bulbAttr, 3));

    this.fairyMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uAudio: { value: 0.0 },
        uIntensity: { value: 0.0 },
        uWarmth: { value: 0.8 },
        uThemeTint: { value: this.customColors.colorA.clone() },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPosScatter;
        attribute vec3 aPosText;
        attribute vec3 aBulb;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uSwirlImpulse;
        uniform float uAudio;

        varying float vGlow;
        varying float vTemp;

        void main() {
          vec3 p = position * uWeightTree + aPosScatter * uWeightScatter + aPosText * uWeightText;
          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (1.7 + aBulb.z * 1.2);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.2);
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float breath = 0.72 + 0.28 * sin(uTime * (1.6 + aBulb.x * 1.1) + aBulb.y);
          vGlow = breath * (1.0 + uAudio * 0.28);
          vTemp = aBulb.z;

          float size = 30.0 * aBulb.x * (1.0 + uAudio * 0.22);
          gl_PointSize = clamp((size * uPixelRatio) / max(-mvPosition.z, 1.0), 2.0, 20.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        uniform float uWarmth;
        uniform vec3 uThemeTint;
        varying float vGlow;
        varying float vTemp;

        void main() {
          if (uIntensity < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float filament = exp(-d * 17.5);
          float aura = exp(-d * 5.6) * 0.34;

          vec3 tungstenCore = vec3(1.0, 0.92, 0.76);
          vec3 tungstenAmber = mix(vec3(1.0, 0.58, 0.2), vec3(1.0, 0.76, 0.4), vTemp);
          vec3 amberMixed = mix(uThemeTint, tungstenAmber, uWarmth);

          vec3 col = tungstenCore * (filament * 1.2) + amberMixed * aura;
          float alpha = clamp((filament + aura) * vGlow * uIntensity, 0.0, 0.96);

          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col * vGlow * min(uIntensity, 1.15), alpha);
        }
      `,
    });

    this.fairyPoints = new THREE.Points(this.fairyGeo, this.fairyMat);
    this.fairyPoints.frustumCulled = false;
    this.mainGroup.add(this.fairyPoints);
  }

  /* --------------------------------------------------------------------------
   * 5. Overhead Pin-Spot Volumetric Light Shaft
   * ----------------------------------------------------------------------- */
  #createSpotlightBeam() {
    const geo = new THREE.ConeGeometry(13.6, 44, 48, 1, true);
    this.beamMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBeamVis: { value: 0.0 },
        uBeamColor: { value: new THREE.Color(0xfff0d2) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vViewNormal;
        void main() {
          vUv = uv;
          vViewNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vViewNormal;
        uniform float uTime;
        uniform float uBeamVis;
        uniform vec3 uBeamColor;

        void main() {
          if (uBeamVis < 0.004) discard;
          float facing = pow(abs(vViewNormal.z), 2.35);
          float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y) * (0.45 + 0.55 * vUv.y);
          float shimmer = 0.92 + 0.08 * sin(vUv.y * 12.0 - uTime * 0.9);
          float alpha = facing * verticalFade * shimmer * 0.072 * uBeamVis;
          if (alpha < 0.0015) discard;
          gl_FragColor = vec4(uBeamColor, alpha);
        }
      `,
    });

    this.beamMesh = new THREE.Mesh(geo, this.beamMat);
    this.beamMesh.position.set(1.1, 6.2, 1.8);
    this.beamMesh.rotation.set(-0.045, 0, 0.035);
    this.beamMesh.renderOrder = 2;
    this.beamMesh.visible = false;
    this.scene.add(this.beamMesh);
  }

  /* --------------------------------------------------------------------------
   * 6. Ambient Outer Stardust Halo (Synced to Custom Particle Colors & Rainbow!)
   * ----------------------------------------------------------------------- */
  #createStardustField() {
    const count = CONFIG.counts.dust;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    const randomAttr = new Float32Array(count * 3);

    const tmp = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const t = Math.random();
      const y = t * (height + 2.4) - halfH - 1.2;
      const rCone = (radius + 2.4) * (1.0 - t * 0.88) + 0.8 + Math.random() * 2.6;
      const angle = Math.random() * Math.PI * 2;
      posTree[i3] = Math.cos(angle) * rCone;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = Math.sin(angle) * rCone;

      sampleScatterPoint(tmp, 10, 32);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      randomAttr[i3] = 0.55 + Math.random() * 1.45;
      randomAttr[i3 + 1] = Math.random() * Math.PI * 2;
      randomAttr[i3 + 2] = Math.random();
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(posTree, 3));
    this.dustGeo.setAttribute('aPosScatter', new THREE.BufferAttribute(posScatter, 3));
    this.dustGeo.setAttribute('aPosText', new THREE.BufferAttribute(posText, 3));
    this.dustGeo.setAttribute('aRandom', new THREE.BufferAttribute(randomAttr, 3));

    this.dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uAudio: { value: 0.0 },
        uTreeOpacity: { value: 0.42 },
        uDustBrightness: { value: 0.92 },
        uSizeScale: { value: 0.88 },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPosScatter;
        attribute vec3 aPosText;
        attribute vec3 aRandom;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uSwirlImpulse;
        uniform float uAudio;
        uniform float uSizeScale;

        varying float vTwinkle;
        varying float vColorMix;

        void main() {
          vec3 p = position * uWeightTree + aPosScatter * uWeightScatter + aPosText * uWeightText;

          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (1.8 + aRandom.z * 1.4);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.22);
            p.y += sin(aRandom.y + uTime * 3.0) * uSwirlImpulse * 1.6;
          }

          float driftAmp = mix(0.26, 0.06, uWeightText);
          p.x += sin(uTime * 0.95 + aRandom.y) * driftAmp;
          p.y += cos(uTime * 0.8 + aRandom.y * 1.3) * driftAmp;
          p.z += sin(uTime * 0.7 + aRandom.y * 0.7) * driftAmp;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          vTwinkle = 0.45 + 0.55 * sin(uTime * (2.1 + aRandom.x * 1.5) + aRandom.y * 6.28);
          vColorMix = aRandom.z;

          float treeBase = 92.0 * uSizeScale;
          float baseSize = mix(treeBase, 118.0, uWeightScatter) * aRandom.x;
          baseSize = mix(baseSize, 108.0 * aRandom.x, uWeightText);
          float audioScale = 1.0 + uAudio * 0.38 + uSwirlImpulse * 0.28;
          gl_PointSize = clamp((baseSize * audioScale * uPixelRatio) / max(-mvPosition.z, 1.0), 1.8, 20.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uRainbow;
        uniform float uWeightTree;
        uniform float uTreeOpacity;
        uniform float uDustBrightness;
        varying float vTwinkle;
        varying float vColorMix;

        vec3 spectral(float t) {
          return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * 10.0);
          float crossRay = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.8)
                         + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.8);
          float glow = clamp(core + crossRay * 0.28, 0.0, 1.0);

          vec3 col = mix(uColorB, uColorA, vColorMix);
          if (uRainbow > 0.5) {
            col = mix(col, spectral(vColorMix - uTime * 0.14), 0.78);
          }

          float modeOpacity = mix(0.88, uTreeOpacity, uWeightTree);
          float brightness = mix(1.05, uDustBrightness, uWeightTree);
          float alpha = glow * (0.42 + 0.58 * vTwinkle) * modeOpacity;
          gl_FragColor = vec4(col * brightness, alpha);
        }
      `,
    });

    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.mainGroup.add(this.dustPoints);

    this.dustWeights = { tree: 1, scatter: 0, text: 0 };
    this.swirlImpulse = 0;
    this.lastMode = 'TREE';
  }

  /* --------------------------------------------------------------------------
   * 7. Atmospheric Bokeh Snowfall
   * ----------------------------------------------------------------------- */
  #createSnowfall() {
    const count = CONFIG.counts.snow;
    const positions = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 110;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 68;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 78;

      params[i * 4] = 1.4 + Math.random() * 2.4;
      params[i * 4 + 1] = 0.6 + Math.random() * 1.5;
      params[i * 4 + 2] = Math.random() * Math.PI * 2;
      params[i * 4 + 3] = 0.55 + Math.random() * 1.25;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aParams', new THREE.BufferAttribute(params, 4));

    this.snowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uDensity: { value: CONFIG.defaults.snowDensity },
        uSnowOpacity: { value: 0.4 },
        uColor: { value: new THREE.Color(0xdce8f5) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aParams;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDensity;
        uniform float uSnowOpacity;

        varying float vAlpha;

        void main() {
          float seed = fract(sin(aParams.z * 127.1) * 43758.5453);
          float isVisible = step(seed, uDensity);

          vec3 p = position;
          float rangeY = 68.0;
          p.y = mod(p.y - uTime * aParams.x + rangeY * 0.5, rangeY) - rangeY * 0.5;
          p.x += sin(uTime * 0.58 + aParams.z) * aParams.y;
          p.z += cos(uTime * 0.42 + aParams.z * 1.4) * aParams.y * 0.65;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float depthFade = smoothstep(-95.0, -18.0, mvPosition.z) * smoothstep(-4.0, -14.0, mvPosition.z);
          vAlpha = isVisible * depthFade * uSnowOpacity;
          gl_PointSize = isVisible * clamp((23.0 * aParams.w * uPixelRatio) / max(-mvPosition.z, 1.0), 1.6, 15.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.004) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.08, d);
          gl_FragColor = vec4(uColor, soft * soft * vAlpha);
        }
      `,
    });

    this.snowPoints = new THREE.Points(geo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  triggerVortexImpulse(strength = 1.0) {
    this.swirlImpulse = Math.min(1.35, Math.max(this.swirlImpulse, strength));
  }

  setTextTargetPositions(flatDustFloat32, flatNebulaFloat32) {
    const attr = this.dustGeo.getAttribute('aPosText');
    if (flatDustFloat32 && flatDustFloat32.length >= attr.array.length) {
      attr.array.set(flatDustFloat32.subarray(0, attr.array.length));
      attr.needsUpdate = true;
    }

    const fairyAttr = this.fairyGeo.getAttribute('aPosText');
    if (fairyAttr && flatDustFloat32 && flatDustFloat32.length >= fairyAttr.array.length) {
      fairyAttr.array.set(flatDustFloat32.subarray(0, fairyAttr.array.length));
      fairyAttr.needsUpdate = true;
    }

    const nebAttr = this.nebulaGeo.getAttribute('aPosText');
    if (nebAttr && flatNebulaFloat32 && flatNebulaFloat32.length >= nebAttr.array.length) {
      nebAttr.array.set(flatNebulaFloat32.subarray(0, nebAttr.array.length));
      nebAttr.needsUpdate = true;
    }
  }

  applyScenicPreset(scenicId, immediate = false) {
    const id = normalizeScenicId(scenicId);
    const preset = SCENIC_PRESETS[id] ?? SCENIC_PRESETS.nebula;
    this.currentScenicId = preset.id;
    const S = preset.shaders;

    if (immediate) {
      this.styleWeights.nebula = preset.id === 'nebula' ? 1 : 0;
      this.styleWeights.cosmic = preset.id === 'cosmic' ? 1 : 0;
      this.styleWeights.patisserie = preset.id === 'patisserie' ? 1 : 0;
      this.styleWeights.origami = preset.id === 'origami' ? 1 : 0;
      this.nebulaVis = S.nebulaTreeActive;

      this.skyMat.uniforms.uAuroraStrength.value = S.skyAuroraStrength;
      this.skyMat.uniforms.uSkyBrightness.value = S.skyBrightness;
      this.ribbonMat.uniforms.uTubeFactor.value = S.ribbonTubeFactor;
      this.ribbonMat.uniforms.uSilkMode.value = S.ribbonSilkMode;
      this.fairyMat.uniforms.uWarmth.value = S.fairyWarmth;
      this.dustMat.uniforms.uTreeOpacity.value = S.dustTreeOpacity;
      this.dustMat.uniforms.uDustBrightness.value = S.dustBrightness;
      this.dustMat.uniforms.uSizeScale.value = S.dustSizeScale;
      this.snowMat.uniforms.uSnowOpacity.value = S.snowOpacity;
      this.beamMat.uniforms.uBeamVis.value = S.spotlightBeam;
    } else {
      this.triggerVortexImpulse(0.9);
    }
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.aurora;
    this.currentThemeId = theme.id;

    this.skyMat.uniforms.uColorTop.value.set(theme.bgTop);
    this.skyMat.uniforms.uColorMid.value.set(theme.bgMid);
    this.skyMat.uniforms.uColorHorizon.value.set(theme.bgHorizon);
    this.skyMat.uniforms.uAuroraA.value.set(theme.auroraA);
    this.skyMat.uniforms.uAuroraB.value.set(theme.auroraB);

    this.iceMat.uniforms.uCoreColor.value.set(theme.iceCore);
    this.iceMat.uniforms.uRimColor.value.set(theme.iceRim);

    this.ribbonMat.uniforms.uColorA.value.set(theme.ribbonA);
    this.ribbonMat.uniforms.uColorB.value.set(theme.ribbonB);
  }

  /**
   * Live update particle primary/secondary colors & rainbow spectrum flow across shaders!
   */
  applyParticleColors({ colorA, colorB, rainbow }) {
    this.customColors.colorA.set(colorA);
    this.customColors.colorB.set(colorB);
    this.customColors.rainbow = rainbow ? 1.0 : 0.0;

    this.nebulaMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.nebulaMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.nebulaMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.dustMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.dustMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.dustMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.iceMat.uniforms.uCustomA.value.copy(this.customColors.colorA);
    this.iceMat.uniforms.uCustomB.value.copy(this.customColors.colorB);
    this.fairyMat.uniforms.uThemeTint.value.copy(this.customColors.colorA);
    this.ribbonMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.ribbonMat.uniforms.uColorB.value.copy(this.customColors.colorB);
  }

  setPixelRatio(dpr) {
    this.nebulaMat.uniforms.uPixelRatio.value = dpr;
    this.dustMat.uniforms.uPixelRatio.value = dpr;
    this.snowMat.uniforms.uPixelRatio.value = dpr;
    this.fairyMat.uniforms.uPixelRatio.value = dpr;
  }

  update(dt, state, audioEnergy, elapsedTime) {
    const preset = SCENIC_PRESETS[this.currentScenicId] ?? SCENIC_PRESETS.nebula;
    const S = preset.shaders;
    const audio = Math.min(1.25, audioEnergy * state.settings.audioReactivity);
    const isTextMode = state.mode === 'TEXT' || state.mode.startsWith('NUM_');
    const isTree = state.mode === 'TREE';

    if (state.mode !== this.lastMode) {
      this.lastMode = state.mode;
      if (!state.reducedMotion) {
        this.triggerVortexImpulse(1.0);
      }
    }
    this.swirlImpulse = damp(this.swirlImpulse, 0, 2.6, dt);

    const morphRate = 3.8;
    this.styleWeights.nebula = damp(this.styleWeights.nebula, preset.id === 'nebula' ? 1 : 0, morphRate, dt);
    this.styleWeights.cosmic = damp(this.styleWeights.cosmic, preset.id === 'cosmic' ? 1 : 0, morphRate, dt);
    this.styleWeights.patisserie = damp(this.styleWeights.patisserie, preset.id === 'patisserie' ? 1 : 0, morphRate, dt);
    this.styleWeights.origami = damp(this.styleWeights.origami, preset.id === 'origami' ? 1 : 0, morphRate, dt);
    const wSum =
      this.styleWeights.nebula +
        this.styleWeights.cosmic +
        this.styleWeights.patisserie +
        this.styleWeights.origami || 1;
    this.iceMat.uniforms.uStyleWeights.value.set(
      this.styleWeights.nebula / wSum,
      this.styleWeights.cosmic / wSum,
      this.styleWeights.patisserie / wSum,
      this.styleWeights.origami / wSum
    );

    // Pure Light-Particle Nebula Tree visibility & morphing
    this.nebulaVis = damp(this.nebulaVis, S.nebulaTreeActive, 4.2, dt);
    this.nebulaMat.uniforms.uVisibility.value = this.nebulaVis * clampGlow(state.settings.ribbonGlow);
    this.nebulaPoints.visible = this.nebulaVis > 0.01;

    // Sky dome
    this.skyMat.uniforms.uAuroraStrength.value = damp(this.skyMat.uniforms.uAuroraStrength.value, S.skyAuroraStrength, morphRate, dt);
    this.skyMat.uniforms.uSkyBrightness.value = damp(this.skyMat.uniforms.uSkyBrightness.value, S.skyBrightness, morphRate, dt);
    this.skyMat.uniforms.uTime.value = elapsedTime;
    this.skyMat.uniforms.uAudio.value = audio;

    // Stage pedestal
    const targetIceVis = isTree ? 1.0 : 0.0;
    this.iceMat.uniforms.uVisibility.value = damp(this.iceMat.uniforms.uVisibility.value, targetIceVis, 3.5, dt);
    this.iceMat.uniforms.uTime.value = elapsedTime;
    this.iceMat.uniforms.uAudio.value = audio;
    this.iceBaseMesh.visible = this.iceMat.uniforms.uVisibility.value > 0.01;

    // Spiral ribbon
    this.ribbonMat.uniforms.uVisibility.value = damp(this.ribbonMat.uniforms.uVisibility.value, isTree ? 1 : 0, 3.5, dt);
    this.ribbonMat.uniforms.uTubeFactor.value = damp(this.ribbonMat.uniforms.uTubeFactor.value, S.ribbonTubeFactor, morphRate, dt);
    this.ribbonMat.uniforms.uSilkMode.value = damp(this.ribbonMat.uniforms.uSilkMode.value, S.ribbonSilkMode, morphRate, dt);
    this.ribbonMat.uniforms.uTime.value = elapsedTime;
    this.ribbonMat.uniforms.uAudio.value = audio;
    this.ribbonMat.uniforms.uGlowIntensity.value = state.settings.ribbonGlow;
    this.ribbonMesh.visible =
      this.ribbonMat.uniforms.uVisibility.value * this.ribbonMat.uniforms.uTubeFactor.value > 0.008;

    // Spotlight shaft
    const targetBeam = isTree ? S.spotlightBeam : 0.0;
    this.beamMat.uniforms.uBeamVis.value = damp(this.beamMat.uniforms.uBeamVis.value, targetBeam, 3.2, dt);
    this.beamMat.uniforms.uTime.value = elapsedTime;
    this.beamMesh.visible = this.beamMat.uniforms.uBeamVis.value > 0.004;

    // Morph weights shared across Nebula Core, Stardust & Fairy Sparks
    const targetTree = isTree ? 1 : 0;
    const targetText = isTextMode ? 1 : 0;
    const targetScatter = !isTree && !isTextMode ? 1 : 0;

    this.dustWeights.tree = damp(this.dustWeights.tree, targetTree, 3.2, dt);
    this.dustWeights.scatter = damp(this.dustWeights.scatter, targetScatter, 3.2, dt);
    this.dustWeights.text = damp(this.dustWeights.text, targetText, 3.8, dt);
    const sum = this.dustWeights.tree + this.dustWeights.scatter + this.dustWeights.text || 1;
    const wTree = this.dustWeights.tree / sum;
    const wScatter = this.dustWeights.scatter / sum;
    const wText = this.dustWeights.text / sum;

    if (this.nebulaPoints.visible) {
      this.nebulaMat.uniforms.uWeightTree.value = wTree;
      this.nebulaMat.uniforms.uWeightScatter.value = wScatter;
      this.nebulaMat.uniforms.uWeightText.value = wText;
      this.nebulaMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
      this.nebulaMat.uniforms.uTime.value = elapsedTime;
      this.nebulaMat.uniforms.uAudio.value = audio;
    }

    const fairyTarget = S.fairyLightFactor * state.settings.ribbonGlow * (isTree ? 1.0 : 0.45);
    this.fairyMat.uniforms.uIntensity.value = damp(this.fairyMat.uniforms.uIntensity.value, fairyTarget, 3.8, dt);
    this.fairyMat.uniforms.uWarmth.value = damp(this.fairyMat.uniforms.uWarmth.value, S.fairyWarmth, morphRate, dt);
    this.fairyMat.uniforms.uWeightTree.value = wTree;
    this.fairyMat.uniforms.uWeightScatter.value = wScatter;
    this.fairyMat.uniforms.uWeightText.value = wText;
    this.fairyMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.fairyMat.uniforms.uTime.value = elapsedTime;
    this.fairyMat.uniforms.uAudio.value = audio;
    this.fairyPoints.visible = this.fairyMat.uniforms.uIntensity.value > 0.01;

    this.dustMat.uniforms.uTreeOpacity.value = damp(this.dustMat.uniforms.uTreeOpacity.value, S.dustTreeOpacity, morphRate, dt);
    this.dustMat.uniforms.uDustBrightness.value = damp(this.dustMat.uniforms.uDustBrightness.value, S.dustBrightness, morphRate, dt);
    this.dustMat.uniforms.uSizeScale.value = damp(this.dustMat.uniforms.uSizeScale.value, S.dustSizeScale, morphRate, dt);
    this.dustMat.uniforms.uWeightTree.value = wTree;
    this.dustMat.uniforms.uWeightScatter.value = wScatter;
    this.dustMat.uniforms.uWeightText.value = wText;
    this.dustMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.dustMat.uniforms.uTime.value = elapsedTime;
    this.dustMat.uniforms.uAudio.value = audio;

    this.snowMat.uniforms.uSnowOpacity.value = damp(this.snowMat.uniforms.uSnowOpacity.value, S.snowOpacity, morphRate, dt);
    this.snowMat.uniforms.uTime.value = state.reducedMotion ? elapsedTime * 0.25 : elapsedTime;
    this.snowMat.uniforms.uDensity.value = state.settings.snowDensity;
  }
}

function clampGlow(v) {
  return Math.max(0.25, Math.min(1.5, v));
}
