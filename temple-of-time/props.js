// temple-of-time/props.js — 16 Blender 4.5 .glb Hero Models, Foliage Sprite-Sheet UV Remapping,
// Exact Per-Vertex Contact AO Binding, Flickering Candle Flames, Verlet Hyrule Banners & 3,800+ Scree

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScreeScatterer, createSimulatedBanner } from '../engine/afterlight/scree-cloth.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { TEMPLE_LAYOUT, buildHeroPlacements, BANNER_PLACEMENTS } from './layout.js';

const MODELS_BASE = './assets/temple-v2/models';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Foliage Sprite-Sheet UV Remapping (3x2 Ivy Atlas / 2x2 Courtyard Tree Atlas)
// Finds each connected leaf-card mesh component via Union-Find and maps its [0..1]
// UVs into a deterministic sprite cell (col, row), flipping V for flipY=false!
// ============================================================================
function remapFoliageCardUVs(geometry, cols, rows, seed = 42) {
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !uvAttr) return;

  const vertCount = posAttr.count;
  const idx = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((idx ? idx.length : vertCount) / 3);

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3]     : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    unite(i0, i1);
    unite(i1, i2);
  }

  const rng = mulberry32(seed);
  const compCell = new Map();
  const totalCells = cols * rows;
  const newUv = new Float32Array(vertCount * 2);
  const srcUv = uvAttr.array;

  for (let i = 0; i < vertCount; i++) {
    const root = find(i);
    let cell = compCell.get(root);
    if (cell === undefined) {
      cell = Math.floor(rng() * totalCells);
      compCell.set(root, cell);
    }
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    const u = Math.min(0.985, Math.max(0.015, srcUv[i * 2]));
    // Card v=1 is stem/top, v=0 is leaf tip; with flipY=false image top is v'=0 -> invert v!
    const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
    newUv[i * 2]     = (c + u) / cols;
    newUv[i * 2 + 1] = (r + v) / rows;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
}

// Extract connected wick centroids from a candle_wick mesh so flame glows sit millimeter-perfect!
function extractWickCentroids(geometry) {
  const posAttr = geometry?.attributes?.position;
  if (!posAttr) return [];
  const vertCount = posAttr.count;
  const idx = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((idx ? idx.length : vertCount) / 3);

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3]     : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const r0 = find(i0), r1 = find(i1), r2 = find(i2);
    parent[r1] = r0; parent[r2] = r0;
  }

  const acc = new Map();
  for (let i = 0; i < vertCount; i++) {
    const r = find(i);
    let rec = acc.get(r);
    if (!rec) { rec = { sx: 0, sy: 0, sz: 0, maxY: -Infinity, n: 0 }; acc.set(r, rec); }
    const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
    rec.sx += x; rec.sy += y; rec.sz += z;
    if (y > rec.maxY) rec.maxY = y;
    rec.n++;
  }

  const out = [];
  for (const rec of acc.values()) {
    out.push(new THREE.Vector3(rec.sx / rec.n, rec.maxY + 0.035, rec.sz / rec.n));
  }
  return out;
}

