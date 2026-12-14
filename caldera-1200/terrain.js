// caldera-1200/terrain.js
// Zero-Blender Living Volcanic Terrain Engine for MAGMA FRACTURE & CALDERA 1200
// Pure Three.js 0.170.0 + GLSL: Dual-Layer Voronoi Basalt + 10-step POM + 1200°C Blackbody Magma
// + Dynamic World-Space Crust Heat/Cryo/Collapse DataTexture + Glacier Mode Variant
// + Dusk Nishita Sky & Molten-Underside PMREM IBL + GPU-Instanced Embers + Heat-Haze Post Pipeline

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { getRecommendedPixelRatio, getSavedQualityTier } from '../engine/afterlight/minimal-hud.js';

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

  const basinMask = 1.0 - smoothstep(64.0, 82.0, r);
  const lavaMask = clamp(
    Math.max(ch1, Math.max(ch2, ch3)) * (1.0 - safeClear) * (1.0 - bridgePinch * 0.85) * basinMask * (1.0 - rawRim),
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
  float basinMask = 1.0 - smoothstep(64.0, 82.0, r);
  float lavaMask = clamp(
    max(ch1, max(ch2, ch3)) * (1.0 - safeClear) * (1.0 - bridgePinch * 0.85) * basinMask * (1.0 - rawRim),
    0.0, 1.0
  );

  float baseY = floorNoise * (1.0 - padFlat) + wallHeight + rampElevation;
  baseY = mix(baseY, 14.2, padFlat);
  baseY -= lavaMask * 1.48;
  return vec3(baseY, lavaMask, rawRim);
}

