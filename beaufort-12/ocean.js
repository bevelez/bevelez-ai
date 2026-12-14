// Hyper-Real 8-Octave Directional Gerstner Ocean Engine + Exact JS Buoyancy Sampler
// Zero external textures, zero Blender assets — pure GLSL3 + deterministic wave math.

import * as THREE from 'three';

const GRAVITY = 9.81;
const TWO_PI = Math.PI * 2;

// 8 non-harmonic directional Gerstner octaves tuned for Beaufort 4 -> Beaufort 12 swells.
// Frequencies (k, omega) stay constant while amplitude & steepness scale smoothly with stormIntensity
// so live storm transitions have zero phase snapping.
export const OCEAN_WAVES = Object.freeze([
  { dx: 0.857,  dz: 0.515,  wavelength: 108.0, amp: 2.02, q: 0.72, phase: 0.30 },
  { dx: 0.415,  dz: -0.910, wavelength: 68.0,  amp: 1.32, q: 0.66, phase: 1.75 },
  { dx: 0.951,  dz: -0.309, wavelength: 41.0,  amp: 0.84, q: 0.62, phase: 3.12 },
  { dx: -0.276, dz: 0.961,  wavelength: 25.5,  amp: 0.52, q: 0.56, phase: 4.48 },
  { dx: 0.731,  dz: 0.682,  wavelength: 15.8,  amp: 0.31, q: 0.50, phase: 0.94 },
  { dx: 0.148,  dz: -0.989, wavelength: 9.8,   amp: 0.18, q: 0.46, phase: 2.61 },
  { dx: 0.914,  dz: 0.406,  wavelength: 6.1,   amp: 0.105, q: 0.42, phase: 5.18 },
  { dx: -0.616, dz: -0.788, wavelength: 3.85,  amp: 0.058, q: 0.36, phase: 1.32 }
].map((w) => {
  const len = Math.hypot(w.dx, w.dz);
  const dx = w.dx / len;
  const dz = w.dz / len;
  const k = TWO_PI / w.wavelength;
  const omega = Math.sqrt(GRAVITY * k) * 0.92;
  return Object.freeze({ dx, dz, wavelength: w.wavelength, k, omega, amp: w.amp, q: w.q, phase: w.phase });
}));

export function getOceanWaveScales(stormIntensity) {
  const s = Math.max(0, Math.min(1.25, stormIntensity));
  return {
    ampScale: 0.22 + 1.18 * s,
    steepScale: 0.42 + 0.58 * Math.min(s, 1.0)
  };
}

// Evaluate raw Gerstner surface at rest coordinates (x0, z0)
function evalGerstnerAtRest(x0, z0, time, ampScale, steepScale, outPos, outDeriv) {
  let dxSum = 0;
  let dySum = 0;
  let dzSum = 0;

  let tx = 1, ty = 0, tz = 0;
  let bx = 0, by = 0, bz = 1;

  for (let i = 0; i < OCEAN_WAVES.length; i++) {
    const w = OCEAN_WAVES[i];
    const A = w.amp * ampScale;
    const H = A * w.q * steepScale;
    const theta = w.k * (w.dx * x0 + w.dz * z0) - w.omega * time + w.phase;
    const s = Math.sin(theta);
    const c = Math.cos(theta);

    dxSum += H * w.dx * c;
    dzSum += H * w.dz * c;
    dySum += A * s;

    if (outDeriv) {
      const kH = w.k * H;
      const kA = w.k * A;
      tx -= kH * w.dx * w.dx * s;
      tz -= kH * w.dx * w.dz * s;
      ty += kA * w.dx * c;

      bx -= kH * w.dx * w.dz * s;
      bz -= kH * w.dz * w.dz * s;
      by += kA * w.dz * c;
    }
  }

  outPos.x = x0 + dxSum;
  outPos.y = dySum;
  outPos.z = z0 + dzSum;

  if (outDeriv) {
    // Normal = normalize(B x T)
    const nx = by * tz - bz * ty;
    const ny = bz * tx - bx * tz;
    const nz = bx * ty - by * tx;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    outDeriv.nx = nx / nLen;
    outDeriv.ny = ny / nLen;
    outDeriv.nz = nz / nLen;
    // Horizontal Jacobian determinant: drops below ~0.45 at sharp breaking crests
    const jac = tx * bz - tz * bx;
    outDeriv.steepness = Math.max(0, Math.min(1, 1.0 - jac));
  }
}

const _tmpPos = { x: 0, y: 0, z: 0 };
const _tmpDeriv = { nx: 0, ny: 1, nz: 0, steepness: 0 };

/**
 * Exact zero-readback JS ocean sampler matching the vertex shader 1:1.
 * Uses 2-iteration fixed-point inversion from displaced world (x, z) to rest coords (x0, z0).
 * @param {number} x - World X coordinate
 * @param {number} z - World Z coordinate
 * @param {number} t - Elapsed simulation time in seconds
 * @param {number} [stormIntensity=0.72] - Normalized Beaufort storm intensity [0..1]
 * @param {{ height: number, normal: THREE.Vector3, steepness: number }} [out] - Optional reusable output struct
 * @returns {{ height: number, normal: THREE.Vector3, steepness: number }}
 */
export function sampleOcean(x, z, t, stormIntensity = 0.72, out = null) {
  const { ampScale, steepScale } = getOceanWaveScales(stormIntensity);

  let x0 = x;
  let z0 = z;
  for (let iter = 0; iter < 2; iter++) {
    evalGerstnerAtRest(x0, z0, t, ampScale, steepScale, _tmpPos, null);
    x0 = x - (_tmpPos.x - x0);
    z0 = z - (_tmpPos.z - z0);
  }

  evalGerstnerAtRest(x0, z0, t, ampScale, steepScale, _tmpPos, _tmpDeriv);

  if (out) {
    out.height = _tmpPos.y;
    out.normal.set(_tmpDeriv.nx, _tmpDeriv.ny, _tmpDeriv.nz);
    out.steepness = _tmpDeriv.steepness;
    return out;
  }

  return {
    height: _tmpPos.y,
    normal: new THREE.Vector3(_tmpDeriv.nx, _tmpDeriv.ny, _tmpDeriv.nz),
    steepness: _tmpDeriv.steepness
  };
}

