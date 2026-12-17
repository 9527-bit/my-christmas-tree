/**
 * Avant-Garde Multi-World InstancedMesh Christmas Tree Engine (4.0 Creative Edition)
 * Zero traditional pine branches, square presents, or candy canes!
 * Dynamically morphs and renders 4 imaginative tree compositions:
 * - `nebula`     : Pure Photonic Light-Particle Tree (meshes dissolve to zero; pure GPU light!)
 * - `cosmic`     : Ringed Mini-Saturns + Golden Crescent Moons + Brass Astrolabes + Star-Crystals
 * - `patisserie` : Double-Shell French Macarons + Gingerbread Cookie Stars + Caramel Puffs + Meringues
 * - `origami`    : Folded Origami Paper Cranes + Glowing Sky Wish Lanterns + Stained Glass + Lucky Stars
 */

import * as THREE from 'three';
import { CONFIG, SCENIC_PRESETS, THEMES, normalizeScenicId } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint, sampleTreeConePoint } from '../utils/math.js';
import {
  createAstrolabeGyroGeometry,
  createCrescentMoonGeometry,
  createGingerbreadStarGeometry,
  createLuckyPaperStarGeometry,
  createMacaronCreamGeometry,
  createMacaronShellsGeometry,
  createMeringueDropGeometry,
  createMeteoriteCrystalGeometry,
  createOrigamiCraneGeometry,
  createProfiteroleGeometry,
  createSaturnRingGeometry,
  createSkyLanternGeometry,
  createStainedGlassDiamondGeometry,
} from './CreativeGeometries.js';

const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

export class TreeInstances {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.currentThemeId = CONFIG.defaults.theme;
    this.currentScenicId = CONFIG.defaults.scenicStyle;
    this.totalCount = CONFIG.counts.worldItems;

    this.vortexImpulse = 0;
    this.lastMode = 'TREE';

    // Smooth per-world visibility cross-fade weights (0..1)
    this.worldWeights = {
      cosmic: 0,
      patisserie: 0,
      origami: 0,
    };

    this.#initSharedKinematics();
    this.#initCosmicWorld();
    this.#initPatisserieWorld();
    this.#initOrigamiWorld();
    this.#initCrownToppers();

