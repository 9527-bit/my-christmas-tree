/**
 * WebGL2 GPU Ping-Pong FBO Fluid Spring & Force-Field Simulator
 *
 * Keeps all 26,000 particle positions & 3D velocities resident on the GPU (`RGBA32F` RenderTargets):
 * - Elastic spring attraction toward morphing home target (7-Tier Tree / 3-Arm Spiral Galaxy / 3D Text)
 * - 3D Pointer / Touch / AI Palm Ray-Cylinder Fluid Wake (radial push + vortex curl + velocity drag!)
 * - Expanding 3D Spherical Shockwave Ring on click / light-up / unwrap
 * - Outputs live `posTex` (`xyz` = position, `w` = local field disturbance energy) and
 *   `velTex` (`xyz` = 3D velocity for screen-space comet tail stretching!)
 * - Gracefully detects `EXT_color_buffer_float` and falls back cleanly if unavailable.
 */

import * as THREE from 'three';

const TEX_WIDTH = 256;

export class ParticleForceField {
  static isSupported(renderer) {
    if (!renderer?.capabilities?.isWebGL2) return false;
    const gl = renderer.getContext();
    return Boolean(gl && gl.getExtension('EXT_color_buffer_float'));
  }

  constructor(renderer, count, initialTreePos, scatterPos) {
    this.renderer = renderer;
    this.count = count;
    this.texW = TEX_WIDTH;
    this.texH = Math.ceil(count / TEX_WIDTH);
    const totalSlots = this.texW * this.texH;

    // Static home-target textures uploaded once (Text target updated only when text changes)
    const treeData = new Float32Array(totalSlots * 4);
    const scatterData = new Float32Array(totalSlots * 4);
    const textData = new Float32Array(totalSlots * 4);
    const initVelData = new Float32Array(totalSlots * 4);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const seed = ((i * 2654435761) >>> 0) / 4294967296;

      treeData[i4] = initialTreePos[i3];
      treeData[i4 + 1] = initialTreePos[i3 + 1];
      treeData[i4 + 2] = initialTreePos[i3 + 2];
      treeData[i4 + 3] = seed;

      scatterData[i4] = scatterPos[i3];
      scatterData[i4 + 1] = scatterPos[i3 + 1];
      scatterData[i4 + 2] = scatterPos[i3 + 2];
      scatterData[i4 + 3] = seed;

      textData[i4] = scatterPos[i3];
      textData[i4 + 1] = scatterPos[i3 + 1];
      textData[i4 + 2] = scatterPos[i3 + 2];
      textData[i4 + 3] = seed;
    }

    this.treeTex = this.#makeDataTex(treeData);
    this.scatterTex = this.#makeDataTex(scatterData);
    this.textTex = this.#makeDataTex(textData);
    this.textBuf = textData;

    const rtOpts = {
      type: THREE.FloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    };

    this.posA = new THREE.WebGLRenderTarget(this.texW, this.texH, rtOpts);
    this.posB = new THREE.WebGLRenderTarget(this.texW, this.texH, rtOpts);
    this.velA = new THREE.WebGLRenderTarget(this.texW, this.texH, rtOpts);
    this.velB = new THREE.WebGLRenderTarget(this.texW, this.texH, rtOpts);
    this.readFromA = true;