// Build GLSL wave constants block matching OCEAN_WAVES identically
function buildWaveGLSL() {
  const lines = OCEAN_WAVES.map(
    (w, i) =>
      `const vec4 WAVE_A_${i} = vec4(${w.dx.toFixed(6)}, ${w.dz.toFixed(6)}, ${w.k.toFixed(6)}, ${w.omega.toFixed(6)});\n` +
      `const vec3 WAVE_B_${i} = vec3(${w.amp.toFixed(6)}, ${w.q.toFixed(6)}, ${w.phase.toFixed(6)});`
  );
  return lines.join('\n');
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform vec2 uCenterXZ;
uniform float uAmpScale;
uniform float uSteepScale;

${buildWaveGLSL()}

out vec3 vWorldPos;
out vec3 vNormal;
out float vWaveHeight;
out float vJacobian;
out float vSteepness;
out float vDistFade;

void addWave(
  vec4 wA, vec3 wB, vec2 p0, float atten,
  inout vec3 disp, inout vec3 tang, inout vec3 bitang
) {
  vec2 d = wA.xy;
  float k = wA.z;
  float omega = wA.w;
  float A = wB.x * uAmpScale * atten;
  float H = A * wB.y * uSteepScale;
  float phase = wB.z;

  float theta = k * dot(d, p0) - omega * uTime + phase;
  float s = sin(theta);
  float c = cos(theta);

  disp.x += H * d.x * c;
  disp.z += H * d.y * c;
  disp.y += A * s;

  float kH = k * H;
  float kA = k * A;

  tang.x -= kH * d.x * d.x * s;
  tang.z -= kH * d.x * d.y * s;
  tang.y += kA * d.x * c;

  bitang.x -= kH * d.x * d.y * s;
  bitang.z -= kH * d.y * d.y * s;
  bitang.y += kA * d.y * c;
}

void main() {
  // Position.xz holds pre-stretched non-uniform local radial grid coordinates
  vec2 restXZ = position.xz + uCenterXZ;
  float radialDist = length(position.xz);

  // Smooth horizon attenuation so far ocean meets sky seamlessly without vertex aliasing
  float horizonFade = 1.0 - smoothstep(380.0, 1180.0, radialDist);
  float midFade = 1.0 - smoothstep(140.0, 520.0, radialDist);
  float shortFade = 1.0 - smoothstep(42.0, 180.0, radialDist);

  vec3 disp = vec3(0.0);
  vec3 tang = vec3(1.0, 0.0, 0.0);
  vec3 bitang = vec3(0.0, 0.0, 1.0);

  addWave(WAVE_A_0, WAVE_B_0, restXZ, horizonFade, disp, tang, bitang);
  addWave(WAVE_A_1, WAVE_B_1, restXZ, horizonFade, disp, tang, bitang);
  addWave(WAVE_A_2, WAVE_B_2, restXZ, horizonFade, disp, tang, bitang);
  addWave(WAVE_A_3, WAVE_B_3, restXZ, midFade, disp, tang, bitang);
  addWave(WAVE_A_4, WAVE_B_4, restXZ, midFade, disp, tang, bitang);
  addWave(WAVE_A_5, WAVE_B_5, restXZ, shortFade, disp, tang, bitang);
  addWave(WAVE_A_6, WAVE_B_6, restXZ, shortFade, disp, tang, bitang);
  addWave(WAVE_A_7, WAVE_B_7, restXZ, shortFade, disp, tang, bitang);

  vec3 worldPos = vec3(restXZ.x + disp.x, disp.y, restXZ.y + disp.z);
  vec3 nrm = normalize(cross(bitang, tang));
  float jac = tang.x * bitang.z - tang.z * bitang.x;

  vWorldPos = worldPos;
  vNormal = nrm;
  vWaveHeight = disp.y;
  vJacobian = jac;
  vSteepness = clamp(1.0 - jac, 0.0, 1.0);
  vDistFade = horizonFade;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform float uStormIntensity;
uniform float uRainIntensity;
uniform float uLightningFlash;
uniform vec3 uLightningDir;
uniform vec3 uLightningColor;
uniform sampler2D uStormSkyTex;
uniform float uStormSkyReady;

// Interactive ripples: vec4(worldX, worldZ, startTime, strength)
uniform vec4 uRipples[16];
// Contact foam emitters (hull, buoys, containers): vec4(worldX, worldZ, radius, strength)
uniform vec4 uContacts[12];
// Hydrofoil trailing wake nodes: vec4(worldX, worldZ, ageTime, strength)
uniform vec4 uWakeTrail[16];

// Dynamic local scene lights & hydrofoil hull-water interaction
uniform vec3 uBoatPos;
uniform vec3 uBoatForward;
uniform vec3 uBoatRight;
uniform float uBoatSpeed;
uniform float uSearchlightIntensity;
uniform vec3 uFlarePos;
uniform float uFlareIntensity;
uniform vec3 uFlareColor;

in vec3 vWorldPos;
in vec3 vNormal;
in float vWaveHeight;
in float vJacobian;
in float vSteepness;
in float vDistFade;

out vec4 fragColor;

const mat2 ROT_OCT = mat2(0.80, 0.60, -0.60, 0.80);

// Fast 2D hash returning [0, 1]
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Analytical value noise + exact spatial derivatives (value, d/dx, d/dz)
vec3 noised(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 du = 6.0 * f * (1.0 - f);

  float a = hash21(i + vec2(0.0, 0.0));
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  float k0 = a;
  float k1 = b - a;
  float k2 = c - a;
  float k3 = a - b - c + d;

  return vec3(
    k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y,
    du.x * (k1 + k3 * u.y),
    du.y * (k2 + k3 * u.x)
  );
}

// Multi-octave crisp high-frequency capillary micro-normal FBM + ridged wind-chop wavelets (ZERO smeared oil paint!)
vec3 sampleMicroNormals(vec2 xz, float t, float dist, float storm) {
  // Distance LOD to preserve razor-crisp near/mid sparkle while keeping distant horizon alias-free
  float nearAtten = 1.0 - smoothstep(26.0, 320.0, dist);
  float fineAtten = 1.0 - smoothstep(12.0, 125.0, dist);
  float ultraAtten = 1.0 - smoothstep(5.0, 56.0, dist);

  vec2 windDir = vec2(0.84, 0.54);
  vec2 windPerp = vec2(-0.54, 0.84);
  vec2 p1 = xz * 0.36 + windDir * (t * (1.28 + storm * 0.92));
  vec2 p2 = xz * 0.58 - windPerp * (t * (1.02 + storm * 0.62));

  vec2 grad = vec2(0.0);
  float foamNoise = 0.0;
  float amp = 0.36 * (0.62 + 0.68 * storm) * nearAtten;
  float freq = 1.0;

  // Band 1: 7 directional wind-wave micro octaves with crisp trochoidal slope gain
  for (int i = 0; i < 7; i++) {
    vec3 n = noised(p1 * freq);
    float bandFade = (i >= 5) ? ultraAtten : ((i >= 3) ? fineAtten : 1.0);
    // Sharpen wavelet crests slightly for crisp liquid facet glints
    float crestBoost = 0.85 + 0.45 * abs(n.x * 2.0 - 1.0);
    grad += n.yz * (amp * bandFade * crestBoost);
    if (i < 4) foamNoise += n.x * (0.5 / pow(1.85, float(i)));
    p1 = ROT_OCT * p1 + vec2(0.17, -0.23) * t;
    freq *= 1.94;
    amp *= 0.60;
  }

  // Band 2: 7 cross-swell capillary chop octaves
  amp = 0.25 * (0.52 + 0.72 * storm) * nearAtten;
  freq = 1.55;
  for (int i = 0; i < 7; i++) {
    vec3 n = noised(p2 * freq);
    float bandFade = (i >= 4) ? ultraAtten : ((i >= 2) ? fineAtten : 1.0);
    grad += n.yz * (amp * bandFade);
    if (i < 3) foamNoise += n.x * (0.35 / pow(1.9, float(i)));
    p2 = ROT_OCT * p2 - vec2(0.11, 0.19) * t;
    freq *= 1.98;
    amp *= 0.58;
  }

  // Band 3: 4 domain-warped aperiodic high-frequency storm wavelets (2.3m -> 0.24m — ZERO repeating tiled specular blobs!)
  if (fineAtten > 0.01) {
    vec2 warpP = noised(xz * 0.14 + windDir * (t * 0.28)).yz * 1.85;
    vec2 wxz = xz + warpP;
    vec2 dA = vec2(0.86, 0.51);
    vec2 dB = vec2(0.38, -0.92);
    vec2 dC = vec2(-0.74, 0.67);
    vec2 dD = vec2(0.95, -0.31);
    float modA = 0.65 + 0.55 * noised(xz * 0.22 + vec2(3.1, -1.7)).x;
    float modB = 0.65 + 0.55 * noised(xz * 0.37 + vec2(-2.4, 5.2)).x;
    float phA = dot(wxz, dA) * 2.75 - t * 5.2;
    float phB = dot(wxz, dB) * 5.90 - t * 7.6;
    float phC = dot(wxz, dC) * 11.4 - t * 10.4;
    float phD = dot(wxz, dD) * 21.5 - t * 14.2;
    grad += dA * cos(phA) * (0.12 * fineAtten * modA);
    grad += dB * cos(phB) * (0.095 * fineAtten * modB);
    grad += dC * cos(phC) * (0.075 * ultraAtten * modA);
    grad += dD * cos(phD) * (0.050 * ultraAtten * modB);
  }

  return vec3(grad.x, grad.y, foamNoise);
}

// Soft multi-scale frothy sea-foam filament helper (ZERO uniform black-hole fishnet/leopard print!)
float foamSoftFiligree(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) { f2 = f1; f1 = d; }
      else if (d < f2) { f2 = d; }
    }
  }
  // Soft gradual foam web (NEVER binary dark leopard holes!)
  return 1.0 - smoothstep(0.0, 0.44, sqrt(f2) - sqrt(f1));
}

