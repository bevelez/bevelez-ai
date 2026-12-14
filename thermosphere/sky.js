import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * THERMOSPHERE — Orbital-to-Canyon Analytical Sky, Non-Periodic RDR2 Volumetric Clouds & Canyon Haze
 *
 * 1. Analytical Rayleigh + Mie single-scattering sky dome parameterized by craft altitude
 *    and Atmosphere Preset (Golden Hour / Afterburn Dusk / High Noon), with non-periodic
 *    high-altitude wispy cirrus streaks, crisp orbital starfield, and electric sapphire limb.
 * 2. Startup-baked 64^3 Worley-Perlin Data3DTexture combined with 100% NON-PERIODIC rotated
 *    analytical macro weather FBM + dual-rotated incommensurate 3D billow sampling (ZERO
 *    grid or checkerboard tiling anywhere to the 20km horizon!).
 * 3. Multi-scattering RDR2 Beer-Powder cloud lighting (luminous silver-gold rims, sunlit
 *    cream-amber tops, cool slate-indigo undersides) + volumetric canyon sun-shaft haze.
 * 4. Throttled THREE.PMREMGenerator environment map synced to altitude, mood, and sun vector.
 */

// --- Atmosphere Presets (shared with terrain.js & main.js) ---

export const ATMOSPHERE_PRESETS = {
  golden: {
    id: 'golden',
    label: 'Golden Hour',
    sunDir: new THREE.Vector3(0.42, 0.29, -0.86).normalize(),
    zenith: new THREE.Color(0.024, 0.105, 0.39),
    midSky: new THREE.Color(0.14, 0.33, 0.66),
    horizon: new THREE.Color(1.48, 0.64, 0.22),
    antiSolar: new THREE.Color(0.38, 0.28, 0.44),
    mieTint: new THREE.Color(1.72, 0.88, 0.36),
    cloudSun: new THREE.Color(3.85, 2.58, 1.56),
    cloudAmbTop: new THREE.Color(0.48, 0.66, 0.98),
    cloudAmbBot: new THREE.Color(0.24, 0.31, 0.50),
    hazeSolar: new THREE.Color(1.52, 0.78, 0.32),
    hazeAnti: new THREE.Color(0.22, 0.22, 0.44),
    shaftTint: new THREE.Color(1.48, 0.84, 0.36),
    sunLightHex: 0xffc07a,
    sunLightIntensity: 4.1,
    hemiSkyHex: 0x4c7ed6,
    hemiGroundHex: 0x8a3a18,
    hemiIntensity: 0.68,
    exposureBias: 1.0,
    wireAccent: 0x72dcff,
    wireSecondary: 0xffb352,
  },
  dusk: {
    id: 'dusk',
    label: 'Afterburn Dusk',
    sunDir: new THREE.Vector3(0.34, 0.14, -0.93).normalize(),
    zenith: new THREE.Color(0.012, 0.032, 0.16),
    midSky: new THREE.Color(0.09, 0.11, 0.34),
    horizon: new THREE.Color(1.62, 0.36, 0.16),
    antiSolar: new THREE.Color(0.16, 0.12, 0.32),
    mieTint: new THREE.Color(1.95, 0.56, 0.22),
    cloudSun: new THREE.Color(3.45, 1.02, 0.42),
    cloudAmbTop: new THREE.Color(0.20, 0.24, 0.56),
    cloudAmbBot: new THREE.Color(0.075, 0.072, 0.18),
    hazeSolar: new THREE.Color(1.42, 0.46, 0.22),
    hazeAnti: new THREE.Color(0.12, 0.12, 0.30),
    shaftTint: new THREE.Color(1.65, 0.56, 0.24),
    sunLightHex: 0xff8547,
    sunLightIntensity: 3.65,
    hemiSkyHex: 0x2f4da8,
    hemiGroundHex: 0x5c221c,
    hemiIntensity: 0.56,
    exposureBias: 1.06,
    wireAccent: 0x6ce8ff,
    wireSecondary: 0xff6e48,
  },
  noon: {
    id: 'noon',
    label: 'High Noon',
    sunDir: new THREE.Vector3(0.36, 0.68, -0.64).normalize(),
    zenith: new THREE.Color(0.042, 0.22, 0.64),
    midSky: new THREE.Color(0.22, 0.52, 0.88),
    horizon: new THREE.Color(0.95, 0.84, 0.72),
    antiSolar: new THREE.Color(0.56, 0.68, 0.86),
    mieTint: new THREE.Color(1.48, 1.24, 0.92),
    cloudSun: new THREE.Color(3.15, 2.86, 2.48),
    cloudAmbTop: new THREE.Color(0.46, 0.64, 0.95),
    cloudAmbBot: new THREE.Color(0.24, 0.30, 0.46),
    hazeSolar: new THREE.Color(1.12, 0.94, 0.76),
    hazeAnti: new THREE.Color(0.42, 0.56, 0.82),
    shaftTint: new THREE.Color(1.28, 1.12, 0.84),
    sunLightHex: 0xfff0d8,
    sunLightIntensity: 4.35,
    hemiSkyHex: 0x6ea8ff,
    hemiGroundHex: 0x9c4d24,
    hemiIntensity: 0.78,
    exposureBias: 0.95,
    wireAccent: 0x72dcff,
    wireSecondary: 0xffd570,
  },
};

