import * as THREE from 'three';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';

/**
 * THERMOSPHERE — Deterministic Stratified Red-Rock Canyon & Clipmap Terrain
 *
 * Exports shared JS/GLSL terrain math (`getTerrainHeight`, `getCanyonCenter`,
 * `getSectorInfo`, `getCloudRiverFactor`) so proximity sensing, ground-effect
 * lift, beacon placement, and collision match the GPU clipmap millimeter-for-millimeter.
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

// --- Pure Deterministic Math (Bit-Consistent Across JS & GLSL) ---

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
    // Domain rotation to break axis alignment
    const nx = x * 1.62 - y * 1.18 + 17.3;
    const ny = x * 1.18 + y * 1.62 + 9.1;
    x = nx;
    y = ny;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Returns canyon spine & sector blend weights at world coordinate z.
 * Flight runs along -Z, so forward distance is progress = max(0, -z).
 */
export function getCanyonCenter(z) {
  const progress = Math.max(0.0, -z);
  // Smooth winding S-curves flyable at supersonic Mach 0.6 - 1.4
  const x =
    Math.sin(z * 0.00052) * 320.0 +
    Math.sin(z * 0.00132 + 1.15) * 138.0 +
    Math.cos(z * 0.00024) * 165.0;

  // Analytical tangent dx/dz for aligning beacons and flight assist
  const dxdz =
    Math.cos(z * 0.00052) * 320.0 * 0.00052 +
    Math.cos(z * 0.00132 + 1.15) * 138.0 * 0.00132 -
    Math.sin(z * 0.00024) * 165.0 * 0.00024;

  // Sector smooth blend factors (cycles gracefully beyond 14km for endless speedruns)
  const s2 = smoothstep(3800.0, 4600.0, progress);
  const s3 = smoothstep(8400.0, 9200.0, progress);

  // Canyon width tightens dramatically in Sector 2 (Obsidian Spire Rift)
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

/**
 * Evaluates cloud-river mist density [0..1] in lower canyon gorges for thermal slipstream boost.
 */
export function getCloudRiverFactor(x, y, z) {
  const c = getCanyonCenter(z);
  const lateral = Math.abs(x - c.x);
  const inChannel = 1.0 - smoothstep(c.halfWidth * 0.75, c.halfWidth * 1.45, lateral);
  // Pockets of canyon mist in Sectors 1 & 2, thick continuous cloud sea in Sector 3
  const pocket = smoothstep(0.32, 0.78, 0.5 + 0.5 * Math.sin(z * 0.0019 + 0.7) * Math.cos(z * 0.0007));
  const riverStrength = mix(pocket * 0.65, 1.0, c.s3);
  const ceiling = mix(92.0, 142.0, c.s3);
  const altBand = smoothstep(22.0, 52.0, y) * (1.0 - smoothstep(ceiling - 24.0, ceiling + 18.0, y));
  return clamp(inChannel * riverStrength * altBand, 0.0, 1.0);
}

/**
 * Exact deterministic heightfield shared with GLSL vertex/fragment shaders.
 */
export function getTerrainHeight(x, z) {
  const progress = Math.max(0.0, -z);
  const centerX =
    Math.sin(z * 0.00052) * 320.0 +
    Math.sin(z * 0.00132 + 1.15) * 138.0 +
    Math.cos(z * 0.00024) * 165.0;

  const s2 = smoothstep(3800.0, 4600.0, progress);
  const s3 = smoothstep(8400.0, 9200.0, progress);
  const halfWidth = mix(mix(132.0, 96.0, s2), 118.0, s3) + Math.sin(z * 0.0021) * 16.0;
  const floorBase = 10.0 + Math.sin(z * 0.0009) * 4.5 + s3 * 12.0;

  // Lateral offset from canyon centerline, modulated by gentle meandering edge noise
  const edgeNoise = (vnoise2(x * 0.0042 + 3.1, z * 0.0042) - 0.5) * 42.0;
  const dx = x - centerX;
  const absDx = Math.abs(dx + edgeNoise * 0.55);

  // Normalized wall factor: 0 on canyon wash floor, 1 atop mesas
  const wallT = smoothstep(halfWidth * 0.42, halfWidth * 1.48, absDx);

  // Ridged multifractal geological uplift
  const ridgeMacro = ridgedFbm(x * 0.00115, z * 0.00115);
  const ridgeDetail = ridgedFbm(x * 0.0041 + 11.7, z * 0.0041 - 6.3);

  // Floor ripples (subtle desert wash dunes, fair for 10m ground-effect skimming)
  const floorRipples =
    Math.sin(x * 0.045 + z * 0.022) * 1.8 +
    (ridgeDetail - 0.4) * 6.5 * (1.0 - wallT);

  // Towering sandstone mesas & obsidian caldera walls
  const wallScale = mix(mix(255.0, 315.0, s2), 345.0, s3);
  let mesaHeight = wallT * (145.0 + ridgeMacro * wallScale + ridgeDetail * 42.0);

  // Flat-topped Monument Valley mesa cap (soft clamp in Sector 1, sharper jagged peaks in Sectors 2-3)
  const capHeight = mix(330.0, 440.0, s2);
  const capped = capHeight * Math.tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.42);

  // Geological sandstone strata bench terracing
  const terraceAmp = mix(5.8, 3.6, s2);
  const strataSteps =
    Math.sin(mesaHeight * 0.145) * terraceAmp +
    Math.sin(mesaHeight * 0.34) * (terraceAmp * 0.38);
  mesaHeight += strataSteps * wallT * smoothstep(20.0, 90.0, mesaHeight);

  // Sector 2 & 3 dramatic off-center obsidian rock spires rising from canyon edges
  const spireActivity = s2 * (1.0 - s3 * 0.35);
  let spireH = 0.0;
  if (spireActivity > 0.001) {
    const cellLen = 520.0;
    const cellIdx = Math.floor(z / cellLen);
    const localZ = z - (cellIdx + 0.5) * cellLen;
    const side = (Math.abs(cellIdx) % 2 === 0 ? 1.0 : -1.0);
    const spireCenterX = centerX + side * (halfWidth * 0.56);
    const sdx = x - spireCenterX;
    const distSq = sdx * sdx + localZ * localZ;
    const spireProfile = Math.exp(-distSq / (34.0 * 34.0));
    spireH = spireProfile * (185.0 + ridgeDetail * 55.0) * spireActivity;
  }

  return floorBase + floorRipples + mesaHeight + spireH;
}

