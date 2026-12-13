// caldera-1200/terrain.js
// Zero-Blender Living Volcanic Terrain Engine for MAGMA FRACTURE & CALDERA 1200
// Pure Three.js 0.170.0 + GLSL: Dual-Layer Voronoi Basalt + 10-step POM + 1200°C Blackbody Magma
// + Dynamic World-Space Crust Heat/Cryo/Collapse DataTexture + Glacier Mode Variant
// + Dusk Nishita Sky & Molten-Underside PMREM IBL + GPU-Instanced Embers + Heat-Haze Post Pipeline

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// -----------------------------------------------------------------------------
// Exact CPU <-> GPU Shared Deterministic Hash & Voronoi Math (Zero Trig Drift)
// -----------------------------------------------------------------------------
function fract(x) {
  return x - Math.floor(x);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

// Dave Hoskins hash22 — identical polynomial sequence on JS & GLSL
function hash22(px, py, out) {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1030);
  let z = fract(px * 0.0973);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  out[0] = fract((x + y) * z);
  out[1] = fract((x + z) * y);
}

function hash21(px, py) {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1030);
  let z = fract(px * 0.0973);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  return fract((x + y) * z);
}

function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}

function fbm2(x, y) {
  let v = 0.0;
  let amp = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 3; i++) {
    v += amp * valueNoise2D(px, py);
    const nx = px * 1.62 - py * 1.18 + 13.7;
    const ny = px * 1.18 + py * 1.62 + 7.3;
    px = nx;
    py = ny;
    amp *= 0.5;
  }
  return v;
}

// Reusable scratch buffers to keep per-frame CPU sampling zero-GC
const _hScratch = [0, 0];
const _vorResult = {
  edgeDist: 0,
  cellId: 0,
  cellCenterX: 0,
  cellCenterZ: 0,
  cellHeight: 0,
  tiltX: 0,
  tiltZ: 0,
  localX: 0,
  localZ: 0,
};

// Exact Inigo Quilez Euclidean Voronoi border distance (shared with GLSL)
export function evalVoronoiCPU(wx, wz, scale, out = _vorResult) {
  const px = wx * scale;
  const pz = wz * scale;
  const nx = Math.floor(px);
  const nz = Math.floor(pz);
  const fx = px - nx;
  const fz = pz - nz;

  let md = 8.0;
  let mrx = 0.0;
  let mrz = 0.0;
  let mox = 0;
  let moz = 0;
  let bestCx = 0;
  let bestCz = 0;

  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      hash22(nx + i, nz + j, _hScratch);
      // Slight hexagonal bias (0.78 jitter) gives bold basalt tectonic slabs
      const ox = 0.11 + 0.78 * _hScratch[0];
      const oz = 0.11 + 0.78 * _hScratch[1];
      const rx = i + ox - fx;
      const rz = j + oz - fz;
      const d = rx * rx + rz * rz;
      if (d < md) {
        md = d;
        mrx = rx;
        mrz = rz;
        mox = i;
        moz = j;
        bestCx = nx + i + ox;
        bestCz = nz + j + oz;
      }
    }
  }

  let edgeDist = 8.0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      if (i === mox && j === moz) continue;
      hash22(nx + i, nz + j, _hScratch);
      const ox = 0.11 + 0.78 * _hScratch[0];
      const oz = 0.11 + 0.78 * _hScratch[1];
      const rx = i + ox - fx;
      const rz = j + oz - fz;
      const dx = rx - mrx;
      const dz = rz - mrz;
      const len = Math.sqrt(dx * dx + dz * dz);
      if (len > 1e-4) {
        const d = (0.5 * (mrx + rx) * dx + 0.5 * (mrz + rz) * dz) / len;
        if (d < edgeDist) edgeDist = d;
      }
    }
  }

  const cid = hash21(nx + mox + 17.0, nz + moz + 43.0);
  hash22(nx + mox + 71.0, nz + moz + 19.0, _hScratch);
  out.edgeDist = edgeDist;
  out.cellId = cid;
  out.cellCenterX = bestCx / scale;
  out.cellCenterZ = bestCz / scale;
  out.cellHeight = (cid - 0.5) * 0.36;
  out.tiltX = (_hScratch[0] - 0.5) * 0.08;
  out.tiltZ = (_hScratch[1] - 0.5) * 0.08;
  out.localX = -mrx / scale;
  out.localZ = -mrz / scale;
  return out;
}

// -----------------------------------------------------------------------------
// Caldera Basin & Lab Slab Macro Topography (Identical CPU & GLSL formulas)
// -----------------------------------------------------------------------------
export const CALDERA_WORLD_SIZE = 280.0;
export const LAB_WORLD_SIZE = 44.0;

// Mission Waypoints for CALDERA 1200 (kept outside deep lava channels)
export const CALDERA_SITES = {
  spawn: { x: 0, z: 68 },
  cores: [
    { id: 0, name: 'ALPHA RIFT', x: -46, z: 22 },
    { id: 1, name: 'OBSIDIAN ISLE', x: 54, z: -14 },
    { id: 2, name: 'NORTH FISSURE', x: -34, z: -56 },
  ],
  extraction: { x: 0, z: -112, radius: 13.5 },
};

// Returns { baseY, lavaMask, rimMask } identically to GLSL calderaMacro()
export function evalMacroTopologyCPU(x, z, isLab) {
  if (isLab) {
    // Sculpted basalt laboratory table slab with raised fractured core and glowing perimeter moat
    const ax = Math.abs(x);
    const az = Math.abs(z);
    const boxD = Math.max(ax, az) - 16.5;
    const radial = Math.sqrt(x * x + z * z);
    const undul = (fbm2(x * 0.085 + 3.1, z * 0.085 - 2.4) - 0.5) * 1.15;
    const slabEdge = 1.0 - smoothstep(-1.2, 1.8, boxD);
    // Natural diagonal fissure crease across the slab so Frame 0 looks dramatically fractured
    const crack1 = Math.abs(x * 0.68 + z * 0.73 + Math.sin(z * 0.24) * 2.4);
    const crack2 = Math.abs(-x * 0.62 + z * 0.78 - 3.2 + Math.cos(x * 0.22) * 2.0);
    const lavaMask = clamp(
      (1.0 - smoothstep(0.65, 2.5, Math.min(crack1, crack2))) * 0.52 +
        smoothstep(15.2, 18.6, radial) * 0.85,
      0.0,
      1.0
    );
    const baseY = mix(-1.45, 0.35 + undul, slabEdge) - lavaMask * 0.38;
    return { baseY, lavaMask, rimMask: 0.0 };
  }

  // CALDERA 1200 playable volcanic basin (280m x 280m)
  const r = Math.sqrt(x * x + z * z);

  // North extraction ramp corridor: x near 0, z from -66 to -126
  const rampAlong = smoothstep(-64.0, -110.0, z);
  const rampWidth = mix(22.0, 17.5, rampAlong);
  const rampMask = (1.0 - smoothstep(rampWidth * 0.55, rampWidth, Math.abs(x))) * smoothstep(-58.0, -72.0, z);

  // Outer volcanic crater walls (rise dramatically everywhere except ramp corridor)
  const wallStart = 88.0 + Math.sin(Math.atan2(z, x) * 5.0) * 6.0;
  const rawRim = smoothstep(wallStart, 134.0, r);
  const rimNoise = fbm2(x * 0.032 + 5.2, z * 0.032 - 3.7);
  const wallHeight = rawRim * rawRim * (32.0 + rimNoise * 24.0) * (1.0 - rampMask * 0.92);

  // Extraction pad plateau around (0, -112)
  const padDist = Math.sqrt(x * x + (z + 112.0) * (z + 112.0));
  const padFlat = 1.0 - smoothstep(10.0, 17.0, padDist);
  const rampElevation = rampAlong * 13.8 * rampMask;

  // Basin floor gentle basalt shelves
  const floorNoise = (fbm2(x * 0.025 + 1.4, z * 0.025 + 8.1) - 0.5) * 2.4;

  // 3 Sinuous Molten Lava Channels crossing the caldera floor
  // Channel 1: Cuts SW-to-NE across mid-south basin (player crosses toward Core 1 / Core 2)
  const ch1Line = z - (34.0 + Math.sin(x * 0.055) * 14.0 + Math.cos(x * 0.025) * 6.0);
  const ch1 = 1.0 - smoothstep(3.4, 7.6, Math.abs(ch1Line));

  // Channel 2: Cuts vertically around East Obsidian Isle (guards Core 2 at x=54, z=-14)
  const ch2Line = x - (24.0 + Math.sin(z * 0.062) * 10.0);
  const ch2 = (1.0 - smoothstep(3.6, 8.2, Math.abs(ch2Line))) * smoothstep(52.0, 32.0, z) * smoothstep(-74.0, -52.0, z);

  // Channel 3: Cuts East-West across upper basin before North Fissure / Extraction Ramp
  const ch3Line = z - (-32.0 + Math.cos(x * 0.048) * 11.0);
  const ch3 = (1.0 - smoothstep(3.2, 7.4, Math.abs(ch3Line))) * (1.0 - smoothstep(78.0, 92.0, r));

  // Keep spawn area, core pedestals, and extraction ramp free of raw lava rivers
  const dSpawn = Math.sqrt(x * x + (z - 68.0) * (z - 68.0));
  const dC0 = Math.sqrt((x + 46.0) * (x + 46.0) + (z - 22.0) * (z - 22.0));
  const dC1 = Math.sqrt((x - 54.0) * (x - 54.0) + (z + 14.0) * (z + 14.0));
  const dC2 = Math.sqrt((x + 34.0) * (x + 34.0) + (z + 56.0) * (z + 56.0));

  const safeClear = Math.max(
    1.0 - smoothstep(11.0, 17.0, dSpawn),
    1.0 - smoothstep(9.0, 15.0, dC0),
    1.0 - smoothstep(9.0, 15.0, dC1),
    1.0 - smoothstep(9.0, 15.0, dC2),
    rampMask
  );

  // Natural narrow basalt land-bridge pinch near x = -18 on ch1 so player has tactical route choices
  const bridgePinch = (1.0 - smoothstep(4.0, 9.5, Math.abs(x + 18.0))) * (1.0 - smoothstep(5.0, 12.0, Math.abs(z - 24.0)));

  const lavaMask = clamp(
    Math.max(ch1, Math.max(ch2, ch3)) * (1.0 - safeClear) * (1.0 - bridgePinch * 0.85) * (1.0 - rawRim),
    0.0,
    1.0
  );

  let baseY = floorNoise * (1.0 - padFlat) + wallHeight + rampElevation;
  baseY = mix(baseY, 14.2, padFlat);
  // Lava channels carve a crisp -1.45m glowing canyon beneath the basalt slabs
  baseY -= lavaMask * 1.48;

  return { baseY, lavaMask, rimMask: rawRim };
}

