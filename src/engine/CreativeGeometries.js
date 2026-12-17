/**
 * Procedural 3D Creative Geometries (Zero External GLB Downloads!)
 * - Cosmic Orrery:     3D Beveled Crescent Moon, Tilted Saturn Ring, Dual Brass Astrolabe Gyro
 * - French Patisserie: Double-Shell French Macaron, Puffy Gingerbread Cookie Star, Fluted Meringue Drop
 * - Poetic Origami:    Sculpted Folded Paper Crane, Hexagonal Sky Wish Lantern, Puffy Lucky Paper Star
 */

import * as THREE from 'three';

/**
 * Merge multiple non-indexed or indexed BufferGeometries with matching vertex attributes
 * (`position` + `normal`) so multi-part props render in a SINGLE InstancedMesh draw call!
 */
function mergeSimpleGeometries(geometries) {
  const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    if (!g.attributes.normal) g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of nonIndexed) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    positions.set(pos, offset);
    normals.set(norm, offset);
    offset += pos.length;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/* ==========================================================================
   WORLD 2: COSMIC ORRERY GEOMETRIES (星际天体星盘)
   ========================================================================== */

export function createCrescentMoonGeometry() {
  const shape = new THREE.Shape();
  const outerR = 0.48;
  const innerR = 0.39;
  const dx = 0.21;
  // Compute exact intersection angle between outer circle (0,0,outerR) and inner cutout (dx,0,innerR)
  const cosA = (outerR * outerR + dx * dx - innerR * innerR) / (2 * outerR * dx);
  const aOuter = Math.acos(THREE.MathUtils.clamp(cosA, -0.98, 0.98));

  const tipX = Math.cos(aOuter) * outerR;
  const tipY = Math.sin(aOuter) * outerR;
  const aInner = Math.atan2(tipY, tipX - dx);

  shape.absarc(0, 0, outerR, aOuter, Math.PI * 2 - aOuter, false);
  shape.absarc(dx, 0, innerR, -aInner, aInner, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 22,
  });
  geo.center();
  return geo;
}

export function createSaturnRingGeometry() {
  const geo = new THREE.RingGeometry(0.45, 0.78, 32, 1);
  geo.rotateX(Math.PI * 0.38);
  geo.rotateZ(0.24);
  return geo;
}

export function createAstrolabeGyroGeometry() {
  const ringA = new THREE.TorusGeometry(0.44, 0.036, 8, 28);
  const ringB = new THREE.TorusGeometry(0.37, 0.032, 8, 28);
  ringB.rotateX(Math.PI * 0.5);
  ringB.rotateY(Math.PI * 0.22);
  return mergeSimpleGeometries([ringA, ringB]);
}

export function createMeteoriteCrystalGeometry() {
  const geo = new THREE.OctahedronGeometry(0.34, 0);
  geo.scale(0.82, 1.65, 0.82);
  return geo;
}

/* ==========================================================================
   WORLD 3: FRENCH PATISSERIE GEOMETRIES (法式甜品马卡龙塔)
   ========================================================================== */

export function createMacaronShellsGeometry() {
  // Top domed almond meringue shell + ruffled pied (foot)
  const topDome = new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  topDome.scale(1, 0.45, 1);
  topDome.translate(0, 0.075, 0);

  const topFoot = new THREE.CylinderGeometry(0.435, 0.435, 0.045, 18);
  topFoot.translate(0, 0.065, 0);

  // Bottom domed almond meringue shell + ruffled pied
  const botDome = new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  botDome.scale(1, 0.45, 1);
  botDome.translate(0, -0.075, 0);

  const botFoot = new THREE.CylinderGeometry(0.435, 0.435, 0.045, 18);
  botFoot.translate(0, -0.065, 0);

  return mergeSimpleGeometries([topDome, topFoot, botDome, botFoot]);
}

export function createMacaronCreamGeometry() {
  return new THREE.CylinderGeometry(0.395, 0.395, 0.11, 20);
}

