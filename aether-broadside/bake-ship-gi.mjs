// AETHER BROADSIDE (1889) — Cassette No. 08
// Offline Local Ship-Space C++20 Multi-Bounce GI Scene Exporter for H.M.A.S. Flying Dutchman
// Zero-Dependency ESM script executed via Apple JavaScriptCore (`jsc -m`):
//
// Usage:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m aether-broadside/bake-ship-gi.mjs
//   ./tools/gi-baker/gi_baker /tmp/aether_ship_gi.bin ./assets/aether-broadside --threads 10 --spp 144 --probe-spp 160 --bounces 3

import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
} from '../tools/gi-baker/scene_writer.js';

const OUT_BIN = '/tmp/aether_ship_gi.bin';

// ============================================================================
// SHARED SHIP-SPACE GI PARAMETERS (Must match ships.js / atmosphere.js 1:1)
// ============================================================================
export const SHIP_GI_CONFIG = Object.freeze({
  lmWidth: 512,
  lmHeight: 512,
  lmSamples: 144,
  maxBounces: 3,
  probeDims: [16, 10, 24],
  probeSamples: 160,
  probeMin: [-7.6, -4.0, -16.0],
  probeMax: [7.6, 22.0, 16.0],
  // Top-down orthographic deck irradiance atlas chart bounds (Chart 1)
  deckUvBounds: {
    minX: -4.2,
    maxX: 4.2,
    minZ: -13.2,
    maxZ: 13.2,
    uMin: 0.04,
    uSpan: 0.44,
    vMin: 0.04,
    vSpan: 0.92,
  },
  // Matches atmosphere.js sunDir = normalize(-190, 56, -240)
  sunDir: [-0.59148, 0.17433, -0.74713],
  sunRadiance: [6.4, 3.35, 1.42],
  skyZenith: [0.16, 0.28, 0.56],
  skyHorizon: [1.18, 0.66, 0.34],
  skyGround: [0.14, 0.24, 0.36],
  sunAngularRadius: 0.032,
});

// Linear physical diffuse reflectance & HDR emissives
const ALBEDO = {
  mahogany:     [0.24, 0.10, 0.055],
  mahoganyDark: [0.14, 0.06, 0.035],
  oakDeck:      [0.44, 0.30, 0.17],
  brass:        [0.72, 0.50, 0.16],
  brassBright:  [0.84, 0.62, 0.22],
  bronze:       [0.48, 0.33, 0.12],
  iron:         [0.18, 0.21, 0.25],
  sailCanvas:   [0.84, 0.78, 0.66],
};