// Fine wind-sheared Beaufort 12 storm capillary squall ripples (NO giant 1.5m puddle bullseye rings!)
vec2 sampleRainRipples(vec2 xz, float t, float rain, float dist) {
  if (rain < 0.02 || dist > 64.0) return vec2(0.0);
  float fade = (1.0 - smoothstep(10.0, 62.0, dist)) * rain;
  vec2 wind = vec2(0.84, 0.54);
  vec2 perp = vec2(-0.54, 0.84);
  // Anisotropic wind-whipped micro-catspaws (12-18cm storm chop scale)
  vec2 uv1 = vec2(dot(xz, wind) * 1.45 - t * 3.8, dot(xz, perp) * 4.6 + t * 0.6);
  vec2 uv2 = vec2(dot(xz, wind) * 2.85 - t * 5.4, dot(xz, perp) * 8.2 - t * 0.9);
  vec3 c1 = noised(uv1);
  vec3 c2 = noised(uv2);
  vec2 gLocal = c1.yz * 0.095 + c2.yz * 0.065;
  return (wind * gLocal.x + perp * gLocal.y) * fade;
}

// Analytical + Photographic North Atlantic storm sky reflection matching sky.js atmosphere
vec3 sampleSkyReflection(vec3 R, float rawRy, vec3 sunDir, vec3 sunColor, vec3 zenith, vec3 horizon, float storm) {
  float ry = clamp(R.y, 0.005, 1.0);
  float horizonMix = pow(1.0 - ry, 3.2);
  vec3 col = mix(zenith, horizon, horizonMix);

  float sunAlign = max(dot(R, sunDir), 0.0);
  float sunVisible = smoothstep(-0.08, 0.06, sunDir.y);

  // Seam-free C-infinity photographic storm_ocean_sky.webp reflections on glassy Gerstner swells
  // Keeps reflection sampling above the 1px bright horizon edge & darkens self-occluded wave troughs naturally
  if (uStormSkyReady > 0.5) {
    float sunAz = atan(sunDir.x, -sunDir.z);
    float rAz = atan(R.x, -R.z);
    float relAz = mod(rAz - sunAz + 3.14159265, 6.2831853) - 3.14159265;
    float uSym = 0.5 + 0.48 * sin(relAz);
    float antiSun = 1.0 - smoothstep(-0.35, 0.55, dot(R, sunDir));
    float skyV = clamp(0.16 + pow(clamp(ry / 0.65, 0.0, 1.0), 0.72) * 0.80 + antiSun * 0.14, 0.16, 0.99);
    vec3 photoRef = texture(uStormSkyTex, vec2(uSym, skyV)).rgb;
    float elevGain = mix(0.22, 0.86, sunVisible);
    // Strictly cold North Atlantic steel-slate luminance grade (kills ALL warm brown/mahogany trough reflection cast!)
    float pLum = dot(photoRef, vec3(0.299, 0.587, 0.114));
    vec3 coldPhoto = vec3(pLum) * mix(vec3(0.42, 0.66, 0.90), vec3(0.58, 0.76, 0.94), sunVisible);
    float troughVis = smoothstep(-0.22, 0.10, rawRy);
    col = mix(col, coldPhoto * elevGain, 0.34 * troughVis);
  }

  // Cloud ceiling overcast modulation in reflections
  float cloudMask = smoothstep(0.04, 0.32, ry);
  vec2 cloudUV = R.xz / (ry + 0.18) * 0.32 + vec2(uTime * 0.015, uTime * 0.008);
  float c1 = noised(cloudUV * 2.2).x;
  float c2 = noised(cloudUV * 5.1 + vec2(c1 * 0.8)).x;
  float cloudDensity = smoothstep(0.58 - storm * 0.34, 0.88 - storm * 0.22, c1 * 0.65 + c2 * 0.35);

  vec3 cloudDark = mix(vec3(0.045, 0.085, 0.145), vec3(0.012, 0.030, 0.062), storm);
  vec3 cloudLit = mix(cloudDark, vec3(0.52, 0.68, 0.82) * (0.45 + 0.55 * sunVisible) + horizon * 0.32, pow(sunAlign, 4.0) * 0.78 + 0.15);
  col = mix(col, cloudLit, cloudDensity * cloudMask * (uStormSkyReady > 0.5 ? 0.30 : (0.42 + 0.48 * storm)));

  // Restrained silver-gold solar reflection path (no broad amber/brown wash)
  float sunHalo = pow(sunAlign, 20.0) * 0.28 + pow(sunAlign, 220.0) * 1.45;
  vec3 coolSun = mix(sunColor, vec3(0.95, 0.96, 1.0), 0.38);
  col += coolSun * sunHalo * sunVisible * (1.0 - storm * 0.52) * smoothstep(-0.14, 0.06, rawRy);

  // Self-occluded downward wave trough grazing rays bounce deep cold Prussian navy-teal instead of warm horizon
  float troughShade = mix(0.24, 1.0, smoothstep(-0.30, 0.08, rawRy));
  col = mix(vec3(0.004, 0.020, 0.044), col, troughShade);

  // Lightning sheet illumination in reflected thunderheads
  if (uLightningFlash > 0.005) {
    float boltAlign = max(dot(normalize(vec3(R.x, max(R.y, 0.12), R.z)), normalize(uLightningDir)), 0.0);
    float sheet = (0.35 + 0.65 * pow(boltAlign, 3.0)) * (0.4 + 0.6 * cloudDensity);
    col += uLightningColor * uLightningFlash * (1.55 * sheet + 0.35);
  }

  return col;
}