/**
 * Central-difference analytical normal on CPU for beacon grounding & bounce physics.
 */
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
    sin(z * 0.00052) * 320.0 +
    sin(z * 0.00132 + 1.15) * 138.0 +
    cos(z * 0.00024) * 165.0;

  float s2 = smoothstep(3800.0, 4600.0, progress);
  float s3 = smoothstep(8400.0, 9200.0, progress);
  outS2 = s2;
  outS3 = s3;

  float halfWidth = mix(mix(132.0, 96.0, s2), 118.0, s3) + sin(z * 0.0021) * 16.0;
  float floorBase = 10.0 + sin(z * 0.0009) * 4.5 + s3 * 12.0;

  float edgeNoise = (tVnoise2(vec2(x * 0.0042 + 3.1, z * 0.0042)) - 0.5) * 42.0;
  float absDx = abs((x - centerX) + edgeNoise * 0.55);

  float wallT = smoothstep(halfWidth * 0.42, halfWidth * 1.48, absDx);
  outWallT = wallT;

  float ridgeMacro = tRidgedFbm(xz * 0.00115);
  float ridgeDetail = tRidgedFbm(xz * 0.0041 + vec2(11.7, -6.3));

  float floorRipples =
    sin(x * 0.045 + z * 0.022) * 1.8 +
    (ridgeDetail - 0.4) * 6.5 * (1.0 - wallT);

  float wallScale = mix(mix(255.0, 315.0, s2), 345.0, s3);
  float mesaHeight = wallT * (145.0 + ridgeMacro * wallScale + ridgeDetail * 42.0);

  float capHeight = mix(330.0, 440.0, s2);
  float capped = capHeight * tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.42);

  float terraceAmp = mix(5.8, 3.6, s2);
  float strataSteps =
    sin(mesaHeight * 0.145) * terraceAmp +
    sin(mesaHeight * 0.34) * (terraceAmp * 0.38);
  mesaHeight += strataSteps * wallT * smoothstep(20.0, 90.0, mesaHeight);

  float spireActivity = s2 * (1.0 - s3 * 0.35);
  float spireH = 0.0;
  if (spireActivity > 0.001) {
    float cellLen = 520.0;
    float cellIdx = floor(z / cellLen);
    float localZ = z - (cellIdx + 0.5) * cellLen;
    float side = (mod(abs(cellIdx), 2.0) < 0.5) ? 1.0 : -1.0;
    float spireCenterX = centerX + side * (halfWidth * 0.56);
    float sdx = x - spireCenterX;
    float distSq = sdx * sdx + localZ * localZ;
    float spireProfile = exp(-distSq / (34.0 * 34.0));
    spireH = spireProfile * (185.0 + ridgeDetail * 55.0) * spireActivity;
  }
  outSpire = spireH;

  return floorBase + floorRipples + mesaHeight + spireH;
}
`;

/**
 * Builds a single concentric hollow-ring (or filled center) grid geometry in local XZ.
 * Uses exact power-of-2 Losasso & Hoppe clipmap layout:
 * - Outer boundary odd vertices carry morph flags (uv.x / uv.y) to lock watertight onto
 *   the coarser 2x parent ring with ZERO T-junction cracks.
 * - Inner hole is (half + 1) coarse cells wide ([-holeMin, holeMax)) so the child ring
 *   plus a 1-cell L-shaped trim strip partition the hole with ZERO overlap and ZERO gaps!
 */
function buildClipmapRingGeometry(gridCells, cellSize, holeMin, holeMax, isOutermost = false) {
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

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds an exact watertight rectangular trim strip [x0..x1) x [z0..z1) in coarse cell units.
 * Used as the X-strip and Z-strip of the Losasso & Hoppe L-trim filling the ±1 cell shift.
 */
function buildClipmapStripGeometry(x0, x1, z0, z1, cellSize) {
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

  // Watertight T-junction morph: snap odd outer-ring boundary vertices (both height AND normal)
  // to the exact linear midpoint of the two adjacent even parent-ring vertices!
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

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vS2;
varying float vS3;
varying float vWallT;
varying float vSpire;
varying float vDist;

// Lightweight triplanar procedural rock noise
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

// Fast macro canyon-wall heightfield for analytical golden-hour self-shadowing
float evalMacroShadowHeight(vec2 xz) {
  float x = xz.x;
  float z = xz.y;
  float progress = max(0.0, -z);
  float centerX =
    sin(z * 0.00052) * 320.0 +
    sin(z * 0.00132 + 1.15) * 138.0 +
    cos(z * 0.00024) * 165.0;

  float s2 = smoothstep(3800.0, 4600.0, progress);
  float s3 = smoothstep(8400.0, 9200.0, progress);
  float halfWidth = mix(mix(132.0, 96.0, s2), 118.0, s3) + sin(z * 0.0021) * 16.0;
  float floorBase = 10.0 + sin(z * 0.0009) * 4.5 + s3 * 12.0;

  float edgeNoise = (fNoise(vec2(x * 0.0042 + 3.1, z * 0.0042)) - 0.5) * 42.0;
  float absDx = abs((x - centerX) + edgeNoise * 0.55);
  float wallT = smoothstep(halfWidth * 0.42, halfWidth * 1.48, absDx);

  vec2 p = xz * 0.00115;
  float r0 = 1.0 - abs(fNoise(p) * 2.0 - 1.0);
  r0 *= r0;
  vec2 p1 = vec2(p.x * 1.62 - p.y * 1.18 + 17.3, p.x * 1.18 + p.y * 1.62 + 9.1);
  float r1 = 1.0 - abs(fNoise(p1) * 2.0 - 1.0);
  r1 *= r1;
  float ridgeMacro = r0 * 0.54 + r1 * 0.26 + 0.14;

  float wallScale = mix(mix(255.0, 315.0, s2), 345.0, s3);
  float mesaHeight = wallT * (145.0 + ridgeMacro * wallScale + 18.0);
  float capHeight = mix(330.0, 440.0, s2);
  float capped = capHeight * tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.42);
  return floorBase + mesaHeight;
}

// 6-tap soft-penumbra analytical terrain self-shadow march toward the golden-hour sun
float computeCanyonShadow(vec3 wp, vec3 L, float dist) {
  if (dist > 4400.0 || wp.y > 360.0) return 1.0;
  float sh = 1.0;
  float t = 34.0;
  for (int i = 0; i < 6; i++) {
    vec3 sp = wp + L * t;
    float h = evalMacroShadowHeight(sp.xz);
    float diff = sp.y - h;
    float penumbra = 14.0 + t * 0.085;
    sh = min(sh, smoothstep(-penumbra, penumbra, diff));
    t = t * 1.68 + 16.0;
  }
  float distFade = smoothstep(4400.0, 2600.0, dist);
  return mix(1.0, sh, distFade);
}

float triplanarRock(vec3 p, vec3 w) {
  float nx = fNoise(p.zy * 0.11) * 0.6 + fNoise(p.zy * 0.34) * 0.4;
  float ny = fNoise(p.xz * 0.09) * 0.6 + fNoise(p.xz * 0.28) * 0.4;
  float nz = fNoise(p.xy * 0.11) * 0.6 + fNoise(p.xy * 0.34) * 0.4;
  return nx * w.x + ny * w.y + nz * w.z;
}

// World-space triplanar Navajo sandstone sampler (horizontal strata locked to elevation Y on cliff faces!)
vec3 sampleSandstoneTriplanar(vec3 p, vec3 w, float scale, float warp) {
  vec2 uvX = vec2(p.z, p.y) * scale + vec2(warp * 0.14, warp * 0.05);
  vec2 uvY = p.xz * scale * 0.85 + vec2(warp * 0.12, -warp * 0.12);
  vec2 uvZ = vec2(p.x, p.y) * scale + vec2(-warp * 0.14, warp * 0.05);
  vec3 cx = texture2D(uSandstoneTex, uvX).rgb;
  vec3 cy = texture2D(uSandstoneTex, uvY).rgb;
  vec3 cz = texture2D(uSandstoneTex, uvZ).rgb;
  return cx * w.x + cy * w.y + cz * w.z;
}

// 4-tap perceptual Sobel luminance gradient for crisp sandstone micro-normals
vec2 sampleSandstoneSobel(vec2 uv) {
  float eps = 1.0 / 512.0;
  float lL = dot(texture2D(uSandstoneTex, uv + vec2(-eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lR = dot(texture2D(uSandstoneTex, uv + vec2( eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lD = dot(texture2D(uSandstoneTex, uv + vec2(0.0, -eps)).rgb, vec3(0.299, 0.587, 0.114));
  float lU = dot(texture2D(uSandstoneTex, uv + vec2(0.0,  eps)).rgb, vec3(0.299, 0.587, 0.114));
  return vec2(lL - lR, lD - lU);
}

vec3 strataColor(float h, float rockGrain, float s2, float s3) {
  float band1 = sin(h * 0.145 + rockGrain * 1.4) * 0.5 + 0.5;
  float band2 = sin(h * 0.41 - rockGrain * 2.2) * 0.5 + 0.5;
  float fineBand = sin(h * 1.18 + rockGrain * 3.0) * 0.5 + 0.5;

  // Saturated Monument Valley / Zion Navajo sandstone strata
  vec3 terracotta = vec3(0.48, 0.13, 0.055);
  vec3 ochre = vec3(0.76, 0.30, 0.11);
  vec3 creamBand = vec3(0.84, 0.56, 0.34);
  vec3 crimsonVein = vec3(0.24, 0.052, 0.042);

  vec3 redRock = mix(terracotta, ochre, band1);
  redRock = mix(redRock, creamBand, smoothstep(0.74, 0.95, band2) * 0.62);
  redRock = mix(redRock, crimsonVein, smoothstep(0.70, 0.94, fineBand) * 0.38);

  // Dark volcanic basalt veins (dominant in Sector 2 Obsidian Spire Rift)
  vec3 basalt = vec3(0.068, 0.068, 0.095);
  vec3 obsidianEdge = vec3(0.16, 0.115, 0.135);
  vec3 darkRock = mix(basalt, obsidianEdge, band1 * 0.7 + fineBand * 0.3);

  // Sector 3 Caldera scorched red-slate
  vec3 calderaSlate = mix(vec3(0.13, 0.08, 0.09), vec3(0.44, 0.15, 0.08), band1 * 0.65);

  vec3 col = mix(redRock, darkRock, s2 * 0.74);
  col = mix(col, calderaSlate, s3 * 0.68);
  return col;
}

void main() {
  vec3 Ngeo = normalize(vNormal);
  vec3 N = Ngeo;
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Triplanar projection weights locked to geometric normal (zero sliding)
  vec3 triW = abs(Ngeo);
  triW = pow(triW, vec3(4.0));
  triW /= max(dot(triW, vec3(1.0)), 0.0001);

  // Fade micro-bump gracefully at orbital distances to eliminate shimmering
  float detailFade = 1.0 - smoothstep(180.0, 2200.0, vDist);
  float rockGrain = triplanarRock(vWorldPos, triW);

  // Dual-scale anti-tiled Nano Banana Navajo sandstone triplanar fusion
  vec3 texSRGB = vec3(0.55, 0.32, 0.20);
  if (uHasSandstoneTex > 0.5) {
    vec3 macroTex = sampleSandstoneTriplanar(vWorldPos, triW, 0.0095, rockGrain);
    if (detailFade > 0.02) {
      vec3 detailTex = sampleSandstoneTriplanar(vWorldPos, triW, 0.034, rockGrain * 0.65);
      texSRGB = mix(macroTex, macroTex * 0.52 + detailTex * 0.48, detailFade);
    } else {
      texSRGB = macroTex;
    }
  }
  vec3 texLinear = pow(max(texSRGB, vec3(0.001)), vec3(2.2));
  float texLum = dot(texSRGB, vec3(0.299, 0.587, 0.114));

  // Perturb normal analytically with crisp horizontal cliff strata shelves + Navajo Sobel micro-normals
  float strataGrad = cos(vWorldPos.y * 0.44 + rockGrain * 2.6) * 0.28;
  float microX = fNoise(vWorldPos.xz * 0.24 + vec2(3.1, 0.0)) - 0.5;
  float microZ = fNoise(vWorldPos.xz * 0.24 + vec2(0.0, 3.1)) - 0.5;
  vec3 bump = vec3(microX * 0.34, strataGrad, microZ * 0.34) * detailFade * (0.45 + 0.55 * (1.0 - Ngeo.y));

  vec3 sobelBump = vec3(0.0);
  if (uHasSandstoneTex > 0.5 && detailFade > 0.02) {
    float dScale = 0.034;
    float wOff = rockGrain * 0.65;
    if (triW.x > 0.08) {
      vec2 gX = sampleSandstoneSobel(vec2(vWorldPos.z, vWorldPos.y) * dScale + vec2(wOff * 0.14, wOff * 0.05));
      sobelBump += vec3(0.0, gX.y, gX.x) * triW.x;
    }
    if (triW.y > 0.08) {
      vec2 gY = sampleSandstoneSobel(vWorldPos.xz * dScale * 0.85 + vec2(wOff * 0.12, -wOff * 0.12));
      sobelBump += vec3(gY.x, 0.0, gY.y) * triW.y;
    }
    if (triW.z > 0.08) {
      vec2 gZ = sampleSandstoneSobel(vec2(vWorldPos.x, vWorldPos.y) * dScale + vec2(-wOff * 0.14, wOff * 0.05));
      sobelBump += vec3(gZ.x, gZ.y, 0.0) * triW.z;
    }
    sobelBump -= Ngeo * dot(sobelBump, Ngeo);
  }
  float slopeUp = smoothstep(0.74, 0.94, Ngeo.y);
  N = normalize(Ngeo + bump + sobelBump * (1.95 * detailFade * uHasSandstoneTex * mix(1.0, 0.52, slopeUp)));

  // Slope-based sediment blending: deep Utah red-earth on mesa caps, warm river-bed sand on canyon floor
  float sandRipples = sin(vWorldPos.x * 0.55 + vWorldPos.z * 0.32 + rockGrain * 2.5) * 0.04 * detailFade;
  vec3 washSand = mix(vec3(0.56, 0.30, 0.15), vec3(0.18, 0.15, 0.17), vS2 * 0.62) + sandRipples;
  vec3 mesaCapRock = mix(vec3(0.46, 0.15, 0.065), vec3(0.13, 0.10, 0.13), vS2 * 0.68);
  vec3 flatSurface = mix(washSand, mesaCapRock, smoothstep(0.15, 0.72, vWallT));

  // Exposed stratified sandstone cliffs & basalt spires
  vec3 cliffCol = strataColor(vWorldPos.y + rockGrain * 6.0, rockGrain, vS2, vS3);

  // Darken spires into sleek volcanic obsidian
  float spireMask = smoothstep(14.0, 75.0, vSpire);
  cliffCol = mix(cliffCol, vec3(0.05, 0.055, 0.08), spireMask * 0.84);

  // Dark iron-oxide / basalt mineral streaks lacing cliff faces
  float vein = smoothstep(0.72, 0.88, fNoise(vec2(vWorldPos.y * 0.075, (vWorldPos.x + vWorldPos.z) * 0.028)));
  cliffCol = mix(cliffCol, vec3(0.07, 0.045, 0.06), vein * 0.48);

  // Fuse photographic Navajo sandstone strata while keeping Sector 2 Obsidian & Sector 3 Caldera authentic
  if (uHasSandstoneTex > 0.5) {
    float redRockWeight = (1.0 - vS2 * 0.78) * (1.0 - vS3 * 0.58) * (1.0 - spireMask * 0.85);
    float grainContrast = mix(0.64, 1.44, texLum);
    vec3 photoSandstone = mix(cliffCol * grainContrast, texLinear * mix(0.88, 1.42, rockGrain), 0.58);
    cliffCol = mix(cliffCol * grainContrast, photoSandstone, redRockWeight);
    flatSurface = mix(
      flatSurface * mix(0.76, 1.28, texLum),
      mix(flatSurface, texLinear * 1.14, smoothstep(0.15, 0.72, vWallT) * 0.52 + 0.16),
      redRockWeight
    );
  }

  vec3 albedo = mix(cliffCol, flatSurface, slopeUp * (1.0 - spireMask * 0.75));
  albedo *= 0.82 + 0.36 * rockGrain;

  // Deep canyon gorge ambient occlusion (dramatic tonal depth down into the carved chasm!)
  float canyonAO = mix(0.40, 1.0, smoothstep(6.0, 190.0, vWorldPos.y));
  float cliffAO = mix(0.68, 1.0, N.y * 0.5 + 0.5);
  float strataAO = 0.84 + 0.16 * sin(vWorldPos.y * 0.44 + rockGrain * 2.6);
  float microAO = mix(1.0, 0.76 + 0.30 * smoothstep(0.14, 0.68, texLum), uHasSandstoneTex * detailFade);
  float ao = canyonAO * cliffAO * strataAO * microAO;

  // Analytical 6-tap heightfield self-shadowing: sunlit terracotta-gold vs deep indigo-plum shadow!
  float NdotL = max(dot(N, L), 0.0);
  float rawShadow = (NdotL > 0.005) ? computeCanyonShadow(vWorldPos, L, vDist) : 0.0;
  float sunVis = mix(0.03, 1.0, rawShadow);

  // Opposing sunlit cliff radiosity bounce (warm amber-terracotta bounce into shaded opposing faces!)
  float wallBounceDir = max(dot(N, normalize(vec3(-L.x, 0.16, -L.z))), 0.0);
  float inGorgeMask = 1.0 - smoothstep(45.0, 260.0, vWorldPos.y);

  // High-contrast Astra golden-hour key vs velvety deep indigo-plum twilight shadow fill
  vec3 sunColor = mix(vec3(3.45, 1.66, 0.62), vec3(2.25, 1.85, 1.42), uAltitude);
  vec3 skyShadow = mix(vec3(0.16, 0.24, 0.58), vec3(0.08, 0.16, 0.38), uAltitude);
  vec3 plumFill = mix(vec3(0.18, 0.11, 0.30), vec3(0.05, 0.06, 0.15), uAltitude);
  vec3 skyFill = mix(plumFill, skyShadow, clamp(N.y * 0.65 + 0.35, 0.0, 1.0));
  vec3 warmBounce = mix(vec3(0.32, 0.10, 0.045), vec3(0.10, 0.07, 0.11), vS2 * 0.68);

  // Specular highlights (silky sunlit mineral glint on cliff strata + glossy sheen on obsidian spires)
  float texRoughMod = mix(0.0, (0.52 - texLum) * 0.24, uHasSandstoneTex);
  float roughness = clamp(mix(mix(0.68, 0.88, slopeUp), 0.26, spireMask) + texRoughMod, 0.20, 0.95);
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float specPow = mix(14.0, 72.0, 1.0 - roughness);
  float spec = pow(max(NdotH, 0.0001), specPow) * mix(0.18, 0.68, spireMask) * sunVis;

  // Blazing golden rim highlight catching sunlit sandstone crests + cool indigo-sky Fresnel reflection in shadows!
  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.4);
  float sunRim = fresnel * smoothstep(-0.15, 0.85, dot(-V, L)) * (0.30 + 0.42 * spireMask) * sunVis;
  // Crisp stratified micro-contrast in shadowed canyon wash & cliffs
  float washGrain = fNoise(vWorldPos.xz * 0.36) * 0.65 + fNoise(vWorldPos.xz * 1.15) * 0.35;
  vec3 shadowSkySheen = mix(vec3(0.13, 0.11, 0.28), vec3(0.16, 0.27, 0.58), clamp(N.y * 0.6 + 0.4, 0.0, 1.0))
    * (0.12 + 0.38 * fresnel) * (1.0 - sunVis * 0.78) * (0.45 + 0.55 * ao) * (0.82 + 0.36 * washGrain) * (1.0 - uAltitude * 0.75);

  vec3 directLight = sunColor * NdotL * sunVis;
  vec3 ambientLight =
    skyFill * (0.50 + 0.50 * max(N.y, 0.0)) * ao +
    warmBounce * wallBounceDir * (0.28 + 0.72 * inGorgeMask) * (0.35 + 0.65 * ao);

  vec3 color = albedo * (directLight + ambientLight)
    + shadowSkySheen
    + sunColor * (spec + sunRim) * (0.30 + 0.70 * NdotL);

  // Subtle glowing thermal ember seams along Caldera floor fissures (Sector 3)
  if (vS3 > 0.05) {
    float fissure = smoothstep(0.84, 0.95, fNoise(vWorldPos.xz * 0.032)) * (1.0 - vWallT) * vS3;
    color += vec3(2.4, 0.68, 0.12) * fissure * 0.62;
  }

  // --- Layered Golden-Amber Canyon Valley Mist + Sun-Shaft Atmospheric Aerial Perspective ---
  float sunScatter = pow(max(dot(-V, L), 0.0001), 4.5);
  float sunWide = pow(max(dot(-V, L), 0.0001), 1.6);

  // 1. Luminous golden-amber mist pooling deep in the canyon gorge floor (pure smooth analytical volume!)
  float valleyBand = exp(-max(0.0, vWorldPos.y - 10.0) * 0.011) * (1.0 - uAltitude * 0.88);
  float valleyDist = 1.0 - exp(-vDist * 0.00075);
  float valleyMistAmt = clamp(valleyBand * valleyDist * 0.58, 0.0, 0.60);
  vec3 valleyMistCol = mix(vec3(0.24, 0.20, 0.36), vec3(1.58, 0.80, 0.34), 0.32 + 0.68 * sunWide);
  valleyMistCol += vec3(1.90, 1.08, 0.44) * sunScatter * 0.60;
  color = mix(color, valleyMistCol, valleyMistAmt);

  // 2. Physically inspired distance aerial perspective (cool indigo-sapphire anti-solar -> blazing amber solar)
  vec3 antiSunHaze = vec3(0.22, 0.24, 0.46);
  vec3 solarHaze = vec3(1.52, 0.80, 0.34);
  vec3 lowHaze = mix(antiSunHaze, solarHaze, clamp(sunWide * 0.60 + sunScatter * 0.60, 0.0, 1.0));
  vec3 highAtmo = mix(vec3(0.10, 0.26, 0.62), vec3(0.68, 0.44, 0.26), sunScatter * 0.6);
  vec3 fogColor = mix(lowHaze, highAtmo, uAltitude);

  float fogDensity = mix(0.000145, 0.000046, uAltitude);
  float heightFactor = exp(-max(0.0, vWorldPos.y - 24.0) * 0.0022);
  float fogAmt = 1.0 - exp(-vDist * fogDensity * (0.52 + 0.58 * heightFactor));
  // Smooth far-clip horizon melt so outermost 20km clipmap edge is invisible even from orbit
  fogAmt = clamp(max(fogAmt, smoothstep(6400.0, 9800.0, vDist)), 0.0, 0.96);

  color = mix(color, fogColor, fogAmt);

  gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
}
`;