const EMISSIVE = {
  boilerCore:     [2.2, 20.5, 14.5], // Vivid 15.5-bar Scotch emerald core
  boilerGrate:    [1.6, 15.0, 10.8], // Radiant upward emerald glow inside open grating bay
  sponsonLift:    [1.6, 14.0, 10.2], // Twin ventral emerald levitation rings
  kortPropulsor:  [2.0, 18.0, 13.2], // Stern Kort propulsor aether chamber & wake
  sternLantern:   [16.0, 9.4, 2.8],  // Warm golden-amber Admiralty stern lantern & gallery
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function deckUV2(x, z) {
  const b = SHIP_GI_CONFIG.deckUvBounds;
  const tx = clamp((x - b.minX) / (b.maxX - b.minX), 0, 1);
  const tz = clamp((z - b.minZ) / (b.maxZ - b.minZ), 0, 1);
  return [b.uMin + tx * b.uSpan, b.vMin + tz * b.vSpan];
}

function sideHullUV2(isStarboard, y, z) {
  const tz = clamp((z + 13.2) / 26.4, 0, 1);
  const ty = clamp((y + 4.0) / 8.0, 0, 1);
  const u = 0.54 + tz * 0.42;
  const v = (isStarboard ? 0.54 : 0.04) + ty * 0.42;
  return [u, v];
}

// 4x4 column-major matrix builders
function mat4Identity() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

function mat4TRS(tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const cx = Math.cos(rx), sinx = Math.sin(rx);
  const cy = Math.cos(ry), siny = Math.sin(ry);
  const cz = Math.cos(rz), sinz = Math.sin(rz);

  // XYZ Euler order matching Three.js default Object3D.rotation
  const a = cy * cz;
  const b = -cy * sinz;
  const c = siny;

  const d = sinx * siny * cz + cx * sinz;
  const e = -sinx * siny * sinz + cx * cz;
  const f = -sinx * cy;

  const g = -cx * siny * cz + sinx * sinz;
  const h = cx * siny * sinz + sinx * cz;
  const i = cx * cy;

  return new Float32Array([
    a * sx, d * sx, g * sx, 0,
    b * sy, e * sy, h * sy, 0,
    c * sz, f * sz, i * sz, 0,
    tx,     ty,     tz,     1,
  ]);
}

// ============================================================================
// PROCEDURAL GEOMETRY GENERATORS (1:1 with aether-broadside/ships.js)
// ============================================================================

function addBox(writer, cx, cy, cz, sx, sy, sz, {
  albedo = ALBEDO.oakDeck,
  emissive = [0, 0, 0],
  flags = GI_FLAG_CAST_SHADOW,
  topDeckUv = false,
  topDeckZMin = -Infinity,
  topDeckZMax = Infinity,
  rx = 0, ry = 0, rz = 0,
} = {}) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const faces = [
    // +Y top
    { n: [0, 1, 0], verts: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]], isTop: true },
    // -Y bottom
    { n: [0, -1, 0], verts: [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]], isTop: false },
    // +X right
    { n: [1, 0, 0], verts: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]], isTop: false },
    // -X left
    { n: [-1, 0, 0], verts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]], isTop: false },
    // +Z aft
    { n: [0, 0, 1], verts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]], isTop: false },
    // -Z fore
    { n: [0, 0, -1], verts: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]], isTop: false },
  ];

  const m = mat4TRS(cx, cy, cz, rx, ry, rz, 1, 1, 1);
  const tx = (p) => [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
  const tn = (n) => {
    const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
    const y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
    const z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };

  for (const f of faces) {
    const nW = tn(f.n);
    if (f.isTop && topDeckUv && rx === 0 && ry === 0 && rz === 0) {
      // Subdivide top face cleanly so partially covered quarterdeck avoids UV2 overlap!
      const nx = Math.max(2, Math.round(sx * 1.5));
      const nz = Math.max(2, Math.round(sz * 1.5));
      for (let iz = 0; iz < nz; iz++) {
        const z0 = cz - hz + (iz / nz) * sz;
        const z1 = cz - hz + ((iz + 1) / nz) * sz;
        const zMid = (z0 + z1) * 0.5;
        const inExposed = zMid >= topDeckZMin && zMid <= topDeckZMax;
        const faceFlags = inExposed
          ? (flags | GI_FLAG_RECEIVE_LIGHTMAP)
          : (flags & ~GI_FLAG_RECEIVE_LIGHTMAP);
        for (let ix = 0; ix < nx; ix++) {
          const x0 = cx - hx + (ix / nx) * sx;
          const x1 = cx - hx + ((ix + 1) / nx) * sx;
          const y = cy + hy;
          const p0 = [x0, y, z0], p1 = [x0, y, z1], p2 = [x1, y, z1], p3 = [x1, y, z0];
          const u0 = inExposed ? deckUV2(x0, z0) : [0, 0];
          const u1 = inExposed ? deckUV2(x0, z1) : [0, 0];
          const u2 = inExposed ? deckUV2(x1, z1) : [0, 0];
          const u3 = inExposed ? deckUV2(x1, z0) : [0, 0];
          writer.addTriangle(p0, p1, p2, nW, nW, nW, u0, u1, u2, albedo, emissive, faceFlags);
          writer.addTriangle(p0, p2, p3, nW, nW, nW, u0, u2, u3, albedo, emissive, faceFlags);
        }
      }
      continue;
    }

    const v0 = tx(f.verts[0]), v1 = tx(f.verts[1]), v2 = tx(f.verts[2]), v3 = tx(f.verts[3]);
    const nonLmFlags = flags & ~GI_FLAG_RECEIVE_LIGHTMAP;
    writer.addTriangle(v0, v1, v2, nW, nW, nW, [0, 0], [0, 0], [0, 0], albedo, emissive, nonLmFlags);
    writer.addTriangle(v0, v2, v3, nW, nW, nW, [0, 0], [0, 0], [0, 0], albedo, emissive, nonLmFlags);
  }
}

