// KOMOREBI v2 — Blender 4.5 Hero Props, 3x2 Maple Foliage UV Remapping, Per-Vertex Contact AO,
// Animated Koi Fish, Crystalline Tsukubai Spout Streams, High-Density Scree & Draped Onsen Towels.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScreeScatterer, createDrapedCloth } from '../engine/afterlight/scree-cloth.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { GLB_PLACEMENTS, KOI_CONFIGS, LAYOUT } from './config.js';

const MODEL_BASE = './assets/komorebi-v2/models';
const CRAFT_V3_BASE = './assets/craft-v3';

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

/**
 * Remaps each 9-vertex (3x3) foliage card in japanese_maple_tree.glb into a random cell
 * of the 3x2 maple_leaf_atlas.webp sprite sheet so every card renders ONE crisp autumn maple sprig!
 */
function remapMapleFoliageCardsUV(geometry, seed = 42) {
  const uvAttr = geometry.attributes?.uv;
  if (!uvAttr) return;
  const rng = mulberry32(seed);
  const vertCount = uvAttr.count;
  const vertsPerCard = 9;
  const cardCount = Math.floor(vertCount / vertsPerCard);
  const arr = new Float32Array(uvAttr.array.length);
  arr.set(uvAttr.array);

  for (let c = 0; c < cardCount; c++) {
    const cellIdx = Math.floor(rng() * 6);
    const col = cellIdx % 3;
    const row = Math.floor(cellIdx / 3);
    const flipU = rng() < 0.5;
    const base = c * vertsPerCard;
    for (let k = 0; k < vertsPerCard; k++) {
      const o = (base + k) * 2;
      let u = arr[o];
      let v = arr[o + 1];
      if (flipU) u = 1.0 - u;
      // Slight 2% inset avoids filtering bleeding from neighboring sprite cells
      arr[o]     = (col + 0.02 + u * 0.96) / 3.0;
      arr[o + 1] = (row + 0.02 + v * 0.96) / 2.0;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(arr, 2));
}

/**
 * Creates a single curved fallen maple leaf sprig quad mapped to one cell of the 3x2 atlas.
 */
function makeAtlasLeafGeo(cellIdx) {
  const geo = new THREE.PlaneGeometry(0.18, 0.18, 2, 2);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const curl = (x * x + z * z) * 1.45;
    pos.setY(i, 0.006 + curl);
  }
  const uv = geo.attributes.uv;
  const col = cellIdx % 3;
  const row = Math.floor(cellIdx / 3);
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = 1.0 - uv.getY(i); // flipY = false on glbMaple texture!
    uv.setXY(i, (col + 0.04 + u * 0.92) / 3.0, (row + 0.04 + v * 0.92) / 2.0);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Repairs the torn/curled right-panel washi paper triangles in shoji_screen_pair.glb while
 * keeping the EXACT 421 vertex count so per-vertex aContactAO binds 1:1 with zero mismatch.
 * Left panel stays pristine flat at Z = -0.031; right panel becomes one crisp flat intact
 * sheet on the exact kumiko center plane Z = 0.018122 + 0.045321 * x (zero dark torn crease,
 * zero double-sheet z-fighting!).
 */
function repairShojiWashiPaper(geometry) {
  const pos = geometry.attributes?.position;
  const nrm = geometry.attributes?.normal;
  const uv = geometry.attributes?.uv;
  const idxAttr = geometry.index;
  if (!pos || !nrm || !uv || !idxAttr) return;

  const newIndices = [];
  const srcIdx = idxAttr.array;
  const rightVerts = [];
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) >= 0.0) {
      rightVerts.push(i);
    } else {
      nrm.setXYZ(i, 0, 0, -1);
    }
  }
  // Keep all intact left-panel triangles (z < 0)
  for (let t = 0; t < srcIdx.length; t += 3) {
    const i0 = srcIdx[t];
    const i1 = srcIdx[t + 1];
    const i2 = srcIdx[t + 2];
    if (pos.getZ(i0) < 0.0 && pos.getZ(i1) < 0.0 && pos.getZ(i2) < 0.0) {
      newIndices.push(i0, i1, i2);
    }
  }
  // Build one pristine flat intact washi sheet inside the right cedar kumiko frame
  // Exact plane fitted from intact right-panel vertices: z = 0.018122 + 0.045321 * x
  // (4.7mm cleanly behind front kumiko muntins -> zero z-fighting from either side!)
  if (rightVerts.length >= 4) {
    const a = 0.018122;
    const b = 0.045321;
    const nLen = Math.hypot(b, 1.0);
    const nx = b / nLen;
    const nz = -1.0 / nLen;
    const corners = [
      [0.070, 0.517, 0.0, 0.0],
      [0.996, 0.517, 1.0, 0.0],
      [0.996, 2.094, 1.0, 1.0],
      [0.070, 2.094, 0.0, 1.0],
    ];
    for (let k = 0; k < 4; k++) {
      const vi = rightVerts[k];
      const [x, y, u, v] = corners[k];
      pos.setXYZ(vi, x, y, a + b * x);
      nrm.setXYZ(vi, nx, 0.0, nz);
      uv.setXY(vi, u, v);
    }
    const [c0, c1, c2, c3] = rightVerts;
    newIndices.push(c0, c1, c2, c0, c2, c3);
  }

  geometry.setIndex(newIndices);
  pos.needsUpdate = true;
  nrm.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.computeBoundingSphere();
}

/**
 * Generates vivid authentic Nishikigoi koi scale markings (Kohaku, Yamabuki, Sanke, Showa)
 * so swimming koi read crisply as living ornamental Japanese carp beneath the mirror pond!
 */