// --- Matched Navajo Sandstone Shader for Natural Canyon Arches (100% identical sunlight, canyon shadows & haze!) ---

const ARCH_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDist;

uniform vec3 uCameraPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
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
    sin(z * 0.00052) * 320.0 +
    sin(z * 0.00132 + 1.15) * 138.0 +
    cos(z * 0.00024) * 165.0;
  float s2 = smoothstep(3800.0, 4600.0, progress);
  float s3 = smoothstep(8400.0, 9200.0, progress);
  float halfWidth = mix(mix(132.0, 96.0, s2), 118.0, s3) + sin(z * 0.0021) * 16.0;
  float floorBase = 10.0 + sin(z * 0.0009) * 4.5 + s3 * 12.0;
  float edgeNoise = (aNoise(vec2(x * 0.0042 + 3.1, z * 0.0042)) - 0.5) * 42.0;
  float absDx = abs((x - centerX) + edgeNoise * 0.55);
  float wallT = smoothstep(halfWidth * 0.42, halfWidth * 1.48, absDx);
  vec2 p = xz * 0.00115;
  float r0 = 1.0 - abs(aNoise(p) * 2.0 - 1.0);
  r0 *= r0;
  vec2 p1 = vec2(p.x * 1.62 - p.y * 1.18 + 17.3, p.x * 1.18 + p.y * 1.62 + 9.1);
  float r1 = 1.0 - abs(aNoise(p1) * 2.0 - 1.0);
  r1 *= r1;
  float ridgeMacro = r0 * 0.54 + r1 * 0.26 + 0.14;
  float wallScale = mix(mix(255.0, 315.0, s2), 345.0, s3);
  float mesaHeight = wallT * (145.0 + ridgeMacro * wallScale + 18.0);
  float capHeight = mix(330.0, 440.0, s2);
  float capped = capHeight * tanh(mesaHeight / capHeight);
  mesaHeight = mix(capped, mesaHeight, s2 * 0.42);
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

