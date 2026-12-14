import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * THERMOSPHERE — Orbital-to-Canyon Analytical Sky, 64^3 Volumetric Cloud River & Dynamic PMREM
 *
 * 1. Analytical Rayleigh + Mie single-scattering sky dome parameterized by craft altitude
 *    (deep curved orbital blackness + procedural starfield + sapphire planetary limb ->
 *    ozone stratosphere -> golden-hour Mie canyon haze).
 * 2. Startup-baked 64^3 Worley-Perlin Data3DTexture (< 20ms CPU boot) driving a depth-aware
 *    0.4x-res VolumetricCloudPass (Upper Sunlit Cloud Deck + Canyon Cloud River) with
 *    Beer-Powder extinction and dual-lobe Henyey-Greenstein silver-lining backlighting.
 * 3. Throttled THREE.PMREMGenerator environment map synced to altitude and sun vector.
 */

// --- Fast Deterministic Startup-Baked 64^3 Worley-Perlin 3D Noise Texture ---

function hash3(ix, iy, iz, period) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const z = ((iz % period) + period) % period;
  let n = (x * 15731 + y * 789221 + z * 1376312589 + period * 1013904223) | 0;
  n = (n << 13) ^ n;
  const t = (n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff;
  return t / 2147483648.0;
}

function makePeriodicPoints(period, seedOffset) {
  const count = period * period * period;
  const pts = new Float32Array(count * 3);
  for (let z = 0; z < period; z++) {
    for (let y = 0; y < period; y++) {
      for (let x = 0; x < period; x++) {
        const idx = ((z * period + y) * period + x) * 3;
        pts[idx] = x + 0.12 + 0.76 * hash3(x + seedOffset, y, z, period);
        pts[idx + 1] = y + 0.12 + 0.76 * hash3(x, y + seedOffset + 19, z, period);
        pts[idx + 2] = z + 0.12 + 0.76 * hash3(x, y, z + seedOffset + 47, period);
      }
    }
  }
  return pts;
}

/**
 * Evaluates periodic 3D Worley inverted distance (1 = fluffy cloud billow center) at grid res S.
 */
function buildWorleyGrid(S, period, seedOffset) {
  const pts = makePeriodicPoints(period, seedOffset);
  const out = new Float32Array(S * S * S);
  const scale = period / S;

  for (let z = 0; z < S; z++) {
    const pz = z * scale;
    const cz = Math.floor(pz);
    for (let y = 0; y < S; y++) {
      const py = y * scale;
      const cy = Math.floor(py);
      const rowOffset = (z * S + y) * S;
      for (let x = 0; x < S; x++) {
        const px = x * scale;
        const cx = Math.floor(px);
        let minD2 = 9.0;

        for (let dz = -1; dz <= 1; dz++) {
          let nz = cz + dz;
          let wrapZ = 0;
          if (nz < 0) { nz += period; wrapZ = -period; }
          else if (nz >= period) { nz -= period; wrapZ = period; }

          for (let dy = -1; dy <= 1; dy++) {
            let ny = cy + dy;
            let wrapY = 0;
            if (ny < 0) { ny += period; wrapY = -period; }
            else if (ny >= period) { ny -= period; wrapY = period; }

            const baseYZ = (nz * period + ny) * period;
            for (let dx = -1; dx <= 1; dx++) {
              let nx = cx + dx;
              let wrapX = 0;
              if (nx < 0) { nx += period; wrapX = -period; }
              else if (nx >= period) { nx -= period; wrapX = period; }

              const idx = (baseYZ + nx) * 3;
              const ddx = pts[idx] + wrapX - px;
              const ddy = pts[idx + 1] + wrapY - py;
              const ddz = pts[idx + 2] + wrapZ - pz;
              const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
              if (d2 < minD2) minD2 = d2;
            }
          }
        }
        const d = Math.sqrt(minD2);
        out[rowOffset + x] = Math.max(0.0, 1.0 - Math.min(1.0, d * 1.08));
      }
    }
  }
  return out;
}

