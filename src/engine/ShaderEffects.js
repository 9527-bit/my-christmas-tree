/**
 * Next-Gen Custom GLSL Shader Effects (3.0 Edition):
 * 1) Starry Midnight Aurora Sky Dome
 * 2) Frosted Ice Lake Mirror Pedestal beneath the Christmas Tree (NEW in 3.0!)
 * 3) Luminous Golden Spiral Silk Ribbon around the Christmas Tree
 * 4) GPU-Morphed Fairy Stardust Field with Helical Vortex Swirl Transitions (Upgraded in 3.0!)
 * 5) GPU-Driven Volumetric Bokeh Snowfall (100% frame-rate-independent)
 */

import * as THREE from 'three';
import { CONFIG, THEMES } from '../config.js';
import { damp, sampleScatterPoint } from '../utils/math.js';

export class ShaderEffects {
  constructor(scene, mainGroup) {
    this.scene = scene;
    this.mainGroup = mainGroup;

    this.#createSkyDome();
    this.#createIceMirrorBase();
    this.#createSpiralRibbon();
    this.#createStardustField();
    this.#createSnowfall();
    this.applyTheme(CONFIG.defaults.theme);
  }

  /* --------------------------------------------------------------------------
   * 1. Starry Midnight Sky Dome with Subtle Animated Aurora
   * ----------------------------------------------------------------------- */
  #createSkyDome() {
    const geo = new THREE.SphereGeometry(220, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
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

          float az = atan(d.z, d.x);
          float wave1 = sin(az * 3.0 + uTime * 0.14 + d.y * 5.0);
          float wave2 = cos(az * 5.0 - uTime * 0.11 + wave1 * 1.4);
          float curtain = smoothstep(0.05, 0.42, d.y) * smoothstep(0.88, 0.22, d.y);
          float band = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(wave1 * 1.8 + wave2));
          vec3 auroraCol = mix(uAuroraA, uAuroraB, 0.5 + 0.5 * sin(az * 2.0 + uTime * 0.1));
          col += auroraCol * curtain * band * (0.14 + uAudio * 0.11);