export function createGingerbreadStarGeometry() {
  const shape = new THREE.Shape();
  const points = 5;
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2 + Math.PI / 2;
    // Smooth sinusoidal 5-lobed rounded cookie silhouette
    const r = 0.36 + 0.14 * Math.cos(theta * points);
    const x = Math.cos(theta) * r;
    const y = Math.sin(theta) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function createProfiteroleGeometry() {
  const puff = new THREE.SphereGeometry(0.38, 16, 12);
  puff.scale(1.04, 0.84, 1.04);
  return puff;
}

export function createMeringueDropGeometry() {
  // Fluted pastry-bag meringue kiss
  const pts = [
    new THREE.Vector2(0.001, -0.26),
    new THREE.Vector2(0.32, -0.24),
    new THREE.Vector2(0.34, -0.08),
    new THREE.Vector2(0.22, 0.12),
    new THREE.Vector2(0.07, 0.32),
    new THREE.Vector2(0.001, 0.44),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  return geo;
}

/* ==========================================================================
   WORLD 4: ORIGAMI CRANES & SKY LANTERNS GEOMETRIES (折纸飞鸟与许愿灯)
   ========================================================================== */

export function createOrigamiCraneGeometry() {
  // Crisp faceted low-poly folded paper bird (wings, body diamond, rising neck/beak & tail)
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(...a, ...b, ...c);
  };

  const belly = [0, -0.08, 0];
  const backPeak = [0, 0.13, 0.02];
  const chest = [0, 0.02, 0.32];
  const tailBase = [0, 0.02, -0.32];

  // Swept graceful wings
  const wingL = [-0.74, 0.28, -0.06];
  const wingLeadL = [-0.24, 0.05, 0.18];
  const wingTrailL = [-0.22, 0.05, -0.16];

  const wingR = [0.74, 0.28, -0.06];
  const wingLeadR = [0.24, 0.05, 0.18];
  const wingTrailR = [0.22, 0.05, -0.16];

  // Slender folded neck, head & tailspire
  const headCrest = [0, 0.38, 0.46];
  const beakTip = [0, 0.29, 0.64];
  const tailTip = [0, 0.42, -0.54];

  // Central folded body facets
  pushTri(backPeak, wingLeadL, chest);
  pushTri(backPeak, chest, wingLeadR);
  pushTri(backPeak, tailBase, wingTrailL);
  pushTri(backPeak, wingTrailR, tailBase);
  pushTri(backPeak, wingTrailL, wingLeadL);
  pushTri(backPeak, wingLeadR, wingTrailR);

  pushTri(belly, chest, wingLeadL);
  pushTri(belly, wingLeadR, chest);
  pushTri(belly, wingTrailL, tailBase);
  pushTri(belly, tailBase, wingTrailR);

  // Left & Right Paper Wings
  pushTri(wingLeadL, wingTrailL, wingL);
  pushTri(wingLeadR, wingR, wingTrailR);

  // Folded Neck + Beak
  pushTri(chest, wingLeadL, headCrest);
  pushTri(chest, headCrest, wingLeadR);
  pushTri(headCrest, [-0.04, 0.32, 0.44], beakTip);
  pushTri(headCrest, beakTip, [0.04, 0.32, 0.44]);

  // Folded Tail Spire
  pushTri(tailBase, tailTip, wingTrailL);
  pushTri(tailBase, wingTrailR, tailTip);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createSkyLanternGeometry() {
  // Traditional tapered 6-sided Kongming floating paper wish lantern
  const geo = new THREE.CylinderGeometry(0.34, 0.22, 0.62, 6, 1, false);
  return geo;
}

export function createLuckyPaperStarGeometry() {
  // Puffy pinched 5-point folded origami lucky star
  const shape = new THREE.Shape();
  const spikes = 5;
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i * Math.PI) / spikes + Math.PI / 2;
    const r = i % 2 === 0 ? 0.36 : 0.23;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function createStainedGlassDiamondGeometry() {
  const geo = new THREE.OctahedronGeometry(0.38, 0);
  geo.scale(0.85, 1.35, 0.22);
  return geo;
}
