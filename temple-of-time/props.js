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

// Soft procedural HDR candle flame glow sprite texture (additive warm teardrop + golden halo)
function createCandleFlameTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Outer warm amber aura
  const halo = ctx.createRadialGradient(64, 72, 2, 64, 68, 56);
  halo.addColorStop(0.0, 'rgba(255, 245, 200, 0.95)');
  halo.addColorStop(0.22, 'rgba(255, 190, 86, 0.72)');
  halo.addColorStop(0.55, 'rgba(255, 122, 32, 0.22)');
  halo.addColorStop(1.0, 'rgba(255, 80, 10, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Crisp luminous teardrop core
  ctx.save();
  ctx.translate(64, 72);
  ctx.scale(0.52, 1.0);
  const core = ctx.createRadialGradient(0, 2, 1, 0, -6, 30);
  core.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  core.addColorStop(0.45, 'rgba(255, 224, 130, 0.88)');
  core.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, -4, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Build a crisp 3D beveled solid-gold Triforce crest (3 equilateral triangles!)
function buildBeveledTriforce(totalWidth, depth, mat, bevel = 0.006) {
  const grp = new THREE.Group();
  const s = totalWidth * 0.485; // Slight 3% hairline groove between the 3 triangles so every piece gleams!
  const h = s * Math.sqrt(3) * 0.5;
  const fullH = totalWidth * Math.sqrt(3) * 0.5;

  const makeTri = (cx, cy) => {
    const sh = new THREE.Shape();
    sh.moveTo(cx, cy + h * 0.5);
    sh.lineTo(cx - s * 0.5, cy - h * 0.5);
    sh.lineTo(cx + s * 0.5, cy - h * 0.5);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.85,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -depth * 0.5);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Top piece (Power), Bottom-Left (Wisdom), Bottom-Right (Courage)
  grp.add(makeTri(0, fullH * 0.25));
  grp.add(makeTri(-totalWidth * 0.25, -fullH * 0.25));
  grp.add(makeTri( totalWidth * 0.25, -fullH * 0.25));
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

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf7cb56,
    metalness: 0.96,
    roughness: 0.17,
    emissive: new THREE.Color(0x3a2203),
    emissiveIntensity: 0.07, // Deep burnished metallic gold bevel contrast instead of flat yellow!
    envMapIntensity: 2.65,
  });

  const antiqueBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x705834,
    metalness: 0.86,
    roughness: 0.36,
    envMapIntensity: 1.55,
  });

  const darkPlaqueMat = new THREE.MeshStandardMaterial({
    color: 0x131317,
    roughness: 0.88,
    metalness: 0.14,
    envMapIntensity: 0.24,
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

  // Sculpted 4-sided antique-bronze bevel frame catching grazing key light & casting micro-shadow into niche!
  const frameBars = [
    [0.49, 0.024, 0.036,  0.000, 0.942, 0.700], // top lip
    [0.49, 0.024, 0.036,  0.000, 0.548, 0.700], // bottom sill
    [0.024, 0.418, 0.036, -0.233, 0.745, 0.700], // left stile
    [0.024, 0.418, 0.036,  0.233, 0.745, 0.700], // right stile
  ];
  for (const [fw, fh, fd, fx, fy, fz] of frameBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), antiqueBronzeMat);
    bar.position.set(fx, fy, fz);
    bar.castShadow = true;
    bar.receiveShadow = true;
    root.add(bar);
  }

  const frontTriforce = buildBeveledTriforce(0.40, 0.048, goldMat, 0.009);
  frontTriforce.position.set(0.0, 0.752, 0.722);
  root.add(frontTriforce);

  const rearTriforce = buildBeveledTriforce(0.36, 0.034, goldMat, 0.006);
  rearTriforce.position.set(0.0, 0.78, -0.668);
  rearTriforce.rotation.y = Math.PI;
  root.add(rearTriforce);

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
        } else if (origMat === 'stone_ruby') {
          const srcPos = srcMesh.geometry.attributes.position;
          const clonedArr = new Float32Array(srcPos.array);
          for (let vi = 0; vi < srcPos.count; vi++) {
            clonedArr[vi * 3 + 1] -= 0.335;
            clonedArr[vi * 3 + 2] += 0.18;
          }
          geo.setAttribute('position', new THREE.BufferAttribute(clonedArr, 3));
          geo.computeBoundingBox();
          geo.computeBoundingSphere();
        } else if (origMat === 'stone_emerald' || origMat === 'stone_sapphire') {
          // Nestle Emerald & Sapphire snugly inside their sculpted golden offering bowls (zero floating gap!)
          const srcPos = srcMesh.geometry.attributes.position;
          const clonedArr = new Float32Array(srcPos.array);
          for (let vi = 0; vi < srcPos.count; vi++) {
            clonedArr[vi * 3 + 1] -= 0.072;
          }
          geo.setAttribute('position', new THREE.BufferAttribute(clonedArr, 3));
          geo.computeBoundingBox();
          geo.computeBoundingSphere();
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

    // Attach shimmering candle flame sprites to every extracted candle wick!
    if (tpl.wickCentroids.length > 0) {
      const isChandelier = p.model === 'wheel_chandelier.glb';
      for (let w = 0; w < tpl.wickCentroids.length; w++) {
        const wc = tpl.wickCentroids[w];
        const sp = new THREE.Sprite(flameMat);
        sp.position.copy(wc);
        const baseScale = isChandelier ? 0.24 : 0.16;
        sp.scale.set(baseScale * 0.78, baseScale * 1.25, 1);
        instRoot.add(sp);
        flameSprites.push({
          sprite: sp,
          baseScale,
          baseY: wc.y,
          phase: (w * 1.73 + p.position[0] * 3.1 + p.position[2] * 2.3),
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
    // Organic candle flame flicker
    for (let i = 0; i < flameSprites.length; i++) {
      const f = flameSprites[i];
      const flick = 1.0 + 0.14 * Math.sin(time * 9.5 + f.phase) + 0.08 * Math.cos(time * 16.3 + f.phase * 1.7);
      const sx = f.baseScale * 0.78 * (0.94 + 0.12 * flick);
      const sy = f.baseScale * 1.25 * flick;
      f.sprite.scale.set(sx, sy, 1);
      f.sprite.position.y = f.baseY + (flick - 1.0) * 0.015;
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
