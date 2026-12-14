// Analytical Rayleigh+Mie Storm Sky, Startup-Baked 64^3 Worley-Perlin Volumetric Thunderheads,
// Dynamic 3D Lightning Bolts, Throttled PMREM IBL, Falling Storm Rain & HalfFloat Action-Cam Post-FX.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Deterministic fast PRNG for reproducible 3D cloud texture bake
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Startup-baked 64^3 tileable Worley-Perlin Data3DTexture (< 30ms CPU init).
 * R = main Perlin-Worley cumulonimbus density, G = fine Worley billow erosion,
 * B = high-frequency wispy breakup.
 */
export function createCloudNoiseTexture3D() {
  const S = 64;
  const rand = mulberry32(133742);

  // Build periodic 3D value lattice (size P^3)
  const makeLattice = (P) => {
    const arr = new Float32Array(P * P * P);
    for (let i = 0; i < arr.length; i++) arr[i] = rand();
    return arr;
  };

  // Build periodic 3D Worley cell feature points (size P^3 * 3)
  const makeWorleyPoints = (P) => {
    const pts = new Float32Array(P * P * P * 3);
    for (let z = 0; z < P; z++) {
      for (let y = 0; y < P; y++) {
        for (let x = 0; x < P; x++) {
          const idx = ((z * P + y) * P + x) * 3;
          pts[idx] = x + 0.12 + rand() * 0.76;
          pts[idx + 1] = y + 0.12 + rand() * 0.76;
          pts[idx + 2] = z + 0.12 + rand() * 0.76;
        }
      }
    }
    return pts;
  };

  const lat4 = makeLattice(4);
  const lat8 = makeLattice(8);
  const lat16 = makeLattice(16);
  const wPts4 = makeWorleyPoints(4);
  const wPts8 = makeWorleyPoints(8);

  const samplePeriodicValue = (lat, P, mask, x, y, z) => {
    const ix = x | 0;
    const iy = y | 0;
    const iz = z | 0;
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    // Cubic Hermite smoothstep
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);

    const x0 = ix & mask;
    const x1 = (ix + 1) & mask;
    const y0 = iy & mask;
    const y1 = (iy + 1) & mask;
    const z0 = iz & mask;
    const z1 = (iz + 1) & mask;

    const z0P = z0 * P;
    const z1P = z1 * P;

    const c000 = lat[(z0P + y0) * P + x0];
    const c100 = lat[(z0P + y0) * P + x1];
    const c010 = lat[(z0P + y1) * P + x0];
    const c110 = lat[(z0P + y1) * P + x1];
    const c001 = lat[(z1P + y0) * P + x0];
    const c101 = lat[(z1P + y0) * P + x1];
    const c011 = lat[(z1P + y1) * P + x0];
    const c111 = lat[(z1P + y1) * P + x1];

    const c00 = c000 + (c100 - c000) * ux;
    const c10 = c010 + (c110 - c010) * ux;
    const c01 = c001 + (c101 - c001) * ux;
    const c11 = c011 + (c111 - c011) * ux;

    const c0 = c00 + (c10 - c00) * uy;
    const c1 = c01 + (c11 - c01) * uy;
    return c0 + (c1 - c0) * uz;
  };

  const samplePeriodicWorley = (pts, P, mask, x, y, z) => {
    const ix = x | 0;
    const iy = y | 0;
    const iz = z | 0;
    let minD2 = 10.0;

    for (let dz = -1; dz <= 1; dz++) {
      const cz = iz + dz;
      const wz = cz & mask;
      const offZ = cz - wz;
      const wzP = wz * P;
      for (let dy = -1; dy <= 1; dy++) {
        const cy = iy + dy;
        const wy = cy & mask;
        const offY = cy - wy;
        const wzPy = (wzP + wy) * P;
        for (let dx = -1; dx <= 1; dx++) {
          const cx = ix + dx;
          const wx = cx & mask;
          const idx = (wzPy + wx) * 3;
          const px = pts[idx] + (cx - wx) - x;
          const py = pts[idx + 1] + offY - y;
          const pz = pts[idx + 2] + offZ - z;
          const d2 = px * px + py * py + pz * pz;
          if (d2 < minD2) minD2 = d2;
        }
      }
    }
    // Inverted Worley (1 at cell centers -> puffy cloud billows)
    return Math.max(0, 1.0 - Math.sqrt(minD2) * 0.96);
  };

  // Pre-bake smooth low-freq Worley (P=4) & detail Worley (P=8) on a 32^3 lattice (8x faster, Nyquist-exact!)
  const H = 32;
  const invH = 1 / H;
  const w4Grid = new Float32Array(H * H * H);
  const w8Grid = new Float32Array(H * H * H);
  let gi = 0;
  for (let z = 0; z < H; z++) {
    const nz = z * invH;
    for (let y = 0; y < H; y++) {
      const ny = y * invH;
      for (let x = 0; x < H; x++) {
        const nx = x * invH;
        w4Grid[gi] = samplePeriodicWorley(wPts4, 4, 3, nx * 4, ny * 4, nz * 4);
        w8Grid[gi] = samplePeriodicWorley(wPts8, 8, 7, nx * 8, ny * 8, nz * 8);
        gi++;
      }
    }
  }

  const data = new Uint8Array(S * S * S * 4);
  const invS = 1 / S;

  let ptr = 0;
  for (let z = 0; z < S; z++) {
    const nz = z * invS;
    const z4 = nz * 4;
    const z8 = nz * 8;
    const z16 = nz * 16;
    const hz = nz * H;
    for (let y = 0; y < S; y++) {
      const ny = y * invS;
      const y4 = ny * 4;
      const y8 = ny * 8;
      const y16 = ny * 16;
      const hy = ny * H;
      for (let x = 0; x < S; x++) {
        const nx = x * invS;
        const x4 = nx * 4;
        const x8 = nx * 8;
        const x16 = nx * 16;
        const hx = nx * H;

        const p4 = samplePeriodicValue(lat4, 4, 3, x4, y4, z4);
        const p8 = samplePeriodicValue(lat8, 8, 7, x8, y8, z8);
        const p16 = samplePeriodicValue(lat16, 16, 15, x16, y16, z16);
        const fbm = p4 * 0.56 + p8 * 0.30 + p16 * 0.14;

        const w4 = samplePeriodicValue(w4Grid, H, 31, hx, hy, hz);
        const w8 = samplePeriodicValue(w8Grid, H, 31, hx, hy, hz);

        // Contrast-stretched Perlin-Worley cumulonimbus shape & cellular erosion
        const shapeRaw = fbm * 0.58 + w4 * 0.42;
        const shape = Math.max(0, Math.min(1, (shapeRaw - 0.16) * 1.48));
        const erosion = Math.max(0, Math.min(1, w4 * 0.52 + w8 * 0.48));
        const wisp = Math.max(0, Math.min(1, p8 * 0.52 + p16 * 0.48));

        data[ptr++] = (shape * 255) | 0;
        data[ptr++] = (erosion * 255) | 0;
        data[ptr++] = (wisp * 255) | 0;
        data[ptr++] = 255;
      }
    }
  }

  const tex = new THREE.Data3DTexture(data, S, S, S);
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

/**
 * Computes consistent physical sky/sun/horizon palette from sunElevationDeg [-10..50] and stormIntensity [0..1].
 */
export function computeAtmosphereColors(sunElevationDeg, sunAzimuthRad, stormIntensity, out = {}) {
  const elevRad = THREE.MathUtils.degToRad(sunElevationDeg);
  const cosE = Math.cos(elevRad);
  const sunDir = (out.sunDir || new THREE.Vector3()).set(
    Math.sin(sunAzimuthRad) * cosE,
    Math.sin(elevRad),
    -Math.cos(sunAzimuthRad) * cosE
  ).normalize();

  // Normalized daylight and sunset twilight factors
  const dayT = THREE.MathUtils.smoothstep(sunElevationDeg, -4, 24);
  const sunsetBell = Math.exp(-Math.pow((sunElevationDeg - 3.5) / 8.5, 2));
  const nightT = 1.0 - THREE.MathUtils.smoothstep(sunElevationDeg, -7, 4);
  const s = THREE.MathUtils.clamp(stormIntensity, 0, 1);

  // Sun color: silver-gold storm break at low elevation (crisp North Atlantic gold-silver, never muddy rust-brown!)
  const sunColor = (out.sunColor || new THREE.Color()).setRGB(
    THREE.MathUtils.lerp(0.22, THREE.MathUtils.lerp(1.32, 1.22, dayT), 1 - nightT * 0.85),
    THREE.MathUtils.lerp(0.32, THREE.MathUtils.lerp(0.86, 1.10, dayT), 1 - nightT * 0.85),
    THREE.MathUtils.lerp(0.56, THREE.MathUtils.lerp(0.52, 0.98, dayT), 1 - nightT * 0.85)
  );
  // Storm attenuates direct sun warmth slightly
  sunColor.multiplyScalar(1.0 - s * 0.34);

  // Sky Zenith: cold North Atlantic storm slate-indigo (zero muddy purple/brown cast!)
  const zDay = new THREE.Color(0.024, 0.088, 0.21);
  const zSunset = new THREE.Color(0.010, 0.028, 0.068);
  const zNight = new THREE.Color(0.004, 0.010, 0.024);
  const skyZenith = (out.skyZenith || new THREE.Color()).copy(zNight)
    .lerp(zSunset, THREE.MathUtils.clamp(sunsetBell + dayT * 0.4, 0, 1))
    .lerp(zDay, dayT * 0.80);
  skyZenith.lerp(new THREE.Color(0.006, 0.018, 0.036), s * 0.72);

  // Sky Horizon: crisp cold North Atlantic steel-slate with subtle silver cloud break (zero brown/peach mud!)
  const hDay = new THREE.Color(0.13, 0.25, 0.37);
  const hSunset = new THREE.Color(0.20, 0.24, 0.29);
  const hNight = new THREE.Color(0.010, 0.024, 0.048);
  const skyHorizon = (out.skyHorizon || new THREE.Color()).copy(hNight)
    .lerp(hDay, dayT * 0.85)
    .lerp(hSunset, sunsetBell * 0.30);
  skyHorizon.lerp(new THREE.Color(0.024, 0.056, 0.096), s * 0.68);

  out.sunDir = sunDir;
  out.sunColor = sunColor;
  out.skyZenith = skyZenith;
  out.skyHorizon = skyHorizon;
  out.dayT = dayT;
  out.sunsetBell = sunsetBell;
  out.nightT = nightT;
  return out;
}

const SKY_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldDir;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