// --- Fast Deterministic Startup-Baked 64^3 Worley-Perlin 3D Detail Texture ---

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
        pts[idx] = x + 0.1 + 0.8 * hash3(x + seedOffset, y, z, period);
        pts[idx + 1] = y + 0.1 + 0.8 * hash3(x, y + seedOffset + 19, z, period);
        pts[idx + 2] = z + 0.1 + 0.8 * hash3(x, y, z + seedOffset + 47, period);
      }
    }
  }
  return pts;
}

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
        out[rowOffset + x] = Math.max(0.0, 1.0 - Math.min(1.0, d * 1.12));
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
 * Generates a rich 64x64x64 RGBA Data3DTexture in ~10ms on main thread:
 * R = High-contrast Perlin-Worley cauliflower billow core
 * G = Mid-frequency Worley crisp cumulus lobes
 * B = Fine turbulent wispy edge erosion
 * A = Secondary offset Worley detail for incommensurate dual-sampling
 */
export function createCloudNoise3DTexture() {
  const N = 64;
  const wLow = buildWorleyGrid(32, 4, 7);
  const wMid = buildWorleyGrid(32, 8, 29);
  const wAlt = buildWorleyGrid(32, 6, 73);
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
        const wa = sampleTrilinear(wAlt, 32, fx32, fy32, fz32);
        const pl = sampleTrilinear(pLow, 8, fx8, fy8, fz8);
        const ph = sampleTrilinear(pHigh, 16, fx16, fy16, fz16);

        const perlinFbm = pl * 0.62 + ph * 0.38;
        const worleyFbm = wl * 0.58 + wm * 0.42;
        const baseShape = Math.min(1.0, Math.max(0.0, perlinFbm * 0.38 + worleyFbm * 0.78 - 0.10));
        const erosion = Math.min(1.0, Math.max(0.0, wm * 0.64 + ph * 0.36));
        const wisp = Math.min(1.0, Math.max(0.0, ph * 0.68 + (1.0 - wl) * 0.32));
        const altBillow = Math.min(1.0, Math.max(0.0, wa * 0.72 + ph * 0.28));

        const idx = ((z * N + y) * N + x) * 4;
        data[idx] = (baseShape * 255) | 0;
        data[idx + 1] = (erosion * 255) | 0;
        data[idx + 2] = (wisp * 255) | 0;
        data[idx + 3] = (altBillow * 255) | 0;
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

// --- Pure-GLSL Analytical Rayleigh + Mie + Non-Periodic Cirrus Orbital-to-Deck Sky Shader ---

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
uniform vec3 uZenithCol;
uniform vec3 uMidSkyCol;
uniform vec3 uHorizonCol;
uniform vec3 uAntiSolarCol;
uniform vec3 uMieTint;

varying vec3 vDir;

float hash31(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Non-periodic golden-angle rotated domain-warped cirrus FBM (ZERO grid tiling!)
float cirrusFbm(vec2 p) {
  const mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.09 + vec2(17.3, -11.7);
    a *= 0.48;
  }
  return v;
}

vec3 starField(vec3 d) {
  vec3 stars = vec3(0.0);
  vec3 g1 = floor(d * 220.0);
  vec3 f1 = fract(d * 220.0) - 0.5;
  float h1 = hash31(g1);
  if (h1 > 0.9915) {
    float r = length(f1);
    float bright = (1.0 - smoothstep(0.04, 0.30, r)) * ((h1 - 0.9915) / 0.0085);
    vec3 tint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.68), hash31(g1 + 7.1));
    stars += tint * bright * 2.6;
  }

  vec3 g2 = floor(d * 440.0);
  vec3 f2 = fract(d * 440.0) - 0.5;
  float h2 = hash31(g2);
  if (h2 > 0.994) {
    float r = length(f2);
    float bright = (1.0 - smoothstep(0.06, 0.34, r)) * ((h2 - 0.994) / 0.006);
    stars += vec3(0.85, 0.92, 1.0) * bright * 1.15;
  }

  float band = exp(-pow(max(abs(dot(d, normalize(vec3(0.45, 0.52, -0.72)))), 0.0001), 1.4) * 9.0);
  stars += vec3(0.032, 0.052, 0.105) * band;
  return stars;
}

