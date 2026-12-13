// REDLINE UNDERGROUND — Cassette No. 17 Modular C++20 Multi-Bounce GI Scene Exporter
// Generates `scene.bin` (GIB1) for `/Users/brandonvelez/Documents/GitHub/bevelez-ai/tools/gi-baker/gi_baker`:
//   1. Repeating 68m Midnight Downtown Neon Street Canyon (flanking weathered brick/glass facades,
//      emissive Electric Cyan / Hot Magenta / Sodium Amber neon billboards, ground-floor retail glow,
//      overhead alternating Sodium Amber & Electric Cyan streetlamps, concrete barriers, wet asphalt).
//   2. Repeating 28m Illuminated Steel-Ribbed Sub-Harbor Tunnel tucked cleanly underground (y=-13m),
//      alternating Cool Electric Cyan-White & Warm Sodium Amber overhead crown light strips,
//      side safety dash emitters, ceramic tiled lower walls, and arched steel I-beam ribs casting AO!
//
// Run under Apple JSC (no Node required):
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m redline-underground/bake-scene.mjs -- /tmp/redline_scene.bin
//   ./tools/gi-baker/gi_baker /tmp/redline_scene.bin ./assets/redline-underground --threads 10 --preview-ppm

import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
} from '../tools/gi-baker/scene_writer.js';

import {
  CANYON_PERIOD,
  CANYON_Y_BASE,
  CANYON_HALF_W,
  CANYON_ROAD_HALF_W,
  CANYON_WALL_H,
  TUNNEL_PERIOD,
  TUNNEL_Y_BASE,
  TUNNEL_ARCH_W,
  TUNNEL_ARCH_H,
  TUNNEL_Z_OFFSET,
  PROBE_DIMS,
  PROBE_MIN,
  PROBE_MAX,
  UV2_TUNNEL_U0,
  UV2_TUNNEL_U1,
  UV2_TUNNEL_V0,
  UV2_TUNNEL_V1,
  UV2_ROAD_U0,
  UV2_ROAD_U1,
  UV2_ROAD_V0,
  UV2_ROAD_V1,
  UV2_WALL_L_U0,
  UV2_WALL_L_U1,
  UV2_WALL_R_U0,
  UV2_WALL_R_U1,
} from './gi-constants.js';

const writer = new GISceneWriter({
  lmWidth: 512,
  lmHeight: 512,
  lmSamples: 128,
  maxBounces: 3,
  probeDims: PROBE_DIMS,
  probeSamples: 128,
  probeMin: PROBE_MIN,
  probeMax: PROBE_MAX,
  // Midnight overcast rain-lit skyline: subtle cool moonlight + deep urban night sky glow
  sunDir: [0.32, 0.78, -0.54],
  sunRadiance: [0.42, 0.62, 1.05],
  skyZenith: [0.05, 0.10, 0.24],
  skyHorizon: [0.16, 0.18, 0.34],
  skyGround: [0.03, 0.04, 0.08],
  sunAngularRadius: 0.04,
  initialCapacity: 16384,
});

function addQuad(v0, v1, v2, v3, n, uv0, uv1, uv2, uv3, albedo, emissive, flags) {
  writer.addTriangle(v0, v1, v2, n, n, n, uv0, uv1, uv2, albedo, emissive, flags);
  writer.addTriangle(v0, v2, v3, n, n, n, uv0, uv2, uv3, albedo, emissive, flags);
}

// Helper: solid axis-aligned box (all 6 faces, no lightmap receive unless specified)
function addBox(cx, cy, cz, sx, sy, sz, albedo, emissive = [0, 0, 0], flags = GI_FLAG_CAST_SHADOW) {
  const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5;
  const y0 = cy - sy * 0.5, y1 = cy + sy * 0.5;
  const z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
  const u = [0, 0];
  // +X
  addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], u, u, u, u, albedo, emissive, flags);
  // -X
  addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], u, u, u, u, albedo, emissive, flags);
  // +Y
  addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], u, u, u, u, albedo, emissive, flags);
  // -Y
  addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], u, u, u, u, albedo, emissive, flags);
  // +Z
  addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], u, u, u, u, albedo, emissive, flags);
  // -Z
  addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], u, u, u, u, albedo, emissive, flags);
}

