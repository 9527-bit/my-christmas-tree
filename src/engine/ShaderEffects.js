/**
 * Grand Luxury Tree 5.0 — GitHub Creative Synthesis Shader & GPU Force-Field Engine
 *
 * Combines the finest WebGL creative-coding techniques from top GitHub repositories:
 * 1. Architectural 7-Tier Flared Pine Silhouette (`envAt(h, theta)` stepped bough skirts + frosted tier rims)
 * 2. High-Contrast Velvet-vs-Jewel Hierarchy (deep sculpted needle body + 92 micro-sphere light-orb clusters + particle 5-point star)
 * 3. Anisotropic Comet-Tail Particle Shader + 3 Continuous Photonic Pulse Ribbons (`anvaka/atree` flowing spiral aesthetic)
 * 4. 3-Arm Logarithmic Spiral Galaxy (`三臂旋涡银河`) with differential galactic rotation in Scatter mode
 * 5. WebGL2 Ping-Pong FBO Fluid Spring Force Field (mouse/finger ray vortex wake + click spherical shockwaves)
 */

import * as THREE from 'three';
import { CONFIG, PARTICLE_STAGE_PROFILE, THEMES } from '../config.js';
import { damp } from '../utils/math.js';
import { ParticleForceField } from './ParticleForceField.js';

const TIERS = 7;

/**
 * 7-Tier stepped & flared evergreen canopy envelope:
 * Each tier narrows toward its top neck and flares gracefully at its lower 8-scalloped skirt.
 */
function canopyEnvelope(hNorm, theta, baseRadius) {
  const hh = Math.min(0.9999, Math.max(0, hNorm)) * TIERS;
  const ti = Math.floor(hh);
  const tl = hh - ti; // 0 = flared bottom skirt of tier, 1 = deep upper notch of tier
  const globalTaper = 1.04 - (ti / TIERS) * 0.84;
  const tierFlare = 0.46 + 0.58 * Math.pow(1.0 - tl, 0.76);
  const boughScallop = 1.0 + 0.09 * Math.cos(theta * 8.0 + ti * 1.15) * (1.0 - tl * 0.6);
  return baseRadius * globalTaper * tierFlare * boughScallop;
}

/**
 * Samples a sculpted 3-Arm Logarithmic Spiral Galaxy (Galactic Core + 3 Spiral Arms + Halo)
 */
function sampleThreeArmGalaxy(out, index, kind) {
  const roll = Math.random();
  if (roll < 0.16) {
    // 1) Radiant Galactic Bulge / Core
    const u = Math.random();
    const v = Math.random();
    const th = u * Math.PI * 2;
    const ph = Math.acos(2 * v - 1);
    const r = 4.2 * Math.pow(Math.random(), 0.68);
    out.set(
      Math.sin(ph) * Math.cos(th) * r * 1.15,
      Math.cos(ph) * r * 0.52,
      Math.sin(ph) * Math.sin(th) * r * 1.15
    );
    return out;
  }

  // 2) 3 Primary Logarithmic Spiral Arms (Jewel & Ribbon particles hug the bright spiral spine!)
  const arm = index % 3;
  const tt = Math.pow(Math.random(), 0.68);
  const rad = 2.6 + tt * 23.5;
  const tightSpread = kind === 1 || kind === 2 ? 0.24 : 0.58;
  const armNoise = (Math.random() - 0.5) * tightSpread * (1.15 - tt * 0.4);
  const ang = (arm * Math.PI * 2) / 3 + tt * 4.75 + armNoise;
  const thickness = (1.35 * (1.0 - tt * 0.68) + 0.25) * (kind === 1 ? 0.55 : 1.0);

  out.set(
    Math.cos(ang) * rad,
    (Math.random() - 0.5) * 2.0 * thickness,
    Math.sin(ang) * rad
  );
  return out;
}

export class ShaderEffects {
  constructor(renderer, scene, mainGroup) {
    this.renderer = renderer;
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

    // Interactive 3D Pointer Ray & Spherical Shockwave state (in mainGroup local coordinates)
    this.pointerField = {
      rayOrigin: new THREE.Vector3(0, 0, 999),
      rayDir: new THREE.Vector3(0, 0, -1),
      pointerVel: new THREE.Vector3(0, 0, 0),
      active: 0,
      targetActive: 0,
    };
    this.shockwave = {
      origin: new THREE.Vector3(0, 1.5, 0),
      age: 99.0,
    };

    this.morphWeights = { tree: 1, scatter: 0, text: 0 };
    this.forceField = null;

    this.#createSkyDome();
    this.#createHolographicBase();
    this.#createSculptedParticleTree();
    this.#createFlowingLightRibbons();
    this.#createHeroStarSparks();
    this.#createCrownSupernova();
    this.#createStardustField();
    this.#createSnowfall();
  }

  /* --------------------------------------------------------------------------
   * 1. 26,000-Particle 7-Tier Sculpted Tree + FBO Force Field + Comet Stretching
   * ----------------------------------------------------------------------- */
  #createSculptedParticleTree() {
    const count = CONFIG.counts.nebulaCore;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;
    const starY = halfH + 1.25;
    const starR = 1.68;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    const fboUv = new Float32Array(count * 2);
    // aMeta: x = hNorm (0..1), y = kind (0=canopy, 1=cometRibbon, 2=jewelCluster, 3=crownStar, 4=trunk, 5=tierRim), z = phase/accent, w = baseSize
    const metaAttr = new Float32Array(count * 4);

