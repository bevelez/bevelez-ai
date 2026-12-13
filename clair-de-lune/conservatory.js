// CLAIR DE LUNE — Cassette No. 01
// Pure-JS Zero-Blender Procedural Moonlit Ruined Conservatory / Concert Hall Corner
// Produces identical geometry, normals, UVs, and non-overlapping packed UV2 lightmap
// coordinates for BOTH the offline C++20 BVH GI path-tracer (bake-scene.mjs via Apple JSC)
// and runtime Three.js WebGL2 rendering (clair-de-lune.js).

export const TRI_CAST_SHADOW  = 1;
export const TRI_RECEIVE_LM   = 2;
export const TRI_DOUBLE_SIDED = 4;
export const TRI_TRANSMISSIVE = 8;

// Shared radiometric, geometric & volumetric lighting configuration
const _rawMoonDir = [-0.46, 0.38, -0.80];
const _moonLen = Math.hypot(_rawMoonDir[0], _rawMoonDir[1], _rawMoonDir[2]);

export const CONSERVATORY_CONFIG = {
  // Room interior dimensions (centered around the concert grand piano at y ~ 0)
  floorY: -1.55,
  wainscotTopY: -0.15,
  windowSillY: -0.15,
  windowSpringY: 2.52,
  windowArchRadius: 1.10, // arch crown at y = +3.62
  pilasterCapY: 4.18,
  corniceBotY: 4.18,
  corniceTopY: 4.78,
  ceilingY: 6.95,

  roomMinX: -7.6,
  roomMaxX: 8.4,
  roomMinZ: -7.4,
  roomMaxZ: 9.4,

  // Moon direction (unit vector pointing TOWARD the moon outside the back-left arched windows)
  moonDir: [
    _rawMoonDir[0] / _moonLen,
    _rawMoonDir[1] / _moonLen,
    _rawMoonDir[2] / _moonLen
  ],
  // Linear HDR direct moonlight irradiance & nocturnal indigo sky dome
  moonRadiance: [5.4, 7.0, 10.6],
  skyZenith:    [0.30, 0.44, 0.92],
  skyHorizon:   [0.58, 0.76, 1.26],
  skyGround:    [0.08, 0.10, 0.16],
  moonAngularRadius: 0.032,

  // 16 x 10 x 16 C++ L1 SH volumetric probe grid tightly enclosing the conservatory
  probeDims: [16, 10, 16],
  probeMin: [-7.4, -1.42, -7.2],
  probeMax: [8.2, 6.65, 8.8],

  // Arched French conservatory window bay descriptors (reused by volumetric moonlight shafts!)
  backWindows: [
    { cx: -4.55, z: -7.4, width: 2.20, sillY: -0.15, springY: 2.52, archR: 1.10 },
    { cx: -1.05, z: -7.4, width: 2.20, sillY: -0.15, springY: 2.52, archR: 1.10 },
    { cx:  2.45, z: -7.4, width: 2.20, sillY: -0.15, springY: 2.52, archR: 1.10 }
  ],
  leftWindows: [
    { cz: -4.15, x: -7.6, width: 2.20, sillY: -0.15, springY: 2.52, archR: 1.10 },
    { cz: -0.35, x: -7.6, width: 2.20, sillY: -0.15, springY: 2.52, archR: 1.10 }
  ],

  // Warm candle/amber music-desk accent & corner brass candelabra positions
  musicDeskCandles: [
    [-1.08, 0.92, -0.78],
    [ 1.08, 0.92, -0.78]
  ],
  cornerCandelabra: [6.85, 0.55, -6.45]
};

// Physically calibrated linear diffuse albedos & emissives for C++ multi-bounce GI transport
export const MATERIAL_PROPS = {
  parquet: {
    albedo: [0.27, 0.17, 0.11],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_RECEIVE_LM
  },
  plaster: {
    albedo: [0.68, 0.65, 0.60],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_RECEIVE_LM
  },
  pilaster: {
    albedo: [0.62, 0.60, 0.56],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_RECEIVE_LM
  },
  cornice: {
    albedo: [0.58, 0.56, 0.52],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_RECEIVE_LM
  },
  cornice_detail: {
    albedo: [0.56, 0.54, 0.50],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW
  },
  wainscot: {
    albedo: [0.21, 0.135, 0.09],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_RECEIVE_LM
  },
  mullion: {
    albedo: [0.09, 0.10, 0.13],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW
  },
  frosted_glass: {
    albedo: [0.72, 0.84, 0.98],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_DOUBLE_SIDED | TRI_TRANSMISSIVE
  },
  ivy: {
    albedo: [0.08, 0.18, 0.09],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW | TRI_DOUBLE_SIDED | TRI_TRANSMISSIVE
  },
  candle_glow: {
    albedo: [0.98, 0.74, 0.36],
    emissive: [42.0, 19.5, 5.2],
    flags: TRI_DOUBLE_SIDED
  },
  candelabra_glow: {
    albedo: [0.98, 0.72, 0.32],
    emissive: [34.0, 14.5, 3.6],
    flags: TRI_DOUBLE_SIDED
  },
  // Baker-only proxy for the concert grand piano body (casts soft GI contact shadow + warm wood/brass bounce)
  piano_proxy_lacquer: {
    albedo: [0.05, 0.055, 0.065],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW,
    bakeOnly: true
  },
  piano_proxy_spruce: {
    albedo: [0.46, 0.25, 0.11],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW,
    bakeOnly: true
  },
  piano_proxy_ivory: {
    albedo: [0.78, 0.74, 0.66],
    emissive: [0, 0, 0],
    flags: TRI_CAST_SHADOW,
    bakeOnly: true
  }
};

