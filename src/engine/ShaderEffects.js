/**
 * Scenic Custom GLSL Shader Suite:
 * 1) Starry Midnight Aurora Sky Dome (with theatrical house-dimming control)
 * 2) 4-in-1 Morphing Scenic Stage Pedestal:
 *    - Heritage: Woven Burgundy Velvet Tree Skirt with double-stitched brass trim
 *    - Nordic:   Silent Obsidian Black-Ice Lake with warm cabin-candle reflection
 *    - Theatre:  Vintage Walnut & Engraved Brass Clockwork Music-Box Turntable
 *    - Cinema:   Refined Crystalline Frosted Mirror
 * 3) Dual Garland System: Satin Silk / Champagne Spiral Ribbon + 2200K Tungsten Fairy String Lights
 * 4) Theatrical Overhead Pin-Spot Volumetric Light Shaft (Nutcracker Theatre stage)
 * 5) De-Glared GPU-Morphed Fairy Stardust Field with Helical Vortex Swirl
 * 6) Normal-Blended Atmospheric Bokeh Snowfall (zero additive white-out)
 */

import * as THREE from 'three';
import { CONFIG, SCENIC_PRESETS, THEMES } from '../config.js';
import { damp, sampleScatterPoint } from '../utils/math.js';

export class ShaderEffects {
  constructor(scene, mainGroup) {
    this.scene = scene;
    this.mainGroup = mainGroup;
    this.currentScenicId = CONFIG.defaults.scenicStyle;
    this.currentThemeId = CONFIG.defaults.theme;

    this.styleWeights = { heritage: 1, nordic: 0, theatre: 0, cinema: 0 };

    this.#createSkyDome();
    this.#createStagePedestal();
    this.#createSpiralRibbon();
    this.#createFairyLights();
    this.#createSpotlightBeam();
    this.#createStardustField();
    this.#createSnowfall();

    this.applyScenicPreset(this.currentScenicId, true);
    this.applyTheme(this.currentThemeId);
  }