function addCylinder(writer, cx, cy, cz, rTop, rBot, height, radialSegs, {
  albedo = ALBEDO.brass,
  emissive = [0, 0, 0],
  flags = GI_FLAG_CAST_SHADOW,
  openEnded = false,
  rx = 0, ry = 0, rz = 0,
} = {}) {
  const m = mat4TRS(cx, cy, cz, rx, ry, rz, 1, 1, 1);
  const tx = (p) => [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
  const tn = (n) => {
    const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
    const y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
    const z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };

  const hh = height * 0.5;
  const slope = (rBot - rTop) / Math.max(1e-4, height);
  const nonLm = flags & ~GI_FLAG_RECEIVE_LIGHTMAP;
  const zUv = [0, 0];

  for (let i = 0; i < radialSegs; i++) {
    const a0 = (i / radialSegs) * Math.PI * 2;
    const a1 = ((i + 1) / radialSegs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const b0 = tx([c0 * rBot, -hh, s0 * rBot]);
    const b1 = tx([c1 * rBot, -hh, s1 * rBot]);
    const t0 = tx([c0 * rTop, hh, s0 * rTop]);
    const t1 = tx([c1 * rTop, hh, s1 * rTop]);

    const n0 = tn([c0, slope, s0]);
    const n1 = tn([c1, slope, s1]);

    writer.addTriangle(b0, t0, t1, n0, n0, n1, zUv, zUv, zUv, albedo, emissive, nonLm);
    writer.addTriangle(b0, t1, b1, n0, n1, n1, zUv, zUv, zUv, albedo, emissive, nonLm);

    if (!openEnded) {
      if (rTop > 1e-4) {
        const tc = tx([0, hh, 0]);
        const nt = tn([0, 1, 0]);
        writer.addTriangle(tc, t1, t0, nt, nt, nt, zUv, zUv, zUv, albedo, emissive, nonLm);
      }
      if (rBot > 1e-4) {
        const bc = tx([0, -hh, 0]);
        const nb = tn([0, -1, 0]);
        writer.addTriangle(bc, b0, b1, nb, nb, nb, zUv, zUv, zUv, albedo, emissive, nonLm);
      }
    }
  }
}

function addTorus(writer, cx, cy, cz, majorR, minorR, radialSegs, tubularSegs, {
  albedo = ALBEDO.brass,
  emissive = [0, 0, 0],
  flags = GI_FLAG_CAST_SHADOW,
  rx = 0, ry = 0, rz = 0,
} = {}) {
  const m = mat4TRS(cx, cy, cz, rx, ry, rz, 1, 1, 1);
  const tx = (p) => [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
  const tn = (n) => {
    const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
    const y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
    const z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };

  const nonLm = flags & ~GI_FLAG_RECEIVE_LIGHTMAP;
  const zUv = [0, 0];

  const pt = (u, v) => {
    const cu = Math.cos(u), su = Math.sin(u);
    const cv = Math.cos(v), sv = Math.sin(v);
    const r = majorR + minorR * cv;
    return {
      p: tx([r * cu, r * su, minorR * sv]),
      n: tn([cv * cu, cv * su, sv]),
    };
  };

  for (let j = 0; j < radialSegs; j++) {
    const v0 = (j / radialSegs) * Math.PI * 2;
    const v1 = ((j + 1) / radialSegs) * Math.PI * 2;
    for (let i = 0; i < tubularSegs; i++) {
      const u0 = (i / tubularSegs) * Math.PI * 2;
      const u1 = ((i + 1) / tubularSegs) * Math.PI * 2;
      const a = pt(u0, v0), b = pt(u1, v0), c = pt(u1, v1), d = pt(u0, v1);
      writer.addTriangle(a.p, b.p, c.p, a.n, b.n, c.n, zUv, zUv, zUv, albedo, emissive, nonLm);
      writer.addTriangle(a.p, c.p, d.p, a.n, c.n, d.n, zUv, zUv, zUv, albedo, emissive, nonLm);
    }
  }
}

function addLoftedHullWithOpenBoilerDeck(writer) {
  const length = 25.6;
  const beam = 7.3;
  const depth = 4.8;
  const sheerBow = 1.45;
  const sheerStern = 2.25;
  const tumblehome = 0.15;

  const stations = 24;
  const profilePts = 11;
  const ringPts = [];

  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const z = -length * 0.5 + u * length;

    let halfW;
    if (u < 0.35) {
      const t = u / 0.35;
      halfW = (beam * 0.5) * Math.pow(Math.sin(t * Math.PI * 0.5), 0.78);
    } else if (u <= 0.72) {
      halfW = beam * 0.5;
    } else {
      const t = (u - 0.72) / 0.28;
      halfW = (beam * 0.5) * (1.0 - 0.36 * t * t);
    }
    halfW = Math.max(0.06, halfW);

    const midDip = Math.pow((u - 0.44) * 2.0, 2);
    const sheerY = 1.2 + (u < 0.44 ? sheerBow * midDip * 0.55 : sheerStern * midDip * 0.65);

    let keelY = -depth * 0.68;
    if (u < 0.16) {
      const t = 1 - u / 0.16;
      keelY += depth * 0.42 * t * t;
    } else if (u > 0.84) {
      const t = (u - 0.84) / 0.16;
      keelY += depth * 0.28 * t * t;
    }

    const row = [];
    for (let j = 0; j < profilePts; j++) {
      const s = (j / (profilePts - 1)) * 2 - 1;
      const absS = Math.abs(s);
      const sign = s < 0 ? -1 : (s > 0 ? 1 : 0);
      let x = 0, y = keelY;
      if (absS >= 0.001 && absS <= 0.5) {
        const bt = absS / 0.5;
        x = sign * halfW * Math.pow(bt, 0.62);
        y = lerp(keelY, 0.15, bt * bt);
      } else if (absS > 0.5) {
        const tt = (absS - 0.5) / 0.5;
        const widthFactor = 1.0 - tumblehome * tt * tt * (1 - 0.5 * Math.pow(1 - u, 3));
        x = sign * halfW * widthFactor;
        y = lerp(0.15, sheerY, tt);
      }
      row.push([x, y, z]);
    }
    ringPts.push(row);
  }

  // Hull outer planks (double-sided mahogany with side Chart 2 & 3 UVs)
  const hullFlags = GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP | GI_FLAG_DOUBLE_SIDED;
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < profilePts - 1; j++) {
      const a = ringPts[i][j];
      const b = ringPts[i + 1][j];
      const c = ringPts[i + 1][j + 1];
      const d = ringPts[i][j + 1];
      const isStbd = (j >= Math.floor(profilePts / 2));
      const ua = sideHullUV2(isStbd, a[1], a[2]);
      const ub = sideHullUV2(isStbd, b[1], b[2]);
      const uc = sideHullUV2(isStbd, c[1], c[2]);
      const ud = sideHullUV2(isStbd, d[1], d[2]);
      const zn = [0, 0, 0];
      writer.addTriangle(a, d, c, zn, zn, zn, ua, ud, uc, ALBEDO.mahogany, [0, 0, 0], hullFlags);
      writer.addTriangle(a, c, b, zn, zn, zn, ua, uc, ub, ALBEDO.mahogany, [0, 0, 0], hullFlags);
    }
  }

  // Stern transom cap
  const sternRow = ringPts[stations];
  const sternMid = [0, (sternRow[0][1] + sternRow[5][1]) * 0.5, sternRow[0][2]];
  for (let j = 0; j < profilePts - 1; j++) {
    writer.addTriangle(sternMid, sternRow[j], sternRow[j + 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0], [0, 0], [0, 0], ALBEDO.mahogany, [0, 0, 0], GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED);
  }

  // Main Oak Gun Deck (subdivided across beam, with OPEN AMIDSHIPS BOILER BAY APERTURE
  // x in [-1.62, +1.62], z in [-3.1, +2.1] so the emerald Scotch boiler shines directly onto deck & rigging!)
  const beamSegs = 8;
  for (let i = 0; i < stations; i++) {
    const pL0 = ringPts[i][0], pR0 = ringPts[i][profilePts - 1];
    const pL1 = ringPts[i + 1][0], pR1 = ringPts[i + 1][profilePts - 1];
    const zMid = (pL0[2] + pL1[2]) * 0.5;
    // Only main exposed waist receives Chart 1 deck lightmap (forecastle/quarterdeck own their own z ranges!)
    const exposedMainDeck = zMid >= -7.15 && zMid <= 5.7;

    for (let bx = 0; bx < beamSegs; bx++) {
      const f0 = bx / beamSegs;
      const f1 = (bx + 1) / beamSegs;
      const q00 = [lerp(pL0[0], pR0[0], f0), lerp(pL0[1], pR0[1], f0), pL0[2]];
      const q10 = [lerp(pL0[0], pR0[0], f1), lerp(pL0[1], pR0[1], f1), pL0[2]];
      const q01 = [lerp(pL1[0], pR1[0], f0), lerp(pL1[1], pR1[1], f0), pL1[2]];
      const q11 = [lerp(pL1[0], pR1[0], f1), lerp(pL1[1], pR1[1], f1), pL1[2]];

      const xMid = (q00[0] + q10[0] + q01[0] + q11[0]) * 0.25;
      // Leave open boiler bay aperture beneath the open brass deck grating!
      if (Math.abs(xMid) < 1.55 && zMid > -3.05 && zMid < 2.05) {
        continue;
      }

      const dFlags = exposedMainDeck
        ? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP | GI_FLAG_DOUBLE_SIDED)
        : (GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED);
      const nUp = [0, 1, 0];
      const u00 = exposedMainDeck ? deckUV2(q00[0], q00[2]) : [0, 0];
      const u10 = exposedMainDeck ? deckUV2(q10[0], q10[2]) : [0, 0];
      const u01 = exposedMainDeck ? deckUV2(q01[0], q01[2]) : [0, 0];
      const u11 = exposedMainDeck ? deckUV2(q11[0], q11[2]) : [0, 0];

      writer.addTriangle(q00, q01, q11, nUp, nUp, nUp, u00, u01, u11, ALBEDO.oakDeck, [0, 0, 0], dFlags);
      writer.addTriangle(q00, q11, q10, nUp, nUp, nUp, u00, u11, u10, ALBEDO.oakDeck, [0, 0, 0], dFlags);
    }
  }
}

