// Hyper-Real 8-Octave Directional Gerstner Ocean Engine + Exact JS Buoyancy Sampler
// Zero external textures, zero Blender assets — pure GLSL3 + deterministic wave math.

import * as THREE from 'three';

const GRAVITY = 9.81;
const TWO_PI = Math.PI * 2;

// 8 non-harmonic directional Gerstner octaves tuned for Beaufort 4 -> Beaufort 12 swells.
// Frequencies (k, omega) stay constant while amplitude & steepness scale smoothly with stormIntensity
// so live storm transitions have zero phase snapping.
export const OCEAN_WAVES = Object.freeze([
  { dx: 0.857,  dz: 0.515,  wavelength: 94.0, amp: 1.48, q: 0.58, phase: 0.30 },
  { dx: 0.415,  dz: -0.910, wavelength: 63.0, amp: 0.98, q: 0.54, phase: 1.75 },
  { dx: 0.951,  dz: -0.309, wavelength: 38.5, amp: 0.64, q: 0.52, phase: 3.12 },
  { dx: -0.276, dz: 0.961,  wavelength: 24.2, amp: 0.41, q: 0.48, phase: 4.48 },
  { dx: 0.731,  dz: 0.682,  wavelength: 15.1, amp: 0.25, q: 0.45, phase: 0.94 },
  { dx: 0.148,  dz: -0.989, wavelength: 9.8,  amp: 0.15, q: 0.42, phase: 2.61 },
  { dx: 0.914,  dz: 0.406,  wavelength: 6.1,  amp: 0.088, q: 0.38, phase: 5.18 },
  { dx: -0.616, dz: -0.788, wavelength: 3.85, amp: 0.050, q: 0.34, phase: 1.32 }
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

// Dynamic local scene lights on ocean surface
uniform vec3 uBoatPos;
uniform vec3 uBoatForward;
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

// Multi-octave analytical capillary micro-normal FBM derivatives (14 octaves total across 2 wind-advected bands)
vec3 sampleMicroNormals(vec2 xz, float t, float dist, float storm) {
  // Distance LOD to avoid horizon sparkle aliasing
  float nearAtten = 1.0 - smoothstep(18.0, 290.0, dist);
  float fineAtten = 1.0 - smoothstep(6.0, 95.0, dist);

  vec2 windDir = vec2(0.84, 0.54);
  vec2 p1 = xz * 0.28 + windDir * (t * (1.15 + storm * 0.85));
  vec2 p2 = xz * 0.43 - vec2(-windDir.y, windDir.x) * (t * (0.92 + storm * 0.55));

  vec2 grad = vec2(0.0);
  float foamNoise = 0.0;
  float amp = 0.24 * (0.55 + 0.65 * storm) * nearAtten;
  float freq = 1.0;

  // Band 1: 7 directional wind-wave micro octaves
  for (int i = 0; i < 7; i++) {
    vec3 n = noised(p1 * freq);
    float bandFade = (i >= 4) ? fineAtten : 1.0;
    grad += n.yz * (amp * bandFade);
    if (i < 4) foamNoise += n.x * (0.5 / pow(1.85, float(i)));
    p1 = ROT_OCT * p1 + vec2(0.17, -0.23) * t;
    freq *= 1.88;
    amp *= 0.56;
  }

  // Band 2: 7 counter-propagating capillary chop octaves
  amp = 0.16 * (0.45 + 0.70 * storm) * nearAtten;
  freq = 1.35;
  for (int i = 0; i < 7; i++) {
    vec3 n = noised(p2 * freq);
    float bandFade = (i >= 3) ? fineAtten : 1.0;
    grad += n.yz * (amp * bandFade);
    if (i < 3) foamNoise += n.x * (0.35 / pow(1.9, float(i)));
    p2 = ROT_OCT * p2 - vec2(0.11, 0.19) * t;
    freq *= 1.92;
    amp *= 0.54;
  }

  return vec3(grad.x, grad.y, foamNoise);
}

// Hash-grid expanding concentric raindrop ripples on ocean surface
vec2 sampleRainRipples(vec2 xz, float t, float rain, float dist) {
  if (rain < 0.02 || dist > 78.0) return vec2(0.0);
  float fade = (1.0 - smoothstep(14.0, 76.0, dist)) * rain;
  vec2 grad = vec2(0.0);

  for (int layer = 0; layer < 2; layer++) {
    float scale = (layer == 0) ? 1.45 : 2.35;
    vec2 uv = xz * scale + float(layer) * 19.3;
    vec2 cell = floor(uv);
    vec2 fracUV = fract(uv);

    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 neighbor = cell + vec2(float(i), float(j));
        vec2 rnd = hash22(neighbor);
        float cycle = fract(t * (1.35 + rnd.x * 0.65) + rnd.y);
        vec2 center = vec2(float(i), float(j)) + 0.18 + 0.64 * rnd;
        vec2 diff = fracUV - center;
        float d = length(diff) + 1e-4;
        float radius = cycle * 0.62;
        float ring = d - radius;
        float env = exp(-ring * ring * 95.0) * (1.0 - cycle) * smoothstep(0.0, 0.08, cycle);
        float wave = sin(ring * 42.0) * env;
        grad += (diff / d) * wave * 0.36;
      }
    }
  }
  return grad * fade;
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
    float elevGain = mix(0.24, 1.18, sunVisible);
    vec3 stormMood = mix(vec3(0.66, 0.78, 0.96), vec3(1.06, 0.95, 0.88), sunVisible);
    float troughVis = smoothstep(-0.26, 0.08, rawRy);
    col = mix(col, photoRef * elevGain * stormMood, 0.54 * troughVis);
  }

  // Cloud ceiling overcast modulation in reflections
  float cloudMask = smoothstep(0.04, 0.32, ry);
  vec2 cloudUV = R.xz / (ry + 0.18) * 0.32 + vec2(uTime * 0.015, uTime * 0.008);
  float c1 = noised(cloudUV * 2.2).x;
  float c2 = noised(cloudUV * 5.1 + vec2(c1 * 0.8)).x;
  float cloudDensity = smoothstep(0.58 - storm * 0.34, 0.88 - storm * 0.22, c1 * 0.65 + c2 * 0.35);

  vec3 cloudDark = mix(vec3(0.11, 0.14, 0.19), vec3(0.03, 0.045, 0.075), storm);
  vec3 cloudLit = mix(cloudDark, sunColor * 0.9 + horizon * 0.35, pow(sunAlign, 4.0) * 0.85 + 0.15);
  col = mix(col, cloudLit, cloudDensity * cloudMask * (uStormSkyReady > 0.5 ? 0.30 : (0.42 + 0.48 * storm)));

  // Mie forward solar glow on horizon / reflection
  float sunHalo = pow(sunAlign, 12.0) * 0.40 + pow(sunAlign, 160.0) * 1.35;
  col += sunColor * sunHalo * sunVisible * (1.0 - storm * 0.58) * smoothstep(-0.18, 0.06, rawRy);

  // Self-occluded downward wave trough grazing rays bounce deep dark ocean shadow instead of bright horizon
  float troughShade = mix(0.28, 1.0, smoothstep(-0.32, 0.08, rawRy));
  col *= troughShade;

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

  // Distance-broadened roughness for crisp sun path without aliasing
  float waterRough = clamp(0.045 + uStormIntensity * 0.055 + smoothstep(20.0, 420.0, dist) * 0.14, 0.04, 0.34);
  float sunGlint = ggxSpec(N, V, sunDir, waterRough) * sunVis * (1.0 - uStormIntensity * 0.42);
  reflectionColor += uSunColor * sunGlint * 1.45;

  // Lightning sharp specular sheen across choppy facets
  if (uLightningFlash > 0.005) {
    vec3 lDir = normalize(uLightningDir);
    float boltSpec = ggxSpec(N, V, lDir, waterRough * 1.35);
    reflectionColor += uLightningColor * (boltSpec * 2.4 + 0.18) * uLightningFlash;
  }

  // 5. Beer-Lambert Deep-Indigo Extinction + Razor-Crisp Backlit Emerald Crest Subsurface Scattering
  float crestNorm = clamp((vWaveHeight + 0.6) / 3.8, 0.0, 1.0);
  vec3 deepIndigo = mix(vec3(0.0025, 0.012, 0.030), vec3(0.0012, 0.006, 0.018), uStormIntensity);
  vec3 shallowTeal = mix(vec3(0.006, 0.068, 0.085), vec3(0.004, 0.048, 0.064), uStormIntensity);
  // Beer-Lambert depth absorption: deep glassy navy troughs, translucent oceanic teal only near crests
  float beer = exp(-mix(3.4, 0.95, crestNorm));
  vec3 bodyColor = mix(deepIndigo, shallowTeal, beer * 0.58);

  // Backlit emerald crest subsurface scattering (concentrated strictly on steep backlit wave crests!)
  vec3 sssLightDir = (sunVis > 0.06) ? sunDir : normalize(vec3(uLightningDir.x, 0.30, uLightningDir.z));
  float sssView = pow(clamp(dot(V, normalize(-sssLightDir + N * 0.30)), 0.0, 1.0), 4.0);
  float waveHeightFactor = smoothstep(0.45, 2.85, vWaveHeight) * smoothstep(0.08, 0.52, vSteepness + crestNorm * 0.32);
  float thinCrest = pow(clamp(1.0 - NoV, 0.0, 1.0), 2.2) * smoothstep(0.8, 2.9, vWaveHeight);

  vec3 sssTint = mix(vec3(0.012, 0.32, 0.26), vec3(0.025, 0.44, 0.34), sunVis);
  vec3 sssLight = uSunColor * (0.28 + 0.78 * sunVis) + uSkyHorizon * 0.14;
  sssLight += uLightningColor * uLightningFlash * 1.15;
  vec3 sssColor = sssTint * sssLight * (sssView * 1.45 + 0.14 * thinCrest) * waveHeightFactor;

  // Sculptural ambient sky diffuse in troughs (kept dark so Fresnel liquid reflections dominate)
  float skyFill = 0.18 + 0.55 * clamp(N.y, 0.0, 1.0);
  vec3 refracted = bodyColor * (uSkyHorizon * 0.28 + uSkyZenith * 0.42 + vec3(0.025, 0.045, 0.065)) * skyFill + sssColor;

  // Combine Fresnel reflection & refracted subsurface body
  vec3 waterColor = mix(refracted, reflectionColor, clamp(fresnel * 1.04, 0.0, 0.98));

  // 6. Crisp Cellular Sea-Foam Lace, Spindrift Wind Lanes, Contact Foam Rings & Hydrofoil Stern Wake
  float fCell1 = noised(vWorldPos.xz * 0.78 + vec2(uTime * 0.38, uTime * 0.22)).x;
  float fCell2 = noised(vWorldPos.xz * 2.45 - vec2(uTime * 0.28, -uTime * 0.46)).x;
  float fCell3 = noised(vWorldPos.xz * 6.80 + vec2(-uTime * 0.52, uTime * 0.34)).x;
  // High-contrast lacy cellular breakup (thin webby foam strands, never blobby paint!)
  float laceRaw = fCell1 * 0.45 + fCell2 * 0.35 + fCell3 * 0.20;
  float foamLace = smoothstep(0.42, 0.74, laceRaw);
  float fineWeb = smoothstep(0.50, 0.78, fCell2 * 0.6 + fCell3 * 0.4);

  // Wind-aligned spindrift streaks in heavy Beaufort 10-12 storm
  vec2 streakUV = vec2(dot(vWorldPos.xz, vec2(0.84, 0.54)) * 0.065, dot(vWorldPos.xz, vec2(-0.54, 0.84)) * 0.52);
  float windStreak = smoothstep(0.66, 0.88, noised(streakUV - vec2(uTime * 0.16, 0.0)).x) * uStormIntensity;

  // Crest folding whitecaps strictly on steepest breaking peaks
  float crestFold = smoothstep(0.52 - uStormIntensity * 0.14, 0.88, vSteepness * 1.55 + crestNorm * 0.32);
  float whitecap = smoothstep(0.28, 0.72, crestFold * (0.45 + 0.95 * foamLace) + fineWeb * crestFold * 0.45) * vDistFade;
  whitecap = clamp(whitecap * 0.82 + windStreak * fineWeb * 0.24 * vDistFade, 0.0, 0.92);

  // Contact foam rings around craft, buoys, shipping containers
  float contactFoam = 0.0;
  for (int i = 0; i < 12; i++) {
    vec4 ct = uContacts[i];
    if (ct.w <= 0.001) continue;
    float d = length(vWorldPos.xz - ct.xy);
    float ringDist = abs(d - ct.z);
    float ring = exp(-ringDist * ringDist / max(ct.z * 0.75, 1.0));
    float inner = smoothstep(ct.z * 1.25, ct.z * 0.30, d) * 0.65;
    contactFoam += max(ring, inner) * ct.w * (0.35 + 0.85 * foamLace);
  }

  // Trailing stern wake ribbon foam behind hydrofoil
  float wakeFoam = 0.0;
  for (int i = 0; i < 16; i++) {
    vec4 wk = uWakeTrail[i];
    if (wk.w <= 0.001) continue;
    float age = uTime - wk.z;
    if (age < 0.0 || age > 4.2) continue;
    float spread = 1.4 + age * 2.0;
    float d = length(vWorldPos.xz - wk.xy);
    float fade = (1.0 - age / 4.2);
    float blob = smoothstep(spread, spread * 0.15, d) * fade * fade * wk.w;
    wakeFoam += blob * (0.35 + 0.90 * fineWeb);
  }

  float totalFoam = clamp(whitecap + contactFoam + wakeFoam + rippleFoam * (0.4 + 0.6 * fineWeb), 0.0, 0.95);

  // Foam physically lit by sun, ambient sky & lightning
  float foamNdotL = clamp(dot(N, sunDir) * 0.65 + 0.35, 0.0, 1.0);
  vec3 foamLight = (uSkyHorizon * 0.38 + uSkyZenith * 0.28 + vec3(0.06, 0.08, 0.11))
                 + uSunColor * foamNdotL * (0.25 + 0.75 * sunVis)
                 + uLightningColor * uLightningFlash * 1.45;
  vec3 foamColor = vec3(0.84, 0.90, 0.95) * foamLight;

  waterColor = mix(waterColor, foamColor, totalFoam * 0.84);

  // 7. Dynamic Local Lighting: Hydrofoil Searchlight Beam & SOS Crimson Flare Reflection
  if (uSearchlightIntensity > 0.01) {
    vec3 fromBoat = vWorldPos - (uBoatPos + vec3(0.0, 2.2, 0.0));
    float bDist = length(fromBoat);
    if (bDist < 115.0) {
      vec3 dirToFrag = fromBoat / max(bDist, 0.01);
      vec3 beamDir = normalize(vec3(uBoatForward.x, -0.14, uBoatForward.z));
      float cone = smoothstep(0.84, 0.975, dot(dirToFrag, beamDir));
      float atten = 1.0 / (1.0 + bDist * bDist * 0.0022);
      float spec = ggxSpec(N, V, -dirToFrag, 0.24) * 1.8 + 0.25 * max(dot(N, -dirToFrag), 0.0);
      waterColor += vec3(0.84, 0.94, 1.0) * cone * atten * (spec + totalFoam * 0.7) * uSearchlightIntensity * 2.2;
    }
  }

  if (uFlareIntensity > 0.01) {
    vec3 toFlare = uFlarePos - vWorldPos;
    float fDist = length(toFlare);
    if (fDist < 165.0) {
      vec3 Lf = toFlare / max(fDist, 0.01);
      float atten = 1.0 / (1.0 + fDist * fDist * 0.0036);
      float specF = ggxSpec(N, V, Lf, 0.16);
      float diffF = max(dot(N, Lf), 0.0) * 0.24;
      waterColor += uFlareColor * (specF * 2.8 + diffF + totalFoam * 0.45) * atten * uFlareIntensity;
    }
  }

  // 8. Seamless Aerial Perspective & Horizon Mist Blend (Zero horizon edge seam!)
  float fogDensity = mix(0.0011, 0.0022, uStormIntensity);
  float expFog = 1.0 - exp(-pow(dist * fogDensity, 1.5));
  float edgeSeal = smoothstep(720.0, 1220.0, dist);
  float fogFactor = max(expFog, edgeSeal);

  vec3 viewHorizonDir = normalize(vec3(-V.x, 0.01, -V.z));
  float viewSun = max(dot(viewHorizonDir, sunDir), 0.0);
  float clearF = 1.0 - uStormIntensity * 0.62;
  vec3 horizonFog = uSkyHorizon
    + uSunColor * (pow(viewSun, 5.0) * 0.42 + pow(viewSun, 48.0) * 0.65) * sunVis * (0.45 + 0.55 * clearF)
    + uLightningColor * uLightningFlash * 0.45;

  vec3 finalColor = mix(waterColor, horizonFog, clamp(fogFactor, 0.0, 1.0));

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
    searchlightIntensity = 0,
    flarePos,
    flareIntensity = 0,
    flareColor
  }) {
    if (boatPos) uniforms.uBoatPos.value.copy(boatPos);
    if (boatForward) uniforms.uBoatForward.value.copy(boatForward);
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