function sampleTrilinear(grid, S, fx, fy, fz) {
  const x0 = Math.floor(fx) & (S - 1);
  const y0 = Math.floor(fy) & (S - 1);
  const z0 = Math.floor(fz) & (S - 1);
  const x1 = (x0 + 1) & (S - 1);
  const y1 = (y0 + 1) & (S - 1);
  const z1 = (z0 + 1) & (S - 1);
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);
  const tz = fz - Math.floor(fz);
  const sx = tx * tx * (3.0 - 2.0 * tx);
  const sy = ty * ty * (3.0 - 2.0 * ty);
  const sz = tz * tz * (3.0 - 2.0 * tz);

  const z0Off = z0 * S * S;
  const z1Off = z1 * S * S;
  const c000 = grid[z0Off + y0 * S + x0];
  const c100 = grid[z0Off + y0 * S + x1];
  const c010 = grid[z0Off + y1 * S + x0];
  const c110 = grid[z0Off + y1 * S + x1];
  const c001 = grid[z1Off + y0 * S + x0];
  const c101 = grid[z1Off + y0 * S + x1];
  const c011 = grid[z1Off + y1 * S + x0];
  const c111 = grid[z1Off + y1 * S + x1];

  const c00 = c000 + (c100 - c000) * sx;
  const c10 = c010 + (c110 - c010) * sx;
  const c01 = c001 + (c101 - c001) * sx;
  const c11 = c011 + (c111 - c011) * sx;
  const c0 = c00 + (c10 - c00) * sy;
  const c1 = c01 + (c11 - c01) * sy;
  return c0 + (c1 - c0) * sz;
}

function buildValueNoiseGrid(period, seed) {
  const arr = new Float32Array(period * period * period);
  for (let z = 0; z < period; z++) {
    for (let y = 0; y < period; y++) {
      for (let x = 0; x < period; x++) {
        arr[(z * period + y) * period + x] = hash3(x + seed, y + seed * 3, z + seed * 7, period);
      }
    }
  }
  return arr;
}

/**
 * Generates a tileable 64x64x64 RGBA Data3DTexture in ~10ms on main thread:
 * R = Perlin-Worley cumulus base shape
 * G = Mid-frequency Worley billow detail
 * B = High-frequency wispy curl erosion
 * A = 255
 */
export function createCloudNoise3DTexture() {
  const N = 64;
  // Evaluate periodic Worley at 32^3 (~3ms total!) then combine seamlessly into 64^3
  const wLow = buildWorleyGrid(32, 4, 7);
  const wMid = buildWorleyGrid(32, 8, 29);
  const pLow = buildValueNoiseGrid(8, 13);
  const pHigh = buildValueNoiseGrid(16, 41);

  const data = new Uint8Array(N * N * N * 4);

  for (let z = 0; z < N; z++) {
    const fz32 = z * 0.5;
    const fz8 = z * 0.125;
    const fz16 = z * 0.25;
    for (let y = 0; y < N; y++) {
      const fy32 = y * 0.5;
      const fy8 = y * 0.125;
      const fy16 = y * 0.25;
      for (let x = 0; x < N; x++) {
        const fx32 = x * 0.5;
        const fx8 = x * 0.125;
        const fx16 = x * 0.25;

        const wl = sampleTrilinear(wLow, 32, fx32, fy32, fz32);
        const wm = sampleTrilinear(wMid, 32, fx32, fy32, fz32);
        const pl = sampleTrilinear(pLow, 8, fx8, fy8, fz8);
        const ph = sampleTrilinear(pHigh, 16, fx16, fy16, fz16);

        // Perlin-Worley remap for realistic cauliflower cumulus silhouettes
        const perlinFbm = pl * 0.65 + ph * 0.35;
        const worleyFbm = wl * 0.68 + wm * 0.32;
        const baseShape = Math.min(1.0, Math.max(0.0, perlinFbm * 0.42 + worleyFbm * 0.72 - 0.08));
        const erosion = Math.min(1.0, Math.max(0.0, wm * 0.6 + ph * 0.4));
        const wisp = Math.min(1.0, Math.max(0.0, ph * 0.7 + (1.0 - wl) * 0.3));

        const idx = ((z * N + y) * N + x) * 4;
        data[idx] = (baseShape * 255) | 0;
        data[idx + 1] = (erosion * 255) | 0;
        data[idx + 2] = (wisp * 255) | 0;
        data[idx + 3] = 255;
      }
    }
  }

  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// --- Pure-GLSL Analytical Rayleigh + Mie Orbital-to-Deck Sky Shader ---

const SKY_VERT = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uAltitude;   // 0.0 = canyon floor, 1.0 = orbital thermosphere
uniform float uTime;
uniform float uIsPmrem;    // 1.0 when baking PMREM so lower hemisphere carries ground bounce

varying vec3 vDir;

// Crisp procedural orbital starfield (zero external star textures)
float hash31(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

vec3 starField(vec3 d) {
  vec3 stars = vec3(0.0);
  // Two angular grid scales for crisp primary & secondary orbital stars
  vec3 g1 = floor(d * 210.0);
  vec3 f1 = fract(d * 210.0) - 0.5;
  float h1 = hash31(g1);
  if (h1 > 0.992) {
    float r = length(f1);
    float bright = (1.0 - smoothstep(0.04, 0.32, r)) * ((h1 - 0.992) / 0.008);
    vec3 tint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.68), hash31(g1 + 7.1));
    stars += tint * bright * 2.4;
  }

  vec3 g2 = floor(d * 420.0);
  vec3 f2 = fract(d * 420.0) - 0.5;
  float h2 = hash31(g2);
  if (h2 > 0.994) {
    float r = length(f2);
    float bright = (1.0 - smoothstep(0.06, 0.35, r)) * ((h2 - 0.994) / 0.006);
    stars += vec3(0.85, 0.92, 1.0) * bright * 1.1;
  }

  // Subtle diagonal galactic band in deep orbit (Metal NaN-safe pow)
  float band = exp(-pow(max(abs(dot(d, normalize(vec3(0.45, 0.52, -0.72)))), 0.0001), 1.4) * 9.0);
  stars += vec3(0.032, 0.048, 0.095) * band;
  return stars;
}