    this.applyScenicPreset(this.currentScenicId, true);
    this.applyTheme(this.currentThemeId);
  }

  /* --------------------------------------------------------------------------
   * Shared Kinematic State for 1,480 Sculptural Particles
   * Slices:
   * - Slot A (0..379,   380 items): Saturns / Macarons / Origami Cranes
   * - Slot B (380..719, 340 items): Crescent Moons / Gingerbread Stars / Sky Lanterns
   * - Slot C (720..1079,360 items): Astrolabe Gyros / Caramel Puffs / Stained Glass
   * - Slot D (1080..1479,400 items): Meteorite Crystals / Meringue Drops / Lucky Paper Stars
   * ----------------------------------------------------------------------- */
  #initSharedKinematics() {
    const total = this.totalCount;
    this.slices = [
      { id: 0, offset: 0, count: 380, radialBias: 1.0, layerFactor: 0.45, scaleRange: [0.68, 1.15] },
      { id: 1, offset: 380, count: 340, radialBias: 1.05, layerFactor: 0.3, scaleRange: [0.65, 1.12] },
      { id: 2, offset: 720, count: 360, radialBias: 0.94, layerFactor: 0.4, scaleRange: [0.62, 1.08] },
      { id: 3, offset: 1080, count: 400, radialBias: 0.98, layerFactor: 0.25, scaleRange: [0.58, 1.04] },
    ];

    this.curPos = new Float32Array(total * 3);
    this.treePos = new Float32Array(total * 3);
    this.scatterPos = new Float32Array(total * 3);
    this.textPos = new Float32Array(total * 3);
    this.rot = new Float32Array(total * 3);
    this.spin = new Float32Array(total * 3);
    this.baseScale = new Float32Array(total);
    this.curScale = new Float32Array(total);
    this.phase = new Float32Array(total);
    this.tangentAngle = new Float32Array(total);

    const { height, radius } = CONFIG.tree;
    for (const slice of this.slices) {
      for (let local = 0; local < slice.count; local++) {
        const i = slice.offset + local;
        const i3 = i * 3;

        sampleTreeConePoint(_pos, local, slice.count, height, radius, slice.radialBias, slice.layerFactor);
        this.treePos[i3] = _pos.x;
        this.treePos[i3 + 1] = _pos.y;
        this.treePos[i3 + 2] = _pos.z;

        // Tangent heading around tree axis (so origami birds bank along an upward spiral flight path!)
        this.tangentAngle[i] = Math.atan2(_pos.x, _pos.z) + Math.PI * 0.5;

        sampleScatterPoint(_target, 10, 24);
        this.scatterPos[i3] = _target.x;
        this.scatterPos[i3 + 1] = _target.y;
        this.scatterPos[i3 + 2] = _target.z;

        this.curPos[i3] = _pos.x * 1.15;
        this.curPos[i3 + 1] = _pos.y;
        this.curPos[i3 + 2] = _pos.z * 1.15;

        this.rot[i3] = (Math.random() - 0.5) * 0.6;
        this.rot[i3 + 1] = Math.random() * Math.PI * 2;
        this.rot[i3 + 2] = (Math.random() - 0.5) * 0.6;

        this.spin[i3] = (Math.random() - 0.5) * 1.5;
        this.spin[i3 + 1] = (Math.random() - 0.5) * 1.8;
        this.spin[i3 + 2] = (Math.random() - 0.5) * 1.5;

        const [minS, maxS] = slice.scaleRange;
        const s = minS + Math.random() * (maxS - minS);
        this.baseScale[i] = s;
        this.curScale[i] = s;
        this.phase[i] = Math.random() * Math.PI * 2;
      }
    }
  }

  /* --------------------------------------------------------------------------
   * WORLD 2: 🪐 Cosmic Orrery (星际天体星盘树)
   * ----------------------------------------------------------------------- */
  #initCosmicWorld() {
    this.cosmicGroup = new THREE.Group();
    this.group.add(this.cosmicGroup);

    const [s0, s1, s2, s3] = this.slices;

    const planetCoreGeo = new THREE.SphereGeometry(0.32, 18, 14);
    const planetRingGeo = createSaturnRingGeometry();
    const moonGeo = createCrescentMoonGeometry();
    const gyroGeo = createAstrolabeGyroGeometry();
    const crystalGeo = createMeteoriteCrystalGeometry();

    this.cosmicMats = {
      planet: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.26,
        metalness: 0.35,
        clearcoat: 0.75,
        envMapIntensity: 0.85,
      }),
      ring: new THREE.MeshStandardMaterial({
        color: 0xf6d88b,
        side: THREE.DoubleSide,
        roughness: 0.32,
        metalness: 0.82,
        transparent: true,
        opacity: 0.86,
      }),
      moon: new THREE.MeshStandardMaterial({
        color: 0xffe394,
        emissive: 0xffaa33,
        emissiveIntensity: 0.16,
        metalness: 0.9,
        roughness: 0.2,
        envMapIntensity: 0.9,
      }),
      gyro: new THREE.MeshStandardMaterial({
        color: 0xd9a84e,
        metalness: 0.92,
        roughness: 0.26,
        envMapIntensity: 0.8,
      }),
      crystal: new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        emissive: 0x60a5fa,
        emissiveIntensity: 0.22,
        metalness: 0.15,
        roughness: 0.08,
        clearcoat: 1.0,
      }),
    };

    this.cosmicSlots = [
      [
        new THREE.InstancedMesh(planetCoreGeo, this.cosmicMats.planet, s0.count),
        new THREE.InstancedMesh(planetRingGeo, this.cosmicMats.ring, s0.count),
      ],
      [new THREE.InstancedMesh(moonGeo, this.cosmicMats.moon, s1.count)],
      [new THREE.InstancedMesh(gyroGeo, this.cosmicMats.gyro, s2.count)],
      [new THREE.InstancedMesh(crystalGeo, this.cosmicMats.crystal, s3.count)],
    ];

    const planetPalette = [0x3b82f6, 0xf4c06a, 0xa78bfa, 0x38bdf8, 0xf472b6];
    for (let i = 0; i < s0.count; i++) {
      _color.setHex(planetPalette[i % planetPalette.length]);
      this.cosmicSlots[0][0].setColorAt(i, _color);
    }
    this.cosmicSlots[0][0].instanceColor.needsUpdate = true;

    for (const arr of this.cosmicSlots) {
      for (const m of arr) {
        m.frustumCulled = false;
        this.cosmicGroup.add(m);
      }
    }
  }

  /* --------------------------------------------------------------------------
   * WORLD 3: 🍬 French Patisserie Tower (法式甜品马卡龙塔)
   * ----------------------------------------------------------------------- */
  #initPatisserieWorld() {
    this.patisserieGroup = new THREE.Group();
    this.group.add(this.patisserieGroup);

    const [s0, s1, s2, s3] = this.slices;

    const macaronShellGeo = createMacaronShellsGeometry();
    const macaronCreamGeo = createMacaronCreamGeometry();
    const gingerStarGeo = createGingerbreadStarGeometry();
    const profiteroleGeo = createProfiteroleGeometry();
    const meringueGeo = createMeringueDropGeometry();

    this.patisserieMats = {
      macaronShell: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.35,
        clearcoatRoughness: 0.25,
        sheen: 0.6,
        sheenColor: new THREE.Color(0xfff5f8),
      }),
      macaronCream: new THREE.MeshStandardMaterial({
        color: 0xfff9f0,
        roughness: 0.55,
        metalness: 0.02,
      }),
      gingerbread: new THREE.MeshStandardMaterial({
        color: 0xb5632f,
        roughness: 0.78,
        metalness: 0.04,
      }),
      profiterole: new THREE.MeshPhysicalMaterial({
        color: 0xd98a3c,
        emissive: 0x5c2b08,
        emissiveIntensity: 0.1,
        roughness: 0.22,
        metalness: 0.12,
        clearcoat: 0.92,
        clearcoatRoughness: 0.1,
      }),
      meringue: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.38,
        metalness: 0.05,
        sheen: 0.85,
        sheenColor: new THREE.Color(0xffe4ec),
      }),
    };

    this.patisserieSlots = [
      [
        new THREE.InstancedMesh(macaronShellGeo, this.patisserieMats.macaronShell, s0.count),
        new THREE.InstancedMesh(macaronCreamGeo, this.patisserieMats.macaronCream, s0.count),
      ],
      [new THREE.InstancedMesh(gingerStarGeo, this.patisserieMats.gingerbread, s1.count)],
      [new THREE.InstancedMesh(profiteroleGeo, this.patisserieMats.profiterole, s2.count)],
      [new THREE.InstancedMesh(meringueGeo, this.patisserieMats.meringue, s3.count)],
    ];

    // Parisian pastel macaron palette: Rose Raspberry, Pistachio, Vanilla Gold, Lavender, Apricot
    const macaronPalette = [0xf48fb1, 0xa5d6a7, 0xffe082, 0xd1b3ff, 0xffab91, 0x80deea];
    for (let i = 0; i < s0.count; i++) {
      _color.setHex(macaronPalette[i % macaronPalette.length]);
      this.patisserieSlots[0][0].setColorAt(i, _color);
    }
    this.patisserieSlots[0][0].instanceColor.needsUpdate = true;

    const meringuePalette = [0xfff8f0, 0xffd6e0, 0xfff0b8];
    for (let i = 0; i < s3.count; i++) {
      _color.setHex(meringuePalette[i % meringuePalette.length]);
      this.patisserieSlots[3][0].setColorAt(i, _color);
    }
    this.patisserieSlots[3][0].instanceColor.needsUpdate = true;

    for (const arr of this.patisserieSlots) {
      for (const m of arr) {
        m.frustumCulled = false;
        this.patisserieGroup.add(m);
      }
    }
  }

  /* --------------------------------------------------------------------------
   * WORLD 4: 🦢 Origami Cranes & Sky Lanterns (折纸飞鸟与许愿灯树)
   * ----------------------------------------------------------------------- */
  #initOrigamiWorld() {
    this.origamiGroup = new THREE.Group();
    this.group.add(this.origamiGroup);

    const [s0, s1, s2, s3] = this.slices;

    const craneGeo = createOrigamiCraneGeometry();
    const lanternGeo = createSkyLanternGeometry();
    const glassGeo = createStainedGlassDiamondGeometry();
    const luckyStarGeo = createLuckyPaperStarGeometry();

    this.origamiMats = {
      crane: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        flatShading: true,
        roughness: 0.48,
        metalness: 0.08,
        sheen: 0.9,
        sheenColor: new THREE.Color(0xfff3d1),
        emissive: 0xffe4b5,
        emissiveIntensity: 0.08,
      }),
      lantern: new THREE.MeshStandardMaterial({
        color: 0xffdca8,
        emissive: 0xff8c24,
        emissiveIntensity: 0.72,
        roughness: 0.65,
        metalness: 0.05,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.1,
        metalness: 0.15,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
        emissive: 0xffffff,
        emissiveIntensity: 0.12,
      }),
      luckyStar: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.25,
      }),
    };

    this.origamiSlots = [
      [new THREE.InstancedMesh(craneGeo, this.origamiMats.crane, s0.count)],
      [new THREE.InstancedMesh(lanternGeo, this.origamiMats.lantern, s1.count)],
      [new THREE.InstancedMesh(glassGeo, this.origamiMats.glass, s2.count)],
      [new THREE.InstancedMesh(luckyStarGeo, this.origamiMats.luckyStar, s3.count)],
    ];

    // Washi origami crane colors: Pearl White, Gold Foil, Sakura Blush, Celadon Jade
    const cranePalette = [0xfffcf5, 0xfbe29d, 0xffd1dc, 0xb8f2e6, 0xffe5b4];
    for (let i = 0; i < s0.count; i++) {
      _color.setHex(cranePalette[i % cranePalette.length]);
      this.origamiSlots[0][0].setColorAt(i, _color);
    }
    this.origamiSlots[0][0].instanceColor.needsUpdate = true;

    // Stained glass jewel tones
    const glassPalette = [0x38bdf8, 0xfb7185, 0xfbbf24, 0x34d399, 0xc084fc];
    for (let i = 0; i < s2.count; i++) {
      _color.setHex(glassPalette[i % glassPalette.length]);
      this.origamiSlots[2][0].setColorAt(i, _color);
    }
    this.origamiSlots[2][0].instanceColor.needsUpdate = true;

    const starPalette = [0xffe58f, 0xffcad4, 0xbde0fe, 0xd8f3dc];
    for (let i = 0; i < s3.count; i++) {
      _color.setHex(starPalette[i % starPalette.length]);
      this.origamiSlots[3][0].setColorAt(i, _color);
    }
    this.origamiSlots[3][0].instanceColor.needsUpdate = true;

    for (const arr of this.origamiSlots) {
      for (const m of arr) {
        m.frustumCulled = false;
        this.origamiGroup.add(m);
      }
    }
  }

  /* --------------------------------------------------------------------------
   * World-Specific Crown Toppers:
   * - `nebula`     : Pure Photonic Supernova Shader Rays (no solid metal mesh!)
   * - `cosmic`     : Counter-Rotating Brass Armillary Solar Astrolabe
   * - `patisserie` : Spun-Caramel Golden Sugar Star
   * - `origami`    : 8-Pointed Folded Origami Paper Star
   * ----------------------------------------------------------------------- */
  #initCrownToppers() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, CONFIG.tree.height * 0.5 + 1.45, 0);

    this.starMat = new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: 0xffb703,
      emissiveIntensity: 0.72,
      metalness: 0.9,
      roughness: 0.18,
    });

    // 1. Cosmic Armillary Solar Astrolabe Topper
    this.astrolabeTopper = new THREE.Group();
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), this.starMat);
    this.astroRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.055, 10, 42), this.starMat);
    this.astroRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 10, 48), this.starMat);
    this.astroRing2.rotation.x = Math.PI * 0.35;
    this.astrolabeTopper.add(sunCore, this.astroRing1, this.astroRing2);

    // 2. Patisserie Rounded Spun-Sugar Star Topper
    const sugarStarGeo = createGingerbreadStarGeometry();
    sugarStarGeo.scale(2.8, 2.8, 2.2);
    this.sugarTopper = new THREE.Mesh(sugarStarGeo, this.starMat);

    // 3. Origami 8-Pointed Folded Paper Windmill Star Topper
    const origamiShape = new THREE.Shape();
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8 + Math.PI / 2;
      const isTip = i % 2 === 0;
      const r = isTip ? (i % 4 === 0 ? 1.75 : 1.15) : 0.38;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) origamiShape.moveTo(x, y);
      else origamiShape.lineTo(x, y);
    }
    origamiShape.closePath();
    const origamiTopperGeo = new THREE.ExtrudeGeometry(origamiShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.06,
      bevelSegments: 1,
    });
    origamiTopperGeo.center();
    this.origamiTopper = new THREE.Mesh(origamiTopperGeo, this.starMat);
    this.origamiTopper.scale.setScalar(0.72);

    this.starGroup.add(this.astrolabeTopper, this.sugarTopper, this.origamiTopper);

    // 4. Photonic Supernova Halo Shader (Hero crown in `nebula` mode & soft aura in others)
    const haloGeo = new THREE.PlaneGeometry(6.4, 6.4);
    this.starHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(CONFIG.defaults.particleColorA) },
        uColorB: { value: new THREE.Color(CONFIG.defaults.particleColorB) },
        uRainbow: { value: 0 },
        uPulse: { value: 0 },
        uOpacity: { value: 0.72 },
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
        uniform float uOpacity;

        vec3 spectral(float t) {
          return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(p);
          float core = exp(-d * 5.2);
          float angle = atan(p.y, p.x);
          float rays8 = pow(abs(cos(angle * 4.0 + uTime * 0.35)), 10.0) * exp(-d * 2.6) * 0.68;
          float rays4 = pow(abs(cos(angle * 2.0 - uTime * 0.2)), 18.0) * exp(-d * 2.0) * 0.55;

          vec3 baseCol = mix(uColorB, uColorA, clamp(core * 1.4, 0.0, 1.0));
          if (uRainbow > 0.5) {
            baseCol = mix(baseCol, spectral(uTime * 0.12 + d * 0.5), 0.75);
          }

          float alpha = clamp((core + rays8 + rays4) * uOpacity * (1.0 + uPulse * 0.5), 0.0, 0.95) * smoothstep(1.0, 0.18, d);
          gl_FragColor = vec4(baseCol * (1.1 + core * 0.6 + uPulse * 0.4), alpha);
        }
      `,
    });
    this.starHalo = new THREE.Mesh(haloGeo, this.starHaloMat);
    this.starGroup.add(this.starHalo);
    this.group.add(this.starGroup);
  }

  triggerUnwrapBurst() {
    for (let i = 0; i < this.totalCount; i++) {
      const i3 = i * 3;
      this.curPos[i3] = this.scatterPos[i3] * 1.15;
      this.curPos[i3 + 1] = this.scatterPos[i3 + 1];
      this.curPos[i3 + 2] = this.scatterPos[i3 + 2] * 1.15;
    }
    this.vortexImpulse = 1.25;
  }

  applyScenicPreset(scenicId, immediate = false) {
    const id = normalizeScenicId(scenicId);
    this.currentScenicId = id;

    if (immediate) {
      this.worldWeights.cosmic = id === 'cosmic' ? 1 : 0;
      this.worldWeights.patisserie = id === 'patisserie' ? 1 : 0;
      this.worldWeights.origami = id === 'origami' ? 1 : 0;
    }

    if (!immediate) {
      this.vortexImpulse = Math.max(this.vortexImpulse, 0.85);
    }
    this.#syncTopperVisibility();
  }

  #syncTopperVisibility() {
    const id = this.currentScenicId;
    this.astrolabeTopper.visible = id === 'cosmic';
    this.sugarTopper.visible = id === 'patisserie';
    this.origamiTopper.visible = id === 'origami';
    this.starHaloMat.uniforms.uOpacity.value = id === 'nebula' ? 0.88 : 0.46;
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.champagne;
    this.currentThemeId = theme.id;

    this.cosmicMats.moon.color.setHex(theme.gold);
    this.cosmicMats.moon.emissive.setHex(theme.innerLight);
    this.cosmicMats.ring.color.setHex(theme.gold);
    this.cosmicMats.crystal.color.setHex(theme.crystal);
    this.cosmicMats.crystal.emissive.setHex(theme.accent);

    this.starMat.color.setHex(theme.crystal);
    this.starMat.emissive.setHex(theme.gold);
  }

  applyParticleColors({ colorA, colorB, rainbow }) {
    this.starHaloMat.uniforms.uColorA.value.set(colorA);
    this.starHaloMat.uniforms.uColorB.value.set(colorB);
    this.starHaloMat.uniforms.uRainbow.value = rainbow ? 1.0 : 0.0;
  }

  setTextTargetPositions(flatFloat32) {
    if (flatFloat32.length >= this.textPos.length) {
      this.textPos.set(flatFloat32.subarray(0, this.textPos.length));
    }
  }

  update(dt, mode, audioEnergy, reactivity, elapsedTime, camera, reducedMotion = false) {
    if (mode !== this.lastMode) {
      this.lastMode = mode;
      if (!reducedMotion) this.vortexImpulse = 1.05;
    }
    this.vortexImpulse = damp(this.vortexImpulse, 0, 2.7, dt);

    // Cross-fade creative world weights smoothly
    const id = this.currentScenicId;
    this.worldWeights.cosmic = damp(this.worldWeights.cosmic, id === 'cosmic' ? 1 : 0, 5.5, dt);
    this.worldWeights.patisserie = damp(this.worldWeights.patisserie, id === 'patisserie' ? 1 : 0, 5.5, dt);
    this.worldWeights.origami = damp(this.worldWeights.origami, id === 'origami' ? 1 : 0, 5.5, dt);

    this.cosmicGroup.visible = this.worldWeights.cosmic > 0.015;
    this.patisserieGroup.visible = this.worldWeights.patisserie > 0.015;
    this.origamiGroup.visible = this.worldWeights.origami > 0.015;
    this.#syncTopperVisibility();

    const pulse = Math.min(audioEnergy * reactivity * 0.45, 0.4);

    // Update Crown Topper & Supernova Halo
    const targetStarScale = mode === 'TREE' ? 1.0 + pulse * 0.24 : 0.001;
    this.starGroup.scale.setScalar(damp(this.starGroup.scale.x, targetStarScale, 5.5, dt));
    this.astroRing1.rotation.y += dt * 1.15;
    this.astroRing1.rotation.x += dt * 0.45;
    this.astroRing2.rotation.y -= dt * 0.85;
    this.astroRing2.rotation.z += dt * 0.35;
    this.sugarTopper.rotation.y += dt * 0.7;
    this.origamiTopper.rotation.y += dt * 0.55;

    this.starHalo.lookAt(camera.position);
    this.starHaloMat.uniforms.uTime.value = elapsedTime;
    this.starHaloMat.uniforms.uPulse.value = pulse;

    // Optimization: When in pure `nebula` particle tree and all physical world weights settled to 0, skip CPU matrix loop completely!
    if (!this.cosmicGroup.visible && !this.patisserieGroup.visible && !this.origamiGroup.visible) {
      return;
    }

    const isTextMode = mode === 'TEXT' || mode.startsWith('NUM_');
    const isScatter = mode === 'SCATTER' || mode === 'FOCUS';
    const moveAlpha = dampAlpha(isTextMode ? 3.8 : 2.7, dt);
    const scaleAlpha = dampAlpha(6.2, dt);
    const rotReturnAlpha = dampAlpha(2.8, dt);
    const swirl = this.vortexImpulse;

    const activeWorlds = [];
    if (this.cosmicGroup.visible) activeWorlds.push({ slots: this.cosmicSlots, weight: this.worldWeights.cosmic, kind: 'cosmic' });
    if (this.patisserieGroup.visible) activeWorlds.push({ slots: this.patisserieSlots, weight: this.worldWeights.patisserie, kind: 'patisserie' });
    if (this.origamiGroup.visible) activeWorlds.push({ slots: this.origamiSlots, weight: this.worldWeights.origami, kind: 'origami' });

    for (let sIdx = 0; sIdx < this.slices.length; sIdx++) {
      const slice = this.slices[sIdx];
      for (let local = 0; local < slice.count; local++) {
        const i = slice.offset + local;
        const i3 = i * 3;

        let tx, ty, tz;
        if (isTextMode) {
          tx = this.textPos[i3];
          ty = this.textPos[i3 + 1];
          tz = this.textPos[i3 + 2];
        } else if (isScatter) {
          tx = this.scatterPos[i3];
          ty = this.scatterPos[i3 + 1];
          tz = this.scatterPos[i3 + 2];
        } else {
          tx = this.treePos[i3];
          ty = this.treePos[i3 + 1];
          tz = this.treePos[i3 + 2];
          // Gentle floating bob for Origami cranes & Sky lanterns
          if (id === 'origami') {
            ty += Math.sin(elapsedTime * 1.8 + this.phase[i]) * 0.22;
          }
        }

        let px = this.curPos[i3] + (tx - this.curPos[i3]) * moveAlpha;
        let py = this.curPos[i3 + 1] + (ty - this.curPos[i3 + 1]) * moveAlpha;
        let pz = this.curPos[i3 + 2] + (tz - this.curPos[i3 + 2]) * moveAlpha;

        if (swirl > 0.01) {
          const ang = swirl * 2.2 * dt * (1.2 + (i % 7) * 0.15);
          const cs = Math.cos(ang);
          const sn = Math.sin(ang);
          const rx = px * cs - pz * sn;
          const rz = px * sn + pz * cs;
          px = rx;
          pz = rz;
          py += Math.sin(this.phase[i] + elapsedTime * 4.0) * swirl * 2.2 * dt;
        }

        this.curPos[i3] = px;
        this.curPos[i3 + 1] = py;
        this.curPos[i3 + 2] = pz;

        // World-characteristic rotation kinematics
        if (isScatter) {
          this.rot[i3] += this.spin[i3] * dt;
          this.rot[i3 + 1] += this.spin[i3 + 1] * dt;
          this.rot[i3 + 2] += this.spin[i3 + 2] * dt;
        } else if (isTextMode) {
          this.rot[i3] += (0 - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += dt * 0.65;
          this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
        } else if (id === 'cosmic') {
          // Astrolabe gyros precess on 2 axes; moons & Saturns orbit serenely
          if (sIdx === 2) {
            this.rot[i3] += dt * 0.9;
            this.rot[i3 + 1] += dt * 1.1;
          } else {
            this.rot[i3] += (0.18 * Math.sin(this.phase[i]) - this.rot[i3]) * rotReturnAlpha;
            this.rot[i3 + 1] += dt * 0.5;
            this.rot[i3 + 2] += (0.15 * Math.cos(this.phase[i]) - this.rot[i3 + 2]) * rotReturnAlpha;
          }
        } else if (id === 'origami') {
          if (sIdx === 0) {
            // Origami paper cranes bank gracefully along their ascending spiral flight tangent!
            const pitch = -0.22 + Math.sin(elapsedTime * 2.6 + this.phase[i]) * 0.12;
            const bank = 0.28 + Math.cos(elapsedTime * 2.6 + this.phase[i]) * 0.1;
            this.rot[i3] += (pitch - this.rot[i3]) * rotReturnAlpha;
            this.rot[i3 + 1] = this.tangentAngle[i];
            this.rot[i3 + 2] += (bank - this.rot[i3 + 2]) * rotReturnAlpha;
          } else if (sIdx === 1) {
            // Sky lanterns stay upright with gentle candle-breeze sway
            const sway = Math.sin(elapsedTime * 1.4 + this.phase[i]) * 0.08;
            this.rot[i3] += (sway - this.rot[i3]) * rotReturnAlpha;
            this.rot[i3 + 1] += dt * 0.25;
            this.rot[i3 + 2] += (sway * 0.8 - this.rot[i3 + 2]) * rotReturnAlpha;
          } else {
            this.rot[i3 + 1] += dt * 0.55;
          }
        } else {
          // Patisserie: macarons & puffs rest at playful patisserie display angles
          const tilt = 0.22 * Math.sin(this.phase[i]);
          this.rot[i3] += (tilt - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += dt * 0.35;
          this.rot[i3 + 2] += (tilt * 0.6 - this.rot[i3 + 2]) * rotReturnAlpha;
        }

        let targetS = this.baseScale[i];
        if (isTextMode) {
          targetS = this.baseScale[i] * 0.66;
        } else if (mode === 'FOCUS') {
          targetS = this.baseScale[i] * 0.72;
        } else if (pulse > 0.03) {
          const wave = 0.75 + 0.25 * Math.sin(elapsedTime * 4.6 + this.phase[i]);
          targetS *= 1 + pulse * 0.58 * wave;
        }

        const nextS = this.curScale[i] + (targetS - this.curScale[i]) * scaleAlpha;
        this.curScale[i] = nextS;

        _pos.set(px, py, pz);
        _euler.set(this.rot[i3], this.rot[i3 + 1], this.rot[i3 + 2]);
        _quat.setFromEuler(_euler);

        for (let w = 0; w < activeWorlds.length; w++) {
          const world = activeWorlds[w];
          const ws = nextS * world.weight;
          _scale.set(ws, ws, ws);
          _mat4.compose(_pos, _quat, _scale);
          const slotMeshes = world.slots[sIdx];
          for (let m = 0; m < slotMeshes.length; m++) {
            slotMeshes[m].setMatrixAt(local, _mat4);
          }
        }
      }

      for (let w = 0; w < activeWorlds.length; w++) {
        const slotMeshes = activeWorlds[w].slots[sIdx];
        for (let m = 0; m < slotMeshes.length; m++) {
          slotMeshes[m].instanceMatrix.needsUpdate = true;
        }
      }
    }
  }
}