// Physical 1200°C Blackbody Radiation Curve (true HDR molten crimson -> vermilion -> blazing incandescent amber-gold!)
vec3 blackbodyMagma(float t) {
  float x = clamp(t, 0.0, 1.35);
  vec3 c0 = vec3(0.008, 0.004, 0.004);   // Cool obsidian char
  vec3 c1 = vec3(0.55, 0.018, 0.003);    // 600°C deep blood crimson
  vec3 c2 = vec3(1.75, 0.18, 0.008);     // 860°C molten vermilion (triggers subtle HDR bloom)
  vec3 c3 = vec3(3.65, 0.92, 0.055);     // 1080°C blazing volcanic orange
  vec3 c4 = vec3(5.60, 2.55, 0.52);      // 1220°C razor incandescent amber-gold fissure core!

  vec3 col = mix(c0, c1, smoothstep(0.10, 0.34, x));
  col = mix(col, c2, smoothstep(0.34, 0.58, x));
  col = mix(col, c3, smoothstep(0.58, 0.86, x));
  col = mix(col, c4, smoothstep(0.86, 1.18, x));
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
  float fillD = (elev + 0.16) * 5.2;
  float fillRing = exp(-fillD * fillD);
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
uniform float uQuality;   // 0.0 = Balanced 60FPS, 1.0 = Ultra full POM/triplanar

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

// Adaptive Triplanar world-space 2K WebP PBR sampler (1-tap fast-path on flat basin -> 3x faster!)
vec3 sampleTriplanar(sampler2D tex, vec3 p, vec3 w, float scale) {
  if (w.y > 0.80) return texture2D(tex, p.xz * scale).rgb;
  vec2 uvX = vec2(p.z, p.y) * scale;
  vec2 uvY = p.xz * scale;
  vec2 uvZ = vec2(p.x, p.y) * scale;
  vec3 cx = texture2D(tex, uvX).rgb;
  vec3 cy = texture2D(tex, uvY).rgb;
  vec3 cz = texture2D(tex, uvZ).rgb;
  return cx * w.x + cy * w.y + cz * w.z;
}

// Adaptive Triplanar tangent-space normal decode blended cleanly onto macro normal
vec3 sampleTriplanarNormal(sampler2D tex, vec3 p, vec3 w, float scale) {
  if (w.y > 0.80) {
    vec3 ny = texture2D(tex, p.xz * scale).xyz * 2.0 - 1.0;
    return vec3(ny.x, 0.0, ny.y);
  }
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
float evalPomHeightFast(vec2 xz, float crackWidth, float lavaMask, float cryoMask, float rimMask) {
  float rimQuiet = 1.0 - smoothstep(0.03, 0.34, rimMask);
  float macroEdge = voronoiEdgeFast(xz * uFractureScale);
  float plateH = mix(0.84, smoothstep(crackWidth * 0.25, crackWidth + 0.085, macroEdge), rimQuiet);
  float microEdge = voronoiEdgeFast(xz * uFractureScale * 2.85 + vec2(4.1, 9.7));
  float microCrack = mix(0.75, smoothstep(0.025, 0.11, microEdge), rimQuiet);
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

  // --- ADAPTIVE TANGENT-SPACE PARALLAX OCCLUSION MAPPING (POM) ---
  // Balanced: ultra-fast 1-step parallax offset using primary Voronoi (8x faster -> locked 60 FPS!)
  // Ultra: full 10-step dual-Voronoi POM!
  float dist = length(cameraPosition - vWorldPos);
  float rampQuiet = 1.0 - smoothstep(-58.0, -72.0, vWorldPos.z) * (1.0 - smoothstep(13.0, 23.0, abs(vWorldPos.x)));
  float elevQuiet = smoothstep(4.2, 0.85, vWorldPos.y);
  float rimQuiet = (1.0 - smoothstep(0.03, 0.34, vRimMask)) * rampQuiet * mix(0.22, 1.0, elevQuiet);
  vec2 pomXZ = vWorldPos.xz;
  vec3 Vts = vec3(dot(V, T), dot(V, B), max(dot(V, Nmacro), 0.18));
  if (uQuality > 0.5 && rimQuiet > 0.05 && dist < 120.0) {
    float pomScale = mix(0.42, 0.56, uIsLab) * rimQuiet * (1.0 - smoothstep(78.0, 120.0, dist));
    vec2 maxOffset = -(Vts.xy / (Vts.z + 0.18)) * pomScale;
    float offLen = length(maxOffset);
    if (offLen > 1.25) maxOffset *= (1.25 / offLen);

    float curLayer = 1.0;
    float stepDepth = 0.1;
    vec2 dUV = maxOffset * stepDepth;
    vec2 curXZ = vWorldPos.xz;
    float curH = evalPomHeightFast(curXZ, crackWidth, vLavaMask, cryo, vRimMask);
    float prevH = curH;
    vec2 prevXZ = curXZ;

    for (int i = 0; i < 10; i++) {
      if (curH >= curLayer) break;
      prevH = curH;
      prevXZ = curXZ;
      curXZ += dUV;
      curLayer -= stepDepth;
      curH = evalPomHeightFast(curXZ, crackWidth, vLavaMask, cryo, vRimMask);
    }
    float afterD = curH - curLayer;
    float beforeD = prevH - (curLayer + stepDepth);
    float weight = clamp(afterD / (afterD - beforeD + 1e-4), 0.0, 1.0);
    pomXZ = mix(curXZ, prevXZ, weight);
  } else if (rimQuiet > 0.05 && dist < 52.0) {
    float pomScale = mix(0.24, 0.34, uIsLab) * rimQuiet * (1.0 - smoothstep(32.0, 52.0, dist));
    vec2 maxOffset = -(Vts.xy / (Vts.z + 0.22)) * pomScale;
    float offLen = length(maxOffset);
    if (offLen > 0.85) maxOffset *= (0.85 / offLen);
    pomXZ = vWorldPos.xz + maxOffset * (0.28 + 0.45 * vLavaMask);
  }

  // Multi-scale domain-warped tectonic Voronoi (mega basalt shields + fractured fault zones — ZERO uniform honeycomb grid!)
  vec2 orgWarp = vec2(
    fbm2(pomXZ * 0.085 + vec2(3.1, 1.7)) - 0.5,
    fbm2(pomXZ * 0.085 + vec2(8.4, 5.2)) - 0.5
  ) * mix(3.4, 1.05, uIsLab);
  vec2 warpedXZ = pomXZ + orgWarp;
  VoronoiHit vh = evalVoronoi(warpedXZ, uFractureScale);
  float macroEdge = voronoiEdgeFast(warpedXZ * uFractureScale * 0.44 + vec2(2.3, -4.1));
  float fineEdge = (uQuality > 0.5)
    ? voronoiEdgeFast(warpedXZ * uFractureScale * 2.45 + vec2(4.1, 9.7))
    : abs(valueNoise2D(warpedXZ * uFractureScale * 4.8 + vec2(4.1, 9.7)) - 0.5) * 0.28;
  // Broad dark mega-shields suppress secondary seams while active fault zones fracture into multi-scale plates!
  float shieldZone = smoothstep(0.30, 0.72, fbm2(pomXZ * 0.042 + vec2(11.3, 6.7)));
  float effectiveEdge = mix(min(vh.edgeDist, macroEdge * 1.15), macroEdge * 1.35, shieldZone * 0.72);
  vec4 cellState = texture2D(uStateTex, worldToStateUV(vh.cellCenter));
  float plateHeat = clamp(max(max(state.r, cellState.r * 0.92), uAmbientHeat) + pyroZone * 0.78 + uEruption * 0.35, 0.0, 1.30);

  // Tangent-space basalt crack & relief normal (Ultra = 3-tap Voronoi POM; Balanced = zero-cost hardware dFdx/dFdy bevel!)
  vec3 N = Nmacro;
  if (uQuality > 0.5) {
    float nEps = mix(0.08, 0.045, uIsLab);
    float hC = evalPomHeightFast(pomXZ, crackWidth, vLavaMask, cryo, vRimMask);
    float hR = evalPomHeightFast(pomXZ + vec2(nEps, 0.0), crackWidth, vLavaMask, cryo, vRimMask);
    float hU = evalPomHeightFast(pomXZ + vec2(0.0, nEps), crackWidth, vLavaMask, cryo, vRimMask);
    float bumpStrength = mix(1.18, 0.65, cryo * 0.7) * mix(0.18, 1.0, rimQuiet);
    vec3 microN = normalize(vec3((hC - hR) * bumpStrength / nEps, (hC - hU) * bumpStrength / nEps, 1.0));
    N = normalize(T * microN.x + B * microN.y + Nmacro * microN.z);
  } else {
    float bevelH = smoothstep(crackWidth * 0.22, crackWidth + 0.085, effectiveEdge) * rimQuiet * (1.0 - vLavaMask * (1.0 - cryo));
    vec3 dPdx = dFdx(vWorldPos);
    vec3 dPdy = dFdy(vWorldPos);
    float dHdx = dFdx(bevelH);
    float dHdy = dFdy(bevelH);
    vec3 surfGrad = cross(dPdy, Nmacro) * dHdx + cross(Nmacro, dPdx) * dHdy;
    float gradScale = 0.26 / max(length(cross(dPdx, dPdy)), 1e-4);
    N = normalize(Nmacro - clamp(surfGrad * gradScale, vec3(-0.65), vec3(0.65)));
  }

  float microEdge = fineEdge;
  float basaltGrain = (uQuality > 0.5)
    ? fbm4(pomXZ * 1.15 + vh.cellId * 5.0)
    : fbm2(pomXZ * 1.15 + vh.cellId * 5.0);
  float fineGrit = valueNoise2D(pomXZ * 7.8);

  // Sharp incised multi-scale fissures: blazing narrow magma veins splitting broad pitch-dark basalt shields!
  float majorCrack = (1.0 - smoothstep(crackWidth * 0.16, crackWidth * 0.78 + 0.022, macroEdge)) * rimQuiet;
  float medCrack = (1.0 - smoothstep(crackWidth * 0.14, crackWidth * 0.64 + 0.018, effectiveEdge)) * rimQuiet;
  float secondaryCrack = (1.0 - smoothstep(0.008, 0.036, microEdge)) * smoothstep(0.32, 0.85, plateHeat) * (1.0 - shieldZone * 0.65) * rimQuiet;
  float openMagma = clamp(vLavaMask * (1.0 - smoothstep(0.18, 0.52, cryo)), 0.0, 1.0);
  float fissureTotal = clamp(max(max(majorCrack, medCrack * 0.88), secondaryCrack * 0.65), 0.0, 1.0);

  // Convective turbulent lava surface flow (evaluated strictly on open magma channels & hot cracks!)
  float magmaFlow = 0.5;
  float ropeFolds = 0.5;
  float warp = 0.0;
  float riverVein = 0.0;
  float riverMicroVein = 0.0;
  if (openMagma > 0.005 || fissureTotal > 0.02) {
    vec2 flowUV = pomXZ * 0.24 + vec2(uTime * 0.055, -uTime * 0.042);
    warp = fbm2(flowUV * 1.45 - vec2(0.0, uTime * 0.08));
    if (openMagma > 0.005) {
      magmaFlow = (uQuality > 0.5)
        ? fbm4(flowUV + vec2(warp * 1.45, -warp * 1.25))
        : fbm2(flowUV + vec2(warp * 1.45, -warp * 1.25));
      ropeFolds = fbm2(flowUV * 2.6 + vec2(magmaFlow * 1.8, -uTime * 0.05));
      riverVein = pow(clamp(1.0 - abs(magmaFlow * 2.0 - 1.0), 0.0, 1.0), 2.4);
      riverMicroVein = pow(clamp(1.0 - abs(ropeFolds * 2.0 - 1.0), 0.0, 1.0), 3.2);
    }
  }
  float magmaPulse = 0.88 + 0.12 * sin(uTime * 2.4 + vh.cellId * 12.0 + warp * 5.0);

  // Effective Blackbody Temperature: pitch-charcoal basalt shields contrasting blazing 1200°C HDR fault fissures & arterial rivers!
  float riftField = smoothstep(0.24, 0.72, fbm2(pomXZ * 0.046 + vec2(3.7, 2.1)));
  float hotOverride = smoothstep(0.22, 0.68, state.r + collapse * 0.65 + pyroZone * 0.8 + uEruption * 0.45);
  float riftHeatGate = clamp(max(majorCrack * 0.95, riftField * 0.92 + hotOverride), 0.0, 1.0);
  float crackTemp = fissureTotal * riftHeatGate * (0.64 + plateHeat * 0.62 + collapse * 0.42 + uEruption * 0.25) * magmaPulse;
  float moatCool = uIsLab * smoothstep(14.5, 19.5, length(pomXZ));
  // Dark solidifying pahoehoe slag rafts float inside open channels, split by blazing 1200°C crimson-amber veins!
  float slagRaft = smoothstep(0.28, 0.58, magmaFlow * 0.72 + ropeFolds * 0.28) * openMagma * (1.0 - uEruption * 0.35);
  float braidedCore = clamp(riverVein * 0.98 + riverMicroVein * 0.62, 0.0, 1.0);
  float channelTemp = openMagma * (0.48 + braidedCore * 0.82 + uEruption * 0.22) * (1.0 - moatCool * 0.42);
  channelTemp = mix(channelTemp, 0.16 + ropeFolds * 0.18, slagRaft * 0.78);
  // Tire ruts expose crisp glowing hot volcanic ember trails right behind the 6x6 wheels!
  float rutEmber = tireRut * smoothstep(0.14, 0.78, plateHeat + 0.32) * (0.45 + 0.55 * fineGrit) * 0.74;
  // Subtle natural deep magma vents only along lower caldera cliff base (gated on rim mask!)
  float rimVeins = 0.0;
  if (vRimMask > 0.16 && vWorldPos.y < 12.5) {
    float rimAz = atan(vWorldPos.z, vWorldPos.x);
    float cliffVeinNoise = fbm2(vec2(rimAz * 22.0 + valueNoise2D(vec2(vWorldPos.y * 0.14, rimAz * 6.0)) * 2.2, vWorldPos.y * 0.18));
    rimVeins = smoothstep(0.18, 0.58, vRimMask) * smoothstep(0.76, 0.90, cliffVeinNoise) * smoothstep(12.0, 1.5, vWorldPos.y) * (0.42 + uEruption * 0.50);
  }

  float rawTemp = max(max(crackTemp, channelTemp), max(rutEmber, rimVeins));
  // Cryo-Foam quenches temperature immediately — except thin glowing thaw warning cracks when cryo is fading (0.15..0.38)!
  float thawWarning = smoothstep(0.14, 0.23, cryo) * (1.0 - smoothstep(0.27, 0.40, cryo)) * fissureTotal * 0.85;
  float finalTemp = rawTemp * (1.0 - smoothstep(0.12, 0.48, cryo)) + thawWarning;

  // Lighting vectors (N stays pristine for Refractive Glacier Mode; Nv gains vesicular basalt Sobel micro-normals in Volcanic Mode!)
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
    vec3 volcanicRockLin = mix(vec3(0.008, 0.009, 0.012), vec3(0.036, 0.033, 0.035), smoothstep(0.14, 0.82, rockLum));
    float rockRough = sampleTriplanar(uRockRough, basaltPos, triW, bScale).r;

    // 2. Dark volcanic charcoal-iron slag blended along fractured rims & crater walls (ZERO salmon-brown wash!)
    vec3 slagSRGB = sampleTriplanar(uSlagAlbedo, basaltPos, triW, sScale);
    vec3 slagLin = pow(max(slagSRGB, vec3(0.001)), vec3(2.2)) * vec3(0.10, 0.075, 0.070);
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

  // Deep charred volcanic basalt charcoal slabs (high chiaroscuro contrast against incandescent 1200°C fissures!)
  vec3 basaltAlbedo = mix(vec3(0.009, 0.010, 0.014), vec3(0.028, 0.026, 0.030), basaltGrain);
  basaltAlbedo = mix(basaltAlbedo, vec3(0.006, 0.006, 0.009), vh.cellId * 0.45 * rimQuiet);
  if (hasAnyPBR > 0.5) {
    vec3 photoBasalt = basaltTexLin * mix(0.75, 1.28, basaltGrain) * mix(1.0, mix(1.08, 0.62, vh.cellId * 0.48), rimQuiet);
    basaltAlbedo = mix(basaltAlbedo, photoBasalt, 0.88);
  }
  // Dark volcanic obsidian strata banding on crater rim cliffs
  float cliffStrata = smoothstep(0.32, 0.72, fbm4(vec2(atan(vWorldPos.z, vWorldPos.x) * 14.0, vWorldPos.y * 0.26)));
  basaltAlbedo = mix(basaltAlbedo, vec3(0.012, 0.012, 0.016) * (0.72 + 0.65 * cliffStrata), smoothstep(0.08, 0.45, vRimMask) * 0.85);
  // Subtle dark volcanic soot settling on plateaus; tire ruts darken compacted basalt ash
  float ashDust = smoothstep(0.72, 0.96, Nv.y) * smoothstep(0.35, 0.85, fineGrit) * (1.0 - fissureTotal);
  basaltAlbedo = mix(basaltAlbedo, vec3(0.036, 0.034, 0.036), ashDust * 0.28);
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
  float D = min(alpha2 / (3.14159 * denom * denom + 1e-4), 14.0);
  vec3 F0 = mix(vec3(0.044), vec3(0.068, 0.085, 0.10), obsidianMask);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  vec3 specSun = (D * F) * NvdotL * vec3(2.2, 0.88, 0.42) * 0.48 * (1.0 - openMagma * 0.88);

  // Ambient hemisphere IBL: cool twilight steel-indigo sky on top + restrained warm lava reflection on steep bevels!
  vec3 skyIrradiance = mix(vec3(0.075, 0.036, 0.024), vec3(0.075, 0.105, 0.185), clamp(Nv.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 diffSun = rockAlbedo * NvdotL * vec3(0.92, 0.42, 0.24) * poreAO;
  vec3 diffAmb = rockAlbedo * skyIrradiance * (0.52 + 0.48 * smoothstep(0.0, 0.25, effectiveEdge)) * poreAO;

  // Tight razor-close fissure lip bounce ONLY along actively incandescent faults (ZERO wide salmon-brown mud halo!)
  float fissureBounceMask = smoothstep(crackWidth * 0.90 + 0.065, crackWidth * 0.18, effectiveEdge) * (1.0 - fissureTotal * 0.4) * rimQuiet * riftHeatGate;
  vec3 fissureBounce = vec3(1.15, 0.22, 0.018) * fissureBounceMask * (0.35 + 0.65 * plateHeat) * (1.0 - obsidianMask) * (0.28 + 0.72 * (1.0 - Nv.y));

  // Specular sky/lava reflection on glossy quenched obsidian glass & fractured basalt cleavage facets
  vec3 R = reflect(-V, N);
  vec3 Rv = reflect(-V, Nv);
  vec3 envRefl = mix(vec3(0.45, 0.13, 0.03), vec3(0.10, 0.17, 0.34), smoothstep(-0.1, 0.5, Rv.y));
  vec3 specEnv = fresnelSchlick(NvdotV, F0) * envRefl * (1.0 - roughness) * 1.15;

  // Crawler Dual Headlight Cones + Heavy 6-Wheel Grounded Contact AO Shadow on Basalt & Slag!
  vec3 headlightContrib = vec3(0.0);
  float rigShadow = 1.0;
  float wheelContactAO = 1.0;
  if (uHeadlightOn > 0.5) {
    vec2 relRig = vWorldPos.xz - uRigPos.xz;
    vec2 fwd2 = normalize(uRigFwd.xz + vec2(1e-5, 0.0));
    vec2 rgt2 = vec2(-fwd2.y, fwd2.x);
    float locF = dot(relRig, fwd2);
    float locR = dot(relRig, rgt2);
    // Heavy elliptical underbody contact shadow directly beneath the 6x6 chassis
    float boxAO = length(vec2(locR / 1.95, locF / 2.95));
    rigShadow = mix(0.14, 1.0, smoothstep(0.55, 1.22, boxAO));
    // Explicit pitch-dark 6-tire contact footprints at FL/FR (+1.96), ML/MR (+0.02), RL/RR (-1.91)
    float wSide = abs(locR) - 1.52;
    float wFront = locF - 1.96;
    float wMid = locF - 0.02;
    float wRear = locF + 1.91;
    float d2F = (wSide * wSide) / 0.42 + (wFront * wFront) / 0.55;
    float d2M = (wSide * wSide) / 0.42 + (wMid * wMid) / 0.55;
    float d2R = (wSide * wSide) / 0.42 + (wRear * wRear) / 0.55;
    float minW2 = min(d2F, min(d2M, d2R));
    wheelContactAO = 1.0 - 0.92 * exp(-minW2 * 2.1);
    rigShadow = min(rigShadow, wheelContactAO);

    vec3 toFrag = vWorldPos - (uRigPos + vec3(0.0, 1.45, 0.0) + uRigFwd * 2.1);
    float distH = length(toFrag);
    vec3 dirH = toFrag / max(distH, 0.001);
    float cone = smoothstep(0.76, 0.96, dot(dirH, normalize(uRigFwd - vec3(0.0, 0.16, 0.0))));
    float atten = 1.0 / (1.0 + distH * distH * 0.0045);
    float hNdotL = max(dot(Nv, -dirH), 0.0);
    vec3 hLightCol = vec3(1.38, 0.96, 0.54);
    headlightContrib = (rockAlbedo * hNdotL + F * 0.06) * hLightCol * cone * atten * 1.12;
  }

  // Active Cryo-Foam impact glow flash on surface
  vec3 cryoFlash = vec3(0.0);
  if (uCryoImpactStrength > 0.01) {
    float cd = length(vWorldPos.xz - uCryoImpactPos.xz);
    float ring = exp(-cd * cd * 0.085) * uCryoImpactStrength;
    cryoFlash = vec3(0.18, 0.82, 1.35) * ring;
  }

  // Physical Blackbody Magma Emission (damped right beneath heavy rubber tire contact patches so wheels NEVER float!)
  vec3 magmaEmission = blackbodyMagma(finalTemp) * smoothstep(0.14, 0.30, finalTemp) * mix(0.24, 1.0, wheelContactAO);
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
  // Deep refractive glacial blue ice plates on basin + stratified arctic rock/snow mountain cliffs (ZERO cliff Voronoi wallpaper!)
  // =========================================================================
  vec3 finalColor = volcanicColor;
  if (uGlacierMode > 0.001) {
    float iceRimCliff = smoothstep(0.06, 0.38, vRimMask);
    // Three parallax refracted depth layers STRICTLY on basin glacier floor (gated by rimQuiet!)
    vec2 refrRay = -(Vts.xy / (Vts.z + 0.28));
    float iceCrack1 = (1.0 - smoothstep(0.012, 0.070, voronoiEdgeFast((pomXZ + refrRay * 0.34) * uFractureScale * 1.45))) * rimQuiet;
    float iceCrack2 = (1.0 - smoothstep(0.010, 0.062, voronoiEdgeFast((pomXZ + refrRay * 0.74) * uFractureScale * 2.15 + vec2(7.3, 2.1)))) * rimQuiet;
    float iceCrack3 = (1.0 - smoothstep(0.014, 0.075, effectiveEdge)) * rimQuiet;
    float deepCracks = clamp(iceCrack3 + iceCrack1 * 0.55 + iceCrack2 * 0.38, 0.0, 1.0);

    // Rich deep sapphire-cobalt glacier body -> turquoise-cyan subsurface glow in fissures!
    float meltFactor = clamp(plateHeat * 0.85 + vLavaMask * 0.55 * (1.0 - moatCool * 0.6), 0.0, 1.1);
    float frostCover = smoothstep(0.15, 0.65, cryo);
    vec3 deepGlacier = vec3(0.010, 0.055, 0.145);
    vec3 midGlacier = vec3(0.028, 0.175, 0.34);

    vec3 iceBase = mix(deepGlacier, midGlacier, smoothstep(0.04, 0.38, effectiveEdge) * rimQuiet);
    // Deep internal parallax fracture layers glowing cool sapphire-cyan beneath the surface
    iceBase += vec3(0.05, 0.38, 0.72) * iceCrack1 * 0.42;
    iceBase += vec3(0.02, 0.22, 0.48) * iceCrack2 * 0.32;
    // Crisp frosted snow/hoarfrost caps when cryo-quenched or on micro-ridges
    float snowMask = clamp(frostCover * 0.82 + smoothstep(0.72, 0.94, basaltGrain) * 0.22 * (1.0 - deepCracks), 0.0, 1.0);
    iceBase = mix(iceBase, vec3(0.46, 0.66, 0.78), snowMask * 0.58);

    // Stratified arctic slate-basalt cliffs + horizontal wind-packed snow ledges & glacial couloirs on outer crater mountains!
    float gAz = atan(vWorldPos.z, vWorldPos.x);
    float rockStrata = fbm4(vec2(gAz * 24.0, vWorldPos.y * 0.24));
    float couloirSnow = smoothstep(0.48, 0.78, fbm4(vec2(gAz * 16.0 + 3.4, vWorldPos.y * 0.09))) * smoothstep(0.25, 0.78, N.y);
    float ledgeSnow = smoothstep(0.54, 0.86, N.y + (rockStrata - 0.5) * 0.28);
    vec3 arcticCliffRock = mix(vec3(0.024, 0.040, 0.072), vec3(0.085, 0.120, 0.175), rockStrata);
    vec3 arcticCliffSnow = vec3(0.48, 0.66, 0.82);
    vec3 arcticMountain = mix(arcticCliffRock, arcticCliffSnow, clamp(ledgeSnow * 0.72 + couloirSnow * 0.48, 0.0, 0.86));
    iceBase = mix(iceBase, arcticMountain, iceRimCliff);

    // Sharp icy Fresnel specular reflection of arctic twilight + aurora
    float iceRough = mix(mix(0.08 + 0.07 * fineGrit, 0.44, snowMask), 0.72, iceRimCliff);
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
    vec3 frostSparkle = vec3(1.35, 1.95, 2.55) * glint * (0.4 + 0.75 * snowMask) * rimQuiet;

    // Glowing turquoise glacial crevasses strictly on basin ice (ZERO glowing lines on mountain wall!)
    float glowCore = clamp((iceCrack3 * (0.35 + meltFactor * 0.85) + openMagma * (0.65 - moatCool * 0.45)) * (1.0 - frostCover * 0.82) * rimQuiet, 0.0, 1.15);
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

  // Atmospheric volcanic smoke & twilight ash aerial perspective (rich smoky depth separating near crags from distant caldera rim!)
  float fogRate = mix(0.0046, 0.0072, uIsLab);
  float fogAmt = 1.0 - exp(-dist * dist * fogRate * fogRate * 1.25);
  float lowSmoke = (1.0 - uIsLab) * exp(-max(vWorldPos.y + 1.5, 0.0) * 0.065) * smoothstep(28.0, 128.0, dist) * 0.44;
  float totalFog = clamp(fogAmt + lowSmoke * (1.0 - fogAmt), 0.0, 0.90);
  vec3 volFogCol = mix(vec3(0.115, 0.044, 0.038), vec3(0.28, 0.085, 0.040), uEruption);
  vec3 smokeHorizonTint = mix(vec3(0.16, 0.056, 0.032), vec3(0.07, 0.055, 0.085), smoothstep(2.0, 34.0, vWorldPos.y));
  volFogCol = mix(volFogCol, smokeHorizonTint, 0.55);
  vec3 iceFogCol = vec3(0.045, 0.125, 0.235);
  vec3 fogCol = mix(volFogCol, iceFogCol, uGlacierMode);
  finalColor = mix(finalColor, fogCol, totalFog);
  finalColor = clamp(max(finalColor, vec3(0.0)), vec3(0.0), vec3(24.0));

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
  } else if (aSeed.y > 0.5) {
    // Concentrated rising incandescent magma ember plumes erupting along active lava fissures!
    float speed = (1.15 + aSeed.w * 1.95) * (1.0 + uEruption * 1.35);
    float cycle = fract(uTime * 0.14 * speed + aSeed.w * 11.37);
    float y = 0.05 + pow(cycle, 0.85) * mix(14.5, 25.0, uEruption);
    float turb = uTime * (1.35 + aSeed.w * 1.4) + aSeed.x * 0.25 + aSeed.z * 0.21;
    float spread = 0.45 + cycle * 2.85;
    worldCenter = vec3(
      aSeed.x + sin(turb) * spread + cos(turb * 1.7 + aSeed.w * 6.0) * spread * 0.35,
      y,
      aSeed.z + cos(turb * 0.92) * spread
    );
    scale = (0.065 + fract(aSeed.w * 17.3) * 0.125) * (1.0 - cycle * 0.42) * (1.0 + uEruption * 0.5);
    float camDist = length(cameraPosition - worldCenter);
    alpha = smoothstep(0.0, 0.10, cycle) * (1.0 - smoothstep(0.58, 1.0, cycle)) * smoothstep(2.4, 7.2, camDist);
    heat = 0.72 + 0.45 * (1.0 - cycle) + 0.22 * sin(uTime * 8.5 + aSeed.w * 29.0);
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
    float camDist = length(cameraPosition - worldCenter);
    alpha = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.68, 1.0, cycle)) * smoothstep(3.6, 8.8, camDist);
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
    uBokehStrength: { value: 0.0 },
    uBokehFocusUv: { value: new THREE.Vector2(0.5, 0.5) },
    uQuality: { value: 0.0 },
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
    uniform float uBokehStrength;
    uniform vec2 uBokehFocusUv;
    uniform float uQuality;
    varying vec2 vUv;

    vec3 safeHDR(vec3 c) {
      vec3 clean = mix(c, vec3(0.0), step(vec3(1e5), abs(c)));
      return clamp(max(clean, vec3(0.0)), vec3(0.0), vec3(24.0));
    }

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
      float warmEnergy = max(belowCol.r - belowCol.b * 0.72, 0.0) + max(curProbe.r - curProbe.b * 0.72, 0.0) * 0.55;
      float hazeMask = smoothstep(0.36, 2.0, warmEnergy) * (1.0 - smoothstep(0.74, 0.96, uv.y));
      float hazeAmp = uHeatHaze * (1.0 - uGlacierMode) * hazeMask * 0.0044;

      // Rising convective air shimmer waves + warm fissure mirage scatter
      float w1 = sin(uv.y * 68.0 - uTime * 10.5 + uv.x * 21.0);
      float w2 = cos(uv.y * 114.0 - uTime * 15.8 - uv.x * 33.0);
      vec2 shimmerUV = clamp(uv + vec2(w1 * 0.68 + w2 * 0.32, w2 * 0.48) * hazeAmp, 0.001, 0.999);

      // Subtle peripheral action-cam chromatic aberration
      vec2 fromCenter = shimmerUV - 0.5;
      float r2 = dot(fromCenter, fromCenter);
      vec2 caOff = fromCenter * (uChroma + uThermalDanger * 0.0030) * r2 * 2.4;

      float cr = safeHDR(texture2D(tDiffuse, clamp(shimmerUV + caOff, 0.001, 0.999)).rgb).r;
      float cg = safeHDR(texture2D(tDiffuse, shimmerUV).rgb).g;
      float cb = safeHDR(texture2D(tDiffuse, clamp(shimmerUV - caOff, 0.001, 0.999)).rgb).b;
      vec3 hdr = vec3(cr, cg, cb);
      // Radiant convective heat-shimmer glow clinging just above blazing 1200C fissures
      float shimmerPulse = 0.78 + 0.22 * sin(uTime * 7.2 + uv.x * 16.0 - uv.y * 12.0);
      hdr += vec3(0.46, 0.11, 0.015) * hazeMask * (1.0 - uGlacierMode) * shimmerPulse * 0.14 * (1.0 + uEruption * 0.55);

      // Optional smooth depth-softened Circular Bokeh DoF during Macro Wheel (clamped highlights -> ZERO dot rosettes on embers!)
      if (uBokehStrength > 0.01) {
        vec2 fDelta = (shimmerUV - uBokehFocusUv) * vec2(aspect * 0.65, 1.0);
        float coc = smoothstep(0.24, 0.62, length(fDelta)) * uBokehStrength;
        if (coc > 0.004) {
          vec3 bSum = hdr * 2.0;
          float wSum = 2.0;
          vec2 rad = vec2(coc * 0.0052 / max(aspect, 0.5), coc * 0.0052);
          for (int k = 0; k < 18; k++) {
            float ring = k < 6 ? 0.45 : 0.95;
            float ang = k < 6 ? (float(k) * 1.04719755) : (float(k - 6) * 0.52359877 + 0.2618);
            vec2 off = vec2(cos(ang), sin(ang)) * ring * rad;
            vec3 sc = min(safeHDR(texture2D(tDiffuse, clamp(shimmerUV + off, 0.002, 0.998)).rgb), vec3(1.8));
            bSum += sc;
            wSum += 1.0;
          }
          hdr = bSum / max(wSum, 1e-4);
        }
      }

      // --- VOLUMETRIC VOLCANIC DUSK ASH-SHAFTS CATCHING WARM MAGMA UNDERGLOW ---
      vec3 rd;
      float sceneDist = getLinearSceneDist(shimmerUV, rd);
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime * 17.3) * 32.0, vec2(0.06711056, 0.00583715))));
      // Keep foreground cab-cam windshield, Cryo-Foam jet & near basalt slabs 100% razor sharp!
      float nearProtect = smoothstep(3.2, 12.5, sceneDist);

      // Component 1: Adaptive Depth-Occluded Volcanic Dusk Sun Ash-Shafts (6 taps Balanced / 12 Ultra)
      vec3 duskShafts = vec3(0.0);
      if (uSunVisible > 0.02) {
        int sTaps = uQuality > 0.5 ? 12 : 6;
        vec2 toSun = shimmerUV - uSunScreenPos;
        float rLen = length(toSun);
        vec2 stepUv = toSun * (min(0.52, rLen) / max(rLen, 0.0001) / float(sTaps));
        vec2 rayUv = shimmerUV - stepUv * ign;
        float decay = 1.0;
        float decayMul = uQuality > 0.5 ? 0.86 : 0.74;
        float shaftAcc = 0.0;
        for (int i = 0; i < 12; i++) {
          if (i >= sTaps) break;
          rayUv -= stepUv;
          vec2 cUv = clamp(rayUv, 0.002, 0.998);
          float dTap = texture2D(tDepth, cUv).r;
          // Exact 24-bit perspective sky test (near=0.25, far=850; 260m crater rim <= 0.99935, sky = 1.0)
          float skyOpen = smoothstep(0.99945, 0.99995, dTap);
          // Drifting smoky volcanic ash density modulates crepuscular beams organically
          float ashTex = 0.55 + 0.45 * vNoise2(cUv * vec2(5.5 * aspect, 4.2) + vec2(uTime * 0.06, -uTime * 0.09));
          shaftAcc += skyOpen * ashTex * decay;
          decay *= decayMul;
        }
        float sunDist = length((shimmerUV - uSunScreenPos) * vec2(aspect, 1.0));
        float radial = exp(-sunDist * 1.45);
        vec3 shaftTint = mix(
          vec3(1.18, 0.42, 0.14) * (1.0 + uEruption * 0.55),
          vec3(0.24, 0.62, 0.95),
          uGlacierMode
        );
        float modeWeight = mix(1.0, 0.36, uGlacierMode);
        float tapNorm = uQuality > 0.5 ? 0.022 : 0.036;
        duskShafts = shaftTint * (shaftAcc * tapNorm * uSunVisible * radial * modeWeight * (0.35 + 0.65 * nearProtect));
      }

      // Component 2: Adaptive Depth-Bounded World-Space Sculpted Diagonal Ash-Shafts (4 steps Balanced / 8 Ultra)
      vec3 ashVeil = vec3(0.0);
      float tStart = mix(7.5, 12.0, uIsLab);
      float tMax = min(sceneDist, mix(105.0, 42.0, uIsLab));
      if (tMax > tStart + 1.0) {
        int aSteps = uQuality > 0.5 ? 8 : 4;
        float stepLen = (tMax - tStart) / float(aSteps);
        float t = tStart + stepLen * ign;
        vec3 sunDir = normalize(uSunDir);
        vec2 sunPerp = normalize(vec2(-sunDir.z, sunDir.x));
        float cosTheta = max(dot(rd, sunDir), 0.0);
        float sunPhase = 0.22 + 0.78 * pow(cosTheta, 5.0);
        float slabTop = mix(26.0, 12.0, uIsLab);
        float ashFreq = mix(0.048, 0.14, uIsLab);

        for (int i = 0; i < 8; i++) {
          if (i >= aSteps) break;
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

      // Real-time eye-adaptation auto-exposure + single-pass ACES Filmic tone mapping (crisp 60 FPS!)
      float adaptedExp = clamp(texture2D(tAutoExp, vec2(0.5)).r, 0.74, 1.18) * uExposure;
      vec3 mapped = acesFilmic(hdr * adaptedExp);
      if (uQuality > 0.5) {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 nL = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2(-px.x, 0.0), 0.001, 0.999)).rgb * adaptedExp);
        vec3 nR = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2( px.x, 0.0), 0.001, 0.999)).rgb * adaptedExp);
        vec3 nD = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2(0.0, -px.y), 0.001, 0.999)).rgb * adaptedExp);
        vec3 nU = acesFilmic(texture2D(tDiffuse, clamp(shimmerUV + vec2(0.0,  px.y), 0.001, 0.999)).rgb * adaptedExp);
        vec3 blur = mapped * 0.44 + (nL + nR + nD + nU) * 0.14;
        vec3 sharpDelta = clamp((mapped - blur) * 0.84, -0.18 * mapped, 0.24 * mapped);
        mapped = clamp(mapped + sharpDelta, 0.0, 1.0);
      }

      // Subtle cinematic vignette (volcanic ash shadow / crisp glacier lens framing)
      float vig = smoothstep(0.96, 0.22, length(fromCenter * vec2(1.12, 1.0)));
      mapped *= mix(0.72, 1.0, vig);

      // Exact linear -> sRGB transfer + subtle 35mm organic film grain & anti-banding dither
      vec3 srgb = linearToSRGB(mapped);
      float g1 = hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 317.0);
      float g2 = hash12(gl_FragCoord.xy * 1.13 - fract(uTime * 11.7) * 211.0);
      float grain = (g1 + g2 - 1.0) * 0.0075;
      gl_FragColor = vec4(clamp(srgb + grain, 0.0, 1.0), 1.0);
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
    this.ambientHeat = options.ambientHeat ?? (this.isLab ? 0.36 : 0.17);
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
    if (!this.isLab) {
      this._initObsidianCrags();
      this._initVolcanicSmokePlumes();
    }
    this._initEmbers();
    this._initPostProcessing();
    this.seedInitialHotspots();
    this._flushStateTexture();
  }

  // True 6-Sided Beveled Hexagonal Organ-Pipe Basalt Cliff Massifs (Icelandic Reynisdrangar / Giant's Causeway)
  // World-space triplanar 2K vesicular volcanic PBR (anisotropy 8), horizontal cooling-joint notches, deep -5m bedrock roots (ZERO wood-grain planks or hovering cuts!)
  _initObsidianCrags() {
    this.cragGroup = new THREE.Group();
    this.cragObstacles = [];
    this.scene.add(this.cragGroup);

    // Build a single sculpted asymmetric cluster of 15 true 6-sided chamfered hexagonal basalt columns
    const positions = [];
    const normals = [];
    const jointData = []; // x = normalized height along column, y = edge bevel factor, z = column seed

    const pushTri = (a, b, c, na, nb, nc, ja, jb, jc) => {
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      normals.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
      jointData.push(ja[0], ja[1], ja[2], jb[0], jb[1], jb[2], jc[0], jc[1], jc[2]);
    };

    const addHexColumn = (cx, cz, radius, topH, baseY, yaw, seed, tiltX, tiltZ) => {
      // 12-vertex fractured hexagonal cross-section with irregular cleaved corners (breaks clean prism symmetry!)
      const ring = [];
      const bevelAng = 0.095;
      for (let s = 0; s < 6; s++) {
        const a0 = yaw + (s / 6) * Math.PI * 2 + Math.sin(seed * 4.1 + s * 3.7) * 0.075;
        const aPrev = a0 - bevelAng;
        const aNext = a0 + bevelAng;
        const rCorner = radius * (0.86 + 0.24 * (0.5 + 0.5 * Math.sin(seed * 7.3 + s * 2.9)));
        ring.push([Math.cos(aPrev) * rCorner, Math.sin(aPrev) * rCorner, 1.0]);
        ring.push([Math.cos(aNext) * rCorner, Math.sin(aNext) * rCorner, 1.0]);
      }
      const N = ring.length; // 12
      // Craggy stepped basalt fracture shelves & spalled overhangs (11 irregular vertical tiers!)
      const tierFracs = [0.0, 0.16, 0.19, 0.34, 0.37, 0.54, 0.58, 0.72, 0.76, 0.90, 1.0];
      const tierScales = [1.14, 1.06, 0.96, 1.02, 0.92, 0.98, 0.89, 0.95, 0.86, 0.91, 0.83];
      const capTiltX = Math.sin(seed * 11.7) * 0.22;
      const capTiltZ = Math.cos(seed * 17.3) * 0.22;

      const getPt = (ti, vi) => {
        const f = tierFracs[ti];
        const baseSc = tierScales[ti];
        // Per-tier, per-corner volcanic cleavage spalling & jagged shelf offset
        const spall = 1.0 + Math.sin(seed * 13.1 + ti * 4.7 + Math.floor(vi / 2) * 3.1) * 0.085
                          + Math.cos(seed * 8.9 + ti * 2.3 - vi * 1.7) * 0.045;
        const sc = baseSc * spall;
        const rx = ring[vi][0] * sc;
        const rz = ring[vi][1] * sc;
        const stepJitter = (ti > 0 && ti < tierFracs.length - 1)
          ? Math.sin(seed * 19.3 + ti * 5.9 + Math.floor(vi / 2) * 2.1) * 0.32
          : 0.0;
        const capSlope = ti === tierFracs.length - 1
          ? (rx * capTiltX + rz * capTiltZ + Math.sin(seed * 6.7 + vi * 1.9) * 0.22)
          : 0.0;
        const h = baseY + f * (topH - baseY) + stepJitter + capSlope;
        const shearX = Math.sin(seed * 5.3 + f * 4.4) * 0.18;
        const shearZ = Math.cos(seed * 6.1 + f * 3.9) * 0.18;
        const shiftX = cx + f * tiltX + shearX;
        const shiftZ = cz + f * tiltZ + shearZ;
        return [shiftX + rx, h, shiftZ + rz];
      };

      for (let ti = 0; ti < tierFracs.length - 1; ti++) {
        const f0 = tierFracs[ti];
        const f1 = tierFracs[ti + 1];
        const isNotch = (ti === 1 || ti === 3 || ti === 5 || ti === 7);
        for (let vi = 0; vi < N; vi++) {
          const vn = (vi + 1) % N;
          const p00 = getPt(ti, vi);
          const p10 = getPt(ti, vn);
          const p01 = getPt(ti + 1, vi);
          const p11 = getPt(ti + 1, vn);
          // Flat-shaded crisp prismatic facet normal per face & stepped fracture shelf
          const ux = p10[0] - p00[0], uy = p10[1] - p00[1], uz = p10[2] - p00[2];
          const vx = p01[0] - p00[0], vy = p01[1] - p00[1], vz = p01[2] - p00[2];
          let nx = uy * vz - uz * vy;
          let ny = uz * vx - ux * vz;
          let nz = ux * vy - uy * vx;
          const nl = Math.hypot(nx, ny, nz) || 1.0;
          nx /= nl; ny /= nl; nz /= nl;
          // Ensure outward facing normal AND matching CCW front-face winding (ZERO back-face culled hollow columns!)
          const mx = (p00[0] + p10[0]) * 0.5 - cx;
          const mz = (p00[2] + p10[2]) * 0.5 - cz;
          const flipWinding = (nx * mx + nz * mz) < 0;
          if (flipWinding) { nx = -nx; ny = -ny; nz = -nz; }
          const n = [nx, ny, nz];
          const isBevel = (vi % 2 === 0) ? 1.0 : 0.0;
          const j0 = [f0, isBevel + (isNotch ? 2.0 : 0.0), seed];
          const j1 = [f1, isBevel + (isNotch ? 2.0 : 0.0), seed];
          if (flipWinding) {
            pushTri(p00, p11, p10, n, n, n, j0, j1, j0);
            pushTri(p00, p01, p11, n, n, n, j0, j1, j1);
          } else {
            pushTri(p00, p10, p11, n, n, n, j0, j0, j1);
            pushTri(p00, p11, p01, n, n, n, j0, j1, j1);
          }
        }
      }

      // Craggy cleaved broken basalt cap (elevated fractured crest, never a smooth flat stamp!)
      const topTi = tierFracs.length - 1;
      const topCenter = [
        cx + tiltX + Math.sin(seed * 3.7) * 0.16,
        topH + 0.18 + Math.abs(Math.sin(seed * 9.1)) * 0.32,
        cz + tiltZ + Math.cos(seed * 4.3) * 0.16,
      ];
      const jc = [1.0, 0.2, seed];
      for (let vi = 0; vi < N; vi++) {
        const vn = (vi + 1) % N;
        const pa = getPt(topTi, vn);
        const pb = getPt(topTi, vi);
        // True per-wedge cleaved cap normal so top facets catch twilight light jaggedly!
        const ux = pa[0] - topCenter[0], uy = pa[1] - topCenter[1], uz = pa[2] - topCenter[2];
        const vx = pb[0] - topCenter[0], vy = pb[1] - topCenter[1], vz = pb[2] - topCenter[2];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const nl = Math.hypot(nx, ny, nz) || 1.0;
        const cn = [nx / nl, ny / nl, nz / nl];
        const crossY = (pa[2] - topCenter[2]) * (pb[0] - topCenter[0]) - (pa[0] - topCenter[0]) * (pb[2] - topCenter[2]);
        if (crossY >= 0) pushTri(topCenter, pa, pb, cn, cn, cn, jc, jc, jc);
        else pushTri(topCenter, pb, pa, cn, cn, cn, jc, jc, jc);
      }
    };

    // Pack 15 tight interlocking hexagonal organ-pipe basalt columns (stepped cathedral spire silhouette + deep -5m bedrock roots!)
    const hexSpecs = [
      // [x, z, radius, height, seed]
      [0.0, 0.0, 1.08, 12.2, 1.1],
      [1.72, 0.25, 0.98, 10.6, 2.3],
      [-1.68, 0.35, 1.00, 9.8, 3.7],
      [0.82, 1.55, 0.95, 9.1, 4.9],
      [-0.86, 1.58, 0.93, 8.2, 5.4],
      [0.85, -1.52, 0.96, 10.2, 6.2],
      [-0.88, -1.48, 0.94, 9.1, 7.8],
      [2.65, -1.15, 0.90, 7.4, 8.5],
      [-2.58, -1.12, 0.91, 6.9, 9.1],
      [2.55, 1.65, 0.88, 6.2, 10.4],
      [-2.50, 1.72, 0.89, 5.8, 11.2],
      [0.08, 2.88, 0.86, 4.9, 12.6],
      [-0.12, -2.84, 0.88, 5.6, 13.8],
      [3.42, 0.28, 0.82, 4.4, 14.3],
      [-3.38, 0.32, 0.84, 4.1, 15.7],
    ];
    for (const [hx, hz, hr, hh, hs] of hexSpecs) {
      addHexColumn(
        hx, hz, hr, hh, -5.2,
        0.15 + Math.sin(hs * 3.1) * 0.14,
        hs,
        Math.sin(hs * 4.7) * 0.26,
        Math.cos(hs * 5.3) * 0.26
      );
    }

    const colGeo = new THREE.BufferGeometry();
    colGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    colGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    colGeo.setAttribute('aJoint', new THREE.Float32BufferAttribute(jointData, 3));

    this.basaltColUniforms = {
      uRockAlbedo: this.terrainUniforms.uRockAlbedo,
      uRockNormal: this.terrainUniforms.uRockNormal,
      uRockRough: this.terrainUniforms.uRockRough,
      uHasRockPBR: this.terrainUniforms.uHasRockPBR,
      uSunDir: this.terrainUniforms.uSunDir,
      uGlacierMode: this.terrainUniforms.uGlacierMode,
      uEruption: this.terrainUniforms.uEruption,
      uTime: this.terrainUniforms.uTime,
    };

    const colMat = new THREE.ShaderMaterial({
      uniforms: this.basaltColUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aJoint;
        varying vec3 vWorldPos;
        varying vec3 vWorldN;
        varying vec3 vJoint;
        void main() {
          vJoint = aJoint;
          vec4 lp = vec4(position, 1.0);
          vec3 ln = normal;
          #ifdef USE_INSTANCING
            lp = instanceMatrix * lp;
            ln = mat3(instanceMatrix) * ln;
          #endif
          vec4 wp = modelMatrix * lp;
          vWorldPos = wp.xyz;
          vWorldN = normalize(mat3(modelMatrix) * ln);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uRockAlbedo;
        uniform sampler2D uRockNormal;
        uniform sampler2D uRockRough;
        uniform float uHasRockPBR;
        uniform vec3 uSunDir;
        uniform float uGlacierMode;
        uniform float uEruption;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vWorldN;
        varying vec3 vJoint;
        ${GLSL_SHARED_MATH}
        void main() {
          vec3 N = normalize(vWorldN);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          float dist = length(cameraPosition - vWorldPos);

          // Multi-scale world-space triplanar 2K vesicular volcanic basalt + roughness breakup
          vec3 triW = pow(abs(N), vec3(4.0));
          triW /= max(dot(triW, vec3(1.0)), 0.0001);
          float sc = 0.22;
          float sc2 = 0.74;
          vec3 albX = texture2D(uRockAlbedo, vWorldPos.zy * sc).rgb;
          vec3 albY = texture2D(uRockAlbedo, vWorldPos.xz * sc).rgb;
          vec3 albZ = texture2D(uRockAlbedo, vWorldPos.xy * sc).rgb;
          vec3 texSRGB = albX * triW.x + albY * triW.y + albZ * triW.z;
          float texLum = dot(texSRGB, vec3(0.299, 0.587, 0.114));

          float rghX = texture2D(uRockRough, vWorldPos.zy * sc).r;
          float rghY = texture2D(uRockRough, vWorldPos.xz * sc).r;
          float rghZ = texture2D(uRockRough, vWorldPos.xy * sc).r;
          float texRough = rghX * triW.x + rghY * triW.y + rghZ * triW.z;

          // Deep rock-fracture normal perturbation (breaks up flat geometric prism faces into craggy basalt!)
          vec3 nX = texture2D(uRockNormal, vWorldPos.zy * sc).xyz * 2.0 - 1.0;
          vec3 nY = texture2D(uRockNormal, vWorldPos.xz * sc).xyz * 2.0 - 1.0;
          vec3 nZ = texture2D(uRockNormal, vWorldPos.xy * sc).xyz * 2.0 - 1.0;
          vec3 nX2 = texture2D(uRockNormal, vWorldPos.zy * sc2 + 0.37).xyz * 2.0 - 1.0;
          vec3 nY2 = texture2D(uRockNormal, vWorldPos.xz * sc2 + 0.37).xyz * 2.0 - 1.0;
          vec3 nZ2 = texture2D(uRockNormal, vWorldPos.xy * sc2 + 0.37).xyz * 2.0 - 1.0;
          vec3 nMacro = vec3(0.0, nX.y, nX.x) * triW.x + vec3(nY.x, 0.0, nY.y) * triW.y + vec3(nZ.x, nZ.y, 0.0) * triW.z;
          vec3 nFine  = vec3(0.0, nX2.y, nX2.x) * triW.x + vec3(nY2.x, 0.0, nY2.y) * triW.y + vec3(nZ2.x, nZ2.y, 0.0) * triW.z;

          // Craggy horizontal cooling-joint cracks + vertical soot/ash runoff weathering streaks
          float strataWarp = fbm2(vWorldPos.xz * 0.35 + vJoint.z) * 0.45;
          float jointSeam = smoothstep(0.036, 0.0, abs(fract(vWorldPos.y * 0.28 + strataWarp + vJoint.z * 0.17) - 0.5)) * (1.0 - abs(N.y));
          float isNotch = step(1.5, vJoint.y);
          float isBevel = step(0.5, mod(vJoint.y, 2.0));
          float isCap = smoothstep(0.56, 0.84, N.y);
          float vertBevel = isBevel * (1.0 - isCap);

          // Procedural craggy normal chisel layered on top of PBR rock normals so columns read jagged even up close
          float chX = fbm2(vWorldPos.zy * 0.85 + vJoint.z) - 0.5;
          float chY = fbm2(vWorldPos.xy * 0.85 - vJoint.z) - 0.5;
          vec3 procChisel = vec3(chX, chY * 0.6, -chX) * 0.55;
          vec3 bumpW = normalize(nMacro * 1.15 + nFine * 0.72 + procChisel + N * 1.18);
          vec3 Np = normalize(mix(N, bumpW, mix(0.45, 0.86, uHasRockPBR * mix(0.76, 0.92, isCap))));

          float grit = fbm2(vWorldPos.xz * 0.92 + vec2(vWorldPos.y * 0.48, vJoint.z));
          float vStreak = fbm2(vec2(dot(vWorldPos.xz, vec2(0.78, 0.62)) * 2.1 + vJoint.z * 1.7, vWorldPos.y * 0.16));
          float sootMask = smoothstep(0.32, 0.82, vStreak) * smoothstep(18.0, 0.5, vWorldPos.y);
          float ashLedge = smoothstep(0.35, 0.78, Np.y) * (0.45 + 0.55 * grit);
          float colTone = 0.76 + 0.44 * fract(sin(vJoint.z * 19.73) * 43758.5453);

          // High-contrast roughness breakup: matte volcanic soot/ash ledges (0.90) vs fractured glassy obsidian cleavage pockets (0.20)
          float roughVal = clamp(mix(texRough, 0.78, 1.0 - uHasRockPBR) + sootMask * 0.24 + ashLedge * 0.16 - vertBevel * 0.26, 0.18, 0.96);
          float glossyPocket = smoothstep(0.54, 0.22, roughVal);

          // Deep weathered Icelandic obsidian-basalt + dusty volcanic ash ledges + dark soot crevices
          vec3 basaltDark = vec3(0.006, 0.007, 0.011);
          vec3 basaltMid  = vec3(0.025, 0.027, 0.035);
          vec3 ashDust    = vec3(0.042, 0.038, 0.044);
          float rockMix = clamp(mix(grit * 0.65 + vStreak * 0.35, texLum, uHasRockPBR * 0.58), 0.0, 1.0);
          vec3 colAlb = mix(basaltDark, basaltMid, smoothstep(0.14, 0.86, rockMix)) * colTone;
          colAlb = mix(colAlb, basaltDark * 0.55, sootMask * 0.52);
          colAlb = mix(colAlb, ashDust, ashLedge * 0.42);
          colAlb *= (1.0 - jointSeam * 0.52) * (1.0 - isNotch * 0.34);
          colAlb *= mix(1.0, 0.82, isCap);
          colAlb += vec3(0.010, 0.012, 0.017) * vertBevel * (0.5 + 0.5 * glossyPocket);

          // Strong cool twilight sky rim vs warm volcanic key (dramatic chiaroscuro across fractured facets!)
          vec3 Lcool  = normalize(vec3(-0.74, 0.36, 0.56));
          vec3 Lcool2 = normalize(vec3( 0.66, 0.32, -0.58));
          float ndl = max(dot(Np, L), 0.0);
          float ndCool  = max(dot(Np, Lcool), 0.0);
          float ndCool2 = max(dot(Np, Lcool2), 0.0);
          float facePlaneA = clamp(dot(N, Lcool) * 0.5 + 0.5, 0.0, 1.0);
          float facePlaneB = clamp(dot(N, Lcool2) * 0.5 + 0.5, 0.0, 1.0);
          float faceFacet = mix(0.24, 1.0, max(facePlaneA, facePlaneB * 0.68));

          vec3 H = normalize(L + V);
          vec3 Hcool = normalize(Lcool + V);
          vec3 Hcool2 = normalize(Lcool2 + V);
          float ndh = max(dot(Np, H), 0.0);
          float ndhCool = max(dot(Np, Hcool), 0.0);
          float ndhCool2 = max(dot(Np, Hcool2), 0.0);
          float ndv = max(dot(Np, V), 0.001);

          float specPow = mix(18.0, 88.0, glossyPocket);
          float specWarm = pow(max(ndh, 0.0001), specPow) * mix(0.14, 0.68, glossyPocket) * (1.0 - isCap * 0.85);
          float specCool = (pow(max(ndhCool, 0.0001), mix(16.0, 62.0, glossyPocket))
                         +  pow(max(ndhCool2, 0.0001), mix(20.0, 66.0, glossyPocket)) * 0.52)
                         * mix(0.16, 0.58, glossyPocket) * (1.0 - isCap * 0.88);
          float fres = pow(max(1.0 - ndv, 0.0001), 4.2);
          float sideFres = fres * (1.0 - isCap * 0.88);

          vec3 warmKeyCol = mix(vec3(0.58, 0.25, 0.11), vec3(0.28, 0.42, 0.60), uGlacierMode);
          vec3 coolKeyCol = mix(vec3(0.26, 0.46, 0.88), vec3(0.34, 0.62, 0.94), uGlacierMode);
          vec3 skyAmb = mix(vec3(0.015, 0.022, 0.048), vec3(0.024, 0.050, 0.095), uGlacierMode);

          // Flickering 1200C molten magma firelight licking up the craggy lower ledges & overhangs!
          float flicker = 0.82 + 0.18 * sin(uTime * 5.8 + vWorldPos.x * 0.22 + vWorldPos.z * 0.17)
                               * cos(uTime * 3.4 - vWorldPos.z * 0.19);
          float lowerCrag = smoothstep(9.5, -0.5, vWorldPos.y) * (1.0 - uGlacierMode);
          float underAngle = clamp(0.52 - Np.y * 0.85, 0.0, 1.0);
          float stepCatch = isNotch * 0.45 + smoothstep(0.0, -0.45, Np.y) * 0.65;
          vec3 lavaUnder = vec3(2.15, 0.44, 0.042) * lowerCrag * (underAngle + stepCatch * 0.5) * flicker * (0.62 + 0.58 * uEruption);
          vec3 iceUnder = vec3(0.08, 0.38, 0.68) * smoothstep(6.2, 0.0, vWorldPos.y) * underAngle * uGlacierMode * 0.28;

          float capFrostRim = uGlacierMode * isCap * fres * 0.04;
          float capDiffMask = 1.0 - isCap * 0.28;
          vec3 col = colAlb * (skyAmb * mix(faceFacet, 0.74, isCap) + warmKeyCol * ndl * 0.82 * capDiffMask + coolKeyCol * (ndCool * 1.38 + ndCool2 * 0.76) * capDiffMask)
                   + warmKeyCol * specWarm * 0.32
                   + coolKeyCol * specCool * 0.34
                   + mix(vec3(0.11, 0.22, 0.44), vec3(0.16, 0.40, 0.66), uGlacierMode) * sideFres * (0.20 + 0.40 * glossyPocket)
                   + vec3(0.22, 0.38, 0.58) * capFrostRim
                   + colAlb * (lavaUnder * 6.4 + iceUnder * 2.4) + lavaUnder * (0.055 + 0.05 * glossyPocket);

          // Glowing volcanic ash haze wrapping the colossal basalt cliff bases + cool nocturnal depth fog aloft
          float fogAmt = 1.0 - exp(-dist * dist * 0.0028 * 0.0028 * 1.15);
          float baseAshNoise = 0.65 + 0.35 * fbm2(vWorldPos.xz * 0.065 + vec2(uTime * 0.04, -uTime * 0.03));
          float baseAshHaze = exp(-max(vWorldPos.y + 1.2, 0.0) * 0.16) * smoothstep(22.0, 115.0, dist) * baseAshNoise * 0.56;
          float totalFog = clamp(fogAmt + baseAshHaze * (1.0 - fogAmt), 0.0, 0.64);
          vec3 ashGlowFog = mix(vec3(0.24, 0.062, 0.018), vec3(0.55, 0.14, 0.032), uEruption) * flicker;
          vec3 highNightFog = vec3(0.018, 0.022, 0.042);
          vec3 volFogCol = mix(highNightFog, ashGlowFog, smoothstep(14.0, 0.5, vWorldPos.y));
          vec3 iceFogCol = vec3(0.024, 0.068, 0.140);
          col = mix(col, mix(volFogCol, iceFogCol, uGlacierMode), totalFog);
          col = clamp(max(col, vec3(0.0)), vec3(0.0), vec3(18.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const placements = [];
    const dummy = new THREE.Object3D();
    // Asymmetric irregular volcanic obsidian cliff massifs ringing perimeter (14..23m monumental hex organ-pipe silhouettes!)
    const massifSeeds = [
      // [angleDeg, radius, baseSX, baseSY, subCount]
      [18, 84, 1.65, 1.75, 3],
      [48, 87, 1.35, 1.45, 2],
      [76, 83, 1.75, 2.05, 3],
      [104, 85, 1.85, 2.15, 3],
      [132, 83, 1.65, 1.85, 3],
      [165, 86, 1.45, 1.55, 2],
      [198, 84, 1.70, 1.95, 3],
      [228, 83, 1.35, 1.45, 2],
      [312, 84, 1.65, 1.85, 3],
      [344, 86, 1.40, 1.50, 2],
    ];
    for (let m = 0; m < massifSeeds.length; m++) {
      const [deg, baseR, baseSX, baseSY, subCount] = massifSeeds[m];
      const baseAng = (deg * Math.PI) / 180.0;
      for (let j = 0; j < subCount; j++) {
        const angOff = (j - (subCount - 1) * 0.5) * 0.082 + Math.sin(m * 5.1 + j * 2.7) * 0.022;
        const r = baseR + (j === 1 ? -3.0 : j * 2.4);
        const ang = baseAng + angOff;
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;
        // Keep North Extraction Ramp corridor wide open!
        if (z < -48 && Math.abs(x) < 32) continue;
        const subScale = j === 0 ? 1.0 : (j === 1 ? 0.74 : 0.58);
        const sx = baseSX * subScale * (0.90 + ((m * 3 + j) % 4) * 0.08);
        const sy = baseSY * subScale * (0.88 + ((m * 7 + j * 3) % 5) * 0.08);
        const sz = sx * (0.82 + ((m + j * 2) % 3) * 0.12);
        const footR = sx * 3.8;
        const dirX = Math.cos(ang);
        const dirZ = Math.sin(ang);
        const hCenter = evalMacroTopologyCPU(x, z, false).baseY;
        const hInner = evalMacroTopologyCPU(x - dirX * footR, z - dirZ * footR, false).baseY;
        const hSideA = evalMacroTopologyCPU(x - dirZ * footR * 0.8, z + dirX * footR * 0.8, false).baseY;
        const hSideB = evalMacroTopologyCPU(x + dirZ * footR * 0.8, z - dirX * footR * 0.8, false).baseY;
        const minFootH = Math.min(hCenter, hInner, hSideA, hSideB);
        // Deep -2.4m embed on top of -5.2m column root skirt -> ZERO hovering cuts ever!
        dummy.position.set(x, minFootH - 2.4, z);
        dummy.rotation.set(0, ang + j * 1.37 + m * 0.91, 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        placements.push(dummy.matrix.clone());
        this.cragObstacles.push({ x, z, r: footR + 2.5 });
      }
    }

    const inst = new THREE.InstancedMesh(colGeo, colMat, placements.length);
    for (let k = 0; k < placements.length; k++) {
      inst.setMatrixAt(k, placements[k]);
    }
    inst.instanceMatrix.needsUpdate = true;
    // Far perimeter basalt crags (r~85m) sit outside the +-48m crawler shadow frustum -> zero shadow map overhead!
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    this.cragGroup.add(inst);
  }

  // Rising Volumetric Volcanic Smoke, Fumarole Plumes & Glowing Basalt-Foot Ash Haze
  _initVolcanicSmokePlumes() {
    const PLUME_COUNT = 58;
    const baseGeo = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.attributes.position = baseGeo.attributes.position;
    geo.attributes.uv = baseGeo.attributes.uv;
    baseGeo.dispose();

    const offsets = new Float32Array(PLUME_COUNT * 4);
    for (let i = 0; i < PLUME_COUNT; i++) {
      if (i < 22) {
        // Channel-anchored rising volcanic fumarole plumes along active magma rivers
        const x = -64 + (i / 21) * 128;
        const z = (i % 2 === 0)
          ? 34.0 + Math.sin(x * 0.055) * 14.0 + Math.cos(x * 0.025) * 6.0
          : -18.0 + Math.cos(x * 0.048) * 12.0;
        offsets[i * 4 + 0] = x;
        offsets[i * 4 + 1] = 0.4 + (i % 3) * 1.4;
        offsets[i * 4 + 2] = z;
        offsets[i * 4 + 3] = (i * 0.17) % 1.0;
      } else if (i < 42) {
        // Low glowing volcanic ash haze billowing directly around basalt column massif bases!
        const k = i - 22;
        const ang = (k / 20) * Math.PI * 2.0 + 0.14;
        const dist = 76.0 + (k % 3) * 5.5;
        offsets[i * 4 + 0] = Math.cos(ang) * dist;
        offsets[i * 4 + 1] = 0.6 + (k % 2) * 1.6;
        offsets[i * 4 + 2] = Math.sin(ang) * dist;
        offsets[i * 4 + 3] = (k * 0.23) % 1.0;
      } else {
        const k = i - 42;
        const ang = (k / (PLUME_COUNT - 42)) * Math.PI * 2.0 + (k % 3) * 0.25;
        const dist = 28.0 + (k % 4) * 16.5;
        offsets[i * 4 + 0] = Math.cos(ang) * dist;
        offsets[i * 4 + 1] = 1.5 + (k % 3) * 3.0;
        offsets[i * 4 + 2] = Math.sin(ang) * dist;
        offsets[i * 4 + 3] = k / (PLUME_COUNT - 42);
      }
    }
    geo.setAttribute('aPlume', new THREE.InstancedBufferAttribute(offsets, 4));
    geo.instanceCount = PLUME_COUNT;

    this.smokeUniforms = {
      uTime: { value: 0 },
      uEruption: { value: 0 },
      uGlacierMode: { value: 0 }
    };

    const smokeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: this.smokeUniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aPlume;
        uniform float uTime;
        varying vec2 vUv;
        varying float vCycle;
        varying float vHeight;
        void main() {
          vUv = uv;
          float cyc = fract(aPlume.w + uTime * 0.022);
          vCycle = cyc;
          vec3 center = aPlume.xyz;
          center.y += cyc * 34.0;
          center.x += sin(uTime * 0.24 + aPlume.w * 19.0) * (3.0 + cyc * 9.0);
          center.z += cos(uTime * 0.19 + aPlume.w * 13.0) * (3.0 + cyc * 7.0);
          vHeight = clamp(center.y / 38.0, 0.0, 1.0);
          float sz = mix(18.0, 44.0, cyc);
          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = center + (camRight * position.x + camUp * position.y) * sz;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uEruption;
        uniform float uGlacierMode;
        varying vec2 vUv;
        varying float vCycle;
        varying float vHeight;
        ${GLSL_SHARED_MATH}
        void main() {
          vec2 d = vUv * 2.0 - 1.0;
          float r2 = dot(d, d);
          if (r2 > 1.0) discard;
          float n1 = fbm2(vUv * 3.4 + vec2(uTime * 0.04, -uTime * 0.07));
          float n2 = fbm2(vUv * 6.8 - vec2(uTime * 0.05, uTime * 0.06));
          float billow = smoothstep(0.24, 0.85, n1 * 0.65 + n2 * 0.35);
          float soft = pow(max(1.0 - r2, 0.0001), 1.75) * billow;
          float lifeFade = smoothstep(0.0, 0.18, vCycle) * (1.0 - smoothstep(0.58, 1.0, vCycle));
          // Deep charcoal volcanic ash illuminated from BELOW by blazing magma orange & rim-lit on edges!
          float underLit = smoothstep(0.55, -0.45, d.y) * (1.0 - vHeight * 0.65);
          float rimLit = smoothstep(0.25, 0.88, r2) * smoothstep(-0.3, 0.7, d.y);
          vec3 ashBase = vec3(0.036, 0.028, 0.034);
          vec3 magmaUnder = vec3(1.15, 0.28, 0.045) * (0.45 + 0.55 * uEruption);
          vec3 duskRim = vec3(0.58, 0.24, 0.14);
          vec3 volCol = ashBase + magmaUnder * underLit * 0.72 + duskRim * rimLit * 0.35;
          vec3 iceCol = vec3(0.26, 0.42, 0.58);
          vec3 col = mix(volCol, iceCol, uGlacierMode);
          float a = soft * lifeFade * mix(0.42, 0.14, uGlacierMode);
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, a);
        }
      `
    });
    this.smokeMesh = new THREE.Mesh(geo, smokeMat);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.renderOrder = 2;
    this.smokeMesh.userData.skipWireframe = true;
    this.scene.add(this.smokeMesh);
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

    // Deep cool volcanic-night twilight sky above vs flickering 1200°C orange-gold magma firelight below!
    this.hemiLight = new THREE.HemisphereLight(0x2d4b8e, 0x9c2a0a, 0.82);
    this.scene.add(this.hemiLight);

    // 2 High-Impact Dynamic Flickering 1200°C Fissure Magma PointLights illuminating crawler, basalt cliffs & ridges
    this.magmaLights = [];
    if (!this.isLab) {
      const magmaSpecs = [
        { color: 0xff6216, baseInt: 34.0, dist: 42.0, decay: 1.40, offX: -8.5, offZ: -6.5, phase: 0.4 },
        { color: 0xff7b1f, baseInt: 30.0, dist: 40.0, decay: 1.40, offX:  9.5, offZ:  6.0, phase: 2.7 },
      ];
      for (const spec of magmaSpecs) {
        const pt = new THREE.PointLight(spec.color, spec.baseInt, spec.dist, spec.decay);
        pt.position.set(spec.offX, 1.35, 52 + spec.offZ);
        this.scene.add(pt);
        this.magmaLights.push({ light: pt, ...spec });
      }
      this.scene.fog = new THREE.FogExp2(0x160a10, 0.0052);
    }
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
      uQuality: { value: getSavedQualityTier() === 'ultra' ? 1.0 : 0.0 },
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
      extensions: { derivatives: true },
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);
  }

  _initEmbers() {
    const ambientCount = this.isLab ? 520 : 1280;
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
    const fissureCount = this.isLab ? 0 : Math.floor(ambientCount * 0.45);
    for (let i = 0; i < total; i++) {
      if (i < fissureCount) {
        // Anchor incandescent magma ember plumes directly along major glowing caldera lava rivers & rifts!
        const branch = i % 3;
        let fx, fz;
        if (branch === 0) {
          fx = -68 + Math.random() * 136;
          fz = 34.0 + Math.sin(fx * 0.055) * 14.0 + Math.cos(fx * 0.025) * 6.0 + (Math.random() - 0.5) * 4.5;
        } else if (branch === 1) {
          fx = -56 + Math.random() * 112;
          fz = -18.0 + Math.cos(fx * 0.048) * 11.0 + (Math.random() - 0.5) * 4.2;
        } else {
          // Near foreground spawn & central volcanic vents
          const ang = Math.random() * Math.PI * 2;
          const r = 6.0 + Math.random() * 24.0;
          fx = Math.cos(ang) * r;
          fz = 48.0 + Math.sin(ang) * r;
        }
        seeds[i * 4 + 0] = fx;
        seeds[i * 4 + 1] = 1.0; // > 0.5 = fissure plume ember
        seeds[i * 4 + 2] = fz;
        seeds[i * 4 + 3] = Math.random();
      } else {
        seeds[i * 4 + 0] = (Math.random() - 0.5) * span;
        seeds[i * 4 + 1] = 0.0;
        seeds[i * 4 + 2] = (Math.random() - 0.5) * span;
        seeds[i * 4 + 3] = Math.random();
      }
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
    this.qualityTier = getSavedQualityTier();
    this._maxDpr = this.qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : 1.0;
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

    // Selective HDR UnrealBloomPass tuned so blazing 1200°C blackbody magma veins & rivers glow crisply against dark basalt!
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(w * 0.5), Math.floor(h * 0.5)), 0.26, 0.34, 1.32);
    this.composer.addPass(this.bloomPass);

    // Merged Volcanic Post Pass (Volumetric Dusk Ash-Shafts + Magma Underglow + Heat-Haze + Eye-Adapted AgX + sRGB)
    this.postPass = new VolcanicPostPass(this.camera);
    this.postPass.uniforms.uResolution.value.set(rw, rh);
    this.postPass.uniforms.uIsLab.value = this.isLab ? 1.0 : 0.0;
    this.postPass.uniforms.uSunDir.value.copy(this.sunDir);
    this.postPass.uniforms.uQuality.value = this.qualityTier === 'ultra' ? 1.0 : 0.0;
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

  setQualityTier(tier) {
    this.qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    const qVal = this.qualityTier === 'ultra' ? 1.0 : 0.0;
    this._maxDpr = this.qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : 1.0;
    if (this.terrainUniforms?.uQuality) this.terrainUniforms.uQuality.value = qVal;
    if (this.postPass?.uniforms?.uQuality) this.postPass.uniforms.uQuality.value = qVal;
    this.resize(window.innerWidth, window.innerHeight);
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
      mix(0.72, 0.10, this.glacierMode),
      mix(0.20, 0.52, this.glacierMode),
      mix(0.05, 0.78, this.glacierMode)
    );
    if (this.scene.fog) {
      this.scene.fog.color.setRGB(
        mix(0.11, 0.045, this.glacierMode),
        mix(0.044, 0.125, this.glacierMode),
        mix(0.048, 0.235, this.glacierMode)
      );
    }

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

    // Keep sky, shadow frustum & flickering 1200°C fissure magma PointLights centered near focus
    if (focusPos) {
      this.emberUniforms.uFocusPos.value.copy(focusPos);
      if (!this.isLab) {
        this.sunLight.position.copy(focusPos).addScaledVector(this.sunDir, 85);
        this.sunLight.target.position.copy(focusPos);
        this.sunLight.target.updateMatrixWorld();
      }
      if (this.magmaLights && this.magmaLights.length) {
        const hotFactor = (1.0 - this.glacierMode * 0.85) * (0.85 + this.ambientHeat * 0.5 + this.eruptionPulse * 0.95);
        for (let i = 0; i < this.magmaLights.length; i++) {
          const ml = this.magmaLights[i];
          const mx = focusPos.x + ml.offX + Math.sin(this.time * 0.55 + ml.phase) * 2.2;
          const mz = focusPos.z + ml.offZ + Math.cos(this.time * 0.48 + ml.phase) * 2.2;
          const my = this.sampleTerrain(mx, mz).height + 1.25;
          ml.light.position.set(mx, my, mz);
          const flick = 0.76
            + 0.16 * Math.sin(this.time * 11.4 + ml.phase * 3.1)
            + 0.12 * Math.cos(this.time * 18.7 - ml.phase * 2.3);
          ml.light.intensity = ml.baseInt * flick * hotFactor;
          if (this.glacierMode > 0.05) {
            ml.light.color.setRGB(
              mix(1.0, 0.18, this.glacierMode),
              mix(0.38, 0.78, this.glacierMode),
              mix(0.08, 1.0, this.glacierMode)
            );
          }
        }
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
    if (this.smokeUniforms) {
      this.smokeUniforms.uTime.value = this.time;
      this.smokeUniforms.uEruption.value = this.eruptionPulse;
      this.smokeUniforms.uGlacierMode.value = this.glacierMode;
    }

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