// Refined tapered organic candle flame sprite texture (blue-violet oxygen base, slender incandescent tongue, soft amber halo)
function createCandleFlameTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Subtle soft outer warm-amber atmospheric halo (restrained so flames never look like fat blobs)
  const halo = ctx.createRadialGradient(64, 78, 2, 64, 72, 46);
  halo.addColorStop(0.0, 'rgba(255, 212, 128, 0.52)');
  halo.addColorStop(0.32, 'rgba(255, 148, 52, 0.24)');
  halo.addColorStop(0.72, 'rgba(220, 86, 18, 0.06)');
  halo.addColorStop(1.0, 'rgba(180, 50, 5, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Slender sculpted teardrop outer orange-gold tongue tapering sharply to a fine wisp tip
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(64, 20);
  ctx.bezierCurveTo(73, 46, 80, 74, 75, 92);
  ctx.quadraticCurveTo(64, 102, 53, 92);
  ctx.bezierCurveTo(48, 74, 55, 46, 64, 20);
  ctx.closePath();
  const outerG = ctx.createLinearGradient(64, 20, 64, 98);
  outerG.addColorStop(0.0, 'rgba(255, 132, 24, 0.0)');
  outerG.addColorStop(0.18, 'rgba(255, 162, 42, 0.78)');
  outerG.addColorStop(0.58, 'rgba(255, 220, 118, 0.95)');
  outerG.addColorStop(0.86, 'rgba(255, 198, 92, 0.72)');
  outerG.addColorStop(1.0, 'rgba(110, 140, 255, 0.16)');
  ctx.fillStyle = outerG;
  ctx.fill();

  // Razor-slender incandescent cream-white inner flame core
  ctx.beginPath();
  ctx.moveTo(64, 38);
  ctx.bezierCurveTo(70, 58, 72, 78, 69, 90);
  ctx.quadraticCurveTo(64, 95, 59, 90);
  ctx.bezierCurveTo(56, 78, 58, 58, 64, 38);
  ctx.closePath();
  const coreG = ctx.createLinearGradient(64, 38, 64, 93);
  coreG.addColorStop(0.0, 'rgba(255, 245, 200, 0.15)');
  coreG.addColorStop(0.32, 'rgba(255, 252, 232, 0.98)');
  coreG.addColorStop(0.82, 'rgba(255, 236, 175, 0.90)');
  coreG.addColorStop(1.0, 'rgba(95, 140, 255, 0.35)');
  ctx.fillStyle = coreG;
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Build a high-relief carved 3D faceted solid-gold Triforce crest (3 beveled pyramidal-ridge triangles!)
function buildBeveledTriforce(totalWidth, depth, mat, bevel = 0.008) {
  const grp = new THREE.Group();
  const s = totalWidth * 0.478; // Crisp carved groove separating the 3 sacred triangles
  const h = s * Math.sqrt(3) * 0.5;
  const fullH = totalWidth * Math.sqrt(3) * 0.5;

  const makeFacetedTri = (cx, cy) => {
    const triGrp = new THREE.Group();
    // Base stepped beveled gold plinth
    const sh = new THREE.Shape();
    sh.moveTo(cx, cy + h * 0.5);
    sh.lineTo(cx - s * 0.5, cy - h * 0.5);
    sh.lineTo(cx + s * 0.5, cy - h * 0.5);
    sh.closePath();
    const baseGeo = new THREE.ExtrudeGeometry(sh, {
      depth: depth * 0.55,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.78,
      bevelSegments: 2,
    });
    baseGeo.translate(0, 0, -depth * 0.275);
    const baseMesh = new THREE.Mesh(baseGeo, mat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    triGrp.add(baseMesh);

    // Sculpted 3-facet raised pyramidal gold relief cap catching sharp directional specular splits!
    const zBase = depth * 0.275 + bevel * 0.85;
    const zApex = zBase + depth * 0.52;
    const ax = cx, ay = cy + h * 0.44;
    const bx = cx - s * 0.44, by = cy - h * 0.44;
    const dx = cx + s * 0.44, dy = cy - h * 0.44;
    const ox = cx, oy = cy - h * 0.14; // True centroid of equilateral triangle
    const capPos = new Float32Array([
      ax, ay, zBase,  bx, by, zBase,  ox, oy, zApex,
      bx, by, zBase,  dx, dy, zBase,  ox, oy, zApex,
      dx, dy, zBase,  ax, ay, zBase,  ox, oy, zApex,
    ]);
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.BufferAttribute(capPos, 3));
    capGeo.computeVertexNormals();
    const capMesh = new THREE.Mesh(capGeo, mat);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    triGrp.add(capMesh);
    return triGrp;
  };

  // Top piece (Power), Bottom-Left (Wisdom), Bottom-Right (Courage)
  grp.add(makeFacetedTri(0, fullH * 0.25));
  grp.add(makeFacetedTri(-totalWidth * 0.25, -fullH * 0.25));
  grp.add(makeFacetedTri( totalWidth * 0.25, -fullH * 0.25));
  return grp;
}

// Build museum-grade faceted crystal Spiritual Stones in ornate burnished-gold reliquary settings!
function buildFacetedSpiritualStones(goldMat, antiqueBronzeMat) {
  const grp = new THREE.Group();
  grp.name = 'FacetedSpiritualStones';

  const makeGemMats = (hex, emissiveHex) => {
    const outer = new THREE.MeshPhysicalMaterial({
      color: hex,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: 0.28,
      roughness: 0.04,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      ior: 1.77,
      flatShading: true,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 3.4,
    });
    const inner = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: 2.35,
      roughness: 0.12,
      metalness: 0.1,
      flatShading: true,
    });
    return { outer, inner };
  };

  // Faceted hexagonal double-terminated crystal prism builder
  const makeCrystalGeo = (r, hTop, hBot, sides = 6) => {
    const pos = [];
    const midY = 0.0;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r;
      const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
      const rCrown = r * 0.56;
      const yCrown = hTop * 0.56;
      const cx0 = Math.cos(a0) * rCrown, cz0 = Math.sin(a0) * rCrown;
      const cx1 = Math.cos(a1) * rCrown, cz1 = Math.sin(a1) * rCrown;
      // Lower pavilion
      pos.push(0, -hBot, 0, x1, midY, z1, x0, midY, z0);
      // Girdle-to-crown bevel facet
      pos.push(x0, midY, z0, x1, midY, z1, cx1, yCrown, cz1);
      pos.push(x0, midY, z0, cx1, yCrown, cz1, cx0, yCrown, cz0);
      // Crown-to-apex sharp star facet
      pos.push(cx0, yCrown, cz0, cx1, yCrown, cz1, 0, hTop, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };

  const addCrystal = (parent, mats, geo, px, py, pz, rx, ry, rz, sc = 1.0) => {
    const outer = new THREE.Mesh(geo, mats.outer);
    outer.position.set(px, py, pz);
    outer.rotation.set(rx, ry, rz);
    outer.scale.setScalar(sc);
    outer.castShadow = true;
    parent.add(outer);

    const core = new THREE.Mesh(geo, mats.inner);
    core.position.set(px, py, pz);
    core.rotation.set(rx, ry, rz);
    core.scale.setScalar(sc * 0.52);
    parent.add(core);
  };

  const addSettingProngs = (parent, radius, yBase, height, count, mat) => {
    const prongGeo = new THREE.ConeGeometry(0.008, height, 5);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      const p = new THREE.Mesh(prongGeo, mat);
      p.position.set(Math.cos(a) * radius, yBase + height * 0.42, Math.sin(a) * radius);
      p.rotation.z = Math.cos(a) * 0.24;
      p.rotation.x = -Math.sin(a) * 0.24;
      parent.add(p);
    }
  };

  // 1. KOKIRI'S EMERALD (Left bowl [-1.14, 0.785, 0.82]) — Spiraling golden filigree & faceted emerald cluster
  {
    const emGrp = new THREE.Group();
    emGrp.position.set(-1.14, 0.782, 0.82);
    const emMats = makeGemMats(0x14e870, 0x0bc45c);
    const emGeo = makeCrystalGeo(0.056, 0.135, 0.048, 6);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.015, 8, 24), goldMat);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.position.y = 0.016;
    emGrp.add(bezel);
    const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.009, 8, 20, Math.PI * 1.45), antiqueBronzeMat);
    swirl.rotation.set(0.32, 0.4, 0.25);
    swirl.position.y = 0.045;
    emGrp.add(swirl);
    addSettingProngs(emGrp, 0.088, 0.015, 0.085, 6, goldMat);
    addCrystal(emGrp, emMats, emGeo,  0.000, 0.056,  0.000,  0.08, 0.22, -0.06, 1.05);
    addCrystal(emGrp, emMats, emGeo, -0.058, 0.036,  0.024,  0.22, 1.10,  0.46, 0.72);
    addCrystal(emGrp, emMats, emGeo,  0.054, 0.038, -0.022, -0.18, 2.25, -0.44, 0.74);
    const emSpark = new THREE.PointLight(0x22ff78, 1.45, 0.95, 2.0);
    emSpark.position.set(0, 0.15, 0.04);
    emGrp.add(emSpark);
    grp.add(emGrp);
  }

  // 2. GORON'S RUBY (Front bowl [0.00, 0.338, 1.52]) — Golden claw tripod & crimson triad of faceted rubies
  {
    const rbGrp = new THREE.Group();
    rbGrp.position.set(0.00, 0.338, 1.52);
    const rbMats = makeGemMats(0xf21836, 0xd80e28);
    const rbGeo = makeCrystalGeo(0.062, 0.125, 0.046, 8);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.016, 8, 24), goldMat);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.position.y = 0.016;
    rbGrp.add(bezel);
    addSettingProngs(rbGrp, 0.094, 0.016, 0.095, 6, goldMat);
    // Iconic triangular triad of bold faceted rubies
    addCrystal(rbGrp, rbMats, rbGeo,  0.000, 0.058, -0.032, -0.18, 0.35,  0.00, 0.98);
    addCrystal(rbGrp, rbMats, rbGeo, -0.056, 0.044,  0.038,  0.24, 1.05,  0.34, 0.84);
    addCrystal(rbGrp, rbMats, rbGeo,  0.056, 0.044,  0.038,  0.24, 2.10, -0.34, 0.84);
    const rbSpark = new THREE.PointLight(0xff2a44, 1.55, 0.95, 2.0);
    rbSpark.position.set(0, 0.15, 0.05);
    rbGrp.add(rbSpark);
    grp.add(rbGrp);
  }

  // 3. ZORA'S SAPPHIRE (Right bowl [1.14, 0.785, 0.82]) — Ornate crescent wave gold bezel & marquise sapphire triad
  {
    const spGrp = new THREE.Group();
    spGrp.position.set(1.14, 0.782, 0.82);
    const spMats = makeGemMats(0x1f82ff, 0x1464e8);
    const spGeo = makeCrystalGeo(0.054, 0.142, 0.048, 6);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.015, 8, 24), goldMat);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.position.y = 0.016;
    spGrp.add(bezel);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.010, 8, 22, Math.PI * 1.15), goldMat);
    crest.rotation.set(0.45, -0.35, -0.2);
    crest.position.set(0, 0.042, -0.02);
    spGrp.add(crest);
    addSettingProngs(spGrp, 0.088, 0.015, 0.088, 6, goldMat);
    addCrystal(spGrp, spMats, spGeo,  0.000, 0.062,  0.000,  0.06, 0.52,  0.04, 1.06);
    addCrystal(spGrp, spMats, spGeo, -0.058, 0.036,  0.026,  0.24, 1.45,  0.48, 0.74);
    addCrystal(spGrp, spMats, spGeo,  0.058, 0.036,  0.022,  0.20, 2.65, -0.48, 0.74);
    const spSpark = new THREE.PointLight(0x389aff, 1.55, 0.95, 2.0);
    spSpark.position.set(0, 0.15, 0.04);
    spGrp.add(spSpark);
    grp.add(spGrp);
  }

  return grp;
}

