/**
 * High-performance InstancedMesh Christmas Tree Engine — Scenic Designer Edition
 * - Supports 4 real-time morphing Scenic Set Designs (Heritage, Nordic, Theatre, Cinema)
 * - Physical Sheen Velvet, Brushed Aged Brass, Frost-Tipped Nordic Pine & Matte Porcelain
 * - Dynamic Tree-Skirt Gift Pile clustering around the base pedestal
 * - Dual Crown Toppers: Classic Beveled Star & 8-Pointed Moravian Bethlehem Star
 */

import * as THREE from 'three';
import { CONFIG, SCENIC_PRESETS, THEMES } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint, sampleTreeConePoint } from '../utils/math.js';
import { createCandyCaneTexture } from '../utils/textures.js';

const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _frostColor = new THREE.Color(0xdbeaf4);

export class TreeInstances {
  constructor(parentGroup, maxAnisotropy = 4) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.currentThemeId = CONFIG.defaults.theme;
    this.currentScenicId = CONFIG.defaults.scenicStyle;

    this.candyTexture = createCandyCaneTexture(maxAnisotropy);
    this.batches = [];
    this.totalCount = 0;
    this.vortexImpulse = 0;
    this.lastMode = 'TREE';

    this.#initBatches();
    this.#initStarTopper();
    this.applyScenicPreset(this.currentScenicId, true);
    this.applyTheme(this.currentThemeId);
  }

  #initBatches() {
    const c = CONFIG.counts;
    const total =
      c.foliage + c.presents + c.goldBaubles + c.accentBaubles + c.crystals + c.candyCanes;
    this.totalCount = total;

    this.curPos = new Float32Array(total * 3);
    this.conePos = new Float32Array(total * 3);
    this.treePos = new Float32Array(total * 3);
    this.scatterPos = new Float32Array(total * 3);
    this.textPos = new Float32Array(total * 3);
    this.rot = new Float32Array(total * 3);
    this.spin = new Float32Array(total * 3);
    this.baseScale = new Float32Array(total);
    this.treeScaleMult = new Float32Array(total);
    this.curScale = new Float32Array(total);
    this.phase = new Float32Array(total);
    this.kind = new Uint8Array(total);

    this.skirtPos = new Float32Array(c.presents * 3);
    this.isGroundedGift = new Uint8Array(c.presents);

    const foliageGeo = new THREE.ConeGeometry(0.46, 0.92, 6);
    const presentBoxGeo = new THREE.BoxGeometry(0.56, 0.56, 0.56);
    const ribbonVGeo = new THREE.BoxGeometry(0.585, 0.585, 0.085);
    const ribbonHGeo = new THREE.BoxGeometry(0.085, 0.585, 0.585);
    const baubleGeo = new THREE.SphereGeometry(0.44, 18, 14);
    const crystalGeo = new THREE.OctahedronGeometry(0.36, 0);

    const caneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.52, 0),
      new THREE.Vector3(0, 0.3, 0),
      new THREE.Vector3(0.12, 0.52, 0),
      new THREE.Vector3(0.32, 0.42, 0),
    ]);
    const candyGeo = new THREE.TubeGeometry(caneCurve, 20, 0.085, 10, false);

    this.materials = {
      foliage: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.8,
        metalness: 0.05,
        envMapIntensity: 0.42,
      }),
      presentBody: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.64,
        metalness: 0.08,
        envMapIntensity: 0.5,
      }),
      presentRibbon: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.78,
        envMapIntensity: 0.65,
      }),
      goldBauble: new THREE.MeshStandardMaterial({
        color: THEMES.champagne.gold,
        metalness: 0.86,
        roughness: 0.33,
        envMapIntensity: 0.68,
      }),
      accentBauble: new THREE.MeshPhysicalMaterial({
        color: THEMES.champagne.accent,
        metalness: 0.06,
        roughness: 0.72,
        clearcoat: 0.04,
        clearcoatRoughness: 0.14,
        sheen: 1.0,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color(0xffd6dc),
        envMapIntensity: 0.5,
      }),
      crystal: new THREE.MeshPhysicalMaterial({
        color: THEMES.champagne.crystal,
        emissive: THEMES.champagne.gold,
        emissiveIntensity: 0.08,
        metalness: 0.18,
        roughness: 0.14,
        clearcoat: 0.9,
        envMapIntensity: 0.8,
      }),
      candy: new THREE.MeshPhysicalMaterial({
        map: this.candyTexture,
        roughness: 0.26,
        metalness: 0.06,
        clearcoat: 0.75,
        clearcoatRoughness: 0.12,
        emissive: 0x555555,
        emissiveMap: this.candyTexture,
        emissiveIntensity: 0.03,
        envMapIntensity: 0.55,
      }),
    };

    this.foliageMesh = new THREE.InstancedMesh(foliageGeo, this.materials.foliage, c.foliage);
    this.presentBodyMesh = new THREE.InstancedMesh(presentBoxGeo, this.materials.presentBody, c.presents);
    this.presentRibbonVMesh = new THREE.InstancedMesh(ribbonVGeo, this.materials.presentRibbon, c.presents);
    this.presentRibbonHMesh = new THREE.InstancedMesh(ribbonHGeo, this.materials.presentRibbon, c.presents);
    this.goldBaubleMesh = new THREE.InstancedMesh(baubleGeo, this.materials.goldBauble, c.goldBaubles);
    this.accentBaubleMesh = new THREE.InstancedMesh(baubleGeo, this.materials.accentBauble, c.accentBaubles);
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, this.materials.crystal, c.crystals);
    this.candyMesh = new THREE.InstancedMesh(candyGeo, this.materials.candy, c.candyCanes);

    const allMeshes = [
      this.foliageMesh,
      this.presentBodyMesh,
      this.presentRibbonVMesh,
      this.presentRibbonHMesh,
      this.goldBaubleMesh,
      this.accentBaubleMesh,
      this.crystalMesh,
      this.candyMesh,
    ];
    for (const m of allMeshes) {
      m.frustumCulled = false;
      this.group.add(m);
    }

    let offset = 0;
    const registerBatch = (kindId, count, meshes, opts) => {
      const entry = { kindId, offset, count, meshes, ...opts };
      this.batches.push(entry);
      offset += count;
      return entry;
    };

    this.foliageBatch = registerBatch(0, c.foliage, [this.foliageMesh], {
      radialBias: 0.85,
      layerFactor: 1.0,
      scaleRange: [0.72, 1.42],
      spinScale: 1.1,
    });
    this.presentBatch = registerBatch(
      1,
      c.presents,
      [this.presentBodyMesh, this.presentRibbonVMesh, this.presentRibbonHMesh],
      {
        radialBias: 1.02,
        layerFactor: 0.35,
        scaleRange: [0.46, 0.86],
        spinScale: 1.6,
      }
    );
    this.goldBatch = registerBatch(2, c.goldBaubles, [this.goldBaubleMesh], {
      radialBias: 1.05,
      layerFactor: 0.22,
      scaleRange: [0.34, 0.72],
      spinScale: 2.0,
    });
    this.accentBatch = registerBatch(3, c.accentBaubles, [this.accentBaubleMesh], {
      radialBias: 1.07,
      layerFactor: 0.22,
      scaleRange: [0.36, 0.74],
      spinScale: 2.0,
    });
    this.crystalBatch = registerBatch(4, c.crystals, [this.crystalMesh], {
      radialBias: 1.1,
      layerFactor: 0.16,
      scaleRange: [0.32, 0.68],
      spinScale: 2.6,
    });
    this.candyBatch = registerBatch(5, c.candyCanes, [this.candyMesh], {
      radialBias: 1.08,
      layerFactor: 0.12,
      scaleRange: [0.48, 0.86],
      spinScale: 1.8,
    });

    const { height, radius } = CONFIG.tree;
    for (const batch of this.batches) {
      for (let localIdx = 0; localIdx < batch.count; localIdx++) {
        const i = batch.offset + localIdx;
        const i3 = i * 3;
        this.kind[i] = batch.kindId;

        sampleTreeConePoint(_pos, localIdx, batch.count, height, radius, batch.radialBias, batch.layerFactor);
        this.conePos[i3] = _pos.x;
        this.conePos[i3 + 1] = _pos.y;
        this.conePos[i3 + 2] = _pos.z;

        this.treePos[i3] = _pos.x;
        this.treePos[i3 + 1] = _pos.y;
        this.treePos[i3 + 2] = _pos.z;

        sampleScatterPoint(_target, 10, 24);
        this.scatterPos[i3] = _target.x;
        this.scatterPos[i3 + 1] = _target.y;
        this.scatterPos[i3 + 2] = _target.z;

        this.curPos[i3] = _pos.x * 1.18;
        this.curPos[i3 + 1] = _pos.y;
        this.curPos[i3 + 2] = _pos.z * 1.18;

        this.rot[i3] = Math.random() * Math.PI * 2;
        this.rot[i3 + 1] = Math.random() * Math.PI * 2;
        this.rot[i3 + 2] = Math.random() * Math.PI * 2;

        const sp = batch.spinScale;
        this.spin[i3] = (Math.random() - 0.5) * sp;
        this.spin[i3 + 1] = (Math.random() - 0.5) * sp;
        this.spin[i3 + 2] = (Math.random() - 0.5) * sp;

        const [minS, maxS] = batch.scaleRange;
        const s = minS + Math.random() * (maxS - minS);
        this.baseScale[i] = s;
        this.treeScaleMult[i] = 1.0;
        this.curScale[i] = s;
        this.phase[i] = Math.random() * Math.PI * 2;
      }
    }

    // Precompute artistic Tree-Skirt Gift Pile coordinates around the pedestal floor
    const floorY = -height * 0.5 - 0.85;
    const goldenAngle = 2.399963229728653;
    for (let p = 0; p < c.presents; p++) {
      const globalIdx = this.presentBatch.offset + p;
      const boxHalf = 0.28 * this.baseScale[globalIdx] * 1.1;
      const p3 = p * 3;
      const u = (p + 0.5) / c.presents;
      const isSecondTier = p % 5 === 0;
      const rRing = isSecondTier
        ? 2.2 + Math.sqrt(u) * 4.9 + (Math.random() - 0.5) * 0.45
        : 2.3 + Math.sqrt(u) * 7.8 + (Math.random() - 0.5) * 0.55;
      const ang = p * goldenAngle + (Math.random() - 0.5) * 0.28;

      this.skirtPos[p3] = Math.cos(ang) * rRing;
      this.skirtPos[p3 + 1] = floorY + boxHalf + (isSecondTier ? 0.52 : 0.02);
      this.skirtPos[p3 + 2] = Math.sin(ang) * rRing;
    }

    this.presentVariants = new Uint8Array(c.presents);
    for (let i = 0; i < c.presents; i++) {
      this.presentVariants[i] = i % 3;
    }
  }

  #initStarTopper() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, CONFIG.tree.height * 0.5 + 1.35, 0);

    // 1) Classic 5-pointed Heritage Beveled Star
    const classicShape = new THREE.Shape();
    const spikes5 = 5;
    for (let i = 0; i < spikes5 * 2; i++) {
      const angle = (i * Math.PI) / spikes5 + Math.PI / 2;
      const r = i % 2 === 0 ? 1.52 : 0.66;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) classicShape.moveTo(x, y);
      else classicShape.lineTo(x, y);
    }
    classicShape.closePath();

    const classicGeo = new THREE.ExtrudeGeometry(classicShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.13,
      bevelSize: 0.11,
      bevelSegments: 3,
    });
    classicGeo.center();

    // 2) Slender 8-pointed Moravian / Bethlehem Star (Nordic Ice & Nutcracker Stage)
    const moravianShape = new THREE.Shape();
    const spikes8 = 8;
    for (let i = 0; i < spikes8 * 2; i++) {
      const angle = (i * Math.PI) / spikes8 + Math.PI / 2;
      const isTip = i % 2 === 0;
      const isCardinal = i % 4 === 0;
      const r = isTip ? (isCardinal ? 1.82 : 1.18) : 0.36;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) moravianShape.moveTo(x, y);
      else moravianShape.lineTo(x, y);
    }
    moravianShape.closePath();

    const moravianGeo = new THREE.ExtrudeGeometry(moravianShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    moravianGeo.center();

    this.starMat = new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: 0xffb703,
      emissiveIntensity: 0.78,
      metalness: 0.92,
      roughness: 0.16,
      envMapIntensity: 0.75,
    });

    this.classicStarMesh = new THREE.Mesh(classicGeo, this.starMat);
    this.classicStarMesh.scale.setScalar(0.68);
    this.moravianStarMesh = new THREE.Mesh(moravianGeo, this.starMat);
    this.moravianStarMesh.scale.setScalar(0.001);
    this.starGroup.add(this.classicStarMesh, this.moravianStarMesh);

    const haloGeo = new THREE.PlaneGeometry(5.0, 5.0);
    this.starHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(THEMES.champagne.gold) },
        uPulse: { value: 0 },
        uOpacity: { value: 0.38 },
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
        uniform vec3 uColor;
        uniform float uPulse;
        uniform float uOpacity;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(p);
          float core = exp(-d * 4.8);
          float angle = atan(p.y, p.x);
          float rays = pow(abs(cos(angle * 4.0 + uTime * 0.32)), 7.0) * exp(-d * 2.9) * 0.45;
          float alpha = clamp((core + rays) * uOpacity * (1.0 + uPulse * 0.45), 0.0, 0.85) * smoothstep(1.0, 0.25, d);
          gl_FragColor = vec4(uColor * (0.95 + uPulse * 0.35), alpha);
        }
      `,
    });
    this.starHalo = new THREE.Mesh(haloGeo, this.starHaloMat);
    this.starGroup.add(this.starHalo);
    this.group.add(this.starGroup);
  }

  /**
   * Trigger a celebratory scatter-to-tree burst (used when unwrapping a gift card!)
   */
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
    const preset = SCENIC_PRESETS[scenicId] ?? SCENIC_PRESETS.heritage;
    this.currentScenicId = preset.id;
    const L = preset.layout;
    const M = preset.materials;

    // 1. Update per-batch scale multipliers & gift floor/tree spatial distribution
    for (const batch of this.batches) {
      const { offset, count, kindId } = batch;
      for (let localIdx = 0; localIdx < count; localIdx++) {
        const i = offset + localIdx;
        const i3 = i * 3;

        if (kindId === 0) {
          this.treeScaleMult[i] = L.foliageScale;
        } else if (kindId === 1) {
          // Coprime permutation ensures remaining tree gifts stay evenly spread across all heights
          const rank = ((localIdx * 197) % count) / count;
          const p3 = localIdx * 3;

          if (rank < L.hiddenGiftRatio) {
            this.isGroundedGift[localIdx] = 0;
            this.treePos[i3] = 0;
            this.treePos[i3 + 1] = this.conePos[i3 + 1] * 0.5;
            this.treePos[i3 + 2] = 0;
            this.treeScaleMult[i] = 0.001;
          } else if (rank < L.hiddenGiftRatio + L.skirtGiftRatio) {
            this.isGroundedGift[localIdx] = 1;
            this.treePos[i3] = this.skirtPos[p3];
            this.treePos[i3 + 1] = this.skirtPos[p3 + 1];
            this.treePos[i3 + 2] = this.skirtPos[p3 + 2];
            this.treeScaleMult[i] = L.skirtGiftScale;
          } else {
            this.isGroundedGift[localIdx] = 0;
            this.treePos[i3] = this.conePos[i3];
            this.treePos[i3 + 1] = this.conePos[i3 + 1];
            this.treePos[i3 + 2] = this.conePos[i3 + 2];
            this.treeScaleMult[i] = L.treeGiftScale;
          }

          if (immediate) {
            this.curPos[i3] = this.treePos[i3] * 1.12;
            this.curPos[i3 + 1] = this.treePos[i3 + 1];
            this.curPos[i3 + 2] = this.treePos[i3 + 2] * 1.12;
          }
        } else if (kindId === 2) {
          this.treeScaleMult[i] = L.goldBaubleScale;
        } else if (kindId === 3) {
          this.treeScaleMult[i] = L.accentBaubleScale;
        } else if (kindId === 4) {
          this.treeScaleMult[i] = L.crystalScale;
        } else if (kindId === 5) {
          this.treeScaleMult[i] = L.candyScale;
        }

        if (immediate) {
          this.curScale[i] = this.baseScale[i] * this.treeScaleMult[i];
        }
      }
    }

    // 2. Apply physical material surface finishes (Velvet sheen, brushed brass, matte pine)
    this.materials.foliage.roughness = M.foliageRoughness;
    this.materials.foliage.metalness = M.foliageMetalness;
    this.materials.foliage.envMapIntensity = M.foliageEnv;

    this.materials.presentBody.roughness = M.presentRoughness;
    this.materials.presentBody.metalness = M.presentMetalness;
    this.materials.presentRibbon.roughness = M.ribbonRoughness;
    this.materials.presentRibbon.metalness = M.ribbonMetalness;

    this.materials.goldBauble.metalness = M.goldMetalness;
    this.materials.goldBauble.roughness = M.goldRoughness;
    this.materials.goldBauble.envMapIntensity = M.goldEnv;

    this.materials.accentBauble.metalness = M.accentMetalness;
    this.materials.accentBauble.roughness = M.accentRoughness;
    this.materials.accentBauble.clearcoat = M.accentClearcoat;
    this.materials.accentBauble.sheen = M.accentSheen;
    this.materials.accentBauble.sheenRoughness = M.accentSheenRoughness;
    this.materials.accentBauble.envMapIntensity = M.accentEnv;

    this.materials.crystal.emissiveIntensity = M.crystalEmissive;
    this.materials.crystal.roughness = M.crystalRoughness;
    this.materials.crystal.envMapIntensity = M.crystalEnv;

    this.materials.candy.emissiveIntensity = M.candyEmissive;
    this.materials.candy.roughness = M.candyRoughness;

    this.starMat.emissiveIntensity = M.starEmissive;
    this.starHaloMat.uniforms.uOpacity.value = M.starHaloOpacity;

    if (immediate) {
      const isMoravian = M.starStyle === 'moravian';
      this.classicStarMesh.scale.setScalar(isMoravian ? 0.001 : 0.68);
      this.moravianStarMesh.scale.setScalar(isMoravian ? 0.68 : 0.001);
    }

    this.#syncPaletteColors();
  }

  applyTheme(themeId) {
    this.currentThemeId = THEMES[themeId] ? themeId : 'champagne';
    this.#syncPaletteColors();
  }

  #syncPaletteColors() {
    const theme = THEMES[this.currentThemeId] ?? THEMES.champagne;
    const preset = SCENIC_PRESETS[this.currentScenicId] ?? SCENIC_PRESETS.heritage;
    const L = preset.layout;
    const M = preset.materials;

    // 1. Botanical pine bough colors + Nordic frost-tipped snow dusting
    const baseFoliage = new THREE.Color(theme.foliage);
    const hiFoliage = new THREE.Color(theme.foliageHighlight);
    const halfH = CONFIG.tree.height * 0.5;
    for (let i = 0; i < CONFIG.counts.foliage; i++) {
      _color.copy(baseFoliage).lerp(hiFoliage, (i % 13) / 12);
      if (L.frostTipMix > 0.01) {
        const y = this.conePos[i * 3 + 1];
        const normH = THREE.MathUtils.clamp((y + halfH) / CONFIG.tree.height, 0, 1);
        const tipExposure = (i % 11) / 10;
        if (tipExposure > 0.35) {
          const frostAmt = L.frostTipMix * ((tipExposure - 0.35) / 0.65) * (0.55 + 0.45 * normH);
          _color.lerp(_frostColor, THREE.MathUtils.clamp(frostAmt, 0, 0.78));
        }
      }
      this.foliageMesh.setColorAt(i, _color);
    }
    this.foliageMesh.instanceColor.needsUpdate = true;

    // 2. Gift box wrappings (Natural linen/cedar in Nordic; Velvet/Brass/Spruce in Salon & Stage)
    let bodyColors;
    let ribbonColors;
    if (this.currentScenicId === 'nordic') {
      bodyColors = [
        new THREE.Color(0x7c5e44), // warm cedar kraft
        new THREE.Color(0xd8d2c7), // natural linen ivory
        new THREE.Color(theme.foliageHighlight).lerp(new THREE.Color(0x3a5a68), 0.45),
      ];
      ribbonColors = [
        new THREE.Color(0xdcd6cb),
        new THREE.Color(0x8e6f52),
        new THREE.Color(theme.crystal).multiplyScalar(0.85),
      ];
    } else {
      bodyColors = [
        new THREE.Color(theme.foliageHighlight).multiplyScalar(0.88),
        new THREE.Color(theme.gold).multiplyScalar(0.74),
        new THREE.Color(theme.accent).multiplyScalar(0.86),
      ];
      ribbonColors = [
        new THREE.Color(theme.gold),
        new THREE.Color(theme.accent).offsetHSL(0, 0.06, 0.06),
        new THREE.Color(theme.crystal).multiplyScalar(0.9),
      ];
    }

    for (let i = 0; i < CONFIG.counts.presents; i++) {
      const v = this.presentVariants[i];
      this.presentBodyMesh.setColorAt(i, bodyColors[v]);
      this.presentRibbonVMesh.setColorAt(i, ribbonColors[v]);
      this.presentRibbonHMesh.setColorAt(i, ribbonColors[v]);
    }
    this.presentBodyMesh.instanceColor.needsUpdate = true;
    this.presentRibbonVMesh.instanceColor.needsUpdate = true;
    this.presentRibbonHMesh.instanceColor.needsUpdate = true;

    // 3. Ornaments & Velvet Sheen Tint
    if (M.goldColorOverride != null) {
      _color.setHex(M.goldColorOverride).lerp(new THREE.Color(theme.gold), 0.25);
      this.materials.goldBauble.color.copy(_color);
    } else {
      this.materials.goldBauble.color.setHex(theme.gold);
    }

    if (M.accentColorOverride != null) {
      _color.setHex(M.accentColorOverride).lerp(new THREE.Color(theme.accent), 0.22);
      this.materials.accentBauble.color.copy(_color);
    } else {
      this.materials.accentBauble.color.setHex(theme.accent);
    }
    _color.copy(this.materials.accentBauble.color).lerp(new THREE.Color(0xfff0e6), 0.55);
    this.materials.accentBauble.sheenColor.copy(_color);

    this.materials.crystal.color.setHex(theme.crystal);
    this.materials.crystal.emissive.setHex(theme.gold);

    this.starMat.color.setHex(theme.crystal);
    this.starMat.emissive.setHex(theme.gold);
    this.starHaloMat.uniforms.uColor.value.setHex(theme.gold);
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

    const isTextMode = mode === 'TEXT' || mode.startsWith('NUM_');
    const isScatter = mode === 'SCATTER' || mode === 'FOCUS';
    const moveAlpha = dampAlpha(isTextMode ? 3.8 : 2.7, dt);
    const scaleAlpha = dampAlpha(6.2, dt);
    const rotReturnAlpha = dampAlpha(2.8, dt);
    const pulse = Math.min(audioEnergy * reactivity * 0.42, 0.36);
    const swirl = this.vortexImpulse;

    // Crown topper morph (Classic 5-point vs 8-point Moravian Star)
    const preset = SCENIC_PRESETS[this.currentScenicId] ?? SCENIC_PRESETS.heritage;
    const isMoravian = preset.materials.starStyle === 'moravian';
    const targetClassic = isMoravian ? 0.001 : 0.68;
    const targetMoravian = isMoravian ? 0.68 : 0.001;
    this.classicStarMesh.scale.setScalar(damp(this.classicStarMesh.scale.x, targetClassic, 5.5, dt));
    this.moravianStarMesh.scale.setScalar(damp(this.moravianStarMesh.scale.x, targetMoravian, 5.5, dt));
    this.classicStarMesh.visible = this.classicStarMesh.scale.x > 0.01;
    this.moravianStarMesh.visible = this.moravianStarMesh.scale.x > 0.01;

    const targetStarScale = mode === 'TREE' ? 1.0 + pulse * 0.2 : 0.001;
    const nextStarS = damp(this.starGroup.scale.x, targetStarScale, 5.5, dt);
    this.starGroup.scale.setScalar(nextStarS);
    this.classicStarMesh.rotation.y += dt * 0.75;
    this.moravianStarMesh.rotation.y += dt * 0.55;
    this.starHalo.lookAt(camera.position);
    this.starHaloMat.uniforms.uTime.value = elapsedTime;
    this.starHaloMat.uniforms.uPulse.value = pulse;

    for (const batch of this.batches) {
      const { offset, count, meshes, kindId } = batch;
      for (let localIdx = 0; localIdx < count; localIdx++) {
        const i = offset + localIdx;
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
        }

        let px = this.curPos[i3] + (tx - this.curPos[i3]) * moveAlpha;
        let py = this.curPos[i3 + 1] + (ty - this.curPos[i3 + 1]) * moveAlpha;
        let pz = this.curPos[i3 + 2] + (tz - this.curPos[i3 + 2]) * moveAlpha;

        // Tangential helical curl during mode transitions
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

        if (isScatter) {
          this.rot[i3] += this.spin[i3] * dt;
          this.rot[i3 + 1] += this.spin[i3 + 1] * dt;
          this.rot[i3 + 2] += this.spin[i3 + 2] * dt;
        } else if (isTextMode) {
          this.rot[i3] += (0 - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += dt * 0.7;
          this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
        } else if (kindId === 0) {
          this.rot[i3] += (0.28 - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += dt * 0.14;
          this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
        } else if (kindId === 1 && this.isGroundedGift[localIdx] === 1) {
          // Grounded tree-skirt gifts sit level upright on the stage floor
          this.rot[i3] += (0 - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += (this.phase[i] - this.rot[i3 + 1]) * rotReturnAlpha;
          this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
        } else {
          this.rot[i3] += (0 - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += dt * 0.42;
          this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
        }

        let targetS = this.baseScale[i];
        if (isTextMode) {
          targetS = kindId === 0 ? this.baseScale[i] * 0.42 : this.baseScale[i] * 0.78;
        } else if (mode === 'FOCUS') {
          targetS = this.baseScale[i] * 0.75;
        } else if (mode === 'TREE') {
          targetS = this.baseScale[i] * this.treeScaleMult[i];
          if (pulse > 0.04 && targetS > 0.02 && !(kindId === 1 && this.isGroundedGift[localIdx])) {
            const wave = 0.75 + 0.25 * Math.sin(elapsedTime * 4.5 + this.phase[i]);
            if (kindId === 1 || kindId === 3) targetS *= 1 + pulse * 0.75 * wave;
            else if (kindId === 2 || kindId === 4) targetS *= 1 + pulse * 0.55 * wave;
          }
        }

        const nextS = this.curScale[i] + (targetS - this.curScale[i]) * scaleAlpha;
        this.curScale[i] = nextS;

        _pos.set(px, py, pz);
        _euler.set(this.rot[i3], this.rot[i3 + 1], this.rot[i3 + 2]);
        _quat.setFromEuler(_euler);
        _scale.set(nextS, nextS, nextS);
        _mat4.compose(_pos, _quat, _scale);

        for (let m = 0; m < meshes.length; m++) {
          meshes[m].setMatrixAt(localIdx, _mat4);
        }
      }

      for (let m = 0; m < meshes.length; m++) {
        meshes[m].instanceMatrix.needsUpdate = true;
      }
    }
  }
}