// GGX Microfacet Specular term for sharp liquid sun & lightning glints
float ggxSpec(vec3 N, vec3 V, vec3 L, float roughness) {
  vec3 H = normalize(V + L);
  float NoH = max(dot(N, H), 0.0);
  float NoV = max(dot(N, V), 0.001);
  float NoL = max(dot(N, L), 0.0);
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = (NoH * NoH * (a2 - 1.0) + 1.0);
  float D = a2 / (3.14159265 * denom * denom + 1e-5);
  float k = (roughness + 1.0);
  k = (k * k) * 0.125;
  float Gv = NoV / (NoV * (1.0 - k) + k);
  float Gl = NoL / (NoL * (1.0 - k) + k);
  return D * Gv * Gl / (4.0 * NoV + 1e-4) * NoL;
}

void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 1e-4);

  // 1. Macro Gerstner normal + analytical multi-octave capillary micro-normals
  vec3 N = normalize(vNormal);
  vec3 micro = sampleMicroNormals(vWorldPos.xz, uTime, dist, uStormIntensity);
  vec2 rainGrad = sampleRainRipples(vWorldPos.xz, uTime, uRainIntensity, dist);

  // 2. Interactive pointer / splash wake ripples
  vec2 rippleGrad = vec2(0.0);
  float rippleFoam = 0.0;
  for (int i = 0; i < 16; i++) {
    vec4 rip = uRipples[i];
    if (rip.w <= 0.001) continue;
    float age = uTime - rip.z;
    if (age < 0.0 || age > 4.5) continue;
    vec2 diff = vWorldPos.xz - rip.xy;
    float d = length(diff) + 1e-4;
    float radius = age * 11.5;
    float band = d - radius;
    float env = exp(-band * band * 0.16) * exp(-age * 0.85) * rip.w;
    if (env > 0.002) {
      float wave = cos(band * 2.15) * env;
      rippleGrad += (diff / d) * wave * 0.65;
      rippleFoam += smoothstep(0.15, 0.85, abs(wave)) * env * 0.55;
    }
  }

  // Combine micro slopes into world normal
  vec2 totalGrad = micro.xy + rainGrad + rippleGrad;
  N = normalize(vec3(N.x - totalGrad.x, N.y, N.z - totalGrad.y));

  // Prevent grazing back-facing normal artifacts
  if (dot(N, V) < 0.02) {
    N = normalize(N + V * (0.04 - dot(N, V)));
  }

  // 3. Schlick Fresnel (F0 = 0.02 for seawater)
  float NoV = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);

  // 4. Reflected Sky, Clouds, Sun Glint & Lightning Flash
  vec3 R = reflect(-V, N);
  float rawRy = R.y;
  R.y = max(R.y, 0.015);
  vec3 sunDir = normalize(uSunDir);
  float sunVis = smoothstep(-0.10, 0.05, sunDir.y);

  vec3 reflectionColor = sampleSkyReflection(R, rawRy, sunDir, uSunColor, uSkyZenith, uSkyHorizon, uStormIntensity);

  // Distance-broadened microfacet roughness for sharp wet diamond-glint sparkle without horizon aliasing
  float waterRough = clamp(0.024 + uStormIntensity * 0.028 + smoothstep(26.0, 420.0, dist) * 0.13, 0.020, 0.26);
  float glitterRough = clamp(0.015 + smoothstep(18.0, 260.0, dist) * 0.065, 0.014, 0.11);
  // Crisp sun-through-storm-break diamond glitter path (@gtanczyk microfacet sparkle + silver-gold horizon road)
  float sunGlintTight = ggxSpec(N, V, sunDir, glitterRough) * 2.45;
  float sunGlintBroad = ggxSpec(N, V, sunDir, clamp(waterRough * 1.65, 0.06, 0.32)) * 0.82;
  float breakVis = (0.36 + 0.64 * sunVis) * (1.0 - uStormIntensity * 0.24);
  float sunGlint = (sunGlintTight + sunGlintBroad) * breakVis;
  vec3 glitterTint = mix(uSunColor, vec3(0.98, 0.99, 1.0), 0.36);
  reflectionColor += glitterTint * sunGlint * 1.45;

  // Lightning sharp specular sheen across choppy facets
  if (uLightningFlash > 0.005) {
    vec3 lDir = normalize(uLightningDir);
    float boltSpec = ggxSpec(N, V, lDir, waterRough * 1.25);
    reflectionColor += uLightningColor * (boltSpec * 2.6 + 0.20) * uLightningFlash;
  }

  // 5. Cold North Atlantic Abyssal Prussian Slate-Navy Extinction + Vivid Backlit Emerald-Turquoise SSS Crests
  float crestNorm = clamp((vWaveHeight + 0.85) / 5.2, 0.0, 1.0);
  vec3 deepIndigo = mix(vec3(0.0012, 0.016, 0.042), vec3(0.0008, 0.012, 0.034), uStormIntensity);
  vec3 shallowTeal = mix(vec3(0.004, 0.088, 0.112), vec3(0.003, 0.072, 0.094), uStormIntensity);
  float beer = exp(-mix(3.5, 0.95, crestNorm));
  vec3 bodyColor = mix(deepIndigo, shallowTeal, beer * 0.74);

  // Vivid emerald-turquoise subsurface scattering on thin backlit wave crests (translucent storm sea-glass!)
  vec3 sssLightDir = (sunVis > 0.02) ? sunDir : normalize(vec3(uLightningDir.x, 0.32, uLightningDir.z));
  float backLight = pow(clamp(dot(V, normalize(-sssLightDir + N * 0.42)), 0.0, 1.0), 3.2);
  float sideScatter = pow(clamp(dot(N, normalize(sssLightDir + vec3(0.0, 0.42, 0.0))), 0.0, 1.0), 2.2) * 0.34;
  float sssDistAtten = 1.0 - smoothstep(65.0, 260.0, dist);
  float waveHeightFactor = pow(smoothstep(0.55, 3.45, vWaveHeight), 1.32) * smoothstep(0.14, 0.56, vSteepness + crestNorm * 0.32) * sssDistAtten;
  float thinCrest = pow(clamp(1.0 - NoV, 0.0, 1.0), 2.1) * smoothstep(0.95, 3.55, vWaveHeight) * sssDistAtten;

  vec2 cPos = vWorldPos.xz * 0.36;
  float caust =
    sin(dot(cPos, vec2(1.0, 0.35)) + uTime * 1.4) +
    sin(dot(cPos, vec2(-0.62, 0.85)) - uTime * 1.15) +
    sin(dot(cPos, vec2(0.45, -0.92)) + uTime * 1.65) +
    sin(dot(cPos, vec2(-0.88, -0.42)) - uTime * 0.95);
  float causticShimmer = 0.84 + 0.32 * pow(clamp(caust * 0.25 + 0.5, 0.0, 1.0), 2.4);

  vec3 sssDeepEmerald = vec3(0.008, 0.28, 0.27);
  vec3 sssBrightSeaGlass = vec3(0.036, 0.56, 0.48);
  vec3 sssTint = mix(sssDeepEmerald, sssBrightSeaGlass, smoothstep(0.42, 0.94, crestNorm));
  vec3 sssLight = mix(uSunColor, vec3(0.84, 0.98, 1.0), 0.42) * (0.38 + 0.78 * sunVis) + uSkyHorizon * 0.18 + vec3(0.018, 0.125, 0.14);
  sssLight += uLightningColor * uLightningFlash * 1.55;
  vec3 sssColor = sssTint * sssLight * causticShimmer * (backLight * 1.85 + sideScatter + 0.28 * thinCrest) * waveHeightFactor;

  // Deep cold North Atlantic slate-navy trough body color
  float skyFill = 0.18 + 0.56 * clamp(N.y, 0.0, 1.0);
  vec3 coolHorizon = vec3(uSkyHorizon.b * 0.52, uSkyHorizon.g * 0.88, max(uSkyHorizon.b, 0.14));
  vec3 refracted = bodyColor * (coolHorizon * 0.32 + uSkyZenith * 0.52 + vec3(0.012, 0.052, 0.088)) * skyFill;

  float reflMix = clamp(fresnel * 1.02, 0.0, 0.96);
  vec3 waterColor = mix(refracted, reflectionColor, reflMix) + sssColor * (1.0 - reflMix * 0.58);

  // Strict cold North Atlantic trough chromatic guard (NEVER chocolate/mahogany brown in shadowed wave troughs!)
  float sunGlintPreserve = clamp(sunGlint * 1.2, 0.0, 1.0);
  float coldRedCap = mix(waterColor.b * 0.52 + 0.012, waterColor.r, sunGlintPreserve * 0.78);
  waterColor.r = min(waterColor.r, max(coldRedCap, waterColor.g * 0.72));

  // 6. Photoreal North Atlantic Gale Foam: Aperiodic Multi-Octave Domain-Warped Wind Spindrift + Creamy Breaking Caps
  vec2 wDir = vec2(0.84, 0.54);
  vec2 wPerp = vec2(-0.54, 0.84);
  float alongW = dot(vWorldPos.xz, wDir);
  float acrossW = dot(vWorldPos.xz, wPerp);

  // Macro aperiodic breakup mask prevents any repeating grid cadence across wide ocean vistas
  float macroBreak = noised(vWorldPos.xz * 0.019 - wDir * (uTime * 0.08)).x;
  float warpA = noised(vec2(alongW * 0.037, acrossW * 0.13) - vec2(uTime * 0.19, macroBreak * 2.1)).x * 3.1;
  float warpB = noised(vec2(alongW * 0.113, acrossW * 0.35) + vec2(warpA * 0.48, -uTime * 0.27)).x * 1.65;
  vec2 streakA = vec2(alongW * 0.043 - uTime * 0.22, acrossW * 0.31 + warpA * 0.46);
  vec2 streakB = vec2(alongW * 0.129 - uTime * 0.36, acrossW * 0.94 - warpB * 0.58);
  vec2 streakC = vec2(alongW * 0.317 - uTime * 0.54, acrossW * 2.31 + warpB * 0.44);

  float s1 = noised(streakA).x;
  float s2 = noised(streakB).x;
  float s3 = noised(streakC).x;
  float fMicro = noised(vec2(alongW * 1.21 - uTime * 0.58, acrossW * 4.15 + warpB * 0.65)).x;
  float fBubble = noised(ROT_OCT * vWorldPos.xz * 13.7 - wDir * (uTime * 0.68)).x;
  float fFine = noised(vWorldPos.xz * 26.3 + vec2(s2 * 1.8, -s3 * 1.4)).x;

  // Multi-octave frothy wind-stretched FBM + fine lacy aerated sea-foam filaments (zero repeating blobs)
  float laceDetailFade = 1.0 - smoothstep(24.0, 145.0, dist);
  vec2 anisoUv = vec2(alongW * 0.33 - uTime * 0.26 + macroBreak * 1.4, acrossW * 1.18 + warpB * 0.62);
  float filA = (laceDetailFade > 0.02) ? foamSoftFiligree(anisoUv * 1.38) : 0.45;
  float filB = (laceDetailFade > 0.02) ? foamSoftFiligree(ROT_OCT * anisoUv * 3.45 + vec2(s2 * 0.95, -s3 * 0.72)) : 0.45;
  float frothyFbm = s2 * 0.34 + s3 * 0.28 + fMicro * 0.18 + fBubble * 0.12 + fFine * 0.08;
  float streakFoamTex = mix(frothyFbm, clamp(frothyFbm * 0.74 + (filA * 0.54 + filB * 0.46) * 0.36, 0.0, 1.0), laceDetailFade);

  // Wind-aligned Langmuir spindrift streaks modulated by macroBreak so gusts form organic foam lanes
  float crestExposure = smoothstep(0.28, 0.80, crestNorm);
  float langmuirBands = smoothstep(0.54, 0.78, s1 * 0.54 + s2 * 0.34 + macroBreak * 0.12) * smoothstep(0.40, 0.72, streakFoamTex);
  float thinTroughStreaks = smoothstep(0.66, 0.86, s1 * 0.52 + s3 * 0.48) * smoothstep(0.46, 0.76, fMicro) * (0.18 + 0.16 * macroBreak);

  // Dense creamy whitecap caps strictly on steep breaking Jacobian crests, feathering downwind into wispy wind-streaks
  float crestFold = smoothstep(0.42 - uStormIntensity * 0.11, 0.84, vSteepness * 1.46 + crestNorm * 0.42);
  float denseCrestCap = smoothstep(0.54, 0.86, crestFold) * (0.72 + 0.28 * (fBubble * 0.6 + fFine * 0.4));
  float crestSpindrift = smoothstep(0.15, 0.62, crestFold) * smoothstep(0.34, 0.66, streakFoamTex + crestFold * 0.28);
  float downwindStreaks = crestExposure * langmuirBands * (0.30 + 0.26 * uStormIntensity) + thinTroughStreaks;
  float whitecap = clamp((max(denseCrestCap * 0.94, crestSpindrift * 0.78) + downwindStreaks) * vDistFade, 0.0, 0.92);

  // Direct Boat-Local Hydrofoil Strut Cavitation Boil + Narrow Creamy Streaked Twin Foil Wakes!
  float foilWakeFoam = 0.0;
  vec2 bFwd = normalize(vec2(uBoatForward.x, uBoatForward.z) + vec2(1e-5, 0.0));
  vec2 bRight = normalize(vec2(uBoatRight.x, uBoatRight.z) + vec2(1e-5, 0.0));
  vec2 relBoat = vWorldPos.xz - uBoatPos.xz;
  float lx = dot(relBoat, bRight);
  float lz = dot(relBoat, bFwd);
  float spdFactor = clamp(uBoatSpeed / 24.0, 0.25, 1.25);

  if (abs(lx) < 22.0 && lz < 10.0 && lz > -46.0) {
    // Longitudinal aerated wake-streak texture stretched along the boat's exact motion vector (ZERO leopard dots in wake!)
    float wakeStretch = noised(vec2(lz * 0.28 + uTime * 1.8, lx * 1.95 + warpB * 0.45)).x * 0.55
                      + noised(vec2(lz * 0.75 + uTime * 3.1, lx * 4.40)).x * 0.30
                      + fBubble * 0.15;

    // 1) Crisp Port & Starboard T-Foil strut piercing boils + Center Rudder strut boil
    float dPortFoil = length(vec2(lx + 3.15, (lz - 0.55) * 0.60));
    float dStbdFoil = length(vec2(lx - 3.15, (lz - 0.55) * 0.60));
    float dRudder = length(vec2(lx, (lz + 4.95) * 0.68));
    float strutBoil =
      exp(-dPortFoil * dPortFoil * 1.45) +
      exp(-dStbdFoil * dStbdFoil * 1.45) +
      exp(-dRudder * dRudder * 1.65) * 0.82;
    strutBoil *= (0.52 + 0.48 * smoothstep(0.28, 0.72, wakeStretch + strutBoil * 0.35));

    // 2) Streaky aerated creamy twin cavitation wakes trailing behind Port & Starboard T-foils (fades cleanly to sparse wisps!)
    float behind = max(0.0, 0.8 - lz);
    float behindMask = smoothstep(-0.2, 1.4, behind) * (1.0 - smoothstep(10.0, 38.0, behind));
    float spreadW = 0.42 + behind * 0.082;
    float trackPort = exp(-pow((abs(lx + 3.15 + behind * 0.045)) / spreadW, 2.0));
    float trackStbd = exp(-pow((abs(lx - 3.15 - behind * 0.045)) / spreadW, 2.0));
    float trackCenter = exp(-pow(abs(lx) / (0.44 + behind * 0.072), 2.0)) * 0.52;
    float kelvinV = exp(-pow((abs(abs(lx) - (3.3 + behind * 0.30))) / (0.38 + behind * 0.062), 2.0)) * 0.48;
    float rawWake = max(max(trackPort, trackStbd), max(trackCenter, kelvinV)) * behindMask * spdFactor;
    float denseNear = smoothstep(0.45, 0.95, rawWake) * (0.72 + 0.28 * fBubble);
    float wispyEdge = rawWake * smoothstep(0.30, 0.74, wakeStretch * 0.78 + streakFoamTex * 0.22 + rawWake * 0.22);

    // 3) Hull waterline proximity intersection foam collar
    float hullHeightDiff = vWaveHeight - (uBoatPos.y - 0.35);
    float hullTouch = smoothstep(-0.55, 0.25, hullHeightDiff);
    float dCenterHull = length(vec2(lx * 1.35, lz * 0.24));
    float dPortAma = length(vec2((lx + 3.35) * 1.55, (lz - 0.2) * 0.26));
    float dStbdAma = length(vec2((lx - 3.35) * 1.55, (lz - 0.2) * 0.26));
    float hullRing =
      exp(-pow(dCenterHull - 1.0, 2.0) * 4.5) +
      exp(-pow(dPortAma - 0.9, 2.0) * 5.0) +
      exp(-pow(dStbdAma - 0.9, 2.0) * 5.0);
    float collarFoam = hullRing * hullTouch * smoothstep(0.28, 0.68, wakeStretch + 0.25);

    foilWakeFoam = clamp((strutBoil * 0.92 + max(denseNear * 0.84, wispyEdge * 0.76) + collarFoam * 0.85), 0.0, 0.90);
  }

  // Contact foam rings around buoys, rafts & shipping containers
  float contactFoam = 0.0;
  for (int i = 0; i < 12; i++) {
    vec4 ct = uContacts[i];
    if (ct.w <= 0.001) continue;
    float d = length(vWorldPos.xz - ct.xy);
    float ringDist = abs(d - ct.z);
    float ring = exp(-ringDist * ringDist / max(ct.z * 0.45, 0.55));
    float inner = (1.0 - smoothstep(ct.z * 0.20, ct.z * 1.05, d)) * 0.42;
    float cMask = max(ring, inner) * ct.w * 0.65;
    contactFoam += cMask * smoothstep(0.30, 0.70, streakFoamTex + cMask * 0.28);
  }

  // Curved historical wake ribbon behind turning hydrofoil (soft frothy spindrift trail!)
  float wakeFoam = 0.0;
  for (int i = 0; i < 16; i++) {
    vec4 wk = uWakeTrail[i];
    if (wk.w <= 0.001) continue;
    float age = uTime - wk.z;
    if (age < 0.0 || age > 4.0) continue;
    float spread = 0.82 + age * 1.48;
    float d = length(vWorldPos.xz - wk.xy);
    float fade = (1.0 - age / 4.0);
    float edgeBand = exp(-pow((d - spread * 0.62) / max(0.38 + age * 0.28, 0.30), 2.0)) * 0.56;
    float coreAerated = (1.0 - smoothstep(spread * 0.14, spread, d)) * 0.26;
    float blob = max(edgeBand, coreAerated) * fade * fade * wk.w * 0.68;
    wakeFoam += blob * smoothstep(0.32, 0.72, streakFoamTex + blob * 0.22);
  }

  float totalFoam = clamp(whitecap + foilWakeFoam + contactFoam + wakeFoam + rippleFoam * smoothstep(0.30, 0.68, streakFoamTex + 0.18), 0.0, 0.92);

  // Foam physically lit by sun, cold North Atlantic ambient sky & lightning with natural aerated depth!
  float foamNdotL = clamp(dot(N, sunDir) * 0.68 + 0.32, 0.0, 1.0);
  float bubbleShade = 0.84 + 0.22 * fBubble;
  vec3 foamLight = (coolHorizon * 0.44 + uSkyZenith * 0.34 + vec3(0.05, 0.10, 0.14))
                 + mix(uSunColor, vec3(0.95, 0.97, 1.0), 0.40) * foamNdotL * (0.28 + 0.82 * sunVis)
                 + uLightningColor * uLightningFlash * 1.45;
  vec3 foamColor = mix(vec3(0.66, 0.86, 0.92), vec3(0.96, 0.98, 1.0), clamp(foamNdotL + totalFoam * 0.38, 0.0, 1.0)) * foamLight * bubbleShade;

  waterColor = mix(waterColor, foamColor, totalFoam * 0.86);

  // 7. Dynamic Local Lighting: Tight Specular-Only Searchlight, Nav Glints & SOS Flare Glitter Path (ZERO rust-red diffuse wash!)
  if (uSearchlightIntensity > 0.01) {
    vec3 fromBoat = vWorldPos - (uBoatPos + vec3(0.0, 2.2, 0.0));
    float bDist = length(fromBoat);
    if (bDist < 110.0) {
      vec3 dirToFrag = fromBoat / max(bDist, 0.01);
      vec3 beamDir = normalize(vec3(uBoatForward.x, -0.14, uBoatForward.z));
      float cone = smoothstep(0.86, 0.98, dot(dirToFrag, beamDir));
      float atten = 1.0 / (1.0 + bDist * bDist * 0.0024);
      float spec = ggxSpec(N, V, -dirToFrag, 0.16) * 1.7 + 0.18 * max(dot(N, -dirToFrag), 0.0);
      waterColor += vec3(0.82, 0.95, 1.0) * cone * atten * (spec + totalFoam * 0.62) * uSearchlightIntensity * 1.85;

      // Crisp specular port crimson / starboard emerald nav glints + warm 2700K cabin lantern water bounce
      if (bDist < 26.0) {
        vec3 boatRight = normalize(cross(beamDir, vec3(0.0, 1.0, 0.0)));
        float sideProj = dot(fromBoat, boatRight);
        float nearAtten = exp(-bDist * 0.14);
        vec3 Lboat = normalize(uBoatPos + vec3(0.0, 1.6, 0.0) - vWorldPos);
        float navSpec = ggxSpec(N, V, Lboat, 0.065) * 1.35;
        float portW = 1.0 - smoothstep(-4.8, 0.6, sideProj);
        float stbdW = smoothstep(-0.6, 4.8, sideProj);
        waterColor += vec3(0.95, 0.14, 0.12) * portW * nearAtten * navSpec * 0.28;
        waterColor += vec3(0.10, 0.96, 0.68) * stbdW * nearAtten * navSpec * 0.32;
        // Warm cabin lantern amber sparkle & foam bounce immediately beneath trimaran crossbeams
        float cabinAtten = exp(-bDist * 0.19);
        waterColor += vec3(1.0, 0.56, 0.20) * cabinAtten * (navSpec * 0.42 + totalFoam * 0.16);
      }
    }
  }

  if (uFlareIntensity > 0.01) {
    vec3 toFlare = uFlarePos - vWorldPos;
    float fDist = length(toFlare);
    if (fDist < 165.0) {
      vec3 Lf = toFlare / max(fDist, 0.01);
      float atten = 1.0 / (1.0 + fDist * fDist * 0.0055);
      // Dynamic crimson distress-flare specular glitter path + realistic aerated wave-crest foam illumination
      float specF = ggxSpec(N, V, Lf, 0.044) * (0.38 + 0.62 * fresnel);
      float foamBounce = totalFoam * max(dot(N, Lf), 0.0) * 0.42;
      waterColor += vec3(1.0, 0.26, 0.18) * (specF * 2.6 + foamBounce) * atten * uFlareIntensity;
    }
  }

  // 8. Seamless Aerial Perspective & Horizon Mist Blend (Zero horizon edge seam + HDR NaN/Inf Firewall!)
  float fogDensity = mix(0.0010, 0.0019, uStormIntensity);
  float expFog = 1.0 - exp(-pow(dist * fogDensity, 1.5));
  float edgeSeal = smoothstep(720.0, 1220.0, dist);
  float fogFactor = max(expFog, edgeSeal);

  vec3 viewHorizonDir = normalize(vec3(-V.x, 0.01, -V.z));
  float viewSun = max(dot(viewHorizonDir, sunDir), 0.0);
  float clearF = 1.0 - uStormIntensity * 0.56;
  vec3 horizonFog = uSkyHorizon
    + uSunColor * (pow(viewSun, 5.0) * 0.44 + pow(viewSun, 48.0) * 0.68) * sunVis * (0.48 + 0.52 * clearF)
    + uLightningColor * uLightningFlash * 0.45;

  vec3 finalColor = mix(waterColor, horizonFog, clamp(fogFactor, 0.0, 1.0));
  finalColor = clamp(max(finalColor, vec3(0.0)), vec3(0.0), vec3(24.0));

  fragColor = vec4(finalColor, 1.0);
}
`;

/**
 * Builds the non-uniform camera-snapping ocean geometry:
 * Inner 120 segments have exact uniform 0.75m spacing (zero vertex swimming within +/-45m).
 * Outer 40 segments on each side stretch C1-smoothly out to 1300m horizon.
 */
function buildOceanGeometry(segments = 200) {
  const geo = new THREE.PlaneGeometry(2, 2, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i); // [-1..1]
    const sz = pos.getZ(i); // [-1..1]

    const mapAxis = (s) => {
      const a = Math.abs(s);
      if (a <= 0.6) {
        return Math.sign(s) * (a * 75.0); // 0.6 * 75 = 45m, step = 0.75m
      }
      const t = (a - 0.6) / 0.4;
      return Math.sign(s) * (45.0 + 30.0 * t + 1225.0 * t * t * t);
    };

    pos.setXYZ(i, mapAxis(sx), 0, mapAxis(sz));
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

export function createOcean() {
  const geometry = buildOceanGeometry(200);

  const ripples = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -99, 0));
  const contacts = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 1, 0));
  const wakeTrail = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -99, 0));

  let rippleCursor = 0;
  let wakeCursor = 0;

  const fallbackOceanSkyTex = new THREE.DataTexture(new Uint8Array([32, 46, 68, 255]), 1, 1, THREE.RGBAFormat);
  fallbackOceanSkyTex.colorSpace = THREE.SRGBColorSpace;
  fallbackOceanSkyTex.needsUpdate = true;

  const uniforms = {
    uTime: { value: 0 },
    uCenterXZ: { value: new THREE.Vector2(0, 0) },
    uAmpScale: { value: 1.0 },
    uSteepScale: { value: 0.85 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.14, -0.88).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.74, 0.46) },
    uSkyZenith: { value: new THREE.Color(0.03, 0.08, 0.17) },
    uSkyHorizon: { value: new THREE.Color(0.24, 0.28, 0.34) },
    uStormIntensity: { value: 0.72 },
    uRainIntensity: { value: 0.35 },
    uLightningFlash: { value: 0.0 },
    uLightningDir: { value: new THREE.Vector3(0.2, 0.5, -0.8).normalize() },
    uLightningColor: { value: new THREE.Color(0.76, 0.88, 1.0) },
    uStormSkyTex: { value: fallbackOceanSkyTex },
    uStormSkyReady: { value: 0.0 },
    uRipples: { value: ripples },
    uContacts: { value: contacts },
    uWakeTrail: { value: wakeTrail },
    uBoatPos: { value: new THREE.Vector3(0, 0, 0) },
    uBoatForward: { value: new THREE.Vector3(0, 0, -1) },
    uBoatRight: { value: new THREE.Vector3(1, 0, 0) },
    uBoatSpeed: { value: 24.0 },
    uSearchlightIntensity: { value: 0.0 },
    uFlarePos: { value: new THREE.Vector3(0, -100, 0) },
    uFlareIntensity: { value: 0.0 },
    uFlareColor: { value: new THREE.Color(1.0, 0.16, 0.10) }
  };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    side: THREE.FrontSide
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.name = 'beaufort-ocean';

  const CELL_SNAP = 0.75;

  function addRipple(x, z, time, strength = 1.0) {
    ripples[rippleCursor].set(x, z, time, strength);
    rippleCursor = (rippleCursor + 1) % ripples.length;
  }

  function pushWake(x, z, time, strength = 1.0) {
    wakeTrail[wakeCursor].set(x, z, time, strength);
    wakeCursor = (wakeCursor + 1) % wakeTrail.length;
  }

  function setContacts(list) {
    for (let i = 0; i < contacts.length; i++) {
      if (i < list.length && list[i]) {
        contacts[i].set(list[i].x, list[i].z, list[i].radius, list[i].strength);
      } else {
        contacts[i].set(0, 0, 1, 0);
      }
    }
  }

  function setDynamicLights({
    boatPos,
    boatForward,
    boatRight,
    boatSpeed,
    searchlightIntensity = 0,
    flarePos,
    flareIntensity = 0,
    flareColor
  }) {
    if (boatPos) uniforms.uBoatPos.value.copy(boatPos);
    if (boatForward) uniforms.uBoatForward.value.copy(boatForward);
    if (boatRight) uniforms.uBoatRight.value.copy(boatRight);
    if (boatSpeed !== undefined) uniforms.uBoatSpeed.value = boatSpeed;
    uniforms.uSearchlightIntensity.value = searchlightIntensity;
    if (flarePos) uniforms.uFlarePos.value.copy(flarePos);
    uniforms.uFlareIntensity.value = flareIntensity;
    if (flareColor) uniforms.uFlareColor.value.copy(flareColor);
  }

  function update(time, anchorPos, skyState) {
    uniforms.uTime.value = time;

    // Snap ocean grid origin to exact inner grid cell spacing so near vertices never swim
    const snapX = Math.round(anchorPos.x / CELL_SNAP) * CELL_SNAP;
    const snapZ = Math.round(anchorPos.z / CELL_SNAP) * CELL_SNAP;
    uniforms.uCenterXZ.value.set(snapX, snapZ);

    const storm = skyState.stormIntensity ?? 0.72;
    const scales = getOceanWaveScales(storm);
    uniforms.uAmpScale.value = scales.ampScale;
    uniforms.uSteepScale.value = scales.steepScale;
    uniforms.uStormIntensity.value = storm;
    uniforms.uRainIntensity.value = skyState.rainIntensity ?? storm;

    uniforms.uSunDir.value.copy(skyState.sunDir);
    uniforms.uSunColor.value.copy(skyState.sunColor);
    uniforms.uSkyZenith.value.copy(skyState.skyZenith);
    uniforms.uSkyHorizon.value.copy(skyState.skyHorizon);
    uniforms.uLightningFlash.value = skyState.lightningFlash ?? 0;
    if (skyState.lightningDir) {
      uniforms.uLightningDir.value.copy(skyState.lightningDir);
    }
    if (skyState.stormSkyReady > 0.5 && skyState.stormSkyTex && uniforms.uStormSkyTex.value !== skyState.stormSkyTex) {
      uniforms.uStormSkyTex.value = skyState.stormSkyTex;
      uniforms.uStormSkyReady.value = 1.0;
    }
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    fallbackOceanSkyTex.dispose();
  }

  return {
    mesh,
    material,
    uniforms,
    addRipple,
    pushWake,
    setContacts,
    setDynamicLights,
    update,
    dispose
  };
}
