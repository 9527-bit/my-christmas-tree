/**
 * Pure GPU Particle-Effects Christmas Tree & Atmospheric Shader Engine (4.1 Edition)
 *
 * Dedicated 100% to luminous particle & light-wave artistry:
 * 1. Core Nebula Particle Tree (10,000 GPU particles: 4 braided helices + 16 star-scallop bough waves + firefly core)
 * 2. Hero Diamond Star-Sparks (420 large multi-ray jewel beacons for vivid depth in Tree & Scatter Galaxy modes)
 * 3. Apex Supernova Star Crown (faceted crystal core + billboard 8-ray custom-colored supernova shader)
 * 4. Holographic Energy Ripple Pedestal (audio-reactive concentric pulse rings synced to particle colors)
 * 5. Outer Bokeh Stardust Halo (2,600 particles) + Winter Snowfall (1,400 particles) + Starry Aurora Sky Dome
 */

import * as THREE from 'three';
import { CONFIG, PARTICLE_STAGE_PROFILE, THEMES } from '../config.js';
import { damp } from '../utils/math.js';

/**
 * Samples a screen-filling 3D galaxy volume biased toward the camera frustum
 * so scattered particles surround the viewer closely with vivid depth-of-field bokeh
 * instead of disappearing far behind the scene.
 */
function sampleGalaxyPoint(out, minR = 10.5, maxR = 40.0) {
  const u = Math.random();
  const v = Math.random();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);
  // Hollow inner core (minR >= 10.5) + wide 3D shell prevents center pile-up / additive whiteout!
  const r = minR + Math.pow(Math.random(), 0.65) * (maxR - minR);
  out.x = r * Math.sin(phi) * Math.cos(theta) * 1.35;
  out.y = r * Math.sin(phi) * Math.sin(theta) * 0.95 + 1.0;
  out.z = r * Math.cos(phi) * 1.05;
  return out;
}

export class ShaderEffects {
  constructor(scene, mainGroup) {
    this.scene = scene;
    this.mainGroup = mainGroup;

    this.swirlImpulse = 0;
    this.lastMode = 'TREE';
    this.currentThemeId = CONFIG.defaults.theme;

    this.customColors = {
      colorA: new THREE.Color(CONFIG.defaults.particleColorA),
      colorB: new THREE.Color(CONFIG.defaults.particleColorB),
      rainbow: CONFIG.defaults.particleRainbow ? 1.0 : 0.0,
    };

    this.morphWeights = { tree: 1, scatter: 0, text: 0 };

    this.#createSkyDome();
    this.#createHolographicBase();
    this.#createNebulaParticleTree();
    this.#createHeroStarSparks();
    this.#createCrownSupernova();
    this.#createStardustField();
    this.#createSnowfall();
  }

  /* --------------------------------------------------------------------------
   * 1. Core Luminous Nebula Particle Tree (10,000 GPU Particles in 1 Draw Call)
   * ----------------------------------------------------------------------- */
  #createNebulaParticleTree() {
    const count = CONFIG.counts.nebulaCore;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    // aMeta: x = normalizedHeight (0..1), y = role (0=helix, 0.5=bough wave, 1=firefly spark), z = phase, w = sizeMult
    const metaAttr = new Float32Array(count * 4);

    const tmp = new THREE.Vector3();
    const helixCut = Math.floor(count * 0.38);
    const ringCut = Math.floor(count * 0.78);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      let t = 0;
      let x = 0;
      let y = 0;
      let z = 0;
      let role = 0;
      let sizeMult = 1.0;