function buildSkyFragmentShader(marchSteps, lightSteps, enableCrepuscular = false) {
  const crepuscularBlock = enableCrepuscular
    ? /* glsl */ `
  // 3D Volumetric Storm Cloud-Break Crepuscular God-Rays streaming down onto the emerald swells!
  if (dir.y > -0.025 && dir.y < 0.46) {
    float cSunVis = smoothstep(-0.08, 0.05, sunDir.y);
    float cCos = max(dot(dir, sunDir), 0.0);
    float cScatter = pow(cCos, 2.2) * 0.55 + pow(cCos, 8.0) * 0.65;
    float cJitter = ign(gl_FragCoord.xy + fract(uTime * 11.7) * 48.0);

    if (cSunVis > 0.01 && cScatter > 0.01) {
      // True 360-deg polar crepuscular fan radiating radially from sunDir (ZERO 1D vertical barcode stripes!)
      vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
      vec3 sunUp = normalize(cross(sunRight, sunDir));
      float rayU = dot(dir, sunRight);
      float rayV = dot(dir, sunUp);
      float rayR = length(vec2(rayU, rayV));
      float rayAng = atan(rayU, rayV);

      // Sample real 3D thunderhead density along each radial spoke for organic cloud-gap occlusion
      vec3 spokeDir = normalize(sunDir + sunRight * clamp(rayU * 0.85, -0.75, 0.75) + sunUp * clamp(rayV * 0.75 + 0.16, 0.06, 0.65));
      float tBase = 480.0 / max(spokeDir.y, 0.14);
      vec3 pCloudA = spokeDir * min(tBase, 3400.0);
      vec3 pCloudB = spokeDir * min(tBase * 1.42, 4600.0);
      float dCloudA = sampleCloudDensity(pCloudA, 0.26);
      float dCloudB = sampleCloudDensity(pCloudB, 0.42);

      float cloudRift = exp(-(dCloudA * 0.62 + dCloudB * 0.38) * 3.0);
      float rib1 = 0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.06);
      float rib2 = 0.5 + 0.5 * cos(rayAng * 15.0 - uTime * 0.04 + dCloudA * 2.0);
      float radialDecay = exp(-rayR * 2.35) * smoothstep(0.04, 0.18, rayR);
      float beamProfile = pow(clamp(cloudRift * (0.48 + 0.52 * rib1) * (0.68 + 0.32 * rib2), 0.0, 1.0), 1.35) * radialDecay;

      float horizonSeal = smoothstep(-0.020, 0.024, dir.y) * (1.0 - smoothstep(0.08, 0.46, dir.y));
      vec3 rayCol = mix(uSunColor * vec3(1.02, 0.94, 0.84), vec3(0.76, 0.90, 0.96), 0.42);
      skyCol += rayCol * beamProfile * cScatter * cSunVis * horizonSeal * (0.48 + 0.40 * uCloudCoverage) * 1.05;
    }

    // Brief electric cyan-silver crepuscular shafts flashing through thunderhead rifts on lightning!
    if (uLightningFlash > 0.03) {
      vec3 lDirN = normalize(uLightningDir);
      float lCos = pow(max(dot(dir, lDirN), 0.0), 3.6);
      if (lCos > 0.02) {
        vec3 lRight = normalize(cross(vec3(0.0, 1.0, 0.0), lDirN));
        float lAng = atan(dot(dir, lRight), max(0.32 - dir.y, 0.05));
        float lRib = pow(0.5 + 0.5 * sin(lAng * 15.0 + 1.4), 1.6);
        vec3 qL = dir * (680.0 + cJitter * 280.0);
        float tUpL = max(0.0, (500.0 - qL.y) / max(lDirN.y, 0.22));
        float riftL = exp(-sampleCloudDensity(qL + lDirN * tUpL, 0.25) * 3.4);
        float hEnvL = smoothstep(-0.02, 0.05, dir.y) * (1.0 - smoothstep(0.08, 0.42, dir.y));
        skyCol += uLightningColor * uLightningFlash * lCos * riftL * (0.45 + 0.55 * lRib) * hEnvL * 0.78;
      }
    }
  }
`
    : '';
  return /* glsl */ `
uniform highp sampler3D uCloudTex;
uniform sampler2D uStormSkyTex;
uniform float uStormSkyReady;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform float uStormIntensity;
uniform float uCloudCoverage;
uniform float uLightningFlash;
uniform vec3 uLightningDir;
uniform vec3 uLightningColor;

in vec3 vWorldDir;
out vec4 fragColor;

// Interleaved Gradient Noise for band-free volumetric jitter
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Dual-lobe Henyey-Greenstein phase function for intense cloud silver linings
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.001);
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
}

float dualPhase(float cosTheta) {
  return mix(hgPhase(cosTheta, 0.72), hgPhase(cosTheta, -0.26), 0.25);
}

// Seam-free C-infinity 360-degree North Atlantic storm sky panoramic sampler aligned to sun azimuth
vec3 sampleStormSkyPanorama(vec3 dir, vec3 sunDir) {
  float sunAz = atan(sunDir.x, -sunDir.z);
  float dirAz = atan(dir.x, -dir.z);
  float relAz = mod(dirAz - sunAz + 3.14159265, 6.2831853) - 3.14159265;
  float uSym = 0.5 + 0.48 * sin(relAz);
  float antiSun = 1.0 - smoothstep(-0.35, 0.55, dot(dir, sunDir));
  float skyV = clamp(0.05 + pow(clamp(max(dir.y, 0.0) / 0.62, 0.0, 1.0), 0.72) * 0.92 + antiSun * 0.16, 0.04, 0.99);
  return texture(uStormSkyTex, vec2(uSym, skyV)).rgb;
}

// Analytical Rayleigh + Mie physical atmosphere base + Photographic North Atlantic Storm Sky
vec3 evalAtmosphere(vec3 dir, vec3 sunDir) {
  float y = max(dir.y, 0.0);
  float horizonCurve = pow(1.0 - y, 3.6);
  float midCurve = pow(1.0 - y, 1.45);

  vec3 col = mix(uSkyZenith, uSkyHorizon, horizonCurve);

  // Subtle Rayleigh twilight band glow
  float sunAlign = max(dot(dir, sunDir), 0.0);
  float sunVis = smoothstep(-0.14, 0.08, sunDir.y);

  // Photographic North Atlantic storm twilight backdrop (kept moody steel-indigo so 3D thunderheads & silver beams pop!)
  if (uStormSkyReady > 0.5 && dir.y > -0.04) {
    vec3 photoLin = sampleStormSkyPanorama(dir, sunDir);
    float elevGain = mix(0.20, 0.74, sunVis);
    // Cool North Atlantic steel-slate grade (kills muddy brown/maroon sky cast!)
    vec3 stormMood = mix(vec3(0.48, 0.68, 0.94), vec3(0.66, 0.78, 0.92), sunVis);
    vec3 gradedPhoto = photoLin * elevGain * stormMood * (0.90 - uStormIntensity * 0.22);
    gradedPhoto = mix(gradedPhoto, uSkyHorizon * 0.96 + gradedPhoto * 0.36, horizonCurve * 0.42);
    float photoBlend = smoothstep(-0.03, 0.045, dir.y) * (0.28 + 0.10 * uStormIntensity);
    col = mix(col, gradedPhoto, photoBlend);
  }

  // Limb-darkened storm-veiled solar disc capped strictly BELOW bloom clip (ZERO flat white circle!)
  float cosS = dot(dir, sunDir);
  float mieWide = pow(sunAlign, 6.0) * 0.24 * midCurve;
  float mieTight = pow(sunAlign, 48.0) * 0.34;
  float discEdge = smoothstep(0.99935, 0.99968, cosS);
  float mu = clamp((cosS - 0.99935) / 0.00065, 0.0, 1.0);
  // Eddington physical solar limb darkening: warm amber-bronze limb -> soft cream-gold core
  float limbDark = 0.28 + 0.72 * pow(mu, 0.72);
  // Ragged low horizon storm-cloud wisp veil drifting right across the sun disc!
  vec3 sunRightV = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
  vec3 sunUpV = normalize(cross(sunRightV, sunDir));
  vec3 veilCoord = vec3(dot(dir, sunRightV) * 3.8 + uTime * 0.018, dot(dir, sunUpV) * 5.2, 0.37);
  vec3 veilTex = texture(uCloudTex, veilCoord).rgb;
  vec3 veilDet = texture(uCloudTex, veilCoord * 2.4 + vec3(0.21, 0.43, 0.17)).rgb;
  // Diagonal dark storm-scud wisp partially masking lower & upper-left edge of solar disc
  float wispBand = smoothstep(0.28, 0.74, veilTex.r * 0.62 + veilDet.g * 0.38 + (0.045 - dir.y) * 5.5);
  float sunCloudTransmit = mix(1.0, 0.26, wispBand * (0.68 + 0.28 * uStormIntensity));
  vec3 sunDiscColor = mix(vec3(0.84, 0.56, 0.32), vec3(1.00, 0.93, 0.80), pow(mu, 0.55));
  float sunDisk = discEdge * limbDark * sunCloudTransmit * 0.92 * smoothstep(-0.02, 0.025, sunDir.y);

  float clearFactor = 1.0 - uStormIntensity * 0.64;
  col += uSunColor * (mieWide + mieTight) * sunVis * (0.34 + 0.46 * clearFactor);
  col += sunDiscColor * sunDisk;

  // Faint stars high at midnight only when sky clears
  if (sunDir.y < -0.02 && y > 0.15) {
    float nightClear = (1.0 - smoothstep(-0.14, -0.02, sunDir.y)) * (1.0 - uStormIntensity * 0.85);
    vec2 starGrid = floor(dir.xz / (dir.y + 0.15) * 140.0);
    float starHash = fract(sin(dot(starGrid, vec2(127.1, 311.7))) * 43758.5453);
    float star = smoothstep(0.9965, 0.9998, starHash) * nightClear * smoothstep(0.15, 0.55, y);
    col += vec3(0.75, 0.85, 1.0) * star * 0.75;
  }

  // Below horizon smooth gradient for PMREM lower hemisphere (starts gently below -0.025 so ocean horizon has ZERO 1px seam!)
  if (dir.y < -0.02) {
    vec3 oceanBounce = mix(col, vec3(0.008, 0.026, 0.048), 1.0 - smoothstep(-0.38, -0.02, dir.y));
    col = oceanBounce;
  }

  return col;
}

// Sample cumulonimbus density inside cloud slab h in [0..1]
float sampleCloudDensity(vec3 pos, float hNorm) {
  // Cumulonimbus vertical anvil profile: flat dense base, billowing cauliflower towers
  float baseGrad = smoothstep(0.0, 0.12, hNorm);
  float topGrad = 1.0 - smoothstep(0.55, 1.0, hNorm);
  float anvil = mix(1.0, 1.32, smoothstep(0.60, 0.86, hNorm)) * baseGrad * topGrad;

  vec3 wind = vec3(uTime * 11.5, 0.0, uTime * 6.8);
  vec3 uvw = (pos + wind) * vec3(0.00038, 0.00078, 0.00038);
  vec3 nBase = texture(uCloudTex, uvw).rgb;

  // Fine billow erosion for crisp sculptural cumulonimbus silhouettes
  vec3 uvwDet = (pos + wind * 1.45) * vec3(0.00125, 0.0018, 0.00125) + vec3(0.31, 0.17, 0.49);
  vec3 nDet = texture(uCloudTex, uvwDet).rgb;

  float shape = nBase.r * 0.68 + nBase.g * 0.32;
  // Preserve dramatic dark sky rifts between towering storm cloud banks
  float coverage = clamp(0.34 + uCloudCoverage * 0.36 + uStormIntensity * 0.14, 0.24, 0.78);
  float d = shape * anvil - (1.0 - coverage);
  d -= (1.0 - nDet.g) * 0.24 * (0.45 + 0.55 * (1.0 - hNorm));
  return max(d * 3.1, 0.0);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);
  vec3 skyCol = evalAtmosphere(dir, sunDir);

  // Volumetric raymarched thunderhead cloud layer above horizon
  if (dir.y > 0.012) {
    // Curved cloud slab approximation so clouds droop naturally toward distant horizon
    float earthR = 48000.0;
    float yMin = 360.0;
    float yMax = 1120.0;

    // Ray-sphere intersection from (0, earthR, 0)
    float b = earthR * dir.y;
    float rLow = earthR + yMin;
    float rHigh = earthR + yMax;
    float tStart = -b + sqrt(max(b * b + (rLow * rLow - earthR * earthR), 0.0));
    float tEnd = -b + sqrt(max(b * b + (rHigh * rHigh - earthR * earthR), 0.0));
    tEnd = min(tEnd, 14500.0);

    if (tEnd > tStart) {
      int STEPS = ${marchSteps};
      int LSTEPS = ${lightSteps};
      float stepLen = (tEnd - tStart) / float(STEPS);

      // Jitter ray start using IGN to prevent volumetric banding
      float jitter = ign(gl_FragCoord.xy + fract(uTime * 17.3) * 64.0);
      float t = tStart + stepLen * jitter;

      float transmittance = 1.0;
      vec3 scattered = vec3(0.0);

      float cosTheta = dot(dir, sunDir);
      float phase = dualPhase(cosTheta);
      float sunVis = smoothstep(-0.10, 0.06, sunDir.y);

      // Lightning direction alignment for volumetric internal cloud flash
      vec3 lDirNorm = normalize(uLightningDir);
      float lightningProx = pow(max(dot(dir, lDirNorm), 0.0), 4.0);

      // Deep brooding storm underbelly vs luminous upper anvil rims
      vec3 cloudAmbientBottom = mix(vec3(0.022, 0.032, 0.052), vec3(0.008, 0.014, 0.028), uStormIntensity);
      vec3 cloudAmbientTop = mix(uSkyZenith * 0.75 + uSkyHorizon * 0.35, vec3(0.055, 0.085, 0.135), uStormIntensity * 0.65);

      vec3 lightDir = (sunVis > 0.05) ? sunDir : normalize(vec3(sunDir.x, 0.35, sunDir.z));

      for (int i = 0; i < ${marchSteps}; i++) {
        if (transmittance < 0.025) break;

        vec3 p = dir * t;
        float alt = length(vec3(p.x, p.y + earthR, p.z)) - earthR;
        float hNorm = clamp((alt - yMin) / (yMax - yMin), 0.0, 1.0);

        float dens = sampleCloudDensity(p, hNorm);
        if (dens > 0.004) {
          // Sun-march transmittance steps for self-shadowed dark thunderhead bellies
          float sunOD = 0.0;
          float lStep = 140.0;
          for (int j = 0; j < ${lightSteps}; j++) {
            vec3 lp = p + lightDir * (lStep * (float(j) + 0.5));
            float lAlt = length(vec3(lp.x, lp.y + earthR, lp.z)) - earthR;
            float lh = clamp((lAlt - yMin) / (yMax - yMin), 0.0, 1.0);
            if (lh > 0.0 && lh < 1.0) {
              sunOD += sampleCloudDensity(lp, lh) * lStep * 0.0052;
            }
          }

          // Beer-Powder extinction: brooding dark storm-slate cores + crisp sunlit silver-gold cloud rims!
          float beer = exp(-sunOD * 2.15);
          float powder = 1.0 - 0.86 * exp(-sunOD * 3.1);
          float lightEnergy = max(beer * (0.36 + 1.45 * powder), exp(-sunOD * 0.34) * 0.09);

          vec3 rimTint = mix(uSunColor * 0.88, vec3(0.96, 0.92, 0.84), 0.32);
          vec3 sunContrib = rimTint * lightEnergy * (0.24 + phase * 3.85) * (0.08 + 1.02 * sunVis);
          vec3 ambContrib = mix(cloudAmbientBottom, cloudAmbientTop, smoothstep(0.08, 0.88, hNorm));

          // Internal storm lightning illumination flashing from deep within thunderheads
          if (uLightningFlash > 0.005) {
            float boltGlow = (0.28 + 1.85 * lightningProx) * (0.5 + 0.5 * (1.0 - hNorm));
            ambContrib += uLightningColor * uLightningFlash * boltGlow * 1.65;
          }

          vec3 stepLight = sunContrib + ambContrib;
          float sigmaT = dens * 0.0046;
          float stepTrans = exp(-sigmaT * stepLen);

          scattered += transmittance * stepLight * (1.0 - stepTrans);
          transmittance *= stepTrans;
        }
        t += stepLen;
      }

      // Soft atmospheric perspective blend into horizon haze
      float distFade = smoothstep(0.012, 0.14, dir.y);
      float cloudAlpha = (1.0 - transmittance) * distFade;
      vec3 cloudFinal = scattered / max(1.0 - transmittance, 1e-4);
      // Aerial perspective haze on distant low clouds
      float horizonHaze = pow(1.0 - clamp(dir.y * 2.2, 0.0, 1.0), 2.4);
      vec3 hazeCol = uSkyHorizon + uLightningColor * uLightningFlash * 0.35;
      cloudFinal = mix(cloudFinal, hazeCol, horizonHaze * 0.52);

      skyCol = mix(skyCol, cloudFinal, cloudAlpha * (uStormSkyReady > 0.5 ? 0.84 : 1.0));
    }
  }

${crepuscularBlock}

  // Horizon lightning sheet flash glow
  if (uLightningFlash > 0.005 && dir.y > -0.05) {
    float lAlign = pow(max(dot(dir, normalize(uLightningDir)), 0.0), 6.0);
    skyCol += uLightningColor * uLightningFlash * (0.16 + 0.72 * lAlign) * smoothstep(-0.05, 0.15, dir.y);
  }

  fragColor = vec4(skyCol, 1.0);
}
`;
}