          vec2 starUv = vec2(az * 18.0, asin(clamp(d.y, -1.0, 1.0)) * 18.0);
          vec2 cell = floor(starUv);
          vec2 gv = fract(starUv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.94 && d.y > -0.15) {
            vec2 offset = vec2(hash21(cell + 19.3) - 0.5, hash21(cell + 73.1) - 0.5) * 0.65;
            float dist = length(gv - offset);
            float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + rnd * 4.0) + rnd * 40.0);
            float star = smoothstep(0.08, 0.0, dist) * twinkle;
            col += vec3(1.0, 0.95, 0.85) * star * 0.85;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(geo, this.skyMat);
    this.scene.add(this.skyDome);
  }

  /* --------------------------------------------------------------------------
   * 2. Frosted Ice Lake Mirror Pedestal beneath the Tree (NEW in 3.0)
   *    Anchors the floating Christmas tree onto a luminous crystalline ice stage
   * ----------------------------------------------------------------------- */
  #createIceMirrorBase() {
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
        uniform vec3 uCoreColor;
        uniform vec3 uRimColor;

        void main() {
          float r = length(vLocal);
          if (r > 1.0 || uVisibility < 0.01) discard;

          float angle = atan(vLocal.y, vLocal.x);

          // Soft reflected tree-glow pool in center
          float centerPool = exp(-r * r * 4.2) * (0.45 + uAudio * 0.35);

          // Crystalline concentric frost rings + rotating starlight spokes
          float ring1 = smoothstep(0.022, 0.0, abs(r - 0.56));
          float ring2 = smoothstep(0.014, 0.0, abs(r - 0.78));
          float ripple = sin(r * 26.0 - uTime * 1.8) * 0.5 + 0.5;
          float frostShimmer = pow(ripple, 5.0) * smoothstep(0.95, 0.25, r) * 0.22;

          float spokes = pow(abs(cos(angle * 6.0 + uTime * 0.25)), 12.0) * smoothstep(0.9, 0.2, r) * 0.2;
          float outerFade = smoothstep(1.0, 0.62, r);

          vec3 col = mix(uCoreColor, uRimColor, clamp(ring1 + ring2 + frostShimmer * 1.8 + spokes, 0.0, 1.0));
          col += uRimColor * (ring1 * 0.85 + ring2 * 0.55);

          float alpha = (centerPool + ring1 * 0.42 + ring2 * 0.28 + frostShimmer + spokes) * outerFade * uVisibility;
          gl_FragColor = vec4(col * (1.0 + uAudio * 0.55), clamp(alpha, 0.0, 0.78));
        }
      `,
    });

    this.iceBaseMesh = new THREE.Mesh(geo, this.iceMat);
    this.iceBaseMesh.position.y = -CONFIG.tree.height * 0.5 - 0.85;
    this.mainGroup.add(this.iceBaseMesh);
  }

  /* --------------------------------------------------------------------------
   * 3. Luminous Golden Spiral Ribbon around the Tree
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
      const r = (radius + 1.35) * (1.0 - t * 0.94) + 0.35;
      const angle = t * Math.PI * 2 * loops;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }

    const curve = new THREE.CatmullRomCurve3(points);
    const tubeGeo = new THREE.TubeGeometry(curve, 240, 0.13, 8, false);

    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uVisibility: { value: 1.0 },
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
          pos.y += sin(uv.x * 24.0 - uTime * 2.2) * 0.08;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uAudio;
        uniform float uVisibility;
        uniform float uGlowIntensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;

        void main() {
          float flow1 = sin(vUv.x * 42.0 - uTime * 3.4) * 0.5 + 0.5;
          float flow2 = sin(vUv.x * 16.0 - uTime * 1.6 + 1.5) * 0.5 + 0.5;
          float shimmer = pow(flow1, 4.0) * 1.15 + flow2 * 0.45 + 0.22;
          float endFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          float core = 0.55 + 0.45 * sin(vUv.y * 3.14159);

          vec3 col = mix(uColorB, uColorA, clamp(flow1 + 0.2, 0.0, 1.0));
          float boost = (1.0 + uAudio * 1.45) * uGlowIntensity;
          float alpha = shimmer * endFade * core * uVisibility * 0.85;

          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * boost * (0.9 + flow1 * 0.7), alpha);
        }
      `,
    });

    this.ribbonMesh = new THREE.Mesh(tubeGeo, this.ribbonMat);
    this.mainGroup.add(this.ribbonMesh);
  }

  /* --------------------------------------------------------------------------
   * 4. GPU-Morphed Stardust Field with Helical Vortex Swirl Transitions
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

        varying float vTwinkle;
        varying float vColorMix;

        void main() {
          vec3 p = position * uWeightTree + aPosScatter * uWeightScatter + aPosText * uWeightText;

          // Helical vortex magic swirl during mode transitions!
          if (uSwirlImpulse > 0.005) {
            float swirlAngle = uSwirlImpulse * (1.8 + aRandom.z * 1.4);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            p.xz = mat2(cs, -sn, sn, cs) * p.xz * (1.0 + uSwirlImpulse * 0.22);
            p.y += sin(aRandom.y + uTime * 3.0) * uSwirlImpulse * 1.6;
          }

          float driftAmp = mix(0.28, 0.06, uWeightText);
          p.x += sin(uTime * 1.1 + aRandom.y) * driftAmp;
          p.y += cos(uTime * 0.9 + aRandom.y * 1.3) * driftAmp;
          p.z += sin(uTime * 0.8 + aRandom.y * 0.7) * driftAmp;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float twinkle = 0.5 + 0.5 * sin(uTime * (2.6 + aRandom.x * 1.8) + aRandom.y * 6.28);
          vTwinkle = twinkle;
          vColorMix = aRandom.z;

          float baseSize = mix(18.0, 25.0, uWeightScatter) * aRandom.x;
          baseSize = mix(baseSize, 22.0 * aRandom.x, uWeightText);
          float audioScale = 1.0 + uAudio * 0.65 + uSwirlImpulse * 0.35;
          gl_PointSize = clamp((baseSize * audioScale * uPixelRatio) / max(-mvPosition.z, 1.0), 1.5, 22.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uWeightTree;
        varying float vTwinkle;
        varying float vColorMix;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * 9.5);
          float crossRay = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.5)
                         + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.5);
          float glow = clamp(core + crossRay * 0.32, 0.0, 1.0);

          vec3 col = mix(uColorA, uColorB, vColorMix);
          float modeOpacity = mix(0.95, 0.58, uWeightTree);
          float alpha = glow * (0.45 + 0.55 * vTwinkle) * modeOpacity;
          gl_FragColor = vec4(col * 1.3, alpha);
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
  }

  /* --------------------------------------------------------------------------
   * 5. GPU-Driven Volumetric Bokeh Snowfall (Frame-Rate-Independent)
   * ----------------------------------------------------------------------- */
  #createSnowfall() {
    const count = CONFIG.counts.snow;
    const positions = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 110;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 68;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 78;

      params[i * 4] = 1.6 + Math.random() * 2.8;
      params[i * 4 + 1] = 0.6 + Math.random() * 1.6;
      params[i * 4 + 2] = Math.random() * Math.PI * 2;
      params[i * 4 + 3] = 0.6 + Math.random() * 1.4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aParams', new THREE.BufferAttribute(params, 4));

    this.snowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uDensity: { value: CONFIG.defaults.snowDensity },
        uColor: { value: new THREE.Color(0xeef6ff) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aParams;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDensity;

        varying float vAlpha;

        void main() {
          float seed = fract(sin(aParams.z * 127.1) * 43758.5453);
          float isVisible = step(seed, uDensity);

          vec3 p = position;
          float rangeY = 68.0;
          p.y = mod(p.y - uTime * aParams.x + rangeY * 0.5, rangeY) - rangeY * 0.5;
          p.x += sin(uTime * 0.65 + aParams.z) * aParams.y;
          p.z += cos(uTime * 0.45 + aParams.z * 1.4) * aParams.y * 0.65;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float depthFade = smoothstep(-95.0, -18.0, mvPosition.z) * smoothstep(-4.0, -14.0, mvPosition.z);
          vAlpha = isVisible * depthFade * 0.78;
          gl_PointSize = isVisible * clamp((26.0 * aParams.w * uPixelRatio) / max(-mvPosition.z, 1.0), 1.8, 18.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.005) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(uColor, soft * soft * vAlpha);
        }
      `,
    });

    this.snowPoints = new THREE.Points(geo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.champagne;
    this.skyMat.uniforms.uColorTop.value.set(theme.bgTop);
    this.skyMat.uniforms.uColorMid.value.set(theme.bgMid);
    this.skyMat.uniforms.uColorHorizon.value.set(theme.bgHorizon);
    this.skyMat.uniforms.uAuroraA.value.set(theme.auroraA);
    this.skyMat.uniforms.uAuroraB.value.set(theme.auroraB);

    this.iceMat.uniforms.uCoreColor.value.set(theme.iceCore);
    this.iceMat.uniforms.uRimColor.value.set(theme.iceRim);

    this.ribbonMat.uniforms.uColorA.value.set(theme.ribbonA);
    this.ribbonMat.uniforms.uColorB.value.set(theme.ribbonB);

    this.dustMat.uniforms.uColorA.value.set(theme.dustA);
    this.dustMat.uniforms.uColorB.value.set(theme.dustB);
  }

  setPixelRatio(dpr) {
    this.dustMat.uniforms.uPixelRatio.value = dpr;
    this.snowMat.uniforms.uPixelRatio.value = dpr;
  }

  update(dt, state, audioEnergy, elapsedTime) {
    const audio = audioEnergy * state.settings.audioReactivity;
    const isTextMode = state.mode === 'TEXT' || state.mode.startsWith('NUM_');
    const isTree = state.mode === 'TREE';

    if (state.mode !== this.lastMode) {
      this.lastMode = state.mode;
      if (!state.reducedMotion) {
        this.triggerVortexImpulse(1.0);
      }
    }
    this.swirlImpulse = damp(this.swirlImpulse, 0, 2.6, dt);

    // Sky dome
    this.skyMat.uniforms.uTime.value = elapsedTime;
    this.skyMat.uniforms.uAudio.value = audio;

    // Frosted ice mirror base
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

    // Spiral ribbon
    const targetRibbonVis = isTree ? 1.0 : 0.0;
    this.ribbonMat.uniforms.uVisibility.value = damp(
      this.ribbonMat.uniforms.uVisibility.value,
      targetRibbonVis,
      3.5,
      dt
    );
    this.ribbonMat.uniforms.uTime.value = elapsedTime;
    this.ribbonMat.uniforms.uAudio.value = audio;
    this.ribbonMat.uniforms.uGlowIntensity.value = state.settings.ribbonGlow;
    this.ribbonMesh.visible = this.ribbonMat.uniforms.uVisibility.value > 0.01;

    // GPU Stardust morph weights + vortex swirl
    const targetTree = isTree ? 1 : 0;
    const targetText = isTextMode ? 1 : 0;
    const targetScatter = !isTree && !isTextMode ? 1 : 0;

    this.dustWeights.tree = damp(this.dustWeights.tree, targetTree, 3.2, dt);
    this.dustWeights.scatter = damp(this.dustWeights.scatter, targetScatter, 3.2, dt);
    this.dustWeights.text = damp(this.dustWeights.text, targetText, 3.8, dt);

    const sum = this.dustWeights.tree + this.dustWeights.scatter + this.dustWeights.text || 1;
    this.dustMat.uniforms.uWeightTree.value = this.dustWeights.tree / sum;
    this.dustMat.uniforms.uWeightScatter.value = this.dustWeights.scatter / sum;
    this.dustMat.uniforms.uWeightText.value = this.dustWeights.text / sum;
    this.dustMat.uniforms.uSwirlImpulse.value = this.swirlImpulse;
    this.dustMat.uniforms.uTime.value = elapsedTime;
    this.dustMat.uniforms.uAudio.value = audio;

    // Volumetric Snowfall
    this.snowMat.uniforms.uTime.value = state.reducedMotion ? elapsedTime * 0.25 : elapsedTime;
    this.snowMat.uniforms.uDensity.value = state.settings.snowDensity;
  }
}
