/**
 * Grand Luxury Tree 4.1 — Pure Luminous Particle Edition
 * Exclusively dedicated to a high-visibility, multi-layered GPU Particle Christmas Tree:
 * - 10,000 Core Nebula Particles (braided double-helix streams + 16 star-scallop bough waves + rising fireflies)
 * - 420 Large Hero Diamond Star-Sparks (prominent jewel beacons in Tree, Scatter Galaxy & 3D Text modes)
 * - 2,600 Ambient Stardust Particles + 1,400 Gentle Snowflakes (14,420 total GPU particles)
 * - Live dual color pickers, prismatic rainbow aurora flow & particle size control
 */

export const PARTICLE_COLOR_PRESETS = [
  { id: 'nordic-emerald-gold', label: '松翠流金', colorA: '#ffd97d', colorB: '#12b886', rainbow: false },
  { id: 'cyber-aurora', label: '极光青紫', colorA: '#38f9d7', colorB: '#9d4edd', rainbow: false },
  { id: 'champagne-gold', label: '琥珀暖金', colorA: '#fff3b0', colorB: '#e85d04', rainbow: false },
  { id: 'sakura-ice', label: '樱粉星蓝', colorA: '#ff75b5', colorB: '#3b82f6', rainbow: false },
  { id: 'crimson-velvet', label: '绯红鎏金', colorA: '#ffe599', colorB: '#e11d48', rainbow: false },
  { id: 'prism-rainbow', label: '幻彩极光流', colorA: '#64dfdf', colorB: '#ff6bcb', rainbow: true },
];

export const THEMES = {
  aurora: {
    id: 'aurora',
    label: '极光夜幕',
    bgTop: '#020814',
    bgMid: '#07192e',
    bgHorizon: '#0e3248',
    fog: 0x051324,
    auroraA: '#18c2b4',
    auroraB: '#6d4aff',
    gold: 0xdceeff,
    iceCore: '#0d3b4f',
    iceRim: '#7ee8fa',
    spotPrimary: 0xbde8ff,
    spotSecondary: 0x4df0d6,
    innerLight: 0x5cc8ff,
    uiAccent: '#7edbf0',
    uiAccentStrong: '#c5f4ff',
  },
  champagne: {
    id: 'champagne',
    label: '香槟星夜',
    bgTop: '#030712',
    bgMid: '#0b1829',
    bgHorizon: '#162d3d',
    fog: 0x060e1c,
    auroraA: '#1d4f6e',
    auroraB: '#8a5d1c',
    gold: 0xffd966,
    iceCore: '#1e3f5a',
    iceRim: '#ffd97d',
    spotPrimary: 0xffd27d,
    spotSecondary: 0x5d88ff,
    innerLight: 0xffa62b,
    uiAccent: '#e2bf65',
    uiAccentStrong: '#f7df94',
  },
  crimson: {
    id: 'crimson',
    label: '绯红暮光',
    bgTop: '#0e0409',
    bgMid: '#210914',
    bgHorizon: '#381222',
    fog: 0x15060c,
    auroraA: '#9d174d',
    auroraB: '#d97706',
    gold: 0xf7cfa0,
    iceCore: '#2e0e1b',
    iceRim: '#f4a28c',
    spotPrimary: 0xffd6b8,
    spotSecondary: 0xf472b6,
    innerLight: 0xff8566,
    uiAccent: '#f2a68d',
    uiAccentStrong: '#ffd7c2',
  },
  emerald: {
    id: 'emerald',
    label: '翡翠深林',
    bgTop: '#020c09',
    bgMid: '#072019',
    bgHorizon: '#0f382b',
    fog: 0x051710,
    auroraA: '#10b981',
    auroraB: '#d9a441',
    gold: 0xf0c85a,
    iceCore: '#0b3824',
    iceRim: '#74e39a',
    spotPrimary: 0xffe28a,
    spotSecondary: 0x35d497,
    innerLight: 0x74e39a,
    uiAccent: '#d6be6b',
    uiAccentStrong: '#a7f3d0',
  },
};