void main() {
  vec3 rd = normalize(vDir);
  vec3 L = normalize(uSunDir);
  float cosTheta = dot(rd, L);

  // Horizon dips below horizontal as craft ascends into orbit, revealing planetary curvature
  float horizonDip = mix(0.0, -0.175, smoothstep(0.25, 1.0, uAltitude));
  // Subtle visual planetary curvature arc across view direction in orbit
  float curveArc = -0.028 * uAltitude * (rd.x * rd.x);
  float elev = rd.y - (horizonDip + curveArc);

  // --- Low-Altitude Golden-Hour Rayleigh + Mie Single-Scattering ---
  float zenithT = clamp(elev, 0.0001, 1.0);
  float opticalMass = 1.0 / (zenithT + 0.085);

  // Physical Rayleigh wavelength falloff (deep jewel sapphire-cerulean zenith -> luminous golden-amber horizon)
  vec3 rayleighZenith = vec3(0.028, 0.115, 0.40);
  vec3 rayleighMid = vec3(0.13, 0.34, 0.68);
  vec3 goldenHorizon = vec3(1.42, 0.64, 0.24);
  vec3 antiSolarHorizon = vec3(0.42, 0.34, 0.46);
  float sunAzimuthMix = smoothstep(-0.35, 0.75, cosTheta);
  vec3 horizonBand = mix(antiSolarHorizon, goldenHorizon, 0.35 + 0.65 * sunAzimuthMix);

  vec3 lowSky = mix(horizonBand, rayleighMid, pow(zenithT, 0.34));
  lowSky = mix(lowSky, rayleighZenith, pow(zenithT, 0.74));

  // Dual-lobe Henyey-Greenstein Mie solar aureole & backlit horizon sun-shaft glow
  float g1 = 0.76;
  float mieWide = (1.0 - g1 * g1) / pow(max(0.05, 1.0 + g1 * g1 - 2.0 * g1 * cosTheta), 1.5);
  float g2 = 0.965;
  float mieCore = (1.0 - g2 * g2) / pow(max(0.02, 1.0 + g2 * g2 - 2.0 * g2 * cosTheta), 1.5);

  float horizonBoost = exp(-max(0.0, elev) * 4.2);
  vec3 mieColor = vec3(1.65, 0.86, 0.36) * (0.058 * mieWide * (0.55 + 1.35 * horizonBoost) + 0.015 * mieCore);
  lowSky += mieColor * smoothstep(-0.18, 0.06, elev);

  // --- High-Altitude Orbital Thermosphere & Curved Blue Atmospheric Limb ---
  vec3 spaceBlack = vec3(0.0015, 0.003, 0.008);
  // Razor-crisp ISS-style electric sapphire & cyan Rayleigh limb hugging planetary curvature
  float limbUpper = exp(-max(0.0, elev) * mix(7.5, 22.0, uAltitude));
  float limbThinGlow = exp(-abs(elev - 0.008) * 44.0);
  float ozoneBand = exp(-pow((elev - 0.042) * 18.0, 2.0));

  vec3 orbitalSky = spaceBlack;
  // Crisp starfield emerging sharply above the blue atmospheric limb
  float starMask = smoothstep(0.015, 0.16, elev) * smoothstep(0.22, 0.80, uAltitude);
  orbitalSky += starField(rd) * starMask * 1.25;

  // Electric sapphire-cyan curved planetary atmosphere limb (controlled HDR so it stays vibrant blue, never blown white)
  vec3 limbCol = vec3(0.06, 0.36, 1.12) * limbUpper * 1.15
               + vec3(0.18, 0.66, 1.52) * limbThinGlow * 0.95
               + vec3(0.04, 0.16, 0.56) * ozoneBand * 0.72;
  // Sunlit golden-amber scatter along the sunward side of the curved atmospheric limb
  float sunLimb = pow(max(cosTheta, 0.0001), 4.0);
  limbCol += vec3(1.45, 0.64, 0.22) * limbThinGlow * sunLimb * 1.15;
  orbitalSky += limbCol;

  // Blend smoothly from canyon golden-hour sky -> ozone stratosphere -> orbital darkness
  float orbitBlend = smoothstep(0.08, 0.90, uAltitude);
  vec3 sky = mix(lowSky, orbitalSky, orbitBlend);

  // Below the horizon / planetary surface atmosphere glow
  if (elev < 0.0) {
    float belowT = clamp(-elev * 4.5, 0.0, 1.0);
    // Warm sunlit terracotta desert & cloud-top bounce below horizon
    vec3 lowGround = mix(vec3(0.76, 0.36, 0.16), vec3(0.28, 0.11, 0.05), belowT);
    // From orbit: deep sapphire-hazed desert planet transitioning to terracotta
    vec3 orbitalPlanet = mix(vec3(0.24, 0.52, 1.05), vec3(0.46, 0.22, 0.12), smoothstep(0.0, 0.55, belowT));
    orbitalPlanet += vec3(0.72, 0.40, 0.18) * pow(max(cosTheta, 0.0001), 4.0) * 0.52;
    vec3 belowCol = mix(lowGround, orbitalPlanet, orbitBlend);
    if (uIsPmrem > 0.5) {
      belowCol *= 1.15;
    }
    sky = mix(sky, belowCol, 1.0 - smoothstep(-0.045, 0.0, elev));
  }

  // Crisp HDR Solar Disk (triggers tight selective UnrealBloom without washing out canyon walls or orbit)
  float sunDisk = smoothstep(0.9992, 0.9998, cosTheta) * smoothstep(-0.04, 0.02, elev);
  float sunCorona = pow(max(cosTheta, 0.0001), 340.0) * smoothstep(-0.08, 0.04, elev);
  vec3 sunTint = mix(vec3(3.2, 1.95, 0.92), vec3(3.6, 3.25, 2.85), orbitBlend);
  sky += sunTint * (sunDisk * 1.15 + sunCorona * 0.24);

  gl_FragColor = vec4(max(sky, vec3(0.0)), 1.0);
}
`;

// --- Depth-Aware 0.4x-Res Volumetric Cloud Deck & Canyon Cloud River Shader (GLSL3) ---

const CLOUD_VERT = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const CLOUD_RAYMARCH_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;

uniform sampler3D uCloudNoise;
uniform sampler2D uDepthTex;
uniform mat4 uInvProjection;
uniform mat4 uCamMatrixWorld;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform float uAltitude;
uniform float uTime;
uniform float uSector3;

in vec2 vUv;
out vec4 fragColor;

// Interleaved Gradient Noise for zero-banding stochastic ray start offset
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Dual-lobe Henyey-Greenstein phase function for crisp silver-lining backlighting
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.05, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
}

float cloudPhase(float cosTheta) {
  return mix(hgPhase(cosTheta, 0.78), hgPhase(cosTheta, -0.28), 0.25);
}

// Winding canyon center X matching terrain.js so canyon cloud river hugs the gorge
float canyonCenterX(float z) {
  return sin(z * 0.00052) * 320.0 + sin(z * 0.00132 + 1.15) * 138.0 + cos(z * 0.00024) * 165.0;
}

// Sample Upper Sunlit Cloud Deck density (y in [560, 880]) with domain-warped cumulus sculpting
float sampleUpperDeck(vec3 p) {
  float h = clamp((p.y - 560.0) / 320.0, 0.0, 1.0);
  float heightProfile = smoothstep(0.0, 0.20, h) * (1.0 - smoothstep(0.32, 1.0, h));
  if (heightProfile <= 0.001) return 0.0;

  vec3 wind = vec3(uTime * 16.0, 0.0, -uTime * 9.0);
  vec3 uvw = (p + wind) * vec3(0.00024, 0.00095, 0.00024);

  // 3D Domain warp breaks up cell periodicity into sweeping natural cloud fronts
  vec3 warp = texture(uCloudNoise, uvw * 0.55 + vec3(0.13, 0.0, 0.27)).rgb - 0.5;
  vec3 uvwWarped = uvw + warp * 0.24;

  vec3 n1 = texture(uCloudNoise, uvwWarped).rgb;
  vec3 n2 = texture(uCloudNoise, uvwWarped * 2.35 + vec3(0.31, -0.17, 0.53)).rgb;
  vec3 n3 = texture(uCloudNoise, uvwWarped * 5.2 - vec3(0.19, 0.23, 0.11)).rgb;

  // Dramatic sunlit canyon corridor parting the cloud sea so red mesas gleam below!
  float cDist = abs(p.x - canyonCenterX(p.z));
  float corridorOpen = smoothstep(160.0, 620.0, cDist);
  // Sweeping cross-canyon sunlit cloud bridges you punch straight through on re-entry
  float crossBridge = smoothstep(0.32, 0.86, sin(p.z * 0.00145 + p.x * 0.00038) * 0.5 + 0.5);
  float coverage = mix(0.42 + crossBridge * 0.38, 0.80, corridorOpen);

  float base = n1.r * 0.56 + n1.g * 0.28 + n2.r * 0.16;
  float density = smoothstep(1.0 - coverage, 1.0 - coverage + 0.30, base);
  // Crisp Worley cauliflower cumulus edge erosion
  density = max(0.0, density - (1.0 - n2.g) * 0.38 - (1.0 - n3.b) * 0.16);
  return density * heightProfile * 0.050;
}

// Sample Canyon Valley Cloud River density (y in [26, 152])
float sampleCanyonRiver(vec3 p) {
  float ceiling = mix(106.0, 152.0, uSector3);
  float h = clamp((p.y - 26.0) / max(1.0, ceiling - 26.0), 0.0, 1.0);
  float heightProfile = smoothstep(0.0, 0.26, h) * (1.0 - smoothstep(0.34, 1.0, h));
  if (heightProfile <= 0.001) return 0.0;

  float cDist = abs(p.x - canyonCenterX(p.z));
  float inGorge = 1.0 - smoothstep(72.0, 215.0, cDist);
  if (inGorge <= 0.001) return 0.0;

  // Periodic sunlit mist valleys in Sectors 1-2, dense continuous cloud sea in Sector 3
  float pocket = smoothstep(0.26, 0.78, 0.5 + 0.5 * sin(p.z * 0.0019 + 0.7) * cos(p.z * 0.0007));
  float riverMask = mix(pocket * 0.62, 1.0, uSector3);
  if (riverMask <= 0.01) return 0.0;

  vec3 wind = vec3(uTime * 7.0, 0.0, -uTime * 12.0);
  vec3 uvw = (p + wind) * vec3(0.0014, 0.0052, 0.0014);
  vec3 warp = texture(uCloudNoise, uvw * 0.6).rgb - 0.5;
  vec3 uvwW = uvw + warp * 0.20;
  vec3 n1 = texture(uCloudNoise, uvwW).rgb;
  vec3 n2 = texture(uCloudNoise, uvwW * 2.5 + vec3(0.17, 0.41, -0.23)).rgb;

  float base = n1.r * 0.68 + n2.g * 0.32;
  float thresh = mix(0.48, 0.30, uSector3);
  float density = smoothstep(thresh, thresh + 0.36, base);
  density = max(0.0, density - (1.0 - n2.b) * 0.24);
  return density * heightProfile * inGorge * riverMask * mix(0.022, 0.034, uSector3);
}

// Intersect horizontal slab [yMin, yMax]
vec2 slabIntersect(vec3 ro, vec3 rd, float yMin, float yMax) {
  if (abs(rd.y) < 1e-5) {
    if (ro.y >= yMin && ro.y <= yMax) return vec2(0.0, 9000.0);
    return vec2(1.0, -1.0);
  }
  float t0 = (yMin - ro.y) / rd.y;
  float t1 = (yMax - ro.y) / rd.y;
  float tNear = max(0.0, min(t0, t1));
  float tFar = max(t0, t1);
  return vec2(tNear, tFar);
}

void marchSlab(
  vec3 ro,
  vec3 rd,
  float tStart,
  float tEnd,
  float sceneDist,
  int steps,
  bool isUpper,
  vec3 sunDir,
  float phase,
  float jitter,
  inout vec3 accumLight,
  inout float transmittance
) {
  float tMax = min(tEnd, sceneDist);
  if (tMax <= tStart || transmittance < 0.025) return;

  // Cap march span to keep step quality crisp without distant noise aliasing
  float maxSpan = isUpper ? 4200.0 : 1850.0;
  tMax = min(tMax, tStart + maxSpan);
  float span = tMax - tStart;
  if (span <= 1.0) return;

  float stepLen = span / float(steps);
  float t = tStart + stepLen * jitter;

  vec3 sunColor = mix(vec3(3.15, 1.62, 0.66), vec3(2.45, 1.92, 1.36), uAltitude * 0.62);
  vec3 ambientTop = mix(vec3(0.24, 0.38, 0.72), vec3(0.16, 0.36, 0.80), uAltitude);
  vec3 ambientBot = isUpper ? vec3(0.15, 0.13, 0.26) : vec3(0.46, 0.21, 0.11);

  for (int i = 0; i < 20; i++) {
    if (i >= steps || transmittance < 0.025) break;
    vec3 p = ro + rd * t;
    float d = isUpper ? sampleUpperDeck(p) : sampleCanyonRiver(p);

    if (d > 0.0002) {
      // Soft feathering where clouds meet solid canyon rock or capsule (zero harsh intersection!)
      float edgeSoft = smoothstep(0.0, 38.0, sceneDist - t);
      d *= edgeSoft;

      // 4-step sun-march for genuine Beer-Powder self-shadowing & golden silver-lining
      float sunOD = 0.0;
      float sStep = isUpper ? 62.0 : 28.0;
      for (int j = 1; j <= 4; j++) {
        vec3 sp = p + sunDir * (sStep * float(j));
        sunOD += (isUpper ? sampleUpperDeck(sp) : sampleCanyonRiver(sp)) * sStep;
      }

      // Beer-Powder attenuation + dual-lobe HG golden silver lining
      float beer = exp(-sunOD * 1.68);
      float powder = 1.0 - 0.70 * exp(-sunOD * 2.9);
      float multiScatter = exp(-sunOD * 0.30) * 0.30;
      float lightEnergy = beer * powder * (0.44 + phase * 3.8) + multiScatter;

      float hNorm = isUpper
        ? clamp((p.y - 560.0) / 320.0, 0.0, 1.0)
        : clamp((p.y - 26.0) / 126.0, 0.0, 1.0);
      vec3 amb = mix(ambientBot, ambientTop, hNorm) * (0.34 + 0.66 * beer);

      vec3 stepCol = sunColor * lightEnergy + amb;

      // Distance aerial haze fade so far clouds dissolve smoothly into backlit horizon
      float distFade = exp(-t * (isUpper ? 0.00017 : 0.00038));
      float stepTrans = exp(-d * stepLen);
      vec3 integ = (stepCol - stepCol * stepTrans);
      accumLight += transmittance * integ * distFade;
      transmittance *= mix(1.0, stepTrans, distFade);
    }

    t += stepLen;
  }
}

void main() {
  // Reconstruct world-space ray
  vec4 ndcFar = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 viewRay = uInvProjection * ndcFar;
  viewRay.xyz /= viewRay.w;
  vec3 rd = normalize((uCamMatrixWorld * vec4(viewRay.xyz, 0.0)).xyz);
  vec3 ro = uCameraPos;

  // Exact linear distance to nearest opaque geometry (terrain, monoliths, delta-wing craft)
  float rawDepth = texture(uDepthTex, vUv).r;
  float sceneDist = 18000.0;
  if (rawDepth < 0.99998) {
    vec4 clip = vec4(vUv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
    vec4 vPos = uInvProjection * clip;
    vPos.xyz /= vPos.w;
    sceneDist = length(vPos.xyz);
  }

  vec3 sunDir = normalize(uSunDir);
  float phase = cloudPhase(dot(rd, sunDir));
  float jitter = ign(gl_FragCoord.xy + fract(uTime * 17.3) * 64.0);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  vec2 upperHit = slabIntersect(ro, rd, 560.0, 880.0);
  vec2 riverHit = slabIntersect(ro, rd, 26.0, 152.0);

  // March nearer slab first for physically correct front-to-back transmittance ordering!
  bool upperFirst = (ro.y >= 360.0) || (upperHit.x < riverHit.x);
  if (upperFirst) {
    if (upperHit.y > upperHit.x) {
      marchSlab(ro, rd, upperHit.x, upperHit.y, sceneDist, 20, true, sunDir, phase, jitter, accumLight, transmittance);
    }
    if (riverHit.y > riverHit.x) {
      marchSlab(ro, rd, riverHit.x, riverHit.y, sceneDist, 14, false, sunDir, phase, jitter, accumLight, transmittance);
    }
  } else {
    if (riverHit.y > riverHit.x) {
      marchSlab(ro, rd, riverHit.x, riverHit.y, sceneDist, 14, false, sunDir, phase, jitter, accumLight, transmittance);
    }
    if (upperHit.y > upperHit.x) {
      marchSlab(ro, rd, upperHit.x, upperHit.y, sceneDist, 16, true, sunDir, phase, jitter, accumLight, transmittance);
    }
  }

  fragColor = vec4(accumLight, clamp(1.0 - transmittance, 0.0, 1.0));
}
`;