      if (i < helixCut) {
        // A) 4 Braided Double-Helix Energy Streams wrapping upward
        const arm = i % 4;
        const pairOffset = (arm % 2) * 0.34 + Math.floor(arm / 2) * Math.PI;
        t = Math.pow(Math.random(), 0.9);
        y = t * height - halfH;
        const rCone = Math.max(0.2, radius * (1.0 - t * 0.95));
        const turns = 4.6;
        const armAngle = t * Math.PI * 2 * turns + pairOffset;
        const spread = (1.0 - t * 0.52) * 0.52;
        const jitterR = (Math.random() - 0.5) * spread;
        const jitterY = (Math.random() - 0.5) * spread * 0.85;
        const r = Math.max(0.08, rCone + jitterR);
        x = Math.cos(armAngle) * r;
        y += jitterY;
        z = Math.sin(armAngle) * r;
        role = 0.0;
        sizeMult = 0.95 + Math.random() * 0.95;
      } else if (i < ringCut) {
        // B) 16 Architectural Star-Scalloped Light-Wave Bough Tiers
        const tiers = 16;
        const localIdx = i - helixCut;
        const tier = localIdx % tiers;
        const baseT = (tier + 0.35) / (tiers + 0.45);
        t = THREE.MathUtils.clamp(baseT + (Math.random() - 0.5) * 0.034, 0, 1);
        y = t * height - halfH;
        const rMax = Math.max(0.28, radius * 1.05 * (1.0 - t * 0.95));
        const rimBias = 0.42 + 0.6 * Math.pow(Math.random(), 0.4);
        const angle = Math.random() * Math.PI * 2;
        const scallop = 1.0 + 0.08 * Math.cos(angle * 7.0 + tier * 0.9);
        const r = rMax * rimBias * scallop;
        x = Math.cos(angle) * r;
        y -= Math.pow(rimBias, 2.0) * 0.4;
        z = Math.sin(angle) * r;
        role = 0.5;
        sizeMult = 0.85 + Math.random() * 0.85;
      } else {
        // C) Ascending Inner Firefly Orbs & 4-Point Diamond Sparks
        t = Math.pow(Math.random(), 1.08);
        y = t * height - halfH;
        const rCone = radius * (1.0 - t * 0.94);
        const r = Math.sqrt(Math.random()) * rCone * 0.92;
        const angle = Math.random() * Math.PI * 2;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        role = 1.0;
        sizeMult = 1.15 + Math.random() * 1.25;
      }

      posTree[i3] = x;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = z;