// ============================================================================
// PART 1: REPEATING MIDNIGHT DOWNTOWN NEON STREET CANYON (3 periods: z in [-68, +136])
// Central period z in [0, 68] is rasterized into the 2D UV2 lightmap AND sampled by
// the periodic 3D L1 SH probe grid (`wrapR = RepeatWrapping`).
// ============================================================================
const ZERO = [0, 0, 0];
const ASPHALT_ALBEDO  = [0.24, 0.27, 0.32]; // wet reflective tarmac bouncing neon up onto car underbodies
const SIDEWALK_ALBEDO = [0.34, 0.36, 0.40];
const BARRIER_ALBEDO  = [0.28, 0.32, 0.38];
const BRICK_ALBEDO    = [0.40, 0.37, 0.36]; // weathered urban brick catching rich cyan/magenta/amber color bleed
const GLASS_ALBEDO    = [0.22, 0.26, 0.34];

for (let rep = -1; rep <= 1; rep++) {
  const zBase = rep * CANYON_PERIOD;
  const isCenter = rep === 0;
  const lmFlag = isCenter ? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP) : GI_FLAG_CAST_SHADOW;

  // 1A. Wet Midnight Road Surface (subdivided along Z for crisp lightmap/probe shading)
  const zSegs = 16;
  const xSegs = 6;
  for (let iz = 0; iz < zSegs; iz++) {
    const t0 = iz / zSegs;
    const t1 = (iz + 1) / zSegs;
    const za = zBase + t0 * CANYON_PERIOD;
    const zb = zBase + t1 * CANYON_PERIOD;
    const va = UV2_ROAD_V0 + t0 * (UV2_ROAD_V1 - UV2_ROAD_V0);
    const vb = UV2_ROAD_V0 + t1 * (UV2_ROAD_V1 - UV2_ROAD_V0);

    for (let ix = 0; ix < xSegs; ix++) {
      const fx0 = ix / xSegs;
      const fx1 = (ix + 1) / xSegs;
      const xa = -CANYON_ROAD_HALF_W + fx0 * (CANYON_ROAD_HALF_W * 2);
      const xb = -CANYON_ROAD_HALF_W + fx1 * (CANYON_ROAD_HALF_W * 2);
      const ua = UV2_ROAD_U0 + fx0 * (UV2_ROAD_U1 - UV2_ROAD_U0);
      const ub = UV2_ROAD_U0 + fx1 * (UV2_ROAD_U1 - UV2_ROAD_U0);

      addQuad(
        [xa, CANYON_Y_BASE, za],
        [xa, CANYON_Y_BASE, zb],
        [xb, CANYON_Y_BASE, zb],
        [xb, CANYON_Y_BASE, za],
        [0, 1, 0],
        [ua, va], [ua, vb], [ub, vb], [ub, va],
        ASPHALT_ALBEDO, ZERO, lmFlag
      );
    }

    // Outer sidewalk apron extending to skyscraper walls (x = +/-12.45 .. +/-18.5)
    for (const side of [-1, 1]) {
      const xIn  = side * CANYON_ROAD_HALF_W;
      const xOut = side * CANYON_HALF_W;
      const xa = Math.min(xIn, xOut);
      const xb = Math.max(xIn, xOut);
      addQuad(
        [xa, CANYON_Y_BASE + 0.18, za],
        [xa, CANYON_Y_BASE + 0.18, zb],
        [xb, CANYON_Y_BASE + 0.18, zb],
        [xb, CANYON_Y_BASE + 0.18, za],
        [0, 1, 0],
        [0, 0], [0, 0], [0, 0], [0, 0],
        SIDEWALK_ALBEDO, ZERO, GI_FLAG_CAST_SHADOW
      );
    }
  }

  // 1B. Concrete Road Guardrails + Subtle Cyan Safety Reflector Strip
  for (const side of [-1, 1]) {
    const bx = side * (CANYON_ROAD_HALF_W + 0.25);
    addBox(bx, CANYON_Y_BASE + 0.52, zBase + CANYON_PERIOD * 0.5, 0.55, 1.04, CANYON_PERIOD, BARRIER_ALBEDO);

    // Glowing safety rail strip along inside face of barrier
    const sx = side * (CANYON_ROAD_HALF_W - 0.04);
    const sn = [-side, 0, 0];
    const y0 = CANYON_Y_BASE + 0.56, y1 = CANYON_Y_BASE + 0.72;
    const z0 = zBase, z1 = zBase + CANYON_PERIOD;
    if (side > 0) {
      addQuad([sx, y0, z0], [sx, y1, z0], [sx, y1, z1], [sx, y0, z1], sn, [0,0],[0,0],[0,0],[0,0], [0.1,0.2,0.3], [0.45, 1.35, 2.2], GI_FLAG_DOUBLE_SIDED);
    } else {
      addQuad([sx, y0, z1], [sx, y1, z1], [sx, y1, z0], [sx, y0, z0], sn, [0,0],[0,0],[0,0],[0,0], [0.1,0.2,0.3], [0.45, 1.35, 2.2], GI_FLAG_DOUBLE_SIDED);
    }
  }

  // 1C. Flanking Weathered Brick + Architectural Glass Skyscraper Canyon Walls
  // Left wall (x = -CANYON_HALF_W, facing +X) & Right wall (x = +CANYON_HALF_W, facing -X)
  const hSegs = 6;
  for (let iz = 0; iz < zSegs; iz++) {
    const t0 = iz / zSegs;
    const t1 = (iz + 1) / zSegs;
    const za = zBase + t0 * CANYON_PERIOD;
    const zb = zBase + t1 * CANYON_PERIOD;
    const va = UV2_ROAD_V0 + t0 * (UV2_ROAD_V1 - UV2_ROAD_V0);
    const vb = UV2_ROAD_V0 + t1 * (UV2_ROAD_V1 - UV2_ROAD_V0);

    for (let ih = 0; ih < hSegs; ih++) {
      const fh0 = ih / hSegs;
      const fh1 = (ih + 1) / hSegs;
      const ya = CANYON_Y_BASE + fh0 * CANYON_WALL_H;
      const yb = CANYON_Y_BASE + fh1 * CANYON_WALL_H;
      // Lower 50% brick masonry, upper 50% dark curtain-wall glass with lit window bounce
      const wallAlb = ih < 3 ? BRICK_ALBEDO : GLASS_ALBEDO;

      // Left canyon wall (normal +X)
      const ul0 = UV2_WALL_L_U0 + fh0 * (UV2_WALL_L_U1 - UV2_WALL_L_U0);
      const ul1 = UV2_WALL_L_U0 + fh1 * (UV2_WALL_L_U1 - UV2_WALL_L_U0);
      addQuad(
        [-CANYON_HALF_W, ya, za],
        [-CANYON_HALF_W, yb, za],
        [-CANYON_HALF_W, yb, zb],
        [-CANYON_HALF_W, ya, zb],
        [1, 0, 0],
        [ul0, va], [ul1, va], [ul1, vb], [ul0, vb],
        wallAlb, ZERO, lmFlag
      );

      // Right canyon wall (normal -X)
      const ur0 = UV2_WALL_R_U0 + fh0 * (UV2_WALL_R_U1 - UV2_WALL_R_U0);
      const ur1 = UV2_WALL_R_U0 + fh1 * (UV2_WALL_R_U1 - UV2_WALL_R_U0);
      addQuad(
        [CANYON_HALF_W, ya, zb],
        [CANYON_HALF_W, yb, zb],
        [CANYON_HALF_W, yb, za],
        [CANYON_HALF_W, ya, za],
        [-1, 0, 0],
        [ur0, vb], [ur1, vb], [ur1, va], [ur0, va],
        wallAlb, ZERO, lmFlag
      );
    }
  }

  // 1D. Ground-Floor Glowing Urban Retail Storefront Bands (rich low-altitude street bounce!)
  // Left side: cool electric cyan retail strip; Right side: warm sodium-amber retail strip
  addQuad(
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 1.0, zBase + 3.0],
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 4.4, zBase + 3.0],
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 4.4, zBase + 31.0],
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 1.0, zBase + 31.0],
    [1, 0, 0], [0,0],[0,0],[0,0],[0,0],
    [0.15, 0.25, 0.35], [0.85, 5.2, 7.6], GI_FLAG_CAST_SHADOW
  );
  addQuad(
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 1.0, zBase + 37.0],
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 4.4, zBase + 37.0],
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 4.4, zBase + 65.0],
    [-CANYON_HALF_W + 0.14, CANYON_Y_BASE + 1.0, zBase + 65.0],
    [1, 0, 0], [0,0],[0,0],[0,0],[0,0],
    [0.32, 0.12, 0.22], [6.8, 1.1, 4.4], GI_FLAG_CAST_SHADOW
  );
  addQuad(
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 1.0, zBase + 31.0],
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 4.4, zBase + 31.0],
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 4.4, zBase + 3.0],
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 1.0, zBase + 3.0],
    [-1, 0, 0], [0,0],[0,0],[0,0],[0,0],
    [0.35, 0.22, 0.10], [7.2, 3.6, 0.75], GI_FLAG_CAST_SHADOW
  );
  addQuad(
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 1.0, zBase + 65.0],
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 4.4, zBase + 65.0],
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 4.4, zBase + 37.0],
    [CANYON_HALF_W - 0.14, CANYON_Y_BASE + 1.0, zBase + 37.0],
    [-1, 0, 0], [0,0],[0,0],[0,0],[0,0],
    [0.14, 0.30, 0.26], [1.1, 5.8, 6.2], GI_FLAG_CAST_SHADOW
  );

  // 1E. Hero Emissive Neon Billboards (Cyan, Hot Magenta, Sodium Amber — driving directional SH!)
  const billboards = [
    // Left wall (-X, facing +X):
    { side: -1, z0: 6.0,  z1: 22.0, y0: 5.5, y1: 16.5, emissive: [1.4, 15.5, 22.0] }, // Electric Cyan
    { side: -1, z0: 40.0, z1: 56.0, y0: 5.2, y1: 16.2, emissive: [21.5, 2.2, 12.8] }, // Hot Magenta
    // Right wall (+X, facing -X):
    { side:  1, z0: 18.0, z1: 34.0, y0: 5.5, y1: 15.8, emissive: [22.0, 10.2, 1.8] }, // Sodium Amber
    { side:  1, z0: 50.0, z1: 65.0, y0: 5.4, y1: 16.4, emissive: [1.8, 16.2, 15.5] }, // Neon Cyan-Emerald
  ];

  for (const bb of billboards) {
    const xFace = bb.side * (CANYON_HALF_W - 0.55);
    const n = [-bb.side, 0, 0];
    const za = zBase + bb.z0;
    const zb = zBase + bb.z1;
    const ya = CANYON_Y_BASE + bb.y0;
    const yb = CANYON_Y_BASE + bb.y1;
    if (bb.side < 0) {
      addQuad([xFace, ya, za], [xFace, yb, za], [xFace, yb, zb], [xFace, ya, zb], n, [0,0],[0,0],[0,0],[0,0], [0.2,0.2,0.2], bb.emissive, GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED);
    } else {
      addQuad([xFace, ya, zb], [xFace, yb, zb], [xFace, yb, za], [xFace, ya, za], n, [0,0],[0,0],[0,0],[0,0], [0.2,0.2,0.2], bb.emissive, GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED);
    }
  }

  // 1F. Overhead Alternating Sodium Amber & Electric Cyan Streetlamps (every 34m matching road.js!)
  const lamps = [
    { z: 17.0, x: -9.8, emissive: [24.0, 12.6, 2.6] }, // Warm Sodium Amber
    { z: 17.0, x:  9.8, emissive: [3.2, 17.5, 23.5] }, // Electric Cyan
    { z: 51.0, x: -9.8, emissive: [20.5, 3.0, 13.5] }, // Neon Magenta-Cyan Accent
    { z: 51.0, x:  9.8, emissive: [24.0, 12.6, 2.6] }, // Warm Sodium Amber
  ];
  for (const lp of lamps) {
    const lx = lp.x;
    const ly = CANYON_Y_BASE + 9.45;
    const lz = zBase + lp.z;
    // Downward-facing emissive luminaire plate (generous 2.6m x 2.0m softbox for noise-free 3-bounce SH!)
    addQuad(
      [lx - 1.3, ly, lz - 1.0],
      [lx + 1.3, ly, lz - 1.0],
      [lx + 1.3, ly, lz + 1.0],
      [lx - 1.3, ly, lz + 1.0],
      [0, -1, 0],
      [0,0],[0,0],[0,0],[0,0],
      [0.3, 0.3, 0.3], lp.emissive, GI_FLAG_DOUBLE_SIDED
    );
    // Dark lamp hood above so luminaire shines downward cleanly
    addBox(lx, ly + 0.25, lz, 2.8, 0.3, 2.2, [0.12, 0.14, 0.18]);
  }
}