// Full-res premultiplied volumetric cloud composite pass with depth-aware bilateral de-stipple
const CLOUD_COMPOSITE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const CLOUD_COMPOSITE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D uCloudBuffer;
uniform sampler2D uDepthTex;
uniform vec2 uCloudTexel;
varying vec2 vUv;

void main() {
  vec4 sceneCol = texture2D(tDiffuse, vUv);
  float dCenter = texture2D(uDepthTex, vUv).r;
  bool centerIsSky = dCenter > 0.9997;

  // Tight 5-tap depth-preserving bilateral filter removes IGN raymarch stipple while keeping crisp cumulus edges!
  vec4 c0 = texture2D(uCloudBuffer, vUv);
  vec2 dTap = uCloudTexel * 0.72;
  vec2 o1 = vec2( dTap.x,  dTap.y);
  vec2 o2 = vec2(-dTap.x,  dTap.y);
  vec2 o3 = vec2( dTap.x, -dTap.y);
  vec2 o4 = vec2(-dTap.x, -dTap.y);

  vec4 acc = c0 * 2.4;
  float wSum = 2.4;

  vec2 offs[4];
  offs[0] = o1; offs[1] = o2; offs[2] = o3; offs[3] = o4;
  for (int i = 0; i < 4; i++) {
    vec2 suv = clamp(vUv + offs[i], 0.001, 0.999);
    float dS = texture2D(uDepthTex, suv).r;
    bool sIsSky = dS > 0.9997;
    float w = (sIsSky == centerIsSky) ? 1.0 : 0.05;
    acc += texture2D(uCloudBuffer, suv) * w;
    wSum += w;
  }

  vec4 cloud = acc / wSum;
  vec3 blended = sceneCol.rgb * (1.0 - cloud.a) + cloud.rgb;
  gl_FragColor = vec4(blended, 1.0);
}
`;

/**
 * EffectComposer Pass that raymarches volumetric clouds at 0.5x resolution using
 * readBuffer.depthTexture (zero depth-feedback loops!) and composites over readBuffer
 * with depth-aware bilateral filtering.
 */
export class VolumetricCloudPass extends Pass {
  constructor(camera, cloudNoiseTex, sunDir, width, height, scale = 0.5) {
    super();
    this.camera = camera;
    this.scale = scale;
    this.needsSwap = true;
    this.lastDepthTexture = null;

    const cw = Math.max(1, Math.floor(width * scale));
    const ch = Math.max(1, Math.floor(height * scale));
    this.cloudRT = new THREE.WebGLRenderTarget(cw, ch, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });

    this.raymarchMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_RAYMARCH_FRAG,
      uniforms: {
        uCloudNoise: { value: cloudNoiseTex },
        uDepthTex: { value: null },
        uInvProjection: { value: new THREE.Matrix4() },
        uCamMatrixWorld: { value: new THREE.Matrix4() },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDir: { value: sunDir.clone().normalize() },
        uAltitude: { value: 1.0 },
        uTime: { value: 0.0 },
        uSector3: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_COMPOSITE_VERT,
      fragmentShader: CLOUD_COMPOSITE_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uCloudBuffer: { value: this.cloudRT.texture },
        uDepthTex: { value: null },
        uCloudTexel: { value: new THREE.Vector2(1.0 / cw, 1.0 / ch) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.raymarchQuad = new FullScreenQuad(this.raymarchMat);
    this.compositeQuad = new FullScreenQuad(this.compositeMat);
  }

  setParams(altitudeNorm, time, sector3Blend, sunDir) {
    this.raymarchMat.uniforms.uAltitude.value = altitudeNorm;
    this.raymarchMat.uniforms.uTime.value = time;
    this.raymarchMat.uniforms.uSector3.value = sector3Blend;
    if (sunDir) this.raymarchMat.uniforms.uSunDir.value.copy(sunDir);
  }

  setScale(width, height, scale) {
    this.scale = scale;
    this.setSize(width, height);
  }

  setSize(width, height) {
    const cw = Math.max(1, Math.floor(width * this.scale));
    const ch = Math.max(1, Math.floor(height * this.scale));
    this.cloudRT.setSize(cw, ch);
    this.compositeMat.uniforms.uCloudTexel.value.set(1.0 / cw, 1.0 / ch);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.lastDepthTexture = readBuffer.depthTexture || null;
    this.raymarchMat.uniforms.uDepthTex.value = this.lastDepthTexture;
    this.raymarchMat.uniforms.uInvProjection.value.copy(this.camera.projectionMatrixInverse);
    this.raymarchMat.uniforms.uCamMatrixWorld.value.copy(this.camera.matrixWorld);
    this.raymarchMat.uniforms.uCameraPos.value.copy(this.camera.position);

    // Step 1: Raymarch volumetric clouds at 0.5x resolution into cloudRT
    renderer.setRenderTarget(this.cloudRT);
    this.raymarchQuad.render(renderer);

    // Step 2: Depth-aware bilateral composite cloudRT onto full-res scene into writeBuffer
    this.compositeMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.compositeMat.uniforms.uDepthTex.value = this.lastDepthTexture;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
    }
    this.compositeQuad.render(renderer);
  }

  dispose() {
    this.cloudRT.dispose();
    this.raymarchMat.dispose();
    this.compositeMat.dispose();
    this.raymarchQuad.dispose();
    this.compositeQuad.dispose();
  }
}

/**
 * Manages the Orbital-to-Canyon Sky Dome, startup-baked 64^3 cloud noise texture,
 * and throttled PMREMGenerator environment reflections.
 */
export class AtmosphericSkySystem {
  constructor(scene, renderer, sunDir) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunDir = sunDir.clone().normalize();

    // Bake 64^3 Worley-Perlin Data3DTexture once at boot (< 20ms)
    this.cloudNoiseTexture = createCloudNoise3DTexture();

    this.skyUniforms = {
      uSunDir: { value: this.sunDir.clone() },
      uAltitude: { value: 1.0 },
      uTime: { value: 0.0 },
      uIsPmrem: { value: 0.0 },
    };

    const skyGeo = new THREE.SphereGeometry(18500, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -100;
    scene.add(this.skyMesh);

    // Separate lightweight sky scene for throttled PMREMGenerator IBL baking
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();
    this.pmremScene = new THREE.Scene();
    this.pmremUniforms = {
      uSunDir: { value: this.sunDir.clone() },
      uAltitude: { value: 1.0 },
      uTime: { value: 0.0 },
      uIsPmrem: { value: 1.0 },
    };
    const pmremGeo = new THREE.SphereGeometry(40, 24, 16);
    const pmremMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.pmremUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.pmremMesh = new THREE.Mesh(pmremGeo, pmremMat);
    this.pmremScene.add(this.pmremMesh);

    this.currentPmremRT = null;
    this._lastPmremTime = -99;
    this._lastPmremAlt = -99;

    // Initial PMREM environment bake
    this.bakeEnvironment(1.0, 0.0);
  }

  bakeEnvironment(altitudeNorm, time) {
    this.pmremUniforms.uAltitude.value = altitudeNorm;
    this.pmremUniforms.uTime.value = time;
    this.pmremUniforms.uSunDir.value.copy(this.sunDir);

    const nextRT = this.pmremGenerator.fromScene(this.pmremScene, 0.04);
    this.scene.environment = nextRT.texture;
    if (this.currentPmremRT) {
      this.currentPmremRT.dispose();
    }
    this.currentPmremRT = nextRT;
    this._lastPmremTime = time;
    this._lastPmremAlt = altitudeNorm;
  }

  update(cameraPos, altitudeNorm, time, sunDir) {
    this.skyMesh.position.copy(cameraPos);
    this.skyUniforms.uAltitude.value = altitudeNorm;
    this.skyUniforms.uTime.value = time;
    if (sunDir) {
      this.sunDir.copy(sunDir).normalize();
      this.skyUniforms.uSunDir.value.copy(this.sunDir);
    }

    // Throttle PMREM re-bakes to ~0.6s or significant altitude shifts during descent
    const dt = time - this._lastPmremTime;
    const dAlt = Math.abs(altitudeNorm - this._lastPmremAlt);
    if (dt >= 0.65 || (dAlt > 0.08 && dt >= 0.16)) {
      this.bakeEnvironment(altitudeNorm, time);
    }
  }

  dispose() {
    this.skyMesh.geometry.dispose();
    this.skyMesh.material.dispose();
    this.pmremMesh.geometry.dispose();
    this.pmremMesh.material.dispose();
    if (this.currentPmremRT) this.currentPmremRT.dispose();
    this.pmremGenerator.dispose();
    this.cloudNoiseTexture.dispose();
  }
}