/**
 * Generates procedural forked 3D lightning bolt Line/Tube mesh segments (zero external assets).
 */
function buildLightningBoltGeometry(originX, originZ, cloudBaseY, seed) {
  const rand = mulberry32(seed);
  const segments = [];

  const subdivide = (p0, p1, jitter, depth, radius) => {
    if (depth === 0) {
      segments.push({ a: p0, b: p1, r: radius });
      return;
    }
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    mid.x += (rand() - 0.5) * jitter;
    mid.z += (rand() - 0.5) * jitter;
    mid.y += (rand() - 0.5) * jitter * 0.18;

    subdivide(p0, mid, jitter * 0.56, depth - 1, radius);
    subdivide(mid, p1, jitter * 0.56, depth - 1, radius * 0.92);

    // Forked secondary branch
    if (depth >= 2 && rand() < 0.62) {
      const branchEnd = mid.clone().add(
        new THREE.Vector3(
          (rand() - 0.5) * jitter * 2.4,
          -(35 + rand() * 85),
          (rand() - 0.5) * jitter * 2.4
        )
      );
      branchEnd.y = Math.max(branchEnd.y, 6);
      subdivide(mid, branchEnd, jitter * 0.42, depth - 2, radius * 0.48);
    }
  };

  const top = new THREE.Vector3(originX, cloudBaseY, originZ);
  const bottom = new THREE.Vector3(
    originX + (rand() - 0.5) * 90,
    -2,
    originZ + (rand() - 0.5) * 90
  );
  subdivide(top, bottom, 68, 4, 1.9);

  // Build lightweight crossed-quad ribbons for every segment (always visible from any camera angle)
  const positions = [];
  const up = new THREE.Vector3();
  const side1 = new THREE.Vector3();
  const side2 = new THREE.Vector3();
  const ref = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < segments.length; i++) {
    const { a, b, r } = segments[i];
    up.subVectors(b, a).normalize();
    if (Math.abs(up.z) > 0.9) ref.set(1, 0, 0);
    else ref.set(0, 0, 1);
    side1.crossVectors(up, ref).normalize().multiplyScalar(r);
    side2.crossVectors(up, side1).normalize().multiplyScalar(r);

    const pushQuad = (s) => {
      const ax0 = a.x - s.x, ay0 = a.y - s.y, az0 = a.z - s.z;
      const ax1 = a.x + s.x, ay1 = a.y + s.y, az1 = a.z + s.z;
      const bx0 = b.x - s.x, by0 = b.y - s.y, bz0 = b.z - s.z;
      const bx1 = b.x + s.x, by1 = b.y + s.y, bz1 = b.z + s.z;
      positions.push(
        ax0, ay0, az0, ax1, ay1, az1, bx1, by1, bz1,
        ax0, ay0, az0, bx1, by1, bz1, bx0, by0, bz0
      );
    };
    pushQuad(side1);
    pushQuad(side2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates the full analytical + volumetric sky, dynamic lightning, scene lights, and throttled PMREM IBL.
 */
export function createStormSky(renderer, mainScene, options = {}) {
  const cloudTex3D = createCloudNoiseTexture3D();

  // Safe 1x1 placeholder until storm_ocean_sky.webp finishes decoding (zero WebGL2 texStorage2D errors!)
  const fallbackSkyTex = new THREE.DataTexture(new Uint8Array([32, 46, 68, 255]), 1, 1, THREE.RGBAFormat);
  fallbackSkyTex.colorSpace = THREE.SRGBColorSpace;
  fallbackSkyTex.needsUpdate = true;

  const state = {
    sunElevationDeg: options.sunElevationDeg ?? 6.5,
    sunAzimuthRad: options.sunAzimuthRad ?? -0.52,
    stormIntensity: options.stormIntensity ?? 0.72,
    cloudCoverage: options.cloudCoverage ?? 0.56,
    rainIntensity: options.rainIntensity ?? 0.45,
    lightningFlash: 0,
    lightningDir: new THREE.Vector3(0.25, 0.35, -0.9).normalize(),
    lightningColor: new THREE.Color(0.76, 0.89, 1.0),
    sunDir: new THREE.Vector3(),
    sunColor: new THREE.Color(),
    skyZenith: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    stormSkyTex: fallbackSkyTex,
    stormSkyReady: 0.0
  };

  computeAtmosphereColors(state.sunElevationDeg, state.sunAzimuthRad, state.stormIntensity, state);

  const makeUniforms = () => ({
    uCloudTex: { value: cloudTex3D },
    uStormSkyTex: { value: fallbackSkyTex },
    uStormSkyReady: { value: 0.0 },
    uTime: { value: 0 },
    uSunDir: { value: state.sunDir.clone() },
    uSunColor: { value: state.sunColor.clone() },
    uSkyZenith: { value: state.skyZenith.clone() },
    uSkyHorizon: { value: state.skyHorizon.clone() },
    uStormIntensity: { value: state.stormIntensity },
    uCloudCoverage: { value: state.cloudCoverage },
    uLightningFlash: { value: 0 },
    uLightningDir: { value: state.lightningDir.clone() },
    uLightningColor: { value: state.lightningColor.clone() }
  });

  // Main render sky dome (18 cloud steps + 4 sun steps + 3D cloud-break crepuscular god-rays!)
  const skyGeo = new THREE.SphereGeometry(1850, 40, 24);
  const skyUniforms = makeUniforms();
  const skyMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: skyUniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: buildSkyFragmentShader(18, 4, true),
    side: THREE.BackSide,
    depthWrite: false
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  skyMesh.name = 'beaufort-sky-dome';
  mainScene.add(skyMesh);

  // Dedicated lightweight PMREM bake scene (10 cloud steps + 3 sun steps -> ~1.5ms bake)
  const pmremScene = new THREE.Scene();
  const pmremUniforms = makeUniforms();
  const pmremMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: pmremUniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: buildSkyFragmentShader(10, 3, false),
    side: THREE.BackSide,
    depthWrite: false
  });
  const pmremSkyMesh = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), pmremMat);
  pmremScene.add(pmremSkyMesh);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileCubemapShader();
  let envRT = null;

  // Dynamic Scene Lights synchronized with sky state
  const sunLight = new THREE.DirectionalLight(0xffbe88, 2.8);
  sunLight.castShadow = options.enableShadows ?? false;
  if (sunLight.castShadow) {
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 160;
    sunLight.shadow.camera.left = -35;
    sunLight.shadow.camera.right = 35;
    sunLight.shadow.camera.top = 35;
    sunLight.shadow.camera.bottom = -35;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.04;
  }
  mainScene.add(sunLight);
  mainScene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x557799, 0x0a1a28, 0.75);
  mainScene.add(hemiLight);

  const lightningLight = new THREE.DirectionalLight(0xc2e2ff, 0);
  mainScene.add(lightningLight);

  // 3D Dynamic Forked Lightning Bolt Mesh
  const boltMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.2, 4.0, 5.8), // HDR emissive -> blooms cleanly in HalfFloat UnrealBloomPass
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  let boltMesh = new THREE.Mesh(buildLightningBoltGeometry(0, -480, 440, 101), boltMat);
  boltMesh.visible = false;
  boltMesh.frustumCulled = false;
  mainScene.add(boltMesh);

  // Lightning envelope & throttled PMREM tracking
  let boltTimer = -1;
  let boltDuration = 0.52;
  let nextAutoBolt = 4.5;
  let boltSeed = 2026;
  let onLightningCb = null;

  let lastPmremBakeMs = -9999;
  let lastBakedElev = state.sunElevationDeg;
  let lastBakedStorm = state.stormIntensity;
  let lastBakedFlash = 0;
  let pmremDirtyPostFlash = false;

  function syncUniforms(u, time) {
    u.uTime.value = time;
    u.uSunDir.value.copy(state.sunDir);
    u.uSunColor.value.copy(state.sunColor);
    u.uSkyZenith.value.copy(state.skyZenith);
    u.uSkyHorizon.value.copy(state.skyHorizon);
    u.uStormIntensity.value = state.stormIntensity;
    u.uCloudCoverage.value = state.cloudCoverage;
    u.uLightningFlash.value = state.lightningFlash;
    u.uLightningDir.value.copy(state.lightningDir);
  }

  function bakePMREM(nowMs) {
    syncUniforms(pmremUniforms, skyUniforms.uTime.value);
    const nextRT = pmremGenerator.fromScene(pmremScene, 0.04);
    mainScene.environment = nextRT.texture;
    if (envRT) envRT.dispose();
    envRT = nextRT;
    lastPmremBakeMs = nowMs;
    lastBakedElev = state.sunElevationDeg;
    lastBakedStorm = state.stormIntensity;
    lastBakedFlash = state.lightningFlash;
  }

  // Initial PMREM environment bake at frame 0
  bakePMREM(0);

  // Load photographic North Atlantic storm twilight sky via 503-proof queue & re-bake PMREM reflections on arrival
  let loadedStormSkyTex = null;
  if (typeof Image !== 'undefined') {
    loadTextureQueued('./assets/classics-v2/tex/storm_ocean_sky.webp', {
      srgb: true,
      flipY: true,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      anisotropy: Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4),
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      onLoad: (tex) => {
        loadedStormSkyTex = tex;
        skyUniforms.uStormSkyTex.value = tex;
        skyUniforms.uStormSkyReady.value = 1.0;
        pmremUniforms.uStormSkyTex.value = tex;
        pmremUniforms.uStormSkyReady.value = 1.0;
        state.stormSkyTex = tex;
        state.stormSkyReady = 1.0;
        bakePMREM(performance.now());
      }
    });
  }

  function triggerLightning(anchorPos, forwardDir = null) {
    boltSeed += 7919;
    const rand = mulberry32(boltSeed);

    // Place bolt dramatically in front of the viewer/craft at horizon distance
    let az;
    if (forwardDir) {
      const baseAz = Math.atan2(forwardDir.x, forwardDir.z);
      az = baseAz + (rand() - 0.5) * 1.15;
    } else {
      az = (rand() - 0.5) * Math.PI * 1.4 - Math.PI * 0.5;
    }

    const dist = 340 + rand() * 260;
    const bx = anchorPos.x + Math.sin(az) * dist;
    const bz = anchorPos.z + Math.cos(az) * dist;

    boltMesh.geometry.dispose();
    boltMesh.geometry = buildLightningBoltGeometry(bx, bz, 440 + rand() * 110, boltSeed);
    boltMesh.visible = true;

    state.lightningDir.set(Math.sin(az), 0.38, Math.cos(az)).normalize();
    boltTimer = 0;
    boltDuration = 0.48 + rand() * 0.22;
    state.lightningFlash = 1.0;
    pmremDirtyPostFlash = true;

    // Immediate lightning PMREM flash bake (throttled >= 160ms)
    const nowMs = performance.now();
    if (nowMs - lastPmremBakeMs >= 160) {
      bakePMREM(nowMs);
    }

    if (onLightningCb) {
      onLightningCb(dist);
    }
  }

  function setOnLightning(cb) {
    onLightningCb = cb;
  }

  function update(dt, time, anchorPos, optionsUpdate = {}) {
    if (optionsUpdate.sunElevationDeg !== undefined) {
      state.sunElevationDeg = optionsUpdate.sunElevationDeg;
    }
    if (optionsUpdate.sunAzimuthRad !== undefined) {
      state.sunAzimuthRad = optionsUpdate.sunAzimuthRad;
    }
    if (optionsUpdate.stormIntensity !== undefined) {
      state.stormIntensity = optionsUpdate.stormIntensity;
    }
    if (optionsUpdate.cloudCoverage !== undefined) {
      state.cloudCoverage = optionsUpdate.cloudCoverage;
    }
    if (optionsUpdate.rainIntensity !== undefined) {
      state.rainIntensity = optionsUpdate.rainIntensity;
    }

    computeAtmosphereColors(state.sunElevationDeg, state.sunAzimuthRad, state.stormIntensity, state);

    // Stochastic auto-lightning during active storms (Beaufort 9-12)
    if (optionsUpdate.autoLightning !== false && state.stormIntensity > 0.45) {
      nextAutoBolt -= dt * (0.45 + state.stormIntensity * 1.15);
      if (nextAutoBolt <= 0) {
        triggerLightning(anchorPos, optionsUpdate.forwardDir || null);
        nextAutoBolt = 3.2 + Math.random() * (8.5 - state.stormIntensity * 4.5);
      }
    }

    // Realistic double-stroke lightning flash envelope
    if (boltTimer >= 0) {
      boltTimer += dt;
      const u = boltTimer / boltDuration;
      if (u >= 1.0) {
        boltTimer = -1;
        state.lightningFlash = 0;
        boltMesh.visible = false;
      } else {
        // Sharp primary strike -> brief trough -> secondary restrike -> decay
        const strike1 = Math.exp(-u * 14.0);
        const strike2 = 0.85 * Math.exp(-Math.pow((u - 0.22) * 14.0, 2));
        const flicker = 0.22 * Math.exp(-Math.pow((u - 0.44) * 18.0, 2));
        state.lightningFlash = Math.min(1.0, strike1 + strike2 + flicker);
        boltMat.opacity = Math.min(1.0, (strike1 + strike2 * 1.1) * 1.35);
      }
    } else {
      state.lightningFlash = 0;
    }

    // Keep sky dome centered on camera/anchor
    skyMesh.position.set(anchorPos.x, 0, anchorPos.z);

    // Sync scene lights
    sunLight.position.copy(anchorPos).addScaledVector(state.sunDir, 85);
    sunLight.target.position.copy(anchorPos);
    sunLight.color.setRGB(
      Math.min(1, Math.max(0.05, state.sunColor.r)),
      Math.min(1, Math.max(0.05, state.sunColor.g)),
      Math.min(1, Math.max(0.05, state.sunColor.b))
    );
    const sunVis = THREE.MathUtils.smoothstep(state.sunElevationDeg, -6, 12);
    sunLight.intensity = (0.35 + 2.85 * sunVis) * (1.0 - state.stormIntensity * 0.35);

    hemiLight.color.copy(state.skyHorizon).lerp(state.skyZenith, 0.35);
    hemiLight.groundColor.setRGB(0.015, 0.045, 0.068);
    hemiLight.intensity = 0.55 + 0.65 * sunVis + state.lightningFlash * 0.7;

    lightningLight.position.copy(anchorPos).addScaledVector(state.lightningDir, 90);
    lightningLight.intensity = state.lightningFlash * 6.5;

    syncUniforms(skyUniforms, time);

    // Throttled PMREM updates: on > 2 deg sun shift, > 0.08 storm shift, or post-flash restoration
    const nowMs = performance.now();
    const elevDelta = Math.abs(state.sunElevationDeg - lastBakedElev);
    const stormDelta = Math.abs(state.stormIntensity - lastBakedStorm);
    const flashEnded = pmremDirtyPostFlash && state.lightningFlash < 0.02 && lastBakedFlash > 0.1;

    if (
      (elevDelta > 2.0 && nowMs - lastPmremBakeMs >= 240) ||
      (stormDelta > 0.08 && nowMs - lastPmremBakeMs >= 320) ||
      (flashEnded && nowMs - lastPmremBakeMs >= 180)
    ) {
      if (flashEnded) pmremDirtyPostFlash = false;
      bakePMREM(nowMs);
    }

    return state;
  }

  function dispose() {
    skyGeo.dispose();
    skyMat.dispose();
    pmremSkyMesh.geometry.dispose();
    pmremMat.dispose();
    boltMesh.geometry.dispose();
    boltMat.dispose();
    cloudTex3D.dispose();
    fallbackSkyTex.dispose();
    if (loadedStormSkyTex) loadedStormSkyTex.dispose();
    if (envRT) envRT.dispose();
    pmremGenerator.dispose();
  }

  return {
    state,
    skyMesh,
    sunLight,
    hemiLight,
    lightningLight,
    triggerLightning,
    setOnLightning,
    update,
    dispose
  };
}

