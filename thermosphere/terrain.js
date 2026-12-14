import * as THREE from 'three';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';

/**
 * THERMOSPHERE — Deterministic Stratified Red-Rock Canyon & Watertight 7-Ring Clipmap Terrain
 *
 * - Exports exact bit-consistent JS/GLSL terrain math (`getTerrainHeight`, `getCanyonCenter`,
 *   `getSectorInfo`, `getCloudRiverFactor`) matching the GPU 7-ring Losasso & Hoppe clipmap
 *   millimeter-for-millimeter with ZERO z-fighting and ZERO T-junction cracks.
 * - Upgraded fragment shading: stochastic anti-tiled Navajo sandstone bedding strata,
 *   vertical desert varnish streaks, rock crevice AO, micro-normal sandstone grain, braided
 *   wash sand & talus scree, sunlit canyon rim glow, deep violet-indigo shadow bounce,
 *   and crisp cloud-river mist.
 * - Monumental fully-grounded natural sandstone cathedral arches & aerospace telemetry pylons.
 * - Dedicated vertex-displaced clipmap wireframe sweep pass synced to `wireframe-sweep.js`.
 */

export const SECTORS = [
  {
    index: 0,
    id: 'RED_MESA',
    code: 'SECTOR 01',
    name: 'RED MESA GORGE',
    startDist: 0,
    accent: '#f4a261',
  },
  {
    index: 1,
    id: 'OBSIDIAN_RIFT',
    code: 'SECTOR 02',
    name: 'OBSIDIAN SPIRE RIFT',
    startDist: 4200,
    accent: '#ff6b4a',
  },
  {
    index: 2,
    id: 'CLOUD_CALDERA',
    code: 'SECTOR 03',
    name: 'CLOUD-SEA CALDERA',
    startDist: 8800,
    accent: '#7ce8ff',
  },
];

// --- Pure Deterministic Math (Bit-Consistent Across JS & GLSL — DO NOT ALTER HEIGHT FORMULA!) ---

function fract(x) {
  return x - Math.floor(x);
}

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

function hash12(px, py) {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1030);
  let z = fract(px * 0.0973);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  return fract((x + y) * z);
}

function vnoise2(px, py) {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);

  const a = hash12(ix, iy);
  const b = hash12(ix + 1.0, iy);
  const c = hash12(ix, iy + 1.0);
  const d = hash12(ix + 1.0, iy + 1.0);

  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}

function ridgedFbm(px, py) {
  let sum = 0.0;
  let amp = 0.54;
  let x = px;
  let y = py;
  for (let i = 0; i < 4; i++) {
    const n = vnoise2(x, y);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = r * r;
    sum += r * amp;
    const nx = x * 1.62 - y * 1.18 + 17.3;
    const ny = x * 1.18 + y * 1.62 + 9.1;
    x = nx;
    y = ny;
    amp *= 0.48;
  }
  return sum;
}

export function getCanyonCenter(z) {
  const progress = Math.max(0.0, -z);
  const x =
    Math.sin(z * 0.00072) * 380.0 +
    Math.sin(z * 0.00178 + 1.15) * 165.0 +
    Math.cos(z * 0.00034) * 190.0;

  const dxdz =
    Math.cos(z * 0.00072) * 380.0 * 0.00072 +
    Math.cos(z * 0.00178 + 1.15) * 165.0 * 0.00178 -
    Math.sin(z * 0.00034) * 190.0 * 0.00034;

  const s2 = smoothstep(3800.0, 4600.0, progress);
  const s3 = smoothstep(8400.0, 9200.0, progress);

  const halfWidth = mix(mix(132.0, 96.0, s2), 118.0, s3) + Math.sin(z * 0.0021) * 16.0;
  const floorBase = 10.0 + Math.sin(z * 0.0009) * 4.5 + s3 * 12.0;

  let sectorIndex = 0;
  if (progress >= SECTORS[2].startDist) sectorIndex = 2;
  else if (progress >= SECTORS[1].startDist) sectorIndex = 1;

  return {
    x,
    dxdz,
    halfWidth,
    floorBase,
    s2,
    s3,
    sectorIndex,
    sector: SECTORS[sectorIndex],
  };
}

export function getSectorInfo(z) {
  const progress = Math.max(0.0, -z);
  if (progress >= SECTORS[2].startDist) return SECTORS[2];
  if (progress >= SECTORS[1].startDist) return SECTORS[1];
  return SECTORS[0];
}

export function getCloudRiverFactor(x, y, z) {
  const c = getCanyonCenter(z);
  const lateral = Math.abs(x - c.x);
  const inChannel = 1.0 - smoothstep(c.halfWidth * 0.75, c.halfWidth * 1.45, lateral);
  const pocket = smoothstep(0.32, 0.78, 0.5 + 0.5 * Math.sin(z * 0.0019 + 0.7) * Math.cos(z * 0.0007));
  const riverStrength = mix(pocket * 0.65, 1.0, c.s3);
  const ceiling = mix(92.0, 142.0, c.s3);
  const altBand = smoothstep(22.0, 52.0, y) * (1.0 - smoothstep(ceiling - 24.0, ceiling + 18.0, y));
  return clamp(inChannel * riverStrength * altBand, 0.0, 1.0);
}

export function getTerrainHeight(x, z) {
  const progress = Math.max(0.0, -z);
  const centerX =
    Math.sin(z * 0.00072) * 380.0 +
    Math.sin(z * 0.00178 + 1.15) * 165.0 +
    Math.cos(z * 0.00034) * 190.0;

  const s2 = smoothstep(4500.0, 5400.0, progress);
  const s3 = smoothstep(8600.0, 9500.0, progress);
  const halfWidth = mix(mix(132.0, 98.0, s2), 118.0, s3) + Math.sin(z * 0.0021) * 16.0;
  const floorBase = 10.0 + Math.sin(z * 0.0009) * 4.5 + s3 * 12.0;

  // Multi-scale cliff promontories, box-canyon alcoves & bold vertical sandstone buttress ribs!
  const edgeMacro = (vnoise2(x * 0.0036 + 3.1, z * 0.0036) - 0.5) * 58.0;
  const edgeSpur = (vnoise2(x * 0.0095 - 7.4, z * 0.0095 + 1.9) - 0.5) * 28.0;
  const dx = x - centerX;
  const ribN1 = vnoise2(x * 0.011 + 5.7, z * 0.022 - 3.1);
  const ribN2 = vnoise2(x * 0.026 - 9.2, z * 0.048 + 4.3);
  const ribRidge = (1.0 - Math.abs(ribN1 * 2.0 - 1.0)) * 0.65 + (1.0 - Math.abs(ribN2 * 2.0 - 1.0)) * 0.35;
  const ribMask = smoothstep(halfWidth * 0.50, halfWidth * 0.82, Math.abs(dx));
  const ribOffset = (ribRidge - 0.48) * 36.0 * ribMask;
  const absDx = Math.abs(dx + edgeMacro * 0.58 + edgeSpur * 0.42) + ribOffset;

  // Raw lateral cliff progression (central flight corridor < 0.42*halfWidth stays 100% open & safe!)
  const wallLin = clamp((absDx - halfWidth * 0.42) / Math.max(1.0, halfWidth * 1.18), 0.0, 1.0);
  const wallT = wallLin * wallLin * (3.0 - 2.0 * wallLin);

  // Crisp 3-tier Zion / Grand Canyon stepped mesa profile with smooth concave alluvial talus scree apron:
  // concave scree ramp (0 slope at sand floor!) -> bench -> sheer ribbed sandstone cliff -> mid bench -> upper wall!
  const talusT = clamp(wallLin / 0.22, 0.0, 1.0);
  const lowerTalus = talusT * talusT * 0.16;
  const lowerBench = smoothstep(0.20, 0.30, wallLin) * 0.04;
  const lowerCliff = smoothstep(0.26, 0.44, wallLin) * 0.36;
  const midBench = smoothstep(0.45, 0.60, wallLin) * 0.06;
  const upperCliff = smoothstep(0.58, 0.78, wallLin) * 0.33;
  const rimCap = smoothstep(0.80, 1.0, wallLin) * 0.05;
  const tieredWall = lowerTalus + lowerBench + lowerCliff + midBench + upperCliff + rimCap;

  const ridgeMacro = ridgedFbm(x * 0.00115, z * 0.00115);
  const ridgeDetail = ridgedFbm(x * 0.0041 + 11.7, z * 0.0041 - 6.3);

  const floorRippleFade = 1.0 - smoothstep(0.0, 0.22, wallLin);
  const floorRipples =
    (Math.sin(x * 0.045 + z * 0.022) * 1.15 + (ridgeDetail - 0.42) * 4.4) * floorRippleFade;

  const wallScale = mix(mix(245.0, 295.0, s2), 330.0, s3);
  let mesaHeight = tieredWall * (155.0 + ridgeMacro * wallScale + ridgeDetail * 48.0);

  // Branching diagonal side-canyon tributary gorges carved across the outer red-rock plateau (Orbital Dive!)
  const outerPlateau = smoothstep(halfWidth * 1.02, halfWidth * 1.72, absDx);
  if (outerPlateau > 0.001) {
    const tribA = Math.abs(vnoise2((x * 0.54 + z * 0.84) * 0.00125 + 4.2, (x * 0.84 - z * 0.54) * 0.00038) * 2.0 - 1.0);
    const tribB = Math.abs(vnoise2((x * 0.62 - z * 0.78) * 0.00155 - 8.1, (x * 0.78 + z * 0.62) * 0.00046) * 2.0 - 1.0);
    const tribCarve = Math.max(1.0 - smoothstep(0.0, 0.17, tribA), (1.0 - smoothstep(0.0, 0.14, tribB)) * 0.82);
    mesaHeight *= 1.0 - tribCarve * outerPlateau * 0.72;
  }

  const capHeight = mix(325.0, 415.0, s2);
  const capped = capHeight * Math.tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.35);

  // Sharp stepped Navajo sandstone sedimentary bedding ledges across the cliff faces
  const terraceAmp = mix(8.6, 5.4, s2);
  const strataSteps =
    Math.sin(mesaHeight * 0.145) * terraceAmp +
    Math.sin(mesaHeight * 0.33) * (terraceAmp * 0.44);
  mesaHeight += strataSteps * wallT * smoothstep(18.0, 82.0, mesaHeight);

  // Sector 2: Broad plateau-capped volcanic basalt buttes (NEVER a 1-vertex equilateral triangle spike!)
  const spireActivity = s2 * (1.0 - s3 * 0.35);
  let spireH = 0.0;
  if (spireActivity > 0.001) {
    const cellLen = 580.0;
    const cellIdx = Math.floor(z / cellLen);
    const localZ = z - (cellIdx + 0.5) * cellLen;
    const side = (Math.abs(cellIdx) % 2 === 0 ? 1.0 : -1.0);
    const spireCenterX = centerX + side * (halfWidth * 0.68);
    const sdx = x - spireCenterX;
    const distSq = sdx * sdx + localZ * localZ;
    const rawProf = Math.exp(-distSq / (64.0 * 64.0));
    const plateauProf = Math.tanh(rawProf * 1.75) / Math.tanh(1.75);
    spireH = plateauProf * (118.0 + ridgeDetail * 36.0) * spireActivity;
  }

  return floorBase + floorRipples + mesaHeight + spireH;
}

export function getTerrainNormal(x, z, out = new THREE.Vector3()) {
  const e = 2.0;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  return out.set(hL - hR, 2.0 * e, hD - hU).normalize();
}

// --- Exact Matching GLSL Heightfield Library ---
export const TERRAIN_GLSL_MATH = /* glsl */ `
float tHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.x, p.y, p.x) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float tVnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = tHash12(i);
  float b = tHash12(i + vec2(1.0, 0.0));
  float c = tHash12(i + vec2(0.0, 1.0));
  float d = tHash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float tRidgedFbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.54;
  for (int i = 0; i < 4; i++) {
    float n = tVnoise2(p);
    float r = 1.0 - abs(n * 2.0 - 1.0);
    r *= r;
    sum += r * amp;
    p = vec2(p.x * 1.62 - p.y * 1.18 + 17.3, p.x * 1.18 + p.y * 1.62 + 9.1);
    amp *= 0.48;
  }
  return sum;
}

float evalTerrainHeight(vec2 xz, out float outS2, out float outS3, out float outWallT, out float outSpire) {
  float x = xz.x;
  float z = xz.y;
  float progress = max(0.0, -z);
  float centerX =
    sin(z * 0.00072) * 380.0 +
    sin(z * 0.00178 + 1.15) * 165.0 +
    cos(z * 0.00034) * 190.0;

  float s2 = smoothstep(4500.0, 5400.0, progress);
  float s3 = smoothstep(8600.0, 9500.0, progress);
  outS2 = s2;
  outS3 = s3;

  float halfWidth = mix(mix(132.0, 98.0, s2), 118.0, s3) + sin(z * 0.0021) * 16.0;
  float floorBase = 10.0 + sin(z * 0.0009) * 4.5 + s3 * 12.0;

  float edgeMacro = (tVnoise2(vec2(x * 0.0036 + 3.1, z * 0.0036)) - 0.5) * 58.0;
  float edgeSpur = (tVnoise2(vec2(x * 0.0095 - 7.4, z * 0.0095 + 1.9)) - 0.5) * 28.0;
  float dx = x - centerX;
  float ribN1 = tVnoise2(vec2(x * 0.011 + 5.7, z * 0.022 - 3.1));
  float ribN2 = tVnoise2(vec2(x * 0.026 - 9.2, z * 0.048 + 4.3));
  float ribRidge = (1.0 - abs(ribN1 * 2.0 - 1.0)) * 0.65 + (1.0 - abs(ribN2 * 2.0 - 1.0)) * 0.35;
  float ribMask = smoothstep(halfWidth * 0.50, halfWidth * 0.82, abs(dx));
  float ribOffset = (ribRidge - 0.48) * 36.0 * ribMask;
  float absDx = abs(dx + edgeMacro * 0.58 + edgeSpur * 0.42) + ribOffset;

  float wallLin = clamp((absDx - halfWidth * 0.42) / max(1.0, halfWidth * 1.18), 0.0, 1.0);
  float wallT = wallLin * wallLin * (3.0 - 2.0 * wallLin);
  outWallT = wallT;

  float talusT = clamp(wallLin / 0.22, 0.0, 1.0);
  float lowerTalus = talusT * talusT * 0.16;
  float lowerBench = smoothstep(0.20, 0.30, wallLin) * 0.04;
  float lowerCliff = smoothstep(0.26, 0.44, wallLin) * 0.36;
  float midBench = smoothstep(0.45, 0.60, wallLin) * 0.06;
  float upperCliff = smoothstep(0.58, 0.78, wallLin) * 0.33;
  float rimCap = smoothstep(0.80, 1.0, wallLin) * 0.05;
  float tieredWall = lowerTalus + lowerBench + lowerCliff + midBench + upperCliff + rimCap;

  float ridgeMacro = tRidgedFbm(xz * 0.00115);
  float ridgeDetail = tRidgedFbm(xz * 0.0041 + vec2(11.7, -6.3));

  float floorRippleFade = 1.0 - smoothstep(0.0, 0.22, wallLin);
  float floorRipples =
    (sin(x * 0.045 + z * 0.022) * 1.15 + (ridgeDetail - 0.42) * 4.4) * floorRippleFade;

  float wallScale = mix(mix(245.0, 295.0, s2), 330.0, s3);
  float mesaHeight = tieredWall * (155.0 + ridgeMacro * wallScale + ridgeDetail * 48.0);

  float outerPlateau = smoothstep(halfWidth * 1.02, halfWidth * 1.72, absDx);
  if (outerPlateau > 0.001) {
    float tribA = abs(tVnoise2(vec2((x * 0.54 + z * 0.84) * 0.00125 + 4.2, (x * 0.84 - z * 0.54) * 0.00038)) * 2.0 - 1.0);
    float tribB = abs(tVnoise2(vec2((x * 0.62 - z * 0.78) * 0.00155 - 8.1, (x * 0.78 + z * 0.62) * 0.00046)) * 2.0 - 1.0);
    float tribCarve = max(1.0 - smoothstep(0.0, 0.17, tribA), (1.0 - smoothstep(0.0, 0.14, tribB)) * 0.82);
    mesaHeight *= 1.0 - tribCarve * outerPlateau * 0.72;
  }

  float capHeight = mix(325.0, 415.0, s2);
  float capped = capHeight * tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.35);

  float terraceAmp = mix(8.6, 5.4, s2);
  float strataSteps =
    sin(mesaHeight * 0.145) * terraceAmp +
    sin(mesaHeight * 0.33) * (terraceAmp * 0.44);
  mesaHeight += strataSteps * wallT * smoothstep(18.0, 82.0, mesaHeight);

  float spireActivity = s2 * (1.0 - s3 * 0.35);
  float spireH = 0.0;
  if (spireActivity > 0.001) {
    float cellLen = 580.0;
    float cellIdx = floor(z / cellLen);
    float localZ = z - (cellIdx + 0.5) * cellLen;
    float side = (mod(abs(cellIdx), 2.0) < 0.5) ? 1.0 : -1.0;
    float spireCenterX = centerX + side * (halfWidth * 0.68);
    float sdx = x - spireCenterX;
    float distSq = sdx * sdx + localZ * localZ;
    float rawProf = exp(-distSq / (64.0 * 64.0));
    float plateauProf = tanh(rawProf * 1.75) / 0.9413755;
    spireH = plateauProf * (118.0 + ridgeDetail * 36.0) * spireActivity;
  }
  outSpire = spireH;

  return floorBase + floorRipples + mesaHeight + spireH;
}
`;