// Criss-cross forest-green Hylian diamond leather-wrap texture for the Master Sword hilt grip!
function createMasterSwordGripTexture() {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#145437';
  ctx.fillRect(0, 0, w, h);

  // Diagonal overlapping dark-emerald leather straps creating canonical diamond wrap pattern
  ctx.lineWidth = 10;
  for (let i = -h; i < w + h; i += 32) {
    ctx.strokeStyle = '#0b3220';
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h * 0.55, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - h * 0.55, h); ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#298a5b';
    ctx.beginPath(); ctx.moveTo(i + 5, 0); ctx.lineTo(i + 5 + h * 0.55, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i - 5, 0); ctx.lineTo(i - 5 - h * 0.55, h); ctx.stroke();
    ctx.lineWidth = 10;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// Museum-Grade Canonical Master Sword + Bold 3D Pedestal Triforce Crest!
// Mounted cleanly onto master_sword_pedestal.glb (replacing old upward U-horn sword primitives!)
function buildCanonicalMasterSwordAndTriforce(materials) {
  const root = new THREE.Group();
  root.name = 'CanonicalMasterSwordAndTriforce';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    metalness: 0.96,
    roughness: 0.09,
    emissive: new THREE.Color(0x182538),
    emissiveIntensity: 0.20,
    envMapIntensity: 2.35,
  });

  const wingBlueMat = new THREE.MeshStandardMaterial({
    color: 0x3644b8, // Iconic Ocarina / Wind Waker / BotW royal violet-indigo enameled steel!
    metalness: 0.78,
    roughness: 0.19,
    emissive: new THREE.Color(0x0d144a),
    emissiveIntensity: 0.34,
    envMapIntensity: 2.15,
  });

  const wingAccentMat = new THREE.MeshStandardMaterial({
    color: 0x4b5cd6, // Lighter metallic cobalt-indigo beveled inner wing rib catching cathedral light!
    metalness: 0.82,
    roughness: 0.16,
    emissive: new THREE.Color(0x121d5e),
    emissiveIntensity: 0.36,
    envMapIntensity: 2.35,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6c444,
    metalness: 0.96,
    roughness: 0.16,
    clearcoat: 0.35,
    clearcoatRoughness: 0.14,
    emissive: new THREE.Color(0x281602),
    emissiveIntensity: 0.05, // Deep burnished metallic gold bevel contrast instead of flat yellow!
    envMapIntensity: 3.15,
  });

  const antiqueBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x5c4628,
    metalness: 0.88,
    roughness: 0.34,
    envMapIntensity: 1.75,
  });

  const darkPlaqueMat = new THREE.MeshStandardMaterial({
    color: 0x0e0e12,
    roughness: 0.84,
    metalness: 0.18,
    envMapIntensity: 0.28,
  });

  const jewelMat = new THREE.MeshStandardMaterial({
    color: 0xffe478,
    metalness: 0.86,
    roughness: 0.10,
    emissive: new THREE.Color(0xb8760a),
    emissiveIntensity: 0.72,
    envMapIntensity: 2.5,
  });

  const gripTex = createMasterSwordGripTexture();
  const gripMat = new THREE.MeshStandardMaterial({
    map: gripTex,
    bumpMap: gripTex,
    bumpScale: 0.014,
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.08,
    envMapIntensity: 0.75,
  });

  // -------------------------------------------------------------------------
  // 1. BOLD 3D BEVELED GOLDEN TRIFORCE IN RECESSED BRONZE-FRAMED NICHE ON FRONT OCTAGONAL FACE!
  //    Stepped 14mm proud of pedestal panel relief molding so ZERO stone z-clipping occurs!
  // -------------------------------------------------------------------------
  const frontPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 0.026), darkPlaqueMat);
  frontPlaque.position.set(0.0, 0.745, 0.692);
  frontPlaque.castShadow = true;
  frontPlaque.receiveShadow = true;
  root.add(frontPlaque);

  // Sculpted 2-tier antique-bronze & gold recessed architectural bevel frame + 4 forged brass corner studs!
  const frameBars = [
    [0.50, 0.028, 0.044,  0.000, 0.944, 0.704, antiqueBronzeMat], // outer top cornice
    [0.50, 0.028, 0.044,  0.000, 0.546, 0.704, antiqueBronzeMat], // outer bottom sill
    [0.028, 0.426, 0.044, -0.236, 0.745, 0.704, antiqueBronzeMat], // outer left stile
    [0.028, 0.426, 0.044,  0.236, 0.745, 0.704, antiqueBronzeMat], // outer right stile
    [0.432, 0.011, 0.034,  0.000, 0.922, 0.709, goldMat], // inner burnished-gold lip
    [0.432, 0.011, 0.034,  0.000, 0.568, 0.709, goldMat],
    [0.011, 0.365, 0.034, -0.212, 0.745, 0.709, goldMat],
    [0.011, 0.365, 0.034,  0.212, 0.745, 0.709, goldMat],
  ];
  for (const [fw, fh, fd, fx, fy, fz, fmat] of frameBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), fmat);
    bar.position.set(fx, fy, fz);
    bar.castShadow = true;
    bar.receiveShadow = true;
    root.add(bar);
  }
  const studGeo = new THREE.OctahedronGeometry(0.014, 0);
  [[-0.236, 0.944], [0.236, 0.944], [-0.236, 0.546], [0.236, 0.546]].forEach(([sx, sy]) => {
    const stud = new THREE.Mesh(studGeo, goldMat);
    stud.position.set(sx, sy, 0.728);
    stud.scale.set(1.0, 1.0, 0.55);
    root.add(stud);
  });

  const frontTriforce = buildBeveledTriforce(0.39, 0.056, goldMat, 0.009);
  frontTriforce.position.set(0.0, 0.752, 0.718);
  root.add(frontTriforce);

  const rearTriforce = buildBeveledTriforce(0.36, 0.038, goldMat, 0.006);
  rearTriforce.position.set(0.0, 0.78, -0.668);
  rearTriforce.rotation.y = Math.PI;
  root.add(rearTriforce);

  // Mount faceted crystalline reliquary Spiritual Stones inside the 3 golden offering bowls!
  root.add(buildFacetedSpiritualStones(goldMat, antiqueBronzeMat));

  // Sculpted 2-tier recessed bronze-and-gold blade socket collar cradling the Master Sword in the stone altar!
  const socketPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.032, 0.165), antiqueBronzeMat);
  socketPlinth.position.set(0.0, 1.258, 0.0);
  socketPlinth.castShadow = true;
  socketPlinth.receiveShadow = true;
  root.add(socketPlinth);

  const socketCollar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.030, 0.115), goldMat);
  socketCollar.position.set(0.0, 1.278, 0.0);
  socketCollar.castShadow = true;
  socketCollar.receiveShadow = true;
  root.add(socketCollar);

  const socketSlot = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.014, 0.056), darkPlaqueMat);
  socketSlot.position.set(0.0, 1.288, 0.0);
  socketSlot.receiveShadow = true;
  root.add(socketSlot);

  // Three sculpted solid-gold offering bowls cradling Kokiri's Emerald, Goron's Ruby & Zora's Sapphire (zero floating gems!)
  const bowlProfile = [
    new THREE.Vector2(0.055, 0.000),
    new THREE.Vector2(0.145, 0.008),
    new THREE.Vector2(0.185, 0.036),
    new THREE.Vector2(0.215, 0.072),
    new THREE.Vector2(0.198, 0.078),
    new THREE.Vector2(0.150, 0.044),
    new THREE.Vector2(0.055, 0.028),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlProfile, 24);
  [
    [-1.14, 0.742, 0.82],
    [ 0.00, 0.298, 1.52], // Lowered & stepped forward cleanly below the Pedestal Triforce plaque!
    [ 1.14, 0.742, 0.82],
  ].forEach(([bx, by, bz]) => {
    const bowl = new THREE.Mesh(bowlGeo, goldMat);
    bowl.position.set(bx, by, bz);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    root.add(bowl);
  });

  // Wrap procedural sword cleanly in a named child group so Yogensia's ZBrush Master Sword GLB can swap in 1:1!
  const proceduralSwordGroup = new THREE.Group();
  proceduralSwordGroup.name = 'ProceduralMasterSwordFallback';
  root.add(proceduralSwordGroup);

  // -------------------------------------------------------------------------
  // 2. LONG HEXAGONAL DOUBLE-EDGED MIRROR-STEEL BLADE + FLARED RICASSO (y = 1.12..2.22)
  // -------------------------------------------------------------------------
  const stations = [
    [1.12, 0.056, 0.017],
    [1.38, 0.060, 0.018],
    [1.66, 0.064, 0.019],
    [1.86, 0.066, 0.020],
    // Iconic Master Sword flared triangular ricasso & twin crisp angular shoulder notches!
    [1.90, 0.088, 0.021],
    [1.95, 0.086, 0.022],
    [1.97, 0.064, 0.022],
    [2.02, 0.064, 0.023],
    [2.06, 0.094, 0.024],
    [2.15, 0.090, 0.025],
    [2.22, 0.070, 0.026],
  ];
  const ringPts = (y, hw, th) => [
    [ hw,        y,  0.0],
    [ hw * 0.40, y,  th * 0.72],
    [ 0.0,       y,  th * 1.18], // Crisp prominent central diamond spine catching specular split!
    [-hw * 0.40, y,  th * 0.72],
    [-hw,        y,  0.0],
    [-hw * 0.40, y, -th * 0.72],
    [ 0.0,       y, -th * 1.18],
    [ hw * 0.40, y, -th * 0.72],
  ];
  const bladePos = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const r0 = ringPts(...stations[i]);
    const r1 = ringPts(...stations[i + 1]);
    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      const a = r0[k], b = r0[kn], c = r1[kn], d = r1[k];
      // Flat-faceted triangles per bevel plane give razor-sharp cathedral specular glints!
      bladePos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
  bladeGeo.computeVertexNormals();
  const bladeMesh = new THREE.Mesh(bladeGeo, steelMat);
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;
  proceduralSwordGroup.add(bladeMesh);

  // Crisp Etched Golden Triforce clearly visible BELOW the crossguard on BOTH faces of the blade ricasso!
  const bladeTriF = buildBeveledTriforce(0.086, 0.006, goldMat, 0.002);
  bladeTriF.position.set(0.0, 2.09, 0.0275);
  proceduralSwordGroup.add(bladeTriF);
  const bladeTriB = buildBeveledTriforce(0.086, 0.006, goldMat, 0.002);
  bladeTriB.position.set(0.0, 2.09, -0.0275);
  bladeTriB.rotation.y = Math.PI;
  proceduralSwordGroup.add(bladeTriB);

  // -------------------------------------------------------------------------
  // 3. ICONIC CANONICAL MASTER SWORD SWEPT-WING CROSSGUARD (Ocarina / Wind Waker / BotW!)
  //    Slender, sleek angular royal violet-indigo Loftwing wings sweeping OUTWARD & UPWARD
  //    at a graceful ~22° angle with sharp lower feathered step & pointed V-shield hub!
  // -------------------------------------------------------------------------
  const wingShape = new THREE.Shape();
  wingShape.moveTo( 0.000, 2.410); // Center top hilt-collar arch
  wingShape.lineTo( 0.068, 2.385);
  wingShape.lineTo( 0.135, 2.338); // Sleek inner wing waist
  wingShape.lineTo( 0.255, 2.352); // Upper wing brow
  wingShape.lineTo( 0.355, 2.398); // Sweeping outward-upward wing crest
  wingShape.lineTo( 0.445, 2.478); // RAZOR-SHARP CANONICAL SWEPT-UP WINGTIP!
  wingShape.lineTo( 0.398, 2.355); // Sleek outer trailing edge
  wingShape.lineTo( 0.325, 2.292); // Mid outer feather edge
  wingShape.lineTo( 0.278, 2.295); // Subtle canonical inner feather step
  wingShape.lineTo( 0.242, 2.248); // Lower feather point
  wingShape.lineTo( 0.140, 2.238); // Sleek slender lower guard arm
  wingShape.lineTo( 0.072, 2.195); // Lower shield shoulder
  wingShape.lineTo( 0.000, 2.155); // Crisp central V-point hugging the blade ricasso!
  wingShape.lineTo(-0.072, 2.195);
  wingShape.lineTo(-0.140, 2.238);
  wingShape.lineTo(-0.242, 2.248);
  wingShape.lineTo(-0.278, 2.295);
  wingShape.lineTo(-0.325, 2.292);
  wingShape.lineTo(-0.398, 2.355);
  wingShape.lineTo(-0.445, 2.478); // Left canonical swept-up wingtip!
  wingShape.lineTo(-0.355, 2.398);
  wingShape.lineTo(-0.255, 2.352);
  wingShape.lineTo(-0.135, 2.338);
  wingShape.lineTo(-0.068, 2.385);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.011,
    bevelSegments: 2,
  });
  wingGeo.translate(0, 0, -0.019);
  const wingMesh = new THREE.Mesh(wingGeo, wingBlueMat);
  wingMesh.castShadow = true;
  wingMesh.receiveShadow = true;
  proceduralSwordGroup.add(wingMesh);

  // Sculpted Raised Inner Wing-Rib & Diamond Shield Relief (catches crisp two-tone cobalt highlights!)
  const ribShape = new THREE.Shape();
  ribShape.moveTo( 0.000, 2.392);
  ribShape.lineTo( 0.088, 2.335);
  ribShape.lineTo( 0.245, 2.326);
  ribShape.lineTo( 0.365, 2.395);
  ribShape.lineTo( 0.265, 2.298);
  ribShape.lineTo( 0.088, 2.235);
  ribShape.lineTo( 0.000, 2.185);
  ribShape.lineTo(-0.088, 2.235);
  ribShape.lineTo(-0.265, 2.298);
  ribShape.lineTo(-0.365, 2.395);
  ribShape.lineTo(-0.245, 2.326);
  ribShape.lineTo(-0.088, 2.335);
  ribShape.closePath();
  const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  ribGeo.translate(0, 0, -0.028);
  const ribMesh = new THREE.Mesh(ribGeo, wingAccentMat);
  ribMesh.castShadow = true;
  proceduralSwordGroup.add(ribMesh);

  // Central Faceted GOLDEN DIAMOND JEWEL + Beveled Gold Bezel on BOTH front & back!
  for (const sgn of [1, -1]) {
    const bezel = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), goldMat);
    bezel.scale.set(0.84, 1.42, 0.34);
    bezel.position.set(0.0, 2.290, sgn * 0.041);
    proceduralSwordGroup.add(bezel);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), jewelMat);
    gem.scale.set(0.78, 1.36, 0.42);
    gem.position.set(0.0, 2.290, sgn * 0.048);
    proceduralSwordGroup.add(gem);
  }

  // -------------------------------------------------------------------------
  // 4. FOREST-GREEN DIAMOND-WRAPPED GRIP + GOLDEN COLLARS + FLARED INDIGO POMMEL
  // -------------------------------------------------------------------------
  const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.045, 12), goldMat);
  lowerCollar.position.set(0.0, 2.425, 0.0);
  lowerCollar.scale.set(1.18, 1.0, 0.84);
  proceduralSwordGroup.add(lowerCollar);

  const gripMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.44, 16, 1), gripMat);
  gripMesh.position.set(0.0, 2.665, 0.0);
  gripMesh.scale.set(1.15, 1.0, 0.85);
  gripMesh.castShadow = true;
  proceduralSwordGroup.add(gripMesh);

  const upperCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.030, 0.038, 12), goldMat);
  upperCollar.position.set(0.0, 2.895, 0.0);
  upperCollar.scale.set(1.14, 1.0, 0.88);
  proceduralSwordGroup.add(upperCollar);

  // Iconic Flared Royal-Indigo Hexagonal Pommel + Golden Cap
  const pommelFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.032, 0.13, 6), wingBlueMat);
  pommelFlare.position.set(0.0, 2.975, 0.0);
  pommelFlare.scale.set(1.12, 1.0, 0.88);
  pommelFlare.castShadow = true;
  proceduralSwordGroup.add(pommelFlare);

  const pommelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.054, 0.055, 6), goldMat);
  pommelCap.position.set(0.0, 3.065, 0.0);
  pommelCap.scale.set(1.12, 1.0, 0.88);
  proceduralSwordGroup.add(pommelCap);

  return root;
}