      sampleGalaxyPoint(tmp, 11.0, 42.0);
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
        uParticleScale: { value: CONFIG.defaults.particleScale },
        uVisibility: { value: 1.0 },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uAudio: { value: 0.0 },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: this.customColors.rainbow },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPosScatter;
        attribute vec3 aPosText;
        attribute vec4 aMeta;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uParticleScale;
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
        varying float vWeightTree;
        varying float vWeightScatter;
        varying float vScatterFade;

        void main() {
          float hNorm = aMeta.x;
          float role = aMeta.y;
          float phase = aMeta.z;
          float sizeMult = aMeta.w;

          // Deterministic star hierarchy in SCATTER mode:
          // ~14% become large hero bokeh/diamond stars, ~36% medium constellation stars,
          // ~50% softly fade out when fully scattered to prevent additive whiteout & boost FPS!
          float tierHash = fract(phase * 17.371 + hNorm * 7.13);
          float scatterTierSize = tierHash > 0.86 ? 255.0 : (tierHash > 0.50 ? 145.0 : 45.0);
          vScatterFade = tierHash > 0.86 ? 0.82 : (tierHash > 0.50 ? 0.44 : 0.08);

          // 1) Tree living light waves
          vec3 treeP = position;
          float wave = sin(hNorm * 18.0 - uTime * 2.6 + phase);
          treeP.xz *= 1.0 + (wave * 0.036 + uAudio * 0.065) * (1.0 - hNorm * 0.4);
          if (role > 0.8) {
            treeP.y += sin(uTime * 1.25 + phase) * 0.55;
          } else {
            treeP.y += cos(uTime * 1.55 + hNorm * 10.0 + phase) * 0.09;
          }

          // 2) Scatter galaxy gentle 3D firefly float
          vec3 scatterP = aPosScatter;
          scatterP.x += sin(uTime * 0.65 + phase) * 0.65;
          scatterP.y += cos(uTime * 0.55 + phase * 1.3) * 0.55;
          scatterP.z += sin(uTime * 0.5 + phase * 0.8) * 0.65;

          vec3 p = treeP * uWeightTree + scatterP * uWeightScatter + aPosText * uWeightText;

          // Helical vortex swirl transition
          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (2.0 + hNorm * 1.5);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.24);
            p.y += sin(phase + uTime * 3.2) * uSwirlImpulse * 1.4;
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float pulseWave = 0.55 + 0.45 * sin(hNorm * 20.0 - uTime * 3.1 + phase * 2.0);
          vEnergy = pulseWave * (1.0 + uAudio * 0.5);
          vHeight = hNorm;
          vRole = role;
          vPhase = phase;
          vWeightTree = uWeightTree;
          vWeightScatter = uWeightScatter;

          float treeApexTaper = mix(1.0, 0.54, pow(hNorm, 1.28) * uWeightTree);
          float modeBase = mix(158.0 * treeApexTaper, scatterTierSize, uWeightScatter);
          modeBase = mix(modeBase, 150.0, uWeightText);

          float ptSize = (modeBase * sizeMult * uParticleScale * (0.9 + pulseWave * 0.3 + uAudio * 0.3) * uPixelRatio) / max(-mvPosition.z, 1.0);
          // Cull sub-tier dust quads when fully scattered to keep mobile FPS silky smooth
          float cullMask = (uWeightScatter > 0.88 && tierHash <= 0.38) ? 0.0 : 1.0;
          gl_PointSize = (uVisibility > 0.01 && cullMask > 0.5) ? clamp(ptSize, 2.2, 26.0) : 0.0;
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
        varying float vWeightTree;
        varying float vWeightScatter;
        varying float vScatterFade;

        vec3 spectralAurora(float t) {
          return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          if (uVisibility < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          // Crisp photonic core + soft halo + delicate 4-point starlight spikes (no flat white disc pile-up!)
          float core = exp(-d * 8.4);
          float halo = exp(-d * 3.6) * 0.44;
          float spikeMask = max(step(0.7, vRole), vWeightScatter * 0.65);
          float spikes = (exp(-abs(uv.x) * 22.0) * exp(-abs(uv.y) * 5.6)
                        + exp(-abs(uv.y) * 22.0) * exp(-abs(uv.x) * 5.6)) * spikeMask * 0.42;
          float shape = clamp(core + halo + spikes, 0.0, 1.0);

          // Dual-color gradient (uColorB -> uColorA) or full prismatic rainbow flow
          float gradT = clamp(vHeight * 0.72 + (0.28 * sin(vPhase + uTime * 0.8) + 0.14), 0.0, 1.0);
          vec3 col = mix(uColorB, uColorA, gradT);

          if (uRainbow > 0.5) {
            vec3 rainbowCol = spectralAurora(vHeight * 0.85 - uTime * 0.16 + vPhase * 0.08);
            col = mix(col, rainbowCol, 0.86);
          }

          // Preserve rich custom particle color saturation; light white sparkle only at tight center
          float whiteCoreMix = core * mix(0.24, 0.2 * (1.0 - vHeight * 0.65), vWeightTree);
          col = mix(col, vec3(1.0), whiteCoreMix);

          float treeDensityGuard = mix(0.72, 0.26, pow(vHeight, 1.3));
          float nonTreeGain = mix(0.78, vScatterFade, vWeightScatter);
          float modeGain = mix(nonTreeGain, treeDensityGuard, vWeightTree);

          float alpha = shape * (0.52 + 0.48 * vEnergy) * modeGain * uVisibility;
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col * (0.92 + vEnergy * 0.34), clamp(alpha, 0.0, 0.9));
        }
      `,
    });

    this.nebulaPoints = new THREE.Points(this.nebulaGeo, this.nebulaMat);
    this.nebulaPoints.frustumCulled = false;
    this.mainGroup.add(this.nebulaPoints);
  }

  /* --------------------------------------------------------------------------
   * 2. Hero Diamond Star-Sparks (420 Large Multi-Ray Beacons)
   *    Provides unmistakable large jewel stars on the Tree and across Scatter Galaxy!
   * ----------------------------------------------------------------------- */
  #createHeroStarSparks() {
    const count = CONFIG.counts.heroSparks;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    const seedAttr = new Float32Array(count * 3); // x: sizeMult, y: phase, z: colorMix

    const tmp = new THREE.Vector3();
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const t = Math.pow((i + 0.5) / count, 0.92);
      const y = t * (height * 0.96) - halfH + 0.25;
      const rCone = Math.max(0.35, radius * 1.04 * (1.0 - t * 0.94));
      const angle = i * goldenAngle * 5.0;

      posTree[i3] = Math.cos(angle) * rCone;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = Math.sin(angle) * rCone;

      sampleGalaxyPoint(tmp, 9.0, 36.0);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      seedAttr[i3] = 0.85 + Math.random() * 0.85;
      seedAttr[i3 + 1] = Math.random() * Math.PI * 2;
      seedAttr[i3 + 2] = t;
    }

    this.heroGeo = new THREE.BufferGeometry();
    this.heroGeo.setAttribute('position', new THREE.BufferAttribute(posTree, 3));
    this.heroGeo.setAttribute('aPosScatter', new THREE.BufferAttribute(posScatter, 3));
    this.heroGeo.setAttribute('aPosText', new THREE.BufferAttribute(posText, 3));
    this.heroGeo.setAttribute('aSeed', new THREE.BufferAttribute(seedAttr, 3));

    this.heroMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uParticleScale: { value: CONFIG.defaults.particleScale },
        uIntensity: { value: 1.0 },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uAudio: { value: 0.0 },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: this.customColors.rainbow },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPosScatter;
        attribute vec3 aPosText;
        attribute vec3 aSeed;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uParticleScale;
        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uSwirlImpulse;
        uniform float uAudio;

        varying float vTwinkle;
        varying float vMix;
        varying float vPhase;

        void main() {
          vec3 scatterP = aPosScatter;
          scatterP.x += sin(uTime * 0.55 + aSeed.y) * 0.7;
          scatterP.y += cos(uTime * 0.48 + aSeed.y * 1.2) * 0.6;

          vec3 p = position * uWeightTree + scatterP * uWeightScatter + aPosText * uWeightText;

          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (1.8 + aSeed.z * 1.4);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.2);
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          vTwinkle = 0.62 + 0.38 * sin(uTime * 2.5 + aSeed.y * 5.0);
          vMix = aSeed.z;
          vPhase = aSeed.y;

          float treeTaper = mix(1.0, 0.65, pow(aSeed.z, 1.3) * uWeightTree);
          float baseSize = mix(380.0 * treeTaper, 540.0, uWeightScatter);
          baseSize = mix(baseSize, 260.0, uWeightText);

          float ptSize = (baseSize * aSeed.x * uParticleScale * (0.88 + vTwinkle * 0.26 + uAudio * 0.3) * uPixelRatio) / max(-mvPosition.z, 1.0);
          gl_PointSize = clamp(ptSize, 3.5, 36.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uRainbow;

        varying float vTwinkle;
        varying float vMix;
        varying float vPhase;

        vec3 spectral(float t) {
          return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * 9.5);
          float aura = exp(-d * 3.4) * 0.44;
          // Crisp 4-ray diamond star flare + subtle diagonal glint
          float crossMain = exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 4.8)
                          + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 4.8);
          vec2 rotUv = vec2(uv.x - uv.y, uv.x + uv.y) * 0.7071;
          float crossDiag = (exp(-abs(rotUv.x) * 32.0) * exp(-abs(rotUv.y) * 7.5)
                           + exp(-abs(rotUv.y) * 32.0) * exp(-abs(rotUv.x) * 7.5)) * 0.35;

          float glow = clamp(core + aura + crossMain * 0.65 + crossDiag, 0.0, 1.0);

          vec3 tint = mix(uColorB, uColorA, vMix);
          if (uRainbow > 0.5) {
            tint = mix(tint, spectral(vMix * 0.85 - uTime * 0.15 + vPhase * 0.1), 0.85);
          }

          vec3 col = mix(tint, vec3(1.0), core * 0.65);
          float alpha = glow * vTwinkle * uIntensity * 0.92;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 0.98));
        }
      `,
    });

    this.heroPoints = new THREE.Points(this.heroGeo, this.heroMat);
    this.heroPoints.frustumCulled = false;
    this.mainGroup.add(this.heroPoints);
  }

  /* --------------------------------------------------------------------------
   * 3. Apex Supernova Star Crown (Faceted Light Crystal + 8-Ray Billboard Halo)
   * ----------------------------------------------------------------------- */
  #createCrownSupernova() {
    this.crownGroup = new THREE.Group();
    this.crownGroup.position.set(0, CONFIG.tree.height * 0.5 + 0.95, 0);

    const coreGeo = new THREE.OctahedronGeometry(0.62, 0);
    coreGeo.scale(0.88, 1.38, 0.88);
    this.crownCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(CONFIG.defaults.particleColorA),
      emissiveIntensity: 1.4,
      roughness: 0.12,
      metalness: 0.25,
    });
    this.crownCoreMesh = new THREE.Mesh(coreGeo, this.crownCoreMat);
    this.crownGroup.add(this.crownCoreMesh);

    const haloGeo = new THREE.PlaneGeometry(7.2, 7.2);
    this.crownHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: this.customColors.rainbow },
        uPulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uRainbow;
        uniform float uPulse;

        vec3 spectral(float t) {
          return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(p);
          float core = exp(-d * 5.0);
          float angle = atan(p.y, p.x);
          float rays8 = pow(abs(cos(angle * 4.0 + uTime * 0.32)), 10.0) * exp(-d * 2.5) * 0.72;
          float rays4 = pow(abs(cos(angle * 2.0 - uTime * 0.18)), 18.0) * exp(-d * 1.9) * 0.58;

          vec3 baseCol = mix(uColorB, uColorA, clamp(core * 1.4, 0.0, 1.0));
          if (uRainbow > 0.5) {
            baseCol = mix(baseCol, spectral(uTime * 0.12 + d * 0.45), 0.8);
          }

          float alpha = clamp((core + rays8 + rays4) * 0.9 * (1.0 + uPulse * 0.5), 0.0, 0.96) * smoothstep(1.0, 0.16, d);
          gl_FragColor = vec4(baseCol * (1.15 + core * 0.65 + uPulse * 0.4), alpha);
        }
      `,
    });
    this.crownHaloMesh = new THREE.Mesh(haloGeo, this.crownHaloMat);
    this.crownGroup.add(this.crownHaloMesh);
    this.mainGroup.add(this.crownGroup);
  }

  /* --------------------------------------------------------------------------
   * 4. Starry Midnight Aurora Sky Dome
   * ----------------------------------------------------------------------- */
  #createSkyDome() {
    const geo = new THREE.SphereGeometry(220, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uAuroraStrength: { value: PARTICLE_STAGE_PROFILE.shaders.skyAuroraStrength },
        uSkyBrightness: { value: PARTICLE_STAGE_PROFILE.shaders.skyBrightness },
        uColorTop: { value: new THREE.Color(THEMES.aurora.bgTop) },
        uColorMid: { value: new THREE.Color(THEMES.aurora.bgMid) },
        uColorHorizon: { value: new THREE.Color(THEMES.aurora.bgHorizon) },
        uAuroraA: { value: new THREE.Color(THEMES.aurora.auroraA) },
        uAuroraB: { value: new THREE.Color(THEMES.aurora.auroraB) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

          vec3 col = mix(uColorHorizon, uColorMid, smoothstep(0.32, 0.64, h));
          col = mix(col, uColorTop, smoothstep(0.60, 0.96, h));

          float wave1 = noise(vec2(dir.x * 3.1 + uTime * 0.04, dir.z * 2.4 - uTime * 0.03));
          float wave2 = noise(vec2(dir.x * 5.6 - uTime * 0.06, dir.y * 3.8 + uTime * 0.04));
          float ribbon = smoothstep(0.46, 0.88, wave1 * 0.62 + wave2 * 0.42);
          float bandMask = smoothstep(0.44, 0.64, h) * smoothstep(0.95, 0.7, h);
          vec3 aurora = mix(uAuroraA, uAuroraB, wave2) * ribbon * bandMask * (uAuroraStrength + uAudio * 0.12);
          col += aurora;

          vec2 starGrid = floor(dir.xz / max(0.18, abs(dir.y) + 0.25) * 88.0);
          float s = hash(starGrid);
          if (s > 0.9965 && dir.y > -0.05) {
            float twinkle = 0.5 + 0.5 * sin(uTime * 2.2 + s * 95.0);
            col += vec3(0.85, 0.92, 1.0) * twinkle * 0.65 * smoothstep(-0.05, 0.35, dir.y);
          }

          gl_FragColor = vec4(col * uSkyBrightness, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(geo, this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);
  }

  /* --------------------------------------------------------------------------
   * 5. Holographic Energy Ripple Pedestal
   * ----------------------------------------------------------------------- */
  #createHolographicBase() {
    const geo = new THREE.CircleGeometry(14.5, 64);
    geo.rotateX(-Math.PI / 2);

    this.iceMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uVisibility: { value: 1.0 },
        uCustomA: { value: this.customColors.colorA.clone() },
        uCustomB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: this.customColors.rainbow },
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
        uniform vec3 uCustomA;
        uniform vec3 uCustomB;
        uniform float uRainbow;

        vec3 spectral(float t) {
          return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          float r = length(vLocal);
          if (r > 1.0 || uVisibility < 0.01) discard;

          float outerFade = smoothstep(1.0, 0.58, r);
          float pulseWave = sin(r * 26.0 - uTime * 2.5) * 0.5 + 0.5;
          float holoRings = pow(pulseWave, 5.5) * smoothstep(0.95, 0.12, r) * (0.48 + uAudio * 0.38);
          float coreGlow = exp(-r * r * 5.0) * (0.36 + uAudio * 0.22);
          float orbitOuter = smoothstep(0.014, 0.0, abs(r - 0.68));
          float orbitInner = smoothstep(0.011, 0.0, abs(r - 0.42)) * 0.65;

          vec3 colA = uCustomA;
          vec3 colB = uCustomB;
          if (uRainbow > 0.5) {
            colA = spectral(r * 0.8 - uTime * 0.14);
            colB = spectral(r * 0.8 - uTime * 0.14 + 0.35);
          }

          vec3 col = mix(colB * 0.65, colA, clamp(holoRings + orbitOuter, 0.0, 1.0)) + colA * coreGlow;
          float alpha = clamp((coreGlow + holoRings * 0.72 + orbitOuter * 0.58 + orbitInner * 0.45) * outerFade, 0.0, 0.82) * uVisibility;

          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.iceBaseMesh = new THREE.Mesh(geo, this.iceMat);
    this.iceBaseMesh.position.y = -CONFIG.tree.height * 0.5 - 0.85;
    this.iceBaseMesh.renderOrder = -1;
    this.mainGroup.add(this.iceBaseMesh);
  }

  /* --------------------------------------------------------------------------
   * 6. Ambient Outer Bokeh Stardust Halo (2,600 Particles)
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
      const y = t * (height + 2.6) - halfH - 1.2;
      const rCone = (radius + 2.5) * (1.0 - t * 0.86) + 0.9 + Math.random() * 2.8;
      const angle = Math.random() * Math.PI * 2;
      posTree[i3] = Math.cos(angle) * rCone;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = Math.sin(angle) * rCone;

      sampleGalaxyPoint(tmp, 12.0, 46.0);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      randomAttr[i3] = 0.65 + Math.random() * 1.45;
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
        uParticleScale: { value: CONFIG.defaults.particleScale },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uAudio: { value: 0.0 },
        uTreeOpacity: { value: PARTICLE_STAGE_PROFILE.shaders.dustTreeOpacity },
        uDustBrightness: { value: PARTICLE_STAGE_PROFILE.shaders.dustBrightness },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: this.customColors.rainbow },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPosScatter;
        attribute vec3 aPosText;
        attribute vec3 aRandom;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uParticleScale;
        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uSwirlImpulse;
        uniform float uAudio;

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

          float driftAmp = mix(0.45, 0.07, uWeightText);
          p.x += sin(uTime * 0.85 + aRandom.y) * driftAmp;
          p.y += cos(uTime * 0.72 + aRandom.y * 1.3) * driftAmp;
          p.z += sin(uTime * 0.65 + aRandom.y * 0.7) * driftAmp;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          vTwinkle = 0.5 + 0.5 * sin(uTime * (2.0 + aRandom.x * 1.4) + aRandom.y * 6.28);
          vColorMix = aRandom.z;

          float baseSize = mix(115.0, 185.0, uWeightScatter) * aRandom.x * uParticleScale;
          baseSize = mix(baseSize, 130.0 * aRandom.x * uParticleScale, uWeightText);
          float audioScale = 1.0 + uAudio * 0.34 + uSwirlImpulse * 0.24;
          gl_PointSize = clamp((baseSize * audioScale * uPixelRatio) / max(-mvPosition.z, 1.0), 1.8, 22.0);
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
          return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * 7.5);
          float aura = exp(-d * 3.0) * 0.45;
          float crossRay = exp(-abs(uv.x) * 22.0) * exp(-abs(uv.y) * 5.2)
                         + exp(-abs(uv.y) * 22.0) * exp(-abs(uv.x) * 5.2);
          float glow = clamp(core + aura + crossRay * 0.32, 0.0, 1.0);

          vec3 col = mix(uColorB, uColorA, vColorMix);
          if (uRainbow > 0.5) {
            col = mix(col, spectral(vColorMix - uTime * 0.14), 0.85);
          }
          col = mix(col, vec3(1.0), core * 0.35);

          float modeAlpha = mix(0.68, uTreeOpacity, uWeightTree);
          float alpha = glow * (0.42 + 0.58 * vTwinkle) * modeAlpha;
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col * uDustBrightness, clamp(alpha, 0.0, 0.96));
        }
      `,
    });

    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.mainGroup.add(this.dustPoints);
  }

  /* --------------------------------------------------------------------------
   * 7. Gentle Atmospheric Snowfall (1,400 Particles)
   * ----------------------------------------------------------------------- */
  #createSnowfall() {
    const count = CONFIG.counts.snow;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = (Math.random() - 0.5) * 85;
      pos[i3 + 1] = (Math.random() - 0.5) * 65;
      pos[i3 + 2] = (Math.random() - 0.5) * 75;

      seed[i3] = i / count;
      seed[i3 + 1] = 0.65 + Math.random() * 1.25;
      seed[i3 + 2] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));

    this.snowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDensity: { value: CONFIG.defaults.snowDensity },
        uSnowOpacity: { value: PARTICLE_STAGE_PROFILE.shaders.snowOpacity },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColor: { value: new THREE.Color(0xeef6ff) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uDensity;
        uniform float uSnowOpacity;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          float isVisible = step(aSeed.x, uDensity);
          vec3 p = position;
          float fallSpeed = 1.35 * aSeed.y;
          p.y = mod(p.y - uTime * fallSpeed + 32.5, 65.0) - 32.5;
          p.x += sin(uTime * 0.55 + aSeed.z) * 1.4;
          p.z += cos(uTime * 0.45 + aSeed.z) * 1.2;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float distFade = smoothstep(75.0, 18.0, -mvPosition.z);
          vAlpha = isVisible * distFade * uSnowOpacity;
          gl_PointSize = isVisible * clamp((48.0 * aSeed.y * uPixelRatio) / max(-mvPosition.z, 1.0), 1.4, 9.5);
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

  triggerUnwrapBurst() {
    this.morphWeights.tree = 0.02;
    this.morphWeights.scatter = 0.98;
    this.morphWeights.text = 0.0;
    this.swirlImpulse = 1.35;
  }

  setTextTargetPositions(flatDustFloat32, flatNebulaFloat32) {
    const dustAttr = this.dustGeo.getAttribute('aPosText');
    if (flatDustFloat32 && flatDustFloat32.length >= dustAttr.array.length) {
      dustAttr.array.set(flatDustFloat32.subarray(0, dustAttr.array.length));
      dustAttr.needsUpdate = true;
    }

    const heroAttr = this.heroGeo.getAttribute('aPosText');
    if (heroAttr && flatDustFloat32 && flatDustFloat32.length >= heroAttr.array.length) {
      heroAttr.array.set(flatDustFloat32.subarray(0, heroAttr.array.length));
      heroAttr.needsUpdate = true;
    }

    const nebAttr = this.nebulaGeo.getAttribute('aPosText');
    if (nebAttr && flatNebulaFloat32 && flatNebulaFloat32.length >= nebAttr.array.length) {
      nebAttr.array.set(flatNebulaFloat32.subarray(0, nebAttr.array.length));
      nebAttr.needsUpdate = true;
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
  }

  applyParticleColors({ colorA, colorB, rainbow }) {
    this.customColors.colorA.set(colorA);
    this.customColors.colorB.set(colorB);
    this.customColors.rainbow = rainbow ? 1.0 : 0.0;

    this.nebulaMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.nebulaMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.nebulaMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.heroMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.heroMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.heroMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.dustMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.dustMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.dustMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.iceMat.uniforms.uCustomA.value.copy(this.customColors.colorA);
    this.iceMat.uniforms.uCustomB.value.copy(this.customColors.colorB);
    this.iceMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.crownCoreMat.emissive.copy(this.customColors.colorA);
    this.crownHaloMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.crownHaloMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.crownHaloMat.uniforms.uRainbow.value = this.customColors.rainbow;
  }

  setPixelRatio(dpr) {
    this.nebulaMat.uniforms.uPixelRatio.value = dpr;
    this.heroMat.uniforms.uPixelRatio.value = dpr;
    this.dustMat.uniforms.uPixelRatio.value = dpr;
    this.snowMat.uniforms.uPixelRatio.value = dpr;
  }

  update(dt, state, audioEnergy, elapsedTime, camera) {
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

    const glowFactor = Math.max(0.35, Math.min(1.5, state.settings.ribbonGlow));
    const pScale = state.settings.particleScale || 1.15;

    // Sky dome
    this.skyMat.uniforms.uTime.value = elapsedTime;
    this.skyMat.uniforms.uAudio.value = audio;

    // Holographic ripple pedestal
    const targetIceVis = isTree ? 1.0 : 0.0;
    this.iceMat.uniforms.uVisibility.value = damp(this.iceMat.uniforms.uVisibility.value, targetIceVis, 3.5, dt);
    this.iceMat.uniforms.uTime.value = elapsedTime;
    this.iceMat.uniforms.uAudio.value = audio;
    this.iceBaseMesh.visible = this.iceMat.uniforms.uVisibility.value > 0.01;

    // Crown supernova topper
    const pulse = Math.min(audio * 0.45, 0.42);
    const targetCrownScale = isTree ? 1.0 + pulse * 0.24 : 0.001;
    this.crownGroup.scale.setScalar(damp(this.crownGroup.scale.x, targetCrownScale, 5.5, dt));
    this.crownGroup.visible = this.crownGroup.scale.x > 0.015;
    if (this.crownGroup.visible) {
      this.crownCoreMesh.rotation.y += dt * 0.9;
      if (camera) this.crownHaloMesh.lookAt(camera.position);
      this.crownHaloMat.uniforms.uTime.value = elapsedTime;
      this.crownHaloMat.uniforms.uPulse.value = pulse;
    }

    // Morph weights shared across Core Nebula, Hero Diamond Sparks & Stardust
    const targetTree = isTree ? 1 : 0;
    const targetText = isTextMode ? 1 : 0;
    const targetScatter = !isTree && !isTextMode ? 1 : 0;

    this.morphWeights.tree = damp(this.morphWeights.tree, targetTree, 3.2, dt);
    this.morphWeights.scatter = damp(this.morphWeights.scatter, targetScatter, 3.2, dt);
    this.morphWeights.text = damp(this.morphWeights.text, targetText, 3.8, dt);
    const sum = this.morphWeights.tree + this.morphWeights.scatter + this.morphWeights.text || 1;
    const wTree = this.morphWeights.tree / sum;
    const wScatter = this.morphWeights.scatter / sum;
    const wText = this.morphWeights.text / sum;

    // Core Nebula Particle Tree
    this.nebulaMat.uniforms.uVisibility.value = glowFactor;
    this.nebulaMat.uniforms.uParticleScale.value = pScale;
    this.nebulaMat.uniforms.uWeightTree.value = wTree;
    this.nebulaMat.uniforms.uWeightScatter.value = wScatter;
    this.nebulaMat.uniforms.uWeightText.value = wText;
    this.nebulaMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.nebulaMat.uniforms.uTime.value = elapsedTime;
    this.nebulaMat.uniforms.uAudio.value = audio;

    // Hero Diamond Star-Sparks
    this.heroMat.uniforms.uIntensity.value = glowFactor * (isTree ? 0.95 : 1.15);
    this.heroMat.uniforms.uParticleScale.value = pScale;
    this.heroMat.uniforms.uWeightTree.value = wTree;
    this.heroMat.uniforms.uWeightScatter.value = wScatter;
    this.heroMat.uniforms.uWeightText.value = wText;
    this.heroMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.heroMat.uniforms.uTime.value = elapsedTime;
    this.heroMat.uniforms.uAudio.value = audio;

    // Outer Bokeh Stardust
    this.dustMat.uniforms.uParticleScale.value = pScale;
    this.dustMat.uniforms.uDustBrightness.value = PARTICLE_STAGE_PROFILE.shaders.dustBrightness * glowFactor;
    this.dustMat.uniforms.uWeightTree.value = wTree;
    this.dustMat.uniforms.uWeightScatter.value = wScatter;
    this.dustMat.uniforms.uWeightText.value = wText;
    this.dustMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.dustMat.uniforms.uTime.value = elapsedTime;
    this.dustMat.uniforms.uAudio.value = audio;

    // Winter Snowfall
    this.snowMat.uniforms.uTime.value = state.reducedMotion ? elapsedTime * 0.25 : elapsedTime;
    this.snowMat.uniforms.uDensity.value = state.settings.snowDensity;
  }
}