function addSquareSail(writer, cx, cy, cz, width, height, camber) {
  const segX = 8, segY = 5;
  const pts = [];
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const footTapering = 1.0 - 0.06 * v;
    const arch = Math.sin(v * Math.PI);
    const row = [];
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = cx + (u - 0.5) * width * footTapering;
      const footLift = v > 0.7 ? Math.sin(u * Math.PI) * 0.22 * ((v - 0.7) / 0.3) : 0;
      const y = cy - v * height + footLift;
      const z = cz - camber * Math.sin(u * Math.PI) * (0.28 + 0.72 * arch);
      row.push([x, y, z]);
    }
    pts.push(row);
  }
  const sailFlags = GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED | GI_FLAG_TRANSMISSIVE;
  const zn = [0, 0, 0];
  const zUv = [0, 0];
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = pts[iy][ix], b = pts[iy][ix + 1], c = pts[iy + 1][ix + 1], d = pts[iy + 1][ix];
      writer.addTriangle(a, d, c, zn, zn, zn, zUv, zUv, zUv, ALBEDO.sailCanvas, [0, 0, 0], sailFlags);
      writer.addTriangle(a, c, b, zn, zn, zn, zUv, zUv, zUv, ALBEDO.sailCanvas, [0, 0, 0], sailFlags);
    }
  }
}