  /* --------------------------------------------------------------------------
   * 1. Starry Midnight Sky Dome with Tunable Aurora & Stage Dimming
   * ----------------------------------------------------------------------- */
  #createSkyDome() {
    const geo = new THREE.SphereGeometry(220, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uAuroraStrength: { value: 0.08 },
        uSkyBrightness: { value: 0.85 },
        uColorTop: { value: new THREE.Color(THEMES.champagne.bgTop) },
        uColorMid: { value: new THREE.Color(THEMES.champagne.bgMid) },
        uColorHorizon: { value: new THREE.Color(THEMES.champagne.bgHorizon) },
        uAuroraA: { value: new THREE.Color(THEMES.champagne.auroraA) },
        uAuroraB: { value: new THREE.Color(THEMES.champagne.auroraB) },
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
   * 2. Four-Mode Scenic Stage Pedestal (NormalBlending anchors dark & rich surfaces!)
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
        uCoreColor: { value: new THREE.Color(THEMES.champagne.iceCore) },
        uRimColor: { value: new THREE.Color(THEMES.champagne.iceRim) },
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

        void main() {
          float r = length(vLocal);
          if (r > 1.0 || uVisibility < 0.01) discard;

          float angle = atan(vLocal.y, vLocal.x);

          // (0) Heritage Salon: Woven Burgundy Velvet Tree Skirt + Double Antique-Brass Stitch
          float skirtMask = smoothstep(0.84, 0.74, r);
          float weave = sin(r * 130.0) * sin(angle * 44.0) * 0.018;
          vec3 velvetBase = mix(vec3(0.15, 0.032, 0.048), uCoreColor * 0.45, 0.35) + weave;
          float hearthGlow = exp(-r * r * 6.0) * (0.28 + uAudio * 0.12);
          float stitchOuter = smoothstep(0.012, 0.0, abs(r - 0.75));
          float stitchInner = smoothstep(0.008, 0.0, abs(r - 0.705)) * (0.55 + 0.45 * step(0.1, sin(angle * 72.0)));
          vec3 brassCol = mix(vec3(0.78, 0.58, 0.26), uRimColor, 0.35);
          vec3 col0 = velvetBase + vec3(1.0, 0.64, 0.28) * hearthGlow + brassCol * (stitchOuter * 0.72 + stitchInner * 0.48);
          float alpha0 = clamp(skirtMask * 0.88 + stitchOuter * 0.4, 0.0, 0.92);

          // (1) Nordic Silent Pine: Obsidian Black-Ice Lake + Warm Cabin Candle Reflection + Snow Mist Rim
          vec3 blackIce = mix(vec3(0.018, 0.048, 0.075), uCoreColor * 0.52, 0.45);
          float iceGrain = sin(vLocal.x * 21.0 + sin(vLocal.y * 17.0)) * 0.015;
          float candlePool = exp(-r * r * 7.8) * (0.24 + uAudio * 0.1);
          float snowShore = smoothstep(0.52, 0.82, r) * smoothstep(1.0, 0.74, r);
          float subtleCrack = smoothstep(0.012, 0.0, abs(r - 0.62 + sin(angle * 5.0) * 0.025)) * 0.16;
          vec3 col1 = blackIce + iceGrain + vec3(1.0, 0.76, 0.44) * candlePool + vec3(0.76, 0.86, 0.94) * (snowShore * 0.26 + subtleCrack);
          float alpha1 = smoothstep(1.0, 0.68, r) * 0.82;

          // (2) Nutcracker Theatre: Dark Walnut & Engraved Brass Clockwork Music-Box Turntable
          float stageDisk = smoothstep(0.86, 0.82, r);
          float woodGrain = sin(r * 95.0 + sin(angle * 6.0) * 1.5) * 0.012;
          vec3 walnutBase = vec3(0.078, 0.044, 0.032) + woodGrain;
          float spotPool = exp(-r * r * 3.2) * (0.22 + uAudio * 0.09);
          float brassRing1 = smoothstep(0.011, 0.0, abs(r - 0.81));
          float brassRing2 = smoothstep(0.008, 0.0, abs(r - 0.67));
          float brassRing3 = smoothstep(0.007, 0.0, abs(r - 0.38));
          float dialBand = smoothstep(0.69, 0.71, r) * smoothstep(0.79, 0.77, r);
          float majorTicks = dialBand * smoothstep(0.92, 0.98, cos(angle * 24.0)) * 0.65;
          float minorTicks = dialBand * smoothstep(0.84, 0.95, cos(angle * 72.0)) * 0.28;
          vec3 antiqueBrass = mix(vec3(0.82, 0.64, 0.34), uRimColor, 0.3);
          float brassMask = clamp(brassRing1 * 0.85 + brassRing2 * 0.55 + brassRing3 * 0.45 + majorTicks + minorTicks, 0.0, 1.0);
          vec3 col2 = mix(walnutBase + vec3(1.0, 0.82, 0.56) * spotPool, antiqueBrass, brassMask);
          float alpha2 = clamp(stageDisk * 0.92, 0.0, 0.94);

          // (3) Cinema Classic: De-Glared Crystalline Frosted Mirror
          float centerPool = exp(-r * r * 4.5) * (0.32 + uAudio * 0.16);
          float ring1 = smoothstep(0.02, 0.0, abs(r - 0.56));
          float ring2 = smoothstep(0.013, 0.0, abs(r - 0.78));
          float ripple = sin(r * 24.0 - uTime * 1.4) * 0.5 + 0.5;
          float frostShimmer = pow(ripple, 5.0) * smoothstep(0.95, 0.25, r) * 0.12;
          float outerFade = smoothstep(1.0, 0.62, r);
          vec3 col3 = mix(uCoreColor * 0.65, uRimColor * 0.82, clamp(ring1 * 0.7 + ring2 * 0.5 + frostShimmer * 1.5, 0.0, 1.0));
          float alpha3 = clamp((centerPool + ring1 * 0.26 + ring2 * 0.18 + frostShimmer + 0.18) * outerFade, 0.0, 0.58);

          vec4 w = uStyleWeights;
          vec3 finalCol = col0 * w.x + col1 * w.y + col2 * w.z + col3 * w.w;
          float finalAlpha = (alpha0 * w.x + alpha1 * w.y + alpha2 * w.z + alpha3 * w.w) * uVisibility;

          if (finalAlpha < 0.005) discard;
          gl_FragColor = vec4(finalCol, clamp(finalAlpha, 0.0, 0.95));
        }
      `,
    });

    this.iceBaseMesh = new THREE.Mesh(geo, this.iceMat);
    this.iceBaseMesh.position.y = -CONFIG.tree.height * 0.5 - 0.85;
    this.iceBaseMesh.renderOrder = -1;
    this.mainGroup.add(this.iceBaseMesh);
  }

  /* --------------------------------------------------------------------------
   * 3A. Spiral Ribbon (Satin Silk Drape in Theatre / Soft Champagne in Cinema)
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
        uColorA: { value: new THREE.Color(THEMES.champagne.ribbonA) },
        uColorB: { value: new THREE.Color(THEMES.champagne.ribbonB) },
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

          // Satin silk fabric shading (rich dark-gold sheen on folds, zero neon blowout)
          float silkSheen = pow(across, 0.65) * (0.42 + 0.35 * pow(flow2, 2.0));
          float goldHem = smoothstep(0.28, 0.05, across) * 0.45;
          vec3 silkCol = mix(uColorB * 0.48, uColorA * 0.78, silkSheen + goldHem);
          float silkAlpha = (0.42 + silkSheen * 0.36) * endFade;

          // Cinema classic warm champagne stream (de-glared)
          float shimmer = pow(flow1, 3.5) * 0.65 + flow2 * 0.3 + 0.2;
          vec3 streamCol = mix(uColorB, uColorA, clamp(flow1 + 0.18, 0.0, 1.0)) * (0.68 + flow1 * 0.28) * (1.0 + uAudio * 0.35);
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
   * 3B. Warm 2200K Tungsten Fairy String-Light Garland (Nestled inside pine boughs)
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
      // Tuck bulbs directly onto and slightly inside the pine boughs (0.82..1.03 of cone radius)
      const depthNest = 0.83 + (i % 5) * 0.048 + (Math.random() - 0.5) * 0.04;
      const r = rCone * depthNest;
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

      bulbAttr[i3] = 0.78 + Math.random() * 0.55; // size variation
      bulbAttr[i3 + 1] = Math.random() * Math.PI * 2; // twinkle phase
      bulbAttr[i3 + 2] = Math.random(); // warm color temperature variation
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
        uIntensity: { value: 0.82 },
        uWarmth: { value: 1.0 },
        uThemeTint: { value: new THREE.Color(THEMES.champagne.ribbonA) },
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

          // Gentle warm filament breathing (never harsh strobe)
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

          // Pinpoint filament core triggers selective bloom; surrounding amber aura stays soft
          float filament = exp(-d * 17.5);
          float aura = exp(-d * 5.6) * 0.34;

          vec3 tungstenCore = vec3(1.0, 0.91, 0.72);
          vec3 tungstenAmber = mix(vec3(1.0, 0.56, 0.16), vec3(1.0, 0.72, 0.34), vTemp);
          vec3 amberMixed = mix(uThemeTint * 0.85, tungstenAmber, uWarmth);

          vec3 col = tungstenCore * (filament * 1.25) + amberMixed * aura;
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
   * 4. Overhead Theatrical Pin-Spot Volumetric Beam (Nutcracker Stage)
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
          // Soft Fresnel silhouette falloff so cone edges completely disappear into air
          float facing = pow(abs(vViewNormal.z), 2.35);
          // Vertical attenuation: concentrated softly near top lamp, gently washing over tree base
          float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y) * (0.45 + 0.55 * vUv.y);
          float shimmer = 0.92 + 0.08 * sin(vUv.y * 12.0 - uTime * 0.9);
          float alpha = facing * verticalFade * shimmer * 0.075 * uBeamVis;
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
   * 5. De-Glared GPU-Morphed Stardust Field with Helical Vortex Swirl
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
      const rCone = (radius + 2.6) * (1.0 - t * 0.88) + 0.8 + Math.random() * 2.4;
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
        uTreeOpacity: { value: 0.22 },
        uDustBrightness: { value: 0.82 },
        uSizeScale: { value: 0.74 },
        uColorA: { value: new THREE.Color(THEMES.champagne.dustA) },
        uColorB: { value: new THREE.Color(THEMES.champagne.dustB) },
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

          float twinkle = 0.45 + 0.55 * sin(uTime * (2.1 + aRandom.x * 1.5) + aRandom.y * 6.28);
          vTwinkle = twinkle;
          vColorMix = aRandom.z;

          float treeBase = 17.5 * uSizeScale;
          float baseSize = mix(treeBase, 23.0, uWeightScatter) * aRandom.x;
          baseSize = mix(baseSize, 21.0 * aRandom.x, uWeightText);
          float audioScale = 1.0 + uAudio * 0.38 + uSwirlImpulse * 0.28;
          gl_PointSize = clamp((baseSize * audioScale * uPixelRatio) / max(-mvPosition.z, 1.0), 1.4, 20.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uWeightTree;
        uniform float uTreeOpacity;
        uniform float uDustBrightness;
        varying float vTwinkle;
        varying float vColorMix;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * 10.0);
          float crossRay = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.8)
                         + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.8);
          float glow = clamp(core + crossRay * 0.28, 0.0, 1.0);

          vec3 col = mix(uColorA, uColorB, vColorMix);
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

  triggerVortexImpulse(strength = 1.0) {
    this.swirlImpulse = Math.min(1.35, Math.max(this.swirlImpulse, strength));
  }

  setTextTargetPositions(flatFloat32) {
    const attr = this.dustGeo.getAttribute('aPosText');
    if (flatFloat32.length >= attr.array.length) {
      attr.array.set(flatFloat32.subarray(0, attr.array.length));
      attr.needsUpdate = true;
    }

    const fairyAttr = this.fairyGeo.getAttribute('aPosText');
    if (fairyAttr && flatFloat32.length >= fairyAttr.array.length) {
      fairyAttr.array.set(flatFloat32.subarray(0, fairyAttr.array.length));
      fairyAttr.needsUpdate = true;
    }
  }

  /* --------------------------------------------------------------------------
   * 6. Atmospheric Bokeh Snowfall (NormalBlending prevents additive white-out!)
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
        uSnowOpacity: { value: 0.42 },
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

  applyScenicPreset(scenicId, immediate = false) {
    const preset = SCENIC_PRESETS[scenicId] ?? SCENIC_PRESETS.heritage;
    this.currentScenicId = preset.id;
    const S = preset.shaders;

    if (immediate) {
      this.styleWeights.heritage = preset.id === 'heritage' ? 1 : 0;
      this.styleWeights.nordic = preset.id === 'nordic' ? 1 : 0;
      this.styleWeights.theatre = preset.id === 'theatre' ? 1 : 0;
      this.styleWeights.cinema = preset.id === 'cinema' ? 1 : 0;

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
    }
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.champagne;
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
    this.fairyMat.uniforms.uThemeTint.value.set(theme.ribbonA);

    this.dustMat.uniforms.uColorA.value.set(theme.dustA);
    this.dustMat.uniforms.uColorB.value.set(theme.dustB);
  }

  setPixelRatio(dpr) {
    this.dustMat.uniforms.uPixelRatio.value = dpr;
    this.snowMat.uniforms.uPixelRatio.value = dpr;
    this.fairyMat.uniforms.uPixelRatio.value = dpr;
  }

  update(dt, state, audioEnergy, elapsedTime) {
    const audio = Math.min(1.2, audioEnergy * state.settings.audioReactivity);
    const isTextMode = state.mode === 'TEXT' || state.mode.startsWith('NUM_');
    const isTree = state.mode === 'TREE';
    const preset = SCENIC_PRESETS[this.currentScenicId] ?? SCENIC_PRESETS.heritage;
    const S = preset.shaders;

    if (state.mode !== this.lastMode) {
      this.lastMode = state.mode;
      if (!state.reducedMotion) {
        this.triggerVortexImpulse(1.0);
      }
    }
    this.swirlImpulse = damp(this.swirlImpulse, 0, 2.6, dt);

    // Smoothly damp scenic shader parameters across the 4 Set Designs
    const rate = 3.8;
    this.skyMat.uniforms.uAuroraStrength.value = damp(
      this.skyMat.uniforms.uAuroraStrength.value,
      S.skyAuroraStrength,
      rate,
      dt
    );
    this.skyMat.uniforms.uSkyBrightness.value = damp(
      this.skyMat.uniforms.uSkyBrightness.value,
      S.skyBrightness,
      rate,
      dt
    );
    this.skyMat.uniforms.uTime.value = elapsedTime;
    this.skyMat.uniforms.uAudio.value = audio;

    // Cross-dissolve 4-in-1 Stage Pedestal weights
    this.styleWeights.heritage = damp(this.styleWeights.heritage, preset.id === 'heritage' ? 1 : 0, rate, dt);
    this.styleWeights.nordic = damp(this.styleWeights.nordic, preset.id === 'nordic' ? 1 : 0, rate, dt);
    this.styleWeights.theatre = damp(this.styleWeights.theatre, preset.id === 'theatre' ? 1 : 0, rate, dt);
    this.styleWeights.cinema = damp(this.styleWeights.cinema, preset.id === 'cinema' ? 1 : 0, rate, dt);
    const wSum =
      this.styleWeights.heritage +
        this.styleWeights.nordic +
        this.styleWeights.theatre +
        this.styleWeights.cinema || 1;
    this.iceMat.uniforms.uStyleWeights.value.set(
      this.styleWeights.heritage / wSum,
      this.styleWeights.nordic / wSum,
      this.styleWeights.theatre / wSum,
      this.styleWeights.cinema / wSum
    );

    const targetIceVis = isTree ? 1.0 : 0.0;
    this.iceMat.uniforms.uVisibility.value = damp(
      this.iceMat.uniforms.uVisibility.value,
      targetIceVis,
      3.5,
      dt
    );
    this.iceMat.uniforms.uTime.value = elapsedTime;
    this.iceMat.uniforms.uAudio.value = audio;
    this.iceBaseMesh.visible = this.iceMat.uniforms.uVisibility.value > 0.01;

    // Spiral ribbon (Satin Silk Drape or Cinema Stream)
    const targetRibbonVis = isTree ? 1.0 : 0.0;
    this.ribbonMat.uniforms.uVisibility.value = damp(
      this.ribbonMat.uniforms.uVisibility.value,
      targetRibbonVis,
      3.5,
      dt
    );
    this.ribbonMat.uniforms.uTubeFactor.value = damp(
      this.ribbonMat.uniforms.uTubeFactor.value,
      S.ribbonTubeFactor,
      rate,
      dt
    );
    this.ribbonMat.uniforms.uSilkMode.value = damp(
      this.ribbonMat.uniforms.uSilkMode.value,
      S.ribbonSilkMode,
      rate,
      dt
    );
    this.ribbonMat.uniforms.uTime.value = elapsedTime;
    this.ribbonMat.uniforms.uAudio.value = audio;
    this.ribbonMat.uniforms.uGlowIntensity.value = state.settings.ribbonGlow;
    this.ribbonMesh.visible =
      this.ribbonMat.uniforms.uVisibility.value * this.ribbonMat.uniforms.uTubeFactor.value > 0.01 &&
      state.settings.ribbonGlow > 0.01;

    // Theatrical overhead spotlight shaft
    const targetBeam = isTree ? S.spotlightBeam : 0.0;
    this.beamMat.uniforms.uBeamVis.value = damp(this.beamMat.uniforms.uBeamVis.value, targetBeam, 3.2, dt);
    this.beamMat.uniforms.uTime.value = elapsedTime;
    this.beamMesh.visible = this.beamMat.uniforms.uBeamVis.value > 0.005;

    // GPU Stardust + Fairy String Lights morph weights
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

    this.dustMat.uniforms.uWeightTree.value = wTree;
    this.dustMat.uniforms.uWeightScatter.value = wScatter;
    this.dustMat.uniforms.uWeightText.value = wText;
    this.dustMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.dustMat.uniforms.uTime.value = elapsedTime;
    this.dustMat.uniforms.uAudio.value = audio;
    this.dustMat.uniforms.uTreeOpacity.value = damp(
      this.dustMat.uniforms.uTreeOpacity.value,
      S.dustTreeOpacity,
      rate,
      dt
    );
    this.dustMat.uniforms.uDustBrightness.value = damp(
      this.dustMat.uniforms.uDustBrightness.value,
      S.dustBrightness,
      rate,
      dt
    );
    this.dustMat.uniforms.uSizeScale.value = damp(
      this.dustMat.uniforms.uSizeScale.value,
      S.dustSizeScale,
      rate,
      dt
    );

    // Warm Tungsten Fairy String-Light Garland
    this.fairyMat.uniforms.uWeightTree.value = wTree;
    this.fairyMat.uniforms.uWeightScatter.value = wScatter;
    this.fairyMat.uniforms.uWeightText.value = wText;
    this.fairyMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.fairyMat.uniforms.uTime.value = elapsedTime;
    this.fairyMat.uniforms.uAudio.value = audio;
    this.fairyMat.uniforms.uWarmth.value = damp(this.fairyMat.uniforms.uWarmth.value, S.fairyWarmth, rate, dt);
    const targetFairyIntensity = state.settings.ribbonGlow * S.fairyLightFactor;
    this.fairyMat.uniforms.uIntensity.value = damp(
      this.fairyMat.uniforms.uIntensity.value,
      targetFairyIntensity,
      rate,
      dt
    );
    this.fairyPoints.visible = this.fairyMat.uniforms.uIntensity.value > 0.01;

    // Atmospheric Snowfall
    this.snowMat.uniforms.uTime.value = state.reducedMotion ? elapsedTime * 0.25 : elapsedTime;
    this.snowMat.uniforms.uDensity.value = state.settings.snowDensity;
    this.snowMat.uniforms.uSnowOpacity.value = damp(
      this.snowMat.uniforms.uSnowOpacity.value,
      S.snowOpacity,
      rate,
      dt
    );
  }
}