function createKoiPatternTexture(variety, primaryHex, accentHex, seed = 1) {
  const w = 256, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed * 997 + 31);
  const pCol = '#' + new THREE.Color(primaryHex).getHexString();
  const aCol = '#' + new THREE.Color(accentHex).getHexString();

  // Base pearl/gold body coat
  ctx.fillStyle = variety === 'yamabuki' ? pCol : (variety === 'showa' ? '#fbf6ec' : aCol);
  ctx.fillRect(0, 0, w, h);

  // Delicate pearlescent carp scale lattice
  ctx.strokeStyle = 'rgba(255, 245, 225, 0.24)';
  ctx.lineWidth = 1.1;
  for (let y = 0; y < h; y += 10) {
    const off = (Math.floor(y / 10) % 2) * 7;
    for (let x = -10; x < w + 10; x += 14) {
      ctx.beginPath();
      ctx.arc(x + off, y, 6.5, 0, Math.PI);
      ctx.stroke();
    }
  }

  // Bold organic dorsal Hi (vermilion) / gold saddle markings
  const patchCount = variety === 'yamabuki' ? 4 : 6;
  for (let i = 0; i < patchCount; i++) {
    const cx = 24 + rng() * (w - 48);
    const cy = 22 + rng() * (h - 44);
    const rx = 24 + rng() * 34;
    const ry = 18 + rng() * 26;
    ctx.fillStyle = variety === 'yamabuki' ? aCol : pCol;
    ctx.globalAlpha = variety === 'yamabuki' ? 0.45 : 0.94;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sumi-ink accent spots on Sanke / Showa varieties
  if (variety === 'sanke' || variety === 'showa') {
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#181719';
    for (let i = 0; i < 6; i++) {
      const cx = 28 + rng() * (w - 56);
      const cy = 26 + rng() * (h - 52);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8 + rng() * 14, 6 + rng() * 10, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a lush 2-tier 9-frond arching woodland curled fern rosette using bamboo_moss_atlas.webp.
 */
function makeFernTuftGeo() {
  const fronds = 9;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const rng = mulberry32(808);

  for (let f = 0; f < fronds; f++) {
    const isInner = f >= 5;
    const ringCount = isInner ? 4 : 5;
    const ringIdx = isInner ? (f - 5) : f;
    const yaw = (ringIdx / ringCount) * Math.PI * 2 + (isInner ? 0.58 : 0.0) + (rng() - 0.5) * 0.38;
    const len = isInner ? (0.30 + rng() * 0.16) : (0.50 + rng() * 0.28);
    const wid = isInner ? (0.20 + rng() * 0.08) : (0.28 + rng() * 0.12);
    const lift = isInner ? (0.30 + rng() * 0.14) : (0.26 + rng() * 0.16);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const rx = -sy, rz = cy;
    const col = f % 2;

    const segs = 4;
    const baseV = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const d = t * len;
      // Graceful arching fern frond curve that droops softly at the tip
      const arch = isInner ? Math.sin(t * Math.PI * 0.65) : Math.sin(t * Math.PI * 0.86);
      const y = arch * lift;
      const taper = 0.68 + 0.32 * Math.sin(t * Math.PI * 0.82);
      const w = wid * 0.5 * taper;
      for (let side = -1; side <= 1; side += 2) {
        const lx = cy * d + rx * (side * w);
        const lz = sy * d + rz * (side * w);
        // Subtle V-cup curl along frond midrib for sculptural 3D catchlight!
        const cupY = Math.abs(side) * 0.018 * (1.0 - t * 0.5);
        positions.push(lx, Math.max(0.01, y + cupY), lz);
        normals.push(cy * 0.22 + rx * side * 0.14, 0.94, sy * 0.22 + rz * side * 0.14);
        const u = (col + (side < 0 ? 0.05 : 0.95)) * 0.5;
        const v = 0.02 + t * 0.31;
        uvs.push(u, v);
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = baseV + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural 512x512 hand-chiselled Kyoto Shirakawa speckled granite PBR set
 * (albedo + Sobel bump normal + wet-rim roughness) for museum-grade Tsukubai & Tobi-ishi stones!
 */
let _shirakawaGraniteCache = null;
function getShirakawaGranitePBR() {
  if (_shirakawaGraniteCache) return _shirakawaGraniteCache;
  const N = 512;
  const hBuf = new Float32Array(N * N);
  const colData = new Uint8Array(N * N * 4);
  const rghData = new Uint8Array(N * N * 4);
  const nrmData = new Uint8Array(N * N * 4);
  const hash2 = (ix, iy, seed) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const tNoise = (u, v, p, seed) => {
    const fx = u * p, fy = v * p;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const ix0 = ((x0 % p) + p) % p, iy0 = ((y0 % p) + p) % p;
    const ix1 = (ix0 + 1) % p, iy1 = (iy0 + 1) % p;
    return (hash2(ix0, iy0, seed) * (1 - sx) + hash2(ix1, iy0, seed) * sx) * (1 - sy)
         + (hash2(ix0, iy1, seed) * (1 - sx) + hash2(ix1, iy1, seed) * sx) * sy;
  };
  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const idx = y * N + x;
      const broad = tNoise(u, v, 6, 13) * 0.55 + tNoise(u, v, 14, 31) * 0.30 + tNoise(u, v, 32, 57) * 0.15;
      const grain = tNoise(u, v, 96, 89) * 0.6 + tNoise(u, v, 192, 137) * 0.4;
      const mica = hash2(x, y, 211);
      const biotite = mica < 0.16 ? -0.22 : (mica > 0.90 ? 0.14 : 0.0);
      const chisel = Math.sin(u * Math.PI * 24 + broad * 4.5) * 0.025;
      hBuf[idx] = broad * 0.35 + grain * 0.25 + chisel + biotite * 0.12;

      // Natural Kyoto Shirakawa cool-warm speckled grey granite with subtle aged olive-moss patina
      let lum = 0.46 + (broad - 0.5) * 0.20 + (grain - 0.5) * 0.14 + biotite;
      const mossPatch = Math.max(0, tNoise(u, v, 8, 173) - 0.58) * 1.45;
      let r = lum * 0.95 * (1 - mossPatch * 0.55) + 0.14 * mossPatch;
      let g = lum * 0.96 * (1 - mossPatch * 0.32) + 0.24 * mossPatch;
      let b = lum * 0.92 * (1 - mossPatch * 0.62) + 0.10 * mossPatch;
      const o = idx * 4;
      colData[o] = Math.max(0, Math.min(255, Math.round(r * 255)));
      colData[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      colData[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      colData[o + 3] = 255;

      const rgh = Math.max(0.45, Math.min(0.95, 0.76 + (grain - 0.5) * 0.18 + mossPatch * 0.16 - (mica > 0.90 ? 0.22 : 0)));
      const rv = Math.round(rgh * 255);
      rghData[o] = rv; rghData[o + 1] = rv; rghData[o + 2] = rv; rghData[o + 3] = 255;
    }
  }
  const bump = 1.9;
  for (let y = 0; y < N; y++) {
    const ym = (y - 1 + N) % N, yp = (y + 1) % N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N, xp = (x + 1) % N;
      const dx = (hBuf[ym * N + xp] + 2 * hBuf[y * N + xp] + hBuf[yp * N + xp]) - (hBuf[ym * N + xm] + 2 * hBuf[y * N + xm] + hBuf[yp * N + xm]);
      const dy = (hBuf[yp * N + xm] + 2 * hBuf[yp * N + x] + hBuf[yp * N + xp]) - (hBuf[ym * N + xm] + 2 * hBuf[ym * N + x] + hBuf[ym * N + xp]);
      let nx = -dx * bump, ny = -dy * bump, nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const o = (y * N + x) * 4;
      nrmData[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nrmData[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nrmData[o + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nrmData[o + 3] = 255;
    }
  }
  const mk = (d, srgb) => {
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.5, 2.5);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  };
  _shirakawaGraniteCache = { map: mk(colData, true), normalMap: mk(nrmData, false), roughnessMap: mk(rghData, false) };
  return _shirakawaGraniteCache;
}

/**
 * Museum-Grade 64-Segment Kyoto Natsume Carved Granite Tsukubai, Segmented Bamboo Kakei Spout,
 * Millimeter-Aligned Crystalline Water Pour, Animated Ripple Basin & Resting Bamboo Hishaku Ladle!
 */
function buildArtisanTsukubai(materials, animatedUniforms) {
  const grp = new THREE.Group();
  grp.name = 'ArtisanKyotoTsukubai';

  const granPbr = getShirakawaGranitePBR();
  const basinMat = new THREE.MeshPhysicalMaterial({
    map: granPbr.map,
    normalMap: granPbr.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: granPbr.roughnessMap,
    color: 0x9fa39c,
    roughness: 0.78,
    metalness: 0.03,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.72,
  });
  // Darken & gloss the wet upper rim + spillover lip via world-Y height hook!
  basinMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTsuLocalPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTsuLocalPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTsuLocalPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wetRim = smoothstep(0.29, 0.395, vTsuLocalPos.y);
        float spillStreak = smoothstep(0.35, 0.92, sin(atan(vTsuLocalPos.z, vTsuLocalPos.x) * 3.0 + 1.2) * 0.5 + 0.5) * smoothstep(0.10, 0.36, vTsuLocalPos.y);
        float wetMask = clamp(max(wetRim * 0.88, spillStreak * 0.52), 0.0, 1.0);
        float baseMoss = 1.0 - smoothstep(0.02, 0.16, vTsuLocalPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.46, 0.45), wetMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.24, 0.10), baseMoss * 0.62);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rWet = smoothstep(0.28, 0.395, vTsuLocalPos.y);
        roughnessFactor = mix(roughnessFactor, 0.16, rWet * 0.85);`
      );
  };

  // 1. 64-segment Hand-Carved Classic Kyoto Natsume Granite Basin (outer chiseled body + deep carved water hollow)
  const profile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.220, 0.000), // solid planted base foot
    new THREE.Vector2(0.258, 0.055),
    new THREE.Vector2(0.296, 0.155), // rounded classic natsume granite belly
    new THREE.Vector2(0.304, 0.255),
    new THREE.Vector2(0.286, 0.348),
    new THREE.Vector2(0.254, 0.398), // outer top beveled lip
    new THREE.Vector2(0.228, 0.412), // flattened chiseled top rim
    new THREE.Vector2(0.188, 0.408), // inner chamfered rim edge
    new THREE.Vector2(0.172, 0.382), // recessed inner bowl wall
    new THREE.Vector2(0.158, 0.295),
    new THREE.Vector2(0.125, 0.238),
    new THREE.Vector2(0.000, 0.225), // carved bowl floor
  ];
  const basinGeo = new THREE.LatheGeometry(profile, 64);
  // Subtle authentic hand-chiseled organic asymmetry (never sterile CAD!)
  const bPos = basinGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i), y = bPos.getY(i), z = bPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.195 && y < 0.392) {
      const ang = Math.atan2(z, x);
      const bump = 1.0 + 0.022 * Math.sin(ang * 3.0 + y * 5.0) + 0.014 * Math.cos(ang * 5.0 - y * 7.0);
      bPos.setX(i, x * bump);
      bPos.setZ(i, z * bump);
    }
  }
  basinGeo.computeVertexNormals();
  const basinMesh = new THREE.Mesh(basinGeo, basinMat);
  basinMesh.castShadow = true;
  basinMesh.receiveShadow = true;
  grp.add(basinMesh);

  // Subtle carved base pedestal collar ring anchoring basin into garden moss
  const footRing = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.045, 36), basinMat);
  footRing.position.y = 0.015;
  footRing.receiveShadow = true;
  grp.add(footRing);

  // 2. Animated Concentric-Ripple Water Surface inside the Carved Granite Basin (Y = 0.365)
  const basinWaterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vWorldPos; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        // Impact splash center aligned 1:1 with pouring stream landing at local (0.0, 0.048) -> uv offset (0.0, -0.28)
        vec2 sp = p - vec2(0.0, -0.28);
        float d = length(sp);
        float ring1 = sin(d * 34.0 - uTime * 9.5) * exp(-d * 2.4);
        float ring2 = sin(d * 56.0 - uTime * 14.0) * exp(-d * 3.8) * 0.55;
        float ripples = (ring1 + ring2) * 0.5 + 0.5;
        vec3 deepJade = vec3(0.024, 0.068, 0.062);
        vec3 skyGlint = vec3(0.84, 0.72, 0.56);
        float splashFoam = exp(-d * d * 36.0) * (0.72 + 0.28 * sin(uTime * 16.0));
        float rimAO = smoothstep(1.0, 0.62, r);
        vec3 col = mix(deepJade, skyGlint, (0.20 + ripples * 0.36) * rimAO) + vec3(1.20, 1.12, 0.98) * splashFoam * 0.85;
        col *= mix(0.42, 1.0, rimAO);
        gl_FragColor = vec4(col, clamp(0.86 + splashFoam * 0.14, 0.0, 0.98));
      }
    `,
  });
  animatedUniforms.push(basinWaterMat);
  const basinWater = new THREE.Mesh(new THREE.CircleGeometry(0.172, 48), basinWaterMat);
  basinWater.rotation.x = -Math.PI * 0.5;
  basinWater.position.set(0.0, 0.365, 0.0);
  grp.add(basinWater);

  // 3. Authentic Segmented Aged Bamboo Kakei Riser, Angled Cut Spout & Shuro-Nawa Hemp Binding!
  const bambooMat = new THREE.MeshPhysicalMaterial({
    color: 0x565e30,
    roughness: 0.44,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.75,
  });
  bambooMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBamUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBamUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBamUv;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float fiber = sin(vBamUv.x * 160.0 + sin(vBamUv.y * 14.0) * 1.4) * 0.5 + 0.5;
        float mottle = sin(vBamUv.y * 18.0 + vBamUv.x * 9.0) * sin(vBamUv.y * 7.0 - vBamUv.x * 13.0);
        diffuseColor.rgb *= mix(0.82, 1.12, fiber) * (0.94 + 0.12 * mottle);`
      );
  };
  const bambooNodeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4020,
    roughness: 0.62,
    metalness: 0.02,
  });
  const bambooInnerMat = new THREE.MeshStandardMaterial({
    color: 0xc8b478,
    roughness: 0.65,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0x1e1812,
    roughness: 0.95,
    metalness: 0.0,
  });

  // Vertical bamboo stand post behind basin (z = -0.34)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.74, 24), bambooMat);
  post.position.set(0.0, 0.37, -0.34);
  post.castShadow = true;
  post.receiveShadow = true;
  grp.add(post);
  // Raised bamboo internode rings along riser
  [0.14, 0.34, 0.54, 0.72].forEach((ny) => {
    const node = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0045, 10, 24), bambooNodeMat);
    node.rotation.x = Math.PI * 0.5;
    node.position.set(0.0, ny, -0.34);
    grp.add(node);
  });
  // Horizontal bamboo spout arm cantilevered cleanly over the basin center
  const spoutGrp = new THREE.Group();
  spoutGrp.position.set(0.0, 0.615, -0.34);
  spoutGrp.rotation.x = 0.21; // Gentle gravity pitch toward basin center!
  const spoutTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.42, 24, 1, true), bambooMat);
  spoutTube.rotation.x = Math.PI * 0.5;
  spoutTube.position.set(0.0, 0.0, 0.16);
  spoutTube.castShadow = true;
  spoutGrp.add(spoutTube);
  const spoutInner = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.422, 20, 1, true), bambooInnerMat);
  spoutInner.rotation.x = Math.PI * 0.5;
  spoutInner.position.set(0.0, 0.0, 0.16);
  spoutGrp.add(spoutInner);
  const spoutRim = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.0028, 8, 24), bambooInnerMat);
  spoutRim.position.set(0.0, 0.0, 0.37);
  spoutGrp.add(spoutRim);
  const spoutNode = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0038, 8, 24), bambooNodeMat);
  spoutNode.position.set(0.0, 0.0, 0.20);
  spoutGrp.add(spoutNode);
  grp.add(spoutGrp);

  // Dark woven hemp shuro-nawa cross-lashings binding spout to bamboo post
  for (let k = -2; k <= 2; k++) {
    const l1 = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.005, 8, 20), ropeMat);
    l1.position.set(0.0, 0.615 + k * 0.007, -0.338);
    l1.rotation.set(0.75, 0.35, 0.65);
    grp.add(l1);
    const l2 = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.005, 8, 20), ropeMat);
    l2.position.set(0.0, 0.615 + k * 0.007, -0.338);
    l2.rotation.set(-0.75, -0.35, 0.65);
    grp.add(l2);
  }

  // 4. Exact Millimeter-Aligned Animated Crystalline Water Pour from Spout Tip (0, 0.542, 0.008) -> Basin Center (0, 0.365, 0.048)!
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.542,  0.008), // originates cleanly inside hollow bamboo mouth!
    new THREE.Vector3(0.0, 0.526,  0.034),
    new THREE.Vector3(0.0, 0.464,  0.046),
    new THREE.Vector3(0.0, 0.364,  0.048), // plunges seamlessly into basin concentric splash center!
  ]);
  const streamGeo = new THREE.TubeGeometry(streamCurve, 28, 0.0088, 16, false);
  const streamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 1.9);
        float flow = sin(vUv.x * 32.0 - uTime * 19.0) * 0.5 + 0.5;
        float helix = sin(vUv.x * 48.0 - uTime * 27.0 + vUv.y * 6.2831) * 0.5 + 0.5;
        float glint = pow(flow * 0.55 + helix * 0.45, 2.4);
        vec3 col = mix(vec3(0.55, 0.78, 0.80), vec3(1.85, 1.65, 1.35), fres * 0.75 + glint * 0.65);
        // Feather cleanly to 0.0 at the plunge tip so ZERO hollow circular cut rim appears above the water disc!
        float tipFade = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.83, vUv.x);
        float alpha = clamp((0.20 + fres * 0.58 + glint * 0.38) * tipFade, 0.0, 0.86);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  animatedUniforms.push(streamMat);
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.name = 'TsukubaiWaterStream';
  streamMesh.renderOrder = 3;
  grp.add(streamMesh);

  // 5. Classic Kyoto Twin Bamboo Watashi Rest Poles + Resting Bamboo Hishaku Ladle!
  const poleGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.49, 14);
  poleGeo.rotateZ(Math.PI * 0.5);
  [-0.145, 0.145].forEach((pz) => {
    const pMesh = new THREE.Mesh(poleGeo, bambooMat);
    pMesh.position.set(0.0, 0.418, pz);
    pMesh.castShadow = true;
    grp.add(pMesh);
  });

  // Resting Hishaku bamboo ladle lying gracefully horizontally across the front watashi pole!
  const ladle = new THREE.Group();
  ladle.position.set(0.10, 0.454, 0.135);
  ladle.rotation.set(0.0, -0.34, 0.08);
  const cupOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.056, 24, 1, true), bambooMat);
  cupOuter.castShadow = true;
  ladle.add(cupOuter);
  const cupInner = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.054, 20, 1, true), bambooInnerMat);
  ladle.add(cupInner);
  const cupBot = new THREE.Mesh(new THREE.CircleGeometry(0.033, 20), bambooMat);
  cupBot.rotation.x = Math.PI * 0.5;
  cupBot.position.y = -0.027;
  ladle.add(cupBot);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.36, 12), bambooMat);
  handle.rotation.z = Math.PI * 0.5;
  handle.position.set(-0.20, 0.006, 0.0);
  handle.castShadow = true;
  ladle.add(handle);
  grp.add(ladle);

  return grp;
}

/**
 * Builds smooth 32-segment organic Kyoto river-stone Tobi-ishi stepping stone caps & dressed granite
 * Kamebara Torii collars (zero GI UV2 mutation, eliminating flat extruded octagons & faceted frustums!).
 */
function buildArtisanPondStones(archData) {
  const grp = new THREE.Group();
  grp.name = 'ArtisanTobiIshiAndKamebara';

  const granPbr = getShirakawaGranitePBR();
  const tobiMat = new THREE.MeshPhysicalMaterial({
    map: granPbr.map,
    normalMap: granPbr.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: granPbr.roughnessMap,
    color: 0x767974,
    roughness: 0.72,
    metalness: 0.03,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.65,
  });
  tobiMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTobiWPos;\nvarying vec3 vTobiWNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTobiWPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvTobiWNrm = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTobiWPos;\nvarying vec3 vTobiWNrm;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Subtle dark olive shoreline moss (never pale mint green!)
        float wetSide = 1.0 - smoothstep(-0.02, 0.115, vTobiWPos.y);
        float sideMoss = (1.0 - smoothstep(0.65, 0.92, vTobiWNrm.y)) * smoothstep(0.02, 0.095, vTobiWPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.40, 0.42, 0.43), wetSide * 0.82);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.17, 0.08), sideMoss * 0.24);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wR = 1.0 - smoothstep(-0.02, 0.105, vTobiWPos.y);
        roughnessFactor = mix(roughnessFactor, 0.14, wR * 0.85);`
      );
  };

  const makeOrganicStoneCap = (rx, rz, h, seed) => {
    const segs = 32;
    const rings = [
      { y: -h * 0.85, s: 1.06 },
      { y: -h * 0.15, s: 1.04 },
      { y:  0.000,    s: 1.01 },
      { y:  0.022,    s: 0.94 }, // smooth hand-dressed beveled upper shoulder!
      { y:  0.030,    s: 0.84 },
    ];
    const pos = [], uvs = [], idx = [];
    for (let r = 0; r < rings.length; r++) {
      const rg = rings[r];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const pert = 1.0
          + 0.085 * Math.sin(a * 2.0 + seed * 1.7)
          + 0.052 * Math.cos(a * 3.0 - seed * 2.3)
          + 0.026 * Math.sin(a * 5.0 + seed * 3.1);
        const x = Math.cos(a) * rx * rg.s * pert;
        const z = Math.sin(a) * rz * rg.s * pert;
        pos.push(x, rg.y, z);
        uvs.push(x * 0.95 + 0.5, z * 0.95 + 0.5);
      }
    }
    const stride = segs + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < segs; i++) {
        const a = r * stride + i;
        const b = a + 1;
        const c = (r + 1) * stride + i;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    // Flat honed top cap center
    const centerIdx = pos.length / 3;
    pos.push(0, rings[rings.length - 1].y + 0.003, 0);
    uvs.push(0.5, 0.5);
    const topStart = (rings.length - 1) * stride;
    for (let i = 0; i < segs; i++) {
      idx.push(centerIdx, topStart + i + 1, topStart + i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  // Replace the flat extruded octagonal stepping stones & Yukimi islands visually with smooth organic Tobi-ishi!
  const allStones = [
    ...(archData?.steppingStones || []),
    [-3.75, 4.35, 0.78, 0.72,  0.25, 0.088],
    [ 3.70, 9.15, 0.80, 0.74, -0.35, 0.088],
  ];
  allStones.forEach(([sx, sz, rx, rz, yaw, topY], idx) => {
    const cap = new THREE.Mesh(makeOrganicStoneCap(rx * 1.04, rz * 1.04, 0.24, idx * 2.17 + 1.3), tobiMat);
    cap.position.set(sx, topY - 0.012, sz);
    cap.rotation.y = yaw;
    cap.castShadow = true;
    cap.receiveShadow = true;
    grp.add(cap);
  });

  // Dedicated dark wet chiselled Kyoto basalt-granite material for 36-seg Torii Kamebara collars (zero matte green-grey!)
  const kameMat = new THREE.MeshPhysicalMaterial({
    map: granPbr.map,
    normalMap: granPbr.normalMap,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughnessMap: granPbr.roughnessMap,
    color: 0x525552,
    roughness: 0.74,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.30,
    envMapIntensity: 0.62,
  });
  kameMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKameWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKameWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKameWPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wetK = 1.0 - smoothstep(0.0, 0.22, vKameWPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.48, 0.50), wetK * 0.82);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wKR = 1.0 - smoothstep(0.0, 0.20, vKameWPos.y);
        roughnessFactor = mix(roughnessFactor, 0.16, wKR * 0.82);`
      );
  };

  return { group: grp, tobiMat, kameMat };
}

/**
 * Strips the 80 crooked diagonal broken-muntin triangles from shoji_screen_pair.glb's cedar_frame index buffer
 * (preserving 100% of vertex count for exact ContactAO binding!) and returns straight intact replacement bars!
 */
function repairShojiKumikoFrame(geo) {
  const pos = geo.attributes.position;
  const srcIdx = geo.index;
  if (!pos || !srcIdx) return;
  const arr = srcIdx.array;
  const kept = [];
  for (let i = 0; i < arr.length; i += 3) {
    const i0 = arr[i], i1 = arr[i + 1], i2 = arr[i + 2];
    const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
    const bx = pos.getX(i1), by = pos.getY(i1), bz = pos.getZ(i1);
    const cx = pos.getX(i2), cy = pos.getY(i2), cz = pos.getZ(i2);
    const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3;
    let isCrooked = false;
    if (mx > 0.585 && mx < 1.15 && my > 1.245 && my < 1.525 && mz > 0.040 && mz < 0.095) {
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      if (Math.abs(nx / nl) > 0.07 && Math.abs(ny / nl) > 0.07 && Math.abs(nz / nl) < 0.88) {
        isCrooked = true;
      }
    }
    if (!isCrooked) kept.push(i0, i1, i2);
  }
  geo.setIndex(kept);
}

/**
 * Soft radial wet contact-shadow AO decal grounding foreground Hinoki buckets & stools into the wet basalt deck!
 */
let _contactShadowMat = null;
function getContactShadowMat() {
  if (_contactShadowMat) return _contactShadowMat;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(5, 7, 10, 0.72)');
  g.addColorStop(0.55, 'rgba(6, 8, 12, 0.36)');
  g.addColorStop(1.0, 'rgba(6, 8, 12, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  _contactShadowMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return _contactShadowMat;
}

/**
 * Loads all 11 Blender 4.5 .glb models, instantiates the hero scene props, binds per-vertex Contact AO,
 * creates animated Koi fish, Tsukubai pouring water streams, Scree debris + Fallen Maple Leaves + Ferns + Draped Cloth!
 */
export async function buildKomorebiProps(scene, materials, archData, opts = {}) {
  const loader = new GLTFLoader();
  const rootGroup = new THREE.Group();
  rootGroup.name = 'KomorebiBlenderProps';
  scene.add(rootGroup);

  // 1. Load all 11 komorebi-v2 GLBs + 3 Blender 4.5 craft-v3 hero botanical/koi GLBs through 503-proof queue
  const uniqueModels = [...new Set(GLB_PLACEMENTS.map((p) => p.model))];
  const craftModels = ['curled_fern_cluster_v3', 'mossy_boulder_cluster_v3', 'koi_hero_v3'];
  const templates = new Map();
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const totalToLoad = uniqueModels.length + craftModels.length;
  let loadedModels = 0;

  await Promise.all([
    ...uniqueModels.map(async (modelName) => {
      const gltf = await loadGLBQueued(loader, `${MODEL_BASE}/${modelName}.glb`);
      templates.set(modelName, gltf.scene);
      loadedModels++;
      onProgress?.(loadedModels, totalToLoad, modelName);
    }),
    ...craftModels.map(async (modelName) => {
      const gltf = await loadGLBQueued(loader, `${CRAFT_V3_BASE}/${modelName}.glb`);
      templates.set(modelName, gltf.scene);
      loadedModels++;
      onProgress?.(loadedModels, totalToLoad, modelName);
    }),
  ]);

  // Track placed meshes keyed by `${placement.id}::${meshName}` AND ordered list per placementId
  const contactTargetMap = new Map();
  const contactByPlacement = new Map();
  const swayingChochins = [];
  const waterStreamMats = [];
  const spoutWorldPositions = [];
  const lanternLights = [];

  // Pre-build smooth 36-segment Kyoto Tobi-ishi caps + shared dressed granite Kamebara geometry for Torii gates!
  const pondStonesBundle = buildArtisanPondStones(archData);
  const toriiKameProf = [
    new THREE.Vector2(0.405, 0.000),
    new THREE.Vector2(0.395, 0.075),
    new THREE.Vector2(0.355, 0.220),
    new THREE.Vector2(0.295, 0.385),
    new THREE.Vector2(0.252, 0.470),
    new THREE.Vector2(0.220, 0.485),
  ];
  const toriiKameGeo = new THREE.LatheGeometry(toriiKameProf, 36);
  // Tile cylindrical UVs so speckled Kyoto granite grain reads crisply at close range!
  const kUv = toriiKameGeo.attributes.uv;
  if (kUv) {
    for (let i = 0; i < kUv.count; i++) {
      kUv.setXY(i, kUv.getX(i) * 3.5, kUv.getY(i) * 1.4);
    }
    kUv.needsUpdate = true;
  }

  // 2. Place every static Blender hero prop from GLB_PLACEMENTS
  for (let pi = 0; pi < GLB_PLACEMENTS.length; pi++) {
    const p = GLB_PLACEMENTS[pi];
    const tpl = templates.get(p.model);
    if (!tpl) continue;

    const clone = tpl.clone(true);
    clone.name = p.id;
    clone.position.set(p.pos[0], p.pos[1], p.pos[2]);
    clone.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    clone.scale.set(p.scale[0], p.scale[1], p.scale[2]);

    const placedMeshes = [];
    // Clone geometries so every instance owns its own world-baked aContactAO & maple UVs!
    let primIdx = 0;
    clone.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry = child.geometry.clone();

      const origMatName = child.material?.name ?? 'default';
      // Remap Japanese Maple foliage cards into the 3x2 maple_leaf_atlas.webp sprite sheet!
      if (p.model === 'japanese_maple_tree' && origMatName === 'maple_foliage_cards') {
        remapMapleFoliageCardsUV(child.geometry, 701 + pi * 131);
      }
      // Repair torn/curled right-panel paper flap AND crooked diagonal kumiko sticks in shoji_screen_pair.glb!
      if (p.model === 'shoji_screen_pair' && origMatName === 'shoji_paper') {
        repairShojiWashiPaper(child.geometry);
      }
      if (p.model === 'shoji_screen_pair' && origMatName === 'cedar_frame') {
        repairShojiKumikoFrame(child.geometry);
      }

      const customMat = materials.glb[origMatName];
      if (customMat) {
        child.material = customMat;
      }

      // Foliage cards & translucent shoji/lanterns cast crisp shadows!
      child.castShadow = origMatName !== 'lantern_flame_core';
      child.receiveShadow = origMatName !== 'lantern_flame_core' && origMatName !== 'washi_paper';

      // Hide lumpy low-poly tsukubai_kakehi GLB meshes (keeping exact vertex count for ContactAO) -> replaced by museum 64-seg Artisan Tsukubai!
      if (p.model === 'tsukubai_kakehi') {
        child.visible = false;
        child.castShadow = false;
        child.receiveShadow = false;
      }
      // Hide faceted frustum torii_stone_base -> replaced millimeter-exact at local X = ±1.400 by 36-seg dressed Kamebara collars!
      if (p.model === 'shinto_torii' && origMatName === 'torii_stone_base') {
        child.visible = false;
        child.castShadow = false;
        child.receiveShadow = false;
      }

      const meshKey = `${p.id}::${child.name || `mesh_${primIdx}`}`;
      contactTargetMap.set(meshKey, child);
      placedMeshes.push(child);
      primIdx++;
    });
    contactByPlacement.set(p.id, placedMeshes);

    // Mount 64-segment Hand-Carved Kyoto Natsume Granite Tsukubai + Bamboo Kakei + Live Water Pour + Hishaku Ladle!
    if (p.hasWaterSpout) {
      const artisanTsu = buildArtisanTsukubai(materials, waterStreamMats);
      clone.add(artisanTsu);

      // Record world splash point for audio/ripples
      clone.updateMatrixWorld(true);
      const wp = new THREE.Vector3(0, 0.365, 0.04).applyMatrix4(clone.matrixWorld);
      spoutWorldPositions.push(wp);
    }

    // Attach exact-aligned 36-segment dressed Shirakawa granite Kamebara collars at local X = ±1.400 on every Shinto Torii!
    if (p.model === 'shinto_torii') {
      [-1.400, 1.400].forEach((tx) => {
        const km = new THREE.Mesh(toriiKameGeo, pondStonesBundle.kameMat);
        km.position.set(tx, 0.0, 0.0);
        km.castShadow = true;
        km.receiveShadow = true;
        clone.add(km);
      });
    }

    // Add intact straight replacement cedar kumiko muntin bars where the crooked diagonal sticks were stripped on shoji_screen_pair!
    if (p.model === 'shoji_screen_pair') {
      const panelAngle = -Math.atan(0.045321);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.31, 0.014), materials.glb.cedar_frame);
      vBar.position.set(0.618, 1.385, 0.018122 + 0.045321 * 0.618);
      vBar.rotation.y = panelAngle;
      clone.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.014, 0.014), materials.glb.cedar_frame);
      hBar.position.set(0.795, 1.385, 0.018122 + 0.045321 * 0.795);
      hBar.rotation.y = panelAngle;
      clone.add(hBar);
    }

    // Add tight dark wet Contact AO shadow discs directly beneath Hinoki buckets & bath stools so they sit grounded on stone!
    if (p.model === 'hinoki_bucket' || p.model === 'hinoki_stool') {
      const sz = p.model === 'hinoki_stool' ? 0.56 : 0.44;
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * 0.88), getContactShadowMat());
      sh.rotation.x = -Math.PI * 0.5;
      sh.position.set(0, 0.004, 0);
      sh.renderOrder = 2;
      sh.userData.skipWireframe = true;
      clone.add(sh);
    }

    // Track hanging Chochin paper lanterns + thin suspension cord to eave beam
    if (p.isChochin) {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.58, 6),
        materials.glb.lacquer_black
      );
      cord.position.set(0, 0.94, 0);
      clone.add(cord);
      swayingChochins.push({
        obj: clone,
        baseRotZ: p.rot[2],
        baseRotX: p.rot[0],
        phase: pi * 1.9,
      });
    }

    // Collect warm lantern light coordinates for atmosphere.js flickering PointLights
    if (p.isLantern || p.isChochin) {
      lanternLights.push({
        id: p.id,
        x: p.pos[0],
        y: p.pos[1] + (p.flameY ?? 0.8) * p.scale[1],
        z: p.pos[2],
        isChochin: Boolean(p.isChochin),
      });
    }

    rootGroup.add(clone);
  }

  // 2b. Patinated Antique Bronze Shinto Shrine Portal Hardware behind Torii 3 (Z=16.820 — clear of battens!)
  const shrineHardware = new THREE.Group();
  shrineHardware.name = 'SanctuaryDoorBronzeHardware';
  const bronzeMat = materials.glb.torii_bronze;
  // Horizontal carved bronze cross-straps & boss studs (standing cleanly proud of battens at Z=16.822)
  const strapGeo = new THREE.BoxGeometry(3.84, 0.085, 0.018);
  for (const sy of [0.92, 1.66, 2.40]) {
    const strap = new THREE.Mesh(strapGeo, bronzeMat);
    strap.position.set(0.0, sy, 16.822);
    strap.castShadow = true;
    strap.receiveShadow = true;
    shrineHardware.add(strap);
  }
  // Twin sculpted circular bronze shrine door escutcheons & ring-pulls
  const plateGeo = new THREE.CylinderGeometry(0.145, 0.155, 0.022, 20);
  plateGeo.rotateX(Math.PI * 0.5);
  const ringGeo = new THREE.TorusGeometry(0.088, 0.016, 10, 22);
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(plateGeo, bronzeMat);
    plate.position.set(side * 0.34, 1.66, 16.808);
    shrineHardware.add(plate);
    const ring = new THREE.Mesh(ringGeo, bronzeMat);
    ring.position.set(side * 0.34, 1.56, 16.790);
    shrineHardware.add(ring);
  }
  rootGroup.add(shrineHardware);

  // 2c. Museum-Grade Blender 4.5 Craft-v3 Sculpted Curled Ferns & Wet Mossy Boulder Clusters!
  const craftBoulderTpl = templates.get('mossy_boulder_cluster_v3');
  if (craftBoulderTpl) {
    const craftBoulderPlacements = [
      // Framing East & West koi pond shoreline (highly visible from Onsen Hall V0 & Courtyard Torii V1!)
      { pos: [ 5.15, -0.02,  4.05], rotY:  0.65, scale: [0.68, 0.58, 0.66] },
      { pos: [-5.05, -0.02,  3.75], rotY: -1.10, scale: [0.66, 0.54, 0.62] },
      { pos: [-6.15, -0.02,  6.55], rotY:  2.25, scale: [0.82, 0.66, 0.78] },
      { pos: [ 6.15, -0.02,  8.15], rotY: -2.40, scale: [0.76, 0.62, 0.72] },
      // Flanking Sanctuary Terrace & Kasuga Lanterns
      { pos: [-4.45,  0.26, 11.45], rotY:  0.35, scale: [0.72, 0.58, 0.68] },
      { pos: [ 4.55,  0.26, 11.75], rotY: -0.95, scale: [0.74, 0.60, 0.70] },
    ];
    for (let i = 0; i < craftBoulderPlacements.length; i++) {
      const bp = craftBoulderPlacements[i];
      const b = craftBoulderTpl.clone(true);
      b.name = `craft_mossy_boulder_${i}`;
      b.position.set(bp.pos[0], bp.pos[1], bp.pos[2]);
      b.rotation.y = bp.rotY;
      b.scale.set(bp.scale[0], bp.scale[1], bp.scale[2]);
      b.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          const mat = child.material.clone();
          const mName = (mat.name || '').toLowerCase();
          if (mName.includes('moss')) {
            mat.roughness = 0.88;
            mat.envMapIntensity = 0.45;
            mat.color.multiplyScalar(0.92);
          } else {
            // Wet dark Kyoto volcanic granite damp sheen
            mat.roughness = 0.44;
            mat.envMapIntensity = 1.05;
            mat.color.multiplyScalar(0.76);
          }
          if (child.geometry?.attributes?.color) mat.vertexColors = true;
          child.material = mat;
        }
      });
      rootGroup.add(b);
    }
  }

  const craftFernTpl = templates.get('curled_fern_cluster_v3');
  if (craftFernTpl) {
    const craftFernPlacements = [
      // Hero Tsukubai Macro framing (strictly >1.35m clear so ZERO fern frond ever pokes into basin water or stream!)
      { pos: [-5.30, 0.14,  2.25], rotY:  0.40, scale: 0.72 },
      { pos: [-5.15, 0.14,  3.55], rotY:  2.15, scale: 0.74 },
      { pos: [-4.58, 0.14,  3.95], rotY: -1.25, scale: 0.80 },
      // West & East shoreline mossy boulder crevices (visible from Onsen Hall V0!)
      { pos: [-5.35, 0.14,  4.85], rotY:  0.95, scale: 0.88 },
      { pos: [-3.85, 0.12,  4.05], rotY: -0.55, scale: 0.58 },
      { pos: [ 4.82, 0.14,  3.58], rotY:  1.80, scale: 0.82 },
      { pos: [ 5.72, 0.14,  4.65], rotY: -2.10, scale: 0.90 },
      { pos: [ 5.45, 0.14,  8.65], rotY:  0.25, scale: 0.86 },
      { pos: [ 4.35, 0.10,  9.25], rotY: -1.45, scale: 0.66 },
      // Sanctuary terrace flanking Torii 2 & Kasuga stone lanterns
      { pos: [-3.45, 0.34, 11.15], rotY:  0.65, scale: 0.76 },
      { pos: [ 3.45, 0.34, 11.20], rotY: -0.75, scale: 0.76 },
      { pos: [-4.65, 0.34, 13.85], rotY:  1.95, scale: 0.92 },
      { pos: [ 4.85, 0.34, 13.95], rotY: -1.85, scale: 0.88 },
      // Bathhouse NW onsen boulder corner accent
      { pos: [-4.45, 0.24, -5.95], rotY:  0.85, scale: 0.56 },
    ];
    for (let i = 0; i < craftFernPlacements.length; i++) {
      const fp = craftFernPlacements[i];
      const f = craftFernTpl.clone(true);
      f.name = `craft_curled_fern_${i}`;
      f.position.set(fp.pos[0], fp.pos[1], fp.pos[2]);
      f.rotation.y = fp.rotY;
      f.scale.setScalar(fp.scale);
      f.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          const mat = child.material.clone();
          mat.roughness = Math.min(mat.roughness ?? 0.6, 0.56);
          mat.envMapIntensity = 0.72;
          mat.emissive = new THREE.Color(0x162d0a);
          mat.emissiveIntensity = 0.22;
          mat.side = THREE.DoubleSide;
          if (child.geometry?.attributes?.color) mat.vertexColors = true;
          child.material = mat;
        }
      });
      rootGroup.add(f);
    }
  }

  // 2c. Smooth 32-Segment Organic Kyoto River-Stone Tobi-ishi Stepping Stones!
  rootGroup.add(pondStonesBundle.group);

  // 3. Animated Swimming Nishikigoi Koi Fish (9 vivid submerged Blender 4.5 koi_hero_v3.glb w/ underwater caustic dappling!)
  const koiGroup = new THREE.Group();
  koiGroup.name = 'SwimmingKoi';
  const koiTemplate = templates.get('koi_hero_v3');
  const koiInstances = [];
  const koiCausticUniforms = { value: 0 };

  if (koiTemplate) {
    for (let i = 0; i < KOI_CONFIGS.length; i++) {
      const cfg = KOI_CONFIGS[i];
      const koi = koiTemplate.clone(true);
      // koi_hero_v3.glb is 0.65m long, Y-up, forward -Z -> scale nicely to ~0.50-0.62m prized Kyoto Nishikigoi!
      koi.scale.setScalar(cfg.scale * 0.88);

      // Unique Kohaku / Yamabuki / Sanke / Showa calico scales tinted with authentic underwater Beer-Lambert jade & sunlit caustics!
      const koiTex = createKoiPatternTexture(cfg.pattern || 'kohaku', cfg.color, cfg.accent, i + 1);
      const bodyMat = new THREE.MeshStandardMaterial({
        map: koiTex,
        color: 0xcbe8e2, // Subtle Beer-Lambert underwater jade attenuation so fish read truly submerged, never pasted stickers!
        roughness: 0.24,
        metalness: 0.06,
        emissive: new THREE.Color(cfg.color),
        emissiveMap: koiTex,
        emissiveIntensity: 0.11,
        side: THREE.DoubleSide,
      });
      bodyMat.onBeforeCompile = (shader) => {
        shader.uniforms.uKoiTime = koiCausticUniforms;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vKoiWPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKoiWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uKoiTime;\nvarying vec3 vKoiWPos;')
          .replace(
            '#include <dithering_fragment>',
            `float kC = sin(vKoiWPos.x * 11.0 + uKoiTime * 2.4) * cos(vKoiWPos.z * 11.0 - uKoiTime * 1.9);
             float kCaustic = pow(clamp(kC * 0.5 + 0.5, 0.0, 1.0), 3.0) * 0.28;
             float subDepth = clamp(-vKoiWPos.y * 2.2, 0.0, 0.85);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.45, 0.82, 0.78), subDepth * 0.55) + vec3(0.32, 0.36, 0.24) * kCaustic;
             #include <dithering_fragment>`
          );
      };
      const finMat = new THREE.MeshStandardMaterial({
        color: cfg.accent,
        roughness: 0.28,
        metalness: 0.04,
        transparent: true,
        opacity: 0.62,
        emissive: new THREE.Color(cfg.accent),
        emissiveIntensity: 0.08,
        side: THREE.DoubleSide,
      });

      koi.traverse((child) => {
        if (!child.isMesh) return;
        const mName = (child.material?.name || '').toLowerCase();
        if (mName.includes('fin')) {
          child.material = finMat;
          child.renderOrder = 1;
        } else if (mName.includes('eye')) {
          child.material = child.material.clone();
          child.renderOrder = 0;
        } else {
          child.material = bodyMat;
          child.renderOrder = 0;
        }
        child.castShadow = false;
        child.receiveShadow = true;
      });

      koiGroup.add(koi);
      koiInstances.push({ obj: koi, cfg, lastRippleT: 0 });
    }
  }
  rootGroup.add(koiGroup);

  // 4. High-Density Organic Scree, 2,800+ Fallen Autumn Maple Leaves & Courtyard Ferns (scree-cloth.js!)
  const { pool, pond } = LAYOUT;
  const excludeWater = (x, z) => {
    // Exclude sunken onsen bath interior
    if (x > pool.minX - 0.15 && x < pool.maxX + 0.15 && z > pool.minZ - 0.15 && z < pool.maxZ + 0.15) return true;
    // Exclude raised tatami interior for pebbles (keep leaves on deck/courtyard!)
    if (x > 4.45 && z < 2.0) return true;
    // Exclude open koi pond water except near stepping stones/banks
    if (z > pond.minZ + 0.25 && z < pond.maxZ - 0.25 && x > -7.8 && x < 7.8) {
      if (x < -3.3 && z < 5.3) return false;
      if (x > 4.7 && z < 4.8) return false;
      if (x > 4.9 && z > 7.7) return false;
      if (x < -4.5 && z > 8.7) return false;
      return true;
    }
    return false;
  };

  // Sample ground height cleanly for scree & fallen leaves (+10mm lift prevents deck/terrace z-fighting!)
  const sampleScreeY = (x, z) => {
    const fy = archData.sampleFloorY(x, z);
    return Math.max(0.015, fy + 0.010);
  };

  const leafAnchors = [
    // Dense crimson carpet beneath the 3 hero Japanese maple trees!
    { type: 'pile', x: -5.75, z: 5.15, radius: 4.8, height: 0.015, y: 0.14, weight: 4.2 },
    { type: 'pile', x:  6.35, z: 8.35, radius: 4.6, height: 0.015, y: 0.14, weight: 3.8 },
    { type: 'pile', x: -5.10, z: 13.4, radius: 4.4, height: 0.015, y: 0.34, weight: 3.2 },
    // Courtyard entry apron, tsukubai garden, and sanctuary Torii terrace
    { type: 'rect', minX: -8.0, maxX: 8.0, minZ: 1.8, maxZ: 3.65, y: 0.14, weight: 2.2 },
    { type: 'rect', minX: -9.8, maxX: 9.8, minZ: 10.7, maxZ: 16.5, y: 0.34, weight: 2.8 },
    // Wind-blown fallen maple leaves drifting inside the open bathhouse veranda threshold!
    { type: 'rect', minX: -7.8, maxX: 4.0, minZ: -1.1, maxZ: 2.1, y: 0.24, weight: 1.4 },
    { type: 'wall', x0: -8.5, z0: -8.5, x1: -8.5, z1: 2.0, normalX: 1, normalZ: 0, spread: 1.8, y: 0.24, weight: 0.8 },
  ];

  // 6 instanced maple leaf layers (1 per sprite cell of maple_leaf_atlas.webp -> 2,880 total leaves!)
  const leafConfigs = [];
  for (let cell = 0; cell < 6; cell++) {
    leafConfigs.push({
      name: `fallen_maple_leaves_${cell}`,
      geometry: makeAtlasLeafGeo(cell),
      material: materials.extras.fallenLeaves,
      count: 480,
      seed: 1000 + cell * 197,
      anchors: leafAnchors,
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.55,
      scaleMax: 1.38,
      tiltMax: 0.09,
      colorJitter: 0.12,
      castShadow: false,
      receiveShadow: true,
      maxDistance: 36,
    });
  }

  // Plus ~220 floating crimson maple leaves resting softly right on the koi pond mirror surface!
  const floatingLeafAnchors = [
    { type: 'rect', minX: -6.8, maxX: 6.8, minZ: 3.9, maxZ: 10.2, y: 0.008, weight: 1.0 },
  ];
  const excludeDryLandForPond = (x, z) => {
    const fy = archData.sampleFloorY(x, z);
    return fy > -0.15; // only place on open koi pond water!
  };
  leafConfigs.push({
    name: 'floating_pond_leaves',
    geometry: makeAtlasLeafGeo(1),
    material: materials.extras.fallenLeaves,
    count: 220,
    seed: 2222,
    anchors: floatingLeafAnchors,
    exclude: excludeDryLandForPond,
    sampleHeight: () => 0.014,
    scaleMin: 0.58,
    scaleMax: 1.15,
    tiltMax: 0.02,
    colorJitter: 0.14,
    castShadow: false,
    receiveShadow: true,
    maxDistance: 32,
  });

  // 1,600+ Wet Volcanic Basalt Pebbles, Stone Scree & Fallen Shikkui Plaster Flakes along walls & plinths!
  const wallAndEdgeAnchors = [
    // Bathhouse perimeter walls & pool coping base
    { type: 'wall', x0: -8.55, z0: -8.6, x1: -8.55, z1: 2.0, normalX: 1, normalZ: 0, spread: 1.25, y: 0.24, weight: 1.8 },
    { type: 'wall', x0: -8.5, z0: -8.75, x1: 4.2, z1: -8.75, normalX: 0, normalZ: 1, spread: 1.15, y: 0.24, weight: 1.4 },
    // Courtyard perimeter plaster walls & moss garden banks
    { type: 'wall', x0: -10.6, z0: 2.2, x1: -10.6, z1: 16.8, normalX: 1, normalZ: 0, spread: 2.2, y: 0.14, weight: 2.6 },
    { type: 'wall', x0:  10.6, z0: 2.2, x1:  10.6, z1: 16.8, normalX: -1, normalZ: 0, spread: 2.2, y: 0.14, weight: 2.6 },
    { type: 'wall', x0: -10.6, z0: 16.8, x1: 10.6, z1: 16.8, normalX: 0, normalZ: -1, spread: 2.4, y: 0.34, weight: 2.4 },
    // Tsukubai & Lantern stone bases
    { type: 'plinth', x: -4.05, z: 2.75, radius: 0.55, spread: 1.45, y: 0.14, weight: 1.8 },
    { type: 'plinth', x: -2.85, z: 11.45, radius: 0.45, spread: 1.20, y: 0.34, weight: 1.2 },
    { type: 'plinth', x:  2.85, z: 11.45, radius: 0.45, spread: 1.20, y: 0.34, weight: 1.2 },
    { type: 'plinth', x: -5.75, z: 5.15, radius: 0.65, spread: 2.0, y: 0.14, weight: 1.6 },
    { type: 'plinth', x:  6.35, z: 8.35, radius: 0.65, spread: 2.0, y: 0.14, weight: 1.6 },
  ];

  const debrisConfigs = [
    ...leafConfigs,
    {
      name: 'wet_volcanic_pebbles',
      kind: 'pebble',
      material: materials.extras.wetPebbles,
      count: 1150,
      seed: 3301,
      anchors: wallAndEdgeAnchors,
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.65,
      scaleMax: 1.85,
      tiltMax: 0.30,
      colorJitter: 0.16,
      castShadow: false,
      receiveShadow: true,
      maxDistance: 32,
    },
    {
      name: 'moss_stone_chunks',
      kind: 'rubbleChunk',
      material: materials.extras.mossChunks,
      count: 260,
      seed: 4409,
      anchors: wallAndEdgeAnchors,
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.55,
      scaleMax: 1.55,
      tiltMax: 0.38,
      colorJitter: 0.14,
      castShadow: true,
      receiveShadow: true,
      maxDistance: 30,
    },
    {
      name: 'fallen_shikkui_plaster_flakes',
      kind: 'plasterFlake',
      material: materials.extras.plasterChips,
      count: 340,
      seed: 5517,
      anchors: wallAndEdgeAnchors.slice(0, 5),
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.60,
      scaleMax: 1.45,
      tiltMax: 0.08,
      colorJitter: 0.10,
      castShadow: false,
      receiveShadow: true,
      maxDistance: 28,
    },
    // 380 Lush Multi-Tier Curled Woodland Fern Rosettes nestled around boulders, tsukubai, maples, lanterns & walls!
    {
      name: 'courtyard_fern_tufts',
      geometry: makeFernTuftGeo(),
      material: materials.extras.fernFoliage,
      count: 380,
      seed: 6623,
      anchors: [
        // Dense lush framing around courtyard Tsukubai & West mossy boulders (Macro DoF hero zone!)
        { type: 'plinth', x: -4.45, z: 3.15, radius: 0.65, spread: 1.85, y: 0.14, weight: 3.6 },
        { type: 'plinth', x: -5.05, z: 3.75, radius: 0.55, spread: 1.65, y: 0.14, weight: 2.6 },
        { type: 'plinth', x: -5.75, z: 5.15, radius: 0.62, spread: 2.65, y: 0.14, weight: 3.4 },
        { type: 'plinth', x: -6.85, z: 7.45, radius: 0.65, spread: 2.15, y: 0.14, weight: 2.2 },
        // East shoreline mossy boulders & East Japanese Maple bank (highly visible in Onsen Hall V0!)
        { type: 'plinth', x:  5.45, z: 4.15, radius: 0.55, spread: 1.95, y: 0.14, weight: 3.4 },
        { type: 'plinth', x:  6.35, z: 8.35, radius: 0.62, spread: 2.65, y: 0.14, weight: 3.2 },
        { type: 'plinth', x:  4.95, z: 9.35, radius: 0.48, spread: 1.55, y: 0.14, weight: 2.0 },
        // Sanctuary terrace boulders, Kasuga lanterns & Torii approach edges
        { type: 'plinth', x: -5.10, z: 13.4, radius: 0.58, spread: 2.40, y: 0.34, weight: 2.6 },
        { type: 'plinth', x:  4.65, z: 12.2, radius: 0.58, spread: 2.10, y: 0.34, weight: 2.2 },
        { type: 'plinth', x: -3.25, z: 11.4, radius: 0.45, spread: 1.35, y: 0.34, weight: 1.8 },
        { type: 'plinth', x:  3.25, z: 11.4, radius: 0.45, spread: 1.35, y: 0.34, weight: 1.8 },
        // Perimeter Kyoto garden plaster walls
        { type: 'wall', x0: -10.5, z0: 2.5, x1: -10.5, z1: 16.5, normalX: 1, normalZ: 0, spread: 2.15, y: 0.14, weight: 2.6 },
        { type: 'wall', x0:  10.5, z0: 2.5, x1:  10.5, z1: 16.5, normalX: -1, normalZ: 0, spread: 2.15, y: 0.14, weight: 2.6 },
        { type: 'wall', x0: -10.2, z0: 16.7, x1: -2.4, z1: 16.7, normalX: 0, normalZ: -1, spread: 1.95, y: 0.34, weight: 1.8 },
        { type: 'wall', x0:   2.4, z0: 16.7, x1: 10.2, z1: 16.7, normalX: 0, normalZ: -1, spread: 1.95, y: 0.34, weight: 1.8 },
        // Subtle indoor NW bathhouse fern accent next to pool boulders & indoor tsukubai
        { type: 'plinth', x: -4.25, z: -6.35, radius: 0.40, spread: 0.95, y: 0.24, weight: 1.1 },
      ],
      exclude: (x, z) => {
        if (excludeWater(x, z)) return true;
        // Keep 1.35m unobstructed macro halo around Tsukubai basin so ZERO 1.2m fern frond ever penetrates the basin water!
        if (Math.hypot(x - (-4.05), z - 2.75) < 1.35) return true;
        if (Math.hypot(x - (-3.45), z - 2.28) < 1.22) return true;
        return false;
      },
      sampleHeight: sampleScreeY,
      scaleMin: 0.78,
      scaleMax: 1.62,
      tiltMax: 0.16,
      colorJitter: 0.18,
      castShadow: true,
      receiveShadow: true,
      maxDistance: 38,
    },
  ];

  const screeGroup = createScreeScatterer(debrisConfigs);
  rootGroup.add(screeGroup);

  // 5. Offline Verlet-Simulated Draped Woven Onsen Linen Towels (scree-cloth.js!)
  // Towel 1: Draped organically over Hinoki Stool 1 beside the steaming onsen pool coping (2.65, 0.24, -0.32)!
  const towelStool = createDrapedCloth({
    name: 'OnsenLinenTowel_Stool',
    width: 0.56,
    depth: 0.42,
    segX: 22,
    segZ: 18,
    startY: 0.36,
    material: materials.extras.linenTowel,
    seed: 314,
    steps: 190,
    colliders: [
      { type: 'box', cx: 0, cy: 0.14, cz: 0, width: 0.36, height: 0.28, depth: 0.24, padding: 0.012 },
      { type: 'floor', y: 0.0, padding: 0.008 },
    ],
  });
  towelStool.position.set(2.65, 0.24, -0.32);
  towelStool.rotation.y = -0.28;
  rootGroup.add(towelStool);

  // Towel 2: Draped softly over the elevated Engawa wooden balustrade rail (4.55, 0.56, -7.0)!
  const towelRail = createDrapedCloth({
    name: 'OnsenLinenTowel_EngawaRail',
    width: 0.48,
    depth: 0.74,
    segX: 20,
    segZ: 24,
    startY: 0.86,
    material: materials.extras.linenTowel,
    seed: 628,
    steps: 200,
    colliders: [
      { type: 'box', cx: 0, cy: 0.72, cz: 0, width: 0.18, height: 0.09, depth: 1.8, padding: 0.012 },
      { type: 'floor', y: 0.0, padding: 0.01 },
    ],
  });
  towelRail.position.set(4.55, 0.56, -6.95);
  rootGroup.add(towelRail);

  /**
   * Binds exact baked per-vertex Contact AO (contact_ao.bin.gz + contact_manifest.json)
   * onto every static Blender .glb hero prop mesh & volume-lit boulder mesh!
   */
  function applyContactAO(contactAO, manifest, extraNamedMeshes = []) {
    if (!contactAO || !manifest?.entries) return 0;
    const lookup = new Map(contactTargetMap);
    for (const m of extraNamedMeshes) {
      if (m?.name) lookup.set(m.name, m);
    }

    const usedMeshes = new Set();
    let boundCount = 0;
    for (const entry of manifest.entries) {
      let mesh = lookup.get(entry.key);
      // Fallback: match by placement ID + exact vertex count if GLTFLoader sanitized mesh name
      if (!mesh || usedMeshes.has(mesh)) {
        const sep = entry.key.indexOf('::');
        if (sep > 0) {
          const pId = entry.key.slice(0, sep);
          const list = contactByPlacement.get(pId);
          if (list) {
            mesh = list.find((m) => !usedMeshes.has(m) && m.geometry?.attributes?.position?.count === entry.count);
          }
        }
      }
      if (!mesh?.geometry?.attributes?.position) continue;
      const vc = mesh.geometry.attributes.position.count;
      if (vc !== entry.count) continue;
      if (entry.offset + vc > contactAO.count) continue;

      usedMeshes.add(mesh);
      mesh.geometry.setAttribute('aContactAO', contactAO.createAttribute(entry.offset, vc));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const al = mat?.userData?.afterlight;
        const u = al?.uniforms;
        if (u?.uContactAoStrength) {
          u.uContactAoStrength.value = al.opts?.contactAoStrength ?? 1.0;
        }
      }
      boundCount++;
    }
    return boundCount;
  }

  /**
   * Per-frame animation update: swimming koi fish, swaying chochin lanterns, flowing tsukubai streams,
   * and scree distance culling!
   */
  function update(time, cameraPos, addWaterRipple = null) {
    // 1. Animate pouring crystalline bamboo water streams, basin ripples & submerged koi caustics
    koiCausticUniforms.value = time;
    for (let i = 0; i < waterStreamMats.length; i++) {
      waterStreamMats[i].uniforms.uTime.value = time;
    }

    // 2. Gentle Kyoto mountain breeze sway on hanging chochin lanterns
    for (let i = 0; i < swayingChochins.length; i++) {
      const c = swayingChochins[i];
      c.obj.rotation.z = c.baseRotZ + Math.sin(time * 1.15 + c.phase) * 0.032;
      c.obj.rotation.x = c.baseRotX + Math.cos(time * 0.85 + c.phase * 1.3) * 0.022;
    }

    // 3. Smoothly swimming Nishikigoi koi fish beneath the pond surface (+ subtle wake ripples!)
    for (let i = 0; i < koiInstances.length; i++) {
      const k = koiInstances[i];
      const { cx, cz, rx, rz, y, speed, phase } = k.cfg;
      const ang = time * speed + phase;
      const x = cx + Math.cos(ang) * rx;
      const z = cz + Math.sin(ang) * rz;
      const dx = -Math.sin(ang) * rx * speed;
      const dz =  Math.cos(ang) * rz * speed;
      // koi_hero_v3.glb is forward -Z -> add Math.PI so carp swims nose-first along velocity (dx, dz)!
      const heading = Math.atan2(dx, dz) + Math.PI;

      k.obj.position.set(x, y + Math.sin(time * 1.4 + phase) * 0.014, z);
      // Graceful carp body swim wiggle
      k.obj.rotation.set(
        Math.sin(time * 2.2 + phase) * 0.03,
        heading + Math.sin(time * 5.2 + phase) * 0.085,
        Math.sin(time * 2.6 + phase) * 0.04
      );

      if (addWaterRipple && time - k.lastRippleT > 2.4 + (i % 3) * 0.6) {
        k.lastRippleT = time;
        addWaterRipple(x, z, 0.28);
      }
    }

    // 4. Distance culling on scree layers
    screeGroup.update(cameraPos);
  }

  return {
    rootGroup,
    screeGroup,
    lanternLights,
    spoutWorldPositions,
    applyContactAO,
    update,
  };
}