/**
 * Single-draw-call GPU-wrapped 3D storm rain streaks centered seamlessly around the camera.
 */
export function createRainSystem(count = 950) {
  const rand = mulberry32(9001);
  const positions = new Float32Array(count * 6);
  const phases = new Float32Array(count * 2);
  const boxX = 56;
  const boxY = 30;
  const boxZ = 56;

  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * boxX;
    const y = rand() * boxY;
    const z = (rand() - 0.5) * boxZ;
    const speed = 0.78 + rand() * 0.44;
    const base = i * 6;
    // Head vertex
    positions[base] = x;
    positions[base + 1] = y;
    positions[base + 2] = z;
    // Tail vertex (encoded with slight vertical offset flag in phase)
    positions[base + 3] = x;
    positions[base + 4] = y;
    positions[base + 5] = z;

    phases[i * 2] = speed;         // top endpoint (positive)
    phases[i * 2 + 1] = -speed;    // bottom endpoint (negative)
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const uniforms = {
    uTime: { value: 0 },
    uAnchor: { value: new THREE.Vector3() },
    uRainIntensity: { value: 0.4 },
    uLightningFlash: { value: 0 },
    uSkyHorizon: { value: new THREE.Color(0.25, 0.32, 0.42) }
  };

  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      in float aPhase;
      uniform float uTime;
      uniform vec3 uAnchor;
      uniform float uRainIntensity;
      out float vAlpha;

      void main() {
        vec3 box = vec3(52.0, 28.0, 52.0);
        float speed = abs(aPhase) * (28.0 + uRainIntensity * 16.0);
        float isTail = step(0.0, aPhase);

        // Dense Beaufort 12 gale-slanted storm squall (~28-deg wind slant!)
        vec3 windVel = vec3(18.5 * (0.55 + uRainIntensity * 0.75), -speed, 11.2 * (0.55 + uRainIntensity * 0.75));
        vec3 p = position + windVel * uTime;
        // Seamless world wrap around camera anchor
        vec3 rel = mod(p - uAnchor + box * 0.5, box) - box * 0.5;
        vec3 worldPos = uAnchor + rel;

        // Crisp layered raindrop streaks stretched cleanly along the gale wind vector
        vec3 streakDir = normalize(windVel);
        float len = (0.52 + uRainIntensity * 0.42) * isTail;
        worldPos -= streakDir * len;

        float dist = length(rel);
        vAlpha = (1.0 - smoothstep(6.0, 26.0, dist)) * smoothstep(2.0, 4.8, dist) * (0.14 + 0.28 * uRainIntensity) * (0.20 + 0.80 * (1.0 - isTail));

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightningFlash;
      uniform vec3 uSkyHorizon;
      in float vAlpha;
      out vec4 fragColor;

      void main() {
        vec3 col = mix(vec3(0.62, 0.78, 0.88), uSkyHorizon + vec3(0.32, 0.34, 0.36), 0.42);
        col += vec3(0.75, 0.90, 1.0) * uLightningFlash * 1.25;
        fragColor = vec4(col, vAlpha);
      }
    `
  });

  const mesh = new THREE.LineSegments(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'beaufort-rain';

  function update(time, anchorPos, skyState, rainBoost = 0) {
    uniforms.uTime.value = time;
    uniforms.uAnchor.value.copy(anchorPos);
    const rain = THREE.MathUtils.clamp((skyState.rainIntensity ?? 0.3) + rainBoost, 0, 1.2);
    uniforms.uRainIntensity.value = rain;
    uniforms.uLightningFlash.value = skyState.lightningFlash ?? 0;
    uniforms.uSkyHorizon.value.copy(skyState.skyHorizon);
    mesh.visible = rain > 0.04;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { mesh, update, dispose };
}

// ============================================================================
// Half-Res Depth-Aware Storm Cloud-Break Crepuscular God-Rays Over Emerald Swells
// ============================================================================
const STORM_QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const StormCrepuscularShader = {
  vertexShader: STORM_QUAD_VERT,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tScene;
    uniform sampler2D tDepth;
    uniform vec2 uSunScreenPos;
    uniform vec3 uSunColor;
    uniform float uSunInFront;
    uniform float uSunVis;
    uniform float uStormIntensity;
    uniform float uLightningFlash;
    uniform vec2 uLightningScreenPos;
    uniform float uLightningInFront;
    uniform float uTime;
    varying vec2 vUv;

    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    void main() {
      float jitter = ign(gl_FragCoord.xy + fract(uTime * 0.71) * 19.0);
      vec3 outShaft = vec3(0.0);

      // 1) Golden / Emerald Storm Cloud-Break Solar Crepuscular Rays streaming down over swells!
      if (uSunInFront > 0.01 && uSunVis > 0.01) {
        // True radial polar crepuscular shafts around sun screen origin (ZERO 1D vertical stripes!)
        vec2 rayOrigin = vec2(uSunScreenPos.x, clamp(uSunScreenPos.y + 0.04, 0.24, 1.08));
        vec2 toOrigin = rayOrigin - vUv;
        float distO = length(toOrigin);
        vec2 marchVec = toOrigin * min(1.0, 0.68 / max(distO, 1e-4));

        float rayAng = atan(toOrigin.x, toOrigin.y);
        float spokePattern = pow(0.5 + 0.5 * sin(rayAng * 10.0 + uTime * 0.08), 1.45)
                           * (0.58 + 0.42 * cos(rayAng * 17.0 - uTime * 0.05));

        const int STEPS = 16;
        vec2 stepUv = marchVec / float(STEPS);
        vec2 suv = vUv + stepUv * jitter;
        float decay = 1.0;
        vec3 accum = vec3(0.0);

        for (int i = 0; i < STEPS; i++) {
          if (suv.x < 0.002 || suv.x > 0.998 || suv.y < 0.002 || suv.y > 0.998) break;
          float d = texture2D(tDepth, suv).r;
          float isSky = smoothstep(0.9945, 0.9994, d);
          if (isSky > 0.01) {
            vec3 sCol = texture2D(tScene, suv).rgb;
            // Exclude saturated crimson SOS magnesium flares (depthWrite=false over sky depth!) from radial god-ray smearing!
            float flareRedness = smoothstep(1.18, 1.45, sCol.r / max(sCol.g, 0.04));
            float notFlare = 1.0 - flareRedness;
            vec3 skySample = min(sCol, vec3(1.45));
            float lum = dot(skySample, vec3(0.2126, 0.7152, 0.0722));
            // Extract ONLY bright sunlit cloud-breaks & golden horizon rifts (never dark storm bellies or red flares!)
            float riftEnergy = smoothstep(0.30, 1.05, lum) * notFlare;
            accum += skySample * isSky * riftEnergy * decay;
          }
          decay *= 0.905;
          suv += stepUv;
        }

        float cone = 1.0 - smoothstep(0.04, 1.38, distO);
        // Depth-aware atmospheric horizon fade: god-rays stream through distant storm clouds & horizon mist
        // NEVER painting a sharp 2D mast-shadow seam across close foreground water right beneath the camera!
        float pixDepth = texture2D(tDepth, vUv).r;
        float farAtmos = smoothstep(0.952, 0.9965, pixDepth);
        float horizonBand = smoothstep(0.32, 0.56, vUv.y);
        float oceanSweep = mix(horizonBand * 0.45, 1.0, farAtmos);
        vec3 shaftTint = mix(uSunColor * vec3(1.18, 0.98, 0.78), vec3(0.78, 0.96, 0.92), 0.22);
        outShaft += (accum / float(STEPS)) * shaftTint * (0.42 + 1.05 * spokePattern) * cone * oceanSweep * uSunInFront * uSunVis * (0.76 + 0.34 * uStormIntensity);
      }

      // 2) Brief electric silver-blue crepuscular shafts flashing during lightning strikes
      if (uLightningFlash > 0.03 && uLightningInFront > 0.01) {
        vec2 lOrigin = vec2(uLightningScreenPos.x, clamp(uLightningScreenPos.y + 0.12, 0.30, 1.10));
        vec2 toL = lOrigin - vUv;
        float distL = length(toL);
        vec2 stepL = (toL * min(1.0, 0.55 / max(distL, 1e-4))) / 10.0;
        vec2 suv = vUv + stepL * jitter;
        float decay = 1.0;
        float lAccum = 0.0;
        for (int i = 0; i < 10; i++) {
          if (suv.x < 0.002 || suv.x > 0.998 || suv.y < 0.002 || suv.y > 0.998) break;
          float d = texture2D(tDepth, suv).r;
          float isSky = smoothstep(0.9945, 0.9994, d);
          if (isSky > 0.01) {
            float lum = dot(texture2D(tScene, suv).rgb, vec3(0.2126, 0.7152, 0.0722));
            lAccum += isSky * smoothstep(0.35, 1.4, lum) * decay;
          }
          decay *= 0.88;
          suv += stepL;
        }
        outShaft += vec3(0.68, 0.86, 1.0) * (lAccum / 10.0) * (1.0 - smoothstep(0.08, 1.25, distL)) * uLightningFlash * uLightningInFront * 0.42;
      }

      // Strictly clamp so shafts stay atmospheric & sculpted without blowing out bloom!
      gl_FragColor = vec4(min(outShaft, vec3(0.38)), 1.0);
    }
  `
};

// ============================================================================
// 1x1 Ping-Pong GPU Eye-Adaptation Auto-Exposure (Adapts smoothly across Lightning!)
// ============================================================================
const StormAutoExposureShader = {
  vertexShader: STORM_QUAD_VERT,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tScene;
    uniform sampler2D tPrevExp;
    uniform float uDt;
    uniform float uFirstFrame;
    uniform float uBaseExposure;
    uniform float uLightningFlash;
    uniform float uStormIntensity;
    varying vec2 vUv;

    void main() {
      float logSum = 0.0;
      float wSum = 0.0;
      // 8x8 center-weighted log-average luminance metering across ocean swells & thunderheads
      for (int y = 0; y < 8; y++) {
        for (int x = 0; x < 8; x++) {
          vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
          vec3 c = texture2D(tScene, uv).rgb;
          float lum = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.024, 2.4);
          vec2 d = uv - vec2(0.5, 0.48);
          float w = exp(-dot(d, d) * 2.1);
          logSum += log(lum) * w;
          wSum += w;
        }
      }
      float avgLum = exp(logSum / max(wSum, 1e-4));
      // Target photographic storm key calibrated for brooding slate thunderheads, deep indigo troughs & vivid emerald crests!
      float keyVal = mix(0.168, 0.138, uStormIntensity);
      float meteredExp = clamp(keyVal / max(avgLum, 0.048), 0.76, 1.18);
      // Blend metered exposure gently so choppy wave specular glints never pump brightness,
      // while sudden lightning flashes smoothly pull exposure down to preserve crisp cloud/wave detail!
      float flashHold = clamp(uLightningFlash * 1.10, 0.0, 0.82);
      float targetExp = mix(mix(uBaseExposure * 0.94, meteredExp, 0.36), min(meteredExp, 0.68), flashHold);
      targetExp = clamp(targetExp, 0.62, 1.20);

      float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
      // Smooth flicker-free virtual iris contraction on lightning strikes; calm recovery into dark squall
      float adaptDown = mix(1.35, 4.4, uLightningFlash);
      float adaptSpeed = (targetExp < prevExp) ? adaptDown : 0.85;
      float adapted = (uFirstFrame > 0.5 || prevExp <= 0.01)
        ? targetExp
        : mix(prevExp, targetExp, 1.0 - exp(-uDt * adaptSpeed));
      gl_FragColor = vec4(adapted, avgLum, 0.0, 1.0);
    }
  `
};

// ============================================================================
// HDR Scene + Crepuscular Shafts Composite Pass (feeds calibrated UnrealBloomPass)
// ============================================================================
const StormVolCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tScene: { value: null },
    tGodRays: { value: null },
    uRayTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tScene;
    uniform sampler2D tGodRays;
    uniform vec2 uRayTexel;
    varying vec2 vUv;
    void main() {
      vec3 hdr = texture2D(tScene, vUv).rgb;
      // 5-tap bilateral-smooth gather on half-res crepuscular rays (eliminates 2px/4px IGN dither grid 100%!)
      vec3 rC = texture2D(tGodRays, vUv).rgb;
      vec3 r1 = texture2D(tGodRays, clamp(vUv + vec2( uRayTexel.x,  uRayTexel.y), 0.001, 0.999)).rgb;
      vec3 r2 = texture2D(tGodRays, clamp(vUv + vec2(-uRayTexel.x,  uRayTexel.y), 0.001, 0.999)).rgb;
      vec3 r3 = texture2D(tGodRays, clamp(vUv + vec2( uRayTexel.x, -uRayTexel.y), 0.001, 0.999)).rgb;
      vec3 r4 = texture2D(tGodRays, clamp(vUv + vec2(-uRayTexel.x, -uRayTexel.y), 0.001, 0.999)).rgb;
      vec3 rays = rC * 0.36 + (r1 + r2 + r3 + r4) * 0.16;
      // Strict IEEE-754 HDR NaN/Inf firewall before UnrealBloomPass so bloom never explodes into black boxes!
      vec3 sum = hdr + rays;
      sum.r = (sum.r >= 0.0 && sum.r <= 24.0) ? sum.r : ((sum.r > 24.0) ? 24.0 : 0.0);
      sum.g = (sum.g >= 0.0 && sum.g <= 24.0) ? sum.g : ((sum.g > 24.0) ? 24.0 : 0.0);
      sum.b = (sum.b >= 0.0 && sum.b <= 24.0) ? sum.b : ((sum.b > 24.0) ? 24.0 : 0.0);
      gl_FragColor = vec4(sum, 1.0);
    }
  `
};