// -----------------------------------------------------------------------------
// GLSL Shared Chunks (Identical Math to CPU Functions Above)
// -----------------------------------------------------------------------------
const GLSL_SHARED_MATH = /* glsl */ `
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    v += amp * valueNoise2D(p);
    p = vec2(p.x * 1.62 - p.y * 1.18 + 13.7, p.x * 1.18 + p.y * 1.62 + 7.3);
    amp *= 0.5;
  }
  return v;
}

float fbm4(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * valueNoise2D(p);
    p = vec2(p.x * 1.72 - p.y * 1.14 + 9.2, p.x * 1.14 + p.y * 1.72 + 4.7);
    amp *= 0.5;
  }
  return v;
}

struct VoronoiHit {
  float edgeDist;
  float cellId;
  vec2 cellCenter;
  vec2 localPos;
  vec2 tilt;
  float cellHeight;
};

VoronoiHit evalVoronoi(vec2 wpos, float scale) {
  vec2 p = wpos * scale;
  vec2 n = floor(p);
  vec2 f = fract(p);

  float md = 8.0;
  vec2 mr = vec2(0.0);
  vec2 mo = vec2(0.0);
  vec2 bestC = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.11 + 0.78 * hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mo = g;
        bestC = n + g + o;
      }
    }
  }

  float edgeDist = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      if (abs(g.x - mo.x) < 0.5 && abs(g.y - mo.y) < 0.5) continue;
      vec2 o = 0.11 + 0.78 * hash22(n + g);
      vec2 r = g + o - f;
      vec2 diff = r - mr;
      float len = length(diff);
      if (len > 1e-4) {
        float d = dot(0.5 * (mr + r), diff / len);
        edgeDist = min(edgeDist, d);
      }
    }
  }

  VoronoiHit vh;
  vh.edgeDist = edgeDist;
  vh.cellId = hash21(n + mo + vec2(17.0, 43.0));
  vh.cellCenter = bestC / scale;
  vh.localPos = -mr / scale;
  vec2 th = hash22(n + mo + vec2(71.0, 19.0));
  vh.tilt = (th - 0.5) * 0.08;
  vh.cellHeight = (vh.cellId - 0.5) * 0.36;
  return vh;
}

// Micro Voronoi border for secondary fractured basalt grain & POM detail
float voronoiEdgeFast(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.15 + 0.7 * hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return sqrt(f2) - sqrt(f1);
}

// Returns vec3(baseY, lavaMask, rimMask) — identical to evalMacroTopologyCPU()
vec3 evalMacroTopology(vec2 xz, float isLab) {
  float x = xz.x;
  float z = xz.y;
  if (isLab > 0.5) {
    float boxD = max(abs(x), abs(z)) - 16.5;
    float radial = length(xz);
    float undul = (fbm2(xz * 0.085 + vec2(3.1, -2.4)) - 0.5) * 1.15;
    float slabEdge = 1.0 - smoothstep(-1.2, 1.8, boxD);
    float crack1 = abs(x * 0.68 + z * 0.73 + sin(z * 0.24) * 2.4);
    float crack2 = abs(-x * 0.62 + z * 0.78 - 3.2 + cos(x * 0.22) * 2.0);
    float lavaMask = clamp(
      (1.0 - smoothstep(0.65, 2.5, min(crack1, crack2))) * 0.52 +
      smoothstep(15.2, 18.6, radial) * 0.85,
      0.0, 1.0
    );
    float baseY = mix(-1.45, 0.35 + undul, slabEdge) - lavaMask * 0.38;
    return vec3(baseY, lavaMask, 0.0);
  }

  float r = length(xz);
  float rampAlong = smoothstep(-64.0, -110.0, z);
  float rampWidth = mix(22.0, 17.5, rampAlong);
  float rampMask = (1.0 - smoothstep(rampWidth * 0.55, rampWidth, abs(x))) * smoothstep(-58.0, -72.0, z);

  float wallStart = 88.0 + sin(atan(z, x) * 5.0) * 6.0;
  float rawRim = smoothstep(wallStart, 134.0, r);
  float rimNoise = fbm2(xz * 0.032 + vec2(5.2, -3.7));
  float wallHeight = rawRim * rawRim * (32.0 + rimNoise * 24.0) * (1.0 - rampMask * 0.92);

  float padDist = length(xz - vec2(0.0, -112.0));
  float padFlat = 1.0 - smoothstep(10.0, 17.0, padDist);
  float rampElevation = rampAlong * 13.8 * rampMask;
  float floorNoise = (fbm2(xz * 0.025 + vec2(1.4, 8.1)) - 0.5) * 2.4;

  float ch1Line = z - (34.0 + sin(x * 0.055) * 14.0 + cos(x * 0.025) * 6.0);
  float ch1 = 1.0 - smoothstep(3.4, 7.6, abs(ch1Line));

  float ch2Line = x - (24.0 + sin(z * 0.062) * 10.0);
  float ch2 = (1.0 - smoothstep(3.6, 8.2, abs(ch2Line))) * smoothstep(52.0, 32.0, z) * smoothstep(-74.0, -52.0, z);

  float ch3Line = z - (-32.0 + cos(x * 0.048) * 11.0);
  float ch3 = (1.0 - smoothstep(3.2, 7.4, abs(ch3Line))) * (1.0 - smoothstep(78.0, 92.0, r));

  float dSpawn = length(xz - vec2(0.0, 68.0));
  float dC0 = length(xz - vec2(-46.0, 22.0));
  float dC1 = length(xz - vec2(54.0, -14.0));
  float dC2 = length(xz - vec2(-34.0, -56.0));

  float safeClear = max(
    max(1.0 - smoothstep(11.0, 17.0, dSpawn), 1.0 - smoothstep(9.0, 15.0, dC0)),
    max(max(1.0 - smoothstep(9.0, 15.0, dC1), 1.0 - smoothstep(9.0, 15.0, dC2)), rampMask)
  );

  float bridgePinch = (1.0 - smoothstep(4.0, 9.5, abs(x + 18.0))) * (1.0 - smoothstep(5.0, 12.0, abs(z - 24.0)));
  float lavaMask = clamp(
    max(ch1, max(ch2, ch3)) * (1.0 - safeClear) * (1.0 - bridgePinch * 0.85) * (1.0 - rawRim),
    0.0, 1.0
  );

  float baseY = floorNoise * (1.0 - padFlat) + wallHeight + rampElevation;
  baseY = mix(baseY, 14.2, padFlat);
  baseY -= lavaMask * 1.48;
  return vec3(baseY, lavaMask, rawRim);
}

// Physical 1200°C Blackbody Radiation Curve (crisp cinematic HDR — triggers selective bloom only on white-hot cores!)
vec3 blackbodyMagma(float t) {
  float x = clamp(t, 0.0, 1.25);
  vec3 c0 = vec3(0.012, 0.006, 0.006);   // Cool basalt char
  vec3 c1 = vec3(0.38, 0.014, 0.002);    // 550°C deep crimson
  vec3 c2 = vec3(1.45, 0.18, 0.008);     // 850°C molten vermilion
  vec3 c3 = vec3(2.65, 0.78, 0.050);     // 1050°C blazing orange-gold
  vec3 c4 = vec3(4.05, 2.65, 1.05);      // 1200°C crisp incandescent white-gold

  vec3 col = mix(c0, c1, smoothstep(0.10, 0.34, x));
  col = mix(col, c2, smoothstep(0.34, 0.60, x));
  col = mix(col, c3, smoothstep(0.60, 0.86, x));
  col = mix(col, c4, smoothstep(0.86, 1.15, x));
  return col;
}
`;

// -----------------------------------------------------------------------------
// Dusk Volcanic Nishita Sky + Molten-Orange Underside Fill Ring (also for PMREM)
// -----------------------------------------------------------------------------
const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldDir;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uGlacierMode; // 0.0 = Volcanic Dusk, 1.0 = Arctic Glacier Twilight
uniform float uEruption;    // 0..1 volcanic horizon glow boost
uniform float uIsEnvMap;    // 1.0 when baking PMREM (enhances underside magma bounce!)

${GLSL_SHARED_MATH}

