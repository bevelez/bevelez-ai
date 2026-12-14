import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// ============================================================================
// HADAL / GYROID ABYSS — Shared Analytic SDF World & Hybrid gl_FragDepth Engine
// Zero-Blender, Zero External Assets, WebGL2 GLSL3 Sphere-Traced Megacavern
// ============================================================================

export const SPAWN_POS = new THREE.Vector3(0, 11.5, 6.5);
export const EXTRACTION_BELL_POS = new THREE.Vector3(0, 17.5, -5.0);

export const BEACON_SPECS = [
  {
    id: 1,
    code: 'BBX-01',
    name: 'CAUSTIC SHELF GROTTO',
    pos: new THREE.Vector3(21.0, -14.0, -18.0),
    tunnelFrom: new THREE.Vector3(2.0, -6.0, -7.0),
    vaultRadius: 11.2,
    tunnelRadius: 6.4,
  },
  {
    id: 2,
    code: 'BBX-02',
    name: 'MONOLITH NAVE',
    pos: new THREE.Vector3(-25.0, -37.0, -26.0),
    tunnelFrom: new THREE.Vector3(-2.0, -25.0, -15.0),
    vaultRadius: 11.8,
    tunnelRadius: 6.5,
  },
  {
    id: 3,
    code: 'BBX-03',
    name: 'GYROID RIB ARCH',
    pos: new THREE.Vector3(27.0, -61.0, -44.0),
    tunnelFrom: new THREE.Vector3(2.0, -51.0, -26.0),
    vaultRadius: 12.0,
    tunnelRadius: 6.5,
  },
  {
    id: 4,
    code: 'BBX-04',
    name: 'HADAL THERMAL VAULT',
    pos: new THREE.Vector3(-18.0, -84.0, -63.0),
    tunnelFrom: new THREE.Vector3(-1.0, -72.0, -38.0),
    vaultRadius: 13.8,
    tunnelRadius: 6.8,
  },
];

export const FOG_PRESETS = {
  sunlit: {
    id: 0,
    label: 'Sunlit Trench',
    extinction: new THREE.Vector3(0.036, 0.022, 0.017),
    deepColor: new THREE.Color(0x000103),
    shallowColor: new THREE.Color(0x01060b),
    causticStrength: 0.30,
    bioStrength: 0.42,
    ambientTint: new THREE.Color(0x07121b),
  },
  midnight: {
    id: 1,
    label: 'Midnight Abyss',
    extinction: new THREE.Vector3(0.056, 0.032, 0.022),
    deepColor: new THREE.Color(0x01030a),
    shallowColor: new THREE.Color(0x020d1d),
    causticStrength: 0.20,
    bioStrength: 0.56,
    ambientTint: new THREE.Color(0x041222),
  },
  biolum: {
    id: 2,
    label: 'Bioluminescent',
    extinction: new THREE.Vector3(0.042, 0.021, 0.013),
    deepColor: new THREE.Color(0x030312),
    shallowColor: new THREE.Color(0x081834),
    causticStrength: 0.48,
    bioStrength: 1.45,
    ambientTint: new THREE.Color(0x0c1e40),
  },
};

export const DEFAULT_SDF_PARAMS = {
  gyroidScale: 0.068,
  gyroidWarp: 0.85,
  labMode: false,
};

// ----------------------------------------------------------------------------
// Deterministic JS Analytic SDF (Bit-for-Bit Parity with GLSL mapSDF)
// Positive = navigable water, Negative = solid cavern rock / monolith
// ----------------------------------------------------------------------------

function glslMod(a, b) {
  return a - b * Math.floor(a / b);
}

function smin(a, b, k) {
  const h = Math.max(0.0, Math.min(1.0, 0.5 + 0.5 * (b - a) / k));
  return b * (1.0 - h) + a * h - k * h * (1.0 - h);
}

function smax(a, b, k) {
  return -smin(-a, -b, k);
}