// ============================================================================
// BUILD COMPLETE H.M.A.S. FLYING DUTCHMAN SHIP-SPACE SCENE & EXPORT GIB1
// ============================================================================
const cfg = SHIP_GI_CONFIG;
const writer = new GISceneWriter({
  lmWidth: cfg.lmWidth,
  lmHeight: cfg.lmHeight,
  lmSamples: cfg.lmSamples,
  maxBounces: cfg.maxBounces,
  probeDims: cfg.probeDims,
  probeSamples: cfg.probeSamples,
  probeMin: cfg.probeMin,
  probeMax: cfg.probeMax,
  sunDir: cfg.sunDir,
  sunRadiance: cfg.sunRadiance,
  skyZenith: cfg.skyZenith,
  skyHorizon: cfg.skyHorizon,
  skyGround: cfg.skyGround,
  sunAngularRadius: cfg.sunAngularRadius,
  initialCapacity: 12000,
});

// 1. Sculpted Hull & Main Oak Gun Deck (with open amidships boiler bay)
addLoftedHullWithOpenBoilerDeck(writer);

// Keel & Brass Rub-Strakes
addBox(writer, 0, -3.35, 0.2, 0.46, 0.7, 23.2, { albedo: ALBEDO.mahoganyDark });
addBox(writer, -3.58, 0.55, 0.2, 0.18, 0.22, 22.8, { albedo: ALBEDO.brass });
addBox(writer, 3.58, 0.55, 0.2, 0.18, 0.22, 22.8, { albedo: ALBEDO.brass });