void main() {
  vec3 dir = normalize(vWorldDir);
  float elev = dir.y;
  vec3 sunDir = normalize(uSunDir);
  float sunCos = dot(dir, sunDir);

  // --- VOLCANIC DUSK NISHITA SCATTERING ---
  float zenithT = clamp(elev, 0.0, 1.0);
  float horizonGlow = pow(1.0 - abs(elev), 4.2);
  float tightHorizon = pow(1.0 - abs(elev), 11.0);

  // Rayleigh twilight indigo zenith -> bruised plum-slate -> smoky copper horizon
  vec3 volZenith = vec3(0.022, 0.032, 0.075);
  vec3 volMid = vec3(0.10, 0.065, 0.115);
  vec3 volHoriz = vec3(0.46, 0.15, 0.07) * (1.0 + uEruption * 0.65);

  vec3 volSky = mix(volMid, volZenith, pow(zenithT, 0.52));
  volSky = mix(volSky, volHoriz, horizonGlow * 0.88);

  // Forward Mie solar scattering + crisp volcanic sun disk
  float mie = pow(max(sunCos, 0.0), 8.0) * 0.48 + pow(max(sunCos, 0.0), 64.0) * 1.15;
  float sunDisk = smoothstep(0.9984, 0.9995, sunCos);
  vec3 sunCol = vec3(2.2, 0.78, 0.28);
  volSky += sunCol * mie * (0.45 + 0.55 * horizonGlow);
  volSky += vec3(4.2, 2.1, 0.92) * sunDisk * smoothstep(-0.02, 0.05, elev);

  // Drifting high volcanic ash clouds backlit by lava & dusk sun
  if (elev > 0.01) {
    vec2 cloudUV = dir.xz / (elev + 0.18) * 1.35 + vec2(uTime * 0.012, -uTime * 0.008);
    float c1 = fbm4(cloudUV);
    float c2 = fbm4(cloudUV * 2.1 - vec2(uTime * 0.016, 0.0));
    float ashCloud = smoothstep(0.42, 0.82, c1 * 0.68 + c2 * 0.32) * smoothstep(0.01, 0.18, elev) * (1.0 - smoothstep(0.55, 0.92, elev));
    // Clouds are lit from BELOW by fiery caldera lava orange and rim-lit by dusk sun!
    vec3 cloudDark = vec3(0.045, 0.036, 0.052);
    vec3 cloudLavaUnder = vec3(0.95, 0.24, 0.04) * (0.45 + 0.55 * (1.0 - c2)) * (1.0 + uEruption * 0.9);
    vec3 cloudSunRim = vec3(1.6, 0.62, 0.22) * pow(max(sunCos, 0.0), 4.0);
    vec3 cloudColor = mix(cloudDark, cloudLavaUnder + cloudSunRim * 0.45, smoothstep(0.35, 0.78, 1.0 - c1));
    volSky = mix(volSky, cloudColor, ashCloud * 0.78);
  }

  // Incandescent Molten-Orange Underside Magma Fill Ring (blazes inside PMREM IBL; stays moody dark ash on visible sky!)
  float underMask = smoothstep(0.02, -0.28, elev);
  float lavaAzimuth = 0.65 + 0.35 * sin(atan(dir.z, dir.x) * 4.0 + uTime * 0.4);
  vec3 envLavaUnder = vec3(2.4, 0.52, 0.05) * lavaAzimuth * (1.0 + uEruption * 0.7);
  float fillRing = exp(-pow((elev + 0.16) * 5.2, 2.0));
  envLavaUnder += vec3(3.8, 0.96, 0.14) * fillRing;
  vec3 visAshUnder = vec3(0.065, 0.026, 0.024) + vec3(0.18, 0.048, 0.014) * fillRing * (1.0 + uEruption * 0.5);
  vec3 undersideLava = mix(visAshUnder, envLavaUnder, uIsEnvMap);
  volSky = mix(volSky, undersideLava, underMask);
  volSky += vec3(0.42, 0.11, 0.022) * tightHorizon * (0.45 + uEruption * 0.45);

  // --- REFRACTIVE GLACIER MODE ARCTIC TWILIGHT SKY ---
  vec3 iceZenith = vec3(0.012, 0.038, 0.115);
  vec3 iceMid = vec3(0.035, 0.125, 0.26);
  vec3 iceHoriz = vec3(0.24, 0.48, 0.68);
  vec3 iceSky = mix(iceMid, iceZenith, pow(zenithT, 0.55));
  iceSky = mix(iceSky, iceHoriz, horizonGlow * 0.82);

  // Subtle arctic aurora ribbons overhead
  if (elev > 0.05) {
    vec2 aUV = dir.xz / (elev + 0.35);
    float band = sin(aUV.x * 2.4 + fbm2(aUV * 1.4 + uTime * 0.04) * 3.5) * 0.5 + 0.5;
    float aurora = pow(band, 5.0) * smoothstep(0.06, 0.26, elev) * (1.0 - smoothstep(0.45, 0.85, elev));
    iceSky += mix(vec3(0.06, 0.72, 0.68), vec3(0.18, 0.42, 0.92), band) * aurora * 0.48;
  }
  iceSky += vec3(0.95, 1.3, 1.75) * (pow(max(sunCos, 0.0), 10.0) * 0.32 + pow(max(sunCos, 0.0), 72.0) * 0.85);
  iceSky += vec3(2.4, 3.2, 4.2) * sunDisk * smoothstep(-0.02, 0.05, elev);
  vec3 envIceUnder = vec3(0.08, 0.42, 0.68) + vec3(0.24, 0.95, 1.35) * fillRing;
  vec3 visIceUnder = vec3(0.015, 0.052, 0.105) + vec3(0.04, 0.14, 0.24) * fillRing;
  iceSky = mix(iceSky, mix(visIceUnder, envIceUnder, uIsEnvMap), underMask);

  vec3 col = mix(volSky, iceSky, clamp(uGlacierMode, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

// -----------------------------------------------------------------------------
// Dual-Layer Voronoi Basalt + 10-Step POM + 1200°C Blackbody + Glacier Terrain
// -----------------------------------------------------------------------------
const TERRAIN_VERT = /* glsl */ `
uniform sampler2D uStateTex;
uniform float uWorldSize;
uniform float uFractureScale;
uniform float uTime;
uniform float uIsLab;
uniform float uAmbientHeat;
uniform float uEruption;
uniform float uPyroFrontZ;

varying vec3 vWorldPos;
varying vec3 vMacroNormal;
varying float vLavaMask;
varying float vRimMask;
varying float vPlateCollapse;
varying vec4 vState;

${GLSL_SHARED_MATH}

vec2 worldToStateUV(vec2 xz) {
  return clamp((xz / uWorldSize) + 0.5, 0.002, 0.998);
}

float evalTotalHeight(vec2 xz, out float outLava, out float outRim, out float outCollapse, out vec4 outState) {
  vec3 macro = evalMacroTopology(xz, uIsLab);
  outLava = macro.y;
  outRim = macro.z;

  VoronoiHit vh = evalVoronoi(xz, uFractureScale);
  vec4 localState = texture2D(uStateTex, worldToStateUV(xz));
  vec4 cellState = texture2D(uStateTex, worldToStateUV(vh.cellCenter));
  outState = localState;

  // Pyroclastic wave pressure from south in Caldera mode
  float pyroHeat = (1.0 - uIsLab) * smoothstep(uPyroFrontZ - 26.0, uPyroFrontZ + 4.0, xz.y) * 0.72;

  float cryo = max(localState.g, cellState.g * 0.55);
  float plateCollapse = max(cellState.b, localState.b * 0.7) * (1.0 - cryo * 0.82);
  outCollapse = plateCollapse;

  // Beveled Voronoi basalt plate profile (crisp slab flat top + beveled edge into fissure)
  float crackW = mix(0.055, 0.165, clamp(max(cellState.r, uAmbientHeat) + pyroHeat * 0.45, 0.0, 1.0));
  float plateBevel = smoothstep(crackW * 0.35, crackW + 0.09, vh.edgeDist);

  // Tectonic plate tilts dramatically as it collapses into magma!
  float tiltAmp = 1.0 + plateCollapse * 6.5;
  float tiltOffset = dot(vh.localPos, vh.tilt) * tiltAmp;

  // Solid basalt plate height
  float slabY = (vh.cellHeight + tiltOffset) * plateBevel * (1.0 - macro.y * 0.85) * (1.0 - macro.z * 0.6);
  // Fissure groove depth
  float fissureDrop = -(1.0 - plateBevel) * 0.42 * (1.0 - macro.z * 0.65);
  // Physical plate collapse drop (up to -1.65m into molten rock)
  float sinkDrop = -plateCollapse * 1.65 * (1.0 - macro.z);
  // Tire rut impression in volcanic ash
  float rutDrop = -localState.a * 0.14 * plateBevel;

  // Cryo-Foam flash-freezes molten lava channels into raised traversable black obsidian glass!
  float cryoBridge = smoothstep(0.18, 0.65, localState.g) * macro.y * 1.32;

  // Gentle seismic heave on eruption pulse
  float seismicWave = sin(length(xz) * 0.18 - uTime * 7.5) * uEruption * 0.24 * (1.0 - macro.z);

  return macro.x + slabY + fissureDrop + sinkDrop + rutDrop + cryoBridge + seismicWave;
}

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float lavaM, rimM, collapseM;
  vec4 st;
  float h = evalTotalHeight(wp.xz, lavaM, rimM, collapseM, st);

  // Finite-difference macro normal for rock-solid lighting & POM tangent frame
  float eps = mix(0.65, 0.22, uIsLab);
  float l1, r1, c1; vec4 s1;
  float hx = evalTotalHeight(wp.xz + vec2(eps, 0.0), l1, r1, c1, s1);
  float hz = evalTotalHeight(wp.xz + vec2(0.0, eps), l1, r1, c1, s1);
  vec3 nrm = normalize(vec3(h - hx, eps, h - hz));

  wp.y = h;
  vWorldPos = wp.xyz;
  vMacroNormal = nrm;
  vLavaMask = lavaM;
  vRimMask = rimM;
  vPlateCollapse = collapseM;
  vState = st;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const TERRAIN_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uStateTex;
uniform sampler2D uRockAlbedo;
uniform sampler2D uRockNormal;
uniform sampler2D uRockRough;
uniform float uHasRockPBR;
uniform sampler2D uSlagAlbedo;
uniform sampler2D uSlagNormal;
uniform sampler2D uSlagRough;
uniform float uHasSlagPBR;
uniform float uWorldSize;
uniform float uFractureScale;
uniform float uTime;
uniform float uIsLab;
uniform float uAmbientHeat;
uniform float uGlacierMode;
uniform float uEruption;
uniform float uPyroFrontZ;
uniform vec3 uSunDir;
uniform vec3 uRigPos;
uniform vec3 uRigFwd;
uniform float uHeadlightOn;
uniform vec3 uCryoImpactPos;
uniform float uCryoImpactStrength;
uniform vec3 uBrushPos;
uniform float uBrushRadius;
uniform float uBrushMode; // 0 = off, 1 = melt, 2 = cryo

varying vec3 vWorldPos;
varying vec3 vMacroNormal;
varying float vLavaMask;
varying float vRimMask;
varying float vPlateCollapse;
varying vec4 vState;

${GLSL_SHARED_MATH}

vec2 worldToStateUV(vec2 xz) {
  return clamp((xz / uWorldSize) + 0.5, 0.002, 0.998);
}

// Triplanar world-space 2K WebP PBR sampler (moves with 10-step POM on slabs & never stretches on crater rim!)
vec3 sampleTriplanar(sampler2D tex, vec3 p, vec3 w, float scale) {
  vec2 uvX = vec2(p.z, p.y) * scale;
  vec2 uvY = p.xz * scale;
  vec2 uvZ = vec2(p.x, p.y) * scale;
  vec3 cx = texture2D(tex, uvX).rgb;
  vec3 cy = texture2D(tex, uvY).rgb;
  vec3 cz = texture2D(tex, uvZ).rgb;
  return cx * w.x + cy * w.y + cz * w.z;
}

// Triplanar tangent-space normal decode blended cleanly onto macro normal
vec3 sampleTriplanarNormal(sampler2D tex, vec3 p, vec3 w, float scale) {
  vec3 nx = texture2D(tex, vec2(p.z, p.y) * scale).xyz * 2.0 - 1.0;
  vec3 ny = texture2D(tex, p.xz * scale).xyz * 2.0 - 1.0;
  vec3 nz = texture2D(tex, vec2(p.x, p.y) * scale).xyz * 2.0 - 1.0;
  // Swizzle each projection plane into world-space perturbation deltas
  vec3 wx = vec3(0.0, nx.y, nx.x);
  vec3 wy = vec3(ny.x, 0.0, ny.y);
  vec3 wz = vec3(nz.x, nz.y, 0.0);
  return wx * w.x + wy * w.y + wz * w.z;
}

// Fast height function for 10-step tangent-space POM inner loop & normal taps (locked 60fps!)
float evalPomHeightFast(vec2 xz, float crackWidth, float lavaMask, float cryoMask) {
  float macroEdge = voronoiEdgeFast(xz * uFractureScale);
  float plateH = smoothstep(crackWidth * 0.25, crackWidth + 0.085, macroEdge);
  float microEdge = voronoiEdgeFast(xz * uFractureScale * 2.85 + vec2(4.1, 9.7));
  float microCrack = smoothstep(0.025, 0.11, microEdge);
  float grain = valueNoise2D(xz * 1.65) * 0.14 + valueNoise2D(xz * 5.2) * 0.05;

  float rockH = plateH * (0.74 + 0.14 * microCrack + grain);
  rockH = mix(rockH, 0.80 + 0.12 * microCrack + grain * 0.35, cryoMask * 0.75);
  return mix(rockH, 0.12 + grain * 0.25, lavaMask * (1.0 - cryoMask));
}

// Exact Schlick Fresnel
vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 Nmacro = normalize(vMacroNormal);

  // Tangent basis aligned with world XZ projected onto macro normal
  vec3 T = normalize(cross(vec3(0.0, 0.0, 1.0), Nmacro));
  if (length(T) < 0.01) T = vec3(1.0, 0.0, 0.0);
  vec3 B = normalize(cross(Nmacro, T));

  // Sample dynamic crust state (R=heat, G=cryo, B=collapse, A=tireRut)
  vec4 state = texture2D(uStateTex, worldToStateUV(vWorldPos.xz));
  float pyroZone = (1.0 - uIsLab) * smoothstep(uPyroFrontZ - 26.0, uPyroFrontZ + 4.0, vWorldPos.z);
  float localHeat = clamp(max(state.r, uAmbientHeat) + pyroZone * 0.75 + uEruption * 0.28, 0.0, 1.25);
  float cryo = state.g;
  float collapse = max(vPlateCollapse, state.b);
  float tireRut = state.a;

  // Dynamic crack widening as plates heat up and collapse (razor-tight on cool basalt!)
  float crackWidth = mix(0.020, 0.135, clamp(localHeat * 0.82 + collapse * 0.45, 0.0, 1.0)) * (1.0 - cryo * 0.65);

  // --- 10-STEP TANGENT-SPACE PARALLAX OCCLUSION MAPPING (POM) ---
  vec3 Vts = vec3(dot(V, T), dot(V, B), max(dot(V, Nmacro), 0.18));
  float pomScale = mix(0.42, 0.56, uIsLab) * (1.0 - vRimMask * 0.55);
  vec2 maxOffset = -(Vts.xy / (Vts.z + 0.18)) * pomScale;
  float offLen = length(maxOffset);
  if (offLen > 1.25) maxOffset *= (1.25 / offLen);

  float curLayer = 1.0;
  float stepDepth = 1.0 / 10.0;
  vec2 dUV = maxOffset * stepDepth;
  vec2 curXZ = vWorldPos.xz;
  float curH = evalPomHeightFast(curXZ, crackWidth, vLavaMask, cryo);
  float prevH = curH;
  vec2 prevXZ = curXZ;

  for (int i = 0; i < 10; i++) {
    if (curH >= curLayer) break;
    prevH = curH;
    prevXZ = curXZ;
    curXZ += dUV;
    curLayer -= stepDepth;
    curH = evalPomHeightFast(curXZ, crackWidth, vLavaMask, cryo);
  }
  float afterD = curH - curLayer;
  float beforeD = prevH - (curLayer + stepDepth);
  float weight = clamp(afterD / (afterD - beforeD + 1e-4), 0.0, 1.0);
  vec2 pomXZ = mix(curXZ, prevXZ, weight);

  // Exact Voronoi tectonic slab evaluation at converged POM coordinate
  VoronoiHit vh = evalVoronoi(pomXZ, uFractureScale);
  vec4 cellState = texture2D(uStateTex, worldToStateUV(vh.cellCenter));
  float plateHeat = clamp(max(max(state.r, cellState.r * 0.92), uAmbientHeat) + pyroZone * 0.78 + uEruption * 0.3, 0.0, 1.25);

  // Analytical 3-tap tangent-space micro normal on converged POM surface
  float nEps = mix(0.08, 0.045, uIsLab);
  float hC = evalPomHeightFast(pomXZ, crackWidth, vLavaMask, cryo);
  float hR = evalPomHeightFast(pomXZ + vec2(nEps, 0.0), crackWidth, vLavaMask, cryo);
  float hU = evalPomHeightFast(pomXZ + vec2(0.0, nEps), crackWidth, vLavaMask, cryo);
  float bumpStrength = mix(1.18, 0.65, cryo * 0.7);
  vec3 microN = normalize(vec3((hC - hR) * bumpStrength / nEps, (hC - hU) * bumpStrength / nEps, 1.0));
  vec3 N = normalize(T * microN.x + B * microN.y + Nmacro * microN.z);

  float microEdge = voronoiEdgeFast(pomXZ * uFractureScale * 2.85 + vec2(4.1, 9.7));
  float basaltGrain = fbm4(pomXZ * 1.15 + vh.cellId * 5.0);
  float fineGrit = valueNoise2D(pomXZ * 7.8);

  // Fissure mask: 1.0 inside deep glowing cracks, 0.0 on top of solid rock slabs
  // Suppress honeycomb cracks on towering dark volcanic rim cliffs so mountains stay moody & photoreal!
  float rimQuiet = 1.0 - smoothstep(0.05, 0.42, vRimMask);
  float crackMask = (1.0 - smoothstep(crackWidth * 0.22, crackWidth + 0.055, vh.edgeDist)) * rimQuiet;
  float secondaryCrack = (1.0 - smoothstep(0.012, 0.052, microEdge)) * smoothstep(0.38, 0.92, plateHeat) * rimQuiet;
  float openMagma = clamp(vLavaMask * (1.0 - smoothstep(0.18, 0.52, cryo)), 0.0, 1.0);
  float fissureTotal = clamp(max(crackMask, secondaryCrack * 0.68), 0.0, 1.0);

  // Convective turbulent lava surface flow inside open fissures & magma channels
  vec2 flowUV = pomXZ * 0.24 + vec2(uTime * 0.055, -uTime * 0.042);
  float warp = fbm2(flowUV * 1.4 - vec2(0.0, uTime * 0.08));
  float magmaFlow = fbm4(flowUV + vec2(warp * 1.35, -warp * 1.15));
  float magmaPulse = 0.88 + 0.12 * sin(uTime * 2.4 + vh.cellId * 12.0 + warp * 5.0);

  // Effective Blackbody Temperature at this pixel
  float crackTemp = fissureTotal * (0.28 + plateHeat * 0.84 + collapse * 0.38) * magmaPulse;
  // Lab outer moat cools toward dark crimson slag crust so basalt columns stand out starkly!
  float moatCool = uIsLab * smoothstep(14.5, 19.5, length(pomXZ));
  float channelTemp = openMagma * (0.64 + magmaFlow * 0.48 + uEruption * 0.16) * (1.0 - moatCool * 0.42);
  // Dark solidifying pahoehoe slag rafts floating inside molten rivers for photoreal texture
  float slagRaft = smoothstep(0.46, 0.74, magmaFlow) * openMagma * (1.0 - uEruption * 0.45);
  channelTemp = mix(channelTemp, 0.22, slagRaft * 0.76);
  // Tire ruts expose faint glowing ember seams in hot volcanic ash!
  float rutEmber = tireRut * smoothstep(0.28, 0.85, plateHeat + 0.22) * (0.45 + 0.55 * fineGrit) * 0.46;
  // Sparse dark-red volcanic fissure veins deep on rim cliff bases
  float rimVeins = vRimMask * (1.0 - smoothstep(0.015, 0.055, voronoiEdgeFast(pomXZ * 0.09 + vec2(0.0, vWorldPos.y * 0.14)))) * smoothstep(24.0, 4.0, vWorldPos.y) * (0.36 + uEruption * 0.35);

  float rawTemp = max(max(crackTemp, channelTemp), max(rutEmber, rimVeins));
  // Cryo-Foam quenches temperature immediately — except thin glowing thaw warning cracks when cryo is fading (0.15..0.38)!
  float thawWarning = smoothstep(0.14, 0.23, cryo) * (1.0 - smoothstep(0.27, 0.40, cryo)) * fissureTotal * 0.85;
  float finalTemp = rawTemp * (1.0 - smoothstep(0.12, 0.48, cryo)) + thawWarning;

  // Lighting vectors (N stays pristine for Refractive Glacier Mode; Nv gains vesicular basalt Sobel micro-normals in Volcanic Mode!)
  float dist = length(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 0.001);
  float NdotH = max(dot(N, H), 0.0);

  // =========================================================================
  // MODE A: VOLCANIC BASALT + 2K WEBP PBR CRUSTED ROCK & FERRIC SLAG + 1200°C BLACKBODY MAGMA
  // =========================================================================
  float obsidianMask = smoothstep(0.16, 0.55, cryo);
  vec3 Nv = N;
  vec3 basaltTexLin = vec3(0.042, 0.041, 0.044);
  float basaltTexLum = 0.28;
  float pbrRoughVal = 0.78;
  float hasAnyPBR = max(uHasRockPBR, uHasSlagPBR);

  if (hasAnyPBR > 0.5 && uGlacierMode < 0.995) {
    vec3 triW = abs(Nmacro);
    triW = pow(triW, vec3(4.0));
    triW /= max(dot(triW, vec3(1.0)), 0.0001);

    // Anchor triplanar coords to POM-converged XZ so crusted rock relief moves with parallax depth!
    vec3 basaltPos = vec3(pomXZ.x, vWorldPos.y, pomXZ.y);
    float bScale = mix(0.13, 0.21, uIsLab);
    float sScale = bScale * 1.48;
    float detailFade = 1.0 - smoothstep(28.0, 145.0, dist);
    vec2 rotXZ = vec2(pomXZ.x * 0.80 - pomXZ.y * 0.60, pomXZ.x * 0.60 + pomXZ.y * 0.80);

    // 1. Desert sandstone stratified crust -> re-graded into dark vesicular basalt charcoal + sharp 2K normals/roughness
    vec3 rockSRGB = sampleTriplanar(uRockAlbedo, basaltPos, triW, bScale);
    vec3 rockFine = texture2D(uRockAlbedo, rotXZ * (bScale * 2.1)).rgb;
    rockSRGB = mix(rockSRGB, rockSRGB * 0.66 + rockFine * 0.34, detailFade * triW.y);
    float rockLum = dot(rockSRGB, vec3(0.299, 0.587, 0.114));
    vec3 volcanicRockLin = mix(vec3(0.016, 0.017, 0.022), vec3(0.098, 0.088, 0.084), smoothstep(0.14, 0.82, rockLum));
    float rockRough = sampleTriplanar(uRockRough, basaltPos, triW, bScale).r;

    // 2. Oxidized ferric rust-steel crust blended along fractured rims, ridges & crater walls
    vec3 slagSRGB = sampleTriplanar(uSlagAlbedo, basaltPos, triW, sScale);
    vec3 slagLin = pow(max(slagSRGB, vec3(0.001)), vec3(2.2)) * vec3(0.30, 0.18, 0.14);
    float slagRough = sampleTriplanar(uSlagRough, basaltPos, triW, sScale).r;

    float slagWeight = clamp(
      (1.0 - smoothstep(0.03, 0.30, vh.edgeDist)) * 0.52 +
      vRimMask * 0.44 +
      smoothstep(0.48, 0.86, basaltGrain) * 0.24,
      0.0,
      0.68
    ) * uHasSlagPBR;

    basaltTexLin = mix(volcanicRockLin, mix(volcanicRockLin, slagLin, 0.58), slagWeight);
    basaltTexLum = mix(rockLum, dot(slagSRGB, vec3(0.299, 0.587, 0.114)), slagWeight * 0.5);
    pbrRoughVal = clamp(mix(rockRough, slagRough, slagWeight) * 0.88 + 0.12, 0.42, 0.96);

    // Crisp 2K tangent-space normal perturbation (attenuated on molten rivers & mirror cryo-obsidian)
    float nrmMask = (1.0 - openMagma) * mix(1.0, 0.32, obsidianMask) * (1.0 - uGlacierMode) * detailFade;
    if (nrmMask > 0.02) {
      vec3 nRock = sampleTriplanarNormal(uRockNormal, basaltPos, triW, bScale);
      vec3 nSlag = sampleTriplanarNormal(uSlagNormal, basaltPos, triW, sScale);
      vec3 nBlend = mix(nRock, nSlag, slagWeight * 0.65);
      nBlend -= N * dot(nBlend, N);
      Nv = normalize(N + nBlend * (0.95 * nrmMask));
    }
  }

  float NvdotL = max(dot(Nv, L), 0.0);
  float NvdotV = max(dot(Nv, V), 0.001);
  float NvdotH = max(dot(Nv, H), 0.0);

  vec3 basaltAlbedo = mix(vec3(0.024, 0.025, 0.030), vec3(0.068, 0.062, 0.065), basaltGrain);
  basaltAlbedo = mix(basaltAlbedo, vec3(0.015, 0.014, 0.017), vh.cellId * 0.45);
  if (hasAnyPBR > 0.5) {
    // Fuse crisp crusted basalt strata & ferric slag detail while keeping bold Voronoi slab contrast!
    vec3 photoBasalt = basaltTexLin * mix(0.76, 1.36, basaltGrain) * mix(1.12, 0.60, vh.cellId * 0.52);
    basaltAlbedo = mix(basaltAlbedo, photoBasalt, 0.88);
  }
  // Ash dust settles lightly on flat upper plateaus; tire ruts darken compacted volcanic ash
  float ashDust = smoothstep(0.72, 0.96, Nv.y) * smoothstep(0.35, 0.85, fineGrit) * (1.0 - fissureTotal);
  basaltAlbedo = mix(basaltAlbedo, vec3(0.092, 0.084, 0.080), ashDust * 0.34);
  basaltAlbedo *= (1.0 - tireRut * 0.42);

  // Cryo-quenched obsidian glass: jet-black glassy volcanic rock with icy blue-white frost veins!
  float frostEdge = smoothstep(0.18, 0.55, cryo) * (1.0 - smoothstep(0.02, 0.14, microEdge) * 0.65);
  vec3 obsidianCol = mix(vec3(0.014, 0.020, 0.028), vec3(0.18, 0.48, 0.68), frostEdge * 0.55);
  vec3 rockAlbedo = mix(basaltAlbedo, obsidianCol, obsidianMask);

  // Roughness: crisp 2K WebP rock/slag roughness maps vs mirror-slick obsidian (0.14..0.24)
  float vesicleRough = mix(0.72 + 0.22 * (1.0 - fineGrit), pbrRoughVal, hasAnyPBR);
  float roughness = mix(vesicleRough, 0.14 + 0.12 * fineGrit, obsidianMask);
  roughness = mix(roughness, 0.35, slagRaft * 0.5);

  // Micro-crevice cavity AO from rock luminance
  float poreAO = mix(1.0, 0.74 + 0.32 * smoothstep(0.12, 0.62, basaltTexLum), hasAnyPBR * (1.0 - obsidianMask));

  // GGX-inspired specular + Dusk Sky / Underside Lava IBL bounce
  float alpha = roughness * roughness;
  float alpha2 = alpha * alpha;
  float denom = NvdotH * NvdotH * (alpha2 - 1.0) + 1.0;
  float D = alpha2 / (3.14159 * denom * denom + 1e-4);
  vec3 F0 = mix(vec3(0.044), vec3(0.068, 0.085, 0.10), obsidianMask);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  vec3 specSun = (D * F) * NvdotL * vec3(2.2, 0.88, 0.42) * 0.48;

  // Ambient hemisphere IBL: cool dusk indigo sky on top + incandescent lava bounce from fissures!
  vec3 skyIrradiance = mix(vec3(0.16, 0.075, 0.045), vec3(0.08, 0.11, 0.20), clamp(Nv.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 diffSun = rockAlbedo * NvdotL * vec3(1.55, 0.62, 0.30) * poreAO;
  vec3 diffAmb = rockAlbedo * skyIrradiance * (0.55 + 0.45 * smoothstep(0.0, 0.25, vh.edgeDist)) * poreAO;

  // Local fissure rim bounce-light: bevel walls & vesicular pores near glowing cracks catch fiery orange light!
  float fissureBounceMask = smoothstep(crackWidth + 0.20, crackWidth * 0.35, vh.edgeDist) * (1.0 - fissureTotal * 0.45) * rimQuiet;
  vec3 fissureBounce = vec3(1.18, 0.25, 0.025) * fissureBounceMask * plateHeat * (1.0 - obsidianMask) * (0.35 + 0.65 * (1.0 - Nv.y));

  // Specular sky/lava reflection on glossy quenched obsidian glass & fractured basalt cleavage facets
  vec3 R = reflect(-V, N);
  vec3 Rv = reflect(-V, Nv);
  vec3 envRefl = mix(vec3(0.45, 0.13, 0.03), vec3(0.10, 0.17, 0.34), smoothstep(-0.1, 0.5, Rv.y));
  vec3 specEnv = fresnelSchlick(NvdotV, F0) * envRefl * (1.0 - roughness) * 1.15;

  // Crawler Dual Headlight Cones + crisp under-chassis contact AO shadow on basalt!
  vec3 headlightContrib = vec3(0.0);
  float rigShadow = 1.0;
  if (uHeadlightOn > 0.5) {
    vec2 relRig = vWorldPos.xz - uRigPos.xz;
    vec2 fwd2 = normalize(uRigFwd.xz + vec2(1e-5, 0.0));
    vec2 rgt2 = vec2(-fwd2.y, fwd2.x);
    float locF = dot(relRig, fwd2);
    float locR = dot(relRig, rgt2);
    // Elliptical underbody contact shadow directly beneath the 6x6 chassis & tires
    float boxAO = length(vec2(locR / 1.85, locF / 2.85));
    rigShadow = mix(0.28, 1.0, smoothstep(0.65, 1.25, boxAO));

    vec3 toFrag = vWorldPos - (uRigPos + vec3(0.0, 1.45, 0.0) + uRigFwd * 2.1);
    float distH = length(toFrag);
    vec3 dirH = toFrag / max(distH, 0.001);
    float cone = smoothstep(0.76, 0.96, dot(dirH, normalize(uRigFwd - vec3(0.0, 0.16, 0.0))));
    float atten = 1.0 / (1.0 + distH * distH * 0.0045);
    float hNdotL = max(dot(Nv, -dirH), 0.0);
    vec3 hLightCol = vec3(1.85, 2.05, 2.35);
    headlightContrib = (rockAlbedo * hNdotL + F * 0.24) * hLightCol * cone * atten * 1.65;
  }

  // Active Cryo-Foam impact glow flash on surface
  vec3 cryoFlash = vec3(0.0);
  if (uCryoImpactStrength > 0.01) {
    float cd = length(vWorldPos.xz - uCryoImpactPos.xz);
    float ring = exp(-cd * cd * 0.085) * uCryoImpactStrength;
    cryoFlash = vec3(0.18, 0.82, 1.35) * ring;
  }

  // Physical Blackbody Magma Emission (HDR -> triggers selective UnrealBloomPass!)
  vec3 magmaEmission = blackbodyMagma(finalTemp) * smoothstep(0.14, 0.30, finalTemp);
  // Subtle icy subsurface gleam inside freshly quenched Cryo-Foam obsidian fissures
  vec3 cryoVeins = vec3(0.12, 0.56, 0.96) * obsidianMask * (1.0 - smoothstep(0.01, 0.085, microEdge)) * (0.25 + 0.50 * cryo);

  vec3 volcanicColor = (diffSun + diffAmb + specSun + specEnv) * rigShadow + fissureBounce + headlightContrib + magmaEmission + cryoVeins + cryoFlash;

  // Pyroclastic approaching wall red-ash ember glow in Caldera mode
  if (uIsLab < 0.5 && pyroZone > 0.01) {
    float ashWave = fbm2(pomXZ * 0.14 + vec2(0.0, -uTime * 1.8));
    volcanicColor += vec3(1.1, 0.18, 0.025) * pyroZone * pyroZone * (0.4 + 0.6 * ashWave);
  }

  // =========================================================================
  // MODE B: REFRACTIVE GLACIER MODE (Flip uGlacierMode -> 1.0)
  // Deep refractive glacial blue ice plates + layered parallax cracks + cyan SSS + frost sparkles!
  // =========================================================================
  vec3 finalColor = volcanicColor;
  if (uGlacierMode > 0.001) {
    // Three parallax refracted depth layers inside translucent sapphire glacier ice!
    vec2 refrRay = -(Vts.xy / (Vts.z + 0.28));
    float iceCrack1 = 1.0 - smoothstep(0.012, 0.075, voronoiEdgeFast((pomXZ + refrRay * 0.34) * uFractureScale * 1.45));
    float iceCrack2 = 1.0 - smoothstep(0.010, 0.068, voronoiEdgeFast((pomXZ + refrRay * 0.74) * uFractureScale * 2.15 + vec2(7.3, 2.1)));
    float iceCrack3 = 1.0 - smoothstep(0.016, 0.088, vh.edgeDist);
    float deepCracks = clamp(iceCrack3 + iceCrack1 * 0.55 + iceCrack2 * 0.38, 0.0, 1.0);

    // Rich deep sapphire-cobalt glacier body -> turquoise-cyan subsurface glow in fissures!
    float meltFactor = clamp(plateHeat * 0.85 + vLavaMask * 0.55 * (1.0 - moatCool * 0.6), 0.0, 1.1);
    float frostCover = smoothstep(0.15, 0.65, cryo);
    vec3 deepGlacier = vec3(0.010, 0.055, 0.145);
    vec3 midGlacier = vec3(0.028, 0.175, 0.34);
    vec3 brightCyanSSS = vec3(0.14, 0.88, 1.42);

    vec3 iceBase = mix(deepGlacier, midGlacier, smoothstep(0.04, 0.38, vh.edgeDist));
    // Deep internal parallax fracture layers glowing cool sapphire-cyan beneath the surface
    iceBase += vec3(0.05, 0.38, 0.72) * iceCrack1 * 0.42;
    iceBase += vec3(0.02, 0.22, 0.48) * iceCrack2 * 0.32;
    // Crisp frosted snow/hoarfrost caps when cryo-quenched or on micro-ridges
    float snowMask = clamp(frostCover * 0.82 + smoothstep(0.72, 0.94, basaltGrain) * 0.22 * (1.0 - deepCracks), 0.0, 1.0);
    iceBase = mix(iceBase, vec3(0.46, 0.66, 0.78), snowMask * 0.58);

    // Sharp icy Fresnel specular reflection of arctic twilight + aurora
    float iceRough = mix(0.08 + 0.07 * fineGrit, 0.44, snowMask);
    float ia = iceRough * iceRough;
    float ia2 = ia * ia;
    float iden = NdotH * NdotH * (ia2 - 1.0) + 1.0;
    float iD = min(ia2 / (3.14159 * iden * iden + 1e-4), 10.0);
    vec3 iF = fresnelSchlick(NdotV, vec3(0.028, 0.045, 0.068));
    vec3 arcticRefl = mix(vec3(0.04, 0.20, 0.38), vec3(0.26, 0.56, 0.78), smoothstep(-0.1, 0.55, R.y));
    vec3 iceSpec = iD * iF * NdotL * vec3(0.95, 1.35, 1.75) * 0.36 + iF * arcticRefl * (1.0 - iceRough) * 1.0;

    // Crystalline frost micro-facet sparkles (sharp twinkling diamond glints!)
    vec2 spCell = floor(pomXZ * 16.0);
    vec2 spHash = hash22(spCell);
    vec3 facetN = normalize(N + vec3(spHash.x - 0.5, 0.0, spHash.y - 0.5) * 0.58);
    float glint = pow(max(dot(reflect(-V, facetN), L), 0.0), 72.0) * smoothstep(0.72, 0.98, hash21(spCell + 3.1));
    vec3 frostSparkle = vec3(1.35, 1.95, 2.55) * glint * (0.4 + 0.75 * snowMask);

    // Glowing turquoise glacial crevasses (triggers crisp selective HDR bloom without whiteout glare!)
    float glowCore = clamp((iceCrack3 * (0.35 + meltFactor * 0.85) + openMagma * (0.65 - moatCool * 0.45)) * (1.0 - frostCover * 0.82), 0.0, 1.15);
    vec3 crevasseGlow = mix(vec3(0.12, 0.68, 1.12), vec3(0.62, 1.55, 2.15), smoothstep(0.58, 1.08, glowCore)) * smoothstep(0.22, 0.95, glowCore) * 0.62;

    vec3 iceColor = iceBase * (0.36 + 0.68 * NdotL) + iceSpec + frostSparkle + crevasseGlow + cryoFlash;
    finalColor = mix(volcanicColor, iceColor, clamp(uGlacierMode, 0.0, 1.0));
  }

  // Interactive Lab Cursor Ring Highlight (sleek subtle 3D brush reticle on slab!)
  if (uBrushMode > 0.5) {
    float bd = length(vWorldPos.xz - uBrushPos.xz);
    float ring = smoothstep(uBrushRadius * 0.22, 0.0, abs(bd - uBrushRadius));
    vec3 ringCol = (uBrushMode < 1.5)
      ? mix(vec3(2.4, 0.85, 0.16), vec3(0.32, 1.85, 2.7), uGlacierMode)
      : vec3(0.32, 1.75, 2.65);
    finalColor += ringCol * ring * 0.55;
  }

  // Atmospheric volcanic ash / arctic mist distance aerial perspective (clean twilight contrast!)
  float fogRate = mix(0.0040, 0.0072, uIsLab);
  float fogAmt = 1.0 - exp(-dist * dist * fogRate * fogRate * 1.15);
  vec3 volFogCol = mix(vec3(0.11, 0.045, 0.042), vec3(0.22, 0.075, 0.042), uEruption);
  vec3 iceFogCol = vec3(0.045, 0.125, 0.235);
  vec3 fogCol = mix(volFogCol, iceFogCol, uGlacierMode);
  finalColor = mix(finalColor, fogCol, clamp(fogAmt, 0.0, 0.86));

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

// -----------------------------------------------------------------------------
// GPU-Instanced Embers / Volcanic Ash / Glacier Frost Sparks (1 Draw Call!)
// -----------------------------------------------------------------------------
const EMBER_VERT = /* glsl */ `
attribute vec4 aSeed;   // xyz = base pos, w = phase/scale
attribute vec4 aBurst;  // xyz = dynamic burst pos, w = life (0 = ambient, >0 = burst)
attribute float aKind;  // 0 = ember/spark, 1 = cryo frost droplet

uniform float uTime;
uniform float uWorldSpan;
uniform float uGlacierMode;
uniform float uEruption;
uniform vec3 uFocusPos;

varying float vAlpha;
varying float vHeat;
varying float vKind;
varying vec2 vUv;

void main() {
  vUv = uv;
  vKind = aKind;

  vec3 worldCenter;
  float scale;
  float alpha;
  float heat;

  if (aBurst.w > 0.001) {
    // Dynamic burst particle (mouse drag sparks, wheel kickup, cryo mist!)
    worldCenter = aBurst.xyz;
    float life = clamp(aBurst.w, 0.0, 1.0);
    scale = mix(0.06, 0.24, aKind) * sin(life * 3.14159);
    alpha = smoothstep(0.0, 0.18, life) * smoothstep(1.0, 0.25, life);
    heat = mix(0.55 + life * 0.65, 1.0, aKind);
  } else {
    // Ambient swirling convective caldera embers drifting around focus/camera
    float speed = (0.8 + aSeed.w * 1.4) * (1.0 + uEruption * 1.25);
    float cycle = fract(uTime * 0.085 * speed + aSeed.w * 7.13);
    float y = -0.5 + cycle * mix(16.0, 26.0, uEruption);
    float swirl = uTime * (0.7 + aSeed.w) + aSeed.x * 0.35;
    vec2 offset = mod(aSeed.xz - uFocusPos.xz + uWorldSpan * 0.5, uWorldSpan) - uWorldSpan * 0.5;
    worldCenter = vec3(
      uFocusPos.x + offset.x + sin(swirl) * (0.8 + cycle * 2.2),
      y,
      uFocusPos.z + offset.y + cos(swirl * 0.85) * (0.8 + cycle * 2.2)
    );
    scale = (0.045 + fract(aSeed.w * 13.7) * 0.095) * (1.0 + uEruption * 0.45);
    alpha = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.68, 1.0, cycle));
    heat = 0.55 + 0.55 * sin(uTime * 4.5 + aSeed.w * 19.0) * 0.5 + 0.3;
  }

  vAlpha = alpha;
  vHeat = heat;

  // Camera-facing billboard quad
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // Slight vertical stretch for fast rising embers
  vec3 pos = worldCenter + (camRight * position.x + camUp * position.y * mix(1.45, 1.0, aKind)) * scale;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;

const EMBER_FRAG = /* glsl */ `
precision highp float;
uniform float uGlacierMode;

varying float vAlpha;
varying float vHeat;
varying float vKind;
varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 4.2);

  // Volcanic crisp orange-white ember vs Glacier diamond-frost glint vs Cryo-Foam burst
  vec3 emberCol = mix(vec3(2.4, 0.52, 0.08), vec3(4.2, 2.55, 0.95), clamp(vHeat, 0.0, 1.0));
  vec3 glacierCol = mix(vec3(0.32, 1.15, 1.95), vec3(1.5, 2.3, 3.0), clamp(vHeat, 0.0, 1.0));
  vec3 cryoCol = vec3(0.32, 1.05, 1.55);

  vec3 col = mix(emberCol, glacierCol, uGlacierMode);
  col = mix(col, cryoCol, vKind);

  gl_FragColor = vec4(col * core, core * vAlpha * mix(1.0, 0.62, vKind));
}
`;

// -----------------------------------------------------------------------------
// GPU 1x1 Ping-Pong Real-Time Eye-Adaptation Auto-Exposure Shader
// -----------------------------------------------------------------------------
const VOLCANIC_AUTO_EXP_SHADER = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tSceneHDR;
    uniform sampler2D tPrevExp;
    uniform float uDt;
    uniform float uInit;
    uniform float uGlacierMode;

    varying vec2 vUv;

    void main() {
      // Center-weighted 8x8 grid log-luminance integration (smooth, zero brightness pumping!)
      float logSum = 0.0;
      float wSum = 0.0;
      for (int y = 0; y < 8; y++) {
        for (int x = 0; x < 8; x++) {
          vec2 suv = vec2((float(x) + 0.5) / 8.0, (float(y) + 0.5) / 8.0);
          vec3 c = texture2D(tSceneHDR, suv).rgb;
          float lum = dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722));
          float w = 1.38 - length(suv - vec2(0.5));
          // Tight upper clamp prevents localized Cryo-Foam jet or 1200C fissure from flickering basalt exposure
          logSum += log(clamp(lum, 0.048, 2.2)) * w;
          wSum += w;
        }
      }
      float avgLum = exp(logSum / max(wSum, 1e-4));
      // Calibrated middle-grey key for dark volcanic dusk basalt (0.155) & arctic glacier twilight (0.195)
      float targetKey = mix(0.155, 0.195, uGlacierMode);
      float desiredExp = clamp(targetKey / max(avgLum, 0.105), 0.84, 1.12);

      float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
      if (!(prevExp > 0.1 && prevExp < 5.0)) prevExp = desiredExp;
      float adaptSpeed = (desiredExp < prevExp) ? 1.15 : 0.80;
      float adapted = (uInit > 0.5)
        ? desiredExp
        : mix(prevExp, desiredExp, clamp(1.0 - exp(-uDt * adaptSpeed), 0.0, 1.0));

      gl_FragColor = vec4(adapted, avgLum, desiredExp, 1.0);
    }
  `,
};

// -----------------------------------------------------------------------------
// Merged Post-Processing Shader: Heat-Haze + Volumetric Volcanic Dusk Ash-Shafts
// + Magma Underglow + Eye-Adapted AgX Filmic Tone Mapping + Vignette + sRGB
// -----------------------------------------------------------------------------
const VOLCANIC_POST_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tAutoExp: { value: null },
    uTime: { value: 0 },
    uHeatHaze: { value: 0.72 },
    uGlacierMode: { value: 0.0 },
    uEruption: { value: 0.0 },
    uIsLab: { value: 0.0 },
    uExposure: { value: 1.00 },
    uChroma: { value: 0.0011 },
    uThermalDanger: { value: 0.0 },
    uCryoTint: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSunScreenPos: { value: new THREE.Vector2(0.65, 0.72) },
    uSunVisible: { value: 0.6 },
    uSunDir: { value: new THREE.Vector3(0.46, 0.135, -0.878).normalize() },
    uInvProjection: { value: new THREE.Matrix4() },
    uCamMatrixWorld: { value: new THREE.Matrix4() },
    uCameraPos: { value: new THREE.Vector3() },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tAutoExp;
    uniform float uTime;
    uniform float uHeatHaze;
    uniform float uGlacierMode;
    uniform float uEruption;
    uniform float uIsLab;
    uniform float uExposure;
    uniform float uChroma;
    uniform float uThermalDanger;
    uniform float uCryoTint;
    uniform vec2 uResolution;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform vec3 uSunDir;
    uniform mat4 uInvProjection;
    uniform mat4 uCamMatrixWorld;
    uniform vec3 uCameraPos;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float vNoise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
        mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    // Stephen Hill fitted ACES RRT+ODT Filmic Tone Mapping (razor-crisp basalt blacks + clean 1200C blackbody highlight roll-off)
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
      return clamp(ACESOutputMat * (a / b), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    // Reconstruct world ray & linear scene distance from hardware DepthTexture
    float getLinearSceneDist(vec2 uv, out vec3 outRd) {
      vec4 ndcFar = vec4(uv * 2.0 - 1.0, 1.0, 1.0);
      vec4 viewRay = uInvProjection * ndcFar;
      viewRay.xyz /= viewRay.w;
      outRd = normalize((uCamMatrixWorld * vec4(viewRay.xyz, 0.0)).xyz);

      float rawDepth = texture2D(tDepth, uv).r;
      if (rawDepth >= 0.99995) return 420.0;
      vec4 clip = vec4(uv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
      vec4 vPos = uInvProjection * clip;
      vPos.xyz /= vPos.w;
      return length(vPos.xyz);
    }

    void main() {
      vec2 uv = vUv;
      float aspect = uResolution.x / max(uResolution.y, 1.0);

      // Sample base HDR luminance slightly below current pixel so rising heat-haze floats ABOVE glowing fissures!
      vec3 belowCol = texture2D(tDiffuse, clamp(uv - vec2(0.0, 0.035), 0.002, 0.998)).rgb;
      vec3 curProbe = texture2D(tDiffuse, uv).rgb;
      float warmEnergy = max(belowCol.r - belowCol.b * 0.72, 0.0) + max(curProbe.r - curProbe.b * 0.72, 0.0) * 0.5;
      float hazeMask = smoothstep(0.45, 2.2, warmEnergy) * (1.0 - smoothstep(0.72, 0.96, uv.y));
      float hazeAmp = uHeatHaze * (1.0 - uGlacierMode) * hazeMask * 0.0032;

      // Rising convective air shimmer waves
      float w1 = sin(uv.y * 62.0 - uTime * 9.5 + uv.x * 19.0);
      float w2 = cos(uv.y * 105.0 - uTime * 14.2 - uv.x * 31.0);
      vec2 shimmerUV = clamp(uv + vec2(w1 * 0.7 + w2 * 0.3, w2 * 0.45) * hazeAmp, 0.001, 0.999);

      // Subtle peripheral action-cam chromatic aberration
      vec2 fromCenter = shimmerUV - 0.5;
      float r2 = dot(fromCenter, fromCenter);
      vec2 caOff = fromCenter * (uChroma + uThermalDanger * 0.0030) * r2 * 2.4;

      float cr = texture2D(tDiffuse, clamp(shimmerUV + caOff, 0.001, 0.999)).r;
      float cg = texture2D(tDiffuse, shimmerUV).g;
      float cb = texture2D(tDiffuse, clamp(shimmerUV - caOff, 0.001, 0.999)).b;
      vec3 hdr = vec3(cr, cg, cb);

      // --- VOLUMETRIC VOLCANIC DUSK ASH-SHAFTS CATCHING WARM MAGMA UNDERGLOW ---
      vec3 rd;
      float sceneDist = getLinearSceneDist(shimmerUV, rd);
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime * 17.3) * 32.0, vec2(0.06711056, 0.00583715))));
      // Keep foreground cab-cam windshield, Cryo-Foam jet & near basalt slabs 100% razor sharp!
      float nearProtect = smoothstep(3.2, 12.5, sceneDist);

      // Component 1: 12-Tap Depth-Occluded Volcanic Dusk Sun Ash-Shafts slicing over caldera ridges & basalt columns
      vec3 duskShafts = vec3(0.0);
      if (uSunVisible > 0.02) {
        vec2 toSun = shimmerUV - uSunScreenPos;
        float rLen = length(toSun);
        vec2 stepUv = toSun * (min(0.52, rLen) / max(rLen, 0.0001) / 12.0);
        vec2 rayUv = shimmerUV - stepUv * ign;
        float decay = 1.0;
        float shaftAcc = 0.0;
        for (int i = 0; i < 12; i++) {
          rayUv -= stepUv;
          vec2 cUv = clamp(rayUv, 0.002, 0.998);
          float dTap = texture2D(tDepth, cUv).r;
          // Exact 24-bit perspective sky test (near=0.25, far=850; 260m crater rim <= 0.99935, sky = 1.0)
          float skyOpen = smoothstep(0.99945, 0.99995, dTap);
          // Drifting smoky volcanic ash density modulates crepuscular beams organically
          float ashTex = 0.55 + 0.45 * vNoise2(cUv * vec2(5.5 * aspect, 4.2) + vec2(uTime * 0.06, -uTime * 0.09));
          shaftAcc += skyOpen * ashTex * decay;
          decay *= 0.86;
        }
        float sunDist = length((shimmerUV - uSunScreenPos) * vec2(aspect, 1.0));
        float radial = exp(-sunDist * 1.45);
        vec3 shaftTint = mix(
          vec3(1.18, 0.42, 0.14) * (1.0 + uEruption * 0.55),
          vec3(0.24, 0.62, 0.95),
          uGlacierMode
        );
        float modeWeight = mix(1.0, 0.36, uGlacierMode);
        duskShafts = shaftTint * (shaftAcc * 0.022 * uSunVisible * radial * modeWeight * (0.35 + 0.65 * nearProtect));
      }

      // Component 2: 8-Step Depth-Bounded World-Space Sculpted Diagonal Ash-Shafts Catching Warm Magma Underglow!
      vec3 ashVeil = vec3(0.0);
      float tStart = mix(7.5, 12.0, uIsLab);
      float tMax = min(sceneDist, mix(105.0, 42.0, uIsLab));
      if (tMax > tStart + 1.0) {
        float stepLen = (tMax - tStart) / 8.0;
        float t = tStart + stepLen * ign;
        vec3 sunDir = normalize(uSunDir);
        vec2 sunPerp = normalize(vec2(-sunDir.z, sunDir.x));
        float cosTheta = max(dot(rd, sunDir), 0.0);
        float sunPhase = 0.22 + 0.78 * pow(cosTheta, 5.0);
        float slabTop = mix(26.0, 12.0, uIsLab);
        float ashFreq = mix(0.048, 0.14, uIsLab);

        for (int i = 0; i < 8; i++) {
          vec3 p = uCameraPos + rd * t;
          float hNorm = clamp((p.y + 1.2) / slabTop, 0.0, 1.0);
          float hEnv = smoothstep(0.0, 0.16, hNorm) * (1.0 - smoothstep(0.28, 1.0, hNorm));
          if (hEnv > 0.005) {
            // Distinct slanted ash-beam columns with dark moody twilight air between shafts (zero flat wash!)
            vec2 driftXZ = p.xz * ashFreq + vec2(uTime * 0.065 - p.y * 0.018, -uTime * 0.045);
            float plume1 = vNoise2(driftXZ);
            float plume2 = vNoise2(driftXZ * 2.15 + vec2(3.7, -uTime * 0.10));
            float shaftWave = sin(dot(p.xz, sunPerp) * mix(0.085, 0.28, uIsLab) - p.y * 0.14 + uTime * 0.12) * 0.5 + 0.5;
            float beamSculpt = pow(shaftWave, 2.4);
            float density = pow(smoothstep(0.46, 0.88, plume1 * 0.62 + plume2 * 0.38), 1.5) * beamSculpt * hEnv;

            // Warm 1200C magma underglow kissing the bottom of rising ash shafts + dusk sun rim aloft!
            float underFactor = exp(-max(0.0, p.y + 1.0) * mix(0.14, 0.28, uIsLab));
            vec3 volUnder = vec3(1.35, 0.26, 0.035) * underFactor * (1.0 + uEruption * 0.85);
            vec3 volSun = vec3(1.15, 0.46, 0.16) * sunPhase * (0.30 + 0.70 * hNorm);
            vec3 volStepCol = volUnder + volSun * 0.62;

            // Delicate arctic twilight crystal shimmer in Glacier Mode (stays 100% crystal-clean!)
            vec3 iceStepCol = vec3(0.06, 0.24, 0.42) * (0.45 + 0.55 * sunPhase) * 0.22;

            float softEdge = smoothstep(0.0, 9.0, sceneDist - t) * smoothstep(tStart, tStart + 12.0, t);
            ashVeil += mix(volStepCol, iceStepCol, uGlacierMode) * (density * softEdge * stepLen * mix(0.0052, 0.0075, uIsLab));
          }
          t += stepLen;
        }
      }

      // Strictly cap volumetric shafts so volcanic dusk sky & basalt blacks stay deep and crisp!
      vec3 volCap = mix(vec3(0.20, 0.11, 0.045), vec3(0.09, 0.16, 0.24), uGlacierMode);
      hdr += min(duskShafts + ashVeil, volCap);

      // Thermal danger pulse (when crawler sinks in un-quenched lava) or refined Cryo-Foam rim mist (zero cyan clipping!)
      float edgeMask = smoothstep(0.32, 0.76, length(fromCenter));
      if (uThermalDanger > 0.01) {
        float pulse = 0.7 + 0.3 * sin(uTime * 12.0);
        hdr += vec3(1.35, 0.16, 0.02) * edgeMask * uThermalDanger * pulse;
      }
      if (uCryoTint > 0.01) {
        hdr += vec3(0.10, 0.52, 0.90) * edgeMask * uCryoTint * 0.36;
      }

      // Real-time eye-adaptation auto-exposure + crisp ACES Filmic tone mapping
      float adaptedExp = clamp(texture2D(tAutoExp, vec2(0.5)).r, 0.74, 1.18) * uExposure;
      vec3 mapped = acesFilmic(hdr * adaptedExp);

      // Clamped Afterlight Unsharp Clarity ([-18%, +24%] of pixel value, zero halos!)
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 nL = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2(-px.x, 0.0), 0.001, 0.999)).rgb * adaptedExp);
      vec3 nR = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2( px.x, 0.0), 0.001, 0.999)).rgb * adaptedExp);
      vec3 nD = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2(0.0, -px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 nU = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2(0.0,  px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 blur = mapped * 0.44 + (nL + nR + nD + nU) * 0.14;
      vec3 sharpDelta = clamp((mapped - blur) * 0.84, -0.18 * mapped, 0.24 * mapped);
      mapped = clamp(mapped + sharpDelta, 0.0, 1.0);

      // Subtle cinematic vignette (volcanic ash shadow / crisp glacier lens framing)
      float vig = smoothstep(0.96, 0.22, length(fromCenter * vec2(1.12, 1.0)));
      mapped *= mix(0.72, 1.0, vig);

      // Exact linear -> sRGB transfer + anti-banding dither
      vec3 srgb = linearToSRGB(mapped);
      float dither = (hash12(gl_FragCoord.xy + fract(uTime * 17.3)) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(srgb + dither, 0.0, 1.0), 1.0);
    }
  `,
};