    // Pre-generate 92 hanging micro-sphere jewel ornament cluster centers on the 7 tier tips
    const ornamentCenters = [];
    for (let k = 0; k < 92; k++) {
      const tier = k % TIERS;
      const tl = 0.05 + Math.random() * 0.35; // Hang near lower-mid flared boughs of each tier
      const h = (tier + tl) / TIERS;
      const th = (k * 2.399963) + (Math.random() - 0.5) * 0.25; // Golden-angle distribution
      const rad = canopyEnvelope(h, th, radius) * (0.96 + Math.random() * 0.06);
      const droop = 0.32 * (1.0 - tl);
      ornamentCenters.push({
        x: Math.cos(th) * rad,
        y: h * height - halfH - droop,
        z: Math.sin(th) * rad,
        h,
        paletteIdx: k % 5,
      });
    }

    const tmp = new THREE.Vector3();
    const texW = 256;
    const texH = Math.ceil(count / texW);

    for (let i = 0; i < count; i++) {
      const i2 = i * 2;
      const i3 = i * 3;
      const i4 = i * 4;

      fboUv[i2] = ((i % texW) + 0.5) / texW;
      fboUv[i2 + 1] = (Math.floor(i / texW) + 0.5) / texH;

      const roll = Math.random();
      let kind = 0;
      let h = 0;
      let x = 0;
      let y = 0;
      let z = 0;
      let phaseOrAccent = Math.random() * Math.PI * 2;
      let ptSize = 1.0;

      if (roll < 0.016) {
        // KIND 4: Warm Glowing Trunk Pillar anchoring bottom tier to energy pedestal
        kind = 4;
        const th = Math.random() * Math.PI * 2;
        const tTrunk = Math.random();
        const rTrunk = (0.38 + 0.34 * (1.0 - tTrunk)) * Math.sqrt(0.25 + 0.75 * Math.random());
        x = Math.cos(th) * rTrunk;
        y = -halfH - 1.35 + tTrunk * 2.2;
        z = Math.sin(th) * rTrunk;
        h = 0.02;
        ptSize = 0.85 + Math.random() * 0.55;
      } else if (roll < 0.112) {
        // KIND 1: 3 Graceful Intertwined Spiral Comet Streams hugging the 7-tier contour
        kind = 1;
        const arm = i % 3;
        h = 0.01 + Math.pow(Math.random(), 1.12) * 0.965;
        const turns = 3.5;
        const th = h * Math.PI * 2 * turns + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.06;
        const env = canopyEnvelope(h, th, radius);
        const rad = env * (1.03 + (Math.random() - 0.5) * 0.045);
        x = Math.cos(th) * rad;
        y = h * height - halfH + (Math.random() - 0.5) * 0.12;
        z = Math.sin(th) * rad;
        phaseOrAccent = (arm / 3) * Math.PI * 2 + h * 10.0;
        ptSize = 1.05 + Math.random() * 0.95;
      } else if (roll < 0.205) {
        // KIND 2: 92 Clustered Micro-Sphere Jewel Light Orbs
        kind = 2;
        const c = ornamentCenters[i % ornamentCenters.length];
        const u = Math.random();
        const v = Math.random();
        const th = u * Math.PI * 2;
        const ph = Math.acos(2 * v - 1);
        const rr = 0.28 * Math.pow(Math.random(), 0.46);
        x = c.x + Math.sin(ph) * Math.cos(th) * rr;
        y = c.y + Math.cos(ph) * rr;
        z = c.z + Math.sin(ph) * Math.sin(th) * rr;
        h = c.h;
        phaseOrAccent = c.paletteIdx + Math.random() * 0.85;
        ptSize = 1.1 + Math.random() * 0.95;
      } else if (roll < 0.232) {
        // KIND 3: 3D Intersecting Dual-Plane Particle Five-Pointed Crown Star (visible from ALL 360° angles!)
        kind = 3;
        const ang = Math.random() * Math.PI * 2 - Math.PI * 0.5;
        const seg = (Math.PI * 2) / 5;
        const loc = ((ang % seg) + seg) % seg;
        const starEdge = (starR * 0.44) / Math.max(0.26, Math.cos((loc - seg * 0.5) * 1.44));
        const clampedEdge = Math.min(starR, starEdge);
        const onOutline = Math.random() < 0.78;
        const rr = onOutline
          ? clampedEdge * (0.9 + Math.random() * 0.12)
          : clampedEdge * Math.pow(Math.random(), 0.8);
        const planeAngle = (i % 2) * (Math.PI * 0.5);
        const flatX = Math.cos(ang) * rr;
        const flatZ = (Math.random() - 0.5) * 0.16 * (1.0 - rr / (starR + 0.1));
        x = flatX * Math.cos(planeAngle) - flatZ * Math.sin(planeAngle);
        y = starY + Math.sin(ang) * rr;
        z = flatX * Math.sin(planeAngle) + flatZ * Math.cos(planeAngle);
        h = 1.0;
        ptSize = onOutline ? 0.95 + Math.random() * 0.55 : 0.7 + Math.random() * 0.45;
      } else if (roll < 0.304) {
        // KIND 5: 7-Tier Flared Skirt Rim Halos (outlines all 7 pine canopy skirts!)
        kind = 5;
        const tier = Math.floor(Math.pow(Math.random(), 1.15) * TIERS);
        const tl = Math.random() * 0.075;
        h = Math.min(0.985, (tier + tl) / TIERS);
        const th = Math.random() * Math.PI * 2;
        const env = canopyEnvelope(h, th, radius);
        const rad = env * (0.975 + Math.random() * 0.035);
        const droop = 0.38 * (1.0 - tl);
        x = Math.cos(th) * rad;
        y = h * height - halfH - droop + (Math.random() - 0.5) * 0.07;
        z = Math.sin(th) * rad;
        ptSize = 0.9 + Math.random() * 0.65;
      } else {
        // KIND 0: Deep Velvet Sculpted 7-Tier Pine Canopy Needles (rich emerald/teal/sapphire body!)
        kind = 0;
        h = Math.pow(Math.random(), 0.92);
        const hh = Math.min(0.9999, h) * TIERS;
        const tl = hh - Math.floor(hh);
        const uShell = Math.pow(Math.random(), 0.44);
        const th = h * Math.PI * 2 * 6.5 + Math.random() * Math.PI * 2;
        const env = canopyEnvelope(h, th, radius);
        const rad = env * (0.32 + 0.68 * uShell);
        const droop = 0.38 * uShell * uShell * (1.0 - tl * 0.7);
        x = Math.cos(th) * rad;
        y = h * height - halfH - droop + (Math.random() - 0.5) * 0.13;
        z = Math.sin(th) * rad;
        phaseOrAccent = uShell * 6.28318;
        ptSize = 0.75 + Math.random() * 0.72;
      }

      posTree[i3] = x;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = z;

      sampleThreeArmGalaxy(tmp, i, kind);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      metaAttr[i4] = h;
      metaAttr[i4 + 1] = kind;
      metaAttr[i4 + 2] = phaseOrAccent;
      metaAttr[i4 + 3] = ptSize;
    }

