import * as THREE from 'three';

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
 * Outer boundary vertices carry a morph flag so outer seams lock smoothly onto the
 * coarser outer ring with zero T-junction cracks.
 */
function buildClipmapRingGeometry(gridCells, cellSize, innerHoleCells) {
  const half = gridCells / 2;
  const holeHalf = innerHoleCells / 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Map (ix, iz) in [-half..half] to vertex index
  const stride = gridCells + 1;
  const vertIndex = new Int32Array(stride * stride).fill(-1);

  const getVert = (ix, iz) => {
    const key = (iz + half) * stride + (ix + half);
    let idx = vertIndex[key];
    if (idx === -1) {
      idx = positions.length / 3;
      positions.push(ix * cellSize, 0, iz * cellSize);
      // Store edge-snap morph info in UV: 1.0 if on outer perimeter and odd coordinate
      const onOuterX = Math.abs(ix) === half;
      const onOuterZ = Math.abs(iz) === half;
      const oddX = Math.abs(ix) % 2 === 1 ? 1.0 : 0.0;
      const oddZ = Math.abs(iz) % 2 === 1 ? 1.0 : 0.0;
      uvs.push(onOuterZ ? oddX : 0.0, onOuterX ? oddZ : 0.0);
      vertIndex[key] = idx;
    }
    return idx;
  };

  for (let iz = -half; iz < half; iz++) {
    for (let ix = -half; ix < half; ix++) {
      // Skip cells inside the inner higher-LOD ring hole
      if (
        innerHoleCells > 0 &&
        ix >= -holeHalf &&
        ix < holeHalf &&
        iz >= -holeHalf &&
        iz < holeHalf
      ) {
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

void main() {
  vec2 localXZ = position.xz;
  // Crack-free seam morph: snap odd outer-ring boundary vertices to coarse parent grid
  vec2 worldXZ = uRingOffset + localXZ;
  float s2, s3, wallT, spire;
  float h = evalTerrainHeight(worldXZ, s2, s3, wallT, spire);

  if (uv.x > 0.5 || uv.y > 0.5) {
    vec2 stepDir = uv.x > 0.5 ? vec2(uCellSize, 0.0) : vec2(0.0, uCellSize);
    float dA, dB, dC, dD;
    float hA = evalTerrainHeight(worldXZ - stepDir, dA, dB, dC, dD);
    float hB = evalTerrainHeight(worldXZ + stepDir, dA, dB, dC, dD);
    h = 0.5 * (hA + hB);
  }

  // Analytical central-difference normal matching ring resolution
  float eps = max(1.8, uCellSize * 0.55);
  float t1, t2, t3, t4;
  float hL = evalTerrainHeight(worldXZ + vec2(-eps, 0.0), t1, t2, t3, t4);
  float hR = evalTerrainHeight(worldXZ + vec2(eps, 0.0), t1, t2, t3, t4);
  float hD = evalTerrainHeight(worldXZ + vec2(0.0, -eps), t1, t2, t3, t4);
  float hU = evalTerrainHeight(worldXZ + vec2(0.0, eps), t1, t2, t3, t4);

  vec3 n = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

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

  // Navajo sandstone palette: deep iron terracotta, burnt ochre, sunlit buff limestone
  vec3 terracotta = vec3(0.46, 0.15, 0.07);
  vec3 ochre = vec3(0.68, 0.29, 0.13);
  vec3 creamBand = vec3(0.76, 0.52, 0.34);
  vec3 crimsonVein = vec3(0.28, 0.07, 0.05);

  vec3 redRock = mix(terracotta, ochre, band1);
  redRock = mix(redRock, creamBand, smoothstep(0.76, 0.96, band2) * 0.55);
  redRock = mix(redRock, crimsonVein, smoothstep(0.72, 0.95, fineBand) * 0.32);

  // Dark volcanic basalt veins (dominant in Sector 2 Obsidian Spire Rift)
  vec3 basalt = vec3(0.075, 0.072, 0.092);
  vec3 obsidianEdge = vec3(0.16, 0.12, 0.13);
  vec3 darkRock = mix(basalt, obsidianEdge, band1 * 0.7 + fineBand * 0.3);

  // Sector 3 Caldera scorched red-slate
  vec3 calderaSlate = mix(vec3(0.14, 0.09, 0.09), vec3(0.42, 0.16, 0.09), band1 * 0.65);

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

  // Perturb normal analytically with triplanar cliff striation + Navajo Sobel micro-normals
  float strataGrad = cos(vWorldPos.y * 0.42 + rockGrain * 2.5) * 0.20;
  float microX = fNoise(vWorldPos.xz * 0.24 + vec2(3.1, 0.0)) - 0.5;
  float microZ = fNoise(vWorldPos.xz * 0.24 + vec2(0.0, 3.1)) - 0.5;
  vec3 bump = vec3(microX * 0.32, strataGrad, microZ * 0.32) * detailFade * (0.45 + 0.55 * (1.0 - Ngeo.y));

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
  float slopeUp = smoothstep(0.72, 0.94, Ngeo.y);
  N = normalize(Ngeo + bump + sobelBump * (1.65 * detailFade * uHasSandstoneTex * mix(1.0, 0.52, slopeUp)));

  // Slope-based sediment blending: rich sun-baked Utah red-earth on mesa tops, golden sand on canyon floor
  float sandRipples = sin(vWorldPos.x * 0.55 + vWorldPos.z * 0.32 + rockGrain * 2.5) * 0.035 * detailFade;
  vec3 washSand = mix(vec3(0.58, 0.34, 0.18), vec3(0.20, 0.17, 0.17), vS2 * 0.62) + sandRipples;
  vec3 mesaCapRock = mix(vec3(0.48, 0.17, 0.08), vec3(0.14, 0.11, 0.13), vS2 * 0.68);
  vec3 flatSurface = mix(washSand, mesaCapRock, smoothstep(0.15, 0.72, vWallT));

  // Exposed stratified sandstone cliffs & basalt spires
  vec3 cliffCol = strataColor(vWorldPos.y + rockGrain * 6.0, rockGrain, vS2, vS3);

  // Darken spires into sleek volcanic obsidian
  float spireMask = smoothstep(14.0, 75.0, vSpire);
  cliffCol = mix(cliffCol, vec3(0.055, 0.058, 0.075), spireMask * 0.82);

  // Dark basalt mineral veins lacing cliff faces
  float vein = smoothstep(0.74, 0.88, fNoise(vec2(vWorldPos.y * 0.07, (vWorldPos.x + vWorldPos.z) * 0.025)));
  cliffCol = mix(cliffCol, vec3(0.08, 0.06, 0.07), vein * 0.45);

  // Fuse photographic Navajo sandstone strata while keeping Sector 2 Obsidian & Sector 3 Caldera palettes authentic
  if (uHasSandstoneTex > 0.5) {
    float redRockWeight = (1.0 - vS2 * 0.78) * (1.0 - vS3 * 0.58) * (1.0 - spireMask * 0.85);
    float grainContrast = mix(0.68, 1.40, texLum);
    vec3 photoSandstone = mix(cliffCol * grainContrast, texLinear * mix(0.92, 1.38, rockGrain), 0.62);
    cliffCol = mix(cliffCol * grainContrast, photoSandstone, redRockWeight);
    flatSurface = mix(
      flatSurface * mix(0.78, 1.26, texLum),
      mix(flatSurface, texLinear * 1.18, smoothstep(0.15, 0.72, vWallT) * 0.52 + 0.16),
      redRockWeight
    );
  }

  vec3 albedo = mix(cliffCol, flatSurface, slopeUp * (1.0 - spireMask * 0.75));
  albedo *= 0.84 + 0.32 * rockGrain;

  // Crevice & canyon-base ambient occlusion (enhanced by dark iron-oxide strata crevices)
  float canyonAO = mix(0.62, 1.0, smoothstep(8.0, 125.0, vWorldPos.y));
  float cliffAO = mix(0.76, 1.0, N.y * 0.5 + 0.5);
  float microAO = mix(1.0, 0.82 + 0.26 * smoothstep(0.16, 0.68, texLum), uHasSandstoneTex * detailFade);
  float ao = canyonAO * cliffAO * microAO;

  // Direct golden-hour sunlight + rich high-contrast canyon shadow shading
  float NdotL = max(dot(N, L), 0.0);
  // Subtle geometric wrap so shaded cliffs keep cool indigo-terracotta depth
  float bounce = max(dot(N, normalize(vec3(-L.x, 0.28, -L.z))), 0.0);
  vec3 sunColor = mix(vec3(2.45, 1.38, 0.64), vec3(1.95, 1.65, 1.32), uAltitude);
  vec3 skyFill = mix(vec3(0.16, 0.26, 0.48), vec3(0.08, 0.17, 0.38), uAltitude);
  vec3 warmBounce = mix(vec3(0.46, 0.16, 0.06), vec3(0.14, 0.10, 0.12), vS2 * 0.65);

  // Specular highlights (stronger glassy sheen on obsidian spires, strata-varied sandstone sheen)
  float texRoughMod = mix(0.0, (0.52 - texLum) * 0.22, uHasSandstoneTex);
  float roughness = clamp(mix(mix(0.76, 0.92, slopeUp), 0.30, spireMask) + texRoughMod, 0.22, 0.96);
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float specPow = mix(12.0, 64.0, 1.0 - roughness);
  float spec = pow(NdotH, specPow) * mix(0.13, 0.58, spireMask);

  // Warm grazing sunlit rim on towering cliff crests
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  float sunRim = fresnel * smoothstep(-0.2, 0.8, dot(V, -L)) * (0.22 + 0.32 * spireMask);

  vec3 color =
    albedo * (
      sunColor * NdotL +
      skyFill * (0.35 + 0.65 * N.y) * ao +
      warmBounce * (0.28 + 0.72 * bounce) * ao
    ) +
    sunColor * (spec + sunRim) * (0.35 + 0.65 * NdotL);

  // Subtle glowing thermal ember seams along Caldera floor fissures (Sector 3)
  if (vS3 > 0.05) {
    float fissure = smoothstep(0.84, 0.95, fNoise(vWorldPos.xz * 0.032)) * (1.0 - vWallT) * vS3;
    color += vec3(2.2, 0.65, 0.12) * fissure * 0.55;
  }

  // Physically inspired distance aerial perspective (keeps red mesas vivid even from orbit!)
  float sunScatter = pow(max(dot(-V, L), 0.0), 5.0);
  vec3 lowHaze = mix(vec3(0.42, 0.30, 0.25), vec3(1.18, 0.64, 0.28), sunScatter);
  vec3 highAtmo = mix(vec3(0.12, 0.28, 0.62), vec3(0.58, 0.42, 0.28), sunScatter * 0.55);
  vec3 fogColor = mix(lowHaze, highAtmo, uAltitude);

  float fogDensity = mix(0.000125, 0.000048, uAltitude);
  float heightFactor = exp(-max(0.0, vWorldPos.y - 25.0) * 0.0018);
  float fogAmt = 1.0 - exp(-vDist * fogDensity * (0.58 + 0.52 * heightFactor));
  // Smooth far-clip horizon melt so clipmap boundary is invisible even from orbit
  fogAmt = clamp(max(fogAmt, smoothstep(6800.0, 11200.0, vDist)), 0.0, 0.94);

  color = mix(color, fogColor, fogAmt);

  gl_FragColor = vec4(color, 1.0);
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
  // Soft cylindrical beam edge falloff
  float edge = pow(abs(dot(normalize(vNormal), V)), 1.35);
  // Rising turbulent desert dust / thermal convection streaks
  float n1 = noise(vec2(vUv.x * 8.0, vUv.y * 5.0 - uTime * 1.4));
  float n2 = noise(vec2(vUv.x * 16.0 + 3.0, vUv.y * 12.0 - uTime * 2.8));
  float wisps = 0.45 + 0.55 * (n1 * 0.65 + n2 * 0.35);

  float verticalFade = smoothstep(0.0, 0.08, vUv.y) * pow(1.0 - vUv.y, 1.65);
  float distFade = smoothstep(18.0, 75.0, length(uCameraPos - vWorldPos));

  vec3 baseCol = mix(uColor, vec3(0.45, 2.2, 2.6), uCleared);
  float intensity = edge * wisps * verticalFade * (0.35 + 0.65 * distFade);
  gl_FragColor = vec4(baseCol * intensity * 1.65, intensity * 0.85);
}
`;

/**
 * Creates a beveled procedural monolith pylon geometry via ExtrudeGeometry.
 */
function createMonolithGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-4.8, 0);
  shape.lineTo(4.8, 0);
  shape.lineTo(2.9, 54);
  shape.lineTo(0.0, 62);
  shape.lineTo(-2.9, 54);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4.2,
    bevelEnabled: true,
    bevelThickness: 0.9,
    bevelSize: 0.85,
    bevelSegments: 2,
  });
  geo.translate(0, -6, -2.1);
  return geo;
}

/**
 * Creates a natural sandstone bridge arch anchored cleanly into the canyon walls
 * at fly-under altitude (~72m crown above canyon floor — never floating above mesas).
 */
function createCanyonArchMesh(z, material) {
  const c = getCanyonCenter(z);
  const span = c.halfWidth * 1.12;
  const leftX = c.x - span;
  const rightX = c.x + span;
  const floorY = getTerrainHeight(c.x, z);
  const anchorY = floorY + 28;
  const crownY = floorY + 76;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(leftX - 24, floorY - 6, z - 8),
    new THREE.Vector3(c.x - span * 0.62, anchorY + 26, z - 3),
    new THREE.Vector3(c.x, crownY, z),
    new THREE.Vector3(c.x + span * 0.62, anchorY + 26, z + 3),
    new THREE.Vector3(rightX + 24, floorY - 6, z + 8),
  ]);

  const tubeGeo = new THREE.TubeGeometry(curve, 26, 15.0, 8, false);
  const pos = tubeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const crag = (vnoise2(vx * 0.045, vz * 0.045 + vy * 0.06) - 0.5) * 8.5;
    const strata = Math.sin(vy * 0.32) * 2.4;
    // Thicker weathered buttresses at walls, sleeker natural stone bridge at crown
    const archT = clamp(Math.abs(vx - c.x) / span, 0.0, 1.0);
    const yFlatten = (vy - crownY) * (0.58 + 0.42 * archT) + crownY;
    pos.setXYZ(i, vx + crag * 0.45, yFlatten + crag * 0.45 + strata, vz + crag * 0.5);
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

    // 5 concentric clipmap rings covering 18km x 18km with zero vertex swimming
    const ringSpecs = [
      { cells: 96, cellSize: 5.0, hole: 0 },       // 480m inner ultra-crisp canyon
      { cells: 88, cellSize: 10.0, hole: 48 },     // 880m near walls
      { cells: 84, cellSize: 24.0, hole: 36 },     // 2016m mid mesas
      { cells: 80, cellSize: 64.0, hole: 30 },     // 5120m distant plateaus
      { cells: 72, cellSize: 220.0, hole: 22 },    // 15840m orbital horizon
    ];

    this.rings = ringSpecs.map((spec) => {
      const geo = buildClipmapRingGeometry(spec.cells, spec.cellSize, spec.hole);
      const ringOffset = new THREE.Vector2(0, 0);
      const mat = new THREE.ShaderMaterial({
        vertexShader: TERRAIN_VERT,
        fragmentShader: TERRAIN_FRAG,
        uniforms: {
          ...this.uniforms,
          uRingOffset: { value: ringOffset },
          uCellSize: { value: spec.cellSize },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, spec, ringOffset };
    });

    // Procedural cliff beacon monoliths & slalom gates
    this.monolithGeo = createMonolithGeometry();
    this.monolithMat = new THREE.MeshStandardMaterial({
      color: 0x222026,
      metalness: 0.72,
      roughness: 0.36,
      envMapIntensity: 1.25,
    });
    this.monolithEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff8c24,
      emissiveIntensity: 1.85,
      roughness: 0.25,
      metalness: 0.1,
    });

    this.flareGeo = new THREE.CylinderGeometry(1.8, 5.2, 230, 12, 1, true);
    this.flareGeo.translate(0, 115, 0);

    this.coreGeo = new THREE.CylinderGeometry(1.15, 1.5, 42, 8);
    this.coreGeo.translate(0, 26, 0);

    this.beacons = [];
    this.beaconGroup = new THREE.Group();
    this.group.add(this.beaconGroup);

    // Natural sandstone canyon arches (fused with Nano Banana Navajo sandstone + Sobel normal map)
    this.archMat = new THREE.MeshStandardMaterial({
      color: 0xa44b2a,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.85,
    });
    this.arches = [];
    this.archGroup = new THREE.Group();
    this.group.add(this.archGroup);

    // Stream Nano Banana Navajo Sandstone PBR texture asynchronously (zero boot stall!)
    const loader = new THREE.TextureLoader();
    loader.load(
      './assets/thermosphere/tex/navajo_sandstone.jpg',
      (loaded) => {
        loaded.wrapS = THREE.RepeatWrapping;
        loaded.wrapT = THREE.RepeatWrapping;
        loaded.colorSpace = THREE.NoColorSpace; // Exact manual pow(2.2) decode in custom GLSL
        loaded.anisotropy = 8;
        loaded.generateMipmaps = true;
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        loaded.magFilter = THREE.LinearFilter;
        loaded.needsUpdate = true;

        this.sandstoneTex = loaded;
        this.uniforms.uSandstoneTex.value = loaded;
        this.uniforms.uHasSandstoneTex.value = 1.0;

        // Apply matching sRGB Navajo sandstone + Sobel normal map to natural canyon arches
        const archCol = loaded.clone();
        archCol.colorSpace = THREE.SRGBColorSpace;
        archCol.repeat.set(3.5, 1.6);
        archCol.needsUpdate = true;
        this.archColorTex = archCol;

        const archNrm = buildSobelNormalTexture(loaded.image, 2.2);
        archNrm.repeat.set(3.5, 1.6);
        archNrm.anisotropy = 8;
        this.archNormalTex = archNrm;

        this.archMat.color.setHex(0xdcb096);
        this.archMat.map = archCol;
        this.archMat.normalMap = archNrm;
        this.archMat.normalScale = new THREE.Vector2(0.85, 0.85);
        this.archMat.needsUpdate = true;
      },
      undefined,
      () => {}
    );

    this._buildCourse();
  }

  _buildCourse() {
    // Place 28 slalom beacon monolith gates every 500m from z = -1500m down to z = -15000m
    const gateCount = 28;
    for (let i = 0; i < gateCount; i++) {
      const z = -1450 - i * 480;
      const c = getCanyonCenter(z);
      const yaw = Math.atan2(c.dxdz, 1.0);
      const gateHalf = Math.min(44, c.halfWidth * 0.44);
      // Slight rhythmic slalom offset inside the canyon
      const slalomShift = Math.sin(i * 1.45) * (c.halfWidth * 0.22);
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

      // Thermal emitter cores nestled inside each monolith
      const leftCore = new THREE.Mesh(this.coreGeo, this.monolithEmissiveMat);
      leftCore.position.set(leftX, leftY, z);
      gateObj.add(leftCore);

      const rightCore = new THREE.Mesh(this.coreGeo, this.monolithEmissiveMat);
      rightCore.position.set(rightX, rightY, z);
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
    const archZs = [-2150, -3650, -5400, -7200, -9600, -11800];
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

    // Snap each clipmap ring to multiples of 2*cellSize (zero vertex swimming!)
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      const snap = ring.spec.cellSize * 2.0;
      const sx = Math.round(cameraPos.x / snap) * snap;
      const sz = Math.round(cameraPos.z / snap) * snap;
      ring.ringOffset.set(sx, sz);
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