// -----------------------------------------------------------------------------
// Custom EffectComposer Final Pass: GPU 1x1 Eye-Adaptation + Volumetric Dusk Ash-Shafts + AgX
// -----------------------------------------------------------------------------
class VolcanicPostPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    this.needsSwap = true;
    this.dt = 0.016;
    this._expIdx = 0;
    this._expInit = false;

    this.fallbackDepth = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    this.fallbackDepth.needsUpdate = true;

    const expOpts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.expRTs = [new THREE.WebGLRenderTarget(1, 1, expOpts), new THREE.WebGLRenderTarget(1, 1, expOpts)];

    this.autoExpMat = new THREE.ShaderMaterial({
      uniforms: {
        tSceneHDR: { value: null },
        tPrevExp: { value: this.expRTs[0].texture },
        uDt: { value: 0.016 },
        uInit: { value: 1.0 },
        uGlacierMode: { value: 0.0 },
      },
      vertexShader: VOLCANIC_AUTO_EXP_SHADER.vertexShader,
      fragmentShader: VOLCANIC_AUTO_EXP_SHADER.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.autoExpQuad = new FullScreenQuad(this.autoExpMat);

    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(VOLCANIC_POST_SHADER.uniforms),
      vertexShader: VOLCANIC_POST_SHADER.vertexShader,
      fragmentShader: VOLCANIC_POST_SHADER.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.uniforms = this.material.uniforms;
    this.fsQuad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    // 1. Update 1x1 ping-pong eye-adaptation exposure on GPU
    const prevRT = this.expRTs[this._expIdx];
    const currRT = this.expRTs[1 - this._expIdx];
    this._expIdx = 1 - this._expIdx;

    this.autoExpMat.uniforms.tSceneHDR.value = readBuffer.texture;
    this.autoExpMat.uniforms.tPrevExp.value = prevRT.texture;
    this.autoExpMat.uniforms.uDt.value = Math.min(this.dt, 0.1);
    this.autoExpMat.uniforms.uInit.value = this._expInit ? 0.0 : 1.0;
    this.autoExpMat.uniforms.uGlacierMode.value = this.uniforms.uGlacierMode.value;

    renderer.setRenderTarget(currRT);
    this.autoExpQuad.render(renderer);
    this._expInit = true;

    // 2. Final Volcanic Post Pass (Volumetric Dusk Ash-Shafts + Heat-Haze + AgX Filmic Tone Map)
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture || this.fallbackDepth;
    this.uniforms.tAutoExp.value = currRT.texture;
    this.uniforms.uInvProjection.value.copy(this.camera.projectionMatrixInverse);
    this.uniforms.uCamMatrixWorld.value.copy(this.camera.matrixWorld);
    this.uniforms.uCameraPos.value.copy(this.camera.position);

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
    }
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.expRTs[0].dispose();
    this.expRTs[1].dispose();
    this.fallbackDepth.dispose();
    this.autoExpMat.dispose();
    this.autoExpQuad.dispose();
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

// -----------------------------------------------------------------------------
// Living Volcanic Terrain System Class
// -----------------------------------------------------------------------------
export class VolcanicTerrainSystem {
  constructor(renderer, scene, camera, options = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.isLab = Boolean(options.isLab);
    this.worldSize = this.isLab ? LAB_WORLD_SIZE : CALDERA_WORLD_SIZE;
    this.gridRes = 256; // 256x256 dynamic crust DataTexture (65,536 cells)
    this.fractureScale = options.fractureScale ?? (this.isLab ? 0.30 : 0.165);
    this.ambientHeat = options.ambientHeat ?? (this.isLab ? 0.36 : 0.34);
    this.glacierMode = 0.0;
    this.targetGlacierMode = 0.0;
    this.eruptionPulse = 0.0;
    this.pyroFrontZ = 148.0; // Starts south of the caldera and advances north in game mode
    this.time = 0.0;

    // CPU Crust State buffers: 4 float arrays for buttery smooth decay + packed Uint8 RGBA texture
    const cellCount = this.gridRes * this.gridRes;
    this.heatBuf = new Float32Array(cellCount);
    this.cryoBuf = new Float32Array(cellCount);
    this.collapseBuf = new Float32Array(cellCount);
    this.rutBuf = new Float32Array(cellCount);
    this.texData = new Uint8Array(cellCount * 4);
    this._stateAccum = 0.0;
    this._lastPmremMode = -1;
    this._pmremCooldown = 0;

    this.stateTex = new THREE.DataTexture(
      this.texData,
      this.gridRes,
      this.gridRes,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.stateTex.minFilter = THREE.LinearFilter;
    this.stateTex.magFilter = THREE.LinearFilter;
    this.stateTex.wrapS = THREE.ClampToEdgeWrapping;
    this.stateTex.wrapT = THREE.ClampToEdgeWrapping;
    this.stateTex.generateMipmaps = false;
    this.stateTex.needsUpdate = true;

    this.sunDir = new THREE.Vector3(0.46, 0.135, -0.878).normalize();
    this._sunWorldScratch = new THREE.Vector3();
    this._sunProjScratch = new THREE.Vector3();
    this._camFwdScratch = new THREE.Vector3();

    this._initSkyAndPMREM();
    this._initLights();
    this._initTerrainMesh();
    this._initEmbers();
    this._initPostProcessing();
    this.seedInitialHotspots();
    this._flushStateTexture();
  }

  _initSkyAndPMREM() {
    this.skyUniforms = {
      uSunDir: { value: this.sunDir.clone() },
      uTime: { value: 0 },
      uGlacierMode: { value: 0 },
      uEruption: { value: 0 },
      uIsEnvMap: { value: 0 },
    };

    const skyGeo = new THREE.SphereGeometry(520, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);

    // Offscreen envScene for baking Lava-Lit Dusk Nishita Sky + Underside Molten Fill Ring into PMREM
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();

    this.envScene = new THREE.Scene();
    this.envSkyUniforms = {
      uSunDir: { value: this.sunDir.clone() },
      uTime: { value: 0 },
      uGlacierMode: { value: 0 },
      uEruption: { value: 0 },
      uIsEnvMap: { value: 1.0 },
    };
    const envGeo = new THREE.SphereGeometry(40, 24, 16);
    const envMat = new THREE.ShaderMaterial({
      uniforms: this.envSkyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.envScene.add(new THREE.Mesh(envGeo, envMat));
    this.envRT = null;
    this.bakePMREM(true);
  }

  bakePMREM(force = false) {
    if (!force && this._pmremCooldown > 0) return;
    this.envSkyUniforms.uGlacierMode.value = this.glacierMode;
    this.envSkyUniforms.uEruption.value = this.eruptionPulse;
    this.envSkyUniforms.uTime.value = this.time;
    const nextRT = this.pmrem.fromScene(this.envScene, 0.035);
    if (this.envRT) this.envRT.dispose();
    this.envRT = nextRT;
    this.scene.environment = this.envRT.texture;
    this._lastPmremMode = this.glacierMode;
    this._pmremCooldown = 0.65;
  }

  _initLights() {
    // Dusk directional sun + underside lava bounce fill light for dramatic crawler silhouette
    this.sunLight = new THREE.DirectionalLight(0xff9256, 2.2);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(90);
    if (!this.isLab) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 15;
      this.sunLight.shadow.camera.far = 200;
      const d = 48;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.045;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Underside molten magma hemisphere bounce + dusk indigo skylight
    this.hemiLight = new THREE.HemisphereLight(0x3a528a, 0xff4d12, 1.35);
    this.scene.add(this.hemiLight);
  }

  _initTerrainMesh() {
    const segs = this.isLab ? 200 : 240;
    const geo = new THREE.PlaneGeometry(this.worldSize, this.worldSize, segs, segs);
    geo.rotateX(-Math.PI / 2);

    // Neutral fallback 1x1 textures until 2K WebP PBR rock & ferric volcanic crust maps stream in
    const makeFallback = (r, g, b) => {
      const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    };
    this.fallbackAlbedo = makeFallback(68, 64, 62);
    this.fallbackNormal = makeFallback(128, 128, 255);
    this.fallbackRough = makeFallback(205, 205, 205);

    this.terrainUniforms = {
      uStateTex: { value: this.stateTex },
      uRockAlbedo: { value: this.fallbackAlbedo },
      uRockNormal: { value: this.fallbackNormal },
      uRockRough: { value: this.fallbackRough },
      uHasRockPBR: { value: 0.0 },
      uSlagAlbedo: { value: this.fallbackAlbedo },
      uSlagNormal: { value: this.fallbackNormal },
      uSlagRough: { value: this.fallbackRough },
      uHasSlagPBR: { value: 0.0 },
      uWorldSize: { value: this.worldSize },
      uFractureScale: { value: this.fractureScale },
      uTime: { value: 0 },
      uIsLab: { value: this.isLab ? 1.0 : 0.0 },
      uAmbientHeat: { value: this.ambientHeat },
      uGlacierMode: { value: 0.0 },
      uEruption: { value: 0.0 },
      uPyroFrontZ: { value: this.pyroFrontZ },
      uSunDir: { value: this.sunDir.clone() },
      uRigPos: { value: new THREE.Vector3(0, 0, 68) },
      uRigFwd: { value: new THREE.Vector3(0, 0, -1) },
      uHeadlightOn: { value: this.isLab ? 0.0 : 1.0 },
      uCryoImpactPos: { value: new THREE.Vector3() },
      uCryoImpactStrength: { value: 0.0 },
      uBrushPos: { value: new THREE.Vector3() },
      uBrushRadius: { value: 3.4 },
      uBrushMode: { value: 0.0 },
    };

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const loadPBRMap = (url, onReady) => {
      loadTextureQueued(url, {
        srgb: false,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: maxAniso,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        onLoad: (loaded) => {
          onReady(loaded);
        },
      });
    };

    // Stream desert_sandstone.webp (-n, -r) + cosmodrome_rust_steel.webp (-n, -r) to sharpen volcanic basalt & ferric crust!
    loadPBRMap('./assets/night-drive-v2/tex/desert_sandstone.webp', (tex) => {
      this.terrainUniforms.uRockAlbedo.value = tex;
      this.terrainUniforms.uHasRockPBR.value = 1.0;
    });
    loadPBRMap('./assets/night-drive-v2/tex/desert_sandstone-n.webp', (tex) => {
      this.terrainUniforms.uRockNormal.value = tex;
    });
    loadPBRMap('./assets/night-drive-v2/tex/desert_sandstone-r.webp', (tex) => {
      this.terrainUniforms.uRockRough.value = tex;
    });
    loadPBRMap('./assets/wave1-v2/tex/cosmodrome_rust_steel.webp', (tex) => {
      this.terrainUniforms.uSlagAlbedo.value = tex;
      this.terrainUniforms.uHasSlagPBR.value = 1.0;
    });
    loadPBRMap('./assets/wave1-v2/tex/cosmodrome_rust_steel-n.webp', (tex) => {
      this.terrainUniforms.uSlagNormal.value = tex;
    });
    loadPBRMap('./assets/wave1-v2/tex/cosmodrome_rust_steel-r.webp', (tex) => {
      this.terrainUniforms.uSlagRough.value = tex;
    });

    const mat = new THREE.ShaderMaterial({
      uniforms: this.terrainUniforms,
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);
  }

  _initEmbers() {
    const ambientCount = this.isLab ? 480 : 900;
    this.burstCount = 260;
    const total = ambientCount + this.burstCount;
    this.ambientCount = ambientCount;

    const baseGeo = new THREE.PlaneGeometry(1, 1);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    baseGeo.dispose();

    const seeds = new Float32Array(total * 4);
    this.burstArr = new Float32Array(total * 4);
    this.kindArr = new Float32Array(total);
    this.burstVel = new Float32Array(this.burstCount * 3);
    this.burstCursor = 0;

    const span = this.isLab ? 36.0 : 110.0;
    for (let i = 0; i < total; i++) {
      seeds[i * 4 + 0] = (Math.random() - 0.5) * span;
      seeds[i * 4 + 1] = 0;
      seeds[i * 4 + 2] = (Math.random() - 0.5) * span;
      seeds[i * 4 + 3] = Math.random();
      this.burstArr[i * 4 + 3] = 0.0; // 0 = ambient
      this.kindArr[i] = 0.0;
    }

    instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.burstAttr = new THREE.InstancedBufferAttribute(this.burstArr, 4);
    this.burstAttr.setUsage(THREE.DynamicDrawUsage);
    instGeo.setAttribute('aBurst', this.burstAttr);
    this.kindAttr = new THREE.InstancedBufferAttribute(this.kindArr, 1);
    this.kindAttr.setUsage(THREE.DynamicDrawUsage);
    instGeo.setAttribute('aKind', this.kindAttr);
    instGeo.instanceCount = total;

    this.emberUniforms = {
      uTime: { value: 0 },
      uWorldSpan: { value: span },
      uGlacierMode: { value: 0 },
      uEruption: { value: 0 },
      uFocusPos: { value: new THREE.Vector3() },
    };

    const emberMat = new THREE.ShaderMaterial({
      uniforms: this.emberUniforms,
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.emberMesh = new THREE.Mesh(instGeo, emberMat);
    this.emberMesh.frustumCulled = false;
    this.scene.add(this.emberMesh);
  }

  _initPostProcessing() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const isMobile = window.matchMedia?.('(pointer: coarse)')?.matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this._maxDpr = isMobile ? 1.25 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, this._maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const rw = Math.max(1, Math.floor(w * dpr));
    const rh = Math.max(1, Math.floor(h * dpr));
    const rt = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    rt.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    rt.depthTexture.format = THREE.DepthFormat;
    rt.depthTexture.minFilter = THREE.NearestFilter;
    rt.depthTexture.magFilter = THREE.NearestFilter;

    this.composer = new EffectComposer(this.renderer, rt);
    // Attach matching DepthTexture on ping-pong target 2 so readBuffer.depthTexture is guaranteed valid on every parity!
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget2.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture.magFilter = THREE.NearestFilter;

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Restrained selective HDR UnrealBloomPass (<= 0.24 so 1200°C blackbody magma glows cleanly with crisp basalt edges!)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(w * 0.5), Math.floor(h * 0.5)), 0.20, 0.28, 1.48);
    this.composer.addPass(this.bloomPass);

    // Merged Volcanic Post Pass (Volumetric Dusk Ash-Shafts + Magma Underglow + Heat-Haze + Eye-Adapted AgX + sRGB)
    this.postPass = new VolcanicPostPass(this.camera);
    this.postPass.uniforms.uResolution.value.set(rw, rh);
    this.postPass.uniforms.uIsLab.value = this.isLab ? 1.0 : 0.0;
    this.postPass.uniforms.uSunDir.value.copy(this.sunDir);
    this.composer.addPass(this.postPass);
  }

  resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const dpr = Math.min(window.devicePixelRatio || 1, this._maxDpr || 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);

    const rw = Math.max(1, Math.floor(w * dpr));
    const rh = Math.max(1, Math.floor(h * dpr));
    if (this.composer.renderTarget1.depthTexture) {
      this.composer.renderTarget1.depthTexture.dispose();
    }
    if (this.composer.renderTarget2.depthTexture) {
      this.composer.renderTarget2.depthTexture.dispose();
    }
    this.composer.renderTarget1.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget1.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget1.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget1.depthTexture.magFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget2.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture.magFilter = THREE.NearestFilter;
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();

    this.bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
    this.postPass.uniforms.uResolution.value.set(rw, rh);
  }

  // Seed cinematic Frame-0 hot fractures so the opening frame looks incandescent immediately!
  seedInitialHotspots() {
    this.heatBuf.fill(0);
    this.cryoBuf.fill(0);
    this.collapseBuf.fill(0);
    this.rutBuf.fill(0);

    if (this.isLab) {
      // Dramatic focused incandescent tectonic rift across center of dark basalt slab!
      this.stampHeat(0.0, 0.0, 3.8, 0.78, 0.08);
      this.stampHeat(-4.2, 3.2, 2.8, 0.65, 0.04);
      this.stampHeat(4.5, -3.0, 3.2, 0.72, 0.05);
    } else {
      // Caldera mode: warm glowing magma fissures ahead of spawn & near cores
      this.stampHeat(0.0, 54.0, 9.0, 0.65, 0.0);
      this.stampHeat(-12.0, 42.0, 8.5, 0.72, 0.0);
      this.stampHeat(14.0, 12.0, 10.0, 0.76, 0.0);
      this.stampHeat(-28.0, -18.0, 9.5, 0.78, 0.0);
      this.stampHeat(8.0, -52.0, 9.0, 0.70, 0.0);
    }
    this._flushStateTexture();
  }

  // World XZ -> grid indices
  _worldToGrid(wx, wz) {
    const u = clamp(wx / this.worldSize + 0.5, 0.0, 0.9999);
    const v = clamp(wz / this.worldSize + 0.5, 0.0, 0.9999);
    return [u * (this.gridRes - 1), v * (this.gridRes - 1)];
  }

  // Bilinear sample of dynamic state grid at world XZ (matches GPU LinearFilter!)
  sampleStateCPU(wx, wz, out) {
    const N = this.gridRes;
    const fx = clamp(wx / this.worldSize + 0.5, 0.0, 1.0) * (N - 1);
    const fz = clamp(wz / this.worldSize + 0.5, 0.0, 1.0) * (N - 1);
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const x1 = Math.min(x0 + 1, N - 1);
    const z1 = Math.min(z0 + 1, N - 1);
    const tx = fx - x0;
    const tz = fz - z0;

    const i00 = z0 * N + x0;
    const i10 = z0 * N + x1;
    const i01 = z1 * N + x0;
    const i11 = z1 * N + x1;

    const w00 = (1 - tx) * (1 - tz);
    const w10 = tx * (1 - tz);
    const w01 = (1 - tx) * tz;
    const w11 = tx * tz;

    out.heat = this.heatBuf[i00] * w00 + this.heatBuf[i10] * w10 + this.heatBuf[i01] * w01 + this.heatBuf[i11] * w11;
    out.cryo = this.cryoBuf[i00] * w00 + this.cryoBuf[i10] * w10 + this.cryoBuf[i01] * w01 + this.cryoBuf[i11] * w11;
    out.collapse =
      this.collapseBuf[i00] * w00 +
      this.collapseBuf[i10] * w10 +
      this.collapseBuf[i01] * w01 +
      this.collapseBuf[i11] * w11;
    out.rut = this.rutBuf[i00] * w00 + this.rutBuf[i10] * w10 + this.rutBuf[i01] * w01 + this.rutBuf[i11] * w11;
    return out;
  }

  // Synchronized CPU terrain query (matches TERRAIN_VERT identically!)
  sampleTerrain(wx, wz, out = {}) {
    const macro = evalMacroTopologyCPU(wx, wz, this.isLab);
    const vh = evalVoronoiCPU(wx, wz, this.fractureScale, _vorResult);
    const localSt = { heat: 0, cryo: 0, collapse: 0, rut: 0 };
    const cellSt = { heat: 0, cryo: 0, collapse: 0, rut: 0 };
    this.sampleStateCPU(wx, wz, localSt);
    this.sampleStateCPU(vh.cellCenterX, vh.cellCenterZ, cellSt);

    const pyroHeat = this.isLab ? 0.0 : smoothstep(this.pyroFrontZ - 26.0, this.pyroFrontZ + 4.0, wz) * 0.72;
    const cryo = Math.max(localSt.cryo, cellSt.cryo * 0.55);
    const plateCollapse = Math.max(cellSt.collapse, localSt.collapse * 0.7) * (1.0 - cryo * 0.82);

    const effHeat = clamp(Math.max(cellSt.heat, this.ambientHeat) + pyroHeat * 0.45, 0.0, 1.0);
    const crackW = mix(0.055, 0.165, effHeat);
    const plateBevel = smoothstep(crackW * 0.35, crackW + 0.09, vh.edgeDist);

    const tiltAmp = 1.0 + plateCollapse * 6.5;
    const tiltOffset = (vh.localX * vh.tiltX + vh.localZ * vh.tiltZ) * tiltAmp;

    const slabY = (vh.cellHeight + tiltOffset) * plateBevel * (1.0 - macro.lavaMask * 0.85) * (1.0 - macro.rimMask * 0.6);
    const fissureDrop = -(1.0 - plateBevel) * 0.42 * (1.0 - macro.rimMask * 0.65);
    const sinkDrop = -plateCollapse * 1.65 * (1.0 - macro.rimMask);
    const rutDrop = -localSt.rut * 0.14 * plateBevel;
    const cryoBridge = smoothstep(0.18, 0.65, localSt.cryo) * macro.lavaMask * 1.32;
    const seismicWave = Math.sin(Math.sqrt(wx * wx + wz * wz) * 0.18 - this.time * 7.5) * this.eruptionPulse * 0.24 * (1.0 - macro.rimMask);

    const height = macro.baseY + slabY + fissureDrop + sinkDrop + rutDrop + cryoBridge + seismicWave;
    const exposedLava = macro.lavaMask * (1.0 - smoothstep(0.18, 0.52, localSt.cryo));

    out.height = height;
    out.heat = clamp(Math.max(localSt.heat, cellSt.heat * 0.9, this.ambientHeat) + pyroHeat, 0.0, 1.2);
    out.cryo = localSt.cryo;
    out.collapse = plateCollapse;
    out.lava = exposedLava;
    out.rawLava = macro.lavaMask;
    out.rim = macro.rimMask;
    out.plateId = vh.cellId;
    out.onMolten = exposedLava > 0.45 || plateCollapse > 0.68;
    return out;
  }

  sampleNormal(wx, wz, outVec = new THREE.Vector3()) {
    const eps = 0.75;
    const c = this.sampleTerrain(wx, wz).height;
    const hx = this.sampleTerrain(wx + eps, wz).height;
    const hz = this.sampleTerrain(wx, wz + eps).height;
    return outVec.set(c - hx, eps, c - hz).normalize();
  }

  // Stamp localized heat + optional immediate collapse pressure
  stampHeat(wx, wz, radiusWorld, strength, collapseBoost = 0.0) {
    const N = this.gridRes;
    const [cx, cz] = this._worldToGrid(wx, wz);
    const radCells = Math.max(1, Math.ceil((radiusWorld / this.worldSize) * N));
    const minX = Math.max(0, Math.floor(cx - radCells));
    const maxX = Math.min(N - 1, Math.ceil(cx + radCells));
    const minZ = Math.max(0, Math.floor(cz - radCells));
    const maxZ = Math.min(N - 1, Math.ceil(cz + radCells));
    const invR2 = 1.0 / (radCells * radCells + 0.01);

    for (let gz = minZ; gz <= maxZ; gz++) {
      const dz = gz - cz;
      const row = gz * N;
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = gx - cx;
        const d2 = (dx * dx + dz * dz) * invR2;
        if (d2 >= 1.0) continue;
        const falloff = (1.0 - d2) * (1.0 - d2);
        const idx = row + gx;
        // Melt away existing cryo slowly if re-heated aggressively
        if (this.cryoBuf[idx] > 0.0) {
          this.cryoBuf[idx] = Math.max(0.0, this.cryoBuf[idx] - strength * falloff * 0.45);
        }
        this.heatBuf[idx] = Math.min(1.0, this.heatBuf[idx] + strength * falloff);
        if (collapseBoost > 0.0 && this.cryoBuf[idx] < 0.25) {
          this.collapseBuf[idx] = Math.min(1.0, this.collapseBuf[idx] + collapseBoost * falloff);
        }
      }
    }
  }

  // Stamp Cryo-Foam flash-freeze zone (lasts ~6+ seconds before thawing!)
  stampCryo(wx, wz, radiusWorld, strength = 1.0) {
    const N = this.gridRes;
    const [cx, cz] = this._worldToGrid(wx, wz);
    const radCells = Math.max(1, Math.ceil((radiusWorld / this.worldSize) * N));
    const minX = Math.max(0, Math.floor(cx - radCells));
    const maxX = Math.min(N - 1, Math.ceil(cx + radCells));
    const minZ = Math.max(0, Math.floor(cz - radCells));
    const maxZ = Math.min(N - 1, Math.ceil(cz + radCells));
    const invR2 = 1.0 / (radCells * radCells + 0.01);
    let quenchedCount = 0;

    for (let gz = minZ; gz <= maxZ; gz++) {
      const dz = gz - cz;
      const row = gz * N;
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = gx - cx;
        const d2 = (dx * dx + dz * dz) * invR2;
        if (d2 >= 1.0) continue;
        const falloff = Math.sqrt(1.0 - d2);
        const idx = row + gx;
        const prev = this.cryoBuf[idx];
        // Value above 1.0 (stored clamped in texture at 1.0, kept in float up to 1.25) gives a solid 6s plateau before thawing!
        this.cryoBuf[idx] = Math.max(prev, Math.min(1.28, prev + strength * falloff * 1.28));
        this.heatBuf[idx] = Math.max(0.0, this.heatBuf[idx] - strength * falloff * 0.95);
        this.collapseBuf[idx] = Math.max(0.0, this.collapseBuf[idx] - strength * falloff * 0.72);
        if (prev < 0.3 && this.cryoBuf[idx] >= 0.3) quenchedCount++;
      }
    }
    return quenchedCount;
  }

  // Stamp tire track rut + localized tire-load crust superheating
  stampWheel(wx, wz, speedFactor, dt) {
    const N = this.gridRes;
    const [cx, cz] = this._worldToGrid(wx, wz);
    const radCells = Math.max(1, Math.ceil((1.35 / this.worldSize) * N));
    const minX = Math.max(0, Math.floor(cx - radCells));
    const maxX = Math.min(N - 1, Math.ceil(cx + radCells));
    const minZ = Math.max(0, Math.floor(cz - radCells));
    const maxZ = Math.min(N - 1, Math.ceil(cz + radCells));
    const invR2 = 1.0 / (radCells * radCells + 0.15);

    // Staying stationary superheats basalt plates 3.6x faster -> forces tactical continuous crawling!
    const lingerHeat = mix(0.54, 0.11, clamp(speedFactor, 0.0, 1.0)) * dt;
    const rutAmt = 0.85 * dt * (0.4 + 0.6 * speedFactor);

    for (let gz = minZ; gz <= maxZ; gz++) {
      const dz = gz - cz;
      const row = gz * N;
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = gx - cx;
        const d2 = (dx * dx + dz * dz) * invR2;
        if (d2 >= 1.0) continue;
        const f = 1.0 - d2;
        const idx = row + gx;
        this.rutBuf[idx] = Math.min(1.0, this.rutBuf[idx] + rutAmt * f);
        if (this.cryoBuf[idx] < 0.25) {
          this.heatBuf[idx] = Math.min(1.0, this.heatBuf[idx] + lingerHeat * f);
        }
      }
    }
  }

  // Emit interactive burst ember or cryo frost spark
  spawnSpark(x, y, z, vx, vy, vz, isCryo = false) {
    const slot = this.burstCursor;
    this.burstCursor = (this.burstCursor + 1) % this.burstCount;
    const idx = this.ambientCount + slot;
    this.burstArr[idx * 4 + 0] = x;
    this.burstArr[idx * 4 + 1] = y;
    this.burstArr[idx * 4 + 2] = z;
    this.burstArr[idx * 4 + 3] = 1.0;
    this.burstVel[slot * 3 + 0] = vx;
    this.burstVel[slot * 3 + 1] = vy;
    this.burstVel[slot * 3 + 2] = vz;
    this.kindArr[idx] = isCryo ? 1.0 : 0.0;
  }

  triggerEruptionPulse(centerX = 0, centerZ = 0) {
    this.eruptionPulse = 1.0;
    const rad = this.isLab ? 10.5 : 28.0;
    this.stampHeat(centerX, centerZ, rad, 0.72, 0.24);
    for (let i = 0; i < 42; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * (this.isLab ? 9.5 : 22.0);
      const px = centerX + Math.cos(ang) * dist;
      const pz = centerZ + Math.sin(ang) * dist;
      const py = this.sampleTerrain(px, pz).height + 0.35;
      this.spawnSpark(
        px,
        py,
        pz,
        (Math.random() - 0.5) * 4.5,
        4.5 + Math.random() * 8.0,
        (Math.random() - 0.5) * 4.5,
        false
      );
    }
    this._flushStateTexture();
  }

  setGlacierMode(enabled) {
    this.targetGlacierMode = enabled ? 1.0 : 0.0;
  }

  setAmbientHeat(val) {
    this.ambientHeat = clamp(val, 0.0, 1.0);
    this.terrainUniforms.uAmbientHeat.value = this.ambientHeat;
  }

  setFractureScale(val) {
    this.fractureScale = clamp(val, 0.1, 0.65);
    this.terrainUniforms.uFractureScale.value = this.fractureScale;
  }

  _stepStateGrid(dt) {
    const len = this.heatBuf.length;
    const heatCool = this.isLab ? 0.048 * dt : 0.055 * dt;
    // Cryo starts at ~1.25 -> decays to 0.25 over ~6.2 seconds!
    const cryoDecay = 0.16 * dt;
    const collapseGrow = 0.42 * dt;
    const collapseHeal = 0.095 * dt;
    const rutFade = 0.012 * dt;

    for (let i = 0; i < len; i++) {
      let h = this.heatBuf[i];
      let c = this.cryoBuf[i];
      let k = this.collapseBuf[i];
      let r = this.rutBuf[i];

      if (c > 0.0) {
        c = Math.max(0.0, c - cryoDecay);
        this.cryoBuf[i] = c;
      }
      if (h > 0.0) {
        h = Math.max(0.0, h - heatCool * (1.0 + c * 2.5));
        this.heatBuf[i] = h;
      }
      // Superheated plates (> 0.62 heat, not frozen) physically fracture & sink!
      if (h > 0.62 && c < 0.22) {
        k = Math.min(1.0, k + collapseGrow * (h - 0.55) * 2.2);
        this.collapseBuf[i] = k;
      } else if (k > 0.0) {
        k = Math.max(0.0, k - collapseHeal * (1.0 + c * 1.5));
        this.collapseBuf[i] = k;
      }
      if (r > 0.0) {
        r = Math.max(0.0, r - rutFade);
        this.rutBuf[i] = r;
      }
    }
    this._flushStateTexture();
  }

  _flushStateTexture() {
    const data = this.texData;
    const len = this.heatBuf.length;
    for (let i = 0; i < len; i++) {
      const o = i * 4;
      data[o + 0] = Math.min(255, (this.heatBuf[i] * 255) | 0);
      data[o + 1] = Math.min(255, (Math.min(1.0, this.cryoBuf[i]) * 255) | 0);
      data[o + 2] = Math.min(255, (this.collapseBuf[i] * 255) | 0);
      data[o + 3] = Math.min(255, (this.rutBuf[i] * 255) | 0);
    }
    this.stateTex.needsUpdate = true;
  }

  update(dt, focusPos = null) {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;
    this.eruptionPulse = Math.max(0.0, this.eruptionPulse - safeDt * 0.52);

    // Smoothly transition Basalt Magma <-> Refractive Glacier Mode & re-bake PMREM IBL
    const prevMode = this.glacierMode;
    this.glacierMode += (this.targetGlacierMode - this.glacierMode) * Math.min(1.0, safeDt * 5.2);
    if (Math.abs(this.targetGlacierMode - this.glacierMode) < 0.002) {
      this.glacierMode = this.targetGlacierMode;
    }

    this._pmremCooldown = Math.max(0, this._pmremCooldown - safeDt);
    if (Math.abs(this.glacierMode - this._lastPmremMode) > 0.14 || (this.glacierMode !== prevMode && this.glacierMode === this.targetGlacierMode)) {
      this.bakePMREM(this.glacierMode === this.targetGlacierMode);
    }

    // Update lights to match mode (Fiery volcanic dusk vs Arctic glacial twilight)
    this.sunLight.color.setRGB(
      mix(1.0, 0.72, this.glacierMode),
      mix(0.56, 0.88, this.glacierMode),
      mix(0.32, 1.0, this.glacierMode)
    );
    this.hemiLight.color.setRGB(
      mix(0.22, 0.35, this.glacierMode),
      mix(0.32, 0.65, this.glacierMode),
      mix(0.56, 0.92, this.glacierMode)
    );
    this.hemiLight.groundColor.setRGB(
      mix(1.0, 0.10, this.glacierMode),
      mix(0.30, 0.52, this.glacierMode),
      mix(0.06, 0.78, this.glacierMode)
    );

    // Update crust state grid smoothly at 25Hz (every 0.04s)
    this._stateAccum += safeDt;
    if (this._stateAccum >= 0.04) {
      this._stepStateGrid(this._stateAccum);
      this._stateAccum = 0.0;
    }

    // Update dynamic burst sparks
    let burstDirty = false;
    for (let s = 0; s < this.burstCount; s++) {
      const idx = this.ambientCount + s;
      const life = this.burstArr[idx * 4 + 3];
      if (life > 0.001) {
        burstDirty = true;
        const isCryo = this.kindArr[idx] > 0.5;
        this.burstArr[idx * 4 + 0] += this.burstVel[s * 3 + 0] * safeDt;
        this.burstArr[idx * 4 + 1] += this.burstVel[s * 3 + 1] * safeDt;
        this.burstArr[idx * 4 + 2] += this.burstVel[s * 3 + 2] * safeDt;
        // Embers float upward with swirl; cryo mist falls lightly
        this.burstVel[s * 3 + 1] += (isCryo ? -3.2 : 1.4) * safeDt;
        this.burstVel[s * 3 + 0] *= 1.0 - safeDt * 1.1;
        this.burstVel[s * 3 + 2] *= 1.0 - safeDt * 1.1;
        this.burstArr[idx * 4 + 3] = Math.max(0.0, life - safeDt * (isCryo ? 1.45 : 0.85));
      }
    }
    if (burstDirty) {
      this.burstAttr.needsUpdate = true;
      this.kindAttr.needsUpdate = true;
    }

    // Keep sky & shadow frustum centered on camera/focus
    if (focusPos) {
      this.emberUniforms.uFocusPos.value.copy(focusPos);
      if (!this.isLab) {
        this.sunLight.position.copy(focusPos).addScaledVector(this.sunDir, 85);
        this.sunLight.target.position.copy(focusPos);
        this.sunLight.target.updateMatrixWorld();
      }
    }
    this.skyMesh.position.copy(this.camera.position);

    // Push uniforms
    this.skyUniforms.uTime.value = this.time;
    this.skyUniforms.uGlacierMode.value = this.glacierMode;
    this.skyUniforms.uEruption.value = this.eruptionPulse;

    this.terrainUniforms.uTime.value = this.time;
    this.terrainUniforms.uGlacierMode.value = this.glacierMode;
    this.terrainUniforms.uEruption.value = this.eruptionPulse;
    this.terrainUniforms.uPyroFrontZ.value = this.pyroFrontZ;

    this.emberUniforms.uTime.value = this.time;
    this.emberUniforms.uGlacierMode.value = this.glacierMode;
    this.emberUniforms.uEruption.value = this.eruptionPulse;

    // Project volcanic dusk sun into screen UV for depth-occluded ash-shafts
    this.camera.updateMatrixWorld();
    this._sunWorldScratch.copy(this.camera.position).addScaledVector(this.sunDir, 500.0);
    this._sunProjScratch.copy(this._sunWorldScratch).project(this.camera);
    const sunInFront = this._sunProjScratch.z < 1.0;
    this.postPass.uniforms.uSunScreenPos.value.set(
      this._sunProjScratch.x * 0.5 + 0.5,
      this._sunProjScratch.y * 0.5 + 0.5
    );
    this._camFwdScratch.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const sunAlign = Math.max(0.0, this._camFwdScratch.dot(this.sunDir));
    this.postPass.uniforms.uSunVisible.value = sunInFront ? smoothstep(0.08, 0.65, sunAlign) : 0.0;
    this.postPass.dt = safeDt;

    this.postPass.uniforms.uTime.value = this.time;
    this.postPass.uniforms.uGlacierMode.value = this.glacierMode;
    this.postPass.uniforms.uEruption.value = this.eruptionPulse;
    this.postPass.uniforms.uIsLab.value = this.isLab ? 1.0 : 0.0;
    this.postPass.uniforms.uSunDir.value.copy(this.sunDir);
    this.postPass.uniforms.uHeatHaze.value = 0.68 + this.ambientHeat * 0.45 + this.eruptionPulse * 0.75;
    this.postPass.uniforms.uChroma.value = 0.0010 + this.eruptionPulse * 0.0028;
  }

  render() {
    this.composer.render();
  }
}
