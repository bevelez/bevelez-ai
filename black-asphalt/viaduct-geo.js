// BLACK ASPHALT: WRECKAGE — Zero-Dependency Brutalist Viaduct Geometry & Non-Overlapping UV2 Lightmap Atlas
// Shared by BOTH `arena.js` (browser WebGL2 Three.js) and `bake-scene.mjs` (Apple JSC C++20 GI exporter),
// guaranteeing 100% bit-exact vertex, normal, and UV2 lightmap chart parity between bake and runtime.

export const ARENA_HALF = 74.0;
export const ARENA_CHAMFER = 118.0;

// Shared C++20 Multi-Bounce GI Bake Parameters (Nocturnal Dusk Sky + Overhead Sodium-Vapor Floodlights)
export const GI_BAKE_CONFIG = {
  lmWidth: 1024,
  lmHeight: 1024,
  lmSamples: 128,
  maxBounces: 3,
  probeDims: [24, 10, 24],
  probeSamples: 128,
  probeMin: [-72.0, 0.35, -72.0],
  probeMax: [72.0, 16.5, 72.0],
  // Aligned with arena.js moonlight direction (-34, 58, -40) -> normalized
  sunDir: [-0.4326, 0.7380, -0.5089],
  // Cool nocturnal twilight/moonlight casting indigo-blue architectural bounce
  sunRadiance: [0.68, 0.96, 1.62],
  // Deep stormy twilight zenith + warm distant sodium-vapor city horizon mist
  skyZenith: [0.065, 0.115, 0.255],
  skyHorizon: [0.46, 0.26, 0.14],
  skyGround: [0.06, 0.05, 0.05],
  sunAngularRadius: 0.065
};

// --- Minimal Pure-JS 4x4 Column-Major Transform & Normal Math ---
function makeMat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  // Euler order 'YXZ' (matches Three.js Euler(rx, ry, rz, 'YXZ'))
  const cx = Math.cos(rx), sinx = Math.sin(rx);
  const cy = Math.cos(ry), siny = Math.sin(ry);
  const cz = Math.cos(rz), sinz = Math.sin(rz);

  const m00 = cy * cz + siny * sinx * sinz;
  const m01 = cz * siny * sinx - cy * sinz;
  const m02 = cx * siny;

  const m10 = cx * sinz;
  const m11 = cx * cz;
  const m12 = -sinx;

  const m20 = cy * sinx * sinz - cz * siny;
  const m21 = cy * cz * sinx + siny * sinz;
  const m22 = cy * cx;

  // Column-major 4x4
  return new Float32Array([
    m00 * sx, m10 * sx, m20 * sx, 0,
    m01 * sy, m11 * sy, m21 * sy, 0,
    m02 * sz, m12 * sz, m22 * sz, 0,
    x,        y,        z,        1
  ]);
}

function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8]  * z + m[12],
    m[1] * x + m[5] * y + m[9]  * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ];
}

function transformNormal(m, nx, ny, nz) {
  // For uniform / rigid transforms (all our architectural parts have sx=sy=sz=1), upper 3x3 is orthonormal
  const rx = m[0] * nx + m[4] * ny + m[8]  * nz;
  const ry = m[1] * nx + m[5] * ny + m[9]  * nz;
  const rz = m[2] * nx + m[6] * ny + m[10] * nz;
  const len = Math.hypot(rx, ry, rz);
  return len > 1e-8 ? [rx / len, ry / len, rz / len] : [0, 1, 0];
}