vec3 sampleArchTriplanar(vec3 p, vec3 w, float scale) {
  vec3 cx = texture2D(uSandstoneTex, vec2(p.z, p.y) * scale).rgb;
  vec3 cy = texture2D(uSandstoneTex, p.xz * scale * 0.85).rgb;
  vec3 cz = texture2D(uSandstoneTex, vec2(p.x, p.y) * scale).rgb;
  return cx * w.x + cy * w.y + cz * w.z;
}

void main() {
  vec3 Ngeo = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  vec3 triW = pow(abs(Ngeo), vec3(4.0));
  triW /= max(dot(triW, vec3(1.0)), 0.0001);

  float grain = aNoise(vWorldPos.xz * 0.08) * 0.6 + aNoise(vWorldPos.xy * 0.16) * 0.4;
  vec3 texSRGB = uHasSandstoneTex > 0.5
    ? sampleArchTriplanar(vWorldPos, triW, 0.022)
    : vec3(0.58, 0.28, 0.15);
  vec3 texLin = pow(max(texSRGB, vec3(0.001)), vec3(2.2));

  float band = sin(vWorldPos.y * 0.145 + grain * 1.6) * 0.5 + 0.5;
  vec3 baseRock = mix(vec3(0.48, 0.13, 0.055), vec3(0.76, 0.30, 0.11), band);
  vec3 albedo = mix(baseRock, texLin * 1.15, uHasSandstoneTex * 0.62) * (0.84 + 0.32 * grain);

  float sGrad = cos(vWorldPos.y * 0.44 + grain * 2.5) * 0.24;
  vec3 N = normalize(Ngeo + vec3(0.0, sGrad, 0.0));

  // Identical analytical canyon self-shadowing so right pier falls into deep indigo shadow matching right wall!
  float NdotL = max(dot(N, L), 0.0);
  float rawShadow = computeArchCanyonShadow(vWorldPos, L, vDist);
  float sunVis = mix(0.03, 1.0, rawShadow);
  float underAO = smoothstep(-0.75, 0.55, N.y);
  float canyonAO = mix(0.42, 1.0, smoothstep(6.0, 175.0, vWorldPos.y));
  float ao = canyonAO * (0.58 + 0.42 * underAO);

  vec3 sunColor = mix(vec3(3.45, 1.66, 0.62), vec3(2.25, 1.85, 1.42), uAltitude);
  vec3 skyShadow = mix(vec3(0.16, 0.24, 0.58), vec3(0.08, 0.16, 0.38), uAltitude);
  vec3 plumFill = mix(vec3(0.18, 0.11, 0.30), vec3(0.05, 0.06, 0.15), uAltitude);
  vec3 skyFill = mix(plumFill, skyShadow, clamp(N.y * 0.65 + 0.35, 0.0, 1.0));
  float wallBounceDir = max(dot(N, normalize(vec3(-L.x, 0.16, -L.z))), 0.0);
  vec3 warmBounce = vec3(0.32, 0.10, 0.045) * wallBounceDir * 0.65;

  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.2);
  float rim = fresnel * smoothstep(-0.1, 0.85, dot(-V, L)) * (0.30 + 0.50 * NdotL) * sunVis;
  vec3 shadowSkySheen = mix(vec3(0.13, 0.11, 0.28), vec3(0.16, 0.27, 0.58), clamp(N.y * 0.6 + 0.4, 0.0, 1.0))
    * (0.12 + 0.38 * fresnel) * (1.0 - sunVis * 0.78) * (0.45 + 0.55 * ao) * (1.0 - uAltitude * 0.75);

  vec3 color = albedo * (sunColor * NdotL * sunVis + skyFill * (0.50 + 0.50 * max(N.y, 0.0)) * ao + warmBounce * ao)
    + shadowSkySheen
    + sunColor * rim * 0.55;

  // Match exact valley mist & atmospheric aerial perspective of terrain
  float sunScatter = pow(max(dot(-V, L), 0.0001), 4.5);
  float sunWide = pow(max(dot(-V, L), 0.0001), 1.6);
  float valleyBand = exp(-max(0.0, vWorldPos.y - 10.0) * 0.011) * (1.0 - uAltitude * 0.88);
  float valleyDist = 1.0 - exp(-vDist * 0.00075);
  vec3 valleyMistCol = mix(vec3(0.24, 0.20, 0.36), vec3(1.58, 0.80, 0.34), 0.32 + 0.68 * sunWide)
    + vec3(1.90, 1.08, 0.44) * sunScatter * 0.60;
  color = mix(color, valleyMistCol, clamp(valleyBand * valleyDist * 0.58, 0.0, 0.60));

  vec3 antiSunHaze = vec3(0.22, 0.24, 0.46);
  vec3 solarHaze = vec3(1.52, 0.80, 0.34);
  vec3 fogColor = mix(mix(antiSunHaze, solarHaze, clamp(sunWide * 0.60 + sunScatter * 0.60, 0.0, 1.0)),
    mix(vec3(0.10, 0.26, 0.62), vec3(0.68, 0.44, 0.26), sunScatter * 0.6), uAltitude);
  float fogDensity = mix(0.000145, 0.000046, uAltitude);
  float fogAmt = clamp(1.0 - exp(-vDist * fogDensity), 0.0, 0.94);
  color = mix(color, fogColor, fogAmt);

  gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
}
`;

// --- Procedural Cliff Beacon Monoliths + Vertical Golden Thermal Flares ---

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
  // Soft cylindrical beam edge falloff (Metal NaN-safe pow)
  float edge = pow(max(abs(dot(normalize(vNormal), V)), 0.0001), 1.35);
  // Rising turbulent desert dust / thermal convection streaks
  float n1 = noise(vec2(vUv.x * 8.0, vUv.y * 5.0 - uTime * 1.4));
  float n2 = noise(vec2(vUv.x * 16.0 + 3.0, vUv.y * 12.0 - uTime * 2.8));
  float wisps = 0.45 + 0.55 * (n1 * 0.65 + n2 * 0.35);

  float verticalFade = smoothstep(0.0, 0.08, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.65);
  float distFade = smoothstep(18.0, 75.0, length(uCameraPos - vWorldPos));

  vec3 baseCol = mix(uColor, vec3(0.45, 2.2, 2.6), uCleared);
  float intensity = edge * wisps * verticalFade * (0.35 + 0.65 * distFade);
  gl_FragColor = vec4(baseCol * intensity * 1.65, intensity * 0.85);
}
`;