    this.simScene = new THREE.Scene();
    this.simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.simMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTreeTex: { value: this.treeTex },
        uScatterTex: { value: this.scatterTex },
        uTextTex: { value: this.textTex },
        uPosTex: { value: this.treeTex },
        uVelTex: { value: this.#makeDataTex(initVelData) },
        uWeightTree: { value: 1.0 },
        uWeightScatter: { value: 0.0 },
        uWeightText: { value: 0.0 },
        uDt: { value: 0.016 },
        uTime: { value: 0.0 },
        uAudio: { value: 0.0 },
        uSwirlImpulse: { value: 0.0 },
        uRayOrigin: { value: new THREE.Vector3(0, 0, 999) },
        uRayDir: { value: new THREE.Vector3(0, 0, -1) },
        uPointerVel: { value: new THREE.Vector3(0, 0, 0) },
        uPointerActive: { value: 0.0 },
        uPulseOrigin: { value: new THREE.Vector3(0, 0, 0) },
        uPulseAge: { value: 99.0 },
        uWriteVel: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;

        uniform sampler2D uTreeTex;
        uniform sampler2D uScatterTex;
        uniform sampler2D uTextTex;
        uniform sampler2D uPosTex;
        uniform sampler2D uVelTex;

        uniform float uWeightTree;
        uniform float uWeightScatter;
        uniform float uWeightText;
        uniform float uDt;
        uniform float uTime;
        uniform float uAudio;
        uniform float uSwirlImpulse;

        uniform vec3 uRayOrigin;
        uniform vec3 uRayDir;
        uniform vec3 uPointerVel;
        uniform float uPointerActive;

        uniform vec3 uPulseOrigin;
        uniform float uPulseAge;
        uniform float uWriteVel;

        // Lightweight divergence-free 3D sinusoidal curl field for silky organic flow
        vec3 curlFlow(vec3 p, float t) {
          float s = 0.22;
          vec3 q = p * s + vec3(t * 0.28, -t * 0.34, t * 0.22);
          float cx = sin(q.y * 1.7 + cos(q.z * 1.5)) - cos(q.z * 1.6 + sin(q.y * 1.3));
          float cy = sin(q.z * 1.7 + cos(q.x * 1.5)) - cos(q.x * 1.6 + sin(q.z * 1.3));
          float cz = sin(q.x * 1.7 + cos(q.y * 1.5)) - cos(q.y * 1.6 + sin(q.x * 1.3));
          return vec3(cx, cy * 0.75, cz);
        }

        void main() {
          ivec2 coord = ivec2(gl_FragCoord.xy);
          vec4 treeHome = texelFetch(uTreeTex, coord, 0);
          vec3 scatterHome = texelFetch(uScatterTex, coord, 0).xyz;
          vec3 textHome = texelFetch(uTextTex, coord, 0).xyz;
          float seed = treeHome.w;

          // Differential rotation on the 3-arm spiral galaxy when scattered!
          float galR = length(scatterHome.xz);
          float galSpin = uTime * (0.28 / (1.0 + galR * 0.085));
          float gCs = cos(galSpin);
          float gSn = sin(galSpin);
          // Tilt the 3-arm spiral galaxy 26 degrees toward camera so all 3 spiral arms are dramatically visible
          vec3 spunGal = vec3(
            scatterHome.x * gCs - scatterHome.z * gSn,
            scatterHome.y,
            scatterHome.x * gSn + scatterHome.z * gCs
          );
          float tilt = 0.46;
          float tCs = cos(tilt);
          float tSn = sin(tilt);
          vec3 tiltedGalaxy = vec3(
            spunGal.x,
            spunGal.y * tCs - spunGal.z * tSn + 1.2,
            spunGal.y * tSn + spunGal.z * tCs
          );

          vec3 target = treeHome.xyz * uWeightTree + tiltedGalaxy * uWeightScatter + textHome * uWeightText;

          vec4 prevPosSample = texelFetch(uPosTex, coord, 0);
          vec3 p = prevPosSample.xyz;
          float fieldGlow = prevPosSample.w * exp(-3.4 * uDt);
          vec3 v = texelFetch(uVelTex, coord, 0).xyz;

          // 1) Snappy yet fluid spring force toward home target
          float springK = mix(11.5, 16.0, uWeightText) * (0.85 + seed * 0.35);
          v += (target - p) * springK * uDt;

          // 2) Subtle living curl-noise shimmer + audio breath
          float curlAmp = mix(0.85, 2.2, uWeightScatter) * (1.0 + uAudio * 0.8) * (1.0 - uWeightText * 0.7);
          v += curlFlow(p, uTime + seed * 3.1) * curlAmp * uDt;

          // 3) Mode-transition helical vortex swirl impulse
          if (uSwirlImpulse > 0.01) {
            vec3 tangent = normalize(vec3(-p.z, 0.28, p.x) + vec3(0.0001));
            v += tangent * uSwirlImpulse * (14.0 + seed * 6.0) * uDt;
          }

          // 4) Interactive 3D Pointer / Finger / Palm Ray Fluid Wake!
          if (uPointerActive > 0.01) {
            vec3 toP = p - uRayOrigin;
            float proj = dot(toP, uRayDir);
            vec3 closest = uRayOrigin + uRayDir * proj;
            vec3 radial = p - closest;
            float dist = length(radial);
            float reach = 4.8 + seed * 1.4;
            if (dist < reach) {
              float falloff = pow(1.0 - dist / reach, 1.75) * uPointerActive;
              vec3 radDir = normalize(radial + vec3(0.0001));
              vec3 swirlDir = normalize(cross(uRayDir, radDir) + vec3(0.0001));
              // Radial ripple push + fluid curl vortex + pointer drag wake
              v += (radDir * 24.0 + swirlDir * 19.0 + uPointerVel * 0.55) * falloff * uDt;
              fieldGlow = max(fieldGlow, falloff);
            }
          }

          // 5) Expanding 3D Spherical Shockwave Ring (click / light-up / unwrap)
          if (uPulseAge >= 0.0 && uPulseAge < 2.2) {
            vec3 dVec = p - uPulseOrigin;
            float dLen = length(dVec);
            float waveR = uPulseAge * 15.5;
            float ringBand = 1.0 - smoothstep(0.0, 2.4, abs(dLen - waveR));
            float decay = 1.0 - uPulseAge / 2.2;
            v += normalize(dVec + vec3(0.0001)) * ringBand * decay * 32.0 * uDt;
            fieldGlow = max(fieldGlow, ringBand * decay * 0.95);
          }

          // Smooth viscous damping
          v *= exp(-4.1 * uDt);
          p += v * uDt;

          gl_FragColor = uWriteVel < 0.5 ? vec4(p, clamp(fieldGlow, 0.0, 1.0)) : vec4(v, 0.0);
        }
      `,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.simMat);
    quad.frustumCulled = false;
    this.simScene.add(quad);

    // Seed initial position & zero velocity into both ping-pong pairs
    this.#seedInitialState();
  }

  #makeDataTex(float32Data) {
    const tex = new THREE.DataTexture(
      float32Data,
      this.texW,
      this.texH,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  #seedInitialState() {
    const prevTarget = this.renderer.getRenderTarget();
    this.simMat.uniforms.uDt.value = 0.0;

    this.simMat.uniforms.uWriteVel.value = 0.0;
    this.renderer.setRenderTarget(this.posA);
    this.renderer.render(this.simScene, this.simCam);
    this.renderer.setRenderTarget(this.posB);
    this.renderer.render(this.simScene, this.simCam);

    this.simMat.uniforms.uWriteVel.value = 1.0;
    this.renderer.setRenderTarget(this.velA);
    this.renderer.render(this.simScene, this.simCam);
    this.renderer.setRenderTarget(this.velB);
    this.renderer.render(this.simScene, this.simCam);

    this.renderer.setRenderTarget(prevTarget);
  }

  updateTextTargets(flatTextFloat32) {
    if (!flatTextFloat32) return;
    const maxCount = Math.min(this.count, Math.floor(flatTextFloat32.length / 3));
    for (let i = 0; i < maxCount; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      this.textBuf[i4] = flatTextFloat32[i3];
      this.textBuf[i4 + 1] = flatTextFloat32[i3 + 1];
      this.textBuf[i4 + 2] = flatTextFloat32[i3 + 2];
    }
    this.textTex.needsUpdate = true;
  }

  step({
    dt,
    elapsedTime,
    wTree,
    wScatter,
    wText,
    audio,
    swirlImpulse,
    rayOrigin,
    rayDir,
    pointerVel,
    pointerActive,
    pulseOrigin,
    pulseAge,
  }) {
    const readPos = this.readFromA ? this.posA.texture : this.posB.texture;
    const readVel = this.readFromA ? this.velA.texture : this.velB.texture;
    const writePos = this.readFromA ? this.posB : this.posA;
    const writeVel = this.readFromA ? this.velB : this.velA;

    const u = this.simMat.uniforms;
    u.uPosTex.value = readPos;
    u.uVelTex.value = readVel;
    u.uDt.value = Math.min(dt, 0.033);
    u.uTime.value = elapsedTime;
    u.uWeightTree.value = wTree;
    u.uWeightScatter.value = wScatter;
    u.uWeightText.value = wText;
    u.uAudio.value = audio;
    u.uSwirlImpulse.value = swirlImpulse;

    if (rayOrigin) u.uRayOrigin.value.copy(rayOrigin);
    if (rayDir) u.uRayDir.value.copy(rayDir);
    if (pointerVel) u.uPointerVel.value.copy(pointerVel);
    u.uPointerActive.value = pointerActive;

    if (pulseOrigin) u.uPulseOrigin.value.copy(pulseOrigin);
    u.uPulseAge.value = pulseAge;

    const prevTarget = this.renderer.getRenderTarget();

    // Pass 1: Write updated 3D velocity
    u.uWriteVel.value = 1.0;
    this.renderer.setRenderTarget(writeVel);
    this.renderer.render(this.simScene, this.simCam);

    // Pass 2: Feed newly updated velocity to integrate position cleanly (semi-implicit Euler!)
    u.uVelTex.value = writeVel.texture;
    u.uWriteVel.value = 0.0;
    this.renderer.setRenderTarget(writePos);
    this.renderer.render(this.simScene, this.simCam);

    this.renderer.setRenderTarget(prevTarget);
    this.readFromA = !this.readFromA;
  }

  get currentPosTexture() {
    return this.readFromA ? this.posA.texture : this.posB.texture;
  }

  get currentVelTexture() {
    return this.readFromA ? this.velA.texture : this.velB.texture;
  }

  dispose() {
    this.posA.dispose();
    this.posB.dispose();
    this.velA.dispose();
    this.velB.dispose();
    this.treeTex.dispose();
    this.scatterTex.dispose();
    this.textTex.dispose();
    this.simMat.dispose();
  }
}