// Keep outer Gothic pointed stone arch frame/jambs/sill 100% intact while stripping ONLY interior
// vertical mullion, transom & Y-tracery triangles so Wind Waker Sage portraits & Triforce are UNOBSTRUCTED!
function buildUnobstructedLancetIndex(srcGeo) {
  const pos = srcGeo.attributes.position;
  const srcIdx = srcGeo.index;
  if (!pos || !srcIdx) return srcIdx;
  const arr = srcIdx.array;
  const kept = [];
  for (let i = 0; i < arr.length; i += 3) {
    const i0 = arr[i], i1 = arr[i + 1], i2 = arr[i + 2];
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3.0;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3.0;
    let insideAperture = false;
    if (cy > 0.27 && cy < 5.36) {
      let clearHalfW = 0.82;
      if (cy > 3.82) {
        const t = Math.min(1.0, (cy - 3.82) / 1.56);
        clearHalfW = 0.80 * Math.sqrt(Math.max(0.0, 1.0 - Math.pow(t, 1.52)));
      }
      if (Math.abs(cx) < clearHalfW) insideAperture = true;
    }
    if (!insideAperture) kept.push(i0, i1, i2);
  }
  return new THREE.Uint32BufferAttribute(kept, 1);
}

// Build 8 Pre-Simulated Verlet Royal Hyrule Banners hanging prominently with living cloth sway!
function buildHyruleBanners(materials) {
  const group = new THREE.Group();
  group.name = 'HyruleBanners';
  const banners = [];
  const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.88, 10);
  rodGeo.rotateZ(Math.PI * 0.5);
  const finialGeo = new THREE.SphereGeometry(0.058, 10, 8);
  const ironMat = materials.arch.wroughtIron;

  for (const b of BANNER_PLACEMENTS) {
    const holder = new THREE.Group();
    holder.name = b.key;
    holder.position.set(b.position[0], b.position[1], b.position[2]);
    holder.rotation.y = b.rotY;

    // Forged wrought-iron crossbar & gold finials anchoring the banner to the nave/chancel arch
    const rod = new THREE.Mesh(rodGeo, ironMat);
    rod.position.set(0, 0.03, 0);
    rod.castShadow = true;
    holder.add(rod);

    for (const side of [-0.96, 0.96]) {
      const fin = new THREE.Mesh(finialGeo, materials.glb.brazier_gold);
      fin.position.set(side, 0.03, 0);
      holder.add(fin);
    }

    // Offline Verlet drapery with real hyrule_banner_cloth.webp RGBA frayed tattered hem!
    const cloth = createSimulatedBanner({
      name: `${b.key}_cloth`,
      width: b.width,
      height: b.height,
      segX: 20,
      segY: 36,
      pinMode: 'rings',
      sag: 0.05,
      tearDepth: 0.0,
      wind: b.wind,
      steps: 170,
      seed: b.seed,
      material: materials.hyruleBanner,
      castShadow: true,
      receiveShadow: true,
    });
    // Snapshot Verlet rest positions & vertical pin weights for living real-time cloth billowing!
    const posAttr = cloth.geometry.attributes.position;
    const uvAttr = cloth.geometry.attributes.uv;
    const basePos = new Float32Array(posAttr.array);
    const weights = new Float32Array(posAttr.count);
    for (let vi = 0; vi < posAttr.count; vi++) {
      const vNorm = uvAttr ? Math.max(0, 1.0 - uvAttr.getY(vi)) : 0.0;
      weights[vi] = Math.pow(vNorm, 1.48);
    }
    holder.add(cloth);
    group.add(holder);
    banners.push({ mesh: cloth, basePos, weights, seed: b.seed, height: b.height });
  }

  return { group, banners };
}

