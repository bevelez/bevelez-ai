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
    extinction: new THREE.Vector3(0.038, 0.0175, 0.0115),
    deepColor: new THREE.Color(0x010714),
    shallowColor: new THREE.Color(0x04263b),
    causticStrength: 1.05,
    bioStrength: 0.14,
    ambientTint: new THREE.Color(0x0c344a),
  },
  midnight: {
    id: 1,
    label: 'Midnight Abyss',
    extinction: new THREE.Vector3(0.056, 0.032, 0.022),
    deepColor: new THREE.Color(0x01030a),
    shallowColor: new THREE.Color(0x020d1d),
    causticStrength: 0.20,
    bioStrength: 0.18,
    ambientTint: new THREE.Color(0x041222),
  },
  biolum: {
    id: 2,
    label: 'Bioluminescent',
    extinction: new THREE.Vector3(0.042, 0.021, 0.013),
    deepColor: new THREE.Color(0x030312),
    shallowColor: new THREE.Color(0x081834),
    causticStrength: 0.45,
    bioStrength: 1.35,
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

  // Precompute periodic trig tables for fast tileable 3D micro-detail synthesis
  const s1 = new Float32Array(N);
  const c1 = new Float32Array(N);
  const s2 = new Float32Array(N);
  const c2 = new Float32Array(N);
  const s4 = new Float32Array(N);
  const c4 = new Float32Array(N);
  const s7 = new Float32Array(N);
  const c7 = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const a = (i / N) * TWO_PI;
    s1[i] = Math.sin(a);
    c1[i] = Math.cos(a);
    s2[i] = Math.sin(a * 2.0);
    c2[i] = Math.cos(a * 2.0);
    s4[i] = Math.sin(a * 4.0);
    c4[i] = Math.cos(a * 4.0);
    s7[i] = Math.sin(a * 7.0);
    c7[i] = Math.cos(a * 7.0);
  }

  let ptr = 0;
  for (let z = 0; z < N; z++) {
    const sz1 = s1[z], cz1 = c1[z];
    const sz2 = s2[z], cz2 = c2[z];
    const sz4 = s4[z], cz4 = c4[z];
    const sz7 = s7[z], cz7 = c7[z];
    for (let y = 0; y < N; y++) {
      const sy1 = s1[y], cy1 = c1[y];
      const sy2 = s2[y], cy2 = c2[y];
      const sy4 = s4[y], cy4 = c4[y];
      const sy7 = s7[y], cy7 = c7[y];
      for (let x = 0; x < N; x++) {
        // Multi-harmonic periodic gyroid/cellular basalt & barnacle bump
        const f1 = s1[x] * cy1 + sy1 * cz1 + sz1 * c1[x];
        const f2 = s2[x] * cy2 + sy2 * cz2 + sz2 * c2[x];
        const f4 = s4[x] * cy4 + sy4 * cz4 + sz4 * c4[x];
        const f7 = s7[x] * cy7 + sy7 * cz7 + sz7 * c7[x];

        // R: micro-relief height (basalt crust + porous barnacle pits)
        const relief = 0.5 + 0.19 * f1 + 0.14 * f2 + 0.10 * f4 + 0.06 * f7;
        // G: mineral / coral vein ridges (sharp zero-crossing ridge)
        const ridge = 1.0 - Math.min(1.0, Math.abs(f2 * 0.72 + f4 * 0.38));
        // B: wet roughness modulation
        const rough = 0.45 + 0.25 * (f1 * 0.5 + f4 * 0.5);
        // A: bioluminescent micro-polyp cluster mask
        const bioRaw = f2 * f4 - 0.58;
        const bio = bioRaw > 0.0 ? Math.min(1.0, bioRaw * 2.6) : 0.0;

        data[ptr++] = Math.max(0, Math.min(255, (relief * 255) | 0));
        data[ptr++] = Math.max(0, Math.min(255, (ridge * ridge * 255) | 0));
        data[ptr++] = Math.max(0, Math.min(255, (rough * 255) | 0));
        data[ptr++] = Math.max(0, Math.min(255, (bio * 255) | 0));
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
// NaN-Safe Math Helpers (Eliminates all Metal/ANGLE pow(<=0) & normalize(0) traps)
// ----------------------------------------------------------------------------

vec3 safeNormalize(vec3 v) {
  float len2 = dot(v, v);
  return len2 > 1e-10 ? v * inversesqrt(len2) : vec3(0.0, 1.0, 0.0);
}

float safePow(float x, float p) {
  return pow(max(x, 1e-5), p);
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
  float c = clamp(1.0 - edge * 2.45, 0.0, 1.0);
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
  // Crisp twin beam: intense warm-xenon core + broad aquamarine deep-water spill
  float core = smoothstep(0.85, 0.978, cosAng);
  float spill = smoothstep(0.52, 0.92, cosAng) * 0.46;
  float beam = core + spill;
  if (beam <= 0.001) return vec3(0.0);

  // Physical underwater attenuation (inverse-square + Beer-Lambert absorption)
  float atten = 1.0 / (1.0 + 0.015 * dist + 0.0020 * dist * dist);
  vec3 waterTint = exp(-dist * vec3(0.020, 0.0065, 0.0038));
  vec3 lightCol = vec3(1.36, 1.22, 1.02) * core + vec3(0.32, 0.90, 1.06) * spill;

  float NdotL = max(0.0, dot(N, L));
  vec3 H = safeNormalize(L + V);
  float NdotH = max(0.0, dot(N, H));
  float NdotV = max(0.05, dot(N, V));
  float HdotV = clamp(dot(H, V), 0.0, 1.0);

  float a = max(0.07, roughness * roughness);
  float a2 = a * a;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * denom * denom + 0.0005);
  float oneMinusHV = 1.0 - HdotV;
  float om2 = oneMinusHV * oneMinusHV;
  float F = 0.04 + 0.96 * (om2 * om2 * oneMinusHV);
  float spec = clamp((D * F) / (4.0 * NdotV + 0.16), 0.0, 8.0);

  vec3 diff = albedo * (NdotL * (0.26 + 0.74 * ao));
  vec3 specCol = vec3(0.95, 0.99, 1.05) * spec * NdotL * (0.50 + 0.50 * ao);

  return (diff + specCol) * lightCol * beam * atten * waterTint * 4.4;
}

// Fast analytic volumetric Tyndall god-rays & abyssal searchlight water scattering (zero SDF calls!)
vec3 evalVolumetricWater(vec3 ro, vec3 rd, float maxT, float sunAperture) {
  float marchLen = min(maxT, 72.0);
  if (marchLen < 0.8) return vec3(0.0);

  vec3 accum = vec3(0.0);
  const int V_STEPS = 10;
  float dt = marchLen / float(V_STEPS);

  // Subtle sun-shaft slant direction descending through upper blue-hole chasm
  vec3 sunDir = normalize(vec3(0.22, 0.95, 0.18));
  float sunPhase = 0.25 + 0.75 * safePow(clamp(dot(rd, sunDir) * 0.5 + 0.5, 0.0, 1.0), 3.0);

  for (int i = 0; i < V_STEPS; i++) {
    float s = (float(i) + 0.5) * dt;
    vec3 wp = ro + rd * s;

    // Transmittance along camera ray to this volume sample
    vec3 viewTrans = exp(-s * (uExtinction * 0.90));

    // 1. Sculpted high-contrast Tyndall turquoise god-ray curtains descending from sunlit upper fissure
    if (sunAperture > 0.02) {
      float heightAtten = smoothstep(-32.0, 18.0, wp.y);
      float chasmMask = smoothstep(24.0, 4.0, length(wp.xz - vec2(-1.0, -10.0)));
      // Angled volumetric light curtains (sharp dark/light contrast between shafts so water stays rich indigo!)
      vec2 shaftUV = wp.xz * 0.19 - wp.y * vec2(0.042, 0.032);
      float r1 = sin(shaftUV.x * 2.8 + shaftUV.y * 1.2 + uTime * 0.28) * 0.5 + 0.5;
      float r2 = sin(shaftUV.x * 4.5 - shaftUV.y * 2.6 - uTime * 0.22) * 0.5 + 0.5;
      float curtain = smoothstep(0.42, 0.94, r1 * 0.62 + r2 * 0.38);
      float shaft = curtain * curtain * chasmMask;
      accum += vec3(0.018, 0.34, 0.56) * shaft * heightAtten * sunAperture * sunPhase * viewTrans * (dt * 0.026);
    }

    // 2. Analytic volumetric in-scattering around BOTH bow xenon searchlight beams
    if (uFloodIntensity > 0.02) {
      vec3 toL = wp - uLightPosL;
      float dL = length(toL);
      float cosL = dot(toL / max(dL, 0.01), uLightDir);
      float coneL = smoothstep(0.86, 0.988, cosL) / (1.0 + 0.016 * dL * dL);

      vec3 toR = wp - uLightPosR;
      float dR = length(toR);
      float cosR = dot(toR / max(dR, 0.01), uLightDir);
      float coneR = smoothstep(0.86, 0.988, cosR) / (1.0 + 0.016 * dR * dR);

      float beamScatter = (coneL + coneR) * smoothstep(0.4, 2.2, min(dL, dR));
      if (beamScatter > 0.0005) {
        float avgD = 0.5 * (dL + dR);
        vec3 beamCol = mix(vec3(1.12, 1.06, 0.90), vec3(0.14, 0.78, 1.05), smoothstep(2.0, 26.0, avgD));
        accum += beamCol * beamScatter * uFloodIntensity * viewTrans * (dt * 0.032);
      }
    }
  }
  return clamp(accum, vec3(0.0), vec3(0.85));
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
    vec2 surfUV = (ro.xz + rd.xz * (26.0 / max(0.18, rd.y))) * 0.065;
    float c = voronoiCaustic(surfUV, uTime * 1.10);
    float zenith = safePow(max(0.0, rd.y), 8.0);
    vec3 snell = vec3(0.14, 0.72, 0.88) * (0.55 + 0.75 * c) + vec3(0.62, 1.12, 1.22) * zenith;
    bg += snell * upMask * sunAperture * 0.88;
  }
  return bg;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = safeNormalize(vWorldPos - cameraPosition);

  // Sphere-trace inside <= 80 steps with adaptive hit epsilon & smooth far horizon dissolve
  const int MAX_STEPS = 80;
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
    t += max(0.02, d * 0.85);
    if (t > MAX_DIST) break;
    // Open ocean surface sky above upper trench fissure in Hadal mode
    if (uLabMode < 0.5 && p.y > 33.5 && rd.y > 0.05) break;
  }

  vec3 bgCol = evalAbyssSky(ro, rd);
  float sunAperture = uLabMode > 0.5
    ? uCausticStrength * 0.42
    : smoothstep(-48.0, 10.0, ro.y) * uCausticStrength;

  if (!hit) {
    vec3 missCol = bgCol + evalVolumetricWater(ro, rd, 72.0, sunAperture);
    if (any(isnan(missCol)) || any(isinf(missCol))) missCol = bgCol;
    gl_FragDepth = 0.9999;
    fragColor = vec4(clamp(missCol, vec3(0.0), vec3(12.0)), 1.0);
    return;
  }

  vec3 hitPos = ro + rd * t;
  vec3 V = -rd;
  vec3 N = calcNormal(hitPos, t);

  // Sample startup-baked 64^3 3D rock/mineral detail cleanly (NO repetitive high-freq static!)
  vec3 texCoord = hitPos * 0.075;
  vec4 detA = texture(uDetailTex, texCoord);
  vec4 detB = texture(uDetailTex, texCoord * 2.15 + vec3(0.31, 0.17, 0.43));

  // Physically restrained tangent-projected rock micro-normal (sculpted wet volcanic basalt relief!)
  float bumpStrength = mix(0.30, 0.12, monoWeight) * smoothstep(95.0, 8.0, t);
  vec3 gradSample = vec3(
    texture(uDetailTex, texCoord * 1.25 + vec3(0.022, 0.0, 0.0)).r - texture(uDetailTex, texCoord * 1.25 - vec3(0.022, 0.0, 0.0)).r,
    texture(uDetailTex, texCoord * 1.25 + vec3(0.0, 0.022, 0.0)).r - texture(uDetailTex, texCoord * 1.25 - vec3(0.0, 0.022, 0.0)).r,
    texture(uDetailTex, texCoord * 1.25 + vec3(0.0, 0.0, 0.022)).r - texture(uDetailTex, texCoord * 1.25 - vec3(0.0, 0.0, 0.022)).r
  );
  // Project gradient onto surface tangent plane & clamp perturbation so normal NEVER flips or zeroes
  vec3 dBumpTan = gradSample - N * dot(gradSample, N);
  dBumpTan = clamp(dBumpTan * (bumpStrength * 3.8), vec3(-0.42), vec3(0.42));
  vec3 microN = safeNormalize(N - dBumpTan);

  // Fast 2-tap SDF ambient occlusion & cavity curvature
  float ao1 = clamp(mapSDF(hitPos + N * 0.75) / 0.75, 0.0, 1.0);
  float ao2 = clamp(mapSDF(hitPos + N * 2.35) / 2.35, 0.0, 1.0);
  float ao = clamp(0.14 + 0.48 * ao1 + 0.38 * ao2, 0.10, 1.0);
  float curvature = clamp(1.0 - ao1, 0.0, 1.0);

  // Sculpted wet volcanic basalt & dark carved obsidian monolith albedo / roughness
  float rockTone = detA.r * 0.62 + detB.r * 0.38;
  vec3 basaltCol = mix(vec3(0.018, 0.030, 0.046), vec3(0.072, 0.104, 0.128), rockTone);
  // Subtle stratified volcanic mineral ledges along elevation
  float strata = 0.5 + 0.5 * sin(hitPos.y * 0.95 + detA.r * 2.4);
  basaltCol = mix(basaltCol, vec3(0.115, 0.135, 0.150), strata * detB.g * 0.28);

  vec3 obsidianCol = mix(vec3(0.014, 0.024, 0.042), vec3(0.058, 0.092, 0.125), detB.r * 0.55 + detA.r * 0.25);
  // Refined etched architectural grooves on ancient fluted monoliths (subtle, not garish stripes!)
  float carveGroove = smoothstep(0.94, 0.995, abs(sin(hitPos.y * 1.32)));
  obsidianCol = mix(obsidianCol, vec3(0.11, 0.24, 0.32), carveGroove * 0.34);

  vec3 albedo = mix(basaltCol, obsidianCol, monoWeight);
  // Wet submerged rock sheen for crisp searchlight & caustic specular glints
  float roughness = mix(0.24 + detA.b * 0.26, 0.14 + detB.b * 0.14, monoWeight);

  // Deep abyssal hemisphere illumination with subtle teal zenith bounce
  float hemi = 0.5 + 0.5 * microN.y;
  vec3 col = albedo * uAmbientTint * (0.28 + 0.85 * hemi) * ao;

  // Overhead sunlit fissure directional skylight + clean water-refracted Voronoi caustics
  float causticFade = uLabMode > 0.5
    ? uCausticStrength * (0.42 + 0.58 * smoothstep(-32.0, 4.0, hitPos.y))
    : uCausticStrength * smoothstep(-44.0, 12.0, hitPos.y);

  if (causticFade > 0.01) {
    vec3 sunDir = normalize(vec3(0.16, 0.97, 0.14));
    float upFacing = max(0.0, dot(microN, sunDir));
    float upSmooth = max(0.0, dot(N, sunDir));
    // Smooth water-refracted caustic projection strictly on upward-facing ledges (no smeared wall blobs!)
    vec2 cUV = hitPos.xz * 0.145 + vec2(hitPos.y * 0.022, -hitPos.y * 0.018);
    float c1 = voronoiCaustic(cUV, uTime * 0.82);
    float c2 = voronoiCaustic(cUV * 1.55 - vec2(uTime * 0.09, -uTime * 0.07), uTime * 1.05);
    float caustMask = safePow(upSmooth, 1.35) * (0.35 + 0.65 * upFacing);
    float caust = (c1 * 0.68 + c2 * 0.44) * caustMask * smoothstep(78.0, 6.0, t);
    vec3 caustCol = vec3(0.22, 0.96, 1.12) * caust * causticFade * ao * 1.15;
    col += caustCol * (0.28 + albedo * 2.8);

    // Clean turquoise overhead key diffuse + wet-stone specular highlight from sunlit aperture
    col += albedo * vec3(0.12, 0.56, 0.72) * upFacing * causticFade * ao * 0.95;
    vec3 Hsun = safeNormalize(sunDir + V);
    float sunSpec = safePow(max(0.0, dot(microN, Hsun)), mix(24.0, 56.0, monoWeight)) * upSmooth;
    col += vec3(0.32, 0.92, 1.08) * sunSpec * causticFade * ao * 0.38;
  }

  // Deep hydrothermal floor underglow near Hadal Thermal Vault (y < -58)
  if (uLabMode < 0.5 && hitPos.y < -58.0) {
    float ventDepth = smoothstep(-58.0, -96.0, hitPos.y);
    float ventSpot = smoothstep(32.0, 4.0, length(hitPos.xz - vec2(-18.0, -63.0)));
    float pulse = 0.78 + 0.22 * sin(uTime * 2.1 + hitPos.x * 0.25);
    float underFacing = clamp(0.35 - 0.65 * microN.y, 0.0, 1.0);
    col += vec3(1.25, 0.34, 0.07) * ventDepth * (0.18 + 0.95 * ventSpot) * underFacing * pulse * ao * 0.68;
  }

  // Twin dynamic forward xenon searchlights with crisp wet specular highlights
  if (uFloodIntensity > 0.005) {
    vec3 fL = evalFloodlight(hitPos, microN, V, uLightPosL, uLightDir, albedo, roughness, ao);
    vec3 fR = evalFloodlight(hitPos, microN, V, uLightPosR, uLightDir, albedo, roughness, ao);
    col += (fL + fR) * uFloodIntensity;
  }

  // Delicate organic crevice-hugging bioluminescent mineral seams (ZERO pixelated noise dots!)
  if (uBioStrength > 0.01) {
    float bioPulse = 0.72 + 0.28 * sin(uTime * 1.25 + hitPos.y * 0.22 + hitPos.x * 0.14);
    float organicRibbon = smoothstep(0.68, 0.94, detA.g) * smoothstep(0.45, 0.85, detB.r);
    float creviceMask = smoothstep(0.18, 0.65, curvature) * organicRibbon * (1.0 - monoWeight * 0.65);
    float bioDistFade = smoothstep(82.0, 12.0, t) * smoothstep(2.5, 9.0, t);
    vec3 bioTint = mix(vec3(0.08, 0.92, 1.15), vec3(0.28, 0.48, 1.25), smoothstep(-0.4, 0.5, sin(hitPos.z * 0.09 + detA.r * 2.5)));
    col += bioTint * creviceMask * bioDistFade * uBioStrength * bioPulse * 0.78;
  }

  // Crisp abyssal wet-rock grazing silhouette rim so cavern arches separate with Unreal-5 depth!
  float oneMinusNV = clamp(1.0 - max(0.0, dot(microN, V)), 0.0, 1.0);
  float f2 = oneMinusNV * oneMinusNV;
  float fresnel = f2 * f2;
  col += mix(uShallowFogColor, vec3(0.16, 0.68, 0.84), 0.42) * fresnel * (0.24 + 0.34 * monoWeight) * ao;

  // --------------------------------------------------------------------------
  // Razor-Clean Anti-Aliased Multi-Wave Active Sonar Topographic Contour Shader
  // --------------------------------------------------------------------------
  vec3 sonarAccum = vec3(0.0);
  float contourDistAA = smoothstep(145.0, 18.0, t);

  float elevPhase = hitPos.y * 0.48;
  float elevFW = clamp(fwidth(elevPhase), 0.003, 0.38);
  float elevLine = (1.0 - smoothstep(0.0, elevFW * 1.65, abs(fract(elevPhase) - 0.5) * 2.0)) * (1.0 - smoothstep(0.26, 0.42, elevFW));

  // Secondary structural grid lines along ancient fluted monolith columns
  float monoPhaseY = hitPos.y * 0.24;
  float monoFW = clamp(fwidth(monoPhaseY), 0.003, 0.38);
  float monoGridY = (1.0 - smoothstep(0.0, monoFW * 1.65, abs(fract(monoPhaseY) - 0.5) * 2.0)) * (1.0 - smoothstep(0.26, 0.42, monoFW));

  float edgeTerm = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
  float edgeGlow = safePow(edgeTerm, 2.2) + curvature * 0.65;

  for (int i = 0; i < 3; i++) {
    float age = uSonarAge[i];
    if (age >= 1.0) continue;

    float sDist = length(hitPos - uSonarOrigin[i]);
    float sRad = uSonarRadius[i];
    float delta = sRad - sDist;

    // Smooth onset & decay envelope (eliminates single-frame luminance flash when a new ping fires!)
    float birthRamp = smoothstep(0.0, 0.24, age);
    float fade = birthRamp * safePow(clamp(1.0 - age, 0.0, 1.0), 1.25) * uSonarStrength[i];
    float nearCalm = smoothstep(6.0, 20.0, sDist);

    // 1. Razor-clean laser-fine incandescent leading sonar wavefront (100% NaN-safe u*u)
    float ringWidth = 0.30 + sRad * 0.0042;
    float uRing = (sDist - sRad) / max(ringWidth, 0.05);
    float leadRing = exp(-uRing * uRing) * (0.35 + 0.65 * nearCalm);

    // 2. Trailing illuminated topographic sweep (~48m behind wavefront)
    float trail = smoothstep(50.0, 0.0, delta) * smoothstep(-1.2, 0.45, delta);

    // 3. Anti-aliased expanding radial range contour rings
    float radPhase = sDist * 0.16;
    float radFW = clamp(fwidth(radPhase), 0.004, 0.38);
    float radLine = (1.0 - smoothstep(0.0, radFW * 1.65, abs(fract(radPhase) - 0.5) * 2.0)) * (1.0 - smoothstep(0.26, 0.42, radFW));

    vec3 cyanHot = vec3(0.22, 1.68, 2.05);
    vec3 tealMid = vec3(0.08, 1.15, 1.22);
    vec3 amberCrest = vec3(2.10, 1.16, 0.32);

    // Electric aquamarine wavefront -> warm gold/amber topographic contours on monolith columns & steep canyon ridges
    vec3 topoCol = mix(tealMid, amberCrest, clamp(monoWeight * 0.68 + curvature * 0.58, 0.0, 1.0));
    float contourEnergy = (max(elevLine * 0.96, radLine * 0.62) + monoGridY * monoWeight * 0.48) * contourDistAA;

    sonarAccum += cyanHot * leadRing * fade * 0.72;
    sonarAccum += topoCol * trail * fade * (contourEnergy * 1.18 + edgeGlow * 0.24 + 0.035);
  }

  // Smooth Beer-Lambert exponential deep-water absorption + soft far-plane dissolve (zero cutoff seams!)
  float farDissolve = smoothstep(MAX_DIST * 0.72, MAX_DIST * 0.98, t);
  vec3 transmit = exp(-t * uExtinction) * (1.0 - farDissolve);
  vec3 shaded = mix(bgCol, col, transmit);

  // Sonar penetrates smoothly through deep abyssal turbidity
  vec3 sonarTransmit = exp(-t * (uExtinction * 0.34)) * (1.0 - farDissolve);
  shaded += sonarAccum * sonarTransmit;

  // Add volumetric Tyndall god-rays & searchlight water scattering in front of the rock hit
  shaded += evalVolumetricWater(ro, rd, t, sunAperture);

  // Final strict NaN / Inf guard & HDR ceiling so bloom can NEVER corrupt a single pixel!
  if (any(isnan(shaded)) || any(isinf(shaded))) shaded = bgCol;
  shaded = clamp(shaded, vec3(0.0), vec3(12.0));

  // EXACT Window-Space Depth Write for pixel-perfect occlusion against rasterized meshes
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
      targetFog.causticStrength = THREE.MathUtils.lerp(0.24, 1.52, m);
      targetFog.bioStrength = THREE.MathUtils.lerp(0.68, 0.22, m);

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
// 6,000 GPU-Instanced Drifting Bioluminescent Marine-Snow Particles with
// Floodlight Cone Bokeh Glow & Sonar Wave Excitation (1 Draw Call!)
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

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vUv = uv;

  // Toroidal 62m x 46m x 62m wrap around camera so marine snow is infinite everywhere
  vec3 box = vec3(62.0, 46.0, 62.0);
  vec3 drift = vec3(
    sin(uTime * 0.25 * aMeta.w + aMeta.y) * 1.4,
    uTime * 0.42 * aMeta.w,
    cos(uTime * 0.22 * aMeta.w + aMeta.y * 1.7) * 1.4
  );
  vec3 rel = mod(aOffset + drift - uCamPos + box * 0.5, box) - box * 0.5;
  vec3 worldPos = uCamPos + rel;

  float camDist = length(rel);

  // Floodlight cone scattering + optical bokeh growth inside beams
  vec3 toL = worldPos - uLightPosL;
  float dL = length(toL);
  float coneL = smoothstep(0.76, 0.96, dot(toL / max(dL, 0.001), uLightDir)) / (1.0 + 0.045 * dL * dL);

  vec3 toR = worldPos - uLightPosR;
  float dR = length(toR);
  float coneR = smoothstep(0.76, 0.96, dot(toR / max(dR, 0.001), uLightDir)) / (1.0 + 0.045 * dR * dR);

  float beamGlow = (coneL + coneR) * uFloodIntensity * 2.45;

  // Sonar wave flashes particles gently as the pressure front sweeps past (smooth onset ramp)
  float sonarFlash = 0.0;
  for (int i = 0; i < 3; i++) {
    if (uSonarAge[i] < 1.0) {
      float sd = abs(length(worldPos - uSonarOrigin[i]) - uSonarRadius[i]);
      float env = smoothstep(0.0, 0.16, uSonarAge[i]) * (1.0 - uSonarAge[i]);
      sonarFlash += exp(-sd * sd * 0.18) * env * 0.65;
    }
  }

  // Fine organic bioluminescent plankton shimmer & searchlight-lit marine snow
  float twinkle = 0.52 + 0.48 * sin(uTime * (1.6 + aMeta.w) + aMeta.y * 6.2831);
  float isBio = step(0.78, aMeta.z);
  vec3 bioCol = mix(vec3(0.16, 0.96, 1.22), vec3(1.15, 0.78, 0.28), step(0.82, fract(aMeta.z * 7.3)));
  vec3 dustCol = mix(vec3(0.62, 0.86, 0.96), vec3(1.18, 1.12, 0.96), clamp(beamGlow * 0.65, 0.0, 1.0));

  vColor = clamp(
    dustCol * (0.12 + beamGlow * 1.45)
    + bioCol * isBio * twinkle * (0.26 + uBioStrength * 0.85)
    + vec3(0.32, 1.68, 1.92) * sonarFlash * 1.15,
    vec3(0.0), vec3(4.5)
  );

  float nearFade = smoothstep(1.2, 3.6, camDist);
  float farFade = smoothstep(32.0, 11.0, camDist);
  vAlpha = nearFade * farFade * clamp(0.22 + beamGlow * 0.92 + isBio * 0.34 + sonarFlash * 0.78, 0.0, 1.0);

  // Delicate suspended dust & subtle optical bokeh enlargement inside beams (no giant blurry blobs!)
  float bokehScale = aMeta.x * (1.0 + smoothstep(6.0, 1.8, camDist) * 0.85 + min(beamGlow, 1.5) * 0.45);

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
  // Crisp NaN-free soft underwater bokeh disc
  float s = clamp(1.0 - r2, 0.0, 1.0);
  float soft = s * s;
  float r = sqrt(max(r2, 1e-6));
  float ring = smoothstep(0.58, 0.84, r) * (1.0 - smoothstep(0.84, 0.99, r)) * 0.22;
  float a = clamp((soft + ring) * vAlpha, 0.0, 1.0);
  gl_FragColor = vec4(clamp(vColor * a, vec3(0.0), vec3(4.0)), a);
}
`;

export function createMarineSnow(scene, cavernUniforms, count = 6000) {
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
    offsets[i * 3 + 0] = (rand() - 0.5) * 62.0;
    offsets[i * 3 + 1] = (rand() - 0.5) * 46.0;
    offsets[i * 3 + 2] = (rand() - 0.5) * 62.0;

    meta[i * 4 + 0] = 0.018 + Math.pow(rand(), 2.4) * 0.048; // fine crisp marine snow particulate radius
    meta[i * 4 + 1] = rand() * 6.28318; // phase
    meta[i * 4 + 2] = rand(); // biolum selector/hue
    meta[i * 4 + 3] = 0.5 + rand() * 1.1; // drift rate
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
// HalfFloat EffectComposer: RenderPass -> Selective UnrealBloomPass ->
// Bathyscaphe Pressure-Glass Optics + ACESFilmic + Blue-Noise Dither ShaderPass
// ----------------------------------------------------------------------------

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

    // NaN/Inf-proof HDR texel fetch so non-finite values can NEVER black out the frame
    vec3 safeTexel(vec2 uv) {
      vec3 c = texture2D(tDiffuse, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
      float vr = (c.r >= 0.0 && c.r < 64.0) ? c.r : 0.0;
      float vg = (c.g >= 0.0 && c.g < 64.0) ? c.g : 0.0;
      float vb = (c.b >= 0.0 && c.b < 64.0) ? c.b : 0.0;
      return vec3(vr, vg, vb);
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

      // Subtle cinema peripheral chromatic aberration (clean in probe view, richer acrylic refraction in cockpit)
      float ca = (k1 > 0.001 ? (0.0010 + k1 * 0.012) : 0.00035) * r2 + uDamageFlash * 0.006;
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

      // Refined cinema radial vignette
      float vig = 1.0 - smoothstep(0.72, 1.85, r) * (0.20 + uCondensation * 0.16);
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

      float dither = (hash12(gl_FragCoord.xy + fract(uTime * 13.7)) - 0.5) / 255.0;
      col += dither;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export function createAbyssalComposer(renderer, scene, camera, options = {}) {
  const {
    bloomStrength = 0.30,
    bloomRadius = 0.42,
    bloomThreshold = 1.02,
    glassDistort = 0.085,
    condensation = 0.52,
  } = options;

  // Enforce strict single-pass tone mapping in AbyssalOpticsPass
  renderer.toneMapping = THREE.NoToneMapping;

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(
    Math.max(2, size.x),
    Math.max(2, size.y),
    {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    }
  );

  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(2, Math.floor(size.x * 0.5)), Math.max(2, Math.floor(size.y * 0.5))),
    bloomStrength,
    bloomRadius,
    bloomThreshold
  );
  // Bulletproof NaN/Inf firewall on UnrealBloomPass high-pass filter so NO single bad pixel can
  // EVER spread through the 5-level mip separable blur into a screen-space black box!
  if (bloomPass.materialHighPassFilter && typeof bloomPass.materialHighPassFilter.fragmentShader === 'string') {
    bloomPass.materialHighPassFilter.fragmentShader = bloomPass.materialHighPassFilter.fragmentShader.replace(
      'vec4 texel = texture2D( tDiffuse, vUv );',
      `vec4 texel = texture2D( tDiffuse, vUv );
       texel.r = (texel.r >= 0.0 && texel.r < 64.0) ? min(texel.r, 12.0) : 0.0;
       texel.g = (texel.g >= 0.0 && texel.g < 64.0) ? min(texel.g, 12.0) : 0.0;
       texel.b = (texel.b >= 0.0 && texel.b < 64.0) ? min(texel.b, 12.0) : 0.0;
       texel.a = clamp(texel.a, 0.0, 1.0);`
    );
    bloomPass.materialHighPassFilter.needsUpdate = true;
  }
  composer.addPass(bloomPass);

  const opticsPass = new ShaderPass(ABYSSAL_POST_SHADER);
  opticsPass.uniforms.uResolution.value.set(size.x, size.y);
  opticsPass.uniforms.uGlassDistort.value = glassDistort;
  opticsPass.uniforms.uCondensation.value = condensation;
  composer.addPass(opticsPass);

  return {
    composer,
    bloomPass,
    opticsPass,
    setSize(width, height) {
      const dpr = renderer.getPixelRatio();
      const rw = Math.max(2, Math.floor(width * dpr));
      const rh = Math.max(2, Math.floor(height * dpr));
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);
      bloomPass.resolution.set(Math.max(2, Math.floor(rw * 0.5)), Math.max(2, Math.floor(rh * 0.5)));
      opticsPass.uniforms.uResolution.value.set(rw, rh);
    },
    dispose() {
      composer.dispose();
      rt.dispose();
    },
  };
}