// ============================================================================
// SOLID OPAQUE SEPARATOR SLAB BETWEEN CANYON (y=+1.0) AND SUB-HARBOR TUNNEL (y=-13.0)
// Guarantees 0% sky/canyon light leaks into the underground Sub-Harbor Tunnel!
// ============================================================================
addBox(0.0, -1.6, CANYON_PERIOD * 0.5, 64.0, 2.4, 240.0, [0.08, 0.10, 0.14]);

// ============================================================================
// PART 2: REPEATING 28m ILLUMINATED STEEL-RIBBED SUB-HARBOR TUNNEL (y = -13.0)
// Runs continuously across z in [-14, +98] (4 full 28m periods = 8 bays).
// Central period z in [14, 42] is rasterized into Chart 1 of the 2D UV2 lightmap
// AND captured cleanly by Probe Grid rows iy = 0..4!
// ============================================================================
const TUNNEL_TILE_ALBEDO     = [0.54, 0.58, 0.64]; // lower glazed ceramic tiles (strong bounce!)
const TUNNEL_CONCRETE_ALBEDO = [0.34, 0.38, 0.44]; // upper vaulted ribbed concrete
const TUNNEL_ROAD_ALBEDO     = [0.22, 0.25, 0.30]; // damp tunnel asphalt
const TUNNEL_RIB_ALBEDO      = [0.16, 0.20, 0.26]; // dark structural steel I-beam ribs