// Raised Forecastle Deck (top mapped cleanly to Chart 1 UV2)
addBox(writer, 0, 1.95, -9.6, 5.1, 0.95, 4.9, {
  albedo: ALBEDO.oakDeck,
  topDeckUv: true,
  topDeckZMin: -12.1,
  topDeckZMax: -7.1,
});

// Raised Quarterdeck (forward exposed top z in [5.7, 9.2] mapped to Chart 1 UV2)
addBox(writer, 0, 2.25, 9.1, 5.8, 1.35, 6.8, {
  albedo: ALBEDO.oakDeck,
  topDeckUv: true,
  topDeckZMin: 5.65,
  topDeckZMax: 9.2,
});

// Wheelhouse / Poop Deck Stern Castle (top z in [9.2, 12.6] mapped to Chart 1 UV2)
addBox(writer, 0, 3.25, 10.9, 4.9, 1.05, 3.4, {
  albedo: ALBEDO.mahogany,
  topDeckUv: true,
  topDeckZMin: 9.2,
  topDeckZMax: 12.65,
});

// Brass Helm Stand & Wheel on Quarterdeck
addBox(writer, 0, 3.3, 6.6, 0.45, 0.95, 0.45, { albedo: ALBEDO.mahoganyDark });
addTorus(writer, 0, 3.65, 6.32, 0.62, 0.08, 6, 12, { albedo: ALBEDO.brass });

// Amidships Open Brass Deck Grating over Scotch Boiler
addBox(writer, -1.6, 1.42, -0.5, 0.26, 0.18, 5.2, { albedo: ALBEDO.brass });
addBox(writer, 1.6, 1.42, -0.5, 0.26, 0.18, 5.2, { albedo: ALBEDO.brass });
for (let k = -4; k <= 4; k++) {
  addBox(writer, 0, 1.42, -0.5 + k * 0.55, 3.1, 0.1, 0.14, { albedo: ALBEDO.bronze });
}

// Bowsprit & Brass Figurehead
addCylinder(writer, 0, 2.85, -15.3, 0.11, 0.28, 7.6, 8, {
  albedo: ALBEDO.mahoganyDark,
  rx: -Math.PI * 0.5 + 0.31,
});
addTorus(writer, 0, 1.75, -13.1, 0.55, 0.16, 6, 10, {
  albedo: ALBEDO.brassBright,
  ry: Math.PI * 0.5,
});

// Warm Golden Stern Gallery Windows & Great Admiralty Lantern (Emissive!)
addBox(writer, 0, 3.78, 12.68, 4.6, 0.24, 0.28, { albedo: ALBEDO.brass });
for (const wx of [-1.5, -0.5, 0.5, 1.5]) {
  addBox(writer, wx, 3.18, 12.72, 0.62, 0.74, 0.16, {
    albedo: [1.0, 0.85, 0.55],
    emissive: EMISSIVE.sternLantern,
    flags: GI_FLAG_DOUBLE_SIDED,
  });
}
addCylinder(writer, 0, 4.55, 13.05, 0.42, 0.36, 0.92, 8, {
  albedo: [1.0, 0.88, 0.6],
  emissive: [20.0, 11.8, 3.4],
  flags: GI_FLAG_DOUBLE_SIDED,
});