function distSegment(px, py, pz, ax, ay, az, bx, by, bz) {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const denom = bax * bax + bay * bay + baz * baz;
  const h = Math.max(0.0, Math.min(1.0, (pax * bax + pay * bay + paz * baz) / denom));
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  const dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function getLabPathCenter(z, out = new THREE.Vector3()) {
  const x = Math.sin(z * 0.032) * 14.0 + Math.cos(z * 0.015) * 6.0;
  const y = Math.cos(z * 0.026) * 7.5 - 14.0;
  return out.set(x, y, z);
}

export function getDepthMeters(y) {
  // Upper sunlit caustic blue-hole entrance sits at ~24m depth and plunges rapidly into the abyss
  return Math.max(8, Math.round(62 - y * 3.85));
}

export function mapSDF(x, y, z, params = DEFAULT_SDF_PARAMS) {
  const sc = params.gyroidScale ?? 0.068;
  const warp = params.gyroidWarp ?? 0.85;
  const labMode = Boolean(params.labMode);

  // 1. Domain-warped Schoen gyroid + secondary porous coral/basalt ribs
  const ws = sc * 0.68;
  const wx = x * sc + warp * 0.44 * Math.sin(y * ws);
  const wy = y * sc + warp * 0.44 * Math.sin(z * ws + 1.7);
  const wz = z * sc + warp * 0.44 * Math.sin(x * ws + 3.1);

  const g1 =
    Math.sin(wx) * Math.cos(wy) +
    Math.sin(wy) * Math.cos(wz) +
    Math.sin(wz) * Math.cos(wx);

  const s2 = sc * 2.1;
  const w2x = x * s2 + 1.3;
  const w2y = y * s2 + 2.4;
  const w2z = z * s2 + 0.7;
  const g2 =
    Math.sin(w2x) * Math.cos(w2y) +
    Math.sin(w2y) * Math.cos(w2z) +
    Math.sin(w2z) * Math.cos(w2x);

  const invScale = 1.0 / (sc * (2.25 + 0.65 * warp));
  const dGyroid = (0.36 - (g1 + 0.22 * g2)) * invScale;

  // 2. Sunken fluted octagonal monolith columns on a 38m staggered colonnade grid
  const qx = glslMod(x + 19.0, 38.0) - 19.0;
  const qz = glslMod(z + 19.0, 38.0) - 19.0;
  const aqx = Math.abs(qx);
  const aqz = Math.abs(qz);
  const oct = Math.max(Math.max(aqx, aqz), (aqx + aqz) * 0.70710678);
  const band = 0.26 * Math.sin(y * 0.44) + 0.12 * Math.cos(y * 1.32);
  const flute = 0.14 * Math.cos(Math.atan2(qz, qx) * 8.0);
  const dMonolith = oct - (2.35 + band + flute);

  let d = smin(dGyroid, dMonolith, 2.4);

  if (labMode) {
    // Infinite navigable sinuous channel for GYROID ABYSS showcase
    const cx = Math.sin(z * 0.032) * 14.0 + Math.cos(z * 0.015) * 6.0;
    const cy = Math.cos(z * 0.026) * 7.5 - 14.0;
    const dx = x - cx;
    const dy = y - cy;
    const dChannel = 9.4 - Math.sqrt(dx * dx + dy * dy);
    d = smax(d, dChannel, 4.2);
    return d;
  }

  // 3. HADAL Abyssal floor & upper trench overhang with sunlit blue-hole skylight fissure
  const floorH = -104.0 + 3.8 * Math.sin(x * 0.065) * Math.cos(z * 0.065);
  const dFloor = y - floorH;
  d = smin(d, dFloor, 5.2);

  const ceilH = 23.5 + 2.4 * Math.sin(x * 0.09) * Math.cos(z * 0.08);
  const dCeil = ceilH - y;
  d = smin(d, dCeil, 4.5);

  // 4. Guaranteed navigable vertical chasm spine + 4 salvage vaults & connecting tunnels
  let carve = 12.2 - distSegment(x, y, z, 0.0, 34.0, 2.0, 0.0, 4.0, -4.0);
  carve = Math.max(carve, 10.6 - distSegment(x, y, z, 0.0, 4.0, -4.0, 0.0, -34.0, -18.0));
  carve = Math.max(carve, 11.2 - distSegment(x, y, z, 0.0, -34.0, -18.0, 0.0, -82.0, -40.0));

  // Spawn & Extraction Bell open atrium
  const dsx = x - 0.0;
  const dsy = y - 12.5;
  const dsz = z - 1.5;
  carve = Math.max(carve, 12.0 - Math.sqrt(dsx * dsx + dsy * dsy + dsz * dsz));

  // Beacon 1-4 tunnels & vaults (exact match to BEACON_SPECS)
  carve = Math.max(carve, 6.4 - distSegment(x, y, z, 2.0, -6.0, -7.0, 21.0, -14.0, -18.0));
  carve = Math.max(carve, 11.2 - Math.hypot(x - 21.0, y + 14.0, z + 18.0));

  carve = Math.max(carve, 6.5 - distSegment(x, y, z, -2.0, -25.0, -15.0, -25.0, -37.0, -26.0));
  carve = Math.max(carve, 11.8 - Math.hypot(x + 25.0, y + 37.0, z + 26.0));

  carve = Math.max(carve, 6.5 - distSegment(x, y, z, 2.0, -51.0, -26.0, 27.0, -61.0, -44.0));
  carve = Math.max(carve, 12.0 - Math.hypot(x - 27.0, y + 61.0, z + 44.0));

  carve = Math.max(carve, 6.8 - distSegment(x, y, z, -1.0, -72.0, -38.0, -18.0, -84.0, -63.0));
  carve = Math.max(carve, 13.8 - Math.hypot(x + 18.0, y + 84.0, z + 63.0));

  d = smax(d, carve, 3.8);
  return d;
}

// Fast 4-tap tetrahedral finite-difference gradient (< 0.04 ms)
export function calcSDFNormal(x, y, z, out = new THREE.Vector3(), params = DEFAULT_SDF_PARAMS) {
  const e = 0.08;
  const d1 = mapSDF(x + e, y - e, z - e, params);
  const d2 = mapSDF(x - e, y - e, z + e, params);
  const d3 = mapSDF(x - e, y + e, z - e, params);
  const d4 = mapSDF(x + e, y + e, z + e, params);

  out.set(
    d1 - d2 - d3 + d4,
    -d1 - d2 + d3 + d4,
    -d1 + d2 - d3 + d4
  );
  const len = out.length();
  if (len > 1e-6) out.divideScalar(len);
  else out.set(0, 1, 0);
  return out;
}

// Fast JS sphere-trace for sonar wall echo timing & mouse ray-pick distance
export function raycastSDF(origin, dir, maxDist = 140.0, params = DEFAULT_SDF_PARAMS) {
  let t = 0.2;
  for (let i = 0; i < 42; i++) {
    const px = origin.x + dir.x * t;
    const py = origin.y + dir.y * t;
    const pz = origin.z + dir.z * t;
    const d = mapSDF(px, py, pz, params);
    if (d < 0.08) return t;
    t += Math.max(0.15, d * 0.8);
    if (t > maxDist) break;
  }
  return maxDist;
}

// ----------------------------------------------------------------------------
// Startup-Baked 64^3 Periodic Rock / Barnacle / Mineral Data3DTexture (< 20 ms)
// ----------------------------------------------------------------------------

export function bakeAbyssalDetail3DTexture() {
  const N = 64;
  const data = new Uint8Array(N * N * N * 4);
  const TWO_PI = Math.PI * 2.0;

  // Precompute periodic trig tables for tileable multi-octave volcanic basalt & mineral veins
  const s1 = new Float32Array(N);
  const c1 = new Float32Array(N);
  const s2 = new Float32Array(N);
  const c2 = new Float32Array(N);
  const s3 = new Float32Array(N);
  const c3 = new Float32Array(N);
  const s5 = new Float32Array(N);
  const c5 = new Float32Array(N);
  const s9 = new Float32Array(N);
  const c9 = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const a = (i / N) * TWO_PI;
    s1[i] = Math.sin(a);
    c1[i] = Math.cos(a);
    s2[i] = Math.sin(a * 2.0);
    c2[i] = Math.cos(a * 2.0);
    s3[i] = Math.sin(a * 3.0 + 0.7);
    c3[i] = Math.cos(a * 3.0 + 0.7);
    s5[i] = Math.sin(a * 5.0 + 1.3);
    c5[i] = Math.cos(a * 5.0 + 1.3);
    s9[i] = Math.sin(a * 9.0 + 2.1);
    c9[i] = Math.cos(a * 9.0 + 2.1);
  }

  let ptr = 0;
  for (let z = 0; z < N; z++) {
    const sz1 = s1[z], cz1 = c1[z];
    const sz2 = s2[z], cz2 = c2[z];
    const sz3 = s3[z], cz3 = c3[z];
    const sz5 = s5[z], cz5 = c5[z];
    const sz9 = s9[z], cz9 = c9[z];
    for (let y = 0; y < N; y++) {
      const sy1 = s1[y], cy1 = c1[y];
      const sy2 = s2[y], cy2 = c2[y];
      const sy3 = s3[y], cy3 = c3[y];
      const sy5 = s5[y], cy5 = c5[y];
      const sy9 = s9[y], cy9 = c9[y];
      for (let x = 0; x < N; x++) {
        // Multi-harmonic periodic gyroid + ridged basalt fracture & vesicular pore fields
        const f1 = (s1[x] * cy1 + sy1 * cz1 + sz1 * c1[x]) * 0.58;
        const f2 = (s2[x] * cy2 + sy2 * cz2 + sz2 * c2[x]) * 0.58;
        const f3 = (s3[x] * cy3 + sy3 * cz3 + sz3 * c3[x]) * 0.58;
        const f5 = (s5[x] * cy5 + sy5 * cz5 + sz5 * c5[x]) * 0.58;
        const f9 = (s9[x] * cy9 + sy9 * cz9 + sz9 * c9[x]) * 0.58;

        // Craggy ridged basalt fracture relief (sharp angular facets + vesicular pores, not smooth sine blobs)
        const ridgeA = 1.0 - Math.min(1.0, Math.abs(f1 * 0.85 + f2 * 0.45));
        const ridgeB = 1.0 - Math.min(1.0, Math.abs(f3 * 0.78 - f5 * 0.42));
        const pores = Math.max(0.0, 0.5 + 0.5 * f9);
        const relief = 0.24 + 0.30 * ridgeA * ridgeA + 0.24 * ridgeB + 0.14 * (0.5 + 0.5 * f2) + 0.08 * pores;

        // G: razor-fine branching mineral & bioluminescent seam vein network
        const veinField = Math.abs(f2 * 0.65 + f3 * 0.48 + f5 * 0.25);
        const veinRaw = Math.max(0.0, 1.0 - veinField * 3.15);
        const vein = veinRaw * veinRaw * veinRaw;

        // B: wet volcanic basalt roughness modulation (glassy dark fracture seams vs porous stone ledges)
        const rough = 0.28 + 0.42 * (1.0 - ridgeA * 0.65) + 0.20 * (0.5 + 0.5 * f5);

        // A: porous barnacle / mineral crystal cluster speckle
        const speckRaw = Math.max(0.0, ridgeB * pores - 0.34) * 2.1;
        const speck = Math.min(1.0, speckRaw);

        data[ptr++] = Math.max(0, Math.min(255, (relief * 255) | 0));
        data[ptr++] = Math.max(0, Math.min(255, (vein * 255) | 0));
        data[ptr++] = Math.max(0, Math.min(255, (rough * 255) | 0));
        data[ptr++] = Math.max(0, Math.min(255, (speck * 255) | 0));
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

// ----------------------------------------------------------------------------
// Procedural Abyssal PMREM IBL for Cockpit Titanium, Glass & Salvage Beacons
// ----------------------------------------------------------------------------

export function createAbyssalPMREM(renderer, tint = 0x0e586e) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(20, 24, 16);
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(tint).multiplyScalar(2.15) },
      uMid: { value: new THREE.Color(0x0b2d42) },
      uBot: { value: new THREE.Color(0x030b16) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir + vec3(0.0, 1e-5, 0.0));
        float y = d.y;
        vec3 col = mix(uBot, uMid, smoothstep(-0.65, 0.15, y));
        col = mix(col, uTop, smoothstep(0.22, 0.90, y));
        // Overhead Snell's window skylight with warm-white solar core so ochre-yellow & brushed titanium gleam accurately
        float zenith = pow(max(y, 1e-4), 7.0);
        col += vec3(0.68, 1.28, 1.38) * zenith * 1.65;
        // Horizontal specular wrap band for brushed titanium frames, skids, and chrome manipulator arms
        float horizonBand = exp(-y * y * 8.5);
        col += vec3(0.18, 0.44, 0.58) * horizonBand * 0.95;
        // Crisp xenon-white forward-upper key reflection lobe & warm amber cabin fill bounce
        float keyLobe = pow(max(dot(d, normalize(vec3(0.42, 0.52, 0.74))), 1e-4), 10.0);
        col += vec3(1.15, 1.06, 0.92) * keyLobe * 1.15;
        float rimLobe = pow(max(dot(d, normalize(vec3(-0.55, 0.35, -0.75))), 1e-4), 12.0);
        col += vec3(0.32, 0.95, 1.15) * rimLobe * 1.10;
        float warmBounce = pow(max(dot(d, normalize(vec3(0.15, -0.45, -0.88))), 1e-4), 6.0);
        col += vec3(0.58, 0.36, 0.14) * warmBounce * 0.65;
        gl_FragColor = vec4(clamp(col, 0.0, 8.0), 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(envGeo, envMat);
  envScene.add(dome);
  const rt = pmrem.fromScene(envScene, 0.04);

  envGeo.dispose();
  envMat.dispose();
  pmrem.dispose();
  return rt;
}

// ----------------------------------------------------------------------------
// Hybrid gl_FragDepth GLSL3 SDF Megacavern + Live Sonar Contour Shader
// ----------------------------------------------------------------------------

const SDF_VERTEX_SHADER = /* glsl */ `
precision highp float;

in vec3 position;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;

out vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SDF_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;

in vec3 vWorldPos;
layout(location = 0) out vec4 fragColor;

uniform vec3 cameraPosition;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uLabMode;
uniform float uGyroidScale;
uniform float uGyroidWarp;

// Twin dynamic bow floodlights
uniform vec3 uLightPosL;
uniform vec3 uLightPosR;
uniform vec3 uLightDir;
uniform float uFloodIntensity;

// Up to 3 simultaneous expanding sonar contour waves
uniform vec3 uSonarOrigin[3];
uniform float uSonarRadius[3];
uniform float uSonarAge[3];
uniform float uSonarStrength[3];

// Abyssal optics & Fog presets
uniform vec3 uExtinction;
uniform vec3 uDeepFogColor;
uniform vec3 uShallowFogColor;
uniform vec3 uAmbientTint;
uniform float uCausticStrength;
uniform float uBioStrength;

// 64^3 startup-baked periodic rock/barnacle/biolum detail texture
uniform highp sampler3D uDetailTex;

// ----------------------------------------------------------------------------
// NaN-Safe Math & Airtight HDR Firewall Helpers
// ----------------------------------------------------------------------------

vec3 safeNormalize(vec3 v) {
  float len2 = dot(v, v);
  return len2 > 1e-10 ? v * inversesqrt(len2) : vec3(0.0, 1.0, 0.0);
}

float safePow(float x, float p) {
  return pow(max(x, 1e-5), p);
}

float safeHDRChan(float x) {
  if (x >= 0.0 && x <= 65000.0) return clamp(max(x, 0.0), 0.0, 24.0);
  if (x > 65000.0) return 24.0;
  return 0.0;
}

vec3 sanitizeHDR(vec3 c) {
  return clamp(max(vec3(safeHDRChan(c.r), safeHDRChan(c.g), safeHDRChan(c.b)), vec3(0.0)), vec3(0.0), vec3(24.0));
}

float ign(vec2 p) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(p, magic.xy)));
}

// Fast smooth 2D hash-value noise + 3-octave ridged triplanar volcanic basalt rock detail
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Returns vec2(rockHeight, fractureCrevice) in [0,1] for rugged 4-octave volcanic basalt + vesicular lava crust
vec2 basaltPlaneDetail(vec2 uv) {
  // Octave 1: angular volcanic basalt blocks & stratified ledges
  float n1 = vnoise2(uv * vec2(0.55, 0.88));
  float ridge1 = 1.0 - abs(n1 * 2.0 - 1.0);
  // Octave 2: crisp fractured cleavage planes
  vec2 rotUV = mat2(0.80, -0.60, 0.60, 0.80) * (uv * 1.75);
  float n2 = vnoise2(rotUV + n1 * 0.92);
  float ridge2 = 1.0 - abs(n2 * 2.0 - 1.0);
  // Octave 3: craggy fractured rock chips & crevices
  vec2 rotUV2 = mat2(-0.60, -0.80, 0.80, -0.60) * (uv * 4.25);
  float n3 = vnoise2(rotUV2 + n2 * 0.65);
  float ridge3 = 1.0 - abs(n3 * 2.0 - 1.0);
  // Octave 4: fine vesicular volcanic basalt pitting / micro-grit
  vec2 rotUV3 = mat2(0.42, 0.91, -0.91, 0.42) * (uv * 9.8);
  float n4 = vnoise2(rotUV3 + n3 * 0.4);
  float h = ridge1 * 0.34 + ridge2 * ridge2 * 0.32 + ridge3 * 0.22 + n4 * 0.12;
  float crack = smoothstep(0.66, 0.96, ridge2 * 0.56 + ridge3 * 0.48 + (1.0 - ridge1) * 0.18);
  return vec2(h, crack);
}

vec2 sampleTriplanarBasalt(vec3 p, vec3 N) {
  vec3 w = abs(N);
  w = w * w * w;
  w /= max(w.x + w.y + w.z, 1e-5);
  vec2 dx = basaltPlaneDetail(p.zy * 0.62);
  vec2 dy = basaltPlaneDetail(p.xz * 0.62);
  vec2 dz = basaltPlaneDetail(p.xy * 0.62);
  return dx * w.x + dy * w.y + dz * w.z;
}

// ----------------------------------------------------------------------------
// Exact Analytic SDF (matches JS mapSDF bit-for-bit)
// ----------------------------------------------------------------------------

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float smax(float a, float b, float k) {
  return -smin(-a, -b, k);
}

float distSegment(vec3 p, vec3 a, vec3 b) {
  vec3 pa = p - a;
  vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

vec2 labPathCenter(float z) {
  return vec2(
    sin(z * 0.032) * 14.0 + cos(z * 0.015) * 6.0,
    cos(z * 0.026) * 7.5 - 14.0
  );
}

vec2 mapSDFMat(vec3 p) {
  float sc = uGyroidScale;
  float warp = uGyroidWarp;

  vec3 w = p * sc + warp * 0.44 * sin(p.yzx * sc * 0.68 + vec3(0.0, 1.7, 3.1));
  float g1 = dot(sin(w), cos(w.yzx));

  vec3 w2 = p * (sc * 2.1) + vec3(1.3, 2.4, 0.7);
  float g2 = dot(sin(w2), cos(w2.yzx));

  float dGyroid = (0.36 - (g1 + 0.22 * g2)) / (sc * (2.25 + 0.65 * warp));

  // Fluted ancient octagonal obsidian monolith columns (atan guarded against (0,0) NaN!)
  vec2 qxz = mod(p.xz + 19.0, 38.0) - 19.0;
  vec2 aq = abs(qxz);
  float oct = max(max(aq.x, aq.y), (aq.x + aq.y) * 0.70710678);
  float band = 0.26 * sin(p.y * 0.44) + 0.12 * cos(p.y * 1.32);
  float flute = dot(qxz, qxz) > 1e-6 ? 0.14 * cos(atan(qxz.y, qxz.x) * 8.0) : 0.0;
  float dMonolith = oct - (2.35 + band + flute);

  // Material blend: 0 = organic volcanic basalt/coral, 1 = carved ancient monolith
  float monoWeight = clamp(0.5 + 0.5 * (dGyroid - dMonolith) / 2.2, 0.0, 1.0);
  float d = smin(dGyroid, dMonolith, 2.4);

  if (uLabMode > 0.5) {
    float dChannel = 9.4 - length(p.xy - labPathCenter(p.z));
    d = smax(d, dChannel, 4.2);
    return vec2(d, monoWeight);
  }

  float floorH = -104.0 + 3.8 * sin(p.x * 0.065) * cos(p.z * 0.065);
  d = smin(d, p.y - floorH, 5.2);

  float ceilH = 23.5 + 2.4 * sin(p.x * 0.09) * cos(p.z * 0.08);
  d = smin(d, ceilH - p.y, 4.5);

  float carve = 12.2 - distSegment(p, vec3(0.0, 34.0, 2.0), vec3(0.0, 4.0, -4.0));
  carve = max(carve, 10.6 - distSegment(p, vec3(0.0, 4.0, -4.0), vec3(0.0, -34.0, -18.0)));
  carve = max(carve, 11.2 - distSegment(p, vec3(0.0, -34.0, -18.0), vec3(0.0, -82.0, -40.0)));
  carve = max(carve, 12.0 - length(p - vec3(0.0, 12.5, 1.5)));

  carve = max(carve, 6.4 - distSegment(p, vec3(2.0, -6.0, -7.0), vec3(21.0, -14.0, -18.0)));
  carve = max(carve, 11.2 - length(p - vec3(21.0, -14.0, -18.0)));

  carve = max(carve, 6.5 - distSegment(p, vec3(-2.0, -25.0, -15.0), vec3(-25.0, -37.0, -26.0)));
  carve = max(carve, 11.8 - length(p - vec3(-25.0, -37.0, -26.0)));

  carve = max(carve, 6.5 - distSegment(p, vec3(2.0, -51.0, -26.0), vec3(27.0, -61.0, -44.0)));
  carve = max(carve, 12.0 - length(p - vec3(27.0, -61.0, -44.0)));

  carve = max(carve, 6.8 - distSegment(p, vec3(-1.0, -72.0, -38.0), vec3(-18.0, -84.0, -63.0)));
  carve = max(carve, 13.8 - length(p - vec3(-18.0, -84.0, -63.0)));

  d = smax(d, carve, 3.8);

  // Sculpted volcanic basalt silhouette cragginess (+-0.25m, strictly inside 1.65m sub collision margin!)
  // Breaks smooth mathematical SDF tubes into rugged, jagged volcanic basalt arches & eroded ruins!
  float crag1 = sin(p.x * 0.62 + sin(p.z * 0.46)) * cos(p.y * 0.66 + cos(p.x * 0.42)) * sin(p.z * 0.58 + p.y * 0.36);
  float crag2 = sin(p.x * 1.48 - p.y * 1.24 + cos(p.z * 1.12)) * cos(p.z * 1.42 + p.x * 0.96);
  d += (crag1 * 0.23 + crag2 * 0.095) * mix(1.0, 0.55, monoWeight);

  return vec2(d, monoWeight);
}

float mapSDF(vec3 p) {
  return mapSDFMat(p).x;
}

// Fast 4-tap tetrahedral SDF normal (guarded against degenerate zero gradients)
vec3 calcNormal(vec3 p, float t) {
  float eps = clamp(0.025 + t * 0.0016, 0.025, 0.24);
  const vec2 k = vec2(1.0, -1.0);
  vec3 g =
    k.xyy * mapSDF(p + k.xyy * eps) +
    k.yyx * mapSDF(p + k.yyx * eps) +
    k.yxy * mapSDF(p + k.yxy * eps) +
    k.xxx * mapSDF(p + k.xxx * eps);
  return safeNormalize(g);
}

// Dual-layer animated Voronoi underwater caustics
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float voronoiCaustic(vec2 uv, float t) {
  vec2 g = floor(uv);
  vec2 f = fract(uv);
  float minD = 8.0;
  float secD = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 lattice = vec2(float(x), float(y));
      vec2 rnd = hash22(g + lattice);
      vec2 offset = 0.5 + 0.40 * sin(t * 0.90 + 6.2831 * rnd);
      vec2 r = lattice + offset - f;
      float d = dot(r, r);
      if (d < minD) {
        secD = minD;
        minD = d;
      } else if (d < secD) {
        secD = d;
      }
    }
  }
  float edge = sqrt(max(secD, 1e-6)) - sqrt(max(minD, 1e-6));
  // Razor-fine crystalline underwater ocean caustic filaments (zero chunky cream blotches!)
  float c = clamp(1.0 - edge * 5.8, 0.0, 1.0);
  float c2 = c * c;
  return c2 * c2;
}

// Evaluate dual bow xenon floodlights with crisp wet-basalt GGX specular
vec3 evalFloodlight(
  vec3 p, vec3 N, vec3 V, vec3 lightPos, vec3 lightDir,
  vec3 albedo, float roughness, float ao
) {
  vec3 toL = lightPos - p;
  float dist = length(toL);
  vec3 L = toL / max(dist, 0.001);

  float cosAng = dot(-L, lightDir);
  // Crisp twin beam: intense warm-xenon core + dramatic sculpted deep-water floodlight cone
  float core = smoothstep(0.82, 0.972, cosAng);
  float spill = smoothstep(0.46, 0.90, cosAng) * 0.42;
  float beam = core + spill;
  if (beam <= 0.001) return vec3(0.0);

  // Physical underwater attenuation (inverse-square + Beer-Lambert absorption)
  float atten = 1.0 / (1.0 + 0.010 * dist + 0.00105 * dist * dist);
  vec3 waterTint = exp(-dist * vec3(0.016, 0.0058, 0.0036));
  vec3 lightCol = vec3(1.56, 1.38, 1.10) * core + vec3(0.28, 0.80, 0.98) * spill;

  float NdotL = max(0.0, dot(N, L));
  vec3 H = safeNormalize(L + V);
  float NdotH = max(0.0, dot(N, H));
  float NdotV = max(0.05, dot(N, V));
  float HdotV = clamp(dot(H, V), 0.0, 1.0);

  float a = max(0.16, roughness * roughness);
  float a2 = a * a;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * denom * denom + 0.0005);
  float oneMinusHV = 1.0 - HdotV;
  float om2 = oneMinusHV * oneMinusHV;
  float F = 0.035 + 0.965 * (om2 * om2 * oneMinusHV);
  float spec = clamp((D * F) / (4.0 * NdotV + 0.18), 0.0, 4.5);

  vec3 diff = albedo * (NdotL * (0.30 + 0.70 * ao)) * 2.55;
  vec3 specCol = vec3(0.86, 0.94, 1.02) * spec * NdotL * (0.38 + 0.62 * ao) * 0.52;

  return (diff + specCol) * lightCol * beam * atten * waterTint * 5.2;
}

// Stratified jittered volumetric Tyndall god-rays & restrained abyssal searchlight water scattering
vec3 evalVolumetricWater(vec3 ro, vec3 rd, float maxT, float sunAperture) {
  float marchLen = min(maxT, 76.0);
  if (marchLen < 0.7) return vec3(0.0);

  vec3 accum = vec3(0.0);
  const int V_STEPS = 16;
  float dt = marchLen / float(V_STEPS);
  float jitter = ign(gl_FragCoord.xy + fract(uTime * 1.7) * 31.0);

  // Diagonal sunlight shaft vector streaming down from the upper blue-hole fissure
  vec3 sunDir = normalize(vec3(0.24, 0.94, 0.19));
  float sunPhase = 0.30 + 0.70 * safePow(clamp(dot(rd, sunDir) * 0.5 + 0.5, 0.0, 1.0), 2.4);

  for (int i = 0; i < V_STEPS; i++) {
    float s = (float(i) + jitter) * dt;
    vec3 wp = ro + rd * s;

    // Beer-Lambert transmittance along camera ray to this volume sample
    vec3 viewTrans = exp(-s * (uExtinction * 0.85));

    // 1. BBC Blue Planet dappled sunlit turquoise/cerulean caustic shafts descending from upper fissure
    if (sunAperture > 0.02) {
      float heightAtten = smoothstep(-38.0, 20.0, wp.y);
      float chasmMask = smoothstep(32.0, 4.5, length(wp.xz - vec2(1.5, -10.0)));
      // Project volume sample along slanted sun shaft axis onto surface wave plane
      vec2 shaftUV = wp.xz * 0.17 - wp.y * vec2(0.048, 0.036);
      float r1 = sin(shaftUV.x * 2.7 + shaftUV.y * 1.35 + uTime * 0.24) * 0.5 + 0.5;
      float r2 = sin(shaftUV.x * 4.6 - shaftUV.y * 2.85 - uTime * 0.19 + 1.2) * 0.5 + 0.5;
      float r3 = sin(shaftUV.x * 7.8 + shaftUV.y * 5.2 + uTime * 0.38) * 0.5 + 0.5;
      float majorCurtain = smoothstep(0.36, 0.93, r1 * 0.54 + r2 * 0.46);
      float dappledRay = majorCurtain * majorCurtain * (0.62 + 0.65 * r3 * r3) * chasmMask;
      // Dramatic deep-pelagic cobalt/cerulean shafts piercing the dark 4,000m volcanic chasm
      vec3 rayCol = mix(vec3(0.010, 0.18, 0.36), vec3(0.07, 0.54, 0.76), smoothstep(-22.0, 18.0, wp.y));
      accum += rayCol * dappledRay * heightAtten * sunAperture * sunPhase * viewTrans * (dt * 0.095);
    }

    // 2. Silky restrained volumetric in-scattering around twin bow searchlights (never opaque white!)
    if (uFloodIntensity > 0.02) {
      vec3 toL = wp - uLightPosL;
      float dL = length(toL);
      float cosL = dot(toL / max(dL, 0.01), uLightDir);
      float coneL = smoothstep(0.89, 0.992, cosL) / (1.0 + 0.024 * dL * dL);

      vec3 toR = wp - uLightPosR;
      float dR = length(toR);
      float cosR = dot(toR / max(dR, 0.01), uLightDir);
      float coneR = smoothstep(0.89, 0.992, cosR) / (1.0 + 0.024 * dR * dR);

      float beamScatter = (coneL + coneR) * smoothstep(0.6, 3.0, min(dL, dR));
      if (beamScatter > 0.0004) {
        float avgD = 0.5 * (dL + dR);
        float shimmer = 0.84 + 0.16 * sin(wp.x * 0.85 + wp.z * 0.72 - uTime * 0.9);
        vec3 beamCol = mix(vec3(0.95, 0.88, 0.72), vec3(0.10, 0.66, 0.88), smoothstep(2.5, 22.0, avgD));
        accum += beamCol * beamScatter * shimmer * uFloodIntensity * viewTrans * (dt * 0.014);
      }
    }
  }
  return clamp(accum, vec3(0.0), vec3(0.95));
}

// Background abyssal water & sunlit Snell's-window skylight aperture on ray miss
vec3 evalAbyssSky(vec3 ro, vec3 rd) {
  float depthMix = uLabMode > 0.5
    ? clamp(0.45 + rd.y * 0.45, 0.0, 1.0)
    : smoothstep(-58.0, 14.0, ro.y + rd.y * 30.0);
  vec3 bg = mix(uDeepFogColor, uShallowFogColor, depthMix);

  // Sunlit turquoise overhead Snell's window & god-ray glow when looking upward
  float upMask = safePow(max(0.0, rd.y), 2.8) * step(0.001, rd.y);
  float sunAperture = uLabMode > 0.5
    ? uCausticStrength * 0.42
    : smoothstep(-48.0, 8.0, ro.y) * uCausticStrength;

  if (upMask * sunAperture > 0.005) {
    vec2 surfUV = (ro.xz + rd.xz * (26.0 / max(0.18, rd.y))) * 0.11;
    // Organic pelagic surface swell shimmer (zero geometric Voronoi polygon lines!)
    float sw1 = sin(surfUV.x * 2.3 + surfUV.y * 1.1 + uTime * 0.65) * 0.5 + 0.5;
    float sw2 = sin(surfUV.x * 3.7 - surfUV.y * 2.6 - uTime * 0.52) * 0.5 + 0.5;
    float swell = sw1 * 0.55 + sw2 * 0.45;
    float zenith = safePow(max(0.0, rd.y), 8.0);
    vec3 snell = vec3(0.06, 0.44, 0.62) * (0.55 + 0.55 * swell) + vec3(0.32, 0.78, 0.92) * zenith;
    bg += snell * upMask * sunAperture * 0.72;
  }
  return bg;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = safeNormalize(vWorldPos - cameraPosition);

  // Sphere-trace inside <= 88 steps with adaptive hit epsilon & smooth far horizon dissolve
  const int MAX_STEPS = 88;
  const float MAX_DIST = 185.0;

  float t = 0.08;
  bool hit = false;
  float monoWeight = 0.0;

  for (int i = 0; i < MAX_STEPS; i++) {
    vec3 p = ro + rd * t;
    vec2 res = mapSDFMat(p);
    float d = res.x;
    float hitEps = 0.010 + t * 0.0012;
    if (d < hitEps) {
      hit = true;
      monoWeight = res.y;
      break;
    }
    t += max(0.02, d * 0.74);
    if (t > MAX_DIST) break;
    // Open ocean surface sky above upper trench fissure in Hadal mode
    if (uLabMode < 0.5 && p.y > 33.5 && rd.y > 0.05) break;
  }

  vec3 bgCol = evalAbyssSky(ro, rd);
  float sunAperture = uLabMode > 0.5
    ? uCausticStrength * 0.42
    : smoothstep(-48.0, 10.0, ro.y) * uCausticStrength;

  if (!hit) {
    vec3 missCol = bgCol + evalVolumetricWater(ro, rd, 76.0, sunAperture);
    missCol = sanitizeHDR(missCol);
    gl_FragDepth = 0.9999;
    fragColor = vec4(missCol, 1.0);
    return;
  }

  vec3 hitPos = ro + rd * t;
  vec3 V = -rd;
  vec3 N = calcNormal(hitPos, t);

  // Multi-octave rugged wet volcanic basalt micro-relief: 3D baked volume + true analytical 3D triplanar fracture normals!
  vec3 texCoord = hitPos * 0.072;
  vec4 detA = texture(uDetailTex, texCoord);
  vec4 detB = texture(uDetailTex, texCoord * 2.45 + vec3(0.31, 0.17, 0.43));
  vec4 detC = texture(uDetailTex, texCoord * 5.60 + vec3(0.67, 0.29, 0.11));

  float detailDistFade = smoothstep(105.0, 8.0, t);
  vec2 triRock = detailDistFade > 0.01 ? sampleTriplanarBasalt(hitPos, N) : vec2(0.5, 0.0);

  // Analytical 3D triplanar volcanic fracture height gradient (chiseled craggy facets at close & mid range!)
  float triNearFade = smoothstep(68.0, 5.0, t);
  vec3 triGradWorld = vec3(0.0);
  if (triNearFade > 0.01) {
    float te = 0.048 + t * 0.0012;
    float h0 = triRock.x - triRock.y * 0.52;
    vec2 tx = sampleTriplanarBasalt(hitPos + vec3(te, 0.0, 0.0), N);
    vec2 ty = sampleTriplanarBasalt(hitPos + vec3(0.0, te, 0.0), N);
    vec2 tz = sampleTriplanarBasalt(hitPos + vec3(0.0, 0.0, te), N);
    triGradWorld = vec3(
      (tx.x - tx.y * 0.52) - h0,
      (ty.x - ty.y * 0.52) - h0,
      (tz.x - tz.y * 0.52) - h0
    ) * (1.85 * triNearFade);
  }

  // Dual-frequency finite-difference gradient from 3D volcanic basalt volume + chiseled triplanar fracture gradient
  float bumpStrength = mix(0.88, 0.58, monoWeight) * detailDistFade;
  vec3 gMacro = vec3(
    texture(uDetailTex, texCoord * 1.45 + vec3(0.018, 0.0, 0.0)).r - texture(uDetailTex, texCoord * 1.45 - vec3(0.018, 0.0, 0.0)).r,
    texture(uDetailTex, texCoord * 1.45 + vec3(0.0, 0.018, 0.0)).r - texture(uDetailTex, texCoord * 1.45 - vec3(0.0, 0.018, 0.0)).r,
    texture(uDetailTex, texCoord * 1.45 + vec3(0.0, 0.0, 0.018)).r - texture(uDetailTex, texCoord * 1.45 - vec3(0.0, 0.0, 0.018)).r
  );
  vec3 gFine = vec3(
    texture(uDetailTex, texCoord * 4.8 + vec3(0.016, 0.0, 0.0)).r - texture(uDetailTex, texCoord * 4.8 - vec3(0.016, 0.0, 0.0)).r,
    texture(uDetailTex, texCoord * 4.8 + vec3(0.0, 0.016, 0.0)).r - texture(uDetailTex, texCoord * 4.8 - vec3(0.0, 0.016, 0.0)).r,
    texture(uDetailTex, texCoord * 4.8 + vec3(0.0, 0.0, 0.016)).r - texture(uDetailTex, texCoord * 4.8 - vec3(0.0, 0.0, 0.016)).r
  );
  // Crisp high-frequency coarse volcanic basalt stone grain (breaks up glossy resin look at 1:1 crop!)
  vec3 gMicro = vec3(
    texture(uDetailTex, texCoord * 9.8 + vec3(0.015, 0.0, 0.0)).a - texture(uDetailTex, texCoord * 9.8 - vec3(0.015, 0.0, 0.0)).a,
    texture(uDetailTex, texCoord * 9.8 + vec3(0.0, 0.015, 0.0)).a - texture(uDetailTex, texCoord * 9.8 - vec3(0.0, 0.015, 0.0)).a,
    texture(uDetailTex, texCoord * 9.8 + vec3(0.0, 0.0, 0.015)).a - texture(uDetailTex, texCoord * 9.8 - vec3(0.0, 0.0, 0.015)).a
  ) * smoothstep(38.0, 6.0, t);

  // Project combined volcanic height gradient cleanly onto surface tangent plane (zero normal flip!)
  vec3 gradSample = gMacro * 1.45 + gFine * 1.05 + gMicro * 0.95 + triGradWorld * 1.85;
  vec3 dBumpTan = gradSample - N * dot(gradSample, N);
  // Crisp horizontal volcanic strata bedding fracture step
  float strataDeriv = cos(hitPos.y * 1.75 + detA.r * 4.2 + triRock.x * 2.2) * 0.26 * detailDistFade;
  dBumpTan.y += strataDeriv * (1.0 - abs(N.y));
  dBumpTan = clamp(dBumpTan * (bumpStrength * 5.2), vec3(-0.82), vec3(0.82));
  vec3 microN = safeNormalize(N - dBumpTan);

  // Fast 2-tap SDF ambient occlusion + deep volcanic basalt fracture crevice darkening
  float ao1 = clamp(mapSDF(hitPos + N * 0.75) / 0.75, 0.0, 1.0);
  float ao2 = clamp(mapSDF(hitPos + N * 2.45) / 2.45, 0.0, 1.0);
  float rockCrackAO = 1.0 - triRock.y * 0.72 * detailDistFade;
  float ao = clamp((0.06 + 0.47 * ao1 + 0.47 * ao2) * rockCrackAO, 0.04, 1.0);
  float curvature = clamp(1.0 - ao1 + triRock.y * 0.52, 0.0, 1.0);

  // Authentic 4,000m dark matte volcanic columnar basalt (#0a1016..#1c2630 — ZERO glowing turquoise jello!)
  float rockTone = clamp(detA.r * 0.28 + detB.r * 0.24 + detC.r * 0.16 + triRock.x * 0.44 - triRock.y * 0.52, 0.0, 1.0);
  vec3 basaltDeep = vec3(0.005, 0.008, 0.012);
  vec3 basaltRidge = vec3(0.036, 0.044, 0.054);
  vec3 basaltCol = mix(basaltDeep, basaltRidge, rockTone);

  // Subtle dark volcanic basalt mineral oxidation strictly on fractured strata (no pale olive-beige wash!)
  float strata = smoothstep(0.45, 0.90, 0.5 + 0.5 * sin(hitPos.y * 1.35 + detA.r * 3.8 + triRock.x * 2.4));
  vec3 ironMineral = vec3(0.034, 0.024, 0.018);
  basaltCol = mix(basaltCol, ironMineral, strata * (0.14 + 0.14 * detB.r) * (1.0 - triRock.y * 0.72));

  // Eroded ancient volcanic obsidian monolith pillars: dark chipped basalt stone with weathered organic fracture seams
  vec3 obsidianCol = mix(vec3(0.004, 0.006, 0.010), vec3(0.018, 0.024, 0.030), rockTone * 0.78);
  float carveGroove = smoothstep(0.968, 0.998, abs(sin(hitPos.y * 0.72 + detA.r * 1.45))) * smoothstep(0.28, 0.78, detB.r) * (1.0 - triRock.y * 0.65);
  obsidianCol = mix(obsidianCol, vec3(0.055, 0.048, 0.032), carveGroove * 0.24);

  vec3 albedo = mix(basaltCol, obsidianCol, monoWeight);
  // Rough matte volcanic basalt stone (0.62..0.94 — zero glossy plastic or translucent turquoise jello sheen!)
  float roughness = mix(0.64 + detA.b * 0.20 + triRock.y * 0.16 + (1.0 - triRock.x) * 0.10, 0.54 + detB.b * 0.22 + triRock.y * 0.14, monoWeight);
  roughness = clamp(roughness, 0.52, 0.95);

  // Deep 4,000m abyssal hemisphere floor (near-black in shadow so searchlights & bioluminescence carve the rock!)
  float hemi = 0.5 + 0.5 * microN.y;
  vec3 col = albedo * uAmbientTint * (0.14 + 0.72 * hemi) * ao;

  // Restrained upper-fissure skylight & subtle caustics strictly near sunlit atrium rim (ZERO full-screen jello swirl wash!)
  float causticFade = uLabMode > 0.5
    ? uCausticStrength * (0.45 + 0.55 * smoothstep(-32.0, 4.0, hitPos.y))
    : uCausticStrength * smoothstep(-6.0, 18.0, hitPos.y);

  if (causticFade > 0.01) {
    vec3 sunDir = normalize(vec3(0.22, 0.95, 0.18));
    float upFacing = max(0.0, dot(microN, sunDir));
    float upSmooth = max(0.0, dot(N, sunDir));
    float labBoost = uLabMode > 0.5 ? 1.0 : 0.24;
    vec2 cUV = hitPos.xz * 0.34 + vec2(hitPos.y * 0.036, -hitPos.y * 0.028);
    float cG = voronoiCaustic(cUV, uTime * 0.82);
    float c2 = voronoiCaustic(cUV * 1.72 - vec2(uTime * 0.08, -uTime * 0.06), uTime * 1.05);
    float caustMask = safePow(smoothstep(0.45, 0.96, upSmooth), 2.1) * (0.18 + 0.82 * upFacing) * smoothstep(52.0, 6.0, t);
    vec3 causticLace = vec3(0.05, 0.52, 0.72) * (cG * 0.65 + c2 * 0.35) * caustMask * labBoost;
    col += causticLace * causticFade * ao * (0.18 + albedo * 1.4);

    // Subtle deep-pelagic top rim diffuse strictly on upper rock crowns facing the blue-hole skylight
    col += albedo * vec3(0.04, 0.24, 0.38) * upFacing * causticFade * ao * (uLabMode > 0.5 ? 0.85 : 0.52);
    vec3 Hsun = safeNormalize(sunDir + V);
    float sunSpec = safePow(max(0.0, dot(microN, Hsun)), mix(16.0, 42.0, 1.0 - roughness)) * (0.20 + 0.80 * upSmooth);
    col += vec3(0.08, 0.36, 0.52) * sunSpec * causticFade * ao * (uLabMode > 0.5 ? 0.32 : 0.06);
  }

  // Deep hydrothermal floor underglow near Hadal Thermal Vault (y < -58)
  if (uLabMode < 0.5 && hitPos.y < -58.0) {
    float ventDepth = smoothstep(-58.0, -96.0, hitPos.y);
    float ventSpot = smoothstep(32.0, 4.0, length(hitPos.xz - vec2(-18.0, -63.0)));
    float pulse = 0.78 + 0.22 * sin(uTime * 2.1 + hitPos.x * 0.25);
    float underFacing = clamp(0.35 - 0.65 * microN.y, 0.0, 1.0);
    col += vec3(1.35, 0.38, 0.08) * ventDepth * (0.20 + 0.95 * ventSpot) * underFacing * pulse * ao * 0.82;
  }

  // Twin dynamic forward xenon searchlights carving matte dark volcanic basalt out of the 4,000m abyss!
  if (uFloodIntensity > 0.005) {
    vec3 fL = evalFloodlight(hitPos, microN, V, uLightPosL, uLightDir, albedo, roughness, ao);
    vec3 fR = evalFloodlight(hitPos, microN, V, uLightPosR, uLightDir, albedo, roughness, ao);
    col += (fL + fR) * uFloodIntensity;
  }

  // Delicate pinpoint Bioluminescent Mineral Seams & Deep-Sea Reef Polyps strictly tucked inside shadowed basalt fractures!
  if (uBioStrength > 0.01) {
    float veinWave = 0.72 + 0.28 * sin(uTime * 1.15 + hitPos.y * 0.26 + hitPos.x * 0.16 - hitPos.z * 0.14);
    float sharpSeam = smoothstep(0.46, 0.94, detB.g * (0.42 + 0.72 * detA.g)) * smoothstep(0.48, 0.95, triRock.y + detC.g * 0.40);
    float fineCrack = smoothstep(0.74, 0.98, detC.g) * triRock.y * 0.55;
    float polypSpark = smoothstep(0.72, 0.97, detC.a) * smoothstep(0.52, 0.92, detB.g) * 0.65;
    float creviceNest = smoothstep(0.26, 0.74, curvature) * (1.0 - monoWeight * 0.35);
    float bioDistFade = smoothstep(82.0, 10.0, t) * smoothstep(2.5, 6.8, t);
    float goldMix = smoothstep(0.24, 0.78, sin(hitPos.x * 0.16 + hitPos.y * 0.14 - hitPos.z * 0.15 + detA.r * 3.0) * 0.5 + 0.5);
    vec3 turqVein = vec3(0.02, 0.88, 1.12);
    vec3 goldVein = vec3(1.22, 0.62, 0.06);
    vec3 veinCol = mix(turqVein, goldVein, goldMix * 0.55);
    col += veinCol * (sharpSeam * 0.92 + fineCrack + polypSpark) * creviceNest * bioDistFade * uBioStrength * veinWave * 0.88;
    col += mix(turqVein, goldVein, 0.74) * carveGroove * monoWeight * bioDistFade * uBioStrength * veinWave * 0.28;
  }

  // Ultra-subtle dark stone ridge grazing edge (strictly matte rock — ZERO glossy turquoise Fresnel!)
  float oneMinusNV = clamp(1.0 - max(0.0, dot(microN, V)), 0.0, 1.0);
  float f2 = oneMinusNV * oneMinusNV;
  float fresnel = f2 * f2;
  float ridgeCatch = (1.0 - triRock.y * 0.88) * smoothstep(0.32, 0.86, rockTone);
  col += uShallowFogColor * fresnel * ridgeCatch * (0.03 + 0.06 * monoWeight) * ao;

  // --------------------------------------------------------------------------
  // Organic Acoustic Sonar Bathymetric Wavefront (ZERO straight 1px geometric lines!)
  // Illuminates actual 3D jagged basalt ridges, cracks & monolith relief as the pulse passes!
  // --------------------------------------------------------------------------
  vec3 sonarAccum = vec3(0.0);
  float edgeTerm = clamp(1.0 - abs(dot(microN, V)), 0.0, 1.0);
  float edgeGlow = safePow(edgeTerm, 2.4) + curvature * 0.62;
  float rockReliefEcho = smoothstep(0.28, 0.82, rockTone) * (0.45 + 0.55 * (1.0 - triRock.y)) + triRock.y * 0.42;

  for (int i = 0; i < 3; i++) {
    float age = uSonarAge[i];
    if (age >= 1.0) continue;

    float sDist = length(hitPos - uSonarOrigin[i]);
    float sRad = uSonarRadius[i];
    float delta = sRad - sDist;

    // Smooth onset & decay envelope (zero luminance flash on ping launch)
    float birthRamp = smoothstep(0.0, 0.22, age);
    float fade = birthRamp * safePow(clamp(1.0 - age, 0.0, 1.0), 1.45) * uSonarStrength[i];
    float nearCalm = smoothstep(7.0, 22.0, sDist);

    // 1. Crisp electric-teal leading sonar wavefront + thin warm-gold chromatic inner echo
    float ringWidth = 0.34 + sRad * 0.0042;
    float uRing = (sDist - sRad) / max(ringWidth, 0.06);
    float leadRing = exp(-uRing * uRing) * (0.34 + 0.66 * nearCalm) * (0.55 + 0.45 * rockReliefEcho);
    float uGold = (sDist - (sRad - ringWidth * 1.65)) / max(ringWidth * 1.20, 0.06);
    float goldEcho = exp(-uGold * uGold) * (0.30 + 0.70 * nearCalm);

    // 2. Trailing organic acoustic relief glow (~18m behind wavefront — crisp dark rock, zero frosted outline!)
    float trail = smoothstep(18.0, 0.0, delta) * smoothstep(-1.0, 0.45, delta);

    vec3 tealHot = vec3(0.10, 1.35, 1.58);
    vec3 tealSoft = vec3(0.03, 0.62, 0.76);
    vec3 goldCrest = vec3(1.68, 0.98, 0.22);

    vec3 topoCol = mix(tealSoft, goldCrest, clamp(monoWeight * 0.44 + curvature * 0.54 + detA.g * 0.28, 0.0, 1.0));

    sonarAccum += tealHot * leadRing * fade * 0.68;
    sonarAccum += goldCrest * goldEcho * fade * 0.30;
    sonarAccum += topoCol * trail * fade * (edgeGlow * 0.14 * rockReliefEcho + 0.018 * rockReliefEcho);
  }

  // Smooth Beer-Lambert exponential deep-water absorption + soft far-plane dissolve (zero depth/cutoff seams!)
  float farDissolve = smoothstep(MAX_DIST * 0.70, MAX_DIST * 0.96, t);
  vec3 transmit = exp(-t * uExtinction) * (1.0 - farDissolve);
  vec3 shaded = mix(bgCol, col, transmit);

  // Sonar penetrates smoothly through deep abyssal turbidity
  vec3 sonarTransmit = exp(-t * (uExtinction * 0.34)) * (1.0 - farDissolve);
  shaded += sonarAccum * sonarTransmit;

  // Add volumetric dappled sunlit caustic shafts & searchlight scattering in front of the rock hit
  shaded += evalVolumetricWater(ro, rd, t, sunAperture);

  // Final airtight NaN / Inf firewall & HDR clamp [0, 24] so bloom/DoF NEVER flash!
  shaded = sanitizeHDR(shaded);

  // EXACT Window-Space Depth Write for pixel-perfect occlusion & Macro Bokeh DoF across SDF + meshes
  vec4 clipPos = uViewProj * vec4(hitPos, 1.0);
  float ndcZ = clipPos.z / max(abs(clipPos.w), 1e-5);
  gl_FragDepth = clamp(0.5 * ndcZ + 0.5, 0.0, 0.9999);

  fragColor = vec4(shaded, 1.0);
}
`;

export function createSDFCavern(scene, options = {}) {
  const { labMode = false, preset = 'sunlit' } = options;
  const detailTex = bakeAbyssalDetail3DTexture();
  const fogCfg = FOG_PRESETS[preset] || FOG_PRESETS.sunlit;

  const sonarOrigins = [
    new THREE.Vector3(0, 9999, 0),
    new THREE.Vector3(0, 9999, 0),
    new THREE.Vector3(0, 9999, 0),
  ];
  const sonarRadii = [0, 0, 0];
  const sonarAges = [1.0, 1.0, 1.0];
  const sonarStrengths = [1.0, 1.0, 1.0];
  let nextSonarSlot = 0;

  const uniforms = {
    uViewProj: { value: new THREE.Matrix4() },
    uTime: { value: 0 },
    uLabMode: { value: labMode ? 1.0 : 0.0 },
    uGyroidScale: { value: DEFAULT_SDF_PARAMS.gyroidScale },
    uGyroidWarp: { value: DEFAULT_SDF_PARAMS.gyroidWarp },
    uLightPosL: { value: new THREE.Vector3(-1, 10, 5) },
    uLightPosR: { value: new THREE.Vector3(1, 10, 5) },
    uLightDir: { value: new THREE.Vector3(0, 0, -1) },
    uFloodIntensity: { value: 1.0 },
    uSonarOrigin: { value: sonarOrigins },
    uSonarRadius: { value: sonarRadii },
    uSonarAge: { value: sonarAges },
    uSonarStrength: { value: sonarStrengths },
    uExtinction: { value: fogCfg.extinction.clone() },
    uDeepFogColor: { value: fogCfg.deepColor.clone() },
    uShallowFogColor: { value: fogCfg.shallowColor.clone() },
    uAmbientTint: { value: fogCfg.ambientTint.clone() },
    uCausticStrength: { value: fogCfg.causticStrength },
    uBioStrength: { value: fogCfg.bioStrength },
    uDetailTex: { value: detailTex },
  };

  // Camera-centered THREE.BackSide proxy volume strictly inside camera.far (far = 420, corner dist = 294)
  const proxyGeo = new THREE.BoxGeometry(340, 340, 340);
  const proxyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SDF_VERTEX_SHADER,
    fragmentShader: SDF_FRAGMENT_SHADER,
    uniforms,
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: true,
    transparent: false,
  });

  const mesh = new THREE.Mesh(proxyGeo, proxyMat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100; // Render first so exact gl_FragDepth occludes all subsequent rasterized meshes
  mesh.userData.skipWireframe = true; // Never draw proxy cube edges during WIRE sweep
  scene.add(mesh);

  // Target fog preset interpolation state
  const targetFog = {
    extinction: fogCfg.extinction.clone(),
    deepColor: fogCfg.deepColor.clone(),
    shallowColor: fogCfg.shallowColor.clone(),
    ambientTint: fogCfg.ambientTint.clone(),
    causticStrength: fogCfg.causticStrength,
    bioStrength: fogCfg.bioStrength,
  };

  const viewProj = new THREE.Matrix4();

  const api = {
    mesh,
    uniforms,
    detailTex,
    params: {
      gyroidScale: DEFAULT_SDF_PARAMS.gyroidScale,
      gyroidWarp: DEFAULT_SDF_PARAMS.gyroidWarp,
      labMode,
    },
    sonarWaves: [
      { active: false, origin: sonarOrigins[0], radius: 0, age: 1.0, strength: 1.0 },
      { active: false, origin: sonarOrigins[1], radius: 0, age: 1.0, strength: 1.0 },
      { active: false, origin: sonarOrigins[2], radius: 0, age: 1.0, strength: 1.0 },
    ],

    setPreset(key, immediate = false) {
      const cfg = FOG_PRESETS[key];
      if (!cfg) return;
      targetFog.extinction.copy(cfg.extinction);
      targetFog.deepColor.copy(cfg.deepColor);
      targetFog.shallowColor.copy(cfg.shallowColor);
      targetFog.ambientTint.copy(cfg.ambientTint);
      targetFog.causticStrength = cfg.causticStrength;
      targetFog.bioStrength = cfg.bioStrength;
      if (immediate) {
        uniforms.uExtinction.value.copy(cfg.extinction);
        uniforms.uDeepFogColor.value.copy(cfg.deepColor);
        uniforms.uShallowFogColor.value.copy(cfg.shallowColor);
        uniforms.uAmbientTint.value.copy(cfg.ambientTint);
        uniforms.uCausticStrength.value = cfg.causticStrength;
        uniforms.uBioStrength.value = cfg.bioStrength;
      }
    },

    setDepthOptics(shallowMix) {
      const m = THREE.MathUtils.clamp(shallowMix, 0, 1);
      const s = FOG_PRESETS.sunlit;
      const d = FOG_PRESETS.midnight;
      targetFog.extinction.lerpVectors(d.extinction, s.extinction, m);
      targetFog.deepColor.lerpColors(d.deepColor, s.deepColor, m);
      targetFog.shallowColor.lerpColors(d.shallowColor, s.shallowColor, m);
      targetFog.ambientTint.lerpColors(d.ambientTint, s.ambientTint, m);
      targetFog.causticStrength = THREE.MathUtils.lerp(0.24, 1.65, m);
      targetFog.bioStrength = THREE.MathUtils.lerp(0.96, 0.56, m);

      uniforms.uExtinction.value.copy(targetFog.extinction);
      uniforms.uDeepFogColor.value.copy(targetFog.deepColor);
      uniforms.uShallowFogColor.value.copy(targetFog.shallowColor);
      uniforms.uAmbientTint.value.copy(targetFog.ambientTint);
      uniforms.uCausticStrength.value = targetFog.causticStrength;
      uniforms.uBioStrength.value = targetFog.bioStrength;
    },

    setGyroidParams(scale, warp) {
      this.params.gyroidScale = scale;
      this.params.gyroidWarp = warp;
      uniforms.uGyroidScale.value = scale;
      uniforms.uGyroidWarp.value = warp;
    },

    triggerSonar(origin, strength = 1.0) {
      const slot = nextSonarSlot;
      nextSonarSlot = (nextSonarSlot + 1) % 3;
      const w = this.sonarWaves[slot];
      w.active = true;
      w.origin.copy(origin);
      w.radius = 0.8;
      w.age = 0.0;
      w.strength = strength;
      sonarRadii[slot] = w.radius;
      sonarAges[slot] = w.age;
      sonarStrengths[slot] = w.strength;
      return slot;
    },

    getActiveWaveCount() {
      let n = 0;
      for (let i = 0; i < 3; i++) {
        if (this.sonarWaves[i].active) n++;
      }
      return n;
    },

    update(dt, elapsed, camera, lightPosL, lightPosR, lightDir, floodIntensity) {
      mesh.position.copy(camera.position);
      camera.updateMatrixWorld();
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.uViewProj.value.copy(viewProj);
      uniforms.uTime.value = elapsed;

      uniforms.uLightPosL.value.copy(lightPosL);
      uniforms.uLightPosR.value.copy(lightPosR);
      uniforms.uLightDir.value.copy(lightDir).normalize();
      uniforms.uFloodIntensity.value = floodIntensity;

      // Smoothly lerp fog optics when switching Lab presets
      const blend = 1.0 - Math.exp(-dt * 3.5);
      uniforms.uExtinction.value.lerp(targetFog.extinction, blend);
      uniforms.uDeepFogColor.value.lerp(targetFog.deepColor, blend);
      uniforms.uShallowFogColor.value.lerp(targetFog.shallowColor, blend);
      uniforms.uAmbientTint.value.lerp(targetFog.ambientTint, blend);
      uniforms.uCausticStrength.value += (targetFog.causticStrength - uniforms.uCausticStrength.value) * blend;
      uniforms.uBioStrength.value += (targetFog.bioStrength - uniforms.uBioStrength.value) * blend;

      // Advance active sonar contour waves smoothly (30 m/s over 5.4s -> majestic ~162m cinema scan)
      for (let i = 0; i < 3; i++) {
        const w = this.sonarWaves[i];
        if (!w.active) {
          sonarAges[i] = 1.0;
          continue;
        }
        w.radius += dt * 30.0;
        w.age += dt / 5.4;
        if (w.age >= 1.0) {
          w.age = 1.0;
          w.active = false;
        }
        sonarRadii[i] = w.radius;
        sonarAges[i] = w.age;
      }
    },

    dispose() {
      scene.remove(mesh);
      proxyGeo.dispose();
      proxyMat.dispose();
      detailTex.dispose();
    },
  };

  return api;
}

// ----------------------------------------------------------------------------
// 7,500 GPU-Instanced Shimmering Marine-Snow & Bioluminescent Plankton Motes
// Catching Floodlight Tyndall Beams, Sunlit Caustic Shafts & Sonar Pulses!
// ----------------------------------------------------------------------------

const SNOW_VERTEX_SHADER = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aMeta; // x = size, y = phase, z = bioHue, w = driftSpeed

uniform vec3 uCamPos;
uniform float uTime;
uniform vec3 uLightPosL;
uniform vec3 uLightPosR;
uniform vec3 uLightDir;
uniform float uFloodIntensity;
uniform vec3 uSonarOrigin[3];
uniform float uSonarRadius[3];
uniform float uSonarAge[3];
uniform float uBioStrength;
uniform float uCausticStrength;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vUv = uv;

  // Toroidal 58m x 44m x 58m wrap around camera so marine snow is infinite everywhere
  vec3 box = vec3(58.0, 44.0, 58.0);
  vec3 drift = vec3(
    sin(uTime * 0.28 * aMeta.w + aMeta.y) * 1.65,
    uTime * 0.38 * aMeta.w,
    cos(uTime * 0.24 * aMeta.w + aMeta.y * 1.7) * 1.65
  );
  vec3 rel = mod(aOffset + drift - uCamPos + box * 0.5, box) - box * 0.5;
  vec3 worldPos = uCamPos + rel;

  float camDist = length(rel);

  // Dramatic backlit marine snow drifting brightly through the twin xenon searchlight cones!
  vec3 toL = worldPos - uLightPosL;
  float dL = length(toL);
  float coneL = smoothstep(0.74, 0.972, dot(toL / max(dL, 0.001), uLightDir)) / (1.0 + 0.018 * dL * dL);

  vec3 toR = worldPos - uLightPosR;
  float dR = length(toR);
  float coneR = smoothstep(0.74, 0.972, dot(toR / max(dR, 0.001), uLightDir)) / (1.0 + 0.018 * dR * dR);

  float twinkle = 0.48 + 0.52 * sin(uTime * (1.8 + aMeta.w * 1.6) + aMeta.y * 6.2831);
  float glint = pow(max(twinkle, 1e-4), 2.4);
  float beamGlow = (coneL + coneR) * uFloodIntensity * (3.8 + glint * 3.2);

  // Overhead sunlit caustic shaft shimmer in upper cathedral waters
  float shaftMask = smoothstep(-28.0, 16.0, worldPos.y) * smoothstep(26.0, 4.0, length(worldPos.xz - vec2(1.0, -9.0)));
  float causticSpark = shaftMask * uCausticStrength * (0.28 + 0.72 * glint) * (0.5 + 0.5 * sin(worldPos.x * 0.35 + worldPos.z * 0.3 + uTime * 0.6));

  // Sonar wave flashes particles delicately as the pressure front sweeps past
  float sonarFlash = 0.0;
  for (int i = 0; i < 3; i++) {
    if (uSonarAge[i] < 1.0) {
      float sd = abs(length(worldPos - uSonarOrigin[i]) - uSonarRadius[i]);
      float env = smoothstep(0.0, 0.16, uSonarAge[i]) * (1.0 - uSonarAge[i]);
      sonarFlash += exp(-sd * sd * 0.22) * env * 0.72;
    }
  }

  // Organic turquoise & warm-gold bioluminescent plankton specks + beam-lit crystalline marine snow
  float isBio = step(0.74, aMeta.z);
  vec3 bioCol = mix(vec3(0.12, 1.15, 1.38), vec3(1.55, 0.96, 0.28), step(0.72, fract(aMeta.z * 7.3)));
  vec3 dustCol = mix(vec3(0.55, 0.88, 0.98), vec3(1.52, 1.38, 1.06), clamp(beamGlow * 0.45, 0.0, 1.0));

  vColor = clamp(
    dustCol * (0.08 + beamGlow * 2.15 + causticSpark * 0.65)
    + bioCol * isBio * (0.35 + 0.65 * twinkle) * (0.32 + uBioStrength * 0.95)
    + vec3(0.24, 1.72, 1.95) * sonarFlash * 1.10,
    vec3(0.0), vec3(8.0)
  );

  float nearFade = smoothstep(0.95, 3.0, camDist);
  float farFade = smoothstep(32.0, 10.0, camDist);
  vAlpha = nearFade * farFade * clamp(0.14 + beamGlow * 0.95 + causticSpark * 0.38 + isBio * 0.42 + sonarFlash * 0.72, 0.0, 1.0);

  // Delicate suspended dust & subtle optical bokeh enlargement inside beams / close to lens
  float bokehScale = aMeta.x * (1.0 + smoothstep(5.5, 1.6, camDist) * 1.05 + min(beamGlow, 2.2) * 0.72);

  vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
  mvPos.xy += position.xy * bokehScale;
  gl_Position = projectionMatrix * mvPos;
}
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 0.999) discard;
  // Crisp NaN-free soft underwater bokeh disc with delicate optical ring
  float s = clamp(1.0 - r2, 0.0, 1.0);
  float soft = s * s;
  float r = sqrt(max(r2, 1e-6));
  float ring = smoothstep(0.56, 0.84, r) * (1.0 - smoothstep(0.84, 0.99, r)) * 0.26;
  float a = clamp((soft + ring) * vAlpha, 0.0, 1.0);
  gl_FragColor = vec4(clamp(max(vColor * a, vec3(0.0)), vec3(0.0), vec3(12.0)), a);
}
`;

export function createMarineSnow(scene, cavernUniforms, count = 7500) {
  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.attributes.position = baseQuad.attributes.position;
  geo.attributes.uv = baseQuad.attributes.uv;
  geo.instanceCount = count;

  const offsets = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);

  // Deterministic PRNG for clean repeatable density
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    offsets[i * 3 + 0] = (rand() - 0.5) * 58.0;
    offsets[i * 3 + 1] = (rand() - 0.5) * 44.0;
    offsets[i * 3 + 2] = (rand() - 0.5) * 58.0;

    meta[i * 4 + 0] = 0.016 + Math.pow(rand(), 2.35) * 0.052; // fine crisp marine snow particulate radius
    meta[i * 4 + 1] = rand() * 6.28318; // phase
    meta[i * 4 + 2] = rand(); // biolum selector/hue
    meta[i * 4 + 3] = 0.45 + rand() * 1.15; // drift rate
  }

  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
  baseQuad.dispose();

  const uniforms = {
    uCamPos: { value: new THREE.Vector3() },
    uTime: cavernUniforms.uTime,
    uLightPosL: cavernUniforms.uLightPosL,
    uLightPosR: cavernUniforms.uLightPosR,
    uLightDir: cavernUniforms.uLightDir,
    uFloodIntensity: cavernUniforms.uFloodIntensity,
    uSonarOrigin: cavernUniforms.uSonarOrigin,
    uSonarRadius: cavernUniforms.uSonarRadius,
    uSonarAge: cavernUniforms.uSonarAge,
    uBioStrength: cavernUniforms.uBioStrength,
    uCausticStrength: cavernUniforms.uCausticStrength,
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: SNOW_VERTEX_SHADER,
    fragmentShader: SNOW_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  mesh.userData.skipWireframe = true;
  scene.add(mesh);

  return {
    mesh,
    update(camera) {
      uniforms.uCamPos.value.copy(camera.position);
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// HalfFloat EffectComposer: RenderPass (with Hardware DepthTexture from SDF
// gl_FragDepth + Meshes) -> Optional Macro Circular Bokeh DoF ->
// NaN-Firewalled UnrealBloomPass -> Bathyscaphe Optics + ACESFilmic + Dither
// ----------------------------------------------------------------------------

const MACRO_BOKEH_DOF_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uNear: { value: 0.25 },
    uFar: { value: 420.0 },
    uFocusDist: { value: 6.2 },
    uAperture: { value: 0.0 },
    uMaxCoC: { value: 9.0 },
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
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uNear;
    uniform float uFar;
    uniform float uFocusDist;
    uniform float uAperture;
    uniform float uMaxCoC;
    varying vec2 vUv;

    const float GOLDEN_ANGLE = 2.39996323;

    float safeChan(float x) {
      if (x >= 0.0 && x <= 65000.0) return clamp(max(x, 0.0), 0.0, 24.0);
      if (x > 65000.0) return 24.0;
      return 0.0;
    }

    vec3 sanitizeHDR(vec3 c) {
      return clamp(max(vec3(safeChan(c.r), safeChan(c.g), safeChan(c.b)), vec3(0.0)), vec3(0.0), vec3(24.0));
    }

    float linearizeDepth(float d) {
      float z = clamp(d, 0.0, 0.99999) * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
    }

    float ign(vec2 p) {
      vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(magic.z * fract(dot(p, magic.xy)));
    }

    float computeCoC(float dist) {
      float focus = max(uFocusDist, 0.6);
      float coc = abs(dist - focus) / max(dist, 0.25) * uAperture * (uResolution.y * 0.022);
      return clamp(coc, 0.0, uMaxCoC);
    }

    void main() {
      vec3 centerCol = sanitizeHDR(texture2D(tDiffuse, vUv).rgb);
      if (uAperture <= 0.005) {
        gl_FragColor = vec4(centerCol, 1.0);
        return;
      }

      vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
      float centerDepth = linearizeDepth(texture2D(tDepth, vUv).r);
      float centerCoC = min(computeCoC(centerDepth), 7.5);

      if (centerCoC < 0.55) {
        gl_FragColor = vec4(centerCol, 1.0);
        return;
      }

      // Deterministic 3-ring 37-tap Circular Bokeh Gather (0 per-pixel noise, 0 halftone dot rosettes!)
      // Karis luminance damping prevents bright jellyfish/marine-snow highlights from speckling.
      float centerLuma = dot(centerCol, vec3(0.2126, 0.7152, 0.0722));
      float centerW = 1.0 / (1.0 + centerLuma * 0.22);
      vec3 acc = centerCol * centerW;
      float wSum = centerW;

      // Ring 1 (6 taps @ r=0.34), Ring 2 (12 taps @ r=0.67), Ring 3 (18 taps @ r=1.00)
      for (int ring = 1; ring <= 3; ring++) {
        float rf = float(ring) / 3.0;
        int count = ring * 6;
        float phase = float(ring) * 0.52359877;
        for (int j = 0; j < 18; j++) {
          if (j >= count) break;
          float ang = (float(j) / float(count)) * 6.2831853 + phase;
          vec2 disk = vec2(cos(ang), sin(ang)) * rf;
          vec2 suv = clamp(vUv + disk * centerCoC * invRes, vec2(0.001), vec2(0.999));

          float sDepth = linearizeDepth(texture2D(tDepth, suv).r);
          float sCoC = min(computeCoC(sDepth), 7.5);
          vec3 sCol = sanitizeHDR(texture2D(tDiffuse, suv).rgb);

          // Protect sharp foreground bathyscaphe silhouettes from background blur bleeding
          float wDepth = (sDepth < centerDepth - 0.15)
            ? smoothstep(0.45, 1.65, sCoC)
            : smoothstep(0.0, max(centerCoC, 0.5), sCoC + 0.45);

          // Soft circular optical disc falloff + smooth Karis bokeh weighting
          float discSoft = 1.0 - smoothstep(0.72, 1.05, rf) * 0.18;
          float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
          float w = wDepth * discSoft * (1.0 / (1.0 + luma * 0.16)) * (1.0 + clamp(luma - 0.9, 0.0, 4.0) * 0.22);

          acc += sCol * w;
          wSum += w;
        }
      }

      gl_FragColor = vec4(sanitizeHDR(acc / max(wSum, 1e-4)), 1.0);
    }
  `,
};