const archSegs = 16;
const bayZStart = -14.0;
const bayCount = 8; // 8 × 14m = 112m total (z in [-14, +98]), period = 28m (2 bays)
const bayLen = TUNNEL_PERIOD * 0.5; // 14.0m

// Solid dark tunnel end-caps far beyond probe range to seal out ambient sky
addBox(0, TUNNEL_Y_BASE + TUNNEL_ARCH_H * 0.5, bayZStart - 0.5, TUNNEL_ARCH_W * 2.4, TUNNEL_ARCH_H + 4, 1.0, [0.1, 0.12, 0.16]);
addBox(0, TUNNEL_Y_BASE + TUNNEL_ARCH_H * 0.5, bayZStart + bayCount * bayLen + 0.5, TUNNEL_ARCH_W * 2.4, TUNNEL_ARCH_H + 4, 1.0, [0.1, 0.12, 0.16]);

for (let b = 0; b < bayCount; b++) {
  const z0 = bayZStart + b * bayLen;
  const z1 = z0 + bayLen;
  // Bay 0 (z in [14..28]): Cool Electric Cyan-White; Bay 1 (z in [28..42]): Warm Sodium Amber
  const isAmberBay = (b & 1) === 1;
  // Center periodic lightmap window is z in [14.0, 42.0] => b === 2 (14..28) and b === 3 (28..42)
  const inCentralLM = (b === 2 || b === 3);
  const archFlags = inCentralLM
    ? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP | GI_FLAG_DOUBLE_SIDED)
    : (GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED);

  // Subdivide each 14m bay into 4 longitudinal strips for crisp rib AO & light falloff
  const subZ = 4;
  for (let sz = 0; sz < subZ; sz++) {
    const za = z0 + (sz / subZ) * bayLen;
    const zb = z0 + ((sz + 1) / subZ) * bayLen;
    const vFrac0 = ((za - TUNNEL_Z_OFFSET) / TUNNEL_PERIOD);
    const vFrac1 = ((zb - TUNNEL_Z_OFFSET) / TUNNEL_PERIOD);
    const va = UV2_TUNNEL_V0 + vFrac0 * (UV2_TUNNEL_V1 - UV2_TUNNEL_V0);
    const vb = UV2_TUNNEL_V0 + vFrac1 * (UV2_TUNNEL_V1 - UV2_TUNNEL_V0);

    // 2A. Vaulted Tunnel Shell (theta 0 = right base -> PI = left base)
    for (let a = 0; a < archSegs; a++) {
      const f0 = a / archSegs;
      const f1 = (a + 1) / archSegs;
      const th0 = f0 * Math.PI;
      const th1 = f1 * Math.PI;

      const x0 = Math.cos(th0) * TUNNEL_ARCH_W;
      const y0 = TUNNEL_Y_BASE + Math.sin(th0) * TUNNEL_ARCH_H;
      const x1 = Math.cos(th1) * TUNNEL_ARCH_W;
      const y1 = TUNNEL_Y_BASE + Math.sin(th1) * TUNNEL_ARCH_H;

      const midTh = (th0 + th1) * 0.5;
      const nx = -Math.cos(midTh);
      const ny = -Math.sin(midTh);
      const nLen = Math.hypot(nx, ny) || 1;
      const n = [nx / nLen, ny / nLen, 0];

      const ua = UV2_TUNNEL_U0 + f0 * (UV2_TUNNEL_U1 - UV2_TUNNEL_U0);
      const ub = UV2_TUNNEL_U0 + f1 * (UV2_TUNNEL_U1 - UV2_TUNNEL_U0);

      const isLowerTile = Math.min(f0, 1.0 - f1) < 0.22;
      const alb = isLowerTile ? TUNNEL_TILE_ALBEDO : TUNNEL_CONCRETE_ALBEDO;

      addQuad(
        [x0, y0, za],
        [x1, y1, za],
        [x1, y1, zb],
        [x0, y0, zb],
        n,
        [ua, va], [ub, va], [ub, vb], [ua, vb],
        alb, ZERO, archFlags
      );
    }

    // 2B. Tunnel Road Floor
    addQuad(
      [-TUNNEL_ARCH_W, TUNNEL_Y_BASE, za],
      [-TUNNEL_ARCH_W, TUNNEL_Y_BASE, zb],
      [ TUNNEL_ARCH_W, TUNNEL_Y_BASE, zb],
      [ TUNNEL_ARCH_W, TUNNEL_Y_BASE, za],
      [0, 1, 0],
      [0, 0], [0, 0], [0, 0], [0, 0],
      TUNNEL_ROAD_ALBEDO, ZERO, GI_FLAG_CAST_SHADOW
    );
  }

  // 2C. Overhead Crown Emissive Linear Strip (alternating Cool Cyan-White & Warm Sodium Amber!)
  const crownCol = isAmberBay ? [24.0, 13.2, 3.2] : [9.5, 18.5, 24.5];
  const crownY = TUNNEL_Y_BASE + TUNNEL_ARCH_H - 0.18;
  const stripZ0 = z0 + 2.2;
  const stripZ1 = z1 - 2.2;
  addQuad(
    [-1.45, crownY, stripZ0],
    [ 1.45, crownY, stripZ0],
    [ 1.45, crownY, stripZ1],
    [-1.45, crownY, stripZ1],
    [0, -1, 0],
    [0,0],[0,0],[0,0],[0,0],
    [0.5, 0.5, 0.5], crownCol, GI_FLAG_DOUBLE_SIDED
  );

  // 2D. Lower Side Wall Safety Light Dashes (amber/cyan rim bounce directly onto car doors!)
  const sideDashCol = isAmberBay ? [2.8, 12.5, 16.5] : [16.5, 7.8, 1.6];
  const dashY0 = TUNNEL_Y_BASE + 2.6;
  const dashY1 = TUNNEL_Y_BASE + 3.45;
  const dashZ0 = z0 + 4.0;
  const dashZ1 = z1 - 4.0;
  const dashX = TUNNEL_ARCH_W * Math.cos(0.11 * Math.PI) - 0.18;
  // Right wall dash (facing -X)
  addQuad(
    [dashX, dashY0, dashZ1], [dashX, dashY1, dashZ1], [dashX, dashY1, dashZ0], [dashX, dashY0, dashZ0],
    [-1, 0, 0], [0,0],[0,0],[0,0],[0,0], [0.4,0.4,0.4], sideDashCol, GI_FLAG_DOUBLE_SIDED
  );
  // Left wall dash (facing +X)
  addQuad(
    [-dashX, dashY0, dashZ0], [-dashX, dashY1, dashZ0], [-dashX, dashY1, dashZ1], [-dashX, dashY0, dashZ1],
    [1, 0, 0], [0,0],[0,0],[0,0],[0,0], [0.4,0.4,0.4], sideDashCol, GI_FLAG_DOUBLE_SIDED
  );

  // 2E. Continuous Structural Arched Steel I-Beam Rib at bay seam (smooth contact AO!)
  const ribZ = z0;
  const ribHalfT = 0.36;
  const ribDepth = 0.56;
  for (let a = 0; a < archSegs; a++) {
    const th0 = (a / archSegs) * Math.PI;
    const th1 = ((a + 1) / archSegs) * Math.PI;
    const ox0 = Math.cos(th0) * (TUNNEL_ARCH_W - 0.04);
    const oy0 = TUNNEL_Y_BASE + Math.sin(th0) * (TUNNEL_ARCH_H - 0.04);
    const ox1 = Math.cos(th1) * (TUNNEL_ARCH_W - 0.04);
    const oy1 = TUNNEL_Y_BASE + Math.sin(th1) * (TUNNEL_ARCH_H - 0.04);

    const ix0 = Math.cos(th0) * (TUNNEL_ARCH_W - ribDepth);
    const iy0 = TUNNEL_Y_BASE + Math.sin(th0) * (TUNNEL_ARCH_H - ribDepth);
    const ix1 = Math.cos(th1) * (TUNNEL_ARCH_W - ribDepth);
    const iy1 = TUNNEL_Y_BASE + Math.sin(th1) * (TUNNEL_ARCH_H - ribDepth);

    const midTh = (th0 + th1) * 0.5;
    const nIn = [-Math.cos(midTh), -Math.sin(midTh), 0];
    // Inner face of continuous arch rib
    addQuad(
      [ix0, iy0, ribZ - ribHalfT], [ix1, iy1, ribZ - ribHalfT],
      [ix1, iy1, ribZ + ribHalfT], [ix0, iy0, ribZ + ribHalfT],
      nIn, [0,0],[0,0],[0,0],[0,0], TUNNEL_RIB_ALBEDO, ZERO, GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED
    );
    // Front (-Z) and back (+Z) web flanges of arch rib
    addQuad(
      [ox0, oy0, ribZ - ribHalfT], [ox1, oy1, ribZ - ribHalfT],
      [ix1, iy1, ribZ - ribHalfT], [ix0, iy0, ribZ - ribHalfT],
      [0, 0, -1], [0,0],[0,0],[0,0],[0,0], TUNNEL_RIB_ALBEDO, ZERO, GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED
    );
    addQuad(
      [ix0, iy0, ribZ + ribHalfT], [ix1, iy1, ribZ + ribHalfT],
      [ox1, oy1, ribZ + ribHalfT], [ox0, oy0, ribZ + ribHalfT],
      [0, 0, 1], [0,0],[0,0],[0,0],[0,0], TUNNEL_RIB_ALBEDO, ZERO, GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED
    );
  }
}

const bytes = writer.toUint8Array();
const outPath = (typeof arguments !== 'undefined' && arguments[0])
  ? arguments[0]
  : '/tmp/redline_scene.bin';

if (typeof writeFile === 'function') {
  writeFile(outPath, bytes);
  print(`[Redline GI Bake] Wrote ${outPath}: ${writer.triCount} tris, ${bytes.byteLength} bytes, probes ${PROBE_DIMS.join('x')}`);
} else if (typeof process !== 'undefined' && process.versions?.node) {
  const fs = await import('node:fs');
  const target = process.argv[2] || outPath;
  fs.writeFileSync(target, bytes);
  console.log(`[Redline GI Bake] Wrote ${target}: ${writer.triCount} tris, ${bytes.byteLength} bytes`);
}