// 2. SUBSYSTEM: 15.5-BAR SCOTCH MARINE AETHER-BOILER & TWIN BRASS SMOKESTACKS
// Lower boiler drum shell
addCylinder(writer, 0, -0.55, -0.5, 1.58, 1.58, 5.2, 14, {
  albedo: ALBEDO.iron,
  rx: Math.PI * 0.5,
});
for (const bz of [-2.5, -1.1, 0.3, 1.7]) {
  addTorus(writer, 0, -0.45, bz, 1.66, 0.09, 6, 14, { albedo: ALBEDO.brass });
}
// Glowing Emerald Aether-Core Reaction Chamber + Upward Grating Plasma Emitter
addCylinder(writer, 0, 0.18, -0.5, 1.18, 1.18, 4.4, 12, {
  albedo: [0.22, 0.85, 0.66],
  emissive: EMISSIVE.boilerCore,
  flags: GI_FLAG_DOUBLE_SIDED,
  rx: Math.PI * 0.5,
});
// Radiant emerald boiler aperture & rising aether-steam glow above the brass grating
// (no GI_FLAG_CAST_SHADOW so it casts zero shadow while bathing surrounding oak planks,
// brass cannon carriages, smokestacks, wheelhouse bulkhead & lower sails in genuine emerald GI!)
addBox(writer, 0, 1.16, -0.5, 2.75, 0.12, 4.5, {
  albedo: [0.22, 0.85, 0.66],
  emissive: EMISSIVE.boilerGrate,
  flags: GI_FLAG_DOUBLE_SIDED,
});
addCylinder(writer, 0, 1.68, -0.5, 1.05, 1.32, 0.72, 12, {
  albedo: [0.22, 0.85, 0.66],
  emissive: [1.2, 11.5, 8.2],
  flags: GI_FLAG_DOUBLE_SIDED,
});
// Steam collector dome & transverse/aft pipes
addCylinder(writer, 0, 1.05, -0.5, 0.56, 0.62, 3.4, 10, { albedo: ALBEDO.brass, rx: Math.PI * 0.5 });
addCylinder(writer, 0, 0.35, 0.4, 0.22, 0.22, 8.8, 8, { albedo: ALBEDO.bronze, rz: Math.PI * 0.5 });
addCylinder(writer, 0, -0.65, 6.4, 0.20, 0.20, 12.2, 8, { albedo: ALBEDO.bronze, rx: Math.PI * 0.5 });
// Twin raked brass smokestacks
for (const sz of [-1.85, 0.85]) {
  addCylinder(writer, 0, 4.4, sz, 0.46, 0.58, 6.8, 12, { albedo: ALBEDO.brass, rx: 0.11 });
  addTorus(writer, 0, 7.75, sz + 0.36, 0.50, 0.10, 6, 12, { albedo: ALBEDO.iron, rx: Math.PI * 0.5 + 0.11 });
}

// 3. SUBSYSTEM: TWIN SIDEWHEEL LEVITATION SPONSONS & EMERALD LIFT RINGS
for (const s of [-1, 1]) {
  const sx = s * 4.75;
  addBox(writer, s * 3.85, 0.25, 0.4, 1.9, 0.34, 4.8, { albedo: ALBEDO.iron });
  addBox(writer, sx, 1.25, 0.4, 1.45, 2.1, 4.4, { albedo: ALBEDO.mahogany });
  addTorus(writer, sx - 0.36, -0.05, 0.4, 1.95, 0.14, 6, 14, { albedo: ALBEDO.brass, ry: Math.PI * 0.5 });
  addTorus(writer, sx + 0.36, -0.05, 0.4, 1.95, 0.14, 6, 14, { albedo: ALBEDO.brass, ry: Math.PI * 0.5 });
  // Ventral Glowing Emerald Aether-Lift Rings (bounces emerald onto hull flanks & underside!)
  addTorus(writer, sx, -2.05, 0.4, 2.15, 0.22, 8, 18, {
    albedo: [0.22, 0.85, 0.66],
    emissive: EMISSIVE.sponsonLift,
    flags: GI_FLAG_DOUBLE_SIDED,
    rx: Math.PI * 0.5,
  });
}

// 4. SUBSYSTEM: 6 PORT + 6 STARBOARD BRASS BROADSIDE CANNONS
for (const gz of [-6.0, -4.0, -2.0, 0.0, 2.0, 4.0]) {
  for (const s of [-1, 1]) {
    const baseX = s * 3.32;
    addBox(writer, baseX - s * 0.22, 0.81, gz, 0.95, 0.42, 0.68, { albedo: ALBEDO.mahoganyDark });
    addCylinder(writer, baseX + s * 0.62, 1.0, gz, 0.13, 0.21, 1.95, 8, {
      albedo: ALBEDO.brass,
      rz: -s * Math.PI * 0.5,
    });
  }
}