// Build 3,900+ High-Density Instanced Micro-Debris Scree across Nave, Breach, Plinths & Aisles
function buildTempleScree(materials) {
  const L = TEMPLE_LAYOUT;

  // Height sampler matches floor + lower chancel + upper octagonal dais (+10mm lift prevents floor z-fighting!)
  const sampleHeight = (x, z) => {
    const dDais = Math.hypot(x / 3.2, (z + 16.6) / 2.95);
    if (dDais < 1.0) return L.upperDaisY + 0.010;
    if (z < -11.9 && Math.abs(x) < 5.6) return L.lowerChancelY + 0.010;
    return 0.010;
  };

  // Keep immediate Master Sword pedestal footprint & Goddess plinth centers unobstructed
  const exclude = (x, z) => {
    if (Math.hypot(x, z + 16.6) < 1.95) return true;
    if (Math.hypot(x - 4.15, z + 12.65) < 1.45) return true;
    if (Math.hypot(x + 4.15, z + 12.65) < 1.45) return true;
    return false;
  };

  // Shared anchors biased heavily toward the collapsed +X vault breach, pier plinths, and aisle walls
  const pierAnchors = [];
  for (const pz of L.pierZs) {
    pierAnchors.push({ type: 'plinth', x: -L.naveHalfWidth, z: pz, radius: 0.86, spread: 1.45, weight: 0.9 });
    pierAnchors.push({ type: 'plinth', x:  L.naveHalfWidth, z: pz, radius: 0.86, spread: 1.55, weight: 1.1 });
  }
  const wallAnchors = [
    { type: 'wall', x0: -L.aisleHalfWidth + 0.1, z0: -12.5, x1: -L.aisleHalfWidth + 0.1, z1: 12.5, normalX:  1, normalZ: 0, spread: 1.6, weight: 1.2 },
    { type: 'wall', x0:  L.aisleHalfWidth - 0.1, z0: -12.5, x1:  L.aisleHalfWidth - 0.1, z1: 12.5, normalX: -1, normalZ: 0, spread: 1.8, weight: 1.5 },
    { type: 'wall', x0: -5.4, z0: -10.8, x1: 5.4, z1: -10.8, normalX: 0, normalZ: 1, spread: 1.1, weight: 0.8 },
  ];
  const breachPiles = [
    { type: 'pile', x: 2.65, z: -4.65, radius: 2.85, height: 0.22, weight: 3.6 }, // Main collapse mound!
    { type: 'pile', x: 3.95, z: -5.60, radius: 2.25, height: 0.18, weight: 2.6 },
    { type: 'pile', x: 1.55, z: -2.95, radius: 1.95, height: 0.12, weight: 2.1 },
    { type: 'pile', x: 7.20, z:  2.70, radius: 2.10, height: 0.10, weight: 1.6 }, // Under shattered East lancet 1
    { type: 'pile', x: 7.20, z: -2.70, radius: 2.20, height: 0.12, weight: 1.8 }, // Under shattered East lancet 2
    { type: 'pile', x: -7.1, z:  2.70, radius: 1.85, height: 0.08, weight: 1.1 }, // Under shattered West lancet
  ];

  return createScreeScatterer([
    {
      name: 'scree_marble_tiles',
      kind: 'marbleTile',
      count: 780,
      seed: 1007,
      material: materials.scree.marbleTile,
      instanceColor: 0xd6cfc0,
      colorJitter: 0.24,
      scaleMin: 0.55,
      scaleMax: 1.65,
      tiltMax: 0.14,
      maxDistance: 42,
      sampleHeight,
      exclude,
      anchors: [
        ...breachPiles,
        ...pierAnchors,
        { type: 'rect', minX: -5.2, maxX: 5.2, minZ: -10.5, maxZ: 11.8, weight: 2.4 },
      ],
    },
    {
      name: 'scree_rubble_chunks',
      kind: 'rubbleChunk',
      count: 960,
      seed: 2029,
      material: materials.scree.rubbleChunk,
      instanceColor: 0xb0a798,
      colorJitter: 0.20,
      scaleMin: 0.52,
      scaleMax: 1.85,
      tiltMax: 0.50,
      maxDistance: 44,
      sampleHeight,
      exclude,
      anchors: [...breachPiles, ...pierAnchors, ...wallAnchors],
    },
    {
      name: 'scree_plaster_flakes',
      kind: 'plasterFlake',
      count: 820,
      seed: 3041,
      material: materials.scree.plasterFlake,
      instanceColor: 0xd8cfc0,
      colorJitter: 0.16,
      scaleMin: 0.65,
      scaleMax: 1.75,
      tiltMax: 0.08,
      maxDistance: 36,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [
        ...breachPiles,
        ...wallAnchors,
        { type: 'rect', minX: -8.5, maxX: 8.5, minZ: -12.0, maxZ: 12.0, weight: 1.8 },
      ],
    },
    {
      name: 'scree_pebbles',
      kind: 'pebble',
      count: 760,
      seed: 4057,
      material: materials.scree.pebble,
      instanceColor: 0x999184,
      colorJitter: 0.22,
      scaleMin: 0.60,
      scaleMax: 1.90,
      tiltMax: 0.35,
      maxDistance: 32,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [...breachPiles, ...pierAnchors, ...wallAnchors],
    },
    {
      name: 'scree_fallen_leaves',
      kind: 'leaf',
      count: 680,
      seed: 5077,
      material: materials.scree.leaf,
      instanceColor: 0x7f8e42, // Olive-green & sunlit amber autumn courtyard leaves!
      colorJitter: 0.32,
      scaleMin: 0.72,
      scaleMax: 1.75,
      tiltMax: 0.12,
      maxDistance: 38,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [
        { type: 'pile', x: 2.2, z: -4.2, radius: 4.4, height: 0.02, weight: 3.2 },
        { type: 'pile', x: 7.4, z:  2.7, radius: 3.4, height: 0.02, weight: 2.8 },
        { type: 'pile', x: 7.4, z: -2.7, radius: 3.4, height: 0.02, weight: 2.8 },
        { type: 'pile', x: -7.2, z: 2.7, radius: 2.8, height: 0.02, weight: 1.6 },
        { type: 'rect', minX: -4.8, maxX: 5.5, minZ: -14.5, maxZ: 11.0, weight: 1.8 },
      ],
    },
  ]);
}