void main() {
  vec3 rd = normalize(vDir);
  vec3 L = normalize(uSunDir);
  float cosTheta = dot(rd, L);

  // Horizon dips below horizontal as craft ascends into orbit, revealing planetary curvature
  float horizonDip = mix(0.0, -0.175, smoothstep(0.25, 1.0, uAltitude));
  float curveArc = -0.028 * uAltitude * (rd.x * rd.x);
  float elev = rd.y - (horizonDip + curveArc);

  // --- Low-Altitude Rayleigh + Mie Atmospheric Scattering ---
  float zenithT = clamp(elev, 0.0001, 1.0);
  float sunAzimuthMix = smoothstep(-0.38, 0.78, cosTheta);
  vec3 horizonBand = mix(uAntiSolarCol, uHorizonCol, 0.30 + 0.70 * sunAzimuthMix);

  vec3 lowSky = mix(horizonBand, uMidSkyCol, pow(zenithT, 0.34));
  lowSky = mix(lowSky, uZenithCol, pow(zenithT, 0.74));

  // Dual-lobe Henyey-Greenstein Mie solar aureole & backlit horizon glow
  float g1 = 0.76;
  float mieWide = (1.0 - g1 * g1) / pow(max(0.05, 1.0 + g1 * g1 - 2.0 * g1 * cosTheta), 1.5);
  float g2 = 0.965;
  float mieCore = (1.0 - g2 * g2) / pow(max(0.02, 1.0 + g2 * g2 - 2.0 * g2 * cosTheta), 1.5);

  float horizonBoost = exp(-max(0.0, elev) * 4.0);
  vec3 mieColor = uMieTint * (0.062 * mieWide * (0.55 + 1.40 * horizonBoost) + 0.016 * mieCore);
  lowSky += mieColor * smoothstep(-0.16, 0.05, elev);

  // --- Non-Periodic High-Altitude Wispy Cirrus Layer (RDR2 / Top-Gun Sky Texture) ---
  if (elev > 0.012 && uIsPmrem < 0.5 && uAltitude < 0.78) {
    // Dome projection onto curved upper troposphere shell so horizon never compresses into a grid
    float projH = max(elev, 0.04) + 0.065;
    vec2 skyPlane = rd.xz / projH;
    vec2 wind = vec2(uTime * 0.0045, -uTime * 0.0028);
    // Elongated shear warp for sweeping jet-stream cirrus wisps
    vec2 cUv = skyPlane * vec2(0.42, 0.95) + wind;
    float w1 = cirrusFbm(cUv * 0.65 + vec2(3.1, 7.4));
    float w2 = cirrusFbm(cUv * 1.45 + vec2(w1 * 1.35, -w1 * 0.95));
    float streak = cirrusFbm(cUv * vec2(0.85, 2.65) + vec2(w2 * 1.1, w1 * 0.7));
    float cirrus = smoothstep(0.56, 0.84, streak * 0.62 + w2 * 0.38);
    // Smooth fade near horizon (prevents grazing aliasing) and high altitude
    float cirrusMask = smoothstep(0.018, 0.14, elev) * (1.0 - smoothstep(0.76, 0.98, elev)) * (1.0 - smoothstep(0.28, 0.76, uAltitude));
    float silverEdge = pow(max(cosTheta, 0.0001), 5.0);
    vec3 cirrusCol = mix(uAntiSolarCol * 1.15 + vec3(0.28, 0.32, 0.44), uMieTint * 1.35, 0.38 + 0.62 * sunAzimuthMix);
    cirrusCol += uMieTint * silverEdge * 1.45;
    lowSky = mix(lowSky, cirrusCol, cirrus * cirrusMask * 0.42);
  }

  // --- High-Altitude Orbital Thermosphere & Curved Blue Atmospheric Limb ---
  vec3 spaceBlack = vec3(0.0014, 0.0028, 0.0075);
  float limbUpper = exp(-max(0.0, elev) * mix(7.5, 22.0, uAltitude));
  float limbThinGlow = exp(-abs(elev - 0.008) * 44.0);
  float oz = (elev - 0.042) * 18.0;
  float ozoneBand = exp(-(oz * oz));

  vec3 orbitalSky = spaceBlack;
  float starMask = smoothstep(0.015, 0.16, elev) * smoothstep(0.22, 0.80, uAltitude);
  orbitalSky += starField(rd) * starMask * 1.30;

  vec3 limbCol = vec3(0.06, 0.38, 1.18) * limbUpper * 1.15
               + vec3(0.20, 0.70, 1.58) * limbThinGlow * 0.98
               + vec3(0.04, 0.16, 0.56) * ozoneBand * 0.72;
  float sunLimb = pow(max(cosTheta, 0.0001), 4.0);
  limbCol += uHorizonCol * limbThinGlow * sunLimb * 0.95;
  orbitalSky += limbCol;

  float orbitBlend = smoothstep(0.10, 0.90, uAltitude);
  vec3 sky = mix(lowSky, orbitalSky, orbitBlend);

  // Below horizon / planetary surface atmosphere bounce
  if (elev < 0.0) {
    float belowT = clamp(-elev * 4.5, 0.0, 1.0);
    vec3 lowGround = mix(uHorizonCol * 0.55, vec3(0.24, 0.10, 0.06), belowT);
    vec3 orbitalPlanet = mix(vec3(0.24, 0.52, 1.05), vec3(0.46, 0.22, 0.12), smoothstep(0.0, 0.55, belowT));
    orbitalPlanet += uHorizonCol * pow(max(cosTheta, 0.0001), 4.0) * 0.36;
    vec3 belowCol = mix(lowGround, orbitalPlanet, orbitBlend);
    if (uIsPmrem > 0.5) belowCol *= 1.18;
    sky = mix(sky, belowCol, 1.0 - smoothstep(-0.045, 0.0, elev));
  }

  // Crisp HDR Solar Disk + subtle corona
  float sunDisk = smoothstep(0.99925, 0.99982, cosTheta) * smoothstep(-0.04, 0.02, elev);
  float sunCorona = pow(max(cosTheta, 0.0001), 320.0) * smoothstep(-0.08, 0.04, elev);
  vec3 sunTint = mix(uMieTint * 2.15, vec3(3.6, 3.25, 2.85), orbitBlend);
  sky += sunTint * (sunDisk * 1.15 + sunCorona * 0.28);

  gl_FragColor = vec4(clamp(max(sky, vec3(0.0)), vec3(0.0), vec3(18.0)), 1.0);
}
`;

// --- Depth-Aware Non-Periodic RDR2 Volumetric Clouds + Canyon Sun-Shaft Haze (GLSL3) ---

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
uniform vec3 uCloudSunCol;
uniform vec3 uCloudAmbTop;
uniform vec3 uCloudAmbBot;
uniform vec3 uHazeSolar;
uniform vec3 uHazeAnti;
uniform vec3 uShaftTint;

in vec2 vUv;
out vec4 fragColor;

// Interleaved Gradient Noise for zero-banding stochastic ray jitter
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// 100% NON-PERIODIC 2D hash & rotated FBM — ZERO repeating grid or checkerboard to the 20km horizon!
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Domain-warped 100% NON-PERIODIC macro + mid-scale FBM cumulus generator (ZERO grid & ZERO box-cuts at ANY altitude!)
vec2 sampleWeatherMap(vec2 xz) {
  const mat2 R0 = mat2(0.7986, -0.6018, 0.6018, 0.7986); // 37 deg rotation kills ALL axis-aligned cell lines!
  const mat2 R1 = mat2(0.80, -0.60, 0.60, 0.80);
  const mat2 R2 = mat2(0.5403, -0.8415, 0.8415, 0.5403);

  // Rotated organic cumulus cluster field (eliminates straight horizontal/vertical cloud borders in Orbital Dive!)
  vec2 q = (R0 * xz) * 0.00022 + vec2(uTime * 0.0022, -uTime * 0.0015);
  // Two-level curl domain warp breaks ALL rows & rectangular cell borders to the 20km horizon
  float wx1 = vnoise2(q * 0.82 + vec2(11.3, 4.7)) - 0.5;
  float wz1 = vnoise2(R1 * q * 0.82 + vec2(-8.9, 19.2)) - 0.5;
  vec2 qw = q + vec2(wx1, wz1) * 1.45;

  float wx2 = vnoise2(R2 * qw * 1.85 + vec2(5.2, -13.4)) - 0.5;
  float wz2 = vnoise2(R1 * qw * 1.85 + vec2(-14.1, 7.8)) - 0.5;
  qw += vec2(wx2, wz2) * 0.56;

  float f1 = vnoise2(qw);
  float f2 = vnoise2(R1 * qw * 2.17 + vec2(23.1, -14.7));
  float f3 = vnoise2(R2 * qw * 4.53 + vec2(-17.4, 31.8));
  float f4 = vnoise2(R1 * qw * 9.11 + vec2(9.2, 13.5));

  // Soft billowing cumulus puffs with organic feathered edges & zero flat rectangular blocks
  float billow2 = 1.0 - abs(f2 * 2.0 - 1.0);
  float billow3 = 1.0 - abs(f3 * 2.0 - 1.0);
  float puffField = pow(max(billow2, 0.0001), 1.35) * 0.56 + pow(max(billow3, 0.0001), 1.25) * 0.44;
  float coverage = f1 * 0.36 + mix(f2, puffField, 0.62) * 0.36 + f3 * 0.18 + f4 * 0.10;
  float anvil = clamp(f1 * 0.36 + puffField * 0.54 + f3 * 0.10, 0.28, 0.86);
  return vec2(coverage, anvil);
}

// Non-periodic 4-octave 3D/2.5D sculptural cauliflower FBM (crisp billowing texture at ALL distances, ZERO periodic lattice!)
float nonPeriodicBillow3D(vec3 p) {
  const mat2 R1 = mat2(0.80, -0.60, 0.60, 0.80);
  const mat2 R2 = mat2(0.4161, -0.9093, 0.9093, 0.4161);
  vec2 xz1 = p.xz * 0.00115 + vec2(p.y * 0.0012, -p.y * 0.0009);
  float n1 = vnoise2(xz1);
  vec2 xz2 = R1 * p.xz * 0.00265 + vec2(-p.y * 0.0021, p.y * 0.0017) + vec2(17.1, -9.4);
  float n2 = vnoise2(xz2);
  vec2 xz3 = R2 * p.xz * 0.00585 + vec2(p.y * 0.0038, p.y * 0.0029) + vec2(-11.3, 21.7);
  float n3 = vnoise2(xz3);
  vec2 xz4 = R1 * p.xz * 0.01280 + vec2(-p.y * 0.0064, p.y * 0.0048) + vec2(31.4, -19.2);
  float n4 = vnoise2(xz4);
  // Crisp billowing cauliflower ridges at every octave (prevents smooth clay/airbrushed cloud shells!)
  float r2 = 1.0 - abs(n2 * 2.0 - 1.0);
  float r3 = 1.0 - abs(n3 * 2.0 - 1.0);
  return n1 * 0.36 + mix(n2, r2, 0.52) * 0.30 + mix(n3, r3, 0.55) * 0.22 + n4 * 0.12;
}

// Dual-lobe Henyey-Greenstein phase function for crisp RDR2 silver-gold rim lighting
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.04, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
}

float cloudPhase(float cosTheta) {
  return mix(hgPhase(cosTheta, 0.82), hgPhase(cosTheta, -0.28), 0.22);
}

// Winding sinuous canyon center X matching terrain.js bit-for-bit!
float canyonCenterX(float z) {
  return sin(z * 0.00072) * 380.0 + sin(z * 0.00178 + 1.15) * 165.0 + cos(z * 0.00034) * 190.0;
}

// Sample Upper Sunlit RDR2 Cumulus Cloud Deck (y in [520, 1240]) — 100% NON-PERIODIC, ZERO BOX-CUTS!
float sampleUpperDeck(vec3 p, float rayDist, bool cheap) {
  float hRaw = (p.y - 520.0) / 720.0;
  if (hRaw <= 0.0 || hRaw >= 1.0) return 0.0;

  vec2 weather = sampleWeatherMap(p.xz);
  // Generous 720m slab + dome-modulated anvil ceiling strictly <= 0.84 -> ZERO flat horizontal ceiling cut in Orbital Dive!
  float anvilTop = mix(0.32, 0.82, weather.y);
  float h = clamp(hRaw / anvilTop, 0.0, 1.0);
  if (h >= 0.995) return 0.0;

  // Rounded billowing dome height envelope tapering smoothly to 0 well below slab top
  float heightProfile = smoothstep(0.0, 0.18, h) * pow(max(1.0 - h, 0.0001), 1.65);
  if (heightProfile <= 0.001) return 0.0;

  // In canyon views gently open immediate gorge; in Orbital Dive remove canyon corridor completely -> ZERO straight vertical cloud edges!
  float cDist = abs(p.x - canyonCenterX(p.z));
  float warpedDist = cDist + (weather.y - 0.5) * 1450.0 + (weather.x - 0.5) * 920.0;
  float canyonBias = mix(0.92, 1.08, smoothstep(220.0, 1020.0, warpedDist));
  float corridorBias = mix(canyonBias, 1.0, smoothstep(0.14, 0.45, uAltitude));
  float localCoverage = weather.x * corridorBias;
  // Smooth organic feathered cumulus clusters with generous sky gaps
  float macroMask = smoothstep(0.49, 0.78, localCoverage);
  if (macroMask <= 0.001) return 0.0;

  // In Orbital Dive, radially feather clouds smoothly away from near-camera cone so no slab clips in front of the jet!
  float nearCamClear = mix(1.0, smoothstep(420.0, 1650.0, rayDist), smoothstep(0.25, 0.65, uAltitude));
  if (nearCamClear <= 0.002) return 0.0;

  vec3 wind = vec3(uTime * 14.0, 0.0, -uTime * 9.0);
  vec3 pw = p + wind;

  // 4-octave 100% non-periodic analytical 3D billow FBM drives cloud volumes (ZERO grid & ZERO box edges at orbital horizon!)
  float fbm3d = nonPeriodicBillow3D(pw);
  float extScale = mix(0.0175, 0.024, smoothstep(0.25, 0.72, uAltitude));
  if (cheap) {
    return smoothstep(0.38, 0.80, fbm3d * 0.66 + weather.x * 0.40) * macroMask * heightProfile * nearCamClear * extScale;
  }

  // Crisp close-range 3D Worley cauliflower cumulus tufting:
  // Extends to 6.8km when looking up from canyon, fades cleanly to 0 at 3.2km from orbit!
  float detailMaxDist = mix(6800.0, 3200.0, smoothstep(0.22, 0.55, uAltitude));
  float nearDetail = smoothstep(detailMaxDist, 950.0, rayDist);
  float wispErosion = 0.0;
  if (nearDetail > 0.01) {
    vec2 rA = vec2(pw.x * 0.891 - pw.z * 0.454, pw.x * 0.454 + pw.z * 0.891);
    vec2 rB = vec2(pw.x * 0.602 + pw.z * 0.799, -pw.x * 0.799 + pw.z * 0.602);
    vec3 uvwBillow = vec3(rA.x * 0.00110, pw.y * 0.0024, rA.y * 0.00110) + vec3(weather.x * 0.72, 0.0, weather.y * 0.72);
    vec3 uvwDetail = vec3(rB.x * 0.00265, pw.y * 0.0048, rB.y * 0.00265) + vec3(-weather.y * 0.62, 0.14, weather.x * 0.62);
    vec4 nBillow = texture(uCloudNoise, uvwBillow);
    vec4 nDetail = texture(uCloudNoise, uvwDetail);
    float cauliflower = nBillow.g * 0.52 + nDetail.a * 0.48;
    fbm3d = mix(fbm3d, fbm3d * 0.38 + cauliflower * 0.62, nearDetail * 0.88);
    wispErosion = ((1.0 - nDetail.b) * 0.52 + (1.0 - nBillow.g) * 0.32) * nearDetail * (0.30 + 0.70 * h);
  }

  // Extra non-periodic wispy outer edge erosion breaks up any soft orbital cloud border into delicate feathered cumulus!
  float orbErode = (1.0 - fbm3d) * (0.32 + 0.45 * h) * smoothstep(0.20, 0.70, uAltitude);
  float baseDensity = smoothstep(0.38, 0.78, fbm3d * 0.74 + macroMask * 0.34);
  float density = max(0.0, baseDensity - wispErosion - orbErode) * macroMask * heightProfile * nearCamClear;
  return density * extScale;
}

// Sample Canyon Valley Cloud River Mist (y in [22, 148])
float sampleCanyonRiver(vec3 p, bool cheap) {
  float ceiling = mix(98.0, 148.0, uSector3);
  float h = clamp((p.y - 22.0) / max(1.0, ceiling - 22.0), 0.0, 1.0);
  float heightProfile = smoothstep(0.0, 0.22, h) * (1.0 - smoothstep(0.35, 1.0, h));
  if (heightProfile <= 0.001) return 0.0;

  float cDist = abs(p.x - canyonCenterX(p.z));
  float inGorge = 1.0 - smoothstep(68.0, 210.0, cDist);
  if (inGorge <= 0.001) return 0.0;

  // Non-periodic mist pockets drifting along canyon floor
  float pocket = smoothstep(0.36, 0.78, vnoise2(vec2(p.z * 0.00085, p.x * 0.00085 + 3.7)));
  float riverMask = mix(pocket * 0.65, 1.0, uSector3);
  if (riverMask <= 0.01) return 0.0;

  vec3 wind = vec3(uTime * 6.5, 0.0, -uTime * 11.0);
  vec3 pw = p + wind;
  vec2 rA = vec2(pw.x * 0.866 - pw.z * 0.5, pw.x * 0.5 + pw.z * 0.866);
  vec3 uvw = vec3(rA.x * 0.00135, pw.y * 0.0050, rA.y * 0.00135);
  vec4 n1 = texture(uCloudNoise, uvw);
  if (cheap) {
    return smoothstep(0.36, 0.78, n1.r) * heightProfile * inGorge * riverMask * 0.022;
  }
  vec4 n2 = texture(uCloudNoise, uvw * 2.35 + vec3(0.19, 0.41, -0.27));
  float base = n1.r * 0.64 + n2.g * 0.36;
  float thresh = mix(0.46, 0.28, uSector3);
  float density = max(0.0, smoothstep(thresh, thresh + 0.34, base) - (1.0 - n2.b) * 0.22);
  return density * heightProfile * inGorge * riverMask * mix(0.020, 0.032, uSector3);
}

vec2 slabIntersect(vec3 ro, vec3 rd, float yMin, float yMax) {
  if (abs(rd.y) < 1e-5) {
    if (ro.y >= yMin && ro.y <= yMax) return vec2(0.0, 12000.0);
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
  if (tMax <= tStart || transmittance < 0.02) return;

  float maxSpan = isUpper ? mix(3800.0, 5600.0, smoothstep(0.05, 0.35, abs(rd.y))) : 1950.0;
  tMax = min(tMax, tStart + maxSpan);
  float span = tMax - tStart;
  if (span <= 1.0) return;

  float stepLen = span / float(steps);
  float t = tStart + stepLen * jitter;

  vec3 sunColor = mix(uCloudSunCol, vec3(2.45, 1.96, 1.48), uAltitude * 0.58);
  vec3 ambTop = mix(uCloudAmbTop, vec3(0.18, 0.38, 0.84), uAltitude);
  vec3 ambBot = isUpper ? uCloudAmbBot : mix(uCloudAmbBot, vec3(0.48, 0.22, 0.12), 0.65);

  // Smooth grazing-angle anti-aliasing fade eliminates thin horizontal slice banding near the orbital horizon
  float grazingFade = isUpper ? smoothstep(0.02, 0.14, abs(rd.y)) : 1.0;

  for (int i = 0; i < 36; i++) {
    if (i >= steps || transmittance < 0.02) break;
    vec3 p = ro + rd * t;
    float d = isUpper ? sampleUpperDeck(p, t, false) : sampleCanyonRiver(p, false);

    if (d > 0.00025) {
      float edgeSoft = smoothstep(0.0, 46.0, sceneDist - t);
      d *= edgeSoft * grazingFade;

      // 5-step variable-length sun march for rich RDR2 internal cloud volume & crisp silver rims
      float sunOD = 0.0;
      float sDist = isUpper ? 26.0 : 14.0;
      for (int j = 0; j < 5; j++) {
        vec3 sp = p + sunDir * sDist;
        float sd = isUpper ? sampleUpperDeck(sp, t, true) : sampleCanyonRiver(sp, true);
        sunOD += sd * sDist * 0.52;
        sDist *= 1.82;
      }

      // Multi-octave Beer-Powder scattering (Wrenninge / RDR2 look: crisp cream-gold sunlit tops, luminous slate-blue bellies)
      float beer1 = exp(-sunOD * 1.25);
      float beer2 = exp(-sunOD * 0.32) * 0.54;
      float beer3 = exp(-sunOD * 0.10) * 0.22;
      float powder = 1.0 - 0.58 * exp(-d * 240.0) * exp(-sunOD * 1.8);
      float directEnergy = (beer1 * powder * (0.58 + phase * 4.4)) + beer2 * (0.48 + phase * 1.25) + beer3;

      float hNorm = isUpper
        ? clamp((p.y - 520.0) / 720.0, 0.0, 1.0)
        : clamp((p.y - 22.0) / 126.0, 0.0, 1.0);
      vec3 amb = mix(ambBot, ambTop, smoothstep(0.08, 0.85, hNorm)) * (0.52 + 0.48 * beer1);
      if (isUpper) {
        amb += vec3(0.06, 0.05, 0.04) * (1.0 - hNorm) * (1.0 - uAltitude) * 0.20;
      }

      vec3 stepCol = sunColor * directEnergy + amb;

      // Smooth atmospheric aerial perspective fade into horizon (zero hard slab cut-off!)
      float distFade = exp(-t * (isUpper ? 0.000135 : 0.00036));
      float horizonFade = isUpper ? smoothstep(10500.0, 4400.0, t) : 1.0;
      float fade = distFade * horizonFade;

      float stepTrans = exp(-d * stepLen);
      vec3 integ = stepCol * (1.0 - stepTrans);
      accumLight += transmittance * integ * fade;
      transmittance *= mix(1.0, stepTrans, fade);
    }

    t += stepLen;
  }
}

void main() {
  vec4 ndcFar = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 viewRay = uInvProjection * ndcFar;
  viewRay.xyz /= max(abs(viewRay.w), 1e-5);
  vec3 rd = normalize((uCamMatrixWorld * vec4(viewRay.xyz, 0.0)).xyz);
  vec3 ro = uCameraPos;

  float rawDepth = texture(uDepthTex, vUv).r;
  float sceneDist = 18500.0;
  if (rawDepth < 0.99998) {
    vec4 clip = vec4(vUv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
    vec4 vPos = uInvProjection * clip;
    vPos.xyz /= max(abs(vPos.w), 1e-5);
    sceneDist = length(vPos.xyz);
  }

  vec3 sunDir = normalize(uSunDir);
  float cosSun = dot(rd, sunDir);
  float phase = cloudPhase(cosSun);
  float jitter = ign(gl_FragCoord.xy + fract(uTime * 13.7) * 64.0);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  vec2 upperHit = slabIntersect(ro, rd, 520.0, 1240.0);
  vec2 riverHit = slabIntersect(ro, rd, 22.0, 148.0);

  bool upperFirst = (ro.y >= 320.0) || (upperHit.x < riverHit.x);
  if (upperFirst) {
    if (upperHit.y > upperHit.x) {
      marchSlab(ro, rd, upperHit.x, upperHit.y, sceneDist, 34, true, sunDir, phase, jitter, accumLight, transmittance);
    }
    if (riverHit.y > riverHit.x) {
      marchSlab(ro, rd, riverHit.x, riverHit.y, sceneDist, 16, false, sunDir, phase, jitter, accumLight, transmittance);
    }
  } else {
    if (riverHit.y > riverHit.x) {
      marchSlab(ro, rd, riverHit.x, riverHit.y, sceneDist, 16, false, sunDir, phase, jitter, accumLight, transmittance);
    }
    if (upperHit.y > upperHit.x) {
      marchSlab(ro, rd, upperHit.x, upperHit.y, sceneDist, 28, true, sunDir, phase, jitter, accumLight, transmittance);
    }
  }

  // --- Volumetric Canyon Sun-Shafts & Layered Aerial Haze (Separating Near Walls from Far Mesas!) ---
  float lowAtmo = 1.0 - smoothstep(0.15, 0.72, uAltitude);
  if (lowAtmo > 0.01 && sceneDist > 35.0) {
    float shaftSpan = min(sceneDist, 2600.0);
    float sStep = shaftSpan / 8.0;
    float st = sStep * (0.35 + 0.65 * jitter);
    float shaftEnergy = 0.0;
    float cosPos = max(cosSun, 0.0001);
    float sunForward = pow(cosPos, 3.2) * 0.72 + pow(cosPos, 1.2) * 0.28;

    for (int k = 0; k < 8; k++) {
      vec3 sp = ro + rd * st;
      // Height-stratified canyon sunbeam band (strongest slicing obliquely down across rim -> upper gorge)
      float hBand = smoothstep(14.0, 95.0, sp.y) * exp(-max(0.0, sp.y - 120.0) * 0.0042);
      // Organic non-periodic cloud/mesa rim shadow curtains carving diagonal shafts through the canyon air
      vec2 shaftProj = sp.xz - sunDir.xz * (sp.y / max(sunDir.y, 0.16));
      float curtain = smoothstep(0.36, 0.76, vnoise2(shaftProj * 0.0022 + vec2(uTime * 0.015, 4.1)));
      float cDist = abs(sp.x - canyonCenterX(sp.z));
      float gorgeMask = 1.0 - smoothstep(110.0, 420.0, cDist);
      shaftEnergy += hBand * curtain * (0.35 + 0.65 * gorgeMask) * sStep;
      st += sStep;
    }

    float shaftAmt = clamp(shaftEnergy * 0.00018 * (0.28 + 0.72 * sunForward) * lowAtmo, 0.0, 0.28);
    vec3 shaftCol = mix(uHazeAnti * 0.65, uShaftTint, 0.35 + 0.65 * sunForward);
    accumLight += transmittance * shaftCol * shaftAmt;
  }

  // IEEE-754 ordered NaN/Inf firewall (catches NaN on Apple Metal where max(NaN, 0) stays NaN!)
  accumLight = vec3(
    (accumLight.r >= 0.0 && accumLight.r <= 18.0) ? accumLight.r : (accumLight.r > 18.0 ? 18.0 : 0.0),
    (accumLight.g >= 0.0 && accumLight.g <= 18.0) ? accumLight.g : (accumLight.g > 18.0 ? 18.0 : 0.0),
    (accumLight.b >= 0.0 && accumLight.b <= 18.0) ? accumLight.b : (accumLight.b > 18.0 ? 18.0 : 0.0)
  );
  float rawAlpha = 1.0 - transmittance;
  float alpha = (rawAlpha >= 0.0 && rawAlpha <= 1.0) ? rawAlpha : (rawAlpha > 1.0 ? 1.0 : 0.0);
  fragColor = vec4(accumLight, alpha);
}
`;