// 5. SUBSYSTEM: 3 SQUARE-RIGGED MASTS & TRANSMISSIVE CANVAS SAILS
const mastDefs = [
  {
    z: -7.5, baseY: 2.1, height: 15.8,
    yards: [
      { y: 7.4, width: 8.6, sailH: 4.3, camber: 1.05 },
      { y: 12.6, width: 6.8, sailH: 3.7, camber: 0.88 },
    ],
  },
  {
    z: -0.3, baseY: 1.4, height: 19.6,
    yards: [
      { y: 7.8, width: 10.4, sailH: 4.9, camber: 1.25 },
      { y: 13.4, width: 8.4, sailH: 4.2, camber: 1.02 },
      { y: 18.0, width: 6.1, sailH: 3.2, camber: 0.76 },
    ],
  },
  {
    z: 7.2, baseY: 2.6, height: 14.6,
    yards: [
      { y: 8.2, width: 7.4, sailH: 3.9, camber: 0.92 },
      { y: 12.9, width: 5.6, sailH: 3.1, camber: 0.72 },
    ],
  },
];

for (const m of mastDefs) {
  addCylinder(writer, 0, m.baseY + m.height * 0.5, m.z, 0.14, 0.34, m.height, 8, { albedo: ALBEDO.mahoganyDark });
  addCylinder(writer, 0, m.baseY + m.height * 0.56, m.z, 0.95, 0.72, 0.32, 10, { albedo: ALBEDO.mahogany });
  for (const yd of m.yards) {
    addCylinder(writer, 0, yd.y, m.z - 0.24, 0.08, 0.13, yd.width * 1.08, 6, {
      albedo: ALBEDO.mahoganyDark,
      rz: Math.PI * 0.5,
    });
    addSquareSail(writer, 0, yd.y, m.z - 0.24, yd.width, yd.sailH, yd.camber);
  }
}

// 6. SUBSYSTEM: STERN SHROUDED KORT PROPULSOR & EMERALD EXHAUST CHAMBER
{
  const pz = 13.05;
  const py = -1.25;
  // Riveted brass Kort nozzle shroud + lips
  addCylinder(writer, 0, py, pz, 1.58, 1.48, 1.95, 16, {
    albedo: ALBEDO.brass,
    openEnded: true,
    flags: GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED,
    rx: Math.PI * 0.5,
  });
  addTorus(writer, 0, py, pz - 0.95, 1.56, 0.14, 6, 16, { albedo: ALBEDO.brassBright });
  addTorus(writer, 0, py, pz + 0.95, 1.56, 0.14, 6, 16, { albedo: ALBEDO.brassBright });
  addBox(writer, 0, py + 1.45, pz - 0.1, 0.45, 2.2, 1.2, { albedo: ALBEDO.iron });
  // Twin balanced bronze rudders
  for (const rx of [-1.05, 1.05]) {
    addBox(writer, rx, py + 0.1, pz + 1.83, 0.14, 2.05, 1.25, { albedo: ALBEDO.bronze });
  }
  // Glowing Emerald Kort Propulsor Aether Exhaust Core + Wake Cone (casts strong emerald bounce onto stern!)
  addCylinder(writer, 0, py, pz + 0.35, 1.15, 0.95, 1.8, 12, {
    albedo: [0.22, 0.85, 0.66],
    emissive: EMISSIVE.kortPropulsor,
    flags: GI_FLAG_DOUBLE_SIDED,
    rx: Math.PI * 0.5,
  });
  addCylinder(writer, 0, py, pz + 2.8, 0.55, 1.28, 3.6, 12, {
    albedo: [0.22, 0.85, 0.66],
    emissive: [1.5, 13.5, 9.8],
    flags: GI_FLAG_DOUBLE_SIDED,
    rx: Math.PI * 0.5,
  });
}

// Write GIB1 binary scene file
const bin = writer.toUint8Array();
if (typeof writeFile === 'function') {
  writeFile(OUT_BIN, bin);
  print(
    `[aether-broadside bake-ship-gi] Wrote ${OUT_BIN} (${(bin.length / 1024).toFixed(1)} KB, ` +
    `${writer.triCount} tris, probeDims=${cfg.probeDims.join('x')}, lm=${cfg.lmWidth}x${cfg.lmHeight})`
  );
} else {
  console.log(`[aether-broadside bake-ship-gi] Packed ${bin.length} bytes (${writer.triCount} tris)`);
}