    if (ParticleForceField.isSupported(this.renderer)) {
      this.forceField = new ParticleForceField(this.renderer, count, posTree, posScatter);
    }

    this.nebulaGeo = new THREE.BufferGeometry();
    this.nebulaGeo.setAttribute('position', new THREE.BufferAttribute(posTree, 3));
    this.nebulaGeo.setAttribute('aPosScatter', new THREE.BufferAttribute(posScatter, 3));
    this.nebulaGeo.setAttribute('aPosText', new THREE.BufferAttribute(posText, 3));
    this.nebulaGeo.setAttribute('aFboUv', new THREE.BufferAttribute(fboUv, 2));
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
        uUseFbo: { value: this.forceField ? 1.0 : 0.0 },
        uPosTex: { value: this.forceField ? this.forceField.currentPosTexture : null },
        uVelTex: { value: this.forceField ? this.forceField.currentVelTexture : null },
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
        attribute vec2 aFboUv;
        attribute vec4 aMeta;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uParticleScale;
        uniform float uVisibility;
        uniform float uUseFbo;
        uniform sampler2D uPosTex;
        uniform sampler2D uVelTex;
        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uSwirlImpulse;
        uniform float uAudio;

        varying float vHeight;
        varying float vKind;
        varying float vEnergy;
        varying float vPhase;
        varying float vFieldGlow;
        varying float vWeightTree;
        varying float vWeightScatter;
        varying vec2 vDir2D;
        varying float vStretch;