/**
 * Creates a sleek beveled basalt-titanium monolith pylon with a deep 36m bedrock foundation skirt
 * so its base NEVER floats even on steep canyon cliff slopes.
 */
function createMonolithGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-3.4, -36);
  shape.lineTo(3.4, -36);
  shape.lineTo(3.1, 0);
  shape.lineTo(1.9, 48);
  shape.lineTo(0.0, 56);
  shape.lineTo(-1.9, 48);
  shape.lineTo(-3.1, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 3.4,
    bevelEnabled: true,
    bevelThickness: 0.7,
    bevelSize: 0.65,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -1.7);
  return geo;
}

/**
 * Creates a grand Rainbow-Bridge style natural Navajo sandstone cathedral arch whose visible
 * semicircular vault curves gracefully down into massive flared rock piers buried deep inside
 * BOTH canyon cliff bases (100% anchored, zero floating ends!).
 */
function createCanyonArchMesh(z, material) {
  const c = getCanyonCenter(z);
  const floorY = getTerrainHeight(c.x, z);
  const crownY = floorY + 124;
  // Plant tall vertical sandstone piers right along the inner canyon floor-to-cliff transition (~0.52*halfWidth)
  // so BOTH sculpted columns visibly stand all the way down into the canyon bedrock (zero floating eyebrow!)
  const pierHalf = c.halfWidth * 0.52;

  const yaw = Math.atan2(c.dxdz, 1.0);
  const perpX = Math.cos(yaw);
  const perpZ = -Math.sin(yaw);

  const pts = [];
  const samples = 28;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples; // 0 .. 1
    let lateral, py;
    // Bottom 25% on each end = tall vertical sandstone piers descending straight into the canyon floor talus!
    // Middle 50% = sweeping semicircular natural sandstone vault soaring cleanly overhead!
    if (t < 0.25) {
      const u = t / 0.25; // 0 (bedrock) -> 1 (springing line)
      lateral = -pierHalf * (1.16 - 0.16 * u);
      py = mix(floorY - 22, floorY + 62, u);
    } else if (t > 0.75) {
      const u = (1.0 - t) / 0.25; // 0 (bedrock) -> 1 (springing line)
      lateral = pierHalf * (1.16 - 0.16 * u);
      py = mix(floorY - 22, floorY + 62, u);
    } else {
      const u = (t - 0.25) / 0.5; // 0 (left spring) -> 1 (right spring)
      const theta = Math.PI * (1.0 - u); // PI -> 0
      lateral = Math.cos(theta) * pierHalf;
      py = floorY + 62 + Math.sin(theta) * (crownY - (floorY + 62));
    }
    const px = c.x + perpX * lateral;
    const pz = z + perpZ * lateral;
    pts.push(new THREE.Vector3(px, py, pz));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const tubeGeo = new THREE.TubeGeometry(curve, 64, 10.5, 14, false);
  const pos = tubeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const dx = vx - c.x;
    const dz = vz - z;
    const signedLat = dx * perpX + dz * perpZ;
    const lowT = 1.0 - clamp((vy - floorY) / (crownY - floorY), 0.0, 1.0);

    // Massive terraced buttresses at the base flaring outward ONLY into the lower cliffs,
    // slim graceful eroded natural bridge across the soaring crown!
    const crag1 = (vnoise2(vx * 0.046, vz * 0.046 + vy * 0.055) - 0.5) * 8.2;
    const crag2 = (vnoise2(vx * 0.115 + 7.1, vz * 0.115 - vy * 0.08) - 0.5) * 3.4;
    const strata = Math.sin(vy * 0.34) * 2.4 + Math.sin(vy * 0.78) * 0.85;

    const baseFlare = lowT * lowT * 1.45;
    const alongN = dx * -perpZ + dz * perpX;
    const extraDepth = alongN * baseFlare;
    const outwardSide = Math.max(0.0, Math.abs(signedLat) - pierHalf * 0.92);
    const wallMerge = Math.sign(signedLat) * (baseFlare * 14.0 + outwardSide * 0.65);

    pos.setXYZ(
      i,
      vx + (-perpZ) * extraDepth + perpX * wallMerge + crag1 * 0.28 + crag2 * 0.18,
      vy + crag1 * 0.28 + strata + crag2 * 0.18,
      vz + perpX * extraDepth + perpZ * wallMerge + crag1 * 0.30 + crag2 * 0.18
    );
  }
  tubeGeo.computeVertexNormals();
  const mesh = new THREE.Mesh(tubeGeo, material);
  mesh.frustumCulled = true;
  return mesh;
}