export const PARTICLE_STAGE_PROFILE = {
  lighting: {
    exposure: 0.96,
    ambient: 0.24,
    hemi: 0.32,
    fill: 0.24,
    innerIntensity: 2.1,
    innerDistance: 25,
    spotPrimaryIntensity: 340,
    spotPrimaryPos: [24, 38, 32],
    spotPrimaryAngle: 0.56,
    spotPrimaryPenumbra: 0.7,
    spotSecondaryIntensity: 190,
    spotSecondaryPos: [-26, 22, -26],
    bloomStrength: 0.23,
    bloomThreshold: 0.91,
    bloomRadius: 0.36,
    audioBloomGain: 0.2,
    audioInnerGain: 1.4,
    vignette: 0.36,
  },
  materials: {
    frameEnv: 0.65,
  },
  shaders: {
    ribbonGlow: 1.0,
    dustTreeOpacity: 0.62,
    dustBrightness: 1.12,
    snowDensity: 0.62,
    snowOpacity: 0.4,
    skyAuroraStrength: 0.18,
    skyBrightness: 0.9,
    audioReactivity: 0.85,
  },
};

export const CONFIG = {
  tree: {
    height: 24,
    radius: 8.8,
    yOffset: -2.1,
  },
  counts: {
    nebulaCore: 26000, // 7-tier sculpted canopy + tier rim halos + 5 spiral comet streams + 96 jewel orb clusters + 5-point star
    heroSparks: 360,   // High-luminance multi-ray star flares accenting tier tips & spiral galaxy arms
    dust: 2400,        // Ambient deep-space micro-stardust
    snow: 1400,        // Gentle winter snowfall
  },
  camera: {
    fov: 42,
    desktopZ: 53.5,
    portraitZ: 72,
    minZ: 22,
    maxZ: 92,
  },
  defaults: {
    theme: 'aurora',
    particleScale: 1.0,
    bloomStrength: 0.23,
    autoSpinSpeed: 0.22,
    snowDensity: 0.6,
    ribbonGlow: 1.0,
    audioReactivity: 0.85,
    customText: '2026',
    particleColorA: '#ffd97d',
    particleColorB: '#12b886',
    particleRainbow: false,
  },
  audio: {
    defaultTrack: './bgm.mp3?v=4.1',
    defaultMode: 'bgm', // 'bgm' (Remastered 喜帖街) | 'crystal' (Lossless Crystal Celesta) | 'custom'
    defaultVolume: 0.65,
  },
  mediapipe: {
    wasmDir: './assets/vendor/mediapipe/wasm',
    modelPath: './assets/models/hand_landmarker.task',
  },
  preloadImages: [
    { url: './assets/photos/default-1.jpg', caption: 'Christmas Eve' },
    { url: './assets/photos/default-2.jpg', caption: 'Winter Starlight' },
    { url: './assets/photos/default-3.jpg', caption: 'Warm Wishes 2026' },
  ],
};

export function createInitialState() {
  return {
    mode: 'TREE', // TREE | SCATTER | FOCUS | NUM_1 | NUM_2 | NUM_3 | TEXT
    customText: CONFIG.defaults.customText,
    theme: CONFIG.defaults.theme,
    audioMode: CONFIG.audio.defaultMode,
    particleColors: {
      colorA: CONFIG.defaults.particleColorA,
      colorB: CONFIG.defaults.particleColorB,
      rainbow: CONFIG.defaults.particleRainbow,
    },
    focusIndex: -1,
    uiHidden: false,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    settings: {
      particleScale: CONFIG.defaults.particleScale,
      bloomStrength: CONFIG.defaults.bloomStrength,
      autoSpinSpeed: CONFIG.defaults.autoSpinSpeed,
      snowDensity: CONFIG.defaults.snowDensity,
      ribbonGlow: CONFIG.defaults.ribbonGlow,
      audioReactivity: CONFIG.defaults.audioReactivity,
    },
    rotation: {
      x: 0,
      y: 0,
      velX: 0,
      velY: 0,
    },
    tiltParallax: {
      x: 0,
      y: 0,
    },
    cameraZoomOffset: 0,
    pointer: {
      active: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
    },
    hand: {
      enabled: false,
      detected: false,
      x: 0,
      y: 0,
      label: 'Idle',
    },
    gift: {
      data: null,
      lightsCount: null,
    },
  };
}