// Deterministic Mulberry32 PRNG so bake-scene.mjs and browser produce 100% identical geometry
function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pure-JS 3D Vector helpers
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
}
function rotX(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}
function rotY(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}
function rotZ(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

// ============================================================================
// Chart-Based Lightmap Geometry Builder & Area-Proportional UV2 Atlas Packer
// ============================================================================
class ConservatoryBuilder {
  constructor() {
    this.groups = {};
    for (const key of Object.keys(MATERIAL_PROPS)) {
      this.groups[key] = {
        pos: [],
        norm: [],
        uv: [],
        uv2: [],
        idx: []
      };
    }
    this.charts = [];
  }

  _needsLightmap(matId) {
    return (MATERIAL_PROPS[matId].flags & TRI_RECEIVE_LM) !== 0;
  }

  _beginChart(matId, physW, physH, priority = 1.0) {
    const g = this.groups[matId];
    return {
      matId,
      startVert: g.pos.length / 3,
      physW: Math.max(0.05, physW),
      physH: Math.max(0.05, physH),
      priority,
      receiveLM: this._needsLightmap(matId)
    };
  }

  _endChart(tok) {
    if (!tok.receiveLM) return;
    const g = this.groups[tok.matId];
    const endVert = g.pos.length / 3;
    if (endVert > tok.startVert) {
      this.charts.push({
        matId: tok.matId,
        startVert: tok.startVert,
        endVert,
        physW: tok.physW,
        physH: tok.physH,
        priority: tok.priority
      });
    }
  }

  _pushVert(g, p, n, u, v, lu, lv) {
    const vi = g.pos.length / 3;
    g.pos.push(p[0], p[1], p[2]);
    g.norm.push(n[0], n[1], n[2]);
    g.uv.push(u, v);
    g.uv2.push(lu, lv);
    return vi;
  }

  // Emit a single planar quad (p0, p1, p2, p3 CCW) as its own clean UV2 chart
  addQuad(matId, p0, p1, p2, p3, uvScale = 0.35, priority = 1.0, uvOffset = [0, 0]) {
    const g = this.groups[matId];
    const e1 = vSub(p1, p0);
    const e2 = vSub(p3, p0);
    const w = Math.max(0.03, vLen(e1));
    const h = Math.max(0.03, vLen(e2));
    const n = vNorm(vCross(e1, e2));

    const tok = this._beginChart(matId, w, h, priority);
    const i0 = this._pushVert(g, p0, n, uvOffset[0], uvOffset[1], 0, 0);
    const i1 = this._pushVert(g, p1, n, uvOffset[0] + w * uvScale, uvOffset[1], 1, 0);
    const i2 = this._pushVert(g, p2, n, uvOffset[0] + w * uvScale, uvOffset[1] + h * uvScale, 1, 1);
    const i3 = this._pushVert(g, p3, n, uvOffset[0], uvOffset[1] + h * uvScale, 0, 1);
    g.idx.push(i0, i1, i2, i0, i2, i3);
    this._endChart(tok);
  }

  // Emit an axis-aligned or rotated box with selective face culling (skipMask: 1:+X 2:-X 4:+Y 8:-Y 16:+Z 32:-Z)
  addBox(matId, cx, cy, cz, sx, sy, sz, opts = {}) {
    const rx = opts.rx || 0;
    const ry = opts.ry || 0;
    const rz = opts.rz || 0;
    const uvScale = opts.uvScale ?? 0.35;
    const priority = opts.priority ?? 1.0;
    const skip = opts.skip ?? 0;

    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const xf = (x, y, z) => {
      let p = [x, y, z];
      if (rx) p = rotX(p, rx);
      if (rz) p = rotZ(p, rz);
      if (ry) p = rotY(p, ry);
      return [p[0] + cx, p[1] + cy, p[2] + cz];
    };

    const c = [
      xf(-hx, -hy, -hz), // 0
      xf(+hx, -hy, -hz), // 1
      xf(+hx, +hy, -hz), // 2
      xf(-hx, +hy, -hz), // 3
      xf(-hx, -hy, +hz), // 4
      xf(+hx, -hy, +hz), // 5
      xf(+hx, +hy, +hz), // 6
      xf(-hx, +hy, +hz)  // 7
    ];

    if (!(skip & 1))  this.addQuad(matId, c[5], c[1], c[2], c[6], uvScale, priority);
    if (!(skip & 2))  this.addQuad(matId, c[0], c[4], c[7], c[3], uvScale, priority);
    if (!(skip & 4))  this.addQuad(matId, c[7], c[6], c[2], c[3], uvScale, priority);
    if (!(skip & 8))  this.addQuad(matId, c[0], c[1], c[5], c[4], uvScale, priority);
    if (!(skip & 16)) this.addQuad(matId, c[4], c[5], c[6], c[7], uvScale, priority);
    if (!(skip & 32)) this.addQuad(matId, c[1], c[0], c[3], c[2], uvScale, priority);
  }

  // Emit a clean non-overlapping UV2 chart for a curved quad strip (e.g. arch intrados, fluted shaft, vault cove)
  // rings: array of arrays of { p: [x,y,z], n: [x,y,z], u: float, v: float }
  addStripChart(matId, cols, physW, physH, priority = 1.0) {
    const g = this.groups[matId];
    const numCols = cols.length;
    if (numCols < 2) return;
    const numRows = cols[0].length;
    if (numRows < 2) return;

    const tok = this._beginChart(matId, physW, physH, priority);
    const baseIdx = g.pos.length / 3;

    for (let ci = 0; ci < numCols; ci++) {
      const lu = ci / (numCols - 1);
      for (let ri = 0; ri < numRows; ri++) {
        const lv = ri / (numRows - 1);
        const pt = cols[ci][ri];
        this._pushVert(g, pt.p, pt.n, pt.u, pt.v, lu, lv);
      }
    }

    for (let ci = 0; ci < numCols - 1; ci++) {
      for (let ri = 0; ri < numRows - 1; ri++) {
        const a = baseIdx + ci * numRows + ri;
        const b = baseIdx + (ci + 1) * numRows + ri;
        const c = baseIdx + (ci + 1) * numRows + (ri + 1);
        const d = baseIdx + ci * numRows + (ri + 1);
        g.idx.push(a, b, c, a, c, d);
      }
    }
    this._endChart(tok);
  }

  // Emit an organic diamond/trilobe ivy leaf quad (no lightmap chart needed, transmissive!)
  addIvyLeaf(cx, cy, cz, dirX, dirY, dirZ, size, roll) {
    const g = this.groups.ivy;
    const fwd = vNorm([dirX, dirY, dirZ]);
    const refUp = Math.abs(fwd[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let right = vNorm(vCross(fwd, refUp));
    let up = vNorm(vCross(right, fwd));

    const cr = Math.cos(roll), sr = Math.sin(roll);
    const rx = vAdd(vScale(right, cr), vScale(up, sr));
    const ux = vAdd(vScale(right, -sr), vScale(up, cr));
    right = rx;
    up = ux;

    const pBase = [cx, cy, cz];
    const pLeft = vAdd(pBase, vAdd(vScale(fwd, size * 0.42), vScale(right, -size * 0.48)));
    const pRight = vAdd(pBase, vAdd(vScale(fwd, size * 0.42), vScale(right, size * 0.48)));
    const pTip = vAdd(pBase, vAdd(vScale(fwd, size * 1.15), vScale(up, -size * 0.14)));

    const n = vNorm(vCross(vSub(pRight, pBase), vSub(pLeft, pBase)));
    const i0 = this._pushVert(g, pBase,  n, 0.5, 0.0, 0, 0);
    const i1 = this._pushVert(g, pRight, n, 1.0, 0.45, 0, 0);
    const i2 = this._pushVert(g, pTip,   n, 0.5, 1.0, 0, 0);
    const i3 = this._pushVert(g, pLeft,  n, 0.0, 0.45, 0, 0);
    g.idx.push(i0, i1, i2, i0, i2, i3);
  }

  // Emit a double-sided emissive flame / shade billboard prism for GI candle bounce
  addEmissivePrism(matId, cx, cy, cz, r, h) {
    const g = this.groups[matId];
    const sides = 6;
    const baseIdx = g.pos.length / 3;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const nx = Math.cos(a), nz = Math.sin(a);
      this._pushVert(g, [cx + nx * r, cy - h * 0.5, cz + nz * r], [nx, 0, nz], i / sides, 0, 0, 0);
      this._pushVert(g, [cx + nx * r * 0.72, cy + h * 0.5, cz + nz * r * 0.72], [nx, 0.25, nz], i / sides, 1, 0, 0);
    }
    for (let i = 0; i < sides; i++) {
      const a = baseIdx + i * 2;
      const b = baseIdx + (i + 1) * 2;
      const c = b + 1;
      const d = a + 1;
      g.idx.push(a, b, c, a, c, d);
    }
  }

  // Shelf-pack all UV2 charts cleanly into [0, 1]^2 with 5px seam padding at 1024x1024
  packUV2Atlas(atlasSize = 1024, padPx = 5) {
    const charts = this.charts;
    if (charts.length === 0) {
      return { chartCount: 0, texelsPerMeter: 0, fillRatio: 0 };
    }

    const tryPack = (tpm) => {
      const items = charts.map((ch, idx) => {
        const scale = Math.sqrt(ch.priority);
        const w = Math.max(6, Math.min(360, Math.ceil(ch.physW * tpm * scale)));
        const h = Math.max(6, Math.min(360, Math.ceil(ch.physH * tpm * scale)));
        return { idx, w, h };
      });
      items.sort((a, b) => (b.h - a.h) || (b.w - a.w));

      let curX = padPx;
      let curY = padPx;
      let shelfH = 0;
      const placements = new Array(charts.length);

      for (const it of items) {
        if (curX + it.w + padPx > atlasSize) {
          curY += shelfH + padPx;
          curX = padPx;
          shelfH = 0;
        }
        if (curY + it.h + padPx > atlasSize) {
          return null;
        }
        placements[it.idx] = { x: curX, y: curY, w: it.w, h: it.h };
        curX += it.w + padPx;
        if (it.h > shelfH) shelfH = it.h;
      }
      return placements;
    };

    let lo = 4.0;
    let hi = 90.0;
    let bestTpm = lo;
    let bestPlacements = tryPack(lo);

    for (let iter = 0; iter < 18; iter++) {
      const mid = (lo + hi) * 0.5;
      const p = tryPack(mid);
      if (p) {
        bestTpm = mid;
        bestPlacements = p;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    if (!bestPlacements) {
      throw new Error('[ConservatoryBuilder] Failed to pack UV2 charts into 1024x1024 atlas');
    }

    let usedArea = 0;
    for (let i = 0; i < charts.length; i++) {
      const ch = charts[i];
      const pl = bestPlacements[i];
      usedArea += pl.w * pl.h;

      // Inset by 0.5 texel so bilinear filtering stays strictly inside each chart!
      const u0 = (pl.x + 0.5) / atlasSize;
      const v0 = (pl.y + 0.5) / atlasSize;
      const du = Math.max(0.5, pl.w - 1.0) / atlasSize;
      const dv = Math.max(0.5, pl.h - 1.0) / atlasSize;

      const uv2Arr = this.groups[ch.matId].uv2;
      for (let vi = ch.startVert; vi < ch.endVert; vi++) {
        const o = vi * 2;
        uv2Arr[o]     = u0 + uv2Arr[o]     * du;
        uv2Arr[o + 1] = v0 + uv2Arr[o + 1] * dv;
      }
    }

    return {
      chartCount: charts.length,
      texelsPerMeter: Number(bestTpm.toFixed(2)),
      fillRatio: usedArea / (atlasSize * atlasSize)
    };
  }
}

// ============================================================================
// Architectural Helpers: Fluted Pilasters, Recessed Wainscoting, Arched Windows
// ============================================================================

// Build a classical weathered fluted pilaster projecting along `outDir` ('+Z', '+X', '-X', '-Z')
function buildFlutedPilaster(b, x, z, outDir, cfg) {
  const { floorY, wainscotTopY, pilasterCapY } = cfg;
  const plinthTop = wainscotTopY + 0.04;
  const shaftBot = plinthTop + 0.14;
  const shaftTop = pilasterCapY - 0.34;
  const pw = 0.62;
  const pd = 0.24;

  // Map local pilaster coordinates (lx along wall, ly up, lz projecting outward into room)
  const toWorld = (lx, ly, lz) => {
    if (outDir === '+Z') return [x + lx, ly, z + lz];
    if (outDir === '-Z') return [x - lx, ly, z - lz];
    if (outDir === '+X') return [x + lz, ly, z - lx];
    return [x - lz, ly, z + lx]; // '-X'
  };
  const normToWorld = (nx, ny, nz) => {
    if (outDir === '+Z') return [nx, ny, nz];
    if (outDir === '-Z') return [-nx, ny, -nz];
    if (outDir === '+X') return [nz, ny, -nx];
    return [-nz, ny, nx];
  };
  const ry = outDir === '+Z' ? 0 : outDir === '-Z' ? Math.PI : outDir === '+X' ? Math.PI * 0.5 : -Math.PI * 0.5;

  // 1. Stepped Plinth Base
  const addLocalBox = (matId, ly0, ly1, w, d, prio = 0.95) => {
    const c = toWorld(0, (ly0 + ly1) * 0.5, d * 0.5);
    b.addBox(matId, c[0], c[1], c[2], w, ly1 - ly0, d, {
      ry,
      uvScale: 0.42,
      priority: prio,
      skip: 32 // skip wall-facing back face
    });
  };

  addLocalBox('pilaster', floorY, floorY + 0.26, pw + 0.14, pd + 0.08, 0.85);
  addLocalBox('pilaster', floorY + 0.26, plinthTop, pw + 0.06, pd + 0.04, 0.85);
  addLocalBox('pilaster', plinthTop, shaftBot, pw + 0.10, pd + 0.07, 0.9);

  // 2. Side returns of shaft
  const shaftH = shaftTop - shaftBot;
  const sideC1 = toWorld(-pw * 0.5, (shaftBot + shaftTop) * 0.5, pd * 0.5);
  const sideC2 = toWorld(+pw * 0.5, (shaftBot + shaftTop) * 0.5, pd * 0.5);
  const pL0 = toWorld(-pw * 0.5, shaftBot, 0);
  const pL1 = toWorld(-pw * 0.5, shaftBot, pd);
  const pL2 = toWorld(-pw * 0.5, shaftTop, pd);
  const pL3 = toWorld(-pw * 0.5, shaftTop, 0);
  b.addQuad('pilaster', pL0, pL1, pL2, pL3, 0.38, 0.9);

  const pR0 = toWorld(pw * 0.5, shaftBot, pd);
  const pR1 = toWorld(pw * 0.5, shaftBot, 0);
  const pR2 = toWorld(pw * 0.5, shaftTop, 0);
  const pR3 = toWorld(pw * 0.5, shaftTop, pd);
  b.addQuad('pilaster', pR0, pR1, pR2, pR3, 0.38, 0.9);

  // 3. True 3D Concave Fluted Front Face (5 flutes across shaft width as one continuous UV2 chart!)
  const flutes = 5;
  const stepsPerFlute = 4;
  const totalCols = flutes * stepsPerFlute + 1;
  const cols = [];
  const margin = 0.055;
  const usableW = pw - margin * 2;
  const fluteW = usableW / flutes;
  const fluteDepth = 0.032;

  for (let ci = 0; ci < totalCols; ci++) {
    const fIdx = Math.floor(ci / stepsPerFlute);
    const localT = (ci % stepsPerFlute) / stepsPerFlute;
    let lx, lz, nLocal;

    if (ci === totalCols - 1) {
      lx = pw * 0.5 - margin;
      lz = pd;
      nLocal = [0, 0, 1];
    } else {
      lx = -pw * 0.5 + margin + (fIdx + localT) * fluteW;
      // Smooth concave semicircular flute groove with crisp fillets at 0 and 1
      const groove = Math.sin(localT * Math.PI);
      lz = pd - groove * fluteDepth;
      const slope = -Math.cos(localT * Math.PI) * (Math.PI * fluteDepth / fluteW);
      nLocal = vNorm([-slope, 0, 1]);
    }

    const wn = normToWorld(nLocal[0], nLocal[1], nLocal[2]);
    const u = (lx + pw * 0.5) * 0.65;
    cols.push([
      { p: toWorld(lx, shaftBot, lz), n: wn, u, v: shaftBot * 0.38 },
      { p: toWorld(lx, shaftTop, lz), n: wn, u, v: shaftTop * 0.38 }
    ]);
  }
  b.addStripChart('pilaster', cols, pw * 1.15, shaftH, 1.15);

  // Outer flat border fillets flanking the flutes
  const addFillet = (x0, x1) => {
    const q0 = toWorld(x0, shaftBot, pd);
    const q1 = toWorld(x1, shaftBot, pd);
    const q2 = toWorld(x1, shaftTop, pd);
    const q3 = toWorld(x0, shaftTop, pd);
    b.addQuad('pilaster', q0, q1, q2, q3, 0.38, 0.75);
  };
  addFillet(-pw * 0.5, -pw * 0.5 + margin);
  addFillet(pw * 0.5 - margin, pw * 0.5);

  // 4. Classical Stepped Composite Capital (necking ring, echinus bell, overhanging abacus)
  addLocalBox('pilaster', shaftTop, shaftTop + 0.08, pw + 0.08, pd + 0.05, 0.95);
  addLocalBox('pilaster', shaftTop + 0.08, shaftTop + 0.22, pw + 0.16, pd + 0.10, 1.0);
  addLocalBox('pilaster', shaftTop + 0.22, pilasterCapY, pw + 0.24, pd + 0.15, 1.05);
}

// Build recessed mahogany/walnut wainscoting panel run along a wall segment
function buildWainscotingSegment(b, x0, x1, z, outDir, cfg) {
  const { floorY, wainscotTopY } = cfg;
  const len = Math.abs(x1 - x0);
  if (len < 0.25) return;
  const cx = (x0 + x1) * 0.5;
  const h = wainscotTopY - floorY;

  const toWorld = (lx, ly, lz) => {
    if (outDir === '+Z') return [lx, ly, z + lz];
    if (outDir === '-Z') return [lx, ly, z - lz];
    if (outDir === '+X') return [z + lz, ly, lx];
    return [z - lz, ly, lx]; // '-X'
  };
  const ry = outDir === '+Z' ? 0 : outDir === '-Z' ? Math.PI : outDir === '+X' ? Math.PI * 0.5 : -Math.PI * 0.5;
  const addWBox = (lx, ly, lz, w, bh, d, prio = 0.95) => {
    const p = toWorld(lx, ly, lz);
    b.addBox('wainscot', p[0], p[1], p[2], w, bh, d, {
      ry,
      uvScale: 0.45,
      priority: prio,
      skip: 32
    });
  };

  // Backing recessed wainscot sheet
  addWBox(cx, floorY + h * 0.5, 0.025, len, h, 0.05, 1.05);
  // Baseboard plinth
  addWBox(cx, floorY + 0.11, 0.06, len, 0.22, 0.07, 0.85);
  // Projecting dado chair rail cap
  addWBox(cx, wainscotTopY - 0.045, 0.075, len, 0.09, 0.11, 0.95);

  // Recessed molded panel rails & stiles (subdivide into crisp ~1.1m architectural panels)
  const panelCount = Math.max(1, Math.round(len / 1.15));
  const panelW = len / panelCount;
  for (let i = 0; i < panelCount; i++) {
    const px = Math.min(x0, x1) + (i + 0.5) * panelW;
    // Left/right vertical stiles + top/bottom raised frame rails around recessed center
    addWBox(px - panelW * 0.5 + 0.06, floorY + h * 0.5, 0.055, 0.12, h - 0.28, 0.05, 0.7);
    if (i === panelCount - 1) {
      addWBox(px + panelW * 0.5 - 0.06, floorY + h * 0.5, 0.055, 0.12, h - 0.28, 0.05, 0.7);
    }
    // Raised bevel tablet inside each panel
    if (panelW > 0.48) {
      addWBox(px, floorY + h * 0.52, 0.046, panelW - 0.30, h - 0.52, 0.028, 0.9);
    }
  }
}

// Build a tall arched mullioned French conservatory window bay (with curved arch intrados,
// archivolt molding, keystone, wrought-iron mullions/fanlight tracery, broken frosted glass shards & silhouetted ivy!)
function buildArchedWindowBay(b, bayCenter, bayMin, bayMax, wallCoord, axis, cfg, rng) {
  const { floorY, windowSillY, windowSpringY, windowArchRadius, corniceBotY } = cfg;
  const halfOpen = windowArchRadius; // 1.10m -> 2.20m clear opening
  const wallThick = 0.50;
  const isBack = (axis === 'Z'); // Back wall at z = wallCoord, interior is +Z; Left wall at x = wallCoord, interior is +X

  const toWorld = (u, y, depthIn) => {
    // depthIn = 0 is interior wall plane; depthIn = -wallThick is exterior facade plane
    if (isBack) return [u, y, wallCoord + depthIn];
    return [wallCoord + depthIn, y, u];
  };
  const quadOriented = (matId, p0, p1, p2, p3, uvScale, prio) => {
    // Ensure consistent inward-facing CCW winding on both Back (+Z) and Left (+X) walls
    if (isBack) {
      b.addQuad(matId, p0, p1, p2, p3, uvScale, prio);
    } else {
      b.addQuad(matId, p1, p0, p3, p2, uvScale, prio);
    }
  };

  const uLeft = bayCenter - halfOpen;
  const uRight = bayCenter + halfOpen;
  const archTop = windowSpringY + windowArchRadius;

  // 1. Wainscoting wall below window sill (solid masonry + wood paneling)
  buildWainscotingSegment(b, bayMin, bayMax, wallCoord, isBack ? '+Z' : '+X', cfg);
  // Exterior backing below sill so zero light leaks beneath window
  if (isBack) {
    b.addBox('plaster', (bayMin + bayMax) * 0.5, (floorY + windowSillY) * 0.5, wallCoord - wallThick * 0.5, bayMax - bayMin, windowSillY - floorY, wallThick, { skip: 16 | 8 | 4, priority: 0.45 });
  } else {
    b.addBox('plaster', wallCoord - wallThick * 0.5, (floorY + windowSillY) * 0.5, (bayMin + bayMax) * 0.5, wallThick, windowSillY - floorY, bayMax - bayMin, { skip: 1 | 8 | 4, priority: 0.45 });
  }

  // 2. Left & Right Plaster Piers flanking the window opening (from sillY up to corniceBotY)
  const addPier = (a0, a1) => {
    if (a1 - a0 < 0.05) return;
    // Interior plaster face
    quadOriented(
      'plaster',
      toWorld(a0, windowSillY, 0),
      toWorld(a1, windowSillY, 0),
      toWorld(a1, corniceBotY, 0),
      toWorld(a0, corniceBotY, 0),
      0.32,
      1.15
    );
    // Exterior wall face (shadow caster)
    if (isBack) {
      b.addQuad('plaster', toWorld(a1, windowSillY, -wallThick), toWorld(a0, windowSillY, -wallThick), toWorld(a0, corniceBotY, -wallThick), toWorld(a1, corniceBotY, -wallThick), 0.3, 0.35);
    } else {
      b.addQuad('plaster', toWorld(a0, windowSillY, -wallThick), toWorld(a1, windowSillY, -wallThick), toWorld(a1, corniceBotY, -wallThick), toWorld(a0, corniceBotY, -wallThick), 0.3, 0.35);
    }
  };
  addPier(bayMin, uLeft);
  addPier(uRight, bayMax);

  // 3. Curved Arch Spandrel Wall (between semicircular arch curve and corniceBotY) — both interior & exterior!
  const archSegs = 16;
  const gPlaster = b.groups.plaster;

  // Build interior & exterior spandrels cleanly via strip charts
  const buildSpandrel = (depth, flip) => {
    const cols = [];
    for (let i = 0; i <= archSegs; i++) {
      const ang = Math.PI * (1.0 - i / archSegs); // PI (left) -> 0 (right)
      const au = bayCenter + Math.cos(ang) * windowArchRadius;
      const ay = windowSpringY + Math.sin(ang) * windowArchRadius;
      // Map top edge horizontally from uLeft to uRight
      const tu = uLeft + (i / archSegs) * (uRight - uLeft);
      const n = isBack ? (flip ? [0, 0, -1] : [0, 0, 1]) : (flip ? [-1, 0, 0] : [1, 0, 0]);
      cols.push([
        { p: toWorld(au, ay, depth), n, u: au * 0.32, v: ay * 0.32 },
        { p: toWorld(tu, corniceBotY, depth), n, u: tu * 0.32, v: corniceBotY * 0.32 }
      ]);
    }
    if ((isBack && flip) || (!isBack && !flip)) cols.reverse();
    b.addStripChart('plaster', cols, uRight - uLeft, corniceBotY - windowSpringY, flip ? 0.35 : 1.15);
  };
  buildSpandrel(0, false);
  buildSpandrel(-wallThick, true);

  // 4. Deep Splayed Window Reveal Jambs + Curved Semicircular Arch Intrados + Beveled Stone Sill!
  // Left vertical jamb
  if (isBack) {
    b.addQuad('plaster', toWorld(uLeft, windowSillY, -wallThick), toWorld(uLeft, windowSillY, 0), toWorld(uLeft, windowSpringY, 0), toWorld(uLeft, windowSpringY, -wallThick), 0.38, 1.15);
    b.addQuad('plaster', toWorld(uRight, windowSillY, 0), toWorld(uRight, windowSillY, -wallThick), toWorld(uRight, windowSpringY, -wallThick), toWorld(uRight, windowSpringY, 0), 0.38, 1.15);
  } else {
    b.addQuad('plaster', toWorld(uLeft, windowSillY, 0), toWorld(uLeft, windowSillY, -wallThick), toWorld(uLeft, windowSpringY, -wallThick), toWorld(uLeft, windowSpringY, 0), 0.38, 1.15);
    b.addQuad('plaster', toWorld(uRight, windowSillY, -wallThick), toWorld(uRight, windowSillY, 0), toWorld(uRight, windowSpringY, 0), toWorld(uRight, windowSpringY, -wallThick), 0.38, 1.15);
  }

  // Semicircular Arch Intrados (curved underside catching luminous silver-indigo moonlight bounce!)
  const archCols = [];
  for (let i = 0; i <= archSegs; i++) {
    const ang = Math.PI * (1.0 - i / archSegs);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const au = bayCenter + ca * windowArchRadius;
    const ay = windowSpringY + sa * windowArchRadius;
    const n = isBack ? [-ca, -sa, 0] : [0, -sa, -ca];
    const arcU = (i / archSegs) * Math.PI * windowArchRadius * 0.4;
    archCols.push([
      { p: toWorld(au, ay, 0), n, u: arcU, v: 0 },
      { p: toWorld(au, ay, -wallThick), n, u: arcU, v: wallThick * 0.4 }
    ]);
  }
  if (!isBack) archCols.reverse();
  b.addStripChart('plaster', archCols, Math.PI * windowArchRadius, wallThick, 1.35);

  // Molded Stone Window Sill Slab
  const sillCenter = toWorld(bayCenter, windowSillY - 0.04, -wallThick * 0.42);
  if (isBack) {
    b.addBox('pilaster', sillCenter[0], sillCenter[1], sillCenter[2], halfOpen * 2 + 0.24, 0.11, wallThick + 0.24, { uvScale: 0.42, priority: 1.25 });
  } else {
    b.addBox('pilaster', sillCenter[0], sillCenter[1], sillCenter[2], wallThick + 0.24, 0.11, halfOpen * 2 + 0.24, { uvScale: 0.42, priority: 1.25 });
  }

  // 5. Molded Interior Plaster Archivolt Rim & Keystone framing the arch
  const archiCols = [];
  const archiRIn = windowArchRadius;
  const archiROut = windowArchRadius + 0.15;
  for (let i = 0; i <= archSegs; i++) {
    const ang = Math.PI * (1.0 - i / archSegs);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const n = isBack ? [0, 0, 1] : [1, 0, 0];
    const arcU = (i / archSegs) * Math.PI * archiROut * 0.4;
    archiCols.push([
      { p: toWorld(bayCenter + ca * archiRIn, windowSpringY + sa * archiRIn, 0.065), n, u: arcU, v: 0 },
      { p: toWorld(bayCenter + ca * archiROut, windowSpringY + sa * archiROut, 0.065), n, u: arcU, v: 0.15 }
    ]);
  }
  if (!isBack) archiCols.reverse();
  b.addStripChart('pilaster', archiCols, Math.PI * archiROut, 0.16, 0.95);

  // Projecting Keystone at the arch crown
  const ks = toWorld(bayCenter, archTop + 0.08, 0.075);
  b.addBox('pilaster', ks[0], ks[1], ks[2], isBack ? 0.24 : 0.15, 0.30, isBack ? 0.15 : 0.24, { uvScale: 0.45, priority: 0.85 });

  // 6. Wrought-Iron / Oxidized Bronze French Conservatory Mullions, Transoms & Radial Fanlight Tracery!
  const mulZ = -wallThick * 0.56;
  const addMullionBar = (u0, y0, u1, y1, thickness = 0.055, depth = 0.085) => {
    const du = u1 - u0, dy = y1 - y0;
    const len = Math.hypot(du, dy);
    if (len < 0.03) return;
    const midU = (u0 + u1) * 0.5;
    const midY = (y0 + y1) * 0.5;
    const angle = Math.atan2(dy, du);
    const p = toWorld(midU, midY, mulZ);
    if (isBack) {
      b.addBox('mullion', p[0], p[1], p[2], len, thickness, depth, { rz: angle, uvScale: 0.8, priority: 0.55 });
    } else {
      b.addBox('mullion', p[0], p[1], p[2], depth, thickness, len, { rx: -angle, uvScale: 0.8, priority: 0.55 });
    }
  };

  // Outer frame stiles & main springline transom
  addMullionBar(uLeft + 0.03, windowSillY, uLeft + 0.03, windowSpringY, 0.065, 0.10);
  addMullionBar(uRight - 0.03, windowSillY, uRight - 0.03, windowSpringY, 0.065, 0.10);
  addMullionBar(uLeft, windowSpringY, uRight, windowSpringY, 0.085, 0.12);

  // Two vertical French casement mullions dividing opening into 3 slender lights
  const m1 = bayCenter - halfOpen * 0.333;
  const m2 = bayCenter + halfOpen * 0.333;
  addMullionBar(m1, windowSillY, m1, windowSpringY, 0.052, 0.09);
  addMullionBar(m2, windowSillY, m2, windowSpringY, 0.052, 0.09);

  // Horizontal muntin crossbars (creating classic French conservatory panes!)
  addMullionBar(uLeft, 0.72, uRight, 0.72, 0.044, 0.075);
  addMullionBar(uLeft, 1.62, uRight, 1.62, 0.044, 0.075);

  // Semicircular Fanlight Inner Ring + 5 Radiating Sunburst Spokes!
  const fanInnerR = windowArchRadius * 0.52;
  const ringSegs = 12;
  for (let i = 0; i < ringSegs; i++) {
    const a0 = Math.PI * (i / ringSegs);
    const a1 = Math.PI * ((i + 1) / ringSegs);
    addMullionBar(
      bayCenter + Math.cos(a0) * fanInnerR, windowSpringY + Math.sin(a0) * fanInnerR,
      bayCenter + Math.cos(a1) * fanInnerR, windowSpringY + Math.sin(a1) * fanInnerR,
      0.042, 0.075
    );
  }
  // 5 radial spokes from springline center through inner ring to outer arch!
  for (let s = 1; s <= 5; s++) {
    const a = Math.PI * (s / 6);
    addMullionBar(
      bayCenter + Math.cos(a) * fanInnerR * 0.18, windowSpringY + Math.sin(a) * fanInnerR * 0.18,
      bayCenter + Math.cos(a) * (windowArchRadius - 0.02), windowSpringY + Math.sin(a) * (windowArchRadius - 0.02),
      0.038, 0.072
    );
  }

  // 7. Subtle Ruined Frosted-Glass Shards (clinging in upper fanlight & selected corner muntins)
  const addGlassShard = (uA, yA, uB, yB, uC, yC) => {
    const g = b.groups.frosted_glass;
    const pA = toWorld(uA, yA, mulZ);
    const pB = toWorld(uB, yB, mulZ);
    const pC = toWorld(uC, yC, mulZ);
    const n = isBack ? [0, 0, 1] : [1, 0, 0];
    const i0 = b._pushVert(g, pA, n, 0, 0, 0, 0);
    const i1 = b._pushVert(g, pB, n, 1, 0, 0, 0);
    const i2 = b._pushVert(g, pC, n, 0.5, 1, 0, 0);
    g.idx.push(i0, i1, i2);
  };
  // Upper fanlight crescent shards (delicate transmissive moonlit glass panes in outer arch corners!)
  for (let s = 0; s < 6; s++) {
    if (s === 2 || s === 3) continue; // center top panes broken out for crisp direct moonbeams!
    const a0 = Math.PI * (s / 6);
    const a1 = Math.PI * ((s + 1) / 6);
    const r0 = fanInnerR;
    const r1 = windowArchRadius - 0.03;
    const p0u = bayCenter + Math.cos(a0) * r0, p0y = windowSpringY + Math.sin(a0) * r0;
    const p1u = bayCenter + Math.cos(a1) * r0, p1y = windowSpringY + Math.sin(a1) * r0;
    const p2u = bayCenter + Math.cos(a1) * r1, p2y = windowSpringY + Math.sin(a1) * r1;
    const p3u = bayCenter + Math.cos(a0) * r1, p3y = windowSpringY + Math.sin(a0) * r1;
    addGlassShard(p0u, p0y, p1u, p1y, p2u, p2y);
    addGlassShard(p0u, p0y, p2u, p2y, p3u, p3y);
  }

  // 8. Silhouetted Creeping Ivy framing the outer upper arch & drifting down into the moonlight!
  const numVines = 5;
  for (let v = 0; v < numVines; v++) {
    const side = v % 2 === 0 ? -1 : 1;
    const startAng = Math.PI * 0.5 + side * (0.28 + rng() * 0.92);
    const vineLen = 0.75 + rng() * 1.15;
    const leafCount = 9 + Math.floor(rng() * 8);
    const startU = bayCenter + Math.cos(startAng) * (windowArchRadius + 0.04);
    const startY = windowSpringY + Math.sin(startAng) * (windowArchRadius + 0.04);
    const vineDepth = -wallThick * (0.18 + rng() * 0.65);

    for (let li = 0; li < leafCount; li++) {
      const t = li / Math.max(1, leafCount - 1);
      // Natural pendulous drape curving subtly inward toward the arch opening
      const drapeU = startU - side * Math.sin(t * Math.PI * 0.7) * (0.22 + rng() * 0.16) + Math.sin(t * 7.0 + v) * 0.07;
      const drapeY = startY - t * vineLen + Math.cos(t * 5.0 + v) * 0.04;
      const drapeD = vineDepth + (rng() - 0.5) * 0.14;
      const pos = toWorld(drapeU, drapeY, drapeD);

      const leafSize = 0.13 + rng() * 0.13;
      const dirA = rng() * Math.PI * 2;
      const dir = isBack
        ? [Math.cos(dirA) * 0.65, -0.75 + rng() * 0.4, Math.sin(dirA) * 0.45]
        : [Math.sin(dirA) * 0.45, -0.75 + rng() * 0.4, Math.cos(dirA) * 0.65];

      b.addIvyLeaf(pos[0], pos[1], pos[2], dir[0], dir[1], dir[2], leafSize, (rng() - 0.5) * 1.6);
    }
  }
}

// Build ornate Cracked Plaster Entablature & Dentil Cornice along a wall span
function buildCorniceRun(b, a0, a1, wallCoord, outDir, cfg, rng, withBreaks = false) {
  const { corniceBotY, corniceTopY } = cfg;
  const len = Math.abs(a1 - a0);
  const mid = (a0 + a1) * 0.5;
  const ry = outDir === '+Z' ? 0 : outDir === '-Z' ? Math.PI : outDir === '+X' ? Math.PI * 0.5 : -Math.PI * 0.5;

  const toWorld = (u, y, dIn) => {
    if (outDir === '+Z') return [u, y, wallCoord + dIn];
    if (outDir === '-Z') return [u, y, wallCoord - dIn];
    if (outDir === '+X') return [wallCoord + dIn, y, u];
    return [wallCoord - dIn, y, u];
  };

  // Architrave lower molding
  const pArch = toWorld(mid, corniceBotY + 0.08, 0.08);
  b.addBox('cornice', pArch[0], pArch[1], pArch[2], len, 0.16, 0.16, { ry, uvScale: 0.35, priority: 0.9, skip: 32 });

  // Frieze band
  const pFrieze = toWorld(mid, corniceBotY + 0.27, 0.05);
  b.addBox('cornice', pFrieze[0], pFrieze[1], pFrieze[2], len, 0.22, 0.10, { ry, uvScale: 0.35, priority: 0.85, skip: 32 });

  // Overhanging Crown Cornice (optionally segmented with subtle weathered ruin chip!)
  if (withBreaks && len > 6.0) {
    const breakCenter = a0 + len * 0.24;
    const breakHalf = 0.55;
    const seg1Len = (breakCenter - breakHalf) - a0;
    const seg2Len = a1 - (breakCenter + breakHalf);
    if (seg1Len > 0.3) {
      const p1 = toWorld(a0 + seg1Len * 0.5, corniceTopY - 0.09, 0.18);
      b.addBox('cornice', p1[0], p1[1], p1[2], seg1Len, 0.18, 0.36, { ry, uvScale: 0.35, priority: 1.0, skip: 32 });
    }
    if (seg2Len > 0.3) {
      const p2 = toWorld(a1 - seg2Len * 0.5, corniceTopY - 0.09, 0.18);
      b.addBox('cornice', p2[0], p2[1], p2[2], seg2Len, 0.18, 0.36, { ry, uvScale: 0.35, priority: 1.0, skip: 32 });
    }
    // Recessed broken masonry stub inside the chipped cornice gap
    const pStub = toWorld(breakCenter, corniceTopY - 0.10, 0.08);
    b.addBox('plaster', pStub[0], pStub[1], pStub[2], breakHalf * 1.9, 0.14, 0.16, { ry, uvScale: 0.45, priority: 0.7, skip: 32 });
  } else {
    const pCrown = toWorld(mid, corniceTopY - 0.09, 0.18);
    b.addBox('cornice', pCrown[0], pCrown[1], pCrown[2], len, 0.18, 0.36, { ry, uvScale: 0.35, priority: 0.95, skip: 32 });
  }

  // Classical 3D Dentil Blocks tucked under the crown cornice overhang (lit by 3D L1 SH probes so walls/floor keep high UV2 texel density!)
  const step = 0.38;
  const count = Math.floor((len - 0.5) / step);
  const startU = Math.min(a0, a1) + 0.28;
  for (let i = 0; i < count; i++) {
    // Occasional missing dentil tooth in ruined conservatory sections
    if (withBreaks && rng() < 0.09) continue;
    const du = startU + i * step;
    const pd = toWorld(du, corniceBotY + 0.40, 0.125);
    b.addBox('cornice_detail', pd[0], pd[1], pd[2], 0.14, 0.11, 0.14, { ry, uvScale: 0.6, priority: 0.42, skip: 32 });
  }
}

// ============================================================================
// Main Builder Entrypoint
// ============================================================================
export function buildConservatoryGeometryData() {
  const cfg = CONSERVATORY_CONFIG;
  const b = new ConservatoryBuilder();
  const rng = createRng(1890075); // Debussy's Suite bergamasque, L. 75 (1890)

  const {
    floorY, wainscotTopY, corniceBotY, corniceTopY, ceilingY,
    roomMinX, roomMaxX, roomMinZ, roomMaxZ
  } = cfg;

  // --------------------------------------------------------------------------
  // 1. AGED HERRINGBONE WALNUT PARQUET FLOOR (tesselated into crisp UV2 bays)
  // --------------------------------------------------------------------------
  const fxCols = 4;
  const fzRows = 4;
  const dx = (roomMaxX - roomMinX) / fxCols;
  const dz = (roomMaxZ - roomMinZ) / fzRows;

  for (let ix = 0; ix < fxCols; ix++) {
    for (let iz = 0; iz < fzRows; iz++) {
      const x0 = roomMinX + ix * dx;
      const x1 = x0 + dx;
      const z0 = roomMinZ + iz * dz;
      const z1 = z0 + dz;
      // Higher UV2 priority around the grand piano & moonlit central parquet!
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      const distCenter = Math.hypot(cx, cz + 1.5);
      const prio = distCenter < 5.5 ? 1.55 : 1.05;
      b.addQuad(
        'parquet',
        [x0, floorY, z1],
        [x1, floorY, z1],
        [x1, floorY, z0],
        [x0, floorY, z0],
        0.42,
        prio,
        [x0 * 0.42, z0 * 0.42]
      );
    }
  }

  // --------------------------------------------------------------------------
  // 2. BACK WALL (z = -7.4): 3 Tall Arched Mullioned French Conservatory Windows
  //    + Fluted Pilasters + Recessed Wainscoting + Back-Right Corner Alcove
  // --------------------------------------------------------------------------
  const backBayBounds = [
    [roomMinX, -2.80],  // Window 1 centered at -4.55
    [-2.80,     0.70],  // Window 2 centered at -1.05
    [ 0.70,     4.20]   // Window 3 centered at +2.45
  ];
  for (let i = 0; i < cfg.backWindows.length; i++) {
    const win = cfg.backWindows[i];
    const [bMin, bMax] = backBayBounds[i];
    buildArchedWindowBay(b, win.cx, bMin, bMax, roomMinZ, 'Z', cfg, rng);
  }

  // Back-Right Conservatory Corner Bay (x = +4.20 .. +8.40): Solid Plaster + Wainscoting + Blind Recessed Arch Niche
  buildWainscotingSegment(b, 4.20, roomMaxX, roomMinZ, '+Z', cfg);
  b.addQuad(
    'plaster',
    [4.20, wainscotTopY, roomMinZ],
    [roomMaxX, wainscotTopY, roomMinZ],
    [roomMaxX, corniceBotY, roomMinZ],
    [4.20, corniceBotY, roomMinZ],
    0.32,
    1.15
  );
  // Decorative shallow molded wall-frame panel on back-right plaster bay
  const frameMidX = 6.10;
  b.addBox('pilaster', frameMidX, 3.68, roomMinZ + 0.04, 2.30, 0.10, 0.08, { uvScale: 0.45, priority: 0.65, skip: 32 });
  b.addBox('pilaster', frameMidX, 0.25, roomMinZ + 0.04, 2.30, 0.10, 0.08, { uvScale: 0.45, priority: 0.65, skip: 32 });
  b.addBox('pilaster', frameMidX - 1.15, 1.96, roomMinZ + 0.04, 0.10, 3.42, 0.08, { uvScale: 0.45, priority: 0.65, skip: 32 });
  b.addBox('pilaster', frameMidX + 1.15, 1.96, roomMinZ + 0.04, 0.10, 3.42, 0.08, { uvScale: 0.45, priority: 0.65, skip: 32 });

  // Fluted Pilasters along Back Wall
  [-6.30, -2.80, 0.70, 4.20, 7.85].forEach((px) => {
    buildFlutedPilaster(b, px, roomMinZ, '+Z', cfg);
  });

  // --------------------------------------------------------------------------
  // 3. LEFT WALL (x = -7.6): 2 Tall Arched Conservatory Windows + Wainscoted Front Bay
  // --------------------------------------------------------------------------
  buildArchedWindowBay(b, cfg.leftWindows[0].cz, -6.05, -2.25, roomMinX, 'X', cfg, rng);
  buildArchedWindowBay(b, cfg.leftWindows[1].cz, -2.25,  1.55, roomMinX, 'X', cfg, rng);

  // Corner filler between back wall (z = -7.4) and left window 1 (-6.05)
  buildWainscotingSegment(b, roomMinZ, -6.05, roomMinX, '+X', cfg);
  b.addQuad('plaster', [roomMinX, wainscotTopY, -6.05], [roomMinX, wainscotTopY, roomMinZ], [roomMinX, corniceBotY, roomMinZ], [roomMinX, corniceBotY, -6.05], 0.32, 0.85);

  // Solid wainscoted plaster front-left wall (z = +1.55 .. +9.4)
  buildWainscotingSegment(b, 1.55, roomMaxZ, roomMinX, '+X', cfg);
  b.addQuad('plaster', [roomMinX, wainscotTopY, roomMaxZ], [roomMinX, wainscotTopY, 1.55], [roomMinX, corniceBotY, 1.55], [roomMinX, corniceBotY, roomMaxZ], 0.32, 0.85);

  // Fluted Pilasters along Left Wall
  [-6.05, -2.25, 1.55, 5.45].forEach((pz) => {
    buildFlutedPilaster(b, roomMinX, pz, '+X', cfg);
  });

  // --------------------------------------------------------------------------
  // 4. RIGHT WALL (x = +8.4): Enclosed Concert Hall Wainscoting + Pilasters + Plaster Bays
  //    (Catches diagonal window-mullion moonlight patches & warm candelabra glow!)
  // --------------------------------------------------------------------------
  buildWainscotingSegment(b, roomMinZ, roomMaxZ, roomMaxX, '-X', cfg);
  const rightSegments = [
    [roomMinZ, -2.25],
    [-2.25, 2.55],
    [2.55, roomMaxZ]
  ];
  for (const [z0, z1] of rightSegments) {
    b.addQuad(
      'plaster',
      [roomMaxX, wainscotTopY, z0],
      [roomMaxX, wainscotTopY, z1],
      [roomMaxX, corniceBotY, z1],
      [roomMaxX, corniceBotY, z0],
      0.32,
      1.10
    );
    // Classical molded panel frame on right plaster bays
    const zm = (z0 + z1) * 0.5;
    const fw = Math.min(2.6, (z1 - z0) - 1.3);
    if (fw > 1.2) {
      b.addBox('pilaster', roomMaxX - 0.04, 3.68, zm, 0.08, 0.10, fw, { uvScale: 0.45, priority: 0.6, skip: 1 });
      b.addBox('pilaster', roomMaxX - 0.04, 0.25, zm, 0.08, 0.10, fw, { uvScale: 0.45, priority: 0.6, skip: 1 });
      b.addBox('pilaster', roomMaxX - 0.04, 1.96, zm - fw * 0.5, 0.08, 3.42, 0.10, { uvScale: 0.45, priority: 0.6, skip: 1 });
      b.addBox('pilaster', roomMaxX - 0.04, 1.96, zm + fw * 0.5, 0.08, 3.42, 0.10, { uvScale: 0.45, priority: 0.6, skip: 1 });
    }
  }
  [-6.05, -2.25, 2.55, 6.80].forEach((pz) => {
    buildFlutedPilaster(b, roomMaxX, pz, '-X', cfg);
  });

  // --------------------------------------------------------------------------
  // 5. FRONT WALL (z = +9.4, behind cameras — encloses room for true multi-bounce GI!)
  // --------------------------------------------------------------------------
  buildWainscotingSegment(b, roomMinX, roomMaxX, roomMaxZ, '-Z', cfg);
  b.addQuad(
    'plaster',
    [roomMaxX, wainscotTopY, roomMaxZ],
    [roomMinX, wainscotTopY, roomMaxZ],
    [roomMinX, corniceBotY, roomMaxZ],
    [roomMaxX, corniceBotY, roomMaxZ],
    0.32,
    0.65
  );

  // --------------------------------------------------------------------------
  // 6. CRACKED PLASTER ENTABLATURE & DENTIL CORNICE + VAULTED CEILING & RUINED SKYLIGHT
  // --------------------------------------------------------------------------
  buildCorniceRun(b, roomMinX, roomMaxX, roomMinZ, '+Z', cfg, rng, true);
  buildCorniceRun(b, roomMinZ, roomMaxZ, roomMinX, '+X', cfg, rng, true);
  buildCorniceRun(b, roomMinZ, roomMaxZ, roomMaxX, '-X', cfg, rng, false);
  buildCorniceRun(b, roomMinX, roomMaxX, roomMaxZ, '-Z', cfg, rng, false);

  // Upper Clerestory Plaster Band between Cornice Top (+4.78) and Vaulted Ceiling (+6.95)
  b.addQuad('plaster', [roomMinX, corniceTopY, roomMinZ], [roomMaxX, corniceTopY, roomMinZ], [roomMaxX, ceilingY, roomMinZ], [roomMinX, ceilingY, roomMinZ], 0.30, 0.85);
  b.addQuad('plaster', [roomMinX, corniceTopY, roomMaxZ], [roomMinX, corniceTopY, roomMinZ], [roomMinX, ceilingY, roomMinZ], [roomMinX, ceilingY, roomMaxZ], 0.30, 0.75);
  b.addQuad('plaster', [roomMaxX, corniceTopY, roomMinZ], [roomMaxX, corniceTopY, roomMaxZ], [roomMaxX, ceilingY, roomMaxZ], [roomMaxX, ceilingY, roomMinZ], 0.30, 0.75);
  b.addQuad('plaster', [roomMaxX, corniceTopY, roomMaxZ], [roomMinX, corniceTopY, roomMaxZ], [roomMinX, ceilingY, roomMaxZ], [roomMaxX, ceilingY, roomMaxZ], 0.30, 0.55);

  // Coffered Ceiling with Partial Ruined Conservatory Skylight Bay over Back-Left Corner
  // Skylight opening: X in [-5.6, -0.4], Z in [-5.4, -1.2] (lets subtle moonlight zenith ambient in!)
  const skX0 = -5.6, skX1 = -0.4, skZ0 = -5.4, skZ1 = -1.2;
  // Ceiling panels surrounding the skylight opening (normal pointing DOWN -Y)
  const addCeil = (x0, x1, z0, z1, prio = 0.75) => {
    b.addQuad('cornice', [x0, ceilingY, z0], [x1, ceilingY, z0], [x1, ceilingY, z1], [x0, ceilingY, z1], 0.30, prio);
  };
  addCeil(roomMinX, roomMaxX, roomMinZ, skZ0, 0.7);
  addCeil(roomMinX, skX0,     skZ0,     skZ1, 0.7);
  addCeil(skX1,     roomMaxX, skZ0,     skZ1, 0.85);
  addCeil(roomMinX, roomMaxX, skZ1,     roomMaxZ, 0.75);

  // Coffered Plaster Ceiling Beams spanning across the conservatory
  [-4.2, -0.4, 3.6].forEach((bz) => {
    b.addBox('cornice', (roomMinX + roomMaxX) * 0.5, ceilingY - 0.18, bz, roomMaxX - roomMinX, 0.36, 0.34, { uvScale: 0.35, priority: 0.65, skip: 4 });
  });
  [-2.8, 0.7, 4.2].forEach((bx) => {
    b.addBox('cornice', bx, ceilingY - 0.16, (roomMinZ + roomMaxZ) * 0.5, 0.32, 0.32, roomMaxZ - roomMinZ, { uvScale: 0.35, priority: 0.65, skip: 4 });
  });

  // Iron skylight rafters crisscrossing the ruined glass skylight bay
  for (let i = 0; i <= 4; i++) {
    const sx = skX0 + (i / 4) * (skX1 - skX0);
    b.addBox('mullion', sx, ceilingY + 0.05, (skZ0 + skZ1) * 0.5, 0.08, 0.12, skZ1 - skZ0, { uvScale: 0.7, priority: 0.35 });
  }
  for (let j = 0; j <= 3; j++) {
    const sz = skZ0 + (j / 3) * (skZ1 - skZ0);
    b.addBox('mullion', (skX0 + skX1) * 0.5, ceilingY + 0.05, sz, skX1 - skX0, 0.12, 0.08, { uvScale: 0.7, priority: 0.35 });
  }

  // Subtle fallen weathered plaster cornice rubble fragments tucked near the back-left corner
  [
    [-6.15, floorY + 0.07, -6.35, 0.38, 0.14, 0.26, 0.42],
    [-5.72, floorY + 0.045, -6.58, 0.22, 0.09, 0.18, -0.65],
    [-6.55, floorY + 0.055, -5.92, 0.26, 0.11, 0.22, 1.12]
  ].forEach(([rx, ry, rz, sx, sy, sz, rot]) => {
    b.addBox('cornice', rx, ry, rz, sx, sy, sz, { ry: rot, uvScale: 0.6, priority: 0.45, skip: 8 });
  });

  // --------------------------------------------------------------------------
  // 7. WARM CANDLE / AMBER MUSIC-DESK EMITTERS & CORNER CANDELABRA (Baked into GI!)
  // --------------------------------------------------------------------------
  for (const [cx, cy, cz] of cfg.musicDeskCandles) {
    b.addEmissivePrism('candle_glow', cx, cy, cz, 0.085, 0.18);
  }
  const [ccx, ccy, ccz] = cfg.cornerCandelabra;
  b.addEmissivePrism('candelabra_glow', ccx, ccy + 0.14, ccz, 0.075, 0.17);
  b.addEmissivePrism('candelabra_glow', ccx - 0.20, ccy + 0.08, ccz + 0.05, 0.062, 0.15);
  b.addEmissivePrism('candelabra_glow', ccx + 0.20, ccy + 0.08, ccz - 0.05, 0.062, 0.15);

  // --------------------------------------------------------------------------
  // 8. BAKER-ONLY GRAND PIANO BODY PROXY (Casts realistic GI contact shadow onto
  //    parquet floor & populates L1 SH probes with warm spruce/ivory bounce!)
  // --------------------------------------------------------------------------
  const keySpan = 8.07;
  const halfW = keySpan * 0.5;
  b.addBox('piano_proxy_lacquer', 0, -0.22, 0.15, keySpan + 0.9, 0.34, 2.2, {});
  b.addBox('piano_proxy_lacquer', 0, 0.25, -0.74, keySpan + 0.6, 0.64, 0.18, {});
  b.addBox('piano_proxy_lacquer', -halfW - 0.34, 0.04, -3.08, 0.24, 0.42, 4.7, {});
  b.addBox('piano_proxy_lacquer',  halfW + 0.34, 0.04, -3.08, 0.24, 0.42, 4.7, {});
  b.addBox('piano_proxy_lacquer', 0, 0.04, -5.36, keySpan + 0.92, 0.42, 0.24, {});
  b.addBox('piano_proxy_spruce',  0, -0.15, -3.10, keySpan + 0.7, 0.14, 4.6, {});
  b.addBox('piano_proxy_ivory',   0, 0.04, 0.16, keySpan, 0.16, 1.52, {});
  // Grand piano legs & pedal lyre proxies
  b.addBox('piano_proxy_lacquer', -halfW + 0.12, -0.96, 0.20, 0.24, 1.18, 0.24, {});
  b.addBox('piano_proxy_lacquer',  halfW - 0.12, -0.96, 0.20, 0.24, 1.18, 0.24, {});
  b.addBox('piano_proxy_lacquer', -0.35, -0.96, -4.65, 0.26, 1.18, 0.26, {});
  b.addBox('piano_proxy_lacquer', 0, -0.96, -0.42, 0.56, 1.10, 0.16, {});

  // Pack all lightmapped charts cleanly into a 1024x1024 non-overlapping UV2 atlas
  const atlasStats = b.packUV2Atlas(1024, 5);

  const groupsOut = {};
  for (const [key, g] of Object.entries(b.groups)) {
    if (g.idx.length === 0) continue;
    const mp = MATERIAL_PROPS[key];
    groupsOut[key] = {
      positions: new Float32Array(g.pos),
      normals: new Float32Array(g.norm),
      uvs: new Float32Array(g.uv),
      uv2s: new Float32Array(g.uv2),
      indices: new Uint32Array(g.idx),
      albedo: mp.albedo,
      emissive: mp.emissive,
      flags: mp.flags,
      bakeOnly: Boolean(mp.bakeOnly)
    };
  }

  return {
    groups: groupsOut,
    atlasStats,
    config: cfg
  };
}