// --- Robust 2D Ear-Clipping Triangulator for Non-Convex CCW Profiles ---
function cross2D(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function pointInTri2D(px, py, ax, ay, bx, by, cx, cy) {
  const c1 = cross2D(ax, ay, bx, by, px, py);
  const c2 = cross2D(bx, by, cx, cy, px, py);
  const c3 = cross2D(cx, cy, ax, ay, px, py);
  return c1 >= -1e-6 && c2 >= -1e-6 && c3 >= -1e-6;
}

function triangulateCCW(pts) {
  const n = pts.length;
  if (n < 3) return [];
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const tris = [];
  let guard = n * n + 16;

  while (idx.length > 3 && guard-- > 0) {
    let earFound = false;
    const m = idx.length;
    for (let i = 0; i < m; i++) {
      const prev = idx[(i + m - 1) % m];
      const curr = idx[i];
      const next = idx[(i + 1) % m];
      const [ax, ay] = pts[prev];
      const [bx, by] = pts[curr];
      const [cx, cy] = pts[next];

      if (cross2D(ax, ay, bx, by, cx, cy) <= 1e-7) continue;

      let contains = false;
      for (let j = 0; j < m; j++) {
        const k = idx[j];
        if (k === prev || k === curr || k === next) continue;
        if (pointInTri2D(pts[k][0], pts[k][1], ax, ay, bx, by, cx, cy)) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        tris.push([prev, curr, next]);
        idx.splice(i, 1);
        earFound = true;
        break;
      }
    }
    if (!earFound) break;
  }
  if (idx.length === 3) {
    tris.push([idx[0], idx[1], idx[2]]);
  }
  return tris;
}

// --- Chamfered Rectangle 2D Profile (CCW) ---
function chamferRectProfile(width, height, bevel = 0.14) {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const b = Math.min(bevel, hw * 0.35, hh * 0.35);
  return [
    [-hw + b, -hh],
    [ hw - b, -hh],
    [ hw,     -hh + b],
    [ hw,      hh - b],
    [ hw - b,  hh],
    [-hw + b,  hh],
    [-hw,      hh - b],
    [-hw,     -hh + b]
  ];
}

// --- Battered Brutalist Blast Wall 2D Profile (CCW, inward face toward +X) ---
const BLAST_WALL_PROFILE = [
  [-1.35, 0.0],
  [ 1.10, 0.0],
  [ 0.82, 0.65],
  [ 0.45, 1.35],
  [ 0.68, 4.65],
  [ 1.25, 5.15],
  [ 1.25, 6.20],
  [-1.35, 6.20]
];

// --- Shelf Bin Packer for Clean Non-Overlapping UV2 Lightmap Charts ---
class UV2AtlasBuilder {
  constructor(atlasSize = 1024, paddingPx = 4) {
    this.atlasSize = atlasSize;
    this.paddingPx = paddingPx;
    this.charts = []; // { id, worldW, worldH, priority, verts: [{pos, norm, uv1, localU, localV}] }
  }

  addChart(worldW, worldH, priority = 1.0) {
    const chart = {
      id: this.charts.length,
      worldW: Math.max(0.05, worldW),
      worldH: Math.max(0.05, worldH),
      priority,
      positions: [],
      normals: [],
      uv1s: [],
      localUVs: [],
      indices: [],
      // Packed pixel rect filled by pack()
      px: 0, py: 0, pw: 0, ph: 0, rotated: false,
      u0: 0, v0: 0, u1: 0, v1: 0
    };
    this.charts.push(chart);
    return chart;
  }

  pushVertex(chart, pos, norm, uv1, lu, lv) {
    const idx = chart.positions.length / 3;
    chart.positions.push(pos[0], pos[1], pos[2]);
    chart.normals.push(norm[0], norm[1], norm[2]);
    chart.uv1s.push(uv1[0], uv1[1]);
    chart.localUVs.push(lu, lv);
    return idx;
  }

  pushTri(chart, i0, i1, i2) {
    chart.indices.push(i0, i1, i2);
  }

  // Binary search for maximum global texels-per-meter scale that packs every chart with zero overlap!
  pack(fixedCharts = []) {
    const S = this.atlasSize;
    const pad = this.paddingPx;

    // Reserve any fixed-size charts (e.g. dedicated asphalt deck chart) at bottom-left corner
    let fixedArea = 0;
    for (const fc of fixedCharts) {
      fixedArea += (fc.pw + pad) * (fc.ph + pad);
    }

    const tryPack = (texPerMeter) => {
      // Build placement items (prefer wide orientation for skyline/shelf packing)
      const items = [];
      for (const ch of this.charts) {
        if (ch.indices.length === 0) continue;
        const sc = texPerMeter * ch.priority;
        const wRaw = Math.max(4, Math.ceil(ch.worldW * sc));
        const hRaw = Math.max(4, Math.ceil(ch.worldH * sc));
        // Orient taller-side horizontally (pw >= ph) unless height fits better
        let pw = wRaw, ph = hRaw, rotated = false;
        if (ph > pw) {
          pw = hRaw; ph = wRaw; rotated = true;
        }
        if (pw + pad * 2 > S || ph + pad * 2 > S) return null;
        items.push({ ch, pw, ph, rotated });
      }

      // Add fixed charts first as locked rects
      const placed = [];
      const rects = []; // occupied rectangles [x, y, w, h] including padding

      // Simple deterministic MaxRects-FreeList packer (handles both fixed corner charts & mixed aspect ratios cleanly!)
      // Start with one free rect covering [pad, pad, S - 2*pad, S - 2*pad]
      let freeRects = [{ x: pad, y: pad, w: S - pad * 2, h: S - pad * 2 }];

      const splitFreeRects = (used) => {
        const next = [];
        for (let i = 0; i < freeRects.length; i++) {
          const fr = freeRects[i];
          // No overlap?
          if (
            used.x >= fr.x + fr.w ||
            used.x + used.w <= fr.x ||
            used.y >= fr.y + fr.h ||
            used.y + used.h <= fr.y
          ) {
            next.push(fr);
            continue;
          }
          // Split into up to 4 non-overlapping sub-rects around `used`
          if (used.x > fr.x) {
            next.push({ x: fr.x, y: fr.y, w: used.x - fr.x, h: fr.h });
          }
          if (used.x + used.w < fr.x + fr.w) {
            next.push({ x: used.x + used.w, y: fr.y, w: (fr.x + fr.w) - (used.x + used.w), h: fr.h });
          }
          if (used.y > fr.y) {
            next.push({ x: fr.x, y: fr.y, w: fr.w, h: used.y - fr.y });
          }
          if (used.y + used.h < fr.y + fr.h) {
            next.push({ x: fr.x, y: used.y + used.h, w: fr.w, h: (fr.y + fr.h) - (used.y + used.h) });
          }
        }
        // Prune fully contained free rectangles
        const pruned = [];
        for (let i = 0; i < next.length; i++) {
          const a = next[i];
          if (a.w < 4 || a.h < 4) continue;
          let contained = false;
          for (let j = 0; j < next.length; j++) {
            if (i === j) continue;
            const b = next[j];
            if (a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h) {
              if (a.w < b.w || a.h < b.h || j < i) {
                contained = true;
                break;
              }
            }
          }
          if (!contained) pruned.push(a);
        }
        freeRects = pruned;
      };

      const placeRect = (pw, ph, allowRotate = true) => {
        let bestScore1 = 1e9;
        let bestScore2 = 1e9;
        let best = null;
        const needW = pw + pad;
        const needH = ph + pad;

        for (let i = 0; i < freeRects.length; i++) {
          const fr = freeRects[i];
          // Unrotated
          if (needW <= fr.w && needH <= fr.h) {
            const shortSide = Math.min(fr.w - needW, fr.h - needH);
            const longSide = Math.max(fr.w - needW, fr.h - needH);
            if (shortSide < bestScore1 || (shortSide === bestScore1 && longSide < bestScore2)) {
              bestScore1 = shortSide;
              bestScore2 = longSide;
              best = { x: fr.x, y: fr.y, w: pw, h: ph, flipped: false };
            }
          }
          // Rotated 90 deg
          if (allowRotate && needH <= fr.w && needW <= fr.h) {
            const shortSide = Math.min(fr.w - needH, fr.h - needW);
            const longSide = Math.max(fr.w - needH, fr.h - needW);
            if (shortSide < bestScore1 || (shortSide === bestScore1 && longSide < bestScore2)) {
              bestScore1 = shortSide;
              bestScore2 = longSide;
              best = { x: fr.x, y: fr.y, w: ph, h: pw, flipped: true };
            }
          }
        }
        if (!best) return null;
        splitFreeRects({ x: best.x, y: best.y, w: best.w + pad, h: best.h + pad });
        return best;
      };

      // Place fixed charts first (e.g. asphalt deck)
      const fixedPlacements = [];
      for (const fc of fixedCharts) {
        const res = placeRect(fc.pw, fc.ph, false);
        if (!res) return null;
        fixedPlacements.push({ fc, res });
      }

      // Sort dynamic charts by max(pw, ph) desc, then area desc
      items.sort((a, b) => {
        const ma = Math.max(a.pw, a.ph);
        const mb = Math.max(b.pw, b.ph);
        if (mb !== ma) return mb - ma;
        return (b.pw * b.ph) - (a.pw * a.ph);
      });

      for (const it of items) {
        const res = placeRect(it.pw, it.ph, true);
        if (!res) return null;
        placed.push({
          ch: it.ch,
          px: res.x,
          py: res.y,
          pw: res.w,
          ph: res.h,
          rotated: it.rotated !== res.flipped
        });
      }

      return { placed, fixedPlacements, texPerMeter };
    };

    // Binary search for maximal texelsPerMeter (14 iterations -> sub-0.005 precision)
    let lo = 0.5;
    let hi = 12.0;
    let best = null;
    for (let iter = 0; iter < 15; iter++) {
      const mid = (lo + hi) * 0.5;
      const attempt = tryPack(mid);
      if (attempt) {
        best = attempt;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    if (!best) {
      best = tryPack(0.5);
      if (!best) throw new Error('[viaduct-geo] UV2 atlas packing failed even at 0.5 texels/m');
    }

    // Apply half-texel inset inside each chart rect so bilinear filtering never bleeds outside chart
    let usedTexels = 0;
    for (const { fc, res } of best.fixedPlacements) {
      fc.px = res.x;
      fc.py = res.y;
      fc.pw = res.w;
      fc.ph = res.h;
      fc.u0 = (res.x + 0.5) / S;
      fc.v0 = (res.y + 0.5) / S;
      fc.u1 = (res.x + res.w - 0.5) / S;
      fc.v1 = (res.y + res.h - 0.5) / S;
      usedTexels += res.w * res.h;
    }

    for (const p of best.placed) {
      const ch = p.ch;
      ch.px = p.px;
      ch.py = p.py;
      ch.pw = p.pw;
      ch.ph = p.ph;
      ch.rotated = p.rotated;
      ch.u0 = (p.px + 0.5) / S;
      ch.v0 = (p.py + 0.5) / S;
      ch.u1 = (p.px + p.pw - 0.5) / S;
      ch.v1 = (p.py + p.ph - 0.5) / S;
      usedTexels += p.pw * p.ph;
    }

    // Assemble final flat TypedArrays for the concrete mesh
    let totalVerts = 0;
    let totalIndices = 0;
    for (const ch of this.charts) {
      totalVerts += ch.positions.length / 3;
      totalIndices += ch.indices.length;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const uv2s = new Float32Array(totalVerts * 2);
    const indices = new Uint32Array(totalIndices);

    let vOff = 0;
    let iOff = 0;
    for (const ch of this.charts) {
      const nV = ch.positions.length / 3;
      if (nV === 0) continue;
      for (let i = 0; i < nV; i++) {
        positions[(vOff + i) * 3 + 0] = ch.positions[i * 3 + 0];
        positions[(vOff + i) * 3 + 1] = ch.positions[i * 3 + 1];
        positions[(vOff + i) * 3 + 2] = ch.positions[i * 3 + 2];

        normals[(vOff + i) * 3 + 0] = ch.normals[i * 3 + 0];
        normals[(vOff + i) * 3 + 1] = ch.normals[i * 3 + 1];
        normals[(vOff + i) * 3 + 2] = ch.normals[i * 3 + 2];

        uvs[(vOff + i) * 2 + 0] = ch.uv1s[i * 2 + 0];
        uvs[(vOff + i) * 2 + 1] = ch.uv1s[i * 2 + 1];

        const lu = ch.localUVs[i * 2 + 0];
        const lv = ch.localUVs[i * 2 + 1];
        const su = ch.rotated ? lv : lu;
        const sv = ch.rotated ? lu : lv;
        uv2s[(vOff + i) * 2 + 0] = ch.u0 + su * (ch.u1 - ch.u0);
        uv2s[(vOff + i) * 2 + 1] = ch.v0 + sv * (ch.v1 - ch.v0);
      }
      for (let k = 0; k < ch.indices.length; k++) {
        indices[iOff + k] = ch.indices[k] + vOff;
      }
      vOff += nV;
      iOff += ch.indices.length;
    }

    return {
      positions,
      normals,
      uvs,
      uv2s,
      indices,
      stats: {
        atlasSize: S,
        chartCount: best.placed.length + fixedCharts.length,
        texelsPerMeter: best.texPerMeter,
        utilization: usedTexels / (S * S),
        vertexCount: totalVerts,
        triCount: totalIndices / 3
      }
    };
  }
}

/**
 * Adds a 2D CCW profile extruded along local Z in [-depth/2, +depth/2], transformed by `mat`.
 * Unfolds contiguous profile edge groups into clean, zero-overlap rectangular UV2 charts!
 *
 * opts:
 *   splitZ: number of lengthwise segments (splits 148m girders into 2..3 cleaner charts!)
 *   capPriority: UV2 priority for Z end caps (0 to skip invisible caps embedded in walls)
 *   segmentPriority(segIdx, localOutNormal): returns UV2 density weight per profile edge
 *   uv1Scale: tiling scale for architectural concrete UV1
 */
function addExtrudedElement(atlas, profile, depth, mat, opts = {}) {
  const splitZ = Math.max(1, opts.splitZ || 1);
  const capPriority = opts.capPriority ?? 0.35;
  const uv1Scale = opts.uv1Scale ?? 0.20;
  const segPrioFn = opts.segmentPriority || (() => 1.0);
  const includeCaps = opts.includeCaps !== false;

  const n = profile.length;
  const segLens = [];
  const segNorms = [];
  const segPrios = [];
  for (let i = 0; i < n; i++) {
    const p0 = profile[i];
    const p1 = profile[(i + 1) % n];
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    const nx = len > 1e-8 ? dy / len : 0;
    const ny = len > 1e-8 ? -dx / len : 1;
    segNorms.push([nx, ny]);
    segPrios.push(segPrioFn(i, [nx, ny]));
  }

  // Group contiguous edges with the same priority tier so visible faces unfold continuously
  // without seams across bevels, while hidden top/back faces pack into compact separate strips!
  const groups = [];
  let curGroup = null;
  for (let i = 0; i < n; i++) {
    const p = segPrios[i];
    if (!curGroup || Math.abs(curGroup.priority - p) > 0.05) {
      curGroup = { priority: p, segs: [i], totalLen: segLens[i] };
      groups.push(curGroup);
    } else {
      curGroup.segs.push(i);
      curGroup.totalLen += segLens[i];
    }
  }

  const segDepth = depth / splitZ;
  for (let sz = 0; sz < splitZ; sz++) {
    const z0 = -depth * 0.5 + sz * segDepth;
    const z1 = z0 + segDepth;

    for (const grp of groups) {
      const ch = atlas.addChart(grp.totalLen, segDepth, grp.priority);
      let sAcc = 0;
      for (const si of grp.segs) {
        const p0 = profile[si];
        const p1 = profile[(si + 1) % n];
        const sLen = segLens[si];
        const [lnx, lny] = segNorms[si];
        const wn = transformNormal(mat, lnx, lny, 0);

        const lu0 = sAcc / grp.totalLen;
        const lu1 = (sAcc + sLen) / grp.totalLen;

        const wA = transformPoint(mat, p0[0], p0[1], z0);
        const wB = transformPoint(mat, p1[0], p1[1], z0);
        const wC = transformPoint(mat, p1[0], p1[1], z1);
        const wD = transformPoint(mat, p0[0], p0[1], z1);

        const iA = atlas.pushVertex(ch, wA, wn, [sAcc * uv1Scale, z0 * uv1Scale], lu0, 0);
        const iB = atlas.pushVertex(ch, wB, wn, [(sAcc + sLen) * uv1Scale, z0 * uv1Scale], lu1, 0);
        const iC = atlas.pushVertex(ch, wC, wn, [(sAcc + sLen) * uv1Scale, z1 * uv1Scale], lu1, 1);
        const iD = atlas.pushVertex(ch, wD, wn, [sAcc * uv1Scale, z1 * uv1Scale], lu0, 1);

        atlas.pushTri(ch, iA, iB, iC);
        atlas.pushTri(ch, iA, iC, iD);

        sAcc += sLen;
      }
    }
  }

  // End caps at z = -depth/2 and z = +depth/2
  if (includeCaps && capPriority > 0) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const [px, py] of profile) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const spanX = Math.max(0.05, maxX - minX);
    const spanY = Math.max(0.05, maxY - minY);
    const capTris = triangulateCCW(profile);

    for (const side of [-1, 1]) {
      const z = side * depth * 0.5;
      const wn = transformNormal(mat, 0, 0, side);
      const ch = atlas.addChart(spanX, spanY, capPriority);
      const vertIds = [];
      for (let i = 0; i < n; i++) {
        const [px, py] = profile[i];
        const wp = transformPoint(mat, px, py, z);
        const lu = (px - minX) / spanX;
        const lv = (py - minY) / spanY;
        vertIds.push(atlas.pushVertex(ch, wp, wn, [px * uv1Scale, py * uv1Scale], lu, lv));
      }
      for (const [a, b, c] of capTris) {
        if (side > 0) atlas.pushTri(ch, vertIds[a], vertIds[b], vertIds[c]);
        else atlas.pushTri(ch, vertIds[a], vertIds[c], vertIds[b]);
      }
    }
  }
}

// --- Simple Pure-JS Box Collector for Static Steel & Emissive Fixtures ---
function createSimpleMeshCollector() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  function addBox(w, h, d, mat) {
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const faces = [
      { n: [ 1, 0, 0], pts: [[ hw, -hh,  hd], [ hw, -hh, -hd], [ hw,  hh, -hd], [ hw,  hh,  hd]] },
      { n: [-1, 0, 0], pts: [[-hw, -hh, -hd], [-hw, -hh,  hd], [-hw,  hh,  hd], [-hw,  hh, -hd]] },
      { n: [ 0, 1, 0], pts: [[-hw,  hh,  hd], [ hw,  hh,  hd], [ hw,  hh, -hd], [-hw,  hh, -hd]] },
      { n: [ 0,-1, 0], pts: [[-hw, -hh, -hd], [ hw, -hh, -hd], [ hw, -hh,  hd], [-hw, -hh,  hd]] },
      { n: [ 0, 0, 1], pts: [[-hw, -hh,  hd], [ hw, -hh,  hd], [ hw,  hh,  hd], [-hw,  hh,  hd]] },
      { n: [ 0, 0,-1], pts: [[ hw, -hh, -hd], [-hw, -hh, -hd], [-hw,  hh, -hd], [ hw,  hh, -hd]] }
    ];
    for (const f of faces) {
      const base = positions.length / 3;
      const wn = transformNormal(mat, f.n[0], f.n[1], f.n[2]);
      const fuv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let i = 0; i < 4; i++) {
        const wp = transformPoint(mat, f.pts[i][0], f.pts[i][1], f.pts[i][2]);
        positions.push(wp[0], wp[1], wp[2]);
        normals.push(wn[0], wn[1], wn[2]);
        uvs.push(fuv[i][0], fuv[i][1]);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  function finish() {
    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint32Array(indices)
    };
  }

  return { addBox, finish };
}

/**
 * Generates ALL static brutalist viaduct geometry + guaranteed non-overlapping 1024^2 UV2 atlas
 * for BOTH `arena.js` and `bake-scene.mjs`.
 */
export function buildViaductStaticData() {
  const atlas = new UV2AtlasBuilder(GI_BAKE_CONFIG.lmWidth, 4);
  const steel = createSimpleMeshCollector();
  const emissiveVisual = createSimpleMeshCollector();
  const bakeEmitters = []; // { v0, v1, v2, n, emissive } broad softboxes for clean 128spp C++ sodium GI!

  const addEmitterQuad = (cx, cy, cz, w, d, rotY, ny, emissiveRGB) => {
    const hw = w * 0.5, hd = d * 0.5;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const pts = [
      [-hw, -hd], [ hw, -hd], [ hw,  hd], [-hw,  hd]
    ].map(([lx, lz]) => [
      cx + lx * c + lz * s,
      cy,
      cz - lx * s + lz * c
    ]);
    const n = [0, ny, 0];
    if (ny < 0) {
      bakeEmitters.push({ v0: pts[0], v1: pts[2], v2: pts[1], n, emissive: emissiveRGB });
      bakeEmitters.push({ v0: pts[0], v1: pts[3], v2: pts[2], n, emissive: emissiveRGB });
    } else {
      bakeEmitters.push({ v0: pts[0], v1: pts[1], v2: pts[2], n, emissive: emissiveRGB });
      bakeEmitters.push({ v0: pts[0], v1: pts[2], v2: pts[3], n, emissive: emissiveRGB });
    }
  };

  const addWallEmitterQuad = (cx, cy, cz, span, h, rotY, emissiveRGB) => {
    const hs = span * 0.5, hh = h * 0.5;
    const dirX = -Math.sin(rotY);
    const dirZ = -Math.cos(rotY);
    const inX = Math.cos(rotY);
    const inZ = -Math.sin(rotY);
    const p0 = [cx - dirX * hs, cy - hh, cz - dirZ * hs];
    const p1 = [cx + dirX * hs, cy - hh, cz + dirZ * hs];
    const p2 = [cx + dirX * hs, cy + hh, cz + dirZ * hs];
    const p3 = [cx - dirX * hs, cy + hh, cz - dirZ * hs];
    const n = [inX, 0, inZ];
    bakeEmitters.push({ v0: p0, v1: p1, v2: p2, n, emissive: emissiveRGB });
    bakeEmitters.push({ v0: p0, v1: p2, v2: p3, n, emissive: emissiveRGB });
  };

  // --- 1. Octagonal Chamfered Perimeter Blast Walls + Upper Parapets + Buttress Piers ---
  const cDist = ARENA_CHAMFER - ARENA_HALF; // 44
  const diagSpan = (ARENA_HALF - cDist) * Math.SQRT2; // ~42.43
  const diagCenter = (ARENA_HALF + cDist) * 0.5; // 59

  const wallSpecs = [
    { x: 0, z: -ARENA_HALF, rotY: -Math.PI * 0.5, len: cDist * 2 + 2.2 },
    { x: 0, z:  ARENA_HALF, rotY:  Math.PI * 0.5, len: cDist * 2 + 2.2 },
    { x: -ARENA_HALF, z: 0, rotY: 0.0,            len: cDist * 2 + 2.2 },
    { x:  ARENA_HALF, z: 0, rotY: Math.PI,        len: cDist * 2 + 2.2 },
    { x: -diagCenter, z: -diagCenter, rotY: -Math.PI * 0.25, len: diagSpan + 2.4 },
    { x:  diagCenter, z: -diagCenter, rotY: -Math.PI * 0.75, len: diagSpan + 2.4 },
    { x:  diagCenter, z:  diagCenter, rotY:  Math.PI * 0.75, len: diagSpan + 2.4 },
    { x: -diagCenter, z:  diagCenter, rotY:  Math.PI * 0.25, len: diagSpan + 2.4 }
  ];

  const parapetProfile = chamferRectProfile(3.6, 1.9, 0.16);
  const buttressProfile = chamferRectProfile(2.3, 2.2, 0.15);

  for (const ws of wallSpecs) {
    const splitWall = ws.len > 60 ? 2 : 1;

    // Main beveled concrete battered blast wall (interior faces = 1.0, unseen back/bottom = 0.2)
    addExtrudedElement(atlas, BLAST_WALL_PROFILE, ws.len, makeMat4(ws.x, 0, ws.z, 0, ws.rotY, 0), {
      splitZ: splitWall,
      capPriority: 0.18,
      segmentPriority: (_i, [nx, ny]) => (nx > -0.4 && ny > -0.8 ? 1.0 : 0.2)
    });

    // Upper elevated concrete highway parapet overhang along top of wall
    addExtrudedElement(atlas, parapetProfile, ws.len + 1.0, makeMat4(ws.x, 10.6, ws.z, 0, ws.rotY, 0), {
      splitZ: splitWall,
      capPriority: 0.18,
      segmentPriority: (_i, [nx, ny]) => (nx > -0.35 && ny < 0.7 ? 0.9 : 0.22)
    });

    // Heavy buttress piers & steel drainage culvert bays spaced along wall
    const count = Math.max(3, Math.floor(ws.len / 14.5));
    const dirX = -Math.sin(ws.rotY);
    const dirZ = -Math.cos(ws.rotY);
    const inX = Math.cos(ws.rotY);
    const inZ = -Math.sin(ws.rotY);

    for (let i = 0; i <= count; i++) {
      const t = (i / count - 0.5) * (ws.len - 6.0);
      const bx = ws.x + dirX * t + inX * 0.55;
      const bz = ws.z + dirZ * t + inZ * 0.55;

      // Towering tapered buttress column supporting the elevated overpass deck (extruded vertically via rx = -PI/2)
      addExtrudedElement(
        atlas,
        buttressProfile,
        14.8,
        makeMat4(bx, 7.4, bz, -Math.PI * 0.5, ws.rotY, 0),
        {
          splitZ: 1,
          capPriority: 0.15,
          segmentPriority: (_k, [nx]) => (nx > -0.5 ? 0.82 : 0.22)
        }
      );

      if (i < count) {
        const tm = ((i + 0.5) / count - 0.5) * (ws.len - 6.0);
        const gx = ws.x + dirX * tm + inX * 1.18;
        const gz = ws.z + dirZ * tm + inZ * 1.18;
        steel.addBox(0.18, 0.95, 3.8, makeMat4(gx, 0.52, gz, 0, ws.rotY, 0));

        if (i % 2 === 0) {
          const ex = ws.x + dirX * tm + inX * 0.96;
          const ez = ws.z + dirZ * tm + inZ * 0.96;
          emissiveVisual.addBox(0.16, 0.22, 2.6, makeMat4(ex, 4.35, ez, 0, ws.rotY, 0));
          // Mid-wall warm amber culvert beacon emitter for rich wall-bounce GI!
          addWallEmitterQuad(
            ws.x + dirX * tm + inX * 1.12,
            4.35,
            ws.z + dirZ * tm + inZ * 1.12,
            3.4,
            0.9,
            ws.rotY,
            [11.5, 4.6, 1.05]
          );
        }
      }
    }
  }

  // --- 2. Monumental Overhead Brutalist Viaduct Overpass Arches & Cantilevered Ceiling Ribs ---
  const archZs = [-48, -16, 16, 48];
  const mainGirderProfile = chamferRectProfile(5.2, 2.8, 0.22);
  const stiffRibProfile = chamferRectProfile(1.2, 1.35, 0.12);
  const haunchProfile = chamferRectProfile(4.4, 2.4, 0.18);

  for (const az of archZs) {
    const spanX = az === -48 || az === 48 ? 132 : 148;

    // Main elevated viaduct box-girder deck spanning high overhead (local Z aligned with world X via ry = PI/2)
    addExtrudedElement(
      atlas,
      mainGirderProfile,
      spanX,
      makeMat4(0, 16.4, az, 0, Math.PI * 0.5, 0),
      {
        splitZ: 3,
        capPriority: 0.15,
        // Underside & vertical cheeks get high texel density; unseen roof top at y=17.8 gets compact density
        segmentPriority: (_k, [_nx, ny]) => (ny > 0.6 ? 0.22 : 1.0)
      }
    );

    // Underside coffered concrete stiffening ribs
    for (const zOff of [-1.7, 1.7]) {
      addExtrudedElement(
        atlas,
        stiffRibProfile,
        spanX - 8,
        makeMat4(0, 14.5, az + zOff, 0, Math.PI * 0.5, 0),
        {
          splitZ: 3,
          capPriority: 0.15,
          segmentPriority: (_k, [_nx, ny]) => (ny > 0.7 ? 0.18 : 0.85)
        }
      );
    }

    // Continuous subtle recessed overhead sodium light trough between stiffening ribs (casts rich sodium GI!)
    addEmitterQuad(0, 14.92, az, spanX - 24, 1.8, 0, -1, [9.5, 4.1, 0.95]);

    // Angled brutalist arch haunches springing from left/right perimeter walls
    const haunchX = spanX * 0.5 - 8.5;
    // Left haunch: rotated +0.52 around Z (in rotated frame, roll around X because ry = PI/2!)
    // Exact parity with original arena.js makeMat4(-haunchX, 11.4, az, 0, 0, 0.52):
    // Here profile is extruded along Z, so to align length=16 along local X with rz=±0.52, we transform via compound:
    // Wait: let's build haunch directly with profile in XY (width=16, height=2.4) extruded along Z (depth=4.4)!
    const haunchSideProfile = chamferRectProfile(16.0, 2.4, 0.18);
    addExtrudedElement(
      atlas,
      haunchSideProfile,
      4.4,
      makeMat4(-haunchX, 11.4, az, 0, 0, 0.52),
      {
        splitZ: 1,
        capPriority: 0.78,
        segmentPriority: () => 0.85
      }
    );
    addExtrudedElement(
      atlas,
      haunchSideProfile,
      4.4,
      makeMat4(haunchX, 11.4, az, 0, 0, -0.52),
      {
        splitZ: 1,
        capPriority: 0.78,
        segmentPriority: () => 0.85
      }
    );
  }

  // Longitudinal cross-viaduct concrete ceiling ribs framing the sky oculus
  const ribXs = [-48, -16, 16, 48];
  const longRibProfile = chamferRectProfile(3.6, 2.3, 0.18);
  for (const rx of ribXs) {
    const spanZ = rx === -48 || rx === 48 ? 132 : 148;
    addExtrudedElement(
      atlas,
      longRibProfile,
      spanZ,
      makeMat4(rx, 17.6, 0, 0, 0, 0),
      {
        splitZ: 3,
        capPriority: 0.15,
        segmentPriority: (_k, [_nx, ny]) => (ny > 0.65 ? 0.20 : 0.92)
      }
    );

    // Steel utility conduit trusses slung beneath longitudinal girders
    steel.addBox(0.45, 0.55, spanZ - 14, makeMat4(rx, 15.85, 0));
  }

  // --- 3. 16 Overhead Sodium-Vapor Floodlights + Concrete Coffer Baffles ---
  const lampCoords = [-48, -16, 16, 48];
  const lampPositions = [];
  const baffleProfile = chamferRectProfile(4.6, 0.95, 0.12);

  for (const lx of lampCoords) {
    for (const lz of lampCoords) {
      if (Math.abs(lx) + Math.abs(lz) > 106) continue;
      lampPositions.push({ x: lx, z: lz });

      // Concrete recessed ceiling coffer collar framing each overhead viaduct floodlight bay
      addExtrudedElement(
        atlas,
        baffleProfile,
        3.2,
        makeMat4(lx, 15.72, lz, 0, 0, 0),
        {
          splitZ: 1,
          capPriority: 0.55,
          segmentPriority: (_k, [_nx, ny]) => (ny > 0.7 ? 0.15 : 0.75)
        }
      );

      // Cantilevered steel floodlight fixture housing + mount
      steel.addBox(3.2, 0.55, 1.4, makeMat4(lx, 15.1, lz));
      steel.addBox(0.32, 1.4, 0.32, makeMat4(lx, 15.9, lz));

      // Blazing HDR sodium-vapor diffuser lens (visual)
      emissiveVisual.addBox(2.75, 0.16, 0.96, makeMat4(lx, 14.78, lz));

      // Broad C++ GI sodium-vapor floodlight softbox emitter (downward + gentle upward soffit scatter)
      // Large solid angle guarantees silky-smooth, zero-firefly 128spp 3-bounce sodium GI across the entire arena!
      addEmitterQuad(lx, 14.62, lz, 6.4, 4.0, 0, -1, [26.0, 11.2, 2.55]);
      // Gentle upward soffit bounce pad right below girder so overhead arch coffers glow warmly around lamps
      addEmitterQuad(lx, 14.32, lz, 4.2, 2.4, 0, 1, [6.5, 2.8, 0.65]);
    }
  }

  // --- 4. Distant Nocturnal Brutalist Megacity Skyline Outside Arena (Visual + Distant Horizon Silhouette) ---
  const skyline = createSimpleMeshCollector();
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + 0.08;
    const dist = 104 + ((i * 37) % 52);
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const bw = 11 + ((i * 19) % 18);
    const bd = 11 + ((i * 23) % 16);
    const bh = 32 + ((i * 41) % 68);
    skyline.addBox(bw, bh, bd, makeMat4(tx, bh * 0.5 - 2.0, tz, 0, ang, 0));

    if (i % 3 === 0) {
      emissiveVisual.addBox(
        bw * 0.45, 0.75, 0.75,
        makeMat4(tx - Math.cos(ang) * (bd * 0.52), bh * 0.78, tz - Math.sin(ang) * (bd * 0.52), 0, ang, 0)
      );
    }
  }

  // --- 5. Dedicated Fixed UV2 Chart for Flooded Asphalt Deck ([-76..76]^2 -> 320x320 texels!) ---
  const asphaltFixedChart = {
    pw: 320,
    ph: 320,
    px: 0, py: 0,
    u0: 0, v0: 0, u1: 1, v1: 1,
    minXZ: -76.0,
    maxXZ: 76.0
  };

  const concretePacked = atlas.pack([asphaltFixedChart]);

  return {
    concrete: concretePacked,
    steel: steel.finish(),
    emissiveVisual: emissiveVisual.finish(),
    skyline: skyline.finish(),
    bakeEmitters,
    lampPositions,
    asphaltUv2Rect: {
      u0: asphaltFixedChart.u0,
      v0: asphaltFixedChart.v0,
      u1: asphaltFixedChart.u1,
      v1: asphaltFixedChart.v1,
      minXZ: asphaltFixedChart.minXZ,
      maxXZ: asphaltFixedChart.maxXZ
    }
  };
}