// ============================================================================
// Master Hero Props, GLB Loader, Foliage, Banners, Flames & Scree Builder
// ============================================================================
export async function loadTempleProps(materials, opts = {}) {
  const group = new THREE.Group();
  group.name = 'TempleProps';

  const placements = buildHeroPlacements();
  const uniqueModels = [...new Set(placements.map((p) => p.model))];
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

  const gltfLoader = new GLTFLoader();
  const loadedTemplates = new Map();
  let loadedModels = 0;

  // Load Yogensia's #1 Sketchfab Master Sword (ZBrush + Substance Painter PBR, CC BY-NC-SA 4.0) in parallel!
  let yogensiaSwordScene = null;
  const yogensiaPromise = loadGLBQueued(gltfLoader, `${MODELS_BASE}/master_sword_yogensia.glb`, { retries: 3 })
    .then((gltf) => {
      yogensiaSwordScene = gltf.scene;
      yogensiaSwordScene.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m || !m.isMeshStandardMaterial) continue;
          const mname = `${m.name || ''} ${obj.name || ''}`.toLowerCase();
          m.envMapIntensity = 2.45;
          m.roughness = Math.max(0.08, (m.roughness ?? 0.35) * 0.72);
          if (mname.includes('blade') || mname.includes('steel') || mname.includes('metal') || (m.metalness ?? 0) > 0.5) {
            m.envMapIntensity = 2.95;
            m.roughness = Math.max(0.07, (m.roughness ?? 0.28) * 0.62);
          }
          m.needsUpdate = true;
        }
      });
    })
    .catch((err) => {
      console.warn('[TempleProps] master_sword_yogensia.glb load fallback:', err);
    });

  await Promise.all([
    yogensiaPromise,
    ...uniqueModels.map(async (filename) => {
      const gltf = await loadGLBQueued(gltfLoader, `${MODELS_BASE}/${filename}`);
      const root = gltf.scene;

      // Collect primitive meshes in deterministic glTF order + remap foliage sprite sheets ONCE!
      const primMeshes = [];
      let wickCentroids = [];

      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        const origMatName = obj.material?.name ?? '';

        // Sprite-sheet UV remapping on foliage leaf cards!
        if (filename === 'climbing_ivy_cluster.glb' && origMatName === 'foliage_ivy_cards') {
          remapFoliageCardUVs(obj.geometry, 3, 2, 701);
        } else if (filename === 'courtyard_tree.glb' && origMatName === 'foliage_tree_cards') {
          remapFoliageCardUVs(obj.geometry, 2, 2, 919);
        }

        if (origMatName === 'candle_wick') {
          wickCentroids = extractWickCentroids(obj.geometry);
        }

        // Bind matching Afterlight PBR material (with flipY = false textures!)
        const mappedMat = materials.glb[origMatName] ?? materials.glb.cathedral_stone;
        obj.material = mappedMat;
        obj.userData.origMatName = origMatName;
        primMeshes.push(obj);
      });

      loadedTemplates.set(filename, { root, primMeshes, wickCentroids });
      loadedModels++;
      onProgress?.(loadedModels, uniqueModels.length, filename);
    })
  ]);

  // Flame sprite pool for chandeliers & standing candelabras
  const flameTex = createCandleFlameTexture();
  const flameMat = new THREE.SpriteMaterial({
    map: flameTex,
    color: 0xffd27d,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.92,
  });
  const flameSprites = [];
  const heroRecords = new Map();
  let masterSwordRoot = null;

  // Instantiate all 66+ placed Blender hero assets with exact layout coordinates
  for (const p of placements) {
    const tpl = loadedTemplates.get(p.model);
    if (!tpl) continue;

    const instRoot = new THREE.Group();
    instRoot.name = p.key;
    instRoot.position.set(p.position[0], p.position[1], p.position[2]);
    instRoot.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    instRoot.scale.set(p.scale[0], p.scale[1], p.scale[2]);

    const instPrims = [];
    for (let i = 0; i < tpl.primMeshes.length; i++) {
      const srcMesh = tpl.primMeshes[i];
      // Lightweight BufferGeometry clone: shares position/normal/uv/index buffers on GPU
      // while allowing each instance to carry its own unique baked per-vertex aContactAO!
      const geo = new THREE.BufferGeometry();
      for (const attrName of Object.keys(srcMesh.geometry.attributes)) {
        geo.setAttribute(attrName, srcMesh.geometry.attributes[attrName]);
      }
      if (srcMesh.geometry.index) geo.setIndex(srcMesh.geometry.index);
      geo.boundingBox = srcMesh.geometry.boundingBox;
      geo.boundingSphere = srcMesh.geometry.boundingSphere;

      const mesh = new THREE.Mesh(geo, srcMesh.material);
      mesh.name = `${p.key}_prim_${i}`;
      const origMat = srcMesh.userData.origMatName || '';
      const isFoliage = origMat.includes('foliage');
      mesh.castShadow = !isFoliage || p.model === 'courtyard_tree.glb';
      mesh.receiveShadow = p.model !== 'courtyard_tree.glb';
      mesh.userData.origMatName = origMat;

      // Replace the old U-horn sword sub-meshes on master_sword_pedestal.glb with our Canonical Master Sword
      // while keeping the Blender pedestal stone + glowing Spiritual Stones + baked Contact AO 100% intact!
      if (p.key === 'master_sword_pedestal') {
        if (origMat.startsWith('sword_')) {
          mesh.visible = false;
          mesh.castShadow = false;
        } else if (origMat === 'pedestal_stone') {
          // Lower & step forward ONLY the front Goron Ruby stone column so the 3D Pedestal Triforce is 100% unobstructed!
          const srcPos = srcMesh.geometry.attributes.position;
          const clonedArr = new Float32Array(srcPos.array);
          for (let vi = 0; vi < srcPos.count; vi++) {
            const vx = clonedArr[vi * 3];
            const vy = clonedArr[vi * 3 + 1];
            const vz = clonedArr[vi * 3 + 2];
            if (Math.abs(vx) < 0.36 && vz > 1.02) {
              clonedArr[vi * 3 + 1] = vy * 0.52;
              clonedArr[vi * 3 + 2] = vz + 0.18;
            }
          }
          geo.setAttribute('position', new THREE.BufferAttribute(clonedArr, 3));
          geo.computeBoundingBox();
          geo.computeBoundingSphere();
        } else if (origMat === 'stone_ruby' || origMat === 'stone_emerald' || origMat === 'stone_sapphire') {
          // Replaced by hand-crafted faceted crystalline reliquary jewels in buildFacetedSpiritualStones()!
          mesh.visible = false;
          mesh.castShadow = false;
        }
      }

      // Unblock Wind Waker stained glass portraits on ALL lancets: keep outer carved Gothic arch frame/sill,
      // remove ONLY interior center mullion/transom/Y-tracery & lead saddle-bars (preserving vertex count for Contact AO!)
      if (p.model === 'lancet_tracery.glb') {
        if (origMat === 'tracery_lead') {
          mesh.visible = false;
          mesh.castShadow = false;
        } else if (origMat === 'tracery_stone') {
          if (!srcMesh.userData._unobstructedIndex) {
            srcMesh.userData._unobstructedIndex = buildUnobstructedLancetIndex(srcMesh.geometry);
          }
          geo.setIndex(srcMesh.userData._unobstructedIndex);
        }
      }

      instRoot.add(mesh);
      instPrims.push(mesh);
    }

    // Place ONE slim wrought-iron hem-height saddle bar strictly flush (7mm) against the recessed apse stained glass
    // (glass plane sits at apseWallZ - 0.10 = -20.60, lancet_tracery sits at apseWallZ + 0.24 -> local z = -0.333!)
    // Width strictly trimmed inside stone jambs so ZERO bar ends ever overhang or double!
    if (p.key.startsWith('lancet_apse_')) {
      const isCenter = p.key === 'lancet_apse_amber';
      const barW = isCenter ? 1.56 : 1.48;
      const barY = isCenter ? 1.06 : 1.02; // ~17-18% up from sill (strictly at hem height, below Zelda's hands & Ruto's chest!)
      const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.022, 0.012), materials.glb.tracery_lead);
      bar.position.set(0.0, barY, -0.333);
      bar.castShadow = false;
      bar.receiveShadow = false;
      instRoot.add(bar);
    }

    if (p.key === 'master_sword_pedestal') {
      const heroSwordRig = buildCanonicalMasterSwordAndTriforce(materials);
      if (yogensiaSwordScene) {
        const fb = heroSwordRig.getObjectByName('ProceduralMasterSwordFallback');
        if (fb) fb.visible = false;
        const ySword = yogensiaSwordScene.clone(true);
        ySword.name = 'YogensiaMasterSword';
        ySword.position.set(0.0, 1.24, 0.0);
        ySword.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        heroSwordRig.add(ySword);
      }
      instRoot.add(heroSwordRig);
    }

    // Attach organic varied tapered candle flame sprites to every extracted candle wick!
    if (tpl.wickCentroids.length > 0) {
      const isChandelier = p.model === 'wheel_chandelier.glb';
      for (let w = 0; w < tpl.wickCentroids.length; w++) {
        const wc = tpl.wickCentroids[w];
        const sp = new THREE.Sprite(flameMat);
        sp.position.set(wc.x, wc.y + 0.012, wc.z);
        const seedF = Math.abs(Math.sin(w * 12.9898 + p.position[0] * 78.233 + p.position[2] * 37.719));
        const baseScale = (isChandelier ? 0.22 : 0.145) * (0.82 + seedF * 0.34);
        const slimW = 0.56 + (1.0 - seedF) * 0.18;
        sp.scale.set(baseScale * slimW, baseScale * 1.38, 1);
        instRoot.add(sp);
        flameSprites.push({
          sprite: sp,
          baseScale,
          slimW,
          baseX: wc.x,
          baseY: wc.y + 0.012,
          phase: (w * 2.13 + p.position[0] * 3.7 + p.position[2] * 2.9),
        });
      }
    }

    group.add(instRoot);
    heroRecords.set(p.key, { placement: p, root: instRoot, prims: instPrims });
    if (p.key === 'master_sword_pedestal') masterSwordRoot = instRoot;
  }

  // Add 6 Pre-Simulated Verlet Royal Hyrule Banners
  const { group: bannersGroup, banners } = buildHyruleBanners(materials);
  group.add(bannersGroup);

  // Add 4,000 Instanced Micro-Debris Scree Pieces
  const screeGroup = buildTempleScree(materials);
  group.add(screeGroup);

  // Add Cycles-Baked Blender 4.5 Curled Sanctuary Ferns & Fluttering Morpho Butterflies (assets/craft-v3/)!
  const craftV3Group = new THREE.Group();
  craftV3Group.name = 'TempleCraftV3Botanicals';
  group.add(craftV3Group);
  const animatedButterflies = [];

  loadGLBQueued(gltfLoader, './assets/craft-v3/curled_fern_cluster_v3.glb', { retries: 2 })
    .then((gltf) => {
      const tpl = gltf.scene;
      tpl.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        o.receiveShadow = true;
        if (o.material) {
          o.material.side = THREE.DoubleSide;
          o.material.envMapIntensity = 0.65;
          o.material.roughness = Math.max(0.55, o.material.roughness ?? 0.68);
        }
      });
      const fernSpots = [
        // Sunlit collapsed breach rubble & broken pew crevices
        [ 2.15, 0.0, -4.15, 0.85, 0.4], [ 3.85, 0.0, -5.85, 1.05, 1.9],
        [ 4.45, 0.0, -2.55, 0.92, 3.1], [ 1.65, 0.0, -2.25, 0.72, 4.8],
        // Gothic pier plinth bases & side aisle masonry crevices
        [ 4.85, 0.0, -5.05, 0.96, 2.3], [ 4.82, 0.0,  0.45, 0.88, 0.9],
        [-4.85, 0.0, -5.05, 0.86, 5.1], [-4.85, 0.0,  5.05, 0.78, 1.4],
        [ 4.85, 0.0,  5.15, 0.84, 3.7], [-4.85, 0.0, -10.3, 0.92, 2.8],
        [ 4.85, 0.0, -10.3, 0.96, 4.2],
        // Shattered East lancet floor pools & apse chapel corners
        [ 7.45, 0.0,  2.35, 1.10, 1.1], [ 7.35, 0.0, -2.85, 1.08, 3.6],
        [-4.95, 0.42, -13.6, 0.82, 0.6], [ 4.95, 0.42, -13.6, 0.86, 2.5],
      ];
      fernSpots.forEach(([fx, fy, fz, sc, ry]) => {
        const c = tpl.clone(true);
        c.position.set(fx, fy, fz);
        c.scale.setScalar(sc);
        c.rotation.y = ry;
        craftV3Group.add(c);
      });
    })
    .catch(() => {});

  loadGLBQueued(gltfLoader, './assets/craft-v3/butterfly_hero_v3.glb', { retries: 2 })
    .then((gltf) => {
      const tpl = gltf.scene;
      tpl.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material.side = THREE.DoubleSide;
          o.material.emissive = new THREE.Color(0x284a68);
          o.material.emissiveIntensity = 0.45;
        }
      });
      const paths = [
        { cx: 1.65, cy: 2.85, cz: -4.6, rx: 1.85, rz: 1.45, ry: 0.55, spd: 0.48, phase: 0.4, sc: 1.45 },
        { cx: -0.65, cy: 3.15, cz: -14.8, rx: 1.55, rz: 1.25, ry: 0.42, spd: -0.42, phase: 2.3, sc: 1.35 },
        { cx: 3.25, cy: 3.95, cz: -2.2, rx: 1.40, rz: 1.75, ry: 0.65, spd: 0.54, phase: 4.1, sc: 1.40 },
      ];
      paths.forEach((cfg) => {
        const b = tpl.clone(true);
        b.scale.setScalar(cfg.sc);
        const wingL = b.getObjectByName('Wing_L');
        const wingR = b.getObjectByName('Wing_R');
        craftV3Group.add(b);
        animatedButterflies.push({ root: b, wingL, wingR, cfg });
      });
    })
    .catch(() => {});

  // Exact 1:1 Per-Vertex Baked Contact AO Binding from C++ GI v2!
  function bindContactAO(contactAO, manifest) {
    if (!contactAO || !manifest?.instances) return 0;
    let boundVerts = 0;
    let boundPrims = 0;

    for (const [key, entries] of Object.entries(manifest.instances)) {
      const rec = heroRecords.get(key);
      if (!rec) continue;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const mesh = rec.prims[entry.primIndex];
        if (!mesh?.geometry?.attributes?.position) continue;
        const vc = mesh.geometry.attributes.position.count;
        if (vc !== entry.count) {
          console.warn(`[TempleProps] ContactAO vert mismatch on ${key}[${entry.primIndex}]: ${vc} vs ${entry.count}`);
          continue;
        }
        mesh.geometry.setAttribute('aContactAO', contactAO.createAttribute(entry.offset, entry.count));
        const alU = mesh.material?.userData?.afterlight?.uniforms;
        if (alU?.uContactAoStrength) {
          alU.uContactAoStrength.value = entry.matName === 'oak_dark' ? 0.72 : 1.0;
        }
        boundVerts += vc;
        boundPrims++;
      }
    }
    return { boundVerts, boundPrims };
  }

  let bannerFrameCounter = 0;

  function update(time, cameraPos) {
    bannerFrameCounter++;
    // Organic asymmetric candle flame flicker & gentle cathedral draft sway
    for (let i = 0; i < flameSprites.length; i++) {
      const f = flameSprites[i];
      const flick = 1.0 + 0.13 * Math.sin(time * 8.9 + f.phase) + 0.07 * Math.cos(time * 15.7 + f.phase * 1.7);
      const draft = Math.sin(time * 4.4 + f.phase * 1.3) * 0.008;
      const sx = f.baseScale * (f.slimW ?? 0.62) * (0.92 + 0.11 * flick);
      const sy = f.baseScale * 1.38 * flick;
      f.sprite.scale.set(sx, sy, 1);
      f.sprite.position.x = (f.baseX ?? f.sprite.position.x) + draft;
      f.sprite.position.y = f.baseY + (flick - 1.0) * 0.012;
    }

    // Living multi-harmonic cathedral draft wave + subtle torsion billowing through all 8 Royal Triforce banners!
    const recomputeNormals = (bannerFrameCounter % 2) === 0;
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      const posAttr = b.mesh.geometry.attributes.position;
      const arr = posAttr.array;
      const base = b.basePos;
      const wts = b.weights;
      const sd = b.seed * 0.17;
      for (let vi = 0; vi < wts.length; vi++) {
        const w = wts[vi];
        if (w < 0.001) continue;
        const o = vi * 3;
        const bx = base[o], by = base[o + 1], bz = base[o + 2];
        const wave1 = Math.sin(time * 1.55 - by * 1.18 + sd) * 0.21;
        const wave2 = Math.cos(time * 2.45 + bx * 2.05 - by * 0.72 + sd * 1.7) * 0.075;
        const torsion = bx * Math.sin(time * 1.12 + sd * 1.3) * 0.14;
        const swayX = Math.sin(time * 0.96 + sd * 0.8) * 0.085;
        arr[o]     = bx + swayX * w;
        arr[o + 1] = by;
        arr[o + 2] = bz + (wave1 + wave2 + torsion) * w;
      }
      posAttr.needsUpdate = true;
      if (recomputeNormals) b.mesh.geometry.computeVertexNormals();
    }

    // Animate fluttering sanctuary morpho butterflies inside sunlit cathedral shafts
    for (let i = 0; i < animatedButterflies.length; i++) {
      const bf = animatedButterflies[i];
      const { cx, cy, cz, rx, rz, ry, spd, phase } = bf.cfg;
      const t = time * spd + phase;
      const nx = cx + Math.cos(t) * rx + Math.sin(t * 2.1) * 0.25;
      const ny = cy + Math.sin(t * 1.7) * ry;
      const nz = cz + Math.sin(t) * rz;
      const dx = -Math.sin(t) * rx * spd;
      const dz = Math.cos(t) * rz * spd;
      bf.root.position.set(nx, ny, nz);
      bf.root.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(time * 13.5 + phase * 4.0) * 0.68;
      if (bf.wingL) bf.wingL.rotation.z = flap;
      if (bf.wingR) bf.wingR.rotation.z = -flap;
    }

    // Distance-cull micro-debris scree layers
    screeGroup.update(cameraPos);
  }

  function dispose() {
    flameTex.dispose();
    flameMat.dispose();
    screeGroup.dispose();
    for (const { root } of loadedTemplates.values()) {
      root.traverse((o) => {
        if (o.isMesh && o.geometry) o.geometry.dispose();
      });
    }
  }

  return {
    group,
    heroRecords,
    masterSwordRoot,
    screeGroup,
    banners,
    bindContactAO,
    update,
    dispose,
  };
}