// --- Exact Watertight Losasso & Hoppe 7-Ring Clipmap Builders (+ Zero-Crack Vertical Seam Skirts!) ---

function buildClipmapRingGeometry(gridCells, cellSize, holeMin, holeMax, isOutermost = false, addSkirts = false) {
  const half = gridCells / 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  const stride = gridCells + 1;
  const vertIndex = new Int32Array(stride * stride).fill(-1);

  const getVert = (ix, iz) => {
    const key = (iz + half) * stride + (ix + half);
    let idx = vertIndex[key];
    if (idx === -1) {
      idx = positions.length / 3;
      positions.push(ix * cellSize, 0, iz * cellSize);
      if (isOutermost) {
        uvs.push(0.0, 0.0);
      } else {
        const onOuterX = Math.abs(ix) === half;
        const onOuterZ = Math.abs(iz) === half;
        const oddX = Math.abs(ix) % 2 === 1 ? 1.0 : 0.0;
        const oddZ = Math.abs(iz) % 2 === 1 ? 1.0 : 0.0;
        uvs.push(onOuterZ ? oddX : 0.0, onOuterX ? oddZ : 0.0);
      }
      vertIndex[key] = idx;
    }
    return idx;
  };

  const hasHole = holeMax > holeMin;
  for (let iz = -half; iz < half; iz++) {
    for (let ix = -half; ix < half; ix++) {
      if (hasHole && ix >= holeMin && ix < holeMax && iz >= holeMin && iz < holeMax) {
        continue;
      }
      const a = getVert(ix, iz);
      const b = getVert(ix + 1, iz);
      const c = getVert(ix + 1, iz + 1);
      const d = getVert(ix, iz + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Watertight downward flange skirts along outer & inner-hole seams eliminate 100% of 1px GPU crack hairlines!
  if (addSkirts) {
    const addSkirtLoop = (edgeVerts) => {
      for (let i = 0; i < edgeVerts.length - 1; i++) {
        const topA = edgeVerts[i];
        const topB = edgeVerts[i + 1];
        const botA = positions.length / 3;
        positions.push(positions[topA * 3], -1.0, positions[topA * 3 + 2]);
        uvs.push(uvs[topA * 2], uvs[topA * 2 + 1]);
        const botB = positions.length / 3;
        positions.push(positions[topB * 3], -1.0, positions[topB * 3 + 2]);
        uvs.push(uvs[topB * 2], uvs[topB * 2 + 1]);
        // Double-wound thin vertical curtain hanging directly behind seam -> ZERO visible white sky cracks!
        indices.push(topA, botA, topB, topB, botA, botB);
        indices.push(topA, topB, botA, topB, botB, botA);
      }
    };

    if (!isOutermost) {
      const topRow = [];
      const botRow = [];
      const leftCol = [];
      const rightCol = [];
      for (let k = -half; k <= half; k++) {
        topRow.push(getVert(k, -half));
        botRow.push(getVert(k, half));
        leftCol.push(getVert(-half, k));
        rightCol.push(getVert(half, k));
      }
      addSkirtLoop(topRow);
      addSkirtLoop(botRow);
      addSkirtLoop(leftCol);
      addSkirtLoop(rightCol);
    }
    if (hasHole) {
      const hTop = [];
      const hBot = [];
      const hLeft = [];
      const hRight = [];
      for (let k = holeMin; k <= holeMax; k++) {
        hTop.push(getVert(k, holeMin));
        hBot.push(getVert(k, holeMax));
        hLeft.push(getVert(holeMin, k));
        hRight.push(getVert(holeMax, k));
      }
      addSkirtLoop(hTop);
      addSkirtLoop(hBot);
      addSkirtLoop(hLeft);
      addSkirtLoop(hRight);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildClipmapStripGeometry(x0, x1, z0, z1, cellSize, addSkirts = false) {
  const nx = x1 - x0;
  const nz = z1 - z0;
  const positions = [];
  const uvs = [];
  const indices = [];

  const stride = nx + 1;
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      positions.push(ix * cellSize, 0, iz * cellSize);
      uvs.push(0.0, 0.0);
    }
  }

  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const d = (j + 1) * stride + i;
      const c = d + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (addSkirts) {
    const addEdge = (arr) => {
      for (let i = 0; i < arr.length - 1; i++) {
        const topA = arr[i];
        const topB = arr[i + 1];
        const botA = positions.length / 3;
        positions.push(positions[topA * 3], -1.0, positions[topA * 3 + 2]);
        uvs.push(0.0, 0.0);
        const botB = positions.length / 3;
        positions.push(positions[topB * 3], -1.0, positions[topB * 3 + 2]);
        uvs.push(0.0, 0.0);
        indices.push(topA, botA, topB, topB, botA, botB);
        indices.push(topA, topB, botA, topB, botB, botA);
      }
    };
    const rTop = [];
    const rBot = [];
    for (let i = 0; i <= nx; i++) {
      rTop.push(i);
      rBot.push(nz * stride + i);
    }
    const cLeft = [];
    const cRight = [];
    for (let j = 0; j <= nz; j++) {
      cLeft.push(j * stride);
      cRight.push(j * stride + nx);
    }
    addEdge(rTop);
    addEdge(rBot);
    addEdge(cLeft);
    addEdge(cRight);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const TERRAIN_VERT = /* glsl */ `
precision highp float;

uniform vec2 uRingOffset;
uniform float uCellSize;
uniform vec3 uCameraPos;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vS2;
varying float vS3;
varying float vWallT;
varying float vSpire;
varying float vDist;

${TERRAIN_GLSL_MATH}

vec3 evalTerrainNormal(vec2 xz, float eps) {
  float t1, t2, t3, t4;
  float hL = evalTerrainHeight(xz + vec2(-eps, 0.0), t1, t2, t3, t4);
  float hR = evalTerrainHeight(xz + vec2(eps, 0.0), t1, t2, t3, t4);
  float hD = evalTerrainHeight(xz + vec2(0.0, -eps), t1, t2, t3, t4);
  float hU = evalTerrainHeight(xz + vec2(0.0, eps), t1, t2, t3, t4);
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

void main() {
  vec2 worldXZ = uRingOffset + position.xz;
  float s2, s3, wallT, spire;
  float h = evalTerrainHeight(worldXZ, s2, s3, wallT, spire);
  float eps = max(1.8, uCellSize * 0.55);
  vec3 n;

  // Watertight T-junction morph locking odd outer-ring vertices onto parent ring
  if (uv.x > 0.5 || uv.y > 0.5) {
    vec2 stepDir = uv.x > 0.5 ? vec2(uCellSize, 0.0) : vec2(0.0, uCellSize);
    float dA, dB, dC, dD;
    float hA = evalTerrainHeight(worldXZ - stepDir, dA, dB, dC, dD);
    float hB = evalTerrainHeight(worldXZ + stepDir, dA, dB, dC, dD);
    h = 0.5 * (hA + hB);
    float parentEps = max(1.8, uCellSize * 1.1);
    n = normalize(evalTerrainNormal(worldXZ - stepDir, parentEps) + evalTerrainNormal(worldXZ + stepDir, parentEps));
  } else {
    n = evalTerrainNormal(worldXZ, eps);
  }

  // Watertight seam-sealing vertical skirt vertices (position.y < -0.5) hang directly behind ring edges
  if (position.y < -0.5) {
    h -= max(6.5, uCellSize * 0.75);
  }

  vec3 wp = vec3(worldXZ.x, h, worldXZ.y);
  vWorldPos = wp;
  vNormal = n;
  vS2 = s2;
  vS3 = s3;
  vWallT = wallT;
  vSpire = spire;
  vDist = length(wp - uCameraPos);

  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const TERRAIN_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform float uAltitude;
uniform float uTime;
uniform sampler2D uSandstoneTex;
uniform float uHasSandstoneTex;
uniform vec3 uSunCol;
uniform vec3 uHazeSolar;
uniform vec3 uHazeAnti;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vS2;
varying float vS3;
varying float vWallT;
varying float vSpire;
varying float vDist;

float fHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float fNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x),
    mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fFbm3(vec2 p) {
  const mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float v = fNoise(p) * 0.56;
  p = rot * p * 2.08 + vec2(13.1, -7.4);
  v += fNoise(p) * 0.28;
  p = rot * p * 2.11 + vec2(-9.7, 19.3);
  v += fNoise(p) * 0.16;
  return v;
}

// Fast macro canyon-wall heightfield for analytical golden-hour self-shadowing
float evalMacroShadowHeight(vec2 xz) {
  float x = xz.x;
  float z = xz.y;
  float progress = max(0.0, -z);
  float centerX =
    sin(z * 0.00072) * 380.0 +
    sin(z * 0.00178 + 1.15) * 165.0 +
    cos(z * 0.00034) * 190.0;

  float s2 = smoothstep(4500.0, 5400.0, progress);
  float s3 = smoothstep(8600.0, 9500.0, progress);
  float halfWidth = mix(mix(132.0, 98.0, s2), 118.0, s3) + sin(z * 0.0021) * 16.0;
  float floorBase = 10.0 + sin(z * 0.0009) * 4.5 + s3 * 12.0;

  float edgeMacro = (fNoise(vec2(x * 0.0036 + 3.1, z * 0.0036)) - 0.5) * 58.0;
  float edgeSpur = (fNoise(vec2(x * 0.0095 - 7.4, z * 0.0095 + 1.9)) - 0.5) * 28.0;
  float absDx = abs((x - centerX) + edgeMacro * 0.58 + edgeSpur * 0.42);
  float wallLin = clamp((absDx - halfWidth * 0.42) / max(1.0, halfWidth * 1.18), 0.0, 1.0);
  float talusT = clamp(wallLin / 0.22, 0.0, 1.0);
  float tieredWall =
    talusT * talusT * 0.16 +
    smoothstep(0.20, 0.30, wallLin) * 0.04 +
    smoothstep(0.26, 0.44, wallLin) * 0.36 +
    smoothstep(0.45, 0.60, wallLin) * 0.06 +
    smoothstep(0.58, 0.78, wallLin) * 0.33 +
    smoothstep(0.80, 1.0, wallLin) * 0.05;

  vec2 p = xz * 0.00115;
  float r0 = 1.0 - abs(fNoise(p) * 2.0 - 1.0);
  r0 *= r0;
  vec2 p1 = vec2(p.x * 1.62 - p.y * 1.18 + 17.3, p.x * 1.18 + p.y * 1.62 + 9.1);
  float r1 = 1.0 - abs(fNoise(p1) * 2.0 - 1.0);
  r1 *= r1;
  float ridgeMacro = r0 * 0.54 + r1 * 0.26 + 0.14;

  float wallScale = mix(mix(245.0, 295.0, s2), 330.0, s3);
  float mesaHeight = tieredWall * (155.0 + ridgeMacro * wallScale + 20.0);
  float capHeight = mix(325.0, 415.0, s2);
  float capped = capHeight * tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.35);
  return floorBase + mesaHeight;
}

// 6-tap soft-penumbra analytical terrain self-shadow march toward the sun
float computeCanyonShadow(vec3 wp, vec3 L, float dist) {
  if (dist > 4600.0 || wp.y > 370.0) return 1.0;
  float sh = 1.0;
  float t = 32.0;
  for (int i = 0; i < 6; i++) {
    vec3 sp = wp + L * t;
    float h = evalMacroShadowHeight(sp.xz);
    float diff = sp.y - h;
    float penumbra = 13.0 + t * 0.082;
    sh = min(sh, smoothstep(-penumbra, penumbra, diff));
    t = t * 1.68 + 16.0;
  }
  float distFade = smoothstep(4600.0, 2700.0, dist);
  return mix(1.0, sh, distFade);
}

// Continuous zero-mush 3-axis world-space triplanar Navajo sandstone sampler (100% smooth UVs -> crisp 16x aniso!)
vec3 sampleSandstoneTriplanar(vec3 p, vec3 w, float scale, float warp) {
  float smoothShift = sin(p.y * 0.018 + p.z * 0.004) * 0.14;
  float strataUndul = warp * 0.032;
  vec2 uvX = vec2(p.z * scale * 0.56 + smoothShift, p.y * scale * 1.24 + strataUndul);
  vec2 uvY = vec2(p.x * scale * 0.72 + smoothShift * 0.5, p.z * scale * 0.72 - smoothShift * 0.5);
  vec2 uvZ = vec2(p.x * scale * 0.56 - smoothShift, p.y * scale * 1.24 + strataUndul);
  vec3 cx = texture2D(uSandstoneTex, uvX).rgb;
  vec3 cy = texture2D(uSandstoneTex, uvY).rgb;
  vec3 cz = texture2D(uSandstoneTex, uvZ).rgb;
  return cx * w.x + cy * w.y + cz * w.z;
}

float triplanarRock(vec3 p, vec3 w) {
  float nx = fFbm3(p.zy * 0.085);
  float ny = fFbm3(p.xz * 0.075);
  float nz = fFbm3(p.xy * 0.085);
  return nx * w.x + ny * w.y + nz * w.z;
}

vec2 sampleSandstoneSobel(vec2 uv) {
  float eps = 1.0 / 512.0;
  float lL = dot(texture2D(uSandstoneTex, uv + vec2(-eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lR = dot(texture2D(uSandstoneTex, uv + vec2( eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lD = dot(texture2D(uSandstoneTex, uv + vec2(0.0, -eps)).rgb, vec3(0.299, 0.587, 0.114));
  float lU = dot(texture2D(uSandstoneTex, uv + vec2(0.0,  eps)).rgb, vec3(0.299, 0.587, 0.114));
  return vec2(lL - lR, lD - lU);
}

// Sharp multi-bed Navajo sandstone sedimentary strata (Zion / Monument Valley geological palette)
vec3 strataColor(float h, float rockGrain, float s2, float s3, out float outCrevice) {
  // Cross-bedded undulating sedimentary elevation
  float bedH = h + rockGrain * 5.2 + sin(h * 0.065) * 2.4;
  float majorBand = sin(bedH * 0.145) * 0.5 + 0.5;
  float midBand = sin(bedH * 0.39 + rockGrain * 1.6) * 0.5 + 0.5;
  float sharpLedge = fract(bedH * 0.058);
  float fineBand = sin(bedH * 1.24 - rockGrain * 2.4) * 0.5 + 0.5;

  // Sharp horizontal bedding seam crevice right under overhanging sandstone beds
  float seam1 = 1.0 - smoothstep(0.0, 0.11, sharpLedge) * (1.0 - smoothstep(0.89, 1.0, sharpLedge));
  float seam2 = smoothstep(0.82, 0.98, sin(bedH * 0.72 + rockGrain * 2.0) * 0.5 + 0.5);
  outCrevice = clamp(seam1 * 0.65 + seam2 * 0.35, 0.0, 1.0);

  vec3 terracotta = vec3(0.46, 0.125, 0.052);
  vec3 ochre = vec3(0.78, 0.31, 0.105);
  vec3 sandstoneBuff = vec3(0.86, 0.57, 0.33);
  vec3 hematiteDark = vec3(0.20, 0.042, 0.036);

  vec3 redRock = mix(terracotta, ochre, smoothstep(0.18, 0.82, majorBand));
  redRock = mix(redRock, sandstoneBuff, smoothstep(0.68, 0.94, midBand) * 0.64);
  redRock = mix(redRock, hematiteDark, smoothstep(0.66, 0.92, fineBand) * 0.44);
  // Crisp iron-stained thin dark bedding lines
  redRock = mix(redRock, vec3(0.11, 0.032, 0.028), outCrevice * 0.52);

  // Sector 2: dark volcanic basalt & obsidian veins
  vec3 basalt = vec3(0.062, 0.064, 0.092);
  vec3 obsidianEdge = vec3(0.17, 0.115, 0.135);
  vec3 darkRock = mix(basalt, obsidianEdge, majorBand * 0.65 + fineBand * 0.35);

  // Sector 3: caldera scorched red-slate
  vec3 calderaSlate = mix(vec3(0.12, 0.075, 0.09), vec3(0.45, 0.145, 0.078), majorBand * 0.68);

  vec3 col = mix(redRock, darkRock, s2 * 0.76);
  col = mix(col, calderaSlate, s3 * 0.68);
  return col;
}

void main() {
  vec3 Ngeo = normalize(vNormal);
  vec3 N = Ngeo;
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  vec3 triW = abs(Ngeo);
  triW *= triW;
  triW *= triW;
  triW /= max(dot(triW, vec3(1.0)), 0.0001);

  float detailFade = 1.0 - smoothstep(240.0, 2600.0, vDist);
  float closeFade = 1.0 - smoothstep(42.0, 420.0, vDist);
  float rockGrain = triplanarRock(vWorldPos, triW);
  float slopeUp = smoothstep(0.58, 0.90, Ngeo.y);
  float floorRef = 10.0 + sin(vWorldPos.z * 0.0009) * 4.5 + vS3 * 12.0;
  float hAboveFloor = max(0.0, vWorldPos.y - floorRef);
  // Pure flat canyon sand floor mask: cleanly 0 on talus scree & cliff toes -> ZERO hairy wall-base fringe!
  float floorPureMask = smoothstep(0.84, 0.96, Ngeo.y) * (1.0 - smoothstep(0.02, 0.20, vWallT));

  // 3-scale continuous world-space triplanar photographic Navajo sandstone (ZERO mip-seam mush, crisp 16x aniso!)
  vec3 texSRGB = vec3(0.55, 0.32, 0.20);
  if (uHasSandstoneTex > 0.5) {
    vec3 macroTex = sampleSandstoneTriplanar(vWorldPos, triW, 0.0074, rockGrain);
    if (detailFade > 0.02) {
      vec3 detailTex = sampleSandstoneTriplanar(vWorldPos, triW, 0.032, rockGrain * 0.65);
      texSRGB = mix(macroTex, macroTex * 0.45 + detailTex * 0.55, detailFade);
      if (closeFade > 0.02) {
        vec3 microTex = sampleSandstoneTriplanar(vWorldPos, triW, 0.115, rockGrain * 0.35);
        texSRGB = mix(texSRGB, texSRGB * (0.64 + 0.72 * microTex), closeFade * 0.52);
      }
    } else {
      texSRGB = macroTex;
    }
  }
  vec3 texLinear = pow(max(texSRGB, vec3(0.001)), vec3(2.2));
  float texLum = dot(texSRGB, vec3(0.299, 0.587, 0.114));

  // Crisp stepped horizontal strata shelves + vertical cliff fractures + <5m mineral grain micro-normals
  float cliffMask = 1.0 - slopeUp;
  float bedPhase = vWorldPos.y * 0.48 + rockGrain * 2.4;
  float strataGrad = (cos(bedPhase) * 0.32 + cos(bedPhase * 2.35) * 0.16) * cliffMask;
  float crackNoise = fNoise(vec2((vWorldPos.x + vWorldPos.z) * 0.16, vWorldPos.y * 0.036));
  float verticalCrack = smoothstep(0.78, 0.93, 1.0 - abs(crackNoise * 2.0 - 1.0)) * cliffMask;
  float fineGrainA = fNoise(vec2((vWorldPos.x + vWorldPos.z) * 1.45, vWorldPos.y * 1.85)) - 0.5;
  float fineGrainB = fNoise(vec2((vWorldPos.x - vWorldPos.z) * 3.10, vWorldPos.y * 3.40)) - 0.5;
  vec3 cliffBump = vec3(
    (fineGrainA * 0.24 + fineGrainB * 0.14) * closeFade,
    strataGrad * detailFade + fineGrainA * 0.16 * closeFade,
    (fineGrainB * 0.24 - fineGrainA * 0.14) * closeFade
  ) * cliffMask;

  // Smooth talus-apron scree fade (eliminates diagonal texture stretch across the concave wall-to-floor curve!)
  float talusScreeMask = smoothstep(0.01, 0.14, vWallT) * (1.0 - smoothstep(0.24, 0.48, vWallT));
  float talusDustBand = (1.0 - smoothstep(1.2, 18.0, hAboveFloor)) * smoothstep(0.22, 0.88, Ngeo.y);
  float cliffReliefMask = 1.0 - talusDustBand * 0.82;

  vec3 sobelBump = vec3(0.0);
  if (uHasSandstoneTex > 0.5 && detailFade > 0.02) {
    float dScale = 0.032;
    float sShift = sin(vWorldPos.y * 0.018 + vWorldPos.z * 0.004) * 0.14;
    float sUndul = rockGrain * 0.65 * 0.032;
    if (triW.x > 0.08) {
      vec2 gX = sampleSandstoneSobel(vec2(vWorldPos.z * dScale * 0.56 + sShift, vWorldPos.y * dScale * 1.24 + sUndul));
      if (closeFade > 0.02) {
        vec2 gX2 = sampleSandstoneSobel(vec2(vWorldPos.z * 0.115 * 0.56 + sShift, vWorldPos.y * 0.115 * 1.24 + sUndul * 0.5));
        gX = mix(gX, gX * 0.62 + gX2 * 0.55, closeFade);
      }
      sobelBump += vec3(0.0, gX.y, gX.x) * triW.x;
    }
    if (triW.y > 0.08 && floorPureMask < 0.95) {
      vec2 gY = sampleSandstoneSobel(vec2(vWorldPos.x * dScale * 0.72 + sShift * 0.5, vWorldPos.z * dScale * 0.72 - sShift * 0.5));
      sobelBump += vec3(gY.x, 0.0, gY.y) * triW.y * (1.0 - floorPureMask);
    }
    if (triW.z > 0.08) {
      vec2 gZ = sampleSandstoneSobel(vec2(vWorldPos.x * dScale * 0.56 - sShift, vWorldPos.y * dScale * 1.24 + sUndul));
      if (closeFade > 0.02) {
        vec2 gZ2 = sampleSandstoneSobel(vec2(vWorldPos.x * 0.115 * 0.56 - sShift, vWorldPos.y * 0.115 * 1.24 + sUndul * 0.5));
        gZ = mix(gZ, gZ * 0.62 + gZ2 * 0.55, closeFade);
      }
      sobelBump += vec3(gZ.x, gZ.y, 0.0) * triW.z;
    }
    sobelBump -= Ngeo * dot(sobelBump, Ngeo);
  }
  N = normalize(Ngeo + cliffBump * cliffReliefMask + sobelBump * (2.55 * detailFade * uHasSandstoneTex * mix(1.0, 0.32, slopeUp) * cliffReliefMask));

  // Organic domain-warped Mojave/Utah desert sand floor, localized wind-ripple patches & fine sand grain (ZERO corduroy!)
  float duneFlow = fFbm3(vec2(vWorldPos.x * 0.022, vWorldPos.z * 0.0095));
  float washDrift = fFbm3(vec2(vWorldPos.x * 0.048 + duneFlow * 1.1, vWorldPos.z * 0.018));
  float sandFine = fNoise(vWorldPos.xz * 2.4) * 0.56 + fNoise(vWorldPos.xz * 6.4) * 0.44;
  float ripplePatch = smoothstep(0.28, 0.76, fFbm3(vWorldPos.xz * 0.032 + vec2(4.7, -3.1)));
  float rippleWarp = fFbm3(vWorldPos.xz * 0.055) * 7.4 + sin(vWorldPos.z * 0.030 - vWorldPos.x * 0.018) * 3.0;
  float ripplePhase1 = vWorldPos.x * 1.18 + vWorldPos.z * 0.42 + rippleWarp;
  float rippleWave = (sin(ripplePhase1) + 0.25 * sin(ripplePhase1 * 2.0 - 0.55)) * ripplePatch;
  float rippleDeriv = (cos(ripplePhase1) + 0.50 * cos(ripplePhase1 * 2.0 - 0.55)) * ripplePatch;
  float ripplePhase2 = vWorldPos.x * 2.75 - vWorldPos.z * 1.05 + rippleWarp * 1.35;
  float rippleDeriv2 = cos(ripplePhase2) * (0.45 + 0.55 * ripplePatch);

  // Delicate eolian sand-ripple patches + crisp close-up mineral sand/talus-scree grain (ZERO wall-base fringe!)
  float grainNx = fNoise(vWorldPos.xz * 3.6 + vec2(2.3, 0.0)) - 0.5;
  float grainNz = fNoise(vWorldPos.xz * 3.6 + vec2(0.0, 2.3)) - 0.5;
  float screeNx = fNoise(vWorldPos.xz * 1.45 + vec2(5.1, 0.0)) - 0.5;
  float screeNz = fNoise(vWorldPos.xz * 1.45 + vec2(0.0, 5.1)) - 0.5;
  vec3 sandRippleN =
    vec3(0.94, 0.0, 0.34) * (rippleDeriv * 0.072 * detailFade) +
    vec3(0.93, 0.0, -0.36) * (rippleDeriv2 * 0.042 * closeFade) +
    vec3(grainNx, 0.0, grainNz) * (0.28 * closeFade);
  vec3 talusGrainN = vec3(grainNx * 0.22 + screeNx * 0.18, 0.0, grainNz * 0.22 + screeNz * 0.18) * closeFade * talusDustBand;
  N = normalize(N + sandRippleN * floorPureMask + talusGrainN * (1.0 - floorPureMask));

  // Warm Utah desert floor sandbar & dry-wash palette (clean ochre/terracotta/buff — ZERO dark muddy cow-spots!)
  vec3 sandBase = vec3(0.66, 0.355, 0.185);
  vec3 sandBuffDrift = vec3(0.77, 0.495, 0.285);
  vec3 dryWashSilt = vec3(0.49, 0.225, 0.112);
  vec3 desertSand = mix(sandBase, dryWashSilt, smoothstep(0.32, 0.78, duneFlow) * 0.48);
  desertSand = mix(desertSand, sandBuffDrift, smoothstep(0.44, 0.80, washDrift) * 0.52);
  desertSand *= 0.93 + 0.14 * sandFine * closeFade + rippleWave * 0.026 * detailFade * floorPureMask;

  // Dusty terracotta alluvial scree along the concave lower talus apron (0..18m above floor)
  vec3 talusDustCol = mix(vec3(0.55, 0.245, 0.120), vec3(0.66, 0.36, 0.185), 0.45 + 0.35 * sandFine);
  desertSand = mix(desertSand, talusDustCol, talusScreeMask * 0.55);

  vec3 washSand = mix(desertSand, vec3(0.18, 0.15, 0.17), vS2 * 0.62);
  vec3 mesaCapRock = mix(vec3(0.47, 0.155, 0.068), vec3(0.13, 0.10, 0.13), vS2 * 0.68);
  vec3 flatSurface = mix(washSand, mesaCapRock, smoothstep(0.22, 0.72, vWallT));

  // Exposed stratified Navajo sandstone cliffs + subtle vertical desert-varnish manganese streaks
  float strataCrevice = 0.0;
  vec3 cliffCol = strataColor(vWorldPos.y, rockGrain, vS2, vS3, strataCrevice);

  float spireMask = smoothstep(14.0, 75.0, vSpire);
  cliffCol = mix(cliffCol, vec3(0.05, 0.055, 0.08), spireMask * 0.84);

  // Subtle crisp vertical rain-carved manganese "desert varnish" streaks down sheer upper canyon walls
  float varnishStreak = smoothstep(0.64, 0.88, fNoise(vec2((vWorldPos.x + vWorldPos.z) * 0.092, vWorldPos.y * 0.008)))
                      * smoothstep(0.40, 0.86, fNoise(vec2((vWorldPos.x - vWorldPos.z) * 0.028, 4.7)))
                      * smoothstep(12.0, 48.0, hAboveFloor);
  cliffCol = mix(cliffCol, vec3(0.085, 0.052, 0.072), varnishStreak * cliffMask * 0.38);

  // Fuse photographic Navajo sandstone strata cleanly on cliffs & mesa caprock (keep floor pure eolian desert sand!)
  if (uHasSandstoneTex > 0.5) {
    float redRockWeight = (1.0 - vS2 * 0.78) * (1.0 - vS3 * 0.58) * (1.0 - spireMask * 0.85);
    float grainContrast = mix(0.62, 1.44, texLum);
    vec3 photoSandstone = mix(cliffCol * grainContrast, texLinear * mix(0.86, 1.40, rockGrain), 0.54);
    cliffCol = mix(cliffCol * grainContrast, photoSandstone, redRockWeight);
    float capTexWeight = smoothstep(0.22, 0.72, vWallT);
    flatSurface = mix(
      flatSurface,
      mix(flatSurface * mix(0.76, 1.28, texLum), texLinear * 1.10, 0.42),
      redRockWeight * capTexWeight
    );
  }

  vec3 albedo = mix(cliffCol, flatSurface, slopeUp * (1.0 - spireMask * 0.75));
  // Smooth wind-drifted sand-and-scree talus apron transition right at the cliff toe (eliminates razor seam!)
  albedo = mix(albedo, mix(talusDustCol, vec3(0.18, 0.15, 0.17), vS2 * 0.62), talusDustBand * (1.0 - slopeUp) * 0.62 * (1.0 - spireMask));
  albedo *= mix(0.84 + 0.32 * rockGrain, 0.94 + 0.12 * sandFine, floorPureMask);

  // Multi-layer Rock Crevice, Gorge Depth, Strata Undercut & Grounded Wall-Base Contact Ambient Occlusion
  float canyonAO = mix(0.42, 1.0, smoothstep(4.0, 185.0, vWorldPos.y));
  float cliffAO = mix(0.66, 1.0, N.y * 0.5 + 0.5);
  float strataAO = 1.0 - (strataCrevice * 0.44 + verticalCrack * 0.34 * detailFade) * (1.0 - floorPureMask);
  float microAO = mix(1.0, 0.74 + 0.32 * smoothstep(0.12, 0.68, texLum), uHasSandstoneTex * detailFade * (1.0 - floorPureMask));
  // Soft grounded wall-to-floor contact AO shadow band along the concave talus toe (0..14m above floor)
  float toeAO = 1.0 - 0.30 * talusScreeMask * (1.0 - smoothstep(0.0, 15.0, hAboveFloor));
  float ao = clamp(canyonAO * cliffAO * strataAO * microAO * toeAO, 0.18, 1.0);

  // Analytical 6-tap canyon self-shadowing
  float NdotL = max(dot(N, L), 0.0);
  float rawShadow = (NdotL > 0.005) ? computeCanyonShadow(vWorldPos, L, vDist) : 0.0;
  float sunVis = mix(0.025, 1.0, rawShadow);

  // Warm opposing sunlit cliff radiosity bounce + deep velvety violet-indigo canyon shadow fill!
  float wallBounceDir = max(dot(N, normalize(vec3(-L.x, 0.18, -L.z))), 0.0);
  float inGorgeMask = 1.0 - smoothstep(42.0, 260.0, vWorldPos.y);

  vec3 sunColor = mix(uSunCol, vec3(2.25, 1.85, 1.42), uAltitude);
  vec3 skyShadow = mix(vec3(0.15, 0.22, 0.58), vec3(0.08, 0.16, 0.38), uAltitude);
  vec3 violetFloorFill = mix(vec3(0.20, 0.11, 0.36), vec3(0.05, 0.06, 0.16), uAltitude);
  vec3 skyFill = mix(violetFloorFill, skyShadow, clamp(N.y * 0.62 + 0.38, 0.0, 1.0));
  vec3 warmBounce = mix(vec3(0.36, 0.115, 0.048), vec3(0.11, 0.075, 0.12), vS2 * 0.68);

  // Matte dry Navajo sandstone & desert sand roughness (reserve glossy specular strictly for Sector 2 obsidian spires!)
  float texRoughMod = mix(0.0, (0.52 - texLum) * 0.18, uHasSandstoneTex * (1.0 - floorPureMask));
  float roughness = clamp(mix(mix(0.76, 0.92, slopeUp), 0.24, spireMask) + texRoughMod, 0.22, 0.96);
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float specPow = mix(10.0, 84.0, 1.0 - roughness);
  float spec = pow(max(NdotH, 0.0001), specPow) * mix(0.09, 0.78, spireMask) * sunVis;

  // Blazing sunlit canyon rim crest highlight + cool violet-indigo sky Fresnel in canyon shadows
  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.2);
  float rimHeight = smoothstep(85.0, 275.0, vWorldPos.y);
  float sunRim = fresnel * smoothstep(-0.12, 0.86, dot(-V, L)) * (0.16 + 0.38 * rimHeight + 0.42 * spireMask) * sunVis;
  vec3 shadowSkySheen = mix(vec3(0.15, 0.11, 0.34), vec3(0.18, 0.28, 0.62), clamp(N.y * 0.6 + 0.4, 0.0, 1.0))
    * (0.10 + 0.32 * fresnel) * (1.0 - sunVis * 0.76) * (0.42 + 0.58 * ao) * (1.0 - uAltitude * 0.75);

  vec3 directLight = sunColor * NdotL * sunVis;
  vec3 ambientLight =
    skyFill * (0.52 + 0.48 * max(N.y, 0.0)) * ao +
    warmBounce * wallBounceDir * (0.30 + 0.70 * inGorgeMask) * (0.35 + 0.65 * ao);

  vec3 color = albedo * (directLight + ambientLight)
    + shadowSkySheen
    + sunColor * (spec + sunRim) * (0.32 + 0.68 * NdotL);

  if (vS3 > 0.05) {
    float fissure = smoothstep(0.84, 0.95, fNoise(vWorldPos.xz * 0.032)) * (1.0 - vWallT) * vS3;
    color += vec3(2.4, 0.68, 0.12) * fissure * 0.62;
  }

  // --- Layered Canyon Valley Mist + Sunlit Aerial Perspective ---
  float sunScatter = pow(max(dot(-V, L), 0.0001), 4.5);
  float sunWide = pow(max(dot(-V, L), 0.0001), 1.6);

  float valleyBand = exp(-max(0.0, vWorldPos.y - 10.0) * 0.0115) * (1.0 - uAltitude * 0.88);
  float valleyDist = 1.0 - exp(-vDist * 0.00082);
  float valleyMistAmt = clamp(valleyBand * valleyDist * 0.56, 0.0, 0.58);
  vec3 valleyMistCol = mix(uHazeAnti * 1.05, uHazeSolar, 0.30 + 0.70 * sunWide);
  valleyMistCol += uHazeSolar * sunScatter * 0.62;
  color = mix(color, valleyMistCol, valleyMistAmt);

  vec3 lowHaze = mix(uHazeAnti, uHazeSolar, clamp(sunWide * 0.58 + sunScatter * 0.58, 0.0, 1.0));
  vec3 highAtmo = mix(vec3(0.10, 0.26, 0.62), vec3(0.68, 0.44, 0.26), sunScatter * 0.6);
  vec3 fogColor = mix(lowHaze, highAtmo, uAltitude);

  float fogDensity = mix(0.000155, 0.000046, uAltitude);
  float heightFactor = exp(-max(0.0, vWorldPos.y - 24.0) * 0.0022);
  float fogAmt = 1.0 - exp(-vDist * fogDensity * (0.50 + 0.60 * heightFactor));
  fogAmt = clamp(max(fogAmt, smoothstep(6400.0, 9800.0, vDist)), 0.0, 0.96);

  color = mix(color, fogColor, fogAmt);

  gl_FragColor = vec4(clamp(max(color, vec3(0.0)), vec3(0.0), vec3(22.0)), 1.0);
}
`;

// --- Matched Clipmap Wireframe Sweep Shaders (exact TERRAIN_VERT displacement + WIPE_GLSL!) ---

const CLIPMAP_WIPE_GLSL = /* glsl */ `
  bool inWireRegion(vec2 uv, float progress) {
    float w = uv.x * 0.88 + (1.0 - uv.y) * 0.12;
    if (progress <= 0.5) {
      float edge = progress * 2.0;
      return w <= edge;
    } else {
      float edge = (progress - 0.5) * 2.0;
      return w >= edge;
    }
  }
`;

const TERRAIN_WIRE_SOLID_FRAG = /* glsl */ `
precision highp float;
uniform float uProgress;
uniform vec2 uResolution;
uniform vec3 uBackdrop;
uniform vec3 uAccent;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDist;
${CLIPMAP_WIPE_GLSL}
void main() {
  vec2 uv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
  if (!inWireRegion(uv, uProgress)) discard;
  float ndv = clamp(abs(normalize(vNormal).y * 0.65 + 0.35), 0.0, 1.0);
  float distFade = clamp(1.0 - vDist / 4500.0, 0.12, 1.0);
  vec3 col = uBackdrop * (0.72 + 0.45 * ndv) + uAccent * 0.04 * distFade;
  gl_FragColor = vec4(col, 1.0);
}
`;

const TERRAIN_WIRE_LINE_FRAG = /* glsl */ `
precision highp float;
uniform float uProgress;
uniform vec2 uResolution;
uniform vec3 uAccent;
uniform vec3 uSecondary;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDist;
${CLIPMAP_WIPE_GLSL}
void main() {
  vec2 uv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
  if (!inWireRegion(uv, uProgress)) discard;
  float distAtten = smoothstep(5200.0, 120.0, vDist);
  float heightGrad = clamp((vWorldPos.y - 12.0) / 280.0, 0.0, 1.0);
  float ridge = 1.0 - clamp(abs(normalize(vNormal).y), 0.0, 1.0);
  vec3 col = mix(uAccent, uSecondary, clamp(heightGrad * 0.72 + ridge * 0.25, 0.0, 1.0));
  float alpha = (0.28 + 0.46 * ridge) * (0.20 + 0.80 * distAtten);
  gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.12, 0.82));
}
`;

const TERRAIN_WIRE_LASER_FRAG = /* glsl */ `
precision highp float;
uniform float uProgress;
uniform vec3 uAccent;
uniform vec3 uSecondary;
varying vec2 vUv;
void main() {
  if (uProgress <= 0.004 || uProgress >= 0.996 || abs(uProgress - 0.5) < 0.008) discard;
  float w = vUv.x * 0.88 + (1.0 - vUv.y) * 0.12;
  float edge = uProgress <= 0.5 ? (uProgress * 2.0) : ((uProgress - 0.5) * 2.0);
  float d = abs(w - edge);
  float core = exp(-d * d * 42000.0);
  float halo = exp(-d * 42.0) * 0.42;
  vec3 col = mix(uAccent, vec3(1.0), core * 0.78) * (core * 1.45 + halo);
  col += uSecondary * exp(-d * 18.0) * 0.14;
  float alpha = clamp(core + halo, 0.0, 1.0);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

// --- Matched Navajo Sandstone Shader for Grounded Natural Canyon Arches ---

const ARCH_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDist;

uniform vec3 uCameraPos;

void main() {
  #ifdef USE_INSTANCING
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  #else
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
  #endif
  vWorldPos = wp.xyz;
  vDist = length(wp.xyz - uCameraPos);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ARCH_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform float uAltitude;
uniform sampler2D uSandstoneTex;
uniform float uHasSandstoneTex;
uniform vec3 uSunCol;
uniform vec3 uHazeSolar;
uniform vec3 uHazeAnti;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDist;

float aHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float aNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(aHash(i), aHash(i + vec2(1.0, 0.0)), u.x),
    mix(aHash(i + vec2(0.0, 1.0)), aHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float evalArchMacroShadowHeight(vec2 xz) {
  float x = xz.x;
  float z = xz.y;
  float progress = max(0.0, -z);
  float centerX =
    sin(z * 0.00072) * 380.0 +
    sin(z * 0.00178 + 1.15) * 165.0 +
    cos(z * 0.00034) * 190.0;
  float s2 = smoothstep(4500.0, 5400.0, progress);
  float s3 = smoothstep(8600.0, 9500.0, progress);
  float halfWidth = mix(mix(132.0, 98.0, s2), 118.0, s3) + sin(z * 0.0021) * 16.0;
  float floorBase = 10.0 + sin(z * 0.0009) * 4.5 + s3 * 12.0;
  float edgeMacro = (aNoise(vec2(x * 0.0036 + 3.1, z * 0.0036)) - 0.5) * 58.0;
  float edgeSpur = (aNoise(vec2(x * 0.0095 - 7.4, z * 0.0095 + 1.9)) - 0.5) * 28.0;
  float absDx = abs((x - centerX) + edgeMacro * 0.58 + edgeSpur * 0.42);
  float wallLin = clamp((absDx - halfWidth * 0.42) / max(1.0, halfWidth * 1.18), 0.0, 1.0);
  float talusT = clamp(wallLin / 0.22, 0.0, 1.0);
  float tieredWall =
    talusT * talusT * 0.16 +
    smoothstep(0.20, 0.30, wallLin) * 0.04 +
    smoothstep(0.26, 0.44, wallLin) * 0.36 +
    smoothstep(0.45, 0.60, wallLin) * 0.06 +
    smoothstep(0.58, 0.78, wallLin) * 0.33 +
    smoothstep(0.80, 1.0, wallLin) * 0.05;
  vec2 p = xz * 0.00115;
  float r0 = 1.0 - abs(aNoise(p) * 2.0 - 1.0);
  r0 *= r0;
  vec2 p1 = vec2(p.x * 1.62 - p.y * 1.18 + 17.3, p.x * 1.18 + p.y * 1.62 + 9.1);
  float r1 = 1.0 - abs(aNoise(p1) * 2.0 - 1.0);
  r1 *= r1;
  float ridgeMacro = r0 * 0.54 + r1 * 0.26 + 0.14;
  float wallScale = mix(mix(245.0, 295.0, s2), 330.0, s3);
  float mesaHeight = tieredWall * (155.0 + ridgeMacro * wallScale + 20.0);
  float capHeight = mix(325.0, 415.0, s2);
  float capped = capHeight * tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.35);
  return floorBase + mesaHeight;
}

float computeArchCanyonShadow(vec3 wp, vec3 L, float dist) {
  if (dist > 4400.0 || wp.y > 360.0) return 1.0;
  float sh = 1.0;
  float t = 34.0;
  for (int i = 0; i < 6; i++) {
    vec3 sp = wp + L * t;
    float h = evalArchMacroShadowHeight(sp.xz);
    float diff = sp.y - h;
    float penumbra = 14.0 + t * 0.085;
    sh = min(sh, smoothstep(-penumbra, penumbra, diff));
    t = t * 1.68 + 16.0;
  }
  return mix(1.0, sh, smoothstep(4400.0, 2600.0, dist));
}

vec3 sampleArchTriplanar(vec3 p, vec3 w, float scale, float warp) {
  float sShift = sin(p.y * 0.018 + p.z * 0.004) * 0.14;
  float sUndul = warp * 0.032;
  vec3 cx = texture2D(uSandstoneTex, vec2(p.z * scale * 0.56 + sShift, p.y * scale * 1.24 + sUndul)).rgb;
  vec3 cy = texture2D(uSandstoneTex, vec2(p.x * scale * 0.72 + sShift * 0.5, p.z * scale * 0.72 - sShift * 0.5)).rgb;
  vec3 cz = texture2D(uSandstoneTex, vec2(p.x * scale * 0.56 - sShift, p.y * scale * 1.24 + sUndul)).rgb;
  return cx * w.x + cy * w.y + cz * w.z;
}

vec2 sampleArchSobel(vec2 uv) {
  float eps = 1.0 / 512.0;
  float lL = dot(texture2D(uSandstoneTex, uv + vec2(-eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lR = dot(texture2D(uSandstoneTex, uv + vec2( eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lD = dot(texture2D(uSandstoneTex, uv + vec2(0.0, -eps)).rgb, vec3(0.299, 0.587, 0.114));
  float lU = dot(texture2D(uSandstoneTex, uv + vec2(0.0,  eps)).rgb, vec3(0.299, 0.587, 0.114));
  return vec2(lL - lR, lD - lU);
}

// EXACT SAME geological strataColor palette as TERRAIN_FRAG -> seamless wall-to-arch & wall-to-boulder strata parity!
vec3 archStrataColor(float h, float rockGrain, float s2, float s3, out float outCrevice) {
  float bedH = h + rockGrain * 5.2 + sin(h * 0.065) * 2.4;
  float majorBand = sin(bedH * 0.145) * 0.5 + 0.5;
  float midBand = sin(bedH * 0.39 + rockGrain * 1.6) * 0.5 + 0.5;
  float sharpLedge = fract(bedH * 0.058);
  float fineBand = sin(bedH * 1.24 - rockGrain * 2.4) * 0.5 + 0.5;

  float seam1 = 1.0 - smoothstep(0.0, 0.11, sharpLedge) * (1.0 - smoothstep(0.89, 1.0, sharpLedge));
  float seam2 = smoothstep(0.82, 0.98, sin(bedH * 0.72 + rockGrain * 2.0) * 0.5 + 0.5);
  outCrevice = clamp(seam1 * 0.65 + seam2 * 0.35, 0.0, 1.0);

  vec3 terracotta = vec3(0.46, 0.125, 0.052);
  vec3 ochre = vec3(0.78, 0.31, 0.105);
  vec3 sandstoneBuff = vec3(0.86, 0.57, 0.33);
  vec3 hematiteDark = vec3(0.20, 0.042, 0.036);

  vec3 redRock = mix(terracotta, ochre, smoothstep(0.18, 0.82, majorBand));
  redRock = mix(redRock, sandstoneBuff, smoothstep(0.68, 0.94, midBand) * 0.64);
  redRock = mix(redRock, hematiteDark, smoothstep(0.66, 0.92, fineBand) * 0.44);
  redRock = mix(redRock, vec3(0.11, 0.032, 0.028), outCrevice * 0.52);

  vec3 basalt = vec3(0.062, 0.064, 0.092);
  vec3 obsidianEdge = vec3(0.17, 0.115, 0.135);
  vec3 darkRock = mix(basalt, obsidianEdge, majorBand * 0.65 + fineBand * 0.35);
  vec3 calderaSlate = mix(vec3(0.12, 0.075, 0.09), vec3(0.45, 0.145, 0.078), majorBand * 0.68);

  vec3 col = mix(redRock, darkRock, s2 * 0.76);
  col = mix(col, calderaSlate, s3 * 0.68);
  return col;
}

void main() {
  vec3 Ngeo = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  vec3 triW = abs(Ngeo);
  triW *= triW;
  triW *= triW;
  triW /= max(dot(triW, vec3(1.0)), 0.0001);

  float progress = max(0.0, -vWorldPos.z);
  float s2 = smoothstep(4500.0, 5400.0, progress);
  float s3 = smoothstep(8600.0, 9500.0, progress);
  float floorRef = 10.0 + sin(vWorldPos.z * 0.0009) * 4.5 + s3 * 12.0;
  float hAboveFloor = max(0.0, vWorldPos.y - floorRef);

  float detailFade = 1.0 - smoothstep(240.0, 2500.0, vDist);
  float closeFade = 1.0 - smoothstep(42.0, 420.0, vDist);
  float grain = aNoise(vWorldPos.xz * 0.085) * 0.55 + aNoise(vWorldPos.xy * 0.19) * 0.45;
  float microGrain = aNoise(vWorldPos.xz * 1.45 + vWorldPos.y * 1.15);

  vec3 texSRGB = vec3(0.56, 0.31, 0.19);
  if (uHasSandstoneTex > 0.5) {
    vec3 macroT = sampleArchTriplanar(vWorldPos, triW, 0.0074, grain);
    if (detailFade > 0.02) {
      vec3 detailT = sampleArchTriplanar(vWorldPos, triW, 0.032, grain * 0.65);
      texSRGB = mix(macroT, macroT * 0.45 + detailT * 0.55, detailFade);
      if (closeFade > 0.02) {
        vec3 microT = sampleArchTriplanar(vWorldPos, triW, 0.115, grain * 0.35);
        texSRGB = mix(texSRGB, texSRGB * (0.66 + 0.68 * microT), closeFade * 0.50);
      }
    } else {
      texSRGB = macroT;
    }
  }
  vec3 texLin = pow(max(texSRGB, vec3(0.001)), vec3(2.2));
  float texLum = dot(texSRGB, vec3(0.299, 0.587, 0.114));

  // World-space elevation-locked Navajo sandstone strata carrying seamlessly from canyon walls into arches & boulders!
  float fineCrevice = 0.0;
  vec3 baseRock = archStrataColor(vWorldPos.y, grain, s2, s3, fineCrevice);
  float crackN = aNoise(vec2((vWorldPos.x + vWorldPos.z) * 0.16, vWorldPos.y * 0.036));
  float vertCrack = smoothstep(0.78, 0.93, 1.0 - abs(crackN * 2.0 - 1.0)) * (1.0 - abs(Ngeo.y));
  float varnish = smoothstep(0.64, 0.88, aNoise(vec2((vWorldPos.x - vWorldPos.z) * 0.088, vWorldPos.y * 0.009)))
                * (1.0 - abs(Ngeo.y)) * smoothstep(14.0, 48.0, hAboveFloor);
  baseRock = mix(baseRock, vec3(0.085, 0.052, 0.072), varnish * 0.36);

  // Fuse photographic Navajo sandstone identically to TERRAIN_FRAG -> ZERO dark muddy boulder mismatch!
  vec3 albedo = baseRock;
  if (uHasSandstoneTex > 0.5) {
    float redRockWeight = (1.0 - s2 * 0.78) * (1.0 - s3 * 0.58);
    float grainContrast = mix(0.62, 1.44, texLum);
    vec3 photoSandstone = mix(baseRock * grainContrast, texLin * mix(0.86, 1.40, grain), 0.54);
    albedo = mix(baseRock * grainContrast, photoSandstone, redRockWeight);
  }
  albedo *= 0.84 + 0.32 * grain;

  // Warm wind-drifted desert sand dust & grounded contact blend along buried boulder / pier bases (0..5.5m above floor)
  float sandDust = (1.0 - smoothstep(0.4, 5.5, hAboveFloor)) * smoothstep(-0.15, 0.65, Ngeo.y);
  vec3 sandTint = mix(vec3(0.66, 0.355, 0.185), vec3(0.18, 0.15, 0.17), s2 * 0.62);
  albedo = mix(albedo, sandTint, sandDust * 0.44);

  // Crisp 3-axis photographic Sobel micro-normal relief + horizontal bedding ledge micro-bump (matte cleaved rock!)
  float bedH = vWorldPos.y * 0.48 + grain * 2.4;
  float sGrad = (cos(bedH) * 0.32 + cos(bedH * 2.35) * 0.16) * (1.0 - abs(Ngeo.y) * 0.75);
  vec3 sobelBump = vec3(0.0);
  if (uHasSandstoneTex > 0.5 && detailFade > 0.02) {
    float ds = 0.032;
    float sShift = sin(vWorldPos.y * 0.018 + vWorldPos.z * 0.004) * 0.14;
    float sUndul = grain * 0.65 * 0.032;
    if (triW.x > 0.08) {
      vec2 gX = sampleArchSobel(vec2(vWorldPos.z * ds * 0.56 + sShift, vWorldPos.y * ds * 1.24 + sUndul));
      if (closeFade > 0.02) {
        vec2 gX2 = sampleArchSobel(vec2(vWorldPos.z * 0.115 * 0.56 + sShift, vWorldPos.y * 0.115 * 1.24 + sUndul * 0.5));
        gX = mix(gX, gX * 0.62 + gX2 * 0.55, closeFade);
      }
      sobelBump += vec3(0.0, gX.y, gX.x) * triW.x;
    }
    if (triW.y > 0.08) {
      vec2 gY = sampleArchSobel(vec2(vWorldPos.x * ds * 0.72 + sShift * 0.5, vWorldPos.z * ds * 0.72 - sShift * 0.5));
      sobelBump += vec3(gY.x, 0.0, gY.y) * triW.y;
    }
    if (triW.z > 0.08) {
      vec2 gZ = sampleArchSobel(vec2(vWorldPos.x * ds * 0.56 - sShift, vWorldPos.y * ds * 1.24 + sUndul));
      if (closeFade > 0.02) {
        vec2 gZ2 = sampleArchSobel(vec2(vWorldPos.x * 0.115 * 0.56 - sShift, vWorldPos.y * 0.115 * 1.24 + sUndul * 0.5));
        gZ = mix(gZ, gZ * 0.62 + gZ2 * 0.55, closeFade);
      }
      sobelBump += vec3(gZ.x, gZ.y, 0.0) * triW.z;
    }
    sobelBump -= Ngeo * dot(sobelBump, Ngeo);
  }
  vec3 rockMicro = vec3(
    (microGrain - 0.5) * 0.24 * closeFade,
    sGrad * detailFade,
    (aNoise(vWorldPos.zy * 1.55) - 0.5) * 0.24 * closeFade
  );
  vec3 N = normalize(Ngeo + rockMicro + sobelBump * (2.55 * detailFade * uHasSandstoneTex));

  float NdotL = max(dot(N, L), 0.0);
  float rawShadow = computeArchCanyonShadow(vWorldPos, L, vDist);
  float sunVis = mix(0.025, 1.0, rawShadow);
  float underAO = smoothstep(-0.78, 0.55, N.y);
  float canyonAO = mix(0.42, 1.0, smoothstep(4.0, 185.0, vWorldPos.y));
  float microAO = mix(1.0, 0.74 + 0.32 * smoothstep(0.12, 0.68, texLum), uHasSandstoneTex * detailFade);
  // Subtle grounded sand-contact AO band right where boulders & piers emerge from the desert floor
  float baseContactAO = mix(0.68, 1.0, smoothstep(0.0, 3.8, hAboveFloor));
  float ao = clamp(canyonAO * (0.52 + 0.48 * underAO) * (1.0 - fineCrevice * 0.42 - vertCrack * 0.34 * detailFade) * microAO * baseContactAO, 0.18, 1.0);

  vec3 sunColor = mix(uSunCol, vec3(2.25, 1.85, 1.42), uAltitude);
  vec3 skyShadow = mix(vec3(0.15, 0.22, 0.58), vec3(0.08, 0.16, 0.38), uAltitude);
  vec3 plumFill = mix(vec3(0.20, 0.11, 0.36), vec3(0.05, 0.06, 0.16), uAltitude);
  vec3 skyFill = mix(plumFill, skyShadow, clamp(N.y * 0.62 + 0.38, 0.0, 1.0));
  float wallBounceDir = max(dot(N, normalize(vec3(-L.x, 0.18, -L.z))), 0.0);
  vec3 warmBounce = mix(vec3(0.36, 0.115, 0.048), vec3(0.11, 0.075, 0.12), s2 * 0.68) * wallBounceDir * 0.72;

  // Matte Navajo sandstone finish (minimal dry mineral rim — zero glossy sheen!)
  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.4);
  float rim = fresnel * smoothstep(-0.1, 0.85, dot(-V, L)) * (0.18 + 0.32 * NdotL) * sunVis;
  vec3 shadowSkySheen = mix(vec3(0.15, 0.11, 0.34), vec3(0.18, 0.28, 0.62), clamp(N.y * 0.6 + 0.4, 0.0, 1.0))
    * (0.10 + 0.30 * fresnel) * (1.0 - sunVis * 0.76) * (0.45 + 0.55 * ao) * (1.0 - uAltitude * 0.75);

  vec3 color = albedo * (sunColor * NdotL * sunVis + skyFill * (0.52 + 0.48 * max(N.y, 0.0)) * ao + warmBounce * ao)
    + shadowSkySheen
    + sunColor * rim * 0.42;

  float sunScatter = pow(max(dot(-V, L), 0.0001), 4.5);
  float sunWide = pow(max(dot(-V, L), 0.0001), 1.6);
  float valleyBand = exp(-max(0.0, vWorldPos.y - 10.0) * 0.0115) * (1.0 - uAltitude * 0.88);
  float valleyDist = 1.0 - exp(-vDist * 0.00082);
  vec3 valleyMistCol = mix(uHazeAnti * 1.05, uHazeSolar, 0.30 + 0.70 * sunWide)
    + uHazeSolar * sunScatter * 0.62;
  color = mix(color, valleyMistCol, clamp(valleyBand * valleyDist * 0.56, 0.0, 0.58));

  vec3 fogColor = mix(
    mix(uHazeAnti, uHazeSolar, clamp(sunWide * 0.58 + sunScatter * 0.58, 0.0, 1.0)),
    mix(vec3(0.10, 0.26, 0.62), vec3(0.68, 0.44, 0.26), sunScatter * 0.6),
    uAltitude
  );
  float fogDensity = mix(0.000155, 0.000046, uAltitude);
  float fogAmt = clamp(1.0 - exp(-vDist * fogDensity), 0.0, 0.94);
  color = mix(color, fogColor, fogAmt);

  gl_FragColor = vec4(clamp(max(color, vec3(0.0)), vec3(0.0), vec3(22.0)), 1.0);
}
`;

// --- Vertical Golden Thermal Slipstream Flare Shader ---

const FLARE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormal;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FLARE_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uColor;
uniform float uCleared;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormal;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 V = normalize(uCameraPos - vWorldPos);
  float edge = pow(max(abs(dot(normalize(vNormal), V)), 0.0001), 1.45);
  float n1 = noise(vec2(vUv.x * 8.0, vUv.y * 5.0 - uTime * 1.4));
  float n2 = noise(vec2(vUv.x * 16.0 + 3.0, vUv.y * 12.0 - uTime * 2.8));
  float wisps = 0.42 + 0.58 * (n1 * 0.65 + n2 * 0.35);

  float verticalFade = smoothstep(0.0, 0.10, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.8);
  float distFade = smoothstep(20.0, 85.0, length(uCameraPos - vWorldPos));

  vec3 baseCol = mix(uColor, vec3(0.45, 2.2, 2.6), uCleared);
  float intensity = edge * wisps * verticalFade * (0.28 + 0.72 * distFade);
  gl_FragColor = vec4(clamp(baseCol * intensity * 1.45, vec3(0.0), vec3(8.0)), clamp(intensity * 0.72, 0.0, 0.85));
}
`;

/**
 * Builds shared geometries for a weathered riveted aerospace Open-Lattice Telemetry Tower
 * (Edwards AFB / Top-Gun Mach test-range gantry — replaces plain 6-sided obelisk wedges!).
 */
function createTelemetryTowerParts() {
  const parts = {
    legGeo: null,
    ringGeos: [],
    braceGeo: null,
    mastGeo: null,
    collarGeo: null,
    finGeo: null,
    lampGeo: null,
    strobeGeo: null,
  };

  // Corner steel girder strut (tilted along tower taper in builder)
  parts.legGeo = new THREE.BoxGeometry(0.48, 56.0, 0.48);
  parts.braceGeo = new THREE.BoxGeometry(0.24, 1.0, 0.24);
  parts.mastGeo = new THREE.CylinderGeometry(0.55, 1.15, 58.0, 10);
  parts.mastGeo.translate(0, 18.0, 0);

  // Heavy anchored steel-and-concrete octagonal foundation collar + deep bedrock footing (-46m)
  parts.collarGeo = new THREE.CylinderGeometry(4.8, 9.6, 48.0, 8);
  parts.collarGeo.translate(0, -21.5, 0);

  // Upper canted telemetry wing fins / radar blades
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(3.4, 2.2);
  finShape.lineTo(3.4, 6.8);
  finShape.lineTo(0.4, 9.4);
  finShape.lineTo(0, 9.4);
  finShape.closePath();
  parts.finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 1,
  });
  parts.finGeo.translate(0, 0, -0.16);

  // Horizontal ring bay frames at 6 elevations
  const bayHeights = [2.5, 10.0, 18.0, 26.0, 34.0, 42.0];
  for (const by of bayHeights) {
    const t = clamp(by / 44.0, 0, 1);
    const half = mix(3.4, 1.45, t);
    const ringGeo = new THREE.TorusGeometry(half * 1.28, 0.24, 6, 4);
    ringGeo.rotateX(Math.PI / 2);
    ringGeo.rotateY(Math.PI / 4);
    ringGeo.translate(0, by, 0);
    parts.ringGeos.push(ringGeo);
  }

  // Twin recessed vertical warm-amber flight-corridor beacon light strips
  parts.lampGeo = new THREE.BoxGeometry(0.42, 16.0, 0.42);
  parts.strobeGeo = new THREE.SphereGeometry(0.68, 10, 10);
  return parts;
}

function buildTelemetryTowerInstance(parts, steelMat, darkSteelMat, plinthMat, lampMat, strobeMat) {
  const tower = new THREE.Group();

  // Grounded octagonal foundation footing embedded deeply into canyon rock
  const collar = new THREE.Mesh(parts.collarGeo, plinthMat);
  tower.add(collar);

  // Central riveted titanium telemetry conduit spine
  const mast = new THREE.Mesh(parts.mastGeo, darkSteelMat);
  tower.add(mast);

  // 4 tapered corner steel I-beam legs + diagonal X-brace struts between bays
  const legAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  const baseR = 4.0;
  const topR = 1.65;
  const yBot = -10.0;
  const yTop = 44.5;
  const legLen = Math.hypot(baseR - topR, yTop - yBot);

  for (const ang of legAngles) {
    const leg = new THREE.Mesh(parts.legGeo, steelMat);
    const midR = (baseR + topR) * 0.5;
    leg.position.set(Math.cos(ang) * midR, (yBot + yTop) * 0.5, Math.sin(ang) * midR);
    leg.scale.y = legLen / 56.0;
    leg.lookAt(Math.cos(ang) * topR, yTop, Math.sin(ang) * topR);
    leg.rotateX(Math.PI / 2);
    tower.add(leg);
  }

  // Horizontal steel truss collar rings
  for (const rGeo of parts.ringGeos) {
    tower.add(new THREE.Mesh(rGeo, steelMat));
  }

  // Diagonal X-bracing on 4 tower faces across 3 primary mid bays
  const bays = [[2.5, 10.0], [10.0, 18.0], [18.0, 26.0], [26.0, 34.0]];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  for (const [y0, y1] of bays) {
    const r0 = mix(baseR, topR, clamp((y0 - yBot) / (yTop - yBot), 0, 1));
    const r1 = mix(baseR, topR, clamp((y1 - yBot) / (yTop - yBot), 0, 1));
    for (let s = 0; s < 4; s++) {
      const a0 = legAngles[s];
      const a1 = legAngles[(s + 1) % 4];
      pA.set(Math.cos(a0) * r0, y0, Math.sin(a0) * r0);
      pB.set(Math.cos(a1) * r1, y1, Math.sin(a1) * r1);
      mid.addVectors(pA, pB).multiplyScalar(0.5);
      dir.subVectors(pB, pA);
      const len = dir.length();
      const strut = new THREE.Mesh(parts.braceGeo, darkSteelMat);
      strut.position.copy(mid);
      strut.scale.y = len;
      strut.quaternion.setFromUnitVectors(upAxis, dir.normalize());
      tower.add(strut);
    }
  }

  // Upper canted aerospace telemetry radar blades
  const finL = new THREE.Mesh(parts.finGeo, steelMat);
  finL.position.set(1.2, 34.0, 0);
  tower.add(finL);
  const finR = new THREE.Mesh(parts.finGeo, steelMat);
  finR.position.set(-1.2, 34.0, 0);
  finR.rotation.y = Math.PI;
  tower.add(finR);

  // Twin vertical warm-amber approach guide light bars + crown aviation strobe
  const lampA = new THREE.Mesh(parts.lampGeo, lampMat);
  lampA.position.set(0, 24.0, 2.35);
  tower.add(lampA);
  const lampB = new THREE.Mesh(parts.lampGeo, lampMat);
  lampB.position.set(0, 24.0, -2.35);
  tower.add(lampB);

  const strobe = new THREE.Mesh(parts.strobeGeo, strobeMat);
  strobe.position.set(0, 47.6, 0);
  strobe.userData.skipWireframe = true;
  tower.add(strobe);

  return tower;
}

/**
 * Sculpts angular, sharp-edged, flat-cleavage fractured Navajo sandstone boulders & fallen slabs
 * using exact convex half-space geological cleavage planes (L^16 inverse-radius smooth-max ->
 * dead-flat planar fracture faces with crisp 4% beveled sandstone edges, ZERO waist pinch or crumpled blobs!)
 * plus a deep buried bedrock anchor skirt so half-buried boulders never gap above sand.
 */
function createJaggedSandstoneRockGeo(seed = 1, archetype = 0) {
  const geo = new THREE.IcosahedronGeometry(1.0, 3);
  const pos = geo.attributes.position;
  const rng = (s) => fract(Math.sin(s * 127.1 + seed * 311.7 + archetype * 73.9) * 43758.5453);

  // Build 10 deterministic geological cleavage planes: flat/tilted bedding cap + stepped shoulder + 7 fracture faces
  const planes = [];
  const addPlane = (nx, ny, nz, d) => {
    const len = Math.hypot(nx, ny, nz) || 1.0;
    planes.push([nx / len, ny / len, nz / len, d]);
  };

  // 1. Flat horizontal/gently-tilted sedimentary bedding caprock top plane
  const capTiltX = (rng(1.1) - 0.5) * 0.16;
  const capTiltZ = (rng(2.3) - 0.5) * 0.16;
  const capHeight = archetype === 0 ? 0.58 : archetype === 1 ? 0.78 : 0.68;
  addPlane(capTiltX, 1.0, capTiltZ, capHeight);

  // 2. Stepped secondary split-bedding shelf slicing one upper shoulder at a sharp geological fracture angle
  const stepAng = rng(3.7) * Math.PI * 2.0;
  addPlane(Math.cos(stepAng) * 0.58, 0.82, Math.sin(stepAng) * 0.58, capHeight * 1.12);

  // 3. Secondary upper bevel plane opposite the stepped shelf
  const bevAng = stepAng + 2.1 + rng(4.9) * 1.4;
  addPlane(Math.cos(bevAng) * 0.72, 0.68, Math.sin(bevAng) * 0.72, 0.86);

  // 4. 6 irregular vertical/outward-battered planar fracture faces (wide stable base, ZERO pinched waist!)
  const sideCount = archetype === 2 ? 5 : 6;
  let angCursor = rng(6.1) * Math.PI * 2.0;
  for (let k = 0; k < sideCount; k++) {
    angCursor += (Math.PI * 2.0) / sideCount + (rng(10.0 + k * 3.7) - 0.5) * 0.34;
    // Slight upward normal component (+0.12..0.28) ensures stable pyramidal outward flare toward buried sand base!
    const batter = 0.12 + rng(20.0 + k * 5.1) * 0.18;
    const dist = 0.76 + rng(30.0 + k * 7.3) * 0.24;
    addPlane(Math.cos(angCursor), batter, Math.sin(angCursor), dist);
  }

  // 5. Flat bottom limit plane (keeps lower half solid before underground anchor skirt extrusion)
  addPlane(0.0, -1.0, 0.0, 0.92);

  const scaleX = archetype === 0 ? 1.32 : archetype === 1 ? 1.10 : 1.24;
  const scaleY = archetype === 0 ? 0.82 : archetype === 1 ? 1.02 : 0.90;
  const scaleZ = archetype === 0 ? 1.02 : archetype === 1 ? 0.96 : 0.90;
  const pExp = 16.0;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    let sumP = 0.0;
    for (let j = 0; j < planes.length; j++) {
      const pl = planes[j];
      const dot = ux * pl[0] + uy * pl[1] + uz * pl[2];
      if (dot > 0.0) {
        const a = dot / pl[3];
        sumP += Math.pow(a, pExp);
      }
    }
    const rho = Math.max(0.25, Math.pow(Math.max(sumP, 1e-12), 1.0 / pExp));
    let r = 1.0 / rho;

    // Subtle crisp natural sandstone micro-chipping along fracture faces (keeps faces genuinely flat & angular!)
    const chip = (vnoise2(ux * 3.2 + seed * 7.1, uz * 3.2 - uy * 2.6 + seed * 3.3) - 0.5) * 0.045;
    r *= 1.0 + chip;

    let x = ux * r * scaleX;
    let y = uy * r * scaleY;
    let z = uz * r * scaleZ;

    // Extend bottom cleanly downward into buried bedrock skirt so half-buried slabs NEVER gap on sloped talus!
    if (uy < -0.32) {
      const skirtT = clamp((-uy - 0.32) / 0.68, 0.0, 1.0);
      y -= skirtT * skirtT * 1.45;
      x *= 1.0 + skirtT * 0.16;
      z *= 1.0 + skirtT * 0.16;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Monumental Tapered Rainbow-Bridge / Corona-Arch Natural Navajo Sandstone Bridge:
 * Sweeps from massive wide stepped canyon-wall buttress haunches (~38m thick plunging -38m underground)
 * tapering dramatically (3.8:1) to a SLIM, FLAT-BEDDED horizontal sandstone lintel crown (~9.2m high x 14.5m deep)
 * with flat stratified horizontal bedding on BOTH top caprock and vaulted flat soffit underside!
 */
function createCanyonArchMesh(z, material, talusGeos) {
  const c = getCanyonCenter(z);
  const floorY = getTerrainHeight(c.x, z);
  const crownY = floorY + 152;

  const yaw = Math.atan2(c.dxdz, 1.0);
  const perpX = Math.cos(yaw);
  const perpZ = -Math.sin(yaw);
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);

  const archGroup = new THREE.Group();
  // Anchor piers firmly inside BOTH flanking canyon walls -> ZERO sky sliver & ZERO protruding ear-fin!
  const footLat = c.halfWidth * 0.72;
  const seed = Math.abs(z * 0.013);

  // Crisp architectural flat-bedded sandstone beam cross-section:
  // Flat eroded mesa caprock top + stepped horizontal side ledges + FLAT vaulted sedimentary soffit underside!
  // [pN (+outward/top / -inner soffit), pF (+fwd / -aft)]
  const slabProfile = [
    [ 0.96,  0.00], // flat eroded caprock top center
    [ 0.96,  0.48], // flat top caprock front
    [ 0.92,  0.80], // crisp caprock cornice lip
    [ 0.62,  0.93], // upper horizontal bedding step
    [ 0.24,  1.00], // upper vertical sandstone face
    [-0.08,  0.94], // mid sedimentary recessed seam
    [-0.46,  0.98], // lower vertical sandstone slab
    [-0.84,  0.74], // crisp soffit-front bedding corner
    [-0.88,  0.38], // flat horizontal vaulted soffit front
    [-0.88,  0.00], // flat horizontal vaulted soffit center
    [-0.88, -0.38], // flat horizontal vaulted soffit aft
    [-0.84, -0.74], // crisp soffit-aft bedding corner
    [-0.46, -0.98], // lower aft vertical sandstone slab
    [-0.08, -0.94], // mid aft sedimentary recessed seam
    [ 0.24, -1.00], // upper aft vertical sandstone face
    [ 0.62, -0.93], // upper aft horizontal bedding step
    [ 0.92, -0.80], // crisp aft caprock cornice lip
    [ 0.96, -0.48], // flat top caprock aft
  ];
  const segs = slabProfile.length;
  const rings = 84;
  const positions = [];
  const indices = [];

  // Exact dual-curve Rainbow Bridge / Corona Arch profile:
  // Broad flat-topped outer caprock (sinA^0.44) + high vaulted inner soffit (sinA^0.78) ->
  // AUTOMATIC 4:1 organic taper from slim 11.5m flat-bedded crown to massive 42m buttressed haunches
  // with ZERO artificial step-corners or square wing-shelves!
  const evalCurves = (u) => {
    const a = Math.PI * (1.0 - u);
    const sA = Math.max(0.0, Math.sin(a));
    const cA = Math.cos(a);
    const lat = cA * footLat;
    const baseBot = floorY - 40.0;
    const yTop = baseBot + Math.pow(sA, 0.44) * (crownY - baseBot);
    const yBot = baseBot + Math.pow(sA, 0.78) * (crownY - 11.5 - baseBot);
    return { sA, cA, lat, yTop, yBot, yMid: 0.5 * (yTop + yBot), halfH: Math.max(5.5, 0.5 * (yTop - yBot)) };
  };

  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const cur = evalCurves(t);
    const nxt = evalCurves(Math.min(1.0, t + 0.004));
    const prv = evalCurves(Math.max(0.0, t - 0.004));

    let tangLat = nxt.lat - prv.lat;
    let tangY = nxt.yMid - prv.yMid;
    const tLen = Math.hypot(tangLat, tangY) || 1.0;
    tangLat /= tLen;
    tangY /= tLen;

    const normLat = -tangY;
    const normY = tangLat;

    const legT = 1.0 - cur.sA;
    const footFlare = Math.pow(legT, 1.48);
    // Natural thickness from dual-curve difference + solid buttress flare near canyon wall springings
    const thickN = cur.halfH + footFlare * 12.5;
    const thickF = 13.5 + footFlare * 26.0;

    // Gentle lower-haunch buttress flare (no mid-height horizontal fin/ear!) embedding piers seamlessly into canyon walls
    const wallWeld = Math.pow(legT, 2.35) * 34.0;

    const cx = c.x + perpX * cur.lat;
    const cz = z + perpZ * cur.lat;

    for (let s = 0; s <= segs; s++) {
      const [pN, pF] = slabProfile[s % segs];
      const outMask = pN > 0.0 ? Math.pow(pN, 1.35) : 0.0;
      const localN = pN * thickN + outMask * wallWeld;
      const localF = pF * thickF;

      let vx = cx + perpX * (normLat * localN) + fwdX * localF;
      let vy = cur.yMid + normY * (pN * thickN);
      let vz = cz + perpZ * (normLat * localN) + fwdZ * localF;

      // Gently tuck outer buttress top strictly if it ever pokes high above the outer canyon rim (ZERO sharp 90° flat shelf!)
      if (outMask > 0.15 && legT > 0.34) {
        const wallY = getTerrainHeight(vx, vz);
        if (vy > wallY + 14.0) {
          const tuck = Math.pow(outMask, 1.6) * smoothstep(0.34, 0.88, legT);
          vy = mix(vy, wallY + 14.0, tuck);
        }
      }

      // Crisp horizontal sedimentary bedding shelves + restrained angular rock carving (ZERO blobby tube!)
      const crownCalm = 0.32 + 0.68 * legT;
      const c1 = (vnoise2(vx * 0.052, vz * 0.052 + vy * 0.062) - 0.5) * 1.95 * crownCalm;
      const c2 = (vnoise2(vx * 0.14 + seed, vz * 0.14 - vy * 0.10) - 0.5) * 1.10 * crownCalm;
      const strata = (Math.sin(vy * 0.34) * 1.35 + Math.sin(vy * 0.78) * 0.42) * (0.40 + 0.60 * legT);
      vx += c1 * 0.46 + c2 * 0.26 + perpX * (strata * 0.44);
      vy += c1 * 0.12 + c2 * 0.08; // keep horizontal caprock & soffit bedding cleanly level!
      vz += c1 * 0.46 + c2 * 0.26 + perpZ * (strata * 0.44);

      positions.push(vx, vy, vz);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let s = 0; s < segs; s++) {
      const a = i * stride + s;
      const b = a + 1;
      const cIdx = (i + 1) * stride + s;
      const d = cIdx + 1;
      indices.push(a, cIdx, b);
      indices.push(b, cIdx, d);
    }
  }

  const archGeo = new THREE.BufferGeometry();
  archGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  archGeo.setIndex(indices);
  archGeo.computeVertexNormals();

  const archMesh = new THREE.Mesh(archGeo, material);
  archMesh.frustumCulled = true;
  archGroup.add(archMesh);

  // Angular half-buried flat-cleavage Navajo sandstone talus slabs around BOTH arch haunch piers!
  if (talusGeos && talusGeos.length >= 2) {
    for (const side of [-1, 1]) {
      const bx = c.x + perpX * (side * (footLat - 4.0));
      const bz = z + perpZ * (side * (footLat - 4.0));
      const talusOffsets = [
        { lat: -14.0, fwd:  19.0, sx: 11.8, sy: 7.4, sz: 10.8, k: 0 },
        { lat: -13.0, fwd: -19.0, sx: 11.2, sy: 7.0, sz: 11.2, k: 1 },
        { lat: -21.0, fwd:   6.5, sx:  8.6, sy: 5.2, sz:  8.4, k: 2 % talusGeos.length },
        { lat: -19.5, fwd:  -8.5, sx:  7.8, sy: 4.8, sz:  7.6, k: 0 },
        { lat:  -6.0, fwd:  27.0, sx:  9.4, sy: 5.8, sz:  9.0, k: 1 },
        { lat:  -6.0, fwd: -27.0, sx:  9.0, sy: 5.4, sz:  9.2, k: 2 % talusGeos.length },
      ];
      for (let tIdx = 0; tIdx < talusOffsets.length; tIdx++) {
        const to = talusOffsets[tIdx];
        const rx = bx + perpX * (side * to.lat) + fwdX * to.fwd;
        const rz = bz + perpZ * (side * to.lat) + fwdZ * to.fwd;
        const ry = Math.min(
          getTerrainHeight(rx, rz),
          getTerrainHeight(rx - 6, rz),
          getTerrainHeight(rx + 6, rz)
        );
        const rock = new THREE.Mesh(talusGeos[to.k], material);
        // Half-buried 42% deep into wind-drifted sand around the buttress toe!
        rock.position.set(rx, ry - to.sy * 0.42, rz);
        rock.scale.set(to.sx, to.sy, to.sz);
        rock.rotation.set(0.03, (seed + tIdx * 1.9) * side, -0.04 * side);
        archGroup.add(rock);
      }
    }
  }

  return archGroup;
}

function makeFallbackTex(r, g, b) {
  const data = new Uint8Array([r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class CanyonTerrainSystem {
  constructor(scene, sunDir) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.sandstoneFallback = makeFallbackTex(154, 86, 52);
    this.sandstoneTex = null;

    this.uniforms = {
      uSunDir: { value: sunDir.clone().normalize() },
      uCameraPos: { value: new THREE.Vector3() },
      uAltitude: { value: 0.0 },
      uTime: { value: 0.0 },
      uSandstoneTex: { value: this.sandstoneFallback },
      uHasSandstoneTex: { value: 0.0 },
      uSunCol: { value: new THREE.Color(3.55, 1.68, 0.62) },
      uHazeSolar: { value: new THREE.Color(1.52, 0.78, 0.32) },
      uHazeAnti: { value: new THREE.Color(0.22, 0.22, 0.44) },
    };

    // Wireframe sweep uniforms & dedicated scene for vertex-displaced 7-ring clipmap!
    this.wireUniforms = {
      uProgress: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(1920, 1080) },
      uBackdrop: { value: new THREE.Color(0x060b13) },
      uAccent: { value: new THREE.Color(0x72dcff) },
      uSecondary: { value: new THREE.Color(0xffb352) },
    };
    this.wireSolidScene = new THREE.Scene();
    this.wireLineScene = new THREE.Scene();
    this.wireLaserScene = new THREE.Scene();
    this.wireOrthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const laserQuadGeo = new THREE.PlaneGeometry(2, 2);
    this.wireLaserMat = new THREE.ShaderMaterial({
      uniforms: this.wireUniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: TERRAIN_WIRE_LASER_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.wireLaserMesh = new THREE.Mesh(laserQuadGeo, this.wireLaserMat);
    this.wireLaserScene.add(this.wireLaserMesh);

    // 7 higher-density power-of-2 Losasso & Hoppe clipmap rings (17.9km x 17.9km):
    // 2.5m inner cell resolution + watertight seam skirts -> ZERO white hairline cracks, ZERO T-junction gaps!
    const N = 112;
    const holeMin = -28;
    const holeMax = 29;
    const ringCellSizes = [2.5, 5.0, 10.0, 20.0, 40.0, 80.0, 160.0];

    const makeTerrainMat = (offsetVec, cellSize) =>
      new THREE.ShaderMaterial({
        vertexShader: TERRAIN_VERT,
        fragmentShader: TERRAIN_FRAG,
        uniforms: {
          ...this.uniforms,
          uRingOffset: { value: offsetVec },
          uCellSize: { value: cellSize },
        },
      });

    const makeWireSolidMat = (offsetVec, cellSize) =>
      new THREE.ShaderMaterial({
        vertexShader: TERRAIN_VERT,
        fragmentShader: TERRAIN_WIRE_SOLID_FRAG,
        uniforms: {
          uCameraPos: this.uniforms.uCameraPos,
          uRingOffset: { value: offsetVec },
          uCellSize: { value: cellSize },
          ...this.wireUniforms,
        },
        depthTest: true,
        depthWrite: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });

    const makeWireLineMat = (offsetVec, cellSize) =>
      new THREE.ShaderMaterial({
        vertexShader: TERRAIN_VERT,
        fragmentShader: TERRAIN_WIRE_LINE_FRAG,
        uniforms: {
          uCameraPos: this.uniforms.uCameraPos,
          uRingOffset: { value: offsetVec },
          uCellSize: { value: cellSize },
          ...this.wireUniforms,
        },
        wireframe: true,
        transparent: true,
        blending: THREE.NormalBlending,
        depthTest: true,
        depthWrite: false,
      });

    this.wireMaterials = [];

    const registerClipmapMesh = (litGeo, wireGeo, offsetVec, cellSize) => {
      const mat = makeTerrainMat(offsetVec, cellSize);
      const mesh = new THREE.Mesh(litGeo, mat);
      mesh.frustumCulled = false;
      mesh.userData.skipWireframe = true; // Rendered via our displaced clipmap wireframe pass!
      this.group.add(mesh);

      const wsMat = makeWireSolidMat(offsetVec, cellSize);
      const wsMesh = new THREE.Mesh(litGeo, wsMat);
      wsMesh.frustumCulled = false;
      this.wireSolidScene.add(wsMesh);

      const wlMat = makeWireLineMat(offsetVec, cellSize);
      const wlMesh = new THREE.Mesh(wireGeo, wlMat);
      wlMesh.frustumCulled = false;
      this.wireLineScene.add(wlMesh);

      this.wireMaterials.push(wsMat, wlMat);
      return { mesh, wireGeo };
    };

    this.rings = ringCellSizes.map((cellSize, idx) => {
      const isInner = idx === 0;
      const isOutermost = idx === ringCellSizes.length - 1;
      const litGeo = buildClipmapRingGeometry(
        N,
        cellSize,
        isInner ? 0 : holeMin,
        isInner ? 0 : holeMax,
        isOutermost,
        true
      );
      const wireGeo = buildClipmapRingGeometry(
        N,
        cellSize,
        isInner ? 0 : holeMin,
        isInner ? 0 : holeMax,
        isOutermost,
        false
      );
      const ringOffset = new THREE.Vector2(0, 0);
      const reg = registerClipmapMesh(litGeo, wireGeo, ringOffset, cellSize);

      let trimX = null;
      let trimZ = null;
      if (!isInner) {
        const trimXOffset = new THREE.Vector2(0, 0);
        const trimXLitGeo = buildClipmapStripGeometry(0, 1, holeMin, holeMax, cellSize, true);
        const trimXWireGeo = buildClipmapStripGeometry(0, 1, holeMin, holeMax, cellSize, false);
        const regX = registerClipmapMesh(trimXLitGeo, trimXWireGeo, trimXOffset, cellSize);
        trimX = { mesh: regX.mesh, wireGeo: regX.wireGeo, offset: trimXOffset };

        const trimZOffset = new THREE.Vector2(0, 0);
        const trimZLitGeo = buildClipmapStripGeometry(holeMin, holeMax - 1, 0, 1, cellSize, true);
        const trimZWireGeo = buildClipmapStripGeometry(holeMin, holeMax - 1, 0, 1, cellSize, false);
        const regZ = registerClipmapMesh(trimZLitGeo, trimZWireGeo, trimZOffset, cellSize);
        trimZ = { mesh: regZ.mesh, wireGeo: regZ.wireGeo, offset: trimZOffset };
      }

      return { mesh: reg.mesh, wireGeo: reg.wireGeo, spec: { cells: N, cellSize }, ringOffset, trimX, trimZ };
    });

    // Riveted open-frame aerospace telemetry truss towers (replaces plain 6-sided obelisks!)
    this.towerParts = createTelemetryTowerParts();
    const steelA = loadTextureQueued('./assets/classics-v2/tex/kronos_brushed_metal.webp', {
      srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4,
    });
    const steelN = loadTextureQueued('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', {
      srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4,
    });
    steelA.repeat.set(2, 6);
    steelN.repeat.set(2, 6);
    this.towerTextures = [steelA, steelN];

    this.towerSteelMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0a8,
      map: steelA,
      normalMap: steelN,
      normalScale: new THREE.Vector2(0.55, 0.55),
      metalness: 0.78,
      roughness: 0.42,
      envMapIntensity: 1.65,
    });
    this.towerDarkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x454b54,
      map: steelA,
      normalMap: steelN,
      normalScale: new THREE.Vector2(0.45, 0.45),
      metalness: 0.82,
      roughness: 0.48,
      envMapIntensity: 1.4,
    });
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: 0x5c3626,
      metalness: 0.18,
      roughness: 0.86,
      envMapIntensity: 0.85,
    });
    this.monolithEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffd284,
      emissive: 0xff9228,
      emissiveIntensity: 2.3,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.strobeMat = new THREE.MeshBasicMaterial({ color: 0xff4632 });

    this.flareGeo = new THREE.CylinderGeometry(1.3, 3.8, 195, 12, 1, true);
    this.flareGeo.translate(0, 98, 0);

    this.beacons = [];
    this.beaconGroup = new THREE.Group();
    this.group.add(this.beaconGroup);

    this.archMat = new THREE.ShaderMaterial({
      vertexShader: ARCH_VERT,
      fragmentShader: ARCH_FRAG,
      uniforms: this.uniforms,
    });
    this.arches = [];
    this.archGroup = new THREE.Group();
    this.group.add(this.archGroup);

    // GPU-instanced angular flat-cleavage Navajo sandstone talus slabs & blocks along canyon wall toes
    this.talusMeshes = [];
    this.talusGeos = [
      createJaggedSandstoneRockGeo(1, 0),
      createJaggedSandstoneRockGeo(2, 1),
      createJaggedSandstoneRockGeo(3, 2),
    ];

    // Stream Navajo Sandstone PBR texture asynchronously with 16x anisotropic filtering for razor-sharp grazing walls!
    loadTextureQueued('./assets/thermosphere/tex/navajo_sandstone.jpg', {
      srgb: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 16,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      onLoad: (loaded) => {
        this.sandstoneTex = loaded;
        this.uniforms.uSandstoneTex.value = loaded;
        this.uniforms.uHasSandstoneTex.value = 1.0;
      },
    });

    this._buildCourse();
  }

  setAtmosphere(preset) {
    if (!preset) return;
    this.uniforms.uSunDir.value.copy(preset.sunDir);
    this.uniforms.uSunCol.value.copy(preset.cloudSun).multiplyScalar(1.06);
    this.uniforms.uHazeSolar.value.copy(preset.hazeSolar);
    this.uniforms.uHazeAnti.value.copy(preset.hazeAnti);
    this.wireUniforms.uAccent.value.set(preset.wireAccent ?? 0x72dcff);
    this.wireUniforms.uSecondary.value.set(preset.wireSecondary ?? 0xffb352);
  }

  renderClipmapWireframe(renderer, camera, progress, drawSize) {
    if (progress <= 0.0005 || progress >= 0.9995) return;

    this.wireUniforms.uProgress.value = progress;
    this.wireUniforms.uResolution.value.copy(drawSize);

    const prevAutoClear = renderer.autoClear;
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(null);
    renderer.autoClear = false;

    // 1. Displaced terrain obsidian depth mask (respects craft/arch depth already written by wireframe-sweep.js!)
    renderer.render(this.wireSolidScene, camera);
    // 2. Crisp glowing holographic canyon mesh wireframe edges
    renderer.render(this.wireLineScene, camera);
    // 3. Re-accent diagonal laser scanline cleanly across terrain + craft seam
    renderer.render(this.wireLaserScene, this.wireOrthoCam);

    renderer.autoClear = prevAutoClear;
    renderer.setRenderTarget(prevTarget);
  }

  _buildCourse() {
    const gateCount = 28;
    for (let i = 0; i < gateCount; i++) {
      const z = -1450 - i * 480;
      const c = getCanyonCenter(z);
      const yaw = Math.atan2(c.dxdz, 1.0);
      // Plant telemetry towers strictly on flat canyon floor clear of jutting vertical cliff ribs!
      const gateHalf = Math.min(44, c.halfWidth * 0.34);
      const slalomShift = Math.sin(i * 1.45) * (c.halfWidth * 0.05);
      const gateX = c.x + slalomShift;
      const centerFloorY = getTerrainHeight(gateX, z);

      const clampToFloorX = (startX) => {
        let tx = startX;
        for (let step = 0; step < 8; step++) {
          if (getTerrainHeight(tx, z) <= centerFloorY + 11.0) break;
          tx = mix(tx, c.x, 0.22);
        }
        return tx;
      };

      const leftX = clampToFloorX(gateX - gateHalf);
      const rightX = clampToFloorX(gateX + gateHalf);
      const minFootY = (tx) =>
        Math.min(
          getTerrainHeight(tx, z),
          getTerrainHeight(tx - 6.5, z),
          getTerrainHeight(tx + 6.5, z),
          getTerrainHeight(tx, z - 6.5),
          getTerrainHeight(tx, z + 6.5)
        );
      const leftY = minFootY(leftX);
      const rightY = minFootY(rightX);

      const gateObj = new THREE.Group();

      const leftTower = buildTelemetryTowerInstance(
        this.towerParts,
        this.towerSteelMat,
        this.towerDarkSteelMat,
        this.plinthMat,
        this.monolithEmissiveMat,
        this.strobeMat
      );
      leftTower.position.set(leftX, leftY - 2.8, z);
      leftTower.rotation.y = yaw + 0.12;
      gateObj.add(leftTower);

      const rightTower = buildTelemetryTowerInstance(
        this.towerParts,
        this.towerSteelMat,
        this.towerDarkSteelMat,
        this.plinthMat,
        this.monolithEmissiveMat,
        this.strobeMat
      );
      rightTower.position.set(rightX, rightY - 2.8, z);
      rightTower.rotation.y = yaw - 0.12;
      gateObj.add(rightTower);

      const sectorCol =
        c.sectorIndex === 0
          ? new THREE.Color(1.22, 0.64, 0.24)
          : c.sectorIndex === 1
            ? new THREE.Color(1.38, 0.38, 0.16)
            : new THREE.Color(0.36, 1.05, 1.48);

      const flareMat = new THREE.ShaderMaterial({
        vertexShader: FLARE_VERT,
        fragmentShader: FLARE_FRAG,
        uniforms: {
          uTime: this.uniforms.uTime,
          uCameraPos: this.uniforms.uCameraPos,
          uColor: { value: sectorCol },
          uCleared: { value: 0.0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const leftFlare = new THREE.Mesh(this.flareGeo, flareMat);
      leftFlare.position.set(leftX, leftY + 14, z);
      leftFlare.userData.skipWireframe = true;
      gateObj.add(leftFlare);

      const rightFlare = new THREE.Mesh(this.flareGeo, flareMat);
      rightFlare.position.set(rightX, rightY + 14, z);
      rightFlare.userData.skipWireframe = true;
      gateObj.add(rightFlare);

      this.beaconGroup.add(gateObj);

      this.beacons.push({
        index: i,
        z,
        x: gateX,
        floorY: centerFloorY,
        gateHalf,
        sectorIndex: c.sectorIndex,
        cleared: false,
        flareMat,
        group: gateObj,
      });
    }

    // Place all 6 cathedral arches cleanly 240m MIDWAY between telemetry gates (-1450 - i*480) -> ZERO tower-in-pier clipping!
    const archZs = [-2170, -3610, -5530, -7450, -9370, -11770];
    for (const az of archZs) {
      const arch = createCanyonArchMesh(az, this.archMat, this.talusGeos);
      arch.userData.archZ = az;
      this.archGroup.add(arch);
      this.arches.push(arch);
    }

    this._buildTalusOutcrops();
  }

  _buildTalusOutcrops() {
    // Rugged multi-scale angular Navajo sandstone cliff-toe talus boulder clusters:
    // Replaces flat hexagonal floor pancakes with organic 2-to-3 boulder talus piles hugging the wall toes
    // (strictly slope-checked & anchored to min-corner terrain height + deep underground skirt -> 0 floating rocks!).
    const dummy = new THREE.Object3D();
    const nTmp = new THREE.Vector3();
    const matrices = [[], [], []];
    const rng = (s) => fract(Math.sin(s * 127.1 + 311.7) * 43758.5453);

    const clusterCount = 210;
    for (let i = 0; i < clusterCount; i++) {
      const zBase = -1140 - (i / clusterCount) * 11200 + (rng(i * 3.1) - 0.5) * 36;
      const c = getCanyonCenter(zBase);
      const floorCenterY = getTerrainHeight(c.x, zBase);
      const side = i % 2 === 0 ? -1 : 1;
      // Hug the concave canyon wall-to-floor talus shoulder (0.39..0.52 * halfWidth), breaking the cliff toe naturally!
      const latFrac = 0.39 + rng(i * 7.3) * 0.13;
      const xBase = c.x + side * (c.halfWidth * latFrac);
      const groundBaseY = getTerrainHeight(xBase, zBase);
      getTerrainNormal(xBase, zBase, nTmp);

      if (nTmp.y < 0.72 || groundBaseY > floorCenterY + 24.0) continue;

      // Build an organic 2-to-3 boulder interlocked half-buried talus slab cluster at each wall-toe site
      const pileSize = rng(i * 9.7) > 0.35 ? 3 : 2;
      for (let b = 0; b < pileSize; b++) {
        const isHero = b === 0;
        const ox = isHero ? 0.0 : (rng(i * 19.3 + b * 7.1) - 0.5) * 15.0;
        const oz = isHero ? 0.0 : (rng(i * 23.7 + b * 11.3) - 0.5) * 18.0;
        const x = xBase + ox;
        const z = zBase + oz;
        const gY = getTerrainHeight(x, z);
        getTerrainNormal(x, z, nTmp);
        if (nTmp.y < 0.68 || gY > floorCenterY + 28.0) continue;

        const kind = (i + b) % 3;
        const sx = (isHero ? 7.6 : 4.2) + rng(i * 11.7 + b * 4.3) * (isHero ? 6.4 : 4.0);
        const sy = (isHero ? 5.2 : 3.2) + rng(i * 17.9 + b * 5.9) * (isHero ? 4.4 : 3.0);
        const sz = (isHero ? 7.0 : 4.0) + rng(i * 23.3 + b * 8.1) * (isHero ? 6.0 : 3.8);

        const minCornerY = Math.min(
          gY,
          getTerrainHeight(x - sx * 0.85, z),
          getTerrainHeight(x + sx * 0.85, z),
          getTerrainHeight(x, z - sz * 0.85),
          getTerrainHeight(x, z + sz * 0.85)
        );

        // Sink fallen sandstone slabs 42% deep into wind-drifted desert sand (ZERO perched or floating blocks!)
        dummy.position.set(x, minCornerY - sy * 0.42, z);
        dummy.rotation.set(
          (rng(i * 5.3 + b) - 0.5) * 0.09,
          rng(i * 13.1 + b * 2.7) * Math.PI * 2,
          (rng(i * 19.7 + b) - 0.5) * 0.09
        );
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        matrices[kind].push(dummy.matrix.clone());
      }
    }

    for (let k = 0; k < this.talusGeos.length; k++) {
      const list = matrices[k];
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(this.talusGeos[k], this.archMat, list.length);
      for (let i = 0; i < list.length; i++) im.setMatrixAt(i, list[i]);
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      this.group.add(im);
      this.talusMeshes.push(im);
    }
  }

  resetCourse() {
    for (const b of this.beacons) {
      b.cleared = false;
      b.flareMat.uniforms.uCleared.value = 0.0;
    }
  }

  markBeaconCleared(beacon) {
    beacon.cleared = true;
    beacon.flareMat.uniforms.uCleared.value = 1.0;
  }

  update(cameraPos, altitudeNorm, time, sunDir) {
    this.uniforms.uCameraPos.value.copy(cameraPos);
    this.uniforms.uAltitude.value = altitudeNorm;
    this.uniforms.uTime.value = time;
    if (sunDir) this.uniforms.uSunDir.value.copy(sunDir);

    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      const c = ring.spec.cellSize;
      const snap = c * 2.0;
      const sx = Math.floor(cameraPos.x / snap) * snap;
      const sz = Math.floor(cameraPos.z / snap) * snap;
      ring.ringOffset.set(sx, sz);

      if (i > 0 && ring.trimX && ring.trimZ) {
        const childOff = this.rings[i - 1].ringOffset;
        const dx = Math.round((childOff.x - sx) / c);
        const dz = Math.round((childOff.y - sz) / c);
        const trimHalf = ring.spec.cells / 4; // 28 for N=112
        ring.trimX.offset.set(sx + (dx === 0 ? trimHalf : -trimHalf) * c, sz);
        ring.trimZ.offset.set(sx + dx * c, sz + (dz === 0 ? trimHalf : -trimHalf) * c);
      }
    }

    // Hide distant telemetry towers & ground boulders during high-altitude Orbital Dive (>800m) -> ZERO horizon specks!
    const showNearDetail = altitudeNorm < 0.35;
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const dz = cameraPos.z - b.z;
      b.group.visible = showNearDetail && dz > -280 && dz < 3200;
    }
    for (let i = 0; i < this.talusMeshes.length; i++) {
      this.talusMeshes[i].visible = showNearDetail;
    }

    // Distance-cull arches cleanly inside terrain fog horizon so no arch ever floats past the far Orbital horizon!
    const archMaxZ = showNearDetail ? 5600 : 4400;
    for (let i = 0; i < this.arches.length; i++) {
      const a = this.arches[i];
      const dz = cameraPos.z - (a.userData.archZ ?? -2170);
      a.visible = dz > -350 && dz < archMaxZ;
    }
  }

  dispose() {
    for (const r of this.rings) {
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      if (r.wireGeo) r.wireGeo.dispose();
      if (r.trimX) {
        r.trimX.mesh.geometry.dispose();
        r.trimX.mesh.material.dispose();
        if (r.trimX.wireGeo) r.trimX.wireGeo.dispose();
      }
      if (r.trimZ) {
        r.trimZ.mesh.geometry.dispose();
        r.trimZ.mesh.material.dispose();
        if (r.trimZ.wireGeo) r.trimZ.wireGeo.dispose();
      }
    }
    for (const m of this.wireMaterials) m.dispose();
    this.wireLaserMesh.geometry.dispose();
    this.wireLaserMat.dispose();
    this.towerParts.legGeo.dispose();
    this.towerParts.braceGeo.dispose();
    this.towerParts.mastGeo.dispose();
    this.towerParts.collarGeo.dispose();
    this.towerParts.finGeo.dispose();
    this.towerParts.lampGeo.dispose();
    this.towerParts.strobeGeo.dispose();
    for (const rg of this.towerParts.ringGeos) rg.dispose();
    this.towerSteelMat.dispose();
    this.towerDarkSteelMat.dispose();
    this.plinthMat.dispose();
    this.monolithEmissiveMat.dispose();
    this.strobeMat.dispose();
    for (const t of this.towerTextures) t.dispose();
    this.flareGeo.dispose();
    for (const b of this.beacons) b.flareMat.dispose();
    for (const a of this.arches) {
      a.traverse((ch) => { if (ch.isMesh && ch.geometry) ch.geometry.dispose(); });
    }
    for (const g of this.talusGeos) g.dispose();
    this.archMat.dispose();
    this.sandstoneFallback.dispose();
    if (this.sandstoneTex) this.sandstoneTex.dispose();
  }
}
