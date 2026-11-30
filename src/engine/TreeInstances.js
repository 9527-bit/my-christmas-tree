/**
 * High-performance InstancedMesh Christmas Tree engine
 * Renders 2,100+ multi-part ornaments (evergreen foliage, ribboned gifts, metallic baubles,
 * clearcoat globes, faceted crystals, candy canes) in just 8 draw calls with zero per-frame allocations.
 */

import * as THREE from 'three';
import { CONFIG, THEMES } from '../config.js';
import { damp, dampAlpha, sampleScatterPoint, sampleTreeConePoint } from '../utils/math.js';
import { createCandyCaneTexture } from '../utils/textures.js';

// Pre-allocated scratch objects (zero GC pressure inside the 60/120fps render loop)
const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

export class TreeInstances {
  constructor(parentGroup, maxAnisotropy = 4) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.candyTexture = createCandyCaneTexture(maxAnisotropy);
    this.batches = [];
    this.totalCount = 0;

    // Flat typed arrays for cache-friendly, zero-GC animation across all instances
    this.#initBatches();
    this.#initStarTopper();
    this.applyTheme(CONFIG.defaults.theme);
  }

  #initBatches() {
    const c = CONFIG.counts;
    const total =
      c.foliage + c.presents + c.goldBaubles + c.accentBaubles + c.crystals + c.candyCanes;
    this.totalCount = total;

    // Shared flat buffers
    this.curPos = new Float32Array(total * 3);
    this.treePos = new Float32Array(total * 3);
    this.scatterPos = new Float32Array(total * 3);
    this.textPos = new Float32Array(total * 3);
    this.rot = new Float32Array(total * 3);
    this.spin = new Float32Array(total * 3);
    this.baseScale = new Float32Array(total);
    this.curScale = new Float32Array(total);
    this.phase = new Float32Array(total);
    this.kind = new Uint8Array(total); // 0 foliage, 1 present, 2 gold, 3 accent, 4 crystal, 5 cane

    // Shared geometries (created ONCE, never inside loops!)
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

    // PBR Materials
    this.materials = {
      foliage: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.58,
        metalness: 0.16,
      }),
      presentBody: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.46,
        metalness: 0.18,
      }),
      presentRibbon: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.92,
      }),
      goldBauble: new THREE.MeshStandardMaterial({
        color: THEMES.champagne.gold,
        metalness: 0.92,
        roughness: 0.12,
        envMapIntensity: 1.5,
      }),
      accentBauble: new THREE.MeshPhysicalMaterial({
        color: THEMES.champagne.accent,
        metalness: 0.38,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
      crystal: new THREE.MeshPhysicalMaterial({
        color: THEMES.champagne.crystal,
        emissive: THEMES.champagne.gold,
        emissiveIntensity: 0.25,
        metalness: 0.2,
        roughness: 0.06,
        clearcoat: 1.0,
      }),
      candy: new THREE.MeshPhysicalMaterial({
        map: this.candyTexture,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        emissive: 0x666666,
        emissiveMap: this.candyTexture,
        emissiveIntensity: 0.18,
      }),
    };

    // Instantiate InstancedMeshes (8 draw calls total!)
    this.foliageMesh = new THREE.InstancedMesh(foliageGeo, this.materials.foliage, c.foliage);
    this.presentBodyMesh = new THREE.InstancedMesh(presentBoxGeo, this.materials.presentBody, c.presents);
    this.presentRibbonVMesh = new THREE.InstancedMesh(ribbonVGeo, this.materials.presentRibbon, c.presents);
    this.presentRibbonHMesh = new THREE.InstancedMesh(ribbonHGeo, this.materials.presentRibbon, c.presents);
    this.goldBaubleMesh = new THREE.InstancedMesh(baubleGeo, this.materials.goldBauble, c.goldBaubles);
    this.accentBaubleMesh = new THREE.InstancedMesh(baubleGeo, this.materials.accentBauble, c.accentBaubles);
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, this.materials.crystal, c.crystals);
    this.candyMesh = new THREE.InstancedMesh(candyGeo, this.materials.candy, c.candyCanes);

    // Disable frustum culling on dynamic morphed instanced meshes so morphed shapes never pop out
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

    // Track batch slice offsets
    let offset = 0;
    const registerBatch = (kindId, count, meshes, opts) => {
      this.batches.push({ kindId, offset, count, meshes, ...opts });
      offset += count;
    };

    registerBatch(0, c.foliage, [this.foliageMesh], {
      radialBias: 0.84,
      layerFactor: 1.0,
      scaleRange: [0.68, 1.38],
      spinScale: 1.1,
    });
    registerBatch(1, c.presents, [this.presentBodyMesh, this.presentRibbonVMesh, this.presentRibbonHMesh], {
      radialBias: 1.02,
      layerFactor: 0.35,
      scaleRange: [0.46, 0.86],
      spinScale: 1.6,
    });
    registerBatch(2, c.goldBaubles, [this.goldBaubleMesh], {
      radialBias: 1.06,
      layerFactor: 0.2,
      scaleRange: [0.34, 0.72],
      spinScale: 2.0,
    });
    registerBatch(3, c.accentBaubles, [this.accentBaubleMesh], {
      radialBias: 1.08,
      layerFactor: 0.2,
      scaleRange: [0.36, 0.74],
      spinScale: 2.0,
    });
    registerBatch(4, c.crystals, [this.crystalMesh], {
      radialBias: 1.12,
      layerFactor: 0.15,
      scaleRange: [0.32, 0.68],
      spinScale: 2.6,
    });
    registerBatch(5, c.candyCanes, [this.candyMesh], {
      radialBias: 1.09,
      layerFactor: 0.1,
      scaleRange: [0.48, 0.86],
      spinScale: 1.8,
    });

    // Populate initial positions, scales & rotations
    const { height, radius } = CONFIG.tree;
    for (const batch of this.batches) {
      for (let localIdx = 0; localIdx < batch.count; localIdx++) {
        const i = batch.offset + localIdx;
        const i3 = i * 3;
        this.kind[i] = batch.kindId;

        sampleTreeConePoint(_pos, localIdx, batch.count, height, radius, batch.radialBias, batch.layerFactor);
        this.treePos[i3] = _pos.x;
        this.treePos[i3 + 1] = _pos.y;
        this.treePos[i3 + 2] = _pos.z;

        // Start from a slightly expanded intro cloud so opening morphs elegantly into the tree
        sampleScatterPoint(_target, 10, 24);
        this.scatterPos[i3] = _target.x;
        this.scatterPos[i3 + 1] = _target.y;
        this.scatterPos[i3 + 2] = _target.z;

        // Initial current position starts near tree for crisp first impression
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
        this.curScale[i] = s;
        this.phase[i] = Math.random() * Math.PI * 2;
      }
    }

    // Store present palette variant index per present instance so theme switches update cleanly
    this.presentVariants = new Uint8Array(c.presents);
    for (let i = 0; i < c.presents; i++) {
      this.presentVariants[i] = i % 3;
    }
  }

  #initStarTopper() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, CONFIG.tree.height * 0.5 + 1.35, 0);

    // Classic beveled 5-pointed star
    const starShape = new THREE.Shape();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (i * Math.PI) / spikes + Math.PI / 2;
      const r = i % 2 === 0 ? 1.55 : 0.68;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 3,
    });
    starGeo.center();

    this.starMat = new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: 0xffb703,
      emissiveIntensity: 1.45,
      metalness: 0.95,
      roughness: 0.08,
    });
    this.starMesh = new THREE.Mesh(starGeo, this.starMat);
    this.starMesh.scale.setScalar(0.68);
    this.starGroup.add(this.starMesh);

    // Additive radiant star halo shader quad
    const haloGeo = new THREE.PlaneGeometry(5.6, 5.6);
    this.starHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(THEMES.champagne.gold) },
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
        uniform vec3 uColor;
        uniform float uPulse;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(p);
          float core = exp(-d * 4.2);
          float angle = atan(p.y, p.x);
          float rays = pow(abs(cos(angle * 4.0 + uTime * 0.4)), 6.0) * exp(-d * 2.6) * 0.55;
          float alpha = clamp((core + rays) * (0.75 + uPulse * 0.6), 0.0, 1.0) * smoothstep(1.0, 0.25, d);
          gl_FragColor = vec4(uColor * (1.2 + uPulse * 0.8), alpha);
        }
      `,
    });
    this.starHalo = new THREE.Mesh(haloGeo, this.starHaloMat);
    this.starGroup.add(this.starHalo);

    this.group.add(this.starGroup);
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] ?? THEMES.champagne;

    // Update foliage instance colors with natural tonal depth
    const baseFoliage = new THREE.Color(theme.foliage);
    const hiFoliage = new THREE.Color(theme.foliageHighlight);
    for (let i = 0; i < CONFIG.counts.foliage; i++) {
      _color.copy(baseFoliage).lerp(hiFoliage, (i % 13) / 12);
      this.foliageMesh.setColorAt(i, _color);
    }
    this.foliageMesh.instanceColor.needsUpdate = true;

    // Update present body & satin ribbon colors
    const bodyColors = [
      new THREE.Color(theme.foliageHighlight),
      new THREE.Color(theme.gold).multiplyScalar(0.82),
      new THREE.Color(theme.accent),
    ];
    const ribbonColors = [
      new THREE.Color(theme.gold),
      new THREE.Color(theme.accent).offsetHSL(0, 0.1, 0.08),
      new THREE.Color(theme.crystal),
    ];
    for (let i = 0; i < CONFIG.counts.presents; i++) {
      const v = this.presentVariants[i];
      this.presentBodyMesh.setColorAt(i, bodyColors[v]);
      this.presentRibbonVMesh.setColorAt(i, ribbonColors[v]);
      this.presentRibbonHMesh.setColorAt(i, ribbonColors[v]);
    }
    this.presentBodyMesh.instanceColor.needsUpdate = true;
    this.presentRibbonVMesh.instanceColor.needsUpdate = true;
    this.presentRibbonHMesh.instanceColor.needsUpdate = true;

    // Update bauble, crystal & star topper materials
    this.materials.goldBauble.color.setHex(theme.gold);
    this.materials.accentBauble.color.setHex(theme.accent);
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

  update(dt, mode, audioEnergy, reactivity, elapsedTime, camera) {
    const isTextMode = mode === 'TEXT' || mode.startsWith('NUM_');
    const isScatter = mode === 'SCATTER' || mode === 'FOCUS';
    const moveAlpha = dampAlpha(isTextMode ? 3.8 : 2.6, dt);
    const scaleAlpha = dampAlpha(6.5, dt);
    const rotReturnAlpha = dampAlpha(2.4, dt);
    const pulse = Math.min(audioEnergy * reactivity * 0.55, 0.52);

    // Update star topper (visible in TREE, gracefully shrinks in SCATTER/TEXT so sculpted words are clean)
    const targetStarScale = mode === 'TREE' ? 1.0 + pulse * 0.28 : 0.001;
    const nextStarS = damp(this.starGroup.scale.x, targetStarScale, 5.5, dt);
    this.starGroup.scale.setScalar(nextStarS);
    this.starMesh.rotation.y += dt * 0.85;
    this.starHalo.lookAt(camera.position);
    this.starHaloMat.uniforms.uTime.value = elapsedTime;
    this.starHaloMat.uniforms.uPulse.value = pulse;

    // Update every instanced batch in a single tight allocation-free pass
    for (const batch of this.batches) {
      const { offset, count, meshes, kindId } = batch;
      for (let localIdx = 0; localIdx < count; localIdx++) {
        const i = offset + localIdx;
        const i3 = i * 3;

        // 1. Target position selection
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

        // Smooth position interpolation
        const px = this.curPos[i3] + (tx - this.curPos[i3]) * moveAlpha;
        const py = this.curPos[i3 + 1] + (ty - this.curPos[i3 + 1]) * moveAlpha;
        const pz = this.curPos[i3 + 2] + (tz - this.curPos[i3 + 2]) * moveAlpha;
        this.curPos[i3] = px;
        this.curPos[i3 + 1] = py;
        this.curPos[i3 + 2] = pz;

        // 2. Rotation dynamics
        if (isScatter) {
          this.rot[i3] += this.spin[i3] * dt;
          this.rot[i3 + 1] += this.spin[i3 + 1] * dt;
          this.rot[i3 + 2] += this.spin[i3 + 2] * dt;
        } else if (isTextMode) {
          this.rot[i3] += (0 - this.rot[i3]) * rotReturnAlpha;
          this.rot[i3 + 1] += dt * 0.7;
          this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
        } else {
          // TREE mode: pine cones tilt subtly outward; ornaments gently twinkle-rotate
          if (kindId === 0) {
            this.rot[i3] += (0.28 - this.rot[i3]) * rotReturnAlpha;
            this.rot[i3 + 1] += dt * 0.15;
            this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
          } else {
            this.rot[i3] += (0 - this.rot[i3]) * rotReturnAlpha;
            this.rot[i3 + 1] += dt * 0.45;
            this.rot[i3 + 2] += (0 - this.rot[i3 + 2]) * rotReturnAlpha;
          }
        }

        // 3. Scale dynamics (music pulse + clean readability in text mode)
        let targetS = this.baseScale[i];
        if (isTextMode) {
          // Hide bulky foliage slightly and let golden baubles/crystals shine as crisp sculpted text
          targetS = kindId === 0 ? this.baseScale[i] * 0.42 : this.baseScale[i] * 0.78;
        } else if (mode === 'FOCUS') {
          targetS = this.baseScale[i] * 0.75;
        } else if (pulse > 0.04) {
          const wave = 0.75 + 0.25 * Math.sin(elapsedTime * 5.0 + this.phase[i]);
          if (kindId === 1 || kindId === 3) {
            targetS *= 1 + pulse * wave;
          } else if (kindId === 2 || kindId === 4) {
            targetS *= 1 + pulse * 0.65 * wave;
          }
        }

        const nextS = this.curScale[i] + (targetS - this.curScale[i]) * scaleAlpha;
        this.curScale[i] = nextS;

        // 4. Compose Matrix4 directly (no allocations!)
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