function makeFallbackTex(r, g, b) {
  const data = new Uint8Array([r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildSobelNormalTexture(img, strength = 2.4) {
  const w = Math.min(512, img.naturalWidth || img.width || 512);
  const h = Math.min(512, img.naturalHeight || img.height || 512);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const src = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    lum[i] = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255.0;
  }
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const gx =
        (lum[ym * w + xm] + 2.0 * lum[y * w + xm] + lum[yp * w + xm]) -
        (lum[ym * w + xp] + 2.0 * lum[y * w + xp] + lum[yp * w + xp]);
      const gy =
        (lum[ym * w + xm] + 2.0 * lum[ym * w + x] + lum[ym * w + xp]) -
        (lum[yp * w + xm] + 2.0 * lum[yp * w + x] + lum[yp * w + xp]);
      const nx = gx * strength;
      const ny = gy * strength;
      const nz = 1.0;
      const inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const o = (y * w + x) * 4;
      out[o + 0] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  const nTex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  nTex.wrapS = THREE.RepeatWrapping;
  nTex.wrapT = THREE.RepeatWrapping;
  nTex.colorSpace = THREE.NoColorSpace;
  nTex.generateMipmaps = true;
  nTex.minFilter = THREE.LinearMipmapLinearFilter;
  nTex.magFilter = THREE.LinearFilter;
  nTex.needsUpdate = true;
  return nTex;
}

export class CanyonTerrainSystem {
  constructor(scene, sunDir) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.sandstoneFallback = makeFallbackTex(154, 86, 52);
    this.sandstoneTex = null;
    this.archColorTex = null;
    this.archNormalTex = null;

    this.uniforms = {
      uSunDir: { value: sunDir.clone().normalize() },
      uCameraPos: { value: new THREE.Vector3() },
      uAltitude: { value: 1.0 },
      uTime: { value: 0.0 },
      uSandstoneTex: { value: this.sandstoneFallback },
      uHasSandstoneTex: { value: 0.0 },
    };

    // 7 exact power-of-2 Losasso & Hoppe clipmap rings (20.5km x 20.5km):
    // ZERO gaps, ZERO overlap/Z-fighting, ZERO T-junction cracks, ZERO vertex swimming!
    const N = 80;
    const holeMin = -20;
    const holeMax = 21; // 41x41 coarse hole -> child ring (40x40 coarse) + exact 1-cell L-trim!
    const ringCellSizes = [4.0, 8.0, 16.0, 32.0, 64.0, 128.0, 256.0];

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

    this.rings = ringCellSizes.map((cellSize, idx) => {
      const isInner = idx === 0;
      const isOutermost = idx === ringCellSizes.length - 1;
      const geo = buildClipmapRingGeometry(
        N,
        cellSize,
        isInner ? 0 : holeMin,
        isInner ? 0 : holeMax,
        isOutermost
      );
      const ringOffset = new THREE.Vector2(0, 0);
      const mat = makeTerrainMat(ringOffset, cellSize);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);

      let trimX = null;
      let trimZ = null;
      if (!isInner) {
        // Exact 1x41 X-strip and 40x1 Z-strip filling the (dx, dz) in {0,1}x{0,1} child shift
        const trimXOffset = new THREE.Vector2(0, 0);
        const trimXGeo = buildClipmapStripGeometry(0, 1, holeMin, holeMax, cellSize);
        const trimXMat = makeTerrainMat(trimXOffset, cellSize);
        const trimXMesh = new THREE.Mesh(trimXGeo, trimXMat);
        trimXMesh.frustumCulled = false;
        this.group.add(trimXMesh);
        trimX = { mesh: trimXMesh, offset: trimXOffset };

        const trimZOffset = new THREE.Vector2(0, 0);
        const trimZGeo = buildClipmapStripGeometry(-20, 20, 0, 1, cellSize);
        const trimZMat = makeTerrainMat(trimZOffset, cellSize);
        const trimZMesh = new THREE.Mesh(trimZGeo, trimZMat);
        trimZMesh.frustumCulled = false;
        this.group.add(trimZMesh);
        trimZ = { mesh: trimZMesh, offset: trimZOffset };
      }

      return { mesh, spec: { cells: N, cellSize }, ringOffset, trimX, trimZ };
    });

    // Procedural cliff beacon monoliths & slalom gates (sunlit titanium-bronze finish, never harsh black slabs!)
    this.monolithGeo = createMonolithGeometry();
    this.monolithMat = new THREE.MeshStandardMaterial({
      color: 0x5c5358,
      metalness: 0.64,
      roughness: 0.36,
      envMapIntensity: 1.55,
    });
    this.monolithEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffc870,
      emissive: 0xff9228,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
    });

    this.flareGeo = new THREE.CylinderGeometry(1.5, 4.4, 210, 12, 1, true);
    this.flareGeo.translate(0, 105, 0);

    // Sleek vertical glowing transponder bar mounted cleanly proud of pylon face (zero Z-fighting!)
    this.coreGeo = new THREE.BoxGeometry(0.78, 38, 0.78);
    this.coreGeo.translate(0, 23, 2.45);

    this.beacons = [];
    this.beaconGroup = new THREE.Group();
    this.group.add(this.beaconGroup);

    // Natural Navajo sandstone canyon arches using matched golden-hour & aerial-perspective shader
    this.archMat = new THREE.ShaderMaterial({
      vertexShader: ARCH_VERT,
      fragmentShader: ARCH_FRAG,
      uniforms: this.uniforms,
    });
    this.arches = [];
    this.archGroup = new THREE.Group();
    this.group.add(this.archGroup);

    // Stream Nano Banana Navajo Sandstone PBR texture asynchronously via 503-proof queue (zero boot stall!)
    loadTextureQueued('./assets/thermosphere/tex/navajo_sandstone.jpg', {
      srgb: false, // Exact manual pow(2.2) decode in custom GLSL
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 8,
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

  _buildCourse() {
    // Place 28 slalom beacon monolith gates every 480m from z = -1450m down to z = -15000m
    const gateCount = 28;
    for (let i = 0; i < gateCount; i++) {
      const z = -1450 - i * 480;
      const c = getCanyonCenter(z);
      const yaw = Math.atan2(c.dxdz, 1.0);
      // Wide dramatic cliff-shoulder framing (never slams silhouettes across camera lens!)
      const gateHalf = Math.min(68, c.halfWidth * 0.62);
      // Slight rhythmic slalom offset inside the canyon
      const slalomShift = Math.sin(i * 1.45) * (c.halfWidth * 0.12);
      const gateX = c.x + slalomShift;

      const leftX = gateX - gateHalf;
      const rightX = gateX + gateHalf;
      const leftY = getTerrainHeight(leftX, z);
      const rightY = getTerrainHeight(rightX, z);
      const centerFloorY = getTerrainHeight(gateX, z);

      const gateObj = new THREE.Group();

      // Left & right beveled monolith pylons
      const leftPylon = new THREE.Mesh(this.monolithGeo, this.monolithMat);
      leftPylon.position.set(leftX, leftY, z);
      leftPylon.rotation.y = yaw + 0.12;
      gateObj.add(leftPylon);

      const rightPylon = new THREE.Mesh(this.monolithGeo, this.monolithMat);
      rightPylon.position.set(rightX, rightY, z);
      rightPylon.rotation.y = yaw - 0.12;
      gateObj.add(rightPylon);

      // Thermal emitter bars mounted cleanly on the approach-facing facet of each monolith
      const leftCore = new THREE.Mesh(this.coreGeo, this.monolithEmissiveMat);
      leftCore.position.set(leftX, leftY, z);
      leftCore.rotation.y = yaw + 0.12;
      gateObj.add(leftCore);

      const rightCore = new THREE.Mesh(this.coreGeo, this.monolithEmissiveMat);
      rightCore.position.set(rightX, rightY, z);
      rightCore.rotation.y = yaw - 0.12;
      gateObj.add(rightCore);

      // Vertical golden dust/thermal flare columns rising 230m into the golden sky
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
      gateObj.add(leftFlare);

      const rightFlare = new THREE.Mesh(this.flareGeo, flareMat);
      rightFlare.position.set(rightX, rightY + 14, z);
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

    // Place 6 colossal sandstone canyon arches at iconic visual beats
    const archZs = [-2380, -3850, -5500, -7300, -9600, -11800];
    for (const az of archZs) {
      const arch = createCanyonArchMesh(az, this.archMat);
      this.archGroup.add(arch);
      this.arches.push(arch);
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

    // Snap each clipmap ring via exact Math.floor(cam / (2*cellSize)) * (2*cellSize)
    // and lock each parent ring's L-trim strip to the exact (dx, dz) in {0,1}x{0,1} child shift!
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      const c = ring.spec.cellSize;
      const snap = c * 2.0;
      const sx = Math.floor(cameraPos.x / snap) * snap;
      const sz = Math.floor(cameraPos.z / snap) * snap;
      ring.ringOffset.set(sx, sz);

      if (i > 0 && ring.trimX && ring.trimZ) {
        const childOff = this.rings[i - 1].ringOffset;
        const dx = Math.round((childOff.x - sx) / c); // strictly 0 or 1
        const dz = Math.round((childOff.y - sz) / c); // strictly 0 or 1
        ring.trimX.offset.set(sx + (dx === 0 ? 20 : -20) * c, sz);
        ring.trimZ.offset.set(sx + dx * c, sz + (dz === 0 ? 20 : -20) * c);
      }
    }

    // Cull distant beacons softly to keep draw calls lean (< 45 total)
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const dz = cameraPos.z - b.z; // positive when beacon is ahead along -Z
      b.group.visible = dz > -280 && dz < 4200;
    }
  }

  dispose() {
    for (const r of this.rings) {
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      if (r.trimX) {
        r.trimX.mesh.geometry.dispose();
        r.trimX.mesh.material.dispose();
      }
      if (r.trimZ) {
        r.trimZ.mesh.geometry.dispose();
        r.trimZ.mesh.material.dispose();
      }
    }
    this.monolithGeo.dispose();
    this.monolithMat.dispose();
    this.monolithEmissiveMat.dispose();
    this.flareGeo.dispose();
    this.coreGeo.dispose();
    for (const b of this.beacons) {
      b.flareMat.dispose();
    }
    for (const a of this.arches) {
      a.geometry.dispose();
    }
    this.archMat.dispose();
    this.sandstoneFallback.dispose();
    if (this.sandstoneTex) this.sandstoneTex.dispose();
    if (this.archColorTex) this.archColorTex.dispose();
    if (this.archNormalTex) this.archNormalTex.dispose();
  }
}