// Full-res premultiplied volumetric cloud composite pass with crisp edge-preserving bilateral de-stipple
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

  // Tight depth-preserving bilateral de-stipple keeps RDR2 cumulus rims crisp!
  vec4 c0 = texture2D(uCloudBuffer, vUv);
  vec2 dTap = uCloudTexel * 0.56;
  vec2 offs[4];
  offs[0] = vec2( dTap.x,  dTap.y);
  offs[1] = vec2(-dTap.x,  dTap.y);
  offs[2] = vec2( dTap.x, -dTap.y);
  offs[3] = vec2(-dTap.x, -dTap.y);

  vec4 acc = c0 * 3.0;
  float wSum = 3.0;
  for (int i = 0; i < 4; i++) {
    vec2 suv = clamp(vUv + offs[i], 0.001, 0.999);
    float dS = texture2D(uDepthTex, suv).r;
    bool sIsSky = dS > 0.9997;
    float w = (sIsSky == centerIsSky) ? 1.0 : 0.04;
    acc += texture2D(uCloudBuffer, suv) * w;
    wSum += w;
  }

  vec4 cloud = acc / max(wSum, 1e-4);
  vec3 sc = sceneCol.rgb;
  vec3 safeScene = vec3(
    (sc.r >= 0.0 && sc.r <= 24.0) ? sc.r : (sc.r > 24.0 ? 24.0 : 0.0),
    (sc.g >= 0.0 && sc.g <= 24.0) ? sc.g : (sc.g > 24.0 ? 24.0 : 0.0),
    (sc.b >= 0.0 && sc.b <= 24.0) ? sc.b : (sc.b > 24.0 ? 24.0 : 0.0)
  );
  vec3 cl = cloud.rgb;
  vec3 safeCloud = vec3(
    (cl.r >= 0.0 && cl.r <= 18.0) ? cl.r : (cl.r > 18.0 ? 18.0 : 0.0),
    (cl.g >= 0.0 && cl.g <= 18.0) ? cl.g : (cl.g > 18.0 ? 18.0 : 0.0),
    (cl.b >= 0.0 && cl.b <= 18.0) ? cl.b : (cl.b > 18.0 ? 18.0 : 0.0)
  );
  float ca = (cloud.a >= 0.0 && cloud.a <= 1.0) ? cloud.a : (cloud.a > 1.0 ? 1.0 : 0.0);
  vec3 blended = safeScene * (1.0 - ca) + safeCloud;
  gl_FragColor = vec4(blended, 1.0);
}
`;

export class VolumetricCloudPass extends Pass {
  constructor(camera, cloudNoiseTex, sunDir, width, height, scale = 0.65) {
    super();
    this.camera = camera;
    this.scale = scale;
    this.needsSwap = true;
    this.lastDepthTexture = null;

    const preset = ATMOSPHERE_PRESETS.golden;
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
        uAltitude: { value: 0.0 },
        uTime: { value: 0.0 },
        uSector3: { value: 0.0 },
        uCloudSunCol: { value: preset.cloudSun.clone() },
        uCloudAmbTop: { value: preset.cloudAmbTop.clone() },
        uCloudAmbBot: { value: preset.cloudAmbBot.clone() },
        uHazeSolar: { value: preset.hazeSolar.clone() },
        uHazeAnti: { value: preset.hazeAnti.clone() },
        uShaftTint: { value: preset.shaftTint.clone() },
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

  setAtmosphere(preset) {
    if (!preset) return;
    const u = this.raymarchMat.uniforms;
    u.uCloudSunCol.value.copy(preset.cloudSun);
    u.uCloudAmbTop.value.copy(preset.cloudAmbTop);
    u.uCloudAmbBot.value.copy(preset.cloudAmbBot);
    u.uHazeSolar.value.copy(preset.hazeSolar);
    u.uHazeAnti.value.copy(preset.hazeAnti);
    u.uShaftTint.value.copy(preset.shaftTint);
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

    renderer.setRenderTarget(this.cloudRT);
    this.raymarchQuad.render(renderer);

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

export class AtmosphericSkySystem {
  constructor(scene, renderer, sunDir) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunDir = sunDir.clone().normalize();
    const preset = ATMOSPHERE_PRESETS.golden;

    this.cloudNoiseTexture = createCloudNoise3DTexture();

    this.skyUniforms = {
      uSunDir: { value: this.sunDir.clone() },
      uAltitude: { value: 0.0 },
      uTime: { value: 0.0 },
      uIsPmrem: { value: 0.0 },
      uZenithCol: { value: preset.zenith.clone() },
      uMidSkyCol: { value: preset.midSky.clone() },
      uHorizonCol: { value: preset.horizon.clone() },
      uAntiSolarCol: { value: preset.antiSolar.clone() },
      uMieTint: { value: preset.mieTint.clone() },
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
    this.skyMesh.userData.skipWireframe = true;
    scene.add(this.skyMesh);

    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();
    this.pmremScene = new THREE.Scene();
    this.pmremUniforms = {
      uSunDir: { value: this.sunDir.clone() },
      uAltitude: { value: 0.0 },
      uTime: { value: 0.0 },
      uIsPmrem: { value: 1.0 },
      uZenithCol: { value: preset.zenith.clone() },
      uMidSkyCol: { value: preset.midSky.clone() },
      uHorizonCol: { value: preset.horizon.clone() },
      uAntiSolarCol: { value: preset.antiSolar.clone() },
      uMieTint: { value: preset.mieTint.clone() },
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

    this.bakeEnvironment(0.0, 0.0);
  }

  setAtmosphere(preset, altitudeNorm = 0.0, time = 0.0) {
    if (!preset) return;
    for (const u of [this.skyUniforms, this.pmremUniforms]) {
      u.uZenithCol.value.copy(preset.zenith);
      u.uMidSkyCol.value.copy(preset.midSky);
      u.uHorizonCol.value.copy(preset.horizon);
      u.uAntiSolarCol.value.copy(preset.antiSolar);
      u.uMieTint.value.copy(preset.mieTint);
      u.uSunDir.value.copy(preset.sunDir);
    }
    this.sunDir.copy(preset.sunDir);
    this.bakeEnvironment(altitudeNorm, time);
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