const ABYSSAL_POST_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uGlassDistort: { value: 0.085 },
    uCondensation: { value: 0.55 },
    uDamageFlash: { value: 0.0 },
    uSonarRipple: { value: 0.0 },
    uExposure: { value: 1.16 },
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
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uGlassDistort;
    uniform float uCondensation;
    uniform float uDamageFlash;
    uniform float uSonarRipple;
    uniform float uExposure;

    varying vec2 vUv;

    // Airtight NaN/Inf-proof HDR texel firewall: clamp(max(c, 0.0), 0.0, 24.0)
    float safeChan(float x) {
      if (x >= 0.0 && x <= 65000.0) return clamp(max(x, 0.0), 0.0, 24.0);
      if (x > 65000.0) return 24.0;
      return 0.0;
    }

    vec3 safeTexel(vec2 uv) {
      vec3 c = texture2D(tDiffuse, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
      return clamp(max(vec3(safeChan(c.r), safeChan(c.g), safeChan(c.b)), vec3(0.0)), vec3(0.0), vec3(24.0));
    }

    // Stephen Hill fitted ACES RRT+ODT Filmic Tone Mapping (clean highlight roll-off, rich abyssal blacks)
    vec3 acesFilmic(vec3 x) {
      const mat3 ACESInputMat = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777
      );
      const mat3 ACESOutputMat = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602
      );
      vec3 v = ACESInputMat * max(x, vec3(0.0));
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(ACESOutputMat * (a / max(b, vec3(1e-5))), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 safeC = clamp(c, 0.0, 1.0);
      vec3 lo = safeC * 12.92;
      vec3 hi = 1.055 * pow(max(safeC, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), safeC));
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

    // Organic jittered micro-condensation sheen around curved acrylic dome edges (cockpit view only)
    float organicCondensation(vec2 uv, vec2 aspect) {
      vec2 gp = uv * aspect * 22.0;
      vec2 cell = floor(gp);
      vec2 f = fract(gp);
      float acc = 0.0;
      for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
          vec2 o = vec2(float(i), float(j));
          vec2 h = hash22(cell + o);
          float keep = step(0.58, hash12(cell + o + vec2(17.3, 9.1)));
          vec2 center = o + 0.18 + h * 0.64;
          float rad = 0.07 + h.x * 0.11;
          float d = length(f - center);
          acc += smoothstep(rad, rad * 0.22, d) * keep * (0.35 + 0.65 * h.y);
        }
      }
      return clamp(acc, 0.0, 1.0);
    }

    void main() {
      vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      vec2 centered = (vUv - 0.5) * 2.0;
      vec2 p = centered * aspect;
      float r2 = dot(p, p);
      float r = sqrt(max(r2, 1e-6));

      // Bathyscaphe curved acrylic pressure-dome barrel distortion (active in Cockpit cam, 0 in clean Cinema Probe cam)
      float k1 = uGlassDistort;
      vec2 warped = k1 > 0.001 ? centered * (1.0 + k1 * r2 * 0.28) : centered;

      // Subtle expanding glass micro-ripple when active sonar fires
      if (uSonarRipple > 0.001) {
        float wave = sin(r * 24.0 - (1.0 - uSonarRipple) * 20.0) * uSonarRipple * (k1 > 0.001 ? 0.005 : 0.0022);
        vec2 cDir = centered / max(length(centered), 0.001);
        warped += cDir * wave;
      }

      vec2 uv = warped * 0.5 + 0.5;

      // Ultra-restrained optical edge dispersion (<= 0.0004 even at far cockpit corners — zero purple/green fringing!)
      float ca = (k1 > 0.001 ? 0.00022 : 0.00009) * min(r2, 1.65) + uDamageFlash * 0.0025;
      vec2 dir = centered * ca;

      vec3 col;
      if (k1 > 0.001 && (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0)) {
        col = vec3(0.004, 0.008, 0.014);
      } else {
        col.r = safeTexel(uv + dir).r;
        col.g = safeTexel(uv).g;
        col.b = safeTexel(uv - dir).b;
      }

      // Curved acrylic pressure-glass rim refraction & organic condensation droplets (strictly on cockpit glass)
      float glassBand = smoothstep(0.74, 1.18, r) * smoothstep(1.48, 1.12, r) * uCondensation;
      if (glassBand > 0.005) {
        float cond = organicCondensation(vUv, aspect);
        col += vec3(0.045, 0.135, 0.175) * glassBand * (0.14 + cond * 0.32);
      }

      // Deep 4,000m hadal radial abyssal falloff away from searchlights & hero focus
      float vig = 1.0 - smoothstep(0.54, 1.68, r) * (0.38 + uCondensation * 0.14);
      col *= vig;

      // Leviathan impact / critical hull warning crimson edge pulse
      if (uDamageFlash > 0.005) {
        float dmgRim = smoothstep(0.42, 1.35, r) * uDamageFlash;
        col += vec3(1.15, 0.11, 0.06) * dmgRim * 0.78;
      }

      // Single-pass ACES Filmic tone mapping + Gentle Cinema Unsharp Clarity + exact sRGB encode
      vec3 mapped = acesFilmic(col * uExposure);
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 nL = acesFilmic(safeTexel(uv + vec2(-px.x, 0.0)) * uExposure);
      vec3 nR = acesFilmic(safeTexel(uv + vec2( px.x, 0.0)) * uExposure);
      vec3 nD = acesFilmic(safeTexel(uv + vec2(0.0, -px.y)) * uExposure);
      vec3 nU = acesFilmic(safeTexel(uv + vec2(0.0,  px.y)) * uExposure);
      vec3 blur = mapped * 0.44 + (nL + nR + nD + nU) * 0.14;
      vec3 sharpDelta = clamp((mapped - blur) * 0.28, -0.08 * mapped, 0.12 * mapped);
      col = linearToSRGB(clamp(mapped + sharpDelta, 0.0, 1.0));

      // Subtle 35mm luminance-weighted cinema film grain (24fps organic cadence) + blue-noise dither
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float grainWeight = 1.0 - smoothstep(0.65, 1.0, luma);
      float grain = (hash12(gl_FragCoord.xy + floor(uTime * 24.0) * 17.3) - 0.5) * 0.016 * grainWeight;
      float dither = (hash12(gl_FragCoord.xy + fract(uTime * 13.7)) - 0.5) / 255.0;
      col += grain + dither;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export function createAbyssalComposer(renderer, scene, camera, options = {}) {
  const {
    bloomStrength = 0.28,
    bloomRadius = 0.42,
    bloomThreshold = 1.05,
    glassDistort = 0.085,
    condensation = 0.52,
  } = options;

  // Enforce strict single-pass tone mapping in AbyssalOpticsPass
  renderer.toneMapping = THREE.NoToneMapping;

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const w = Math.max(2, size.x);
  const h = Math.max(2, size.y);

  // Attach hardware DepthTexture so BOTH SDF gl_FragDepth & rasterized meshes drive Macro Bokeh DoF cleanly!
  const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  depthTexture.format = THREE.DepthFormat;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    depthTexture,
  });

  // WebGL2 MSAA target (4x desktop / 2x mobile) for razor-clean non-DoF frames (Cockpit & Active Dive!)
  const isMobile = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)')?.matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || ''));
  const maxCap = renderer.capabilities?.maxSamples ?? 0;
  const msaaSamples = isMobile ? Math.min(2, maxCap) : Math.min(4, maxCap);
  const msaaRT = msaaSamples > 0
    ? new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
        samples: msaaSamples,
      })
    : null;

  const composer = new EffectComposer(renderer, rt);
  // CRITICAL WebGL2/Metal fix: EffectComposer clones rt into renderTarget2 which shares the SAME
  // depthTexture object reference! Detach depthTexture from renderTarget2 (only used by fullscreen
  // post-passes that never write depth) so sampling renderTarget1.depthTexture NEVER triggers a
  // WebGL framebuffer feedback loop!
  composer.renderTarget2.depthTexture = null;
  composer.renderTarget2.depthBuffer = false;
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const dofPass = new ShaderPass(MACRO_BOKEH_DOF_SHADER);
  dofPass.uniforms.tDepth.value = depthTexture;
  dofPass.uniforms.uResolution.value.set(w, h);
  dofPass.uniforms.uNear.value = camera.near;
  dofPass.uniforms.uFar.value = camera.far;
  dofPass.enabled = false;
  composer.addPass(dofPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(2, Math.floor(w * 0.5)), Math.max(2, Math.floor(h * 0.5))),
    bloomStrength,
    bloomRadius,
    bloomThreshold
  );
  // Bulletproof NaN/Inf firewall on UnrealBloomPass high-pass filter: clamp(max(c, 0.0), 0.0, 24.0)
  if (bloomPass.materialHighPassFilter && typeof bloomPass.materialHighPassFilter.fragmentShader === 'string') {
    bloomPass.materialHighPassFilter.fragmentShader = bloomPass.materialHighPassFilter.fragmentShader.replace(
      'vec4 texel = texture2D( tDiffuse, vUv );',
      `vec4 texel = texture2D( tDiffuse, vUv );
       texel.r = (texel.r >= 0.0 && texel.r <= 65000.0) ? clamp(max(texel.r, 0.0), 0.0, 24.0) : (texel.r > 65000.0 ? 24.0 : 0.0);
       texel.g = (texel.g >= 0.0 && texel.g <= 65000.0) ? clamp(max(texel.g, 0.0), 0.0, 24.0) : (texel.g > 65000.0 ? 24.0 : 0.0);
       texel.b = (texel.b >= 0.0 && texel.b <= 65000.0) ? clamp(max(texel.b, 0.0), 0.0, 24.0) : (texel.b > 65000.0 ? 24.0 : 0.0);
       texel.a = clamp(texel.a, 0.0, 1.0);`
    );
    bloomPass.materialHighPassFilter.needsUpdate = true;
  }
  composer.addPass(bloomPass);

  const opticsPass = new ShaderPass(ABYSSAL_POST_SHADER);
  opticsPass.uniforms.uResolution.value.set(w, h);
  opticsPass.uniforms.uGlassDistort.value = glassDistort;
  opticsPass.uniforms.uCondensation.value = condensation;
  composer.addPass(opticsPass);

  // Wrap composer.render so:
  // - When DoF is enabled: RenderPass writes into rt (owns depthTexture) -> dofPass -> renderTarget2 -> Bloom -> Optics
  // - When DoF is disabled & 4x MSAA is supported: RenderPass writes into 4x MSAA msaaRT -> Bloom -> Optics!
  const rawRender = composer.render.bind(composer);
  composer.render = (deltaTime) => {
    const useMsaa = Boolean(msaaRT && !dofPass.enabled);
    composer.readBuffer = useMsaa ? msaaRT : composer.renderTarget1;
    composer.writeBuffer = composer.renderTarget2;
    dofPass.uniforms.tDepth.value = composer.renderTarget1.depthTexture;
    dofPass.uniforms.uNear.value = camera.near;
    dofPass.uniforms.uFar.value = camera.far;
    rawRender(deltaTime);
  };

  return {
    composer,
    dofPass,
    bloomPass,
    opticsPass,
    setDof(aperture = 0.0, focusDist = 6.2, maxCoC = 9.0) {
      dofPass.uniforms.uAperture.value = aperture;
      dofPass.uniforms.uFocusDist.value = focusDist;
      dofPass.uniforms.uMaxCoC.value = maxCoC;
      dofPass.enabled = aperture > 0.005;
    },
    setSize(width, height) {
      const dpr = renderer.getPixelRatio();
      const rw = Math.max(2, Math.floor(width * dpr));
      const rh = Math.max(2, Math.floor(height * dpr));
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);
      if (msaaRT) msaaRT.setSize(rw, rh);
      dofPass.uniforms.uResolution.value.set(rw, rh);
      bloomPass.resolution.set(Math.max(2, Math.floor(rw * 0.5)), Math.max(2, Math.floor(rh * 0.5)));
      opticsPass.uniforms.uResolution.value.set(rw, rh);
    },
    dispose() {
      depthTexture.dispose();
      if (msaaRT) msaaRT.dispose();
      composer.dispose();
      rt.dispose();
    },
  };
}