        void main() {
          float hNorm = aMeta.x;
          float kind = aMeta.y;
          float phase = aMeta.z;
          float sizeMult = aMeta.w;

          vec3 p;
          vec3 vel = vec3(0.0);
          float fieldGlow = 0.0;

          if (uUseFbo > 0.5) {
            vec4 fboP = texture2D(uPosTex, aFboUv);
            p = fboP.xyz;
            fieldGlow = fboP.w;
            vel = texture2D(uVelTex, aFboUv).xyz;
          } else {
            // Fallback analytical morphing if float FBO unavailable
            float galR = length(aPosScatter.xz);
            float galSpin = uTime * (0.28 / (1.0 + galR * 0.085));
            float gCs = cos(galSpin);
            float gSn = sin(galSpin);
            vec3 spunGal = vec3(
              aPosScatter.x * gCs - aPosScatter.z * gSn,
              aPosScatter.y,
              aPosScatter.x * gSn + aPosScatter.z * gCs
            );
            vec3 tiltedGal = vec3(spunGal.x, spunGal.y * 0.896 - spunGal.z * 0.444 + 1.2, spunGal.y * 0.444 + spunGal.z * 0.896);
            p = position * uWeightTree + tiltedGal * uWeightScatter + aPosText * uWeightText;
          }

          // Compute intrinsic 3D tangent direction for anisotropic comet-tail / pine-needle orientation!
          vec3 flow3D = vel;
          if (uWeightTree > 0.3 && abs(kind - 1.0) < 0.25) {
            // Spiral comet ribbon particles always stream upward along their helical tangent!
            vec3 spiralTan = normalize(vec3(-p.z, 0.36, p.x) + vec3(0.0001));
            flow3D += spiralTan * (3.6 + uAudio * 2.2) * uWeightTree;
          } else if (uWeightScatter > 0.4) {
            // 3-Arm Galaxy stars gently streak along their galactic orbit tangent
            vec3 orbitTan = normalize(vec3(-p.z, 0.08, p.x) + vec3(0.0001));
            flow3D += orbitTan * 1.6 * uWeightScatter;
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          // Project 3D velocity/tangent vector into 2D screen space for comet stretching
          vec3 viewFlow = (modelViewMatrix * vec4(flow3D, 0.0)).xyz;
          float speed3D = length(flow3D);
          vec2 screenDir = vec2(viewFlow.x, -viewFlow.y);
          float screenLen = length(screenDir);
          vDir2D = screenLen > 0.001 ? (screenDir / screenLen) : vec2(1.0, 0.0);
          vStretch = clamp(speed3D * 0.16, 0.0, 0.88);

          float pulseWave = 0.58 + 0.42 * sin(uTime * 2.8 + phase * 3.1 - hNorm * 14.0);
          vEnergy = pulseWave * (1.0 + uAudio * 0.45);
          vHeight = hNorm;
          vKind = kind;
          vPhase = phase;
          vFieldGlow = fieldGlow;
          vWeightTree = uWeightTree;
          vWeightScatter = uWeightScatter;

          // Enlarge sprite quad slightly when comet-stretched so the motion tail is never clipped!
          float stretchPad = 1.0 + vStretch * 1.15;
          float treeBase = 128.0;
          float scatterBase = (abs(kind - 2.0) < 0.25 || abs(kind - 1.0) < 0.25) ? 185.0 : 112.0;
          float modeBase = mix(treeBase, scatterBase, uWeightScatter);
          modeBase = mix(modeBase, 118.0, uWeightText);

          float ptSize = (modeBase * sizeMult * stretchPad * uParticleScale * (1.0 + fieldGlow * 0.55 + uAudio * 0.22) * uPixelRatio) / max(-mvPosition.z, 1.0);
          gl_PointSize = uVisibility > 0.01 ? clamp(ptSize, 1.4, 24.0) : 0.0;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uVisibility;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uRainbow;

        varying float vHeight;
        varying float vKind;
        varying float vEnergy;
        varying float vPhase;
        varying float vFieldGlow;
        varying float vWeightTree;
        varying float vWeightScatter;
        varying vec2 vDir2D;
        varying float vStretch;

        vec3 spectralAurora(float t) {
          return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          if (uVisibility < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;

          // Rotate point coordinates onto velocity/comet direction (uAlong = head/tail, uPerp = width)
          vec2 perpDir = vec2(-vDir2D.y, vDir2D.x);
          float uAlong = dot(uv, vDir2D);
          float uPerp = dot(uv, perpDir);

          // Anisotropic comet shape: tight glowing fiber core + asymmetric long trailing tail!
          float widthTightness = 1.0 + vStretch * 2.35;
          float headShift = uAlong - vStretch * 0.14;
          float alongScale = headShift > 0.0 ? (1.0 + vStretch * 1.4) : (1.0 / (1.0 + vStretch * 1.85));
          float dComet = length(vec2(headShift * alongScale, uPerp * widthTightness));
          if (dComet > 0.5) discard;

          float core = exp(-dComet * 8.6);
          float halo = pow(max(0.0, 1.0 - dComet * 2.0), 2.3) * 0.52;

          // Add 4-point diamond starlight glint to Jewel Orbs (kind 2) & Crown Star (kind 3)
          float isStarOrJewel = step(1.75, vKind) * step(vKind, 3.25);
          float spikes = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 6.0)
                        + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 6.0)) * isStarOrJewel * 0.42;

          float shape = clamp(core + halo + spikes, 0.0, 1.0);

          // ---- High-Contrast Architectural Color Hierarchy ----
          vec3 col;
          float alphaGain = 0.72;

          vec3 primaryCol = uColorA;
          vec3 bodyCol = uColorB;
          if (uRainbow > 0.5) {
            primaryCol = spectralAurora(vHeight * 0.9 - uTime * 0.16);
            bodyCol = spectralAurora(vHeight * 0.9 - uTime * 0.16 + 0.38);
          }

          if (vKind < 0.5) {
            // KIND 0: Rich Sculpted 7-Tier Pine Canopy (vivid emerald/teal/sapphire needles with clear depth!)
            float shellDepth = clamp(vPhase / 6.28318, 0.0, 1.0);
            vec3 deepForest = bodyCol * mix(0.24, 0.72, shellDepth);
            col = mix(deepForest, primaryCol * 0.75, pow(shellDepth, 3.4) * 0.28);
            alphaGain = mix(0.36, 0.64, shellDepth);
          } else if (vKind < 1.5) {
            // KIND 1: Flowing Spiral Comet Streams (crisp golden streaks, tapered near narrow apex!)
            float cometPulse = 0.65 + 0.35 * sin(vPhase - uTime * 4.2);
            col = mix(primaryCol, vec3(1.0, 0.97, 0.9), core * 0.38) * (0.85 + cometPulse * 0.42);
            alphaGain = 0.66;
          } else if (vKind < 2.5) {
            // KIND 2: 92 Hanging Jewel Light-Orb Constellations (saturated multi-hue holiday gems!)
            float pIdx = floor(vPhase);
            vec3 jewel = primaryCol;
            if (pIdx < 0.5) jewel = vec3(1.0, 0.78, 0.28);       // Warm Gold
            else if (pIdx < 1.5) jewel = vec3(1.0, 0.26, 0.48);  // Ruby Rose
            else if (pIdx < 2.5) jewel = primaryCol;             // Custom Primary
            else if (pIdx < 3.5) jewel = vec3(0.38, 0.88, 1.0);  // Sapphire Ice
            else jewel = vec3(0.76, 0.45, 1.0);                  // Amethyst Violet
            col = mix(jewel, vec3(1.0), core * 0.32) * 1.02;
            alphaGain = 0.68;
          } else if (vKind < 3.5) {
            // KIND 3: Crisp 3D Five-Point Crown Star (controlled luminance so star outline stays sharp!)
            col = mix(primaryCol, vec3(1.0, 0.96, 0.84), 0.35 + core * 0.35) * 1.05;
            alphaGain = 0.62;
          } else if (vKind < 4.5) {
            // KIND 4: Warm Trunk Pillar
            col = vec3(0.76, 0.48, 0.22) * (0.55 + core * 0.45);
            alphaGain = 0.55;
          } else {
            // KIND 5: 7-Tier Flared Skirt Rim Halos (subtle frosty bough skirt accent)
            col = mix(bodyCol * 1.15, primaryCol, 0.55);
            col = mix(col, vec3(1.0), core * 0.26) * 0.92;
            alphaGain = 0.56;
          }

          // Attenuate additive density near the narrow upper 2 tiers in TREE mode so the apex never blows out!
          float isNotStar = 1.0 - step(2.5, vKind) * step(vKind, 3.5);
          float apexGuard = mix(1.0, 0.38, pow(vHeight, 1.45) * vWeightTree * isNotStar);
          alphaGain *= apexGuard;

          // In 3-Arm Spiral Galaxy mode, brighten galactic core & spiral arms with warm cosmic contrast!
          if (vWeightScatter > 0.05) {
            vec3 galCoreTint = mix(col * 1.35, mix(primaryCol, vec3(1.0, 0.92, 0.78), 0.35), 0.35);
            col = mix(col, galCoreTint, vWeightScatter);
            alphaGain = mix(alphaGain, max(alphaGain, 0.64), vWeightScatter);
          }

          // In 3D Text mode, unify luminance so sculpted typography is razor-sharp and legible
          float wText = clamp(1.0 - vWeightTree - vWeightScatter, 0.0, 1.0);
          if (wText > 0.05) {
            vec3 textCol = mix(bodyCol, primaryCol, vHeight * 0.7 + 0.3);
            textCol = mix(textCol, vec3(1.0), core * 0.35);
            col = mix(col, textCol, wText * 0.82);
            alphaGain = mix(alphaGain, 0.62, wText);
          }

          // Interactive Fluid Force-Field Ripples & Shockwave highlight!
          if (vFieldGlow > 0.01) {
            col = mix(col, primaryCol * 1.45 + vec3(0.32, 0.28, 0.18), clamp(vFieldGlow, 0.0, 1.0));
            alphaGain *= 1.0 + vFieldGlow * 0.65;
          }

          float alpha = shape * (0.56 + 0.44 * vEnergy) * alphaGain * uVisibility;
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
        }
      `,
    });

    this.nebulaPoints = new THREE.Points(this.nebulaGeo, this.nebulaMat);
    this.nebulaPoints.frustumCulled = false;
    this.mainGroup.add(this.nebulaPoints);
  }

  /* --------------------------------------------------------------------------
   * 2. Continuous Photonic Comet Ribbons (Inspired by `anvaka/atree` ★2.5k!)
   *    3 silky 3D light-fiber spirals hugging the 7-tier silhouette with racing light pulses
   * ----------------------------------------------------------------------- */
  #createFlowingLightRibbons() {
    this.ribbonGroup = new THREE.Group();
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;
    const totalSteps = 220;
    const turns = 3.5;

    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uVisibility: { value: 1.0 },
        uColorA: { value: this.customColors.colorA.clone() },
        uColorB: { value: this.customColors.colorB.clone() },
        uRainbow: { value: this.customColors.rainbow },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uVisibility;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float expand = 1.0 + (1.0 - uVisibility) * 0.65;
          pos.xz *= expand;
          pos.y += sin(uv.x * 28.0 - uTime * 2.2) * 0.04;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uAudio;
        uniform float uVisibility;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uRainbow;

        vec3 spectral(float t) {
          return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          if (uVisibility < 0.01) discard;
          // Soft cylindrical fiber profile across tube cross-section (vUv.y)
          float fiberCore = pow(sin(vUv.y * 3.14159), 2.4);

          // High-speed photonic comet pulses racing upward along vUv.x with long silky tails!
          float cometPhase = fract(vUv.x * 3.0 - uTime * 0.42);
          float cometTail = pow(cometPhase, 4.5);
          float cometHead = smoothstep(0.92, 1.0, cometPhase) * 0.85;

          float tipFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.93, vUv.x);

          vec3 col = mix(uColorB, uColorA, vUv.x * 0.75 + 0.25);
          if (uRainbow > 0.5) {
            col = spectral(vUv.x * 1.1 - uTime * 0.16);
          }
          col = mix(col, vec3(1.0, 0.98, 0.92), cometHead * 0.7 + fiberCore * 0.25);

          float energy = (0.1 + cometTail * 0.55 + cometHead * 0.75) * (1.0 + uAudio * 0.4) * mix(1.0, 0.42, pow(vUv.x, 1.5));
          float alpha = fiberCore * energy * tipFade * uVisibility * 0.52;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col * (0.95 + cometHead * 0.5), clamp(alpha, 0.0, 0.92));
        }
      `,
    });

    for (let arm = 0; arm < 3; arm++) {
      const points = [];
      const armOffset = (arm * Math.PI * 2) / 3;
      for (let i = 0; i <= totalSteps; i++) {
        const h = i / totalSteps;
        const y = h * height - halfH;
        const th = h * Math.PI * 2 * turns + armOffset;
        // Smoothly follow the 7-tier flared envelope!
        const r = canopyEnvelope(h, th, radius) * 1.035 + 0.12;
        points.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
      }
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, 220, 0.055, 6, false);
      const mesh = new THREE.Mesh(tubeGeo, this.ribbonMat);
      this.ribbonGroup.add(mesh);
    }

    this.mainGroup.add(this.ribbonGroup);
  }

  /* --------------------------------------------------------------------------
   * 3. Hero Multi-Ray Star Flares (360 Beacons Accenting Tier Tips & Spiral Arms)
   * ----------------------------------------------------------------------- */
  #createHeroStarSparks() {
    const count = CONFIG.counts.heroSparks;
    const { height, radius } = CONFIG.tree;
    const halfH = height * 0.5;

    const posTree = new Float32Array(count * 3);
    const posScatter = new Float32Array(count * 3);
    const posText = new Float32Array(count * 3);
    const seedAttr = new Float32Array(count * 3);

    const tmp = new THREE.Vector3();
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const tier = i % TIERS;
      const tl = (Math.floor(i / TIERS) / Math.ceil(count / TIERS)) * 0.65;
      const h = Math.min(0.98, (tier + tl) / TIERS);
      const th = i * goldenAngle * 3.0;
      const r = canopyEnvelope(h, th, radius) * 1.03;

      posTree[i3] = Math.cos(th) * r;
      posTree[i3 + 1] = h * height - halfH - 0.25 * (1.0 - tl);
      posTree[i3 + 2] = Math.sin(th) * r;

      sampleThreeArmGalaxy(tmp, i, 2);
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      seedAttr[i3] = 0.8 + Math.random() * 0.85;
      seedAttr[i3 + 1] = Math.random() * Math.PI * 2;
      seedAttr[i3 + 2] = h;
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
          float galR = length(aPosScatter.xz);
          float galSpin = uTime * (0.28 / (1.0 + galR * 0.085));
          float gCs = cos(galSpin);
          float gSn = sin(galSpin);
          vec3 spunGal = vec3(
            aPosScatter.x * gCs - aPosScatter.z * gSn,
            aPosScatter.y,
            aPosScatter.x * gSn + aPosScatter.z * gCs
          );
          float tilt = 0.46;
          vec3 tiltedGal = vec3(
            spunGal.x,
            spunGal.y * cos(tilt) - spunGal.z * sin(tilt) + 1.2,
            spunGal.y * sin(tilt) + spunGal.z * cos(tilt)
          );

          vec3 p = position * uWeightTree + tiltedGal * uWeightScatter + aPosText * uWeightText;

          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (1.8 + aSeed.z * 1.4);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.2);
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          vTwinkle = 0.55 + 0.45 * sin(uTime * 2.6 + aSeed.y * 5.0);
          vMix = aSeed.z;
          vPhase = aSeed.y;

          float baseSize = mix(310.0, 420.0, uWeightScatter);
          baseSize = mix(baseSize, 230.0, uWeightText);

          float ptSize = (baseSize * aSeed.x * uParticleScale * (0.86 + vTwinkle * 0.28 + uAudio * 0.3) * uPixelRatio) / max(-mvPosition.z, 1.0);
          gl_PointSize = clamp(ptSize, 3.0, 30.0);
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

          float core = exp(-d * 10.5);
          float aura = exp(-d * 3.8) * 0.38;
          float crossMain = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.2)
                          + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.2);
          vec2 rotUv = vec2(uv.x - uv.y, uv.x + uv.y) * 0.7071;
          float crossDiag = (exp(-abs(rotUv.x) * 34.0) * exp(-abs(rotUv.y) * 8.0)
                           + exp(-abs(rotUv.y) * 34.0) * exp(-abs(rotUv.x) * 8.0)) * 0.32;

          float glow = clamp(core + aura + crossMain * 0.65 + crossDiag, 0.0, 1.0);

          vec3 tint = mix(uColorB, uColorA, 0.55 + vMix * 0.45);
          if (uRainbow > 0.5) {
            tint = spectral(vMix * 0.85 - uTime * 0.15 + vPhase * 0.1);
          }

          vec3 col = mix(tint, vec3(1.0), core * 0.65);
          float alpha = glow * vTwinkle * uIntensity * 0.88;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col * 1.12, clamp(alpha, 0.0, 0.96));
        }
      `,
    });

    this.heroPoints = new THREE.Points(this.heroGeo, this.heroMat);
    this.heroPoints.frustumCulled = false;
    this.mainGroup.add(this.heroPoints);
  }

  /* --------------------------------------------------------------------------
   * 4. Apex Supernova Halo (Backlights the Particle-Sculpted 5-Point Star!)
   * ----------------------------------------------------------------------- */
  #createCrownSupernova() {
    this.crownGroup = new THREE.Group();
    this.crownGroup.position.set(0, CONFIG.tree.height * 0.5 + 1.25, 0);

    const haloGeo = new THREE.PlaneGeometry(6.8, 6.8);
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
          float core = exp(-d * 6.5) * 0.34;
          float angle = atan(p.y, p.x);
          float rays8 = pow(abs(cos(angle * 4.0 + uTime * 0.28)), 14.0) * exp(-d * 3.0) * 0.42;

          vec3 baseCol = mix(uColorB, uColorA, clamp(core * 1.6, 0.0, 1.0));
          if (uRainbow > 0.5) {
            baseCol = mix(baseCol, spectral(uTime * 0.12 + d * 0.45), 0.8);
          }

          float alpha = clamp((core + rays8) * 0.82 * (1.0 + uPulse * 0.5), 0.0, 0.9) * smoothstep(1.0, 0.16, d);
          gl_FragColor = vec4(baseCol * (1.1 + core * 0.5 + uPulse * 0.4), alpha);
        }
      `,
    });
    this.crownHaloMesh = new THREE.Mesh(haloGeo, this.crownHaloMat);
    this.crownGroup.add(this.crownHaloMesh);
    this.mainGroup.add(this.crownGroup);
  }

  /* --------------------------------------------------------------------------
   * 5. Starry Midnight Aurora Sky Dome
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
   * 6. Holographic Energy Ripple Pedestal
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
          float holoRings = pow(pulseWave, 5.5) * smoothstep(0.95, 0.12, r) * (0.44 + uAudio * 0.36);
          float coreGlow = exp(-r * r * 5.2) * (0.32 + uAudio * 0.2);
          float orbitOuter = smoothstep(0.013, 0.0, abs(r - 0.68));
          float orbitInner = smoothstep(0.01, 0.0, abs(r - 0.42)) * 0.6;

          vec3 colA = uCustomA;
          vec3 colB = uCustomB;
          if (uRainbow > 0.5) {
            colA = spectral(r * 0.8 - uTime * 0.14);
            colB = spectral(r * 0.8 - uTime * 0.14 + 0.35);
          }

          vec3 col = mix(colB * 0.55, colA, clamp(holoRings + orbitOuter, 0.0, 1.0)) + colA * coreGlow;
          float alpha = clamp((coreGlow + holoRings * 0.68 + orbitOuter * 0.52 + orbitInner * 0.4) * outerFade, 0.0, 0.76) * uVisibility;

          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.iceBaseMesh = new THREE.Mesh(geo, this.iceMat);
    this.iceBaseMesh.position.y = -CONFIG.tree.height * 0.5 - 1.25;
    this.iceBaseMesh.renderOrder = -1;
    this.mainGroup.add(this.iceBaseMesh);
  }

  /* --------------------------------------------------------------------------
   * 7. Ambient Outer Stardust Halo (2,400 Micro-Sparks)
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
      const y = t * (height + 2.8) - halfH - 1.2;
      const rCone = (radius + 2.8) * (1.0 - t * 0.82) + 1.2 + Math.random() * 3.8;
      const angle = Math.random() * Math.PI * 2;
      posTree[i3] = Math.cos(angle) * rCone;
      posTree[i3 + 1] = y;
      posTree[i3 + 2] = Math.sin(angle) * rCone;

      // Outer galactic halo dust around the 3-arm spiral galaxy
      sampleThreeArmGalaxy(tmp, i, 0);
      tmp.multiplyScalar(1.22);
      tmp.y += (Math.random() - 0.5) * 6.5;
      posScatter[i3] = tmp.x;
      posScatter[i3 + 1] = tmp.y;
      posScatter[i3 + 2] = tmp.z;

      posText[i3] = tmp.x;
      posText[i3 + 1] = tmp.y;
      posText[i3 + 2] = tmp.z;

      randomAttr[i3] = 0.55 + Math.random() * 1.25;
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
        uTreeOpacity: { value: 0.46 },
        uDustBrightness: { value: 0.95 },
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
          float galSpin = uTime * 0.09;
          float gCs = cos(galSpin);
          float gSn = sin(galSpin);
          vec3 spunGal = vec3(
            aPosScatter.x * gCs - aPosScatter.z * gSn,
            aPosScatter.y,
            aPosScatter.x * gSn + aPosScatter.z * gCs
          );
          vec3 tiltedGal = vec3(spunGal.x, spunGal.y * 0.896 - spunGal.z * 0.444 + 1.2, spunGal.y * 0.444 + spunGal.z * 0.896);

          vec3 p = position * uWeightTree + tiltedGal * uWeightScatter + aPosText * uWeightText;

          float driftAmp = mix(0.42, 0.06, uWeightText);
          p.x += sin(uTime * 0.82 + aRandom.y) * driftAmp;
          p.y += cos(uTime * 0.7 + aRandom.y * 1.3) * driftAmp;
          p.z += sin(uTime * 0.62 + aRandom.y * 0.7) * driftAmp;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          vTwinkle = 0.45 + 0.55 * sin(uTime * (2.0 + aRandom.x * 1.4) + aRandom.y * 6.28);
          vColorMix = aRandom.z;

          float baseSize = mix(95.0, 145.0, uWeightScatter) * aRandom.x * uParticleScale;
          baseSize = mix(baseSize, 105.0 * aRandom.x * uParticleScale, uWeightText);
          float audioScale = 1.0 + uAudio * 0.32 + uSwirlImpulse * 0.22;
          gl_PointSize = clamp((baseSize * audioScale * uPixelRatio) / max(-mvPosition.z, 1.0), 1.4, 16.0);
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

          float core = exp(-d * 9.0);
          float aura = exp(-d * 3.5) * 0.35;
          float glow = clamp(core + aura, 0.0, 1.0);

          vec3 col = mix(uColorB, uColorA, vColorMix);
          if (uRainbow > 0.5) {
            col = mix(col, spectral(vColorMix - uTime * 0.14), 0.85);
          }

          float modeAlpha = mix(0.55, uTreeOpacity, uWeightTree);
          float alpha = glow * (0.4 + 0.6 * vTwinkle) * modeAlpha;
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col * uDustBrightness, clamp(alpha, 0.0, 0.9));
        }
      `,
    });

    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.mainGroup.add(this.dustPoints);
  }

  /* --------------------------------------------------------------------------
   * 8. Gentle Atmospheric Snowfall (1,400 Particles)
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

  /**
   * Feeds 3D pointer/finger/palm ray (in mainGroup local space) into the fluid FBO force field
   */
  setPointerForceRay(localOrigin, localDir, localVel, activeStrength = 1.0) {
    this.pointerField.rayOrigin.copy(localOrigin);
    this.pointerField.rayDir.copy(localDir);
    if (localVel) this.pointerField.pointerVel.copy(localVel);
    this.pointerField.targetActive = activeStrength;
  }

  clearPointerForce() {
    this.pointerField.targetActive = 0;
  }

  /**
   * Launches an expanding 3D spherical shockwave ring through all 26,000 particles!
   */
  triggerShockwave(localCenter = null) {
    if (localCenter) {
      this.shockwave.origin.copy(localCenter);
    } else {
      this.shockwave.origin.set(0, 1.2, 0);
    }
    this.shockwave.age = 0.0;
  }

  triggerVortexImpulse(strength = 1.0) {
    this.swirlImpulse = Math.min(1.35, Math.max(this.swirlImpulse, strength));
    this.triggerShockwave();
  }

  triggerUnwrapBurst() {
    this.morphWeights.tree = 0.02;
    this.morphWeights.scatter = 0.98;
    this.morphWeights.text = 0.0;
    this.swirlImpulse = 1.35;
    this.triggerShockwave();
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

    this.forceField?.updateTextTargets(flatNebulaFloat32);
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

    this.ribbonMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.ribbonMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.ribbonMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.heroMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.heroMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.heroMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.dustMat.uniforms.uColorA.value.copy(this.customColors.colorA);
    this.dustMat.uniforms.uColorB.value.copy(this.customColors.colorB);
    this.dustMat.uniforms.uRainbow.value = this.customColors.rainbow;

    this.iceMat.uniforms.uCustomA.value.copy(this.customColors.colorA);
    this.iceMat.uniforms.uCustomB.value.copy(this.customColors.colorB);
    this.iceMat.uniforms.uRainbow.value = this.customColors.rainbow;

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
        this.swirlImpulse = Math.max(this.swirlImpulse, 1.0);
      }
    }
    this.swirlImpulse = damp(this.swirlImpulse, 0, 2.6, dt);

    if (this.shockwave.age < 10.0) {
      this.shockwave.age += dt;
    }
    this.pointerField.active = damp(this.pointerField.active, this.pointerField.targetActive, 10.0, dt);
    this.pointerField.pointerVel.multiplyScalar(Math.exp(-8.0 * dt));

    const glowFactor = Math.max(0.35, Math.min(1.5, state.settings.ribbonGlow));
    const pScale = state.settings.particleScale || 1.0;

    // Sky dome
    this.skyMat.uniforms.uTime.value = elapsedTime;
    this.skyMat.uniforms.uAudio.value = audio;

    // Holographic ripple pedestal
    const targetIceVis = isTree ? 1.0 : 0.0;
    this.iceMat.uniforms.uVisibility.value = damp(this.iceMat.uniforms.uVisibility.value, targetIceVis, 3.5, dt);
    this.iceMat.uniforms.uTime.value = elapsedTime;
    this.iceMat.uniforms.uAudio.value = audio;
    this.iceBaseMesh.visible = this.iceMat.uniforms.uVisibility.value > 0.01;

    // Photonic comet ribbons (hug the 7-tier tree; fade away cleanly in Galaxy / Text)
    this.ribbonMat.uniforms.uVisibility.value = damp(
      this.ribbonMat.uniforms.uVisibility.value,
      isTree ? glowFactor : 0.0,
      4.0,
      dt
    );
    this.ribbonMat.uniforms.uTime.value = elapsedTime;
    this.ribbonMat.uniforms.uAudio.value = audio;
    this.ribbonGroup.visible = this.ribbonMat.uniforms.uVisibility.value > 0.01;

    // Crown supernova halo behind particle 5-point star
    const pulse = Math.min(audio * 0.45, 0.42);
    const targetCrownScale = isTree ? 1.0 + pulse * 0.24 : 0.001;
    this.crownGroup.scale.setScalar(damp(this.crownGroup.scale.x, targetCrownScale, 5.5, dt));
    this.crownGroup.visible = this.crownGroup.scale.x > 0.015;
    if (this.crownGroup.visible) {
      if (camera) this.crownHaloMesh.lookAt(camera.position);
      this.crownHaloMat.uniforms.uTime.value = elapsedTime;
      this.crownHaloMat.uniforms.uPulse.value = pulse;
    }

    // Morph weights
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

    // Step GPU FBO Fluid Force Field!
    if (this.forceField) {
      this.forceField.step({
        dt,
        elapsedTime,
        wTree,
        wScatter,
        wText,
        audio,
        swirlImpulse: this.swirlImpulse,
        rayOrigin: this.pointerField.rayOrigin,
        rayDir: this.pointerField.rayDir,
        pointerVel: this.pointerField.pointerVel,
        pointerActive: state.reducedMotion ? 0 : this.pointerField.active,
        pulseOrigin: this.shockwave.origin,
        pulseAge: state.reducedMotion ? 99.0 : this.shockwave.age,
      });
      this.nebulaMat.uniforms.uPosTex.value = this.forceField.currentPosTexture;
      this.nebulaMat.uniforms.uVelTex.value = this.forceField.currentVelTexture;
    }

    // Core 26,000-Particle 7-Tier Tree
    this.nebulaMat.uniforms.uVisibility.value = glowFactor;
    this.nebulaMat.uniforms.uParticleScale.value = pScale;
    this.nebulaMat.uniforms.uWeightTree.value = wTree;
    this.nebulaMat.uniforms.uWeightScatter.value = wScatter;
    this.nebulaMat.uniforms.uWeightText.value = wText;
    this.nebulaMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.nebulaMat.uniforms.uTime.value = elapsedTime;
    this.nebulaMat.uniforms.uAudio.value = audio;

    // Hero Multi-Ray Star Flares
    this.heroMat.uniforms.uIntensity.value = glowFactor * (isTree ? 0.85 : 1.05);
    this.heroMat.uniforms.uParticleScale.value = pScale;
    this.heroMat.uniforms.uWeightTree.value = wTree;
    this.heroMat.uniforms.uWeightScatter.value = wScatter;
    this.heroMat.uniforms.uWeightText.value = wText;
    this.heroMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.heroMat.uniforms.uTime.value = elapsedTime;
    this.heroMat.uniforms.uAudio.value = audio;

    // Outer Stardust
    this.dustMat.uniforms.uParticleScale.value = pScale;
    this.dustMat.uniforms.uDustBrightness.value = 0.95 * glowFactor;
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