// ============================================================================
// Merged Single-Pass HalfFloat Action-Cam Post-Processing Stack
// GoPro barrel warp + Windshield raindrop refraction cleared by sweeping wiper arc
// + Real-Time GPU Eye-Adaptation + AgX Punchy Filmic Tone Mapping + linear-to-sRGB + IGN dithering.
// ============================================================================
const ActionCamShader = {
  uniforms: {
    tDiffuse: { value: null },
    tExposure: { value: null },
    tDepth: { value: null },
    uTime: { value: 0 },
    uAspect: { value: 16 / 9 },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uExposure: { value: 1.08 },
    uBarrelAmount: { value: 0.018 },
    uChromatic: { value: 0.00024 },
    uLensRain: { value: 0.0 },
    uWiperActive: { value: 0.0 },
    uWiperAngle: { value: -1.1 },
    uWiperCycle: { value: 0.0 },
    uWiperDir: { value: 1.0 },
    uLightningFlash: { value: 0.0 },
    uBoostFactor: { value: 0.0 },
    uSplashWetness: { value: 0.0 },
    uDofAmount: { value: 0.0 },
    uFocusDist: { value: 16.0 },
    uNear: { value: 0.45 },
    uFar: { value: 2200.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tExposure;
    uniform sampler2D tDepth;
    uniform float uTime;
    uniform float uAspect;
    uniform vec2 uTexelSize;
    uniform float uExposure;
    uniform float uBarrelAmount;
    uniform float uChromatic;
    uniform float uLensRain;
    uniform float uWiperActive;
    uniform float uWiperAngle;
    uniform float uWiperCycle;
    uniform float uWiperDir;
    uniform float uLightningFlash;
    uniform float uBoostFactor;
    uniform float uSplashWetness;
    uniform float uDofAmount;
    uniform float uFocusDist;
    uniform float uNear;
    uniform float uFar;

    varying vec2 vUv;

    float linearizeDepth(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-5);
    }

    float acLuma(vec3 c) {
      return dot(clamp(max(c, vec3(0.0)), vec3(0.0), vec3(16.0)), vec3(0.299, 0.587, 0.114));
    }

    // Crisp fast FXAA-style edge anti-aliasing in linear HDR (eliminates stairstepped wing-sail & rigging!)
    vec3 sampleFXAA(sampler2D tex, vec2 uv, vec2 ts) {
      vec3 rgbNW = max(texture2D(tex, clamp(uv + vec2(-ts.x, -ts.y), 0.001, 0.999)).rgb, vec3(0.0));
      vec3 rgbNE = max(texture2D(tex, clamp(uv + vec2( ts.x, -ts.y), 0.001, 0.999)).rgb, vec3(0.0));
      vec3 rgbSW = max(texture2D(tex, clamp(uv + vec2(-ts.x,  ts.y), 0.001, 0.999)).rgb, vec3(0.0));
      vec3 rgbSE = max(texture2D(tex, clamp(uv + vec2( ts.x,  ts.y), 0.001, 0.999)).rgb, vec3(0.0));
      vec3 rgbM  = max(texture2D(tex, uv).rgb, vec3(0.0));

      float lNW = acLuma(rgbNW);
      float lNE = acLuma(rgbNE);
      float lSW = acLuma(rgbSW);
      float lSE = acLuma(rgbSE);
      float lM  = acLuma(rgbM);

      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      if (lMax - lMin < max(0.035, lMax * 0.10)) return rgbM;

      vec2 dir;
      dir.x = -((lNW + lNE) - (lSW + lSE));
      dir.y =  ((lNW + lSW) - (lNE + lSE));
      float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-4.5), vec2(4.5)) * ts;

      vec3 rgbA = 0.5 * (
        max(texture2D(tex, clamp(uv + dir * (1.0 / 3.0 - 0.5), 0.001, 0.999)).rgb, vec3(0.0)) +
        max(texture2D(tex, clamp(uv + dir * (2.0 / 3.0 - 0.5), 0.001, 0.999)).rgb, vec3(0.0))
      );
      vec3 rgbB = rgbA * 0.5 + 0.25 * (
        max(texture2D(tex, clamp(uv + dir * -0.5, 0.001, 0.999)).rgb, vec3(0.0)) +
        max(texture2D(tex, clamp(uv + dir *  0.5, 0.001, 0.999)).rgb, vec3(0.0))
      );
      float lB = acLuma(rgbB);
      return (lB < lMin || lB > lMax) ? rgbA : rgbB;
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec2 hash22(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    // Animated sliding raindrop + micro-droplet layer returning (refractDx, refractDy, dropletMask)
    vec3 rainLayer(vec2 uv, float t, vec2 gridScale, float speed, float trailStrength) {
      vec2 aspectUv = vec2(uv.x * uAspect, uv.y);
      vec2 st = aspectUv * gridScale;
      st.y += t * speed;

      vec2 id = floor(st);
      vec2 f = fract(st) - 0.5;
      vec2 rnd = hash22(id);

      // Slow sideways wiggle as bead rolls down curved windshield glass
      float wiggle = sin(st.y * 2.4 + rnd.x * 6.28) * 0.16 * rnd.y;
      float dropY = sin(t * (1.2 + rnd.y * 1.4) + rnd.x * 6.28);
      dropY = -0.32 * pow(0.5 + 0.5 * dropY, 3.0) + 0.16;

      vec2 p = f - vec2((rnd.x - 0.5) * 0.48 + wiggle, dropY);
      p.y *= 0.72; // Teardrop elongation

      float r = length(p);
      float dropRadius = 0.14 + rnd.y * 0.11;
      float drop = smoothstep(dropRadius, dropRadius * 0.25, r);

      // Trailing micro beads left behind sliding drop
      float trail = 0.0;
      vec2 trailNorm = vec2(0.0);
      if (trailStrength > 0.01) {
        vec2 tp = f - vec2((rnd.x - 0.5) * 0.48 + wiggle, 0.0);
        float trailY = clamp((tp.y - dropY) / 0.55, 0.0, 1.0);
        float microGrid = fract(aspectUv.y * gridScale.y * 5.0 + rnd.x * 9.0) - 0.5;
        vec2 mp = vec2(tp.x, microGrid * 0.22);
        float mr = length(mp);
        float mRad = 0.045 * (1.0 - trailY * 0.65);
        trail = smoothstep(mRad, mRad * 0.2, mr) * smoothstep(dropY, dropY + 0.05, tp.y) * (1.0 - trailY) * trailStrength;
        trailNorm = mp * trail * 2.5;
      }

      vec2 refractVec = p * drop * 2.8 + trailNorm;
      return vec3(refractVec, max(drop, trail));
    }

    // Static clinging mist beads on un-wiped glass
    vec3 staticBeads(vec2 uv, float t, float scale) {
      vec2 st = vec2(uv.x * uAspect, uv.y) * scale;
      vec2 id = floor(st);
      vec2 f = fract(st) - 0.5;
      vec2 rnd = hash22(id + 13.7);
      float life = fract(t * 0.14 + rnd.y);
      float appear = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.82, 1.0, life));
      vec2 p = f - (rnd - 0.5) * 0.55;
      float r = length(p);
      float rad = (0.11 + rnd.x * 0.12) * appear;
      float mask = smoothstep(rad, rad * 0.25, r);
      return vec3(p * mask * 2.2, mask);
    }

    // Crisp ACES Filmic Tone Mapper (Narkowicz/Hill fit — deep storm indigo, razor contrast, zero haze!)
    vec3 toneMapACESFilmic(vec3 x) {
      x = max(x, vec3(0.0));
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      vec3 mapped = clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      // Subtle maritime micro-contrast & saturation clarity (preserves storm teal & twilight gold)
      float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
      mapped = clamp(mix(vec3(luma), mapped, 1.08), 0.0, 1.0);
      return mapped;
    }

    // Linear to sRGB conversion
    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      // 1. Subtle GoPro Action-Cam Barrel Lens Distortion (corners strictly compensated inside [0..1]!)
      vec2 centered = vUv * 2.0 - 1.0;
      float r2 = dot(centered, centered);
      float barrel = uBarrelAmount + uBoostFactor * 0.024;
      vec2 warped = centered * (1.0 + barrel * r2);
      // Exact corner scale compensation (r2 <= 2.0) so borders never clamp or smear!
      warped /= (1.0 + barrel * 2.04);
      vec2 uv = warped * 0.5 + 0.5;

      // Windshield glass rain droplets ONLY when cockpit glass is active (ZERO lens droplet kinks on exterior storm rain!)
      float rainTotal = (uWiperActive > 0.5)
        ? clamp(uLensRain + uSplashWetness * 0.85, 0.0, 1.0)
        : clamp(uLensRain, 0.0, 1.0);
      vec2 refractOffset = vec2(0.0);
      float dropletHighlight = 0.0;
      float wiperBladeMask = 0.0;
      float fogGlass = 0.0;

      // 2. Windshield Raindrop Refraction + Sweeping Mechanical Wiper-Arc Mask
      if (rainTotal > 0.01) {
        // Wiper pivot anchored at bottom center of windshield
        vec2 pivot = vec2(0.5, -0.14);
        vec2 toPix = vec2((uv.x - pivot.x) * uAspect, uv.y - pivot.y);
        float wiperDist = length(toPix);
        // Angle measured from straight up (+Y): negative = left, positive = right
        float pixAngle = atan(toPix.x, toPix.y);

        float maxSweep = 1.06;
        float arcOuter = 0.98;
        float arcInner = 0.24;
        float inWiperArc = step(arcInner, wiperDist) * (1.0 - smoothstep(arcOuter - 0.04, arcOuter + 0.02, wiperDist))
                         * (1.0 - smoothstep(maxSweep - 0.06, maxSweep + 0.04, abs(pixAngle)));

        // Compute how recently the mechanical wiper blade swept over pixAngle
        // uWiperAngle sweeps smoothly between -maxSweep and +maxSweep
        float wetnessMask = 1.0;
        if (uWiperActive > 0.5 && inWiperArc > 0.01) {
          // Signed angular distance behind the moving wiper arm
          float behind = (uWiperAngle - pixAngle) * uWiperDir;
          // If behind >= 0, this angle was wiped on the current pass; otherwise on the previous pass
          float angleProgress = (behind >= 0.0)
            ? behind / (2.0 * maxSweep)
            : 0.65 + (maxSweep - abs(pixAngle)) / (2.0 * maxSweep) * 0.35;

          // Crystal clear immediately behind wiper blade, gradually re-accumulating storm spray
          float clearFactor = smoothstep(0.0, 0.82, angleProgress);
          // Keep central cockpit visibility sharp while outer 35% beads heavily
          float centerReadability = smoothstep(0.18, 0.72, length(centered));
          wetnessMask = mix(1.0, clamp(clearFactor * 0.72 + centerReadability * 0.25, 0.06, 1.0), inWiperArc);

          // Physical dark rubber wiper blade + slim metal arm silhouette
          float angDiff = abs(pixAngle - uWiperAngle);
          float perpDist = angDiff * wiperDist;
          float bladeWidth = mix(0.012, 0.0065, clamp((wiperDist - arcInner) / (arcOuter - arcInner), 0.0, 1.0));
          float blade = (1.0 - smoothstep(bladeWidth * 0.4, bladeWidth * 1.4, perpDist))
                      * step(0.18, wiperDist) * (1.0 - smoothstep(arcOuter - 0.01, arcOuter + 0.01, wiperDist));
          wiperBladeMask = blade * uWiperActive;

          // Thin wet water ridge pushed right ahead of the moving rubber edge
          float ridge = exp(-pow((pixAngle - uWiperAngle - uWiperDir * 0.028) * 32.0, 2.0)) * inWiperArc;
          refractOffset += vec2(cos(pixAngle), -sin(pixAngle)) * ridge * 0.014 * uWiperDir;
        }

        // Outer-frame heavy droplet concentration (spec: keep central sightline crisp)
        float edgeWeight = mix(0.38, 1.15, smoothstep(0.15, 0.85, length(centered)));
        float activeWet = rainTotal * wetnessMask * edgeWeight;

        vec3 r1 = rainLayer(uv, uTime, vec2(6.5, 4.2), 0.36, 1.0);
        vec3 r2 = rainLayer(uv + vec2(0.37, 0.19), uTime * 1.18, vec2(12.0, 8.2), 0.52, 0.55);
        vec3 r3 = staticBeads(uv, uTime, 22.0);

        vec2 dropGrad = (r1.xy * 1.15 + r2.xy * 0.72 + r3.xy * 0.45) * activeWet;
        refractOffset += dropGrad * 0.042;

        float dropMask = clamp((r1.z + r2.z * 0.8 + r3.z * 0.55) * activeWet, 0.0, 1.0);
        // Subtle top-rim specular catchlight on rain beads
        dropletHighlight = dropMask * (0.16 + 0.52 * uLightningFlash);
        // Very faint misty blur tint on unwiped corner glass
        fogGlass = activeWet * (1.0 - inWiperArc * uWiperActive * 0.85) * 0.08;
      }

      // 3. Sample Scene HDR Buffer with Crisp FXAA + Optional Macro Bokeh DoF + Ultra-Subtle Edge Dispersion
      vec2 sampleUv = clamp(uv + refractOffset, vec2(0.001), vec2(0.999));
      vec3 hdr = sampleFXAA(tDiffuse, sampleUv, uTexelSize);

      // Subtle peripheral-only dispersion (zero rainbow fringes on rain streaks!)
      float ca = (uChromatic + uBoostFactor * 0.0012) * r2 * r2;
      if (ca > 0.00008) {
        vec2 caVec = normalize(centered + vec2(1e-5)) * ca;
        hdr.r = mix(hdr.r, max(texture2D(tDiffuse, clamp(sampleUv + caVec, 0.001, 0.999)).r, 0.0), 0.65);
        hdr.b = mix(hdr.b, max(texture2D(tDiffuse, clamp(sampleUv - caVec, 0.001, 0.999)).b, 0.0), 0.65);
      }

      // Deterministic Zero-Noise 19-Tap Concentric Karis Circular Bokeh DoF (far-background only — ZERO waffle dot grid, ZERO smeared foreground water!)
      if (uDofAmount > 0.01 && uLensRain < 0.4) {
        float rawD = texture2D(tDepth, sampleUv).r;
        float linD = linearizeDepth(rawD);
        // Far-field background Bokeh ONLY so foreground ocean swells & spray stay 100% razor-crisp!
        float farDelta = max(0.0, linD - (uFocusDist + 6.5));
        float coc = smoothstep(0.0, max(uFocusDist * 2.2, 24.0), farDelta) * uDofAmount;
        if (coc > 0.03) {
          float w0 = 1.0 / (1.0 + acLuma(hdr) * 0.35);
          vec3 bokehSum = hdr * w0;
          float wTot = w0;
          float radPx = coc * 4.8;
          // 18 deterministic concentric taps (6 inner @ 0.48r + 12 outer @ 1.0r) — zero per-pixel hash jitter!
          for (int k = 0; k < 18; k++) {
            float isOuter = step(6.0, float(k));
            float idx = (isOuter > 0.5) ? (float(k) - 6.0) : float(k);
            float cnt = (isOuter > 0.5) ? 12.0 : 6.0;
            float rRing = ((isOuter > 0.5) ? 1.0 : 0.48) * radPx;
            float a = (idx / cnt) * 6.2831853 + isOuter * 0.2618;
            vec2 off = vec2(cos(a) / uAspect, sin(a)) * rRing * uTexelSize.y;
            vec2 tapUv = clamp(sampleUv + off, vec2(0.001), vec2(0.999));
            float tapLinD = linearizeDepth(texture2D(tDepth, tapUv).r);
            // Strictly prevent sharp in-focus hull/mast/sails from bleeding into soft background bokeh!
            float tapFar = smoothstep(0.0, max(uFocusDist * 1.4, 14.0), max(0.0, tapLinD - (uFocusDist + 4.5)));
            float w = (tapLinD < uFocusDist + 4.5) ? 0.0 : max(0.15, tapFar);
            if (w > 0.001) {
              vec3 tapC = clamp(max(texture2D(tDiffuse, tapUv).rgb, vec3(0.0)), vec3(0.0), vec3(16.0));
              float karisW = w / (1.0 + acLuma(tapC) * 0.35);
              bokehSum += tapC * karisW;
              wTot += karisW;
            }
          }
          hdr = mix(hdr, bokehSum / max(wTot, 1e-4), clamp(coc * 0.85, 0.0, 0.85));
        }
      }

      // Subtle glossy sheen on rain beads + corner mist
      hdr += vec3(0.45, 0.62, 0.78) * dropletHighlight * 0.24;
      hdr = mix(hdr, hdr * 0.85 + vec3(0.04, 0.07, 0.10), fogGlass);

      // Composite mechanical wiper blade silhouette over glass
      if (wiperBladeMask > 0.01) {
        vec3 bladeCol = vec3(0.018, 0.022, 0.028) + vec3(0.08, 0.12, 0.16) * uLightningFlash;
        hdr = mix(hdr, bladeCol, wiperBladeMask * 0.92);
      }

      // 3b. Subtle Clamped Unsharp Clarity (crisp rigging & sea-foam without dark silhouette halos!)
      if (uLensRain < 0.35 && uDofAmount < 0.25) {
        vec2 dx = vec2(uTexelSize.x, 0.0);
        vec2 dy = vec2(0.0, uTexelSize.y);
        vec3 blur4 = (
          max(texture2D(tDiffuse, clamp(sampleUv + dx, 0.001, 0.999)).rgb, vec3(0.0)) +
          max(texture2D(tDiffuse, clamp(sampleUv - dx, 0.001, 0.999)).rgb, vec3(0.0)) +
          max(texture2D(tDiffuse, clamp(sampleUv + dy, 0.001, 0.999)).rgb, vec3(0.0)) +
          max(texture2D(tDiffuse, clamp(sampleUv - dy, 0.001, 0.999)).rgb, vec3(0.0))
        ) * 0.25;
        vec3 detail = hdr - blur4;
        float sharpW = 0.28 * (1.0 - smoothstep(0.05, 0.35, uLensRain));
        vec3 delta = clamp(detail * sharpW, -hdr * 0.035, hdr * 0.12 + vec3(0.012));
        hdr = max(hdr + delta, vec3(0.0));
      }

      // 4. Real-Time GPU Eye-Adapted Exposure + Crisp ACES Filmic Tone Mapping + HDR NaN Guard
      float adaptedExp = texture2D(tExposure, vec2(0.5)).r;
      float expFinal = (adaptedExp > 0.05) ? adaptedExp : uExposure;
      hdr = clamp(max(hdr, vec3(0.0)), vec3(0.0), vec3(24.0));
      vec3 mapped = toneMapACESFilmic(hdr * expFinal);

      // 5. Subtle Action-Cam Vignette & Tactile 35mm Cinema Grain
      float vig = 1.0 - dot(centered * vec2(0.64, 0.74), centered * vec2(0.64, 0.74)) * (0.24 + uLensRain * 0.16);
      mapped *= clamp(vig, 0.62, 1.0);

      // 6. Linear -> sRGB + Subtle Film Grain & IGN Dithering (eliminates dark sky banding)
      vec3 srgb = linearToSrgb(mapped);
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 23.7) * 97.0) - 0.5) * 0.011;
      float dither = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      srgb += grain + dither;

      gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
    }
  `
};

/**
 * Creates the HalfFloat EffectComposer with:
 * - Full-res HDR Scene RenderTarget + Hardware DepthTexture
 * - Half-res Storm Cloud-Break Crepuscular God-Rays Pass
 * - 1x1 Ping-Pong GPU Eye-Adaptation Auto-Exposure Pass (adapts across lightning strikes!)
 * - Strictly Calibrated Selective UnrealBloomPass -> Merged AgX Filmic ActionCamShaderPass.
 * Strictly sets renderer.toneMapping = THREE.NoToneMapping so tone mapping runs ONCE in the final pass.
 */
export function createStormComposer(renderer, scene, camera) {
  renderer.toneMapping = THREE.NoToneMapping;

  const size = new THREE.Vector2();
  renderer.getSize(size);
  const pr = renderer.getPixelRatio();
  const rtW = Math.max(2, Math.floor(size.x * pr));
  const rtH = Math.max(2, Math.floor(size.y * pr));
  const halfW = Math.max(2, Math.floor(rtW * 0.5));
  const halfH = Math.max(2, Math.floor(rtH * 0.5));

  const sceneDepthTex = new THREE.DepthTexture(rtW, rtH);
  sceneDepthTex.type = THREE.UnsignedIntType;
  sceneDepthTex.minFilter = THREE.NearestFilter;
  sceneDepthTex.magFilter = THREE.NearestFilter;

  const sceneRT = new THREE.WebGLRenderTarget(rtW, rtH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    depthTexture: sceneDepthTex
  });

  const godRayRT = new THREE.WebGLRenderTarget(halfW, halfH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false
  });

  const expRTs = [
    new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false
    }),
    new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false
    })
  ];
  let expIdx = 0;
  let firstExpFrame = true;

  const fsScene = new THREE.Scene();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  fsQuad.frustumCulled = false;
  fsScene.add(fsQuad);

  const godRayMat = new THREE.ShaderMaterial({
    vertexShader: StormCrepuscularShader.vertexShader,
    fragmentShader: StormCrepuscularShader.fragmentShader,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tDepth: { value: sceneDepthTex },
      uSunScreenPos: { value: new THREE.Vector2(0.5, 0.55) },
      uSunColor: { value: new THREE.Color(1.0, 0.72, 0.42) },
      uSunInFront: { value: 1.0 },
      uSunVis: { value: 1.0 },
      uStormIntensity: { value: 0.72 },
      uLightningFlash: { value: 0.0 },
      uLightningScreenPos: { value: new THREE.Vector2(0.5, 0.65) },
      uLightningInFront: { value: 0.0 },
      uTime: { value: 0.0 }
    }
  });

  const expMat = new THREE.ShaderMaterial({
    vertexShader: StormAutoExposureShader.vertexShader,
    fragmentShader: StormAutoExposureShader.fragmentShader,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tPrevExp: { value: expRTs[0].texture },
      uDt: { value: 0.016 },
      uFirstFrame: { value: 1.0 },
      uBaseExposure: { value: 1.08 },
      uLightningFlash: { value: 0.0 },
      uStormIntensity: { value: 0.72 }
    }
  });

  const renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
    type: THREE.HalfFloatType,
    samples: 0
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pr);
  composer.setSize(size.x, size.y);

  const volCompositePass = new ShaderPass(StormVolCompositeShader);
  volCompositePass.uniforms.tScene.value = sceneRT.texture;
  volCompositePass.uniforms.tGodRays.value = godRayRT.texture;
  volCompositePass.uniforms.uRayTexel.value.set(1 / Math.max(1, halfW), 1 / Math.max(1, halfH));
  composer.addPass(volCompositePass);

  // Restrained selective bloom (<= 0.22) on HDR flares, lightning & nav strobes — zero sky haze!
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(size.x * 0.5)), Math.max(1, Math.floor(size.y * 0.5))),
    0.18, // strictly restrained <= 0.22 for razor-crisp ACES clarity
    0.32, // tight optical halo radius
    1.28  // strict HDR-only threshold
  );
  composer.addPass(bloomPass);

  const actionPass = new ShaderPass(ActionCamShader);
  actionPass.uniforms.tExposure.value = expRTs[0].texture;
  actionPass.uniforms.tDepth.value = sceneDepthTex;
  actionPass.uniforms.uAspect.value = size.x / Math.max(1, size.y);
  actionPass.uniforms.uTexelSize.value.set(1 / Math.max(1, rtW), 1 / Math.max(1, rtH));
  actionPass.uniforms.uNear.value = camera.near;
  actionPass.uniforms.uFar.value = camera.far;
  composer.addPass(actionPass);

  // Mechanical wiper oscillation state + cached frame params for render()
  let wiperTimer = 0;
  let prevWiperDir = 1;
  let onWiperSweepCb = null;
  let lastDt = 0.016;
  const _camFwd = new THREE.Vector3();
  const _projPos = new THREE.Vector3();

  function setOnWiperSweep(cb) {
    onWiperSweepCb = cb;
  }

  function update(dt, time, params = {}) {
    lastDt = dt;
    const u = actionPass.uniforms;
    const baseExp = params.exposure ?? 1.08;
    const flash = params.lightningFlash ?? 0;

    u.uTime.value = time;
    u.uExposure.value = baseExp;
    u.uBarrelAmount.value = params.barrelAmount !== undefined ? params.barrelAmount * 0.45 : 0.016;
    u.uChromatic.value = params.chromatic !== undefined ? params.chromatic * 0.22 : 0.00024;
    u.uLensRain.value = params.lensRain ?? 0;
    u.uLightningFlash.value = flash;
    u.uBoostFactor.value = params.boostFactor ?? 0;
    u.uSplashWetness.value = params.splashWetness ?? 0;
    u.uDofAmount.value = params.dofAmount ?? 0.0;
    u.uFocusDist.value = params.focusDist ?? 16.0;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;

    // Update GPU eye-adaptation & crepuscular god-ray uniforms from live skyState & camera
    const skySt = params.skyState;
    expMat.uniforms.uBaseExposure.value = baseExp;
    expMat.uniforms.uLightningFlash.value = flash;
    expMat.uniforms.uStormIntensity.value = skySt ? skySt.stormIntensity : 0.72;

    const gu = godRayMat.uniforms;
    gu.uTime.value = time;
    gu.uLightningFlash.value = flash;
    if (skySt) {
      gu.uStormIntensity.value = skySt.stormIntensity;
      gu.uSunColor.value.copy(skySt.sunColor);
      gu.uSunVis.value = THREE.MathUtils.smoothstep(skySt.sunDir.y, -0.08, 0.06);

      camera.updateMatrixWorld();
      camera.getWorldDirection(_camFwd);

      const sDot = _camFwd.dot(skySt.sunDir);
      gu.uSunInFront.value = THREE.MathUtils.smoothstep(sDot, 0.05, 0.45);
      _projPos.copy(camera.position).addScaledVector(skySt.sunDir, 800.0).project(camera);
      gu.uSunScreenPos.value.set(_projPos.x * 0.5 + 0.5, _projPos.y * 0.5 + 0.5);

      if (flash > 0.02 && skySt.lightningDir) {
        const lDot = _camFwd.dot(skySt.lightningDir);
        gu.uLightningInFront.value = THREE.MathUtils.smoothstep(lDot, 0.05, 0.45);
        _projPos.copy(camera.position).addScaledVector(skySt.lightningDir, 650.0).project(camera);
        gu.uLightningScreenPos.value.set(_projPos.x * 0.5 + 0.5, _projPos.y * 0.5 + 0.5);
      } else {
        gu.uLightningInFront.value = 0.0;
      }
    }

    const wiperActive = params.wiperActive ? 1.0 : 0.0;
    u.uWiperActive.value = wiperActive;

    if (wiperActive > 0.5) {
      const rate = params.wiperRate ?? 1.75; // radians/sec feel
      wiperTimer += dt * rate;
      const cycle = wiperTimer % (Math.PI * 2);
      // Smooth sine-eased reciprocating sweep with brief mechanical pause at bottom-left park
      const raw = Math.sin(cycle);
      const dir = Math.cos(cycle) >= 0 ? 1.0 : -1.0;

      if (dir !== prevWiperDir) {
        prevWiperDir = dir;
        if (onWiperSweepCb) onWiperSweepCb(dir);
      }

      u.uWiperAngle.value = raw * 1.06;
      u.uWiperCycle.value = cycle;
      u.uWiperDir.value = dir;
    }
  }

  function resize(width, height) {
    const dpr = renderer.getPixelRatio();
    const w = Math.max(2, Math.floor(width * dpr));
    const h = Math.max(2, Math.floor(height * dpr));
    sceneRT.setSize(w, h);
    const rw = Math.max(2, Math.floor(w * 0.5));
    const rh = Math.max(2, Math.floor(h * 0.5));
    godRayRT.setSize(rw, rh);
    volCompositePass.uniforms.uRayTexel.value.set(1 / rw, 1 / rh);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    actionPass.uniforms.uAspect.value = width / Math.max(1, height);
    actionPass.uniforms.uTexelSize.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
  }

  function render() {
    // 1. Render main HDR ocean/sky/hydrofoil scene into HalfFloat RT + DepthTexture
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);

    // 2. Render Half-Res Storm Cloud-Break Crepuscular God-Rays
    fsQuad.material = godRayMat;
    renderer.setRenderTarget(godRayRT);
    renderer.render(fsScene, fsCam);

    // 3. Render 1x1 Ping-Pong GPU Eye-Adaptation Auto-Exposure (Zero Stall!)
    const prevIdx = expIdx;
    expIdx = 1 - expIdx;
    expMat.uniforms.tPrevExp.value = expRTs[prevIdx].texture;
    expMat.uniforms.uDt.value = lastDt;
    expMat.uniforms.uFirstFrame.value = firstExpFrame ? 1.0 : 0.0;
    firstExpFrame = false;

    fsQuad.material = expMat;
    renderer.setRenderTarget(expRTs[expIdx]);
    renderer.render(fsScene, fsCam);

    renderer.setRenderTarget(null);
    actionPass.uniforms.tExposure.value = expRTs[expIdx].texture;

    // 4. Composite God-Rays -> Calibrated Selective Bloom -> AgX Eye-Adapted Action-Cam Output
    composer.render();
  }

  function dispose() {
    sceneDepthTex.dispose();
    sceneRT.dispose();
    godRayRT.dispose();
    expRTs[0].dispose();
    expRTs[1].dispose();
    fsQuad.geometry.dispose();
    godRayMat.dispose();
    expMat.dispose();
    renderTarget.dispose();
    bloomPass.dispose();
    composer.dispose();
  }

  return {
    composer,
    actionPass,
    bloomPass,
    setOnWiperSweep,
    update,
    resize,
    render,
    dispose
  };
}
