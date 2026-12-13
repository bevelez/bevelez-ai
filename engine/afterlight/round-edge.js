// round-edge.js — Analytic Beveled-Edge Margin Attribute Generator for Afterlight WebGL2
// Scans coplanar face islands on indexed or non-indexed BufferGeometry and attaches
// `attribute vec4 aMargins` storing distances (in meters) to the 4 edges of each face
// so fragment shaders can analytically roll normals via dFdx/dFdy(vMargins) with ZERO topology changes!

import * as THREE from 'three';

const LARGE_MARGIN = 10.0; // meters: suppresses bevel rolling on smooth interior seams

function qPosKey(x, y, z) {
  return `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;
}

function edgeKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Computes and attaches `aMargins` (BufferAttribute, itemSize=4, distances in meters to
 * the 4 edges of each coplanar face island) onto `geometry` without modifying topology.
 *
 * @param {THREE.BufferGeometry} geometry
 * @param {object} [opts]
 * @param {number[]|THREE.Vector3} [opts.scale] - Optional object scale [sx,sy,sz] to convert local units into meters
 * @param {number} [opts.coplanarDot=0.965] - Cosine threshold to merge coplanar triangles into one face
 * @param {number} [opts.smoothEdgeDot=0.72] - Cosine threshold above which adjacent islands are treated as smooth (no crease bevel)
 * @param {number} [opts.maxMargin=10.0] - Clamp ceiling in meters for open/smooth edges
 * @returns {THREE.BufferGeometry}
 */
export function applyRoundEdgeMargins(geometry, opts = {}) {
  const posAttr = geometry?.attributes?.position;
  if (!posAttr || !posAttr.array) return geometry;

  const coplanarDot = opts.coplanarDot ?? 0.965;
  const smoothEdgeDot = opts.smoothEdgeDot ?? 0.72;
  const maxMargin = opts.maxMargin ?? LARGE_MARGIN;

  let sx = 1, sy = 1, sz = 1;
  if (opts.scale) {
    if (Array.isArray(opts.scale)) {
      sx = Math.abs(opts.scale[0] ?? 1);
      sy = Math.abs(opts.scale[1] ?? 1);
      sz = Math.abs(opts.scale[2] ?? 1);
    } else if (typeof opts.scale.x === 'number') {
      sx = Math.abs(opts.scale.x);
      sy = Math.abs(opts.scale.y);
      sz = Math.abs(opts.scale.z);
    }
  }

  const posArr = posAttr.array;
  const vertCount = posAttr.count;
  const indexAttr = geometry.index;
  const idxArr = indexAttr ? indexAttr.array : null;
  const numTris = Math.floor((idxArr ? idxArr.length : vertCount) / 3);
  if (numTris <= 0) {
    const fallback = new Float32Array(vertCount * 4).fill(maxMargin);
    geometry.setAttribute('aMargins', new THREE.BufferAttribute(fallback, 4));
    return geometry;
  }

  // Scaled metric vertex positions & quantized spatial IDs (pairs non-indexed seams too!)
  const vx = new Float32Array(vertCount);
  const vy = new Float32Array(vertCount);
  const vz = new Float32Array(vertCount);
  const vSpatialId = new Int32Array(vertCount);
  const spatialMap = new Map();
  let nextSpatialId = 0;

  for (let i = 0; i < vertCount; i++) {
    const o = i * 3;
    const x = posArr[o] * sx;
    const y = posArr[o + 1] * sy;
    const z = posArr[o + 2] * sz;
    vx[i] = x; vy[i] = y; vz[i] = z;
    const key = qPosKey(x, y, z);
    let sid = spatialMap.get(key);
    if (sid === undefined) {
      sid = nextSpatialId++;
      spatialMap.set(key, sid);
    }
    vSpatialId[i] = sid;
  }

  // Compute triangle normals, plane offsets, and spatial edge -> triangle adjacency
  const triNx = new Float32Array(numTris);
  const triNy = new Float32Array(numTris);
  const triNz = new Float32Array(numTris);
  const triD  = new Float32Array(numTris);
  const edgeToTris = new Map();

  for (let t = 0; t < numTris; t++) {
    const i0 = idxArr ? idxArr[t * 3]     : t * 3;
    const i1 = idxArr ? idxArr[t * 3 + 1] : t * 3 + 1;
    const i2 = idxArr ? idxArr[t * 3 + 2] : t * 3 + 2;

    const e1x = vx[i1] - vx[i0], e1y = vy[i1] - vy[i0], e1z = vz[i1] - vz[i0];
    const e2x = vx[i2] - vx[i0], e2y = vy[i2] - vy[i0], e2z = vz[i2] - vz[i0];
    const gx = e1y * e2z - e1z * e2y;
    const gy = e1z * e2x - e1x * e2z;
    const gz = e1x * e2y - e1y * e2x;
    const gl = Math.hypot(gx, gy, gz);
    if (gl > 1e-10) {
      triNx[t] = gx / gl; triNy[t] = gy / gl; triNz[t] = gz / gl;
    } else {
      triNx[t] = 0; triNy[t] = 1; triNz[t] = 0;
    }
    triD[t] = triNx[t] * vx[i0] + triNy[t] * vy[i0] + triNz[t] * vz[i0];

    const s0 = vSpatialId[i0], s1 = vSpatialId[i1], s2 = vSpatialId[i2];
    const eks = [edgeKey(s0, s1), edgeKey(s1, s2), edgeKey(s2, s0)];
    for (let k = 0; k < 3; k++) {
      let arr = edgeToTris.get(eks[k]);
      if (!arr) { arr = []; edgeToTris.set(eks[k], arr); }
      arr.push(t);
    }
  }

  // Flood-fill coplanar connected triangles into planar face islands
  const triIsland = new Int32Array(numTris).fill(-1);
  const islands = [];

  for (let t = 0; t < numTris; t++) {
    if (triIsland[t] !== -1) continue;
    const islId = islands.length;
    const queue = [t];
    triIsland[t] = islId;

    const seedNx = triNx[t], seedNy = triNy[t], seedNz = triNz[t];
    const seedD = triD[t];

    for (let q = 0; q < queue.length; q++) {
      const cur = queue[q];
      const i0 = idxArr ? idxArr[cur * 3]     : cur * 3;
      const i1 = idxArr ? idxArr[cur * 3 + 1] : cur * 3 + 1;
      const i2 = idxArr ? idxArr[cur * 3 + 2] : cur * 3 + 2;
      const s0 = vSpatialId[i0], s1 = vSpatialId[i1], s2 = vSpatialId[i2];
      const eks = [edgeKey(s0, s1), edgeKey(s1, s2), edgeKey(s2, s0)];

      for (let k = 0; k < 3; k++) {
        const adj = edgeToTris.get(eks[k]);
        if (!adj) continue;
        for (let a = 0; a < adj.length; a++) {
          const nt = adj[a];
          if (triIsland[nt] !== -1) continue;
          const ndot = seedNx * triNx[nt] + seedNy * triNy[nt] + seedNz * triNz[nt];
          if (ndot < coplanarDot) continue;
          const ni0 = idxArr ? idxArr[nt * 3] : nt * 3;
          const pDist = Math.abs(seedNx * vx[ni0] + seedNy * vy[ni0] + seedNz * vz[ni0] - seedD);
          if (pDist > 2e-3) continue;
          triIsland[nt] = islId;
          queue.push(nt);
        }
      }
    }

    islands.push({
      id: islId,
      tris: queue,
      nx: seedNx,
      ny: seedNy,
      nz: seedNz,
    });
  }

  // Output vec4 margins per vertex (initialized to maxMargin; takes min across faces if welded)
  const margins = new Float32Array(vertCount * 4);
  margins.fill(maxMargin);
  const vertWritten = new Uint8Array(vertCount);

  for (let islIdx = 0; islIdx < islands.length; islIdx++) {
    const isl = islands[islIdx];
    const { tris, nx, ny, nz } = isl;

    // Count spatial edge occurrences within this island to isolate boundary edges
    const islEdgeMap = new Map();
    const vertIndices = new Set();

    for (let ti = 0; ti < tris.length; ti++) {
      const t = tris[ti];
      const v0 = idxArr ? idxArr[t * 3]     : t * 3;
      const v1 = idxArr ? idxArr[t * 3 + 1] : t * 3 + 1;
      const v2 = idxArr ? idxArr[t * 3 + 2] : t * 3 + 2;
      vertIndices.add(v0); vertIndices.add(v1); vertIndices.add(v2);

      const pairs = [[v0, v1], [v1, v2], [v2, v0]];
      for (let k = 0; k < 3; k++) {
        const a = pairs[k][0], b = pairs[k][1];
        const ek = edgeKey(vSpatialId[a], vSpatialId[b]);
        let rec = islEdgeMap.get(ek);
        if (!rec) {
          islEdgeMap.set(ek, { a, b, ek, count: 1 });
        } else {
          rec.count++;
        }
      }
    }

    // Collect true boundary edges + classify whether each boundary edge is sharp or smooth
    const boundaryEdges = [];
    let longestLenSq = -1;
    let mainUx = 1, mainUy = 0, mainUz = 0;

    for (const rec of islEdgeMap.values()) {
      if (rec.count !== 1) continue; // interior diagonal of quad / face

      // Check dihedral angle to neighboring island across this edge
      let isSmooth = false;
      const adj = edgeToTris.get(rec.ek);
      if (adj && adj.length >= 2) {
        for (let i = 0; i < adj.length; i++) {
          const nt = adj[i];
          if (triIsland[nt] === isl.id) continue;
          const nd = nx * triNx[nt] + ny * triNy[nt] + nz * triNz[nt];
          if (nd >= smoothEdgeDot) {
            isSmooth = true;
            break;
          }
        }
      }

      const dx = vx[rec.b] - vx[rec.a];
      const dy = vy[rec.b] - vy[rec.a];
      const dz = vz[rec.b] - vz[rec.a];
      const l2 = dx * dx + dy * dy + dz * dz;
      if (l2 < 1e-10) continue;

      if (!isSmooth && l2 > longestLenSq) {
        longestLenSq = l2;
        const invL = 1.0 / Math.sqrt(l2);
        mainUx = dx * invL; mainUy = dy * invL; mainUz = dz * invL;
      }

      const invL = 1.0 / Math.sqrt(l2);
      const ex = dx * invL, ey = dy * invL, ez = dz * invL;
      // Inward perpendicular vector in face plane: cross(N, edgeDir) for CCW winding
      const ix = ny * ez - nz * ey;
      const iy = nz * ex - nx * ez;
      const iz = nx * ey - ny * ex;
      const il = Math.hypot(ix, iy, iz) || 1;
      boundaryEdges.push({
        ax: vx[rec.a], ay: vy[rec.a], az: vz[rec.a],
        ex, ey, ez,
        inX: ix / il, inY: iy / il, inZ: iz / il,
        isSmooth,
      });
    }

    // Merge colinear boundary segments (e.g. subdivided wall edges) into distinct edge lines
    const mergedEdges = [];
    for (let i = 0; i < boundaryEdges.length; i++) {
      const e = boundaryEdges[i];
      let merged = false;
      for (let j = 0; j < mergedEdges.length; j++) {
        const m = mergedEdges[j];
        const nd = e.inX * m.inX + e.inY * m.inY + e.inZ * m.inZ;
        if (nd > 0.995) {
          const pDist = Math.abs((e.ax - m.ax) * m.inX + (e.ay - m.ay) * m.inY + (e.az - m.az) * m.inZ);
          if (pDist < 2e-3) {
            m.isSmooth = m.isSmooth && e.isSmooth;
            merged = true;
            break;
          }
        }
      }
      if (!merged) {
        mergedEdges.push({ ...e });
      }
    }

    // Case A: Exact plane margins for triangles, quads, trapezoids, parallelograms (<= 4 distinct edges)
    if (mergedEdges.length >= 3 && mergedEdges.length <= 4) {
      for (const vi of vertIndices) {
        const px = vx[vi], py = vy[vi], pz = vz[vi];
        const mVals = [maxMargin, maxMargin, maxMargin, maxMargin];
        for (let k = 0; k < mergedEdges.length; k++) {
          const me = mergedEdges[k];
          if (me.isSmooth) {
            mVals[k] = maxMargin;
          } else {
            const d = (px - me.ax) * me.inX + (py - me.ay) * me.inY + (pz - me.az) * me.inZ;
            mVals[k] = Math.min(maxMargin, Math.max(0.0, d));
          }
        }
        const o4 = vi * 4;
        if (!vertWritten[vi]) {
          margins[o4] = mVals[0];
          margins[o4 + 1] = mVals[1];
          margins[o4 + 2] = mVals[2];
          margins[o4 + 3] = mVals[3];
          vertWritten[vi] = 1;
        } else {
          margins[o4]     = Math.min(margins[o4],     mVals[0]);
          margins[o4 + 1] = Math.min(margins[o4 + 1], mVals[1]);
          margins[o4 + 2] = Math.min(margins[o4 + 2], mVals[2]);
          margins[o4 + 3] = Math.min(margins[o4 + 3], mVals[3]);
        }
      }
    } else {
      // Case B: OBB projection for >4-sided polygons (octagonal column caps, arch facades)
      if (longestLenSq <= 0) {
        // Fallback orthonormal tangent axis
        const refX = Math.abs(ny) < 0.9 ? 0 : 1;
        const refY = Math.abs(ny) < 0.9 ? 1 : 0;
        const refZ = 0;
        const tx = refY * nz - refZ * ny;
        const ty = refZ * nx - refX * nz;
        const tz = refX * ny - refY * nx;
        const tl = Math.hypot(tx, ty, tz) || 1;
        mainUx = tx / tl; mainUy = ty / tl; mainUz = tz / tl;
      }
      const vAxisX = ny * mainUz - nz * mainUy;
      const vAxisY = nz * mainUx - nx * mainUz;
      const vAxisZ = nx * mainUy - ny * mainUx;

      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (const vi of vertIndices) {
        const u = vx[vi] * mainUx + vy[vi] * mainUy + vz[vi] * mainUz;
        const v = vx[vi] * vAxisX + vy[vi] * vAxisY + vz[vi] * vAxisZ;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }

      // Check whether U/V extremes correspond to smooth edges (e.g. cylinder barrel strip)
      let smoothMinU = true, smoothMaxU = true, smoothMinV = true, smoothMaxV = true;
      for (let i = 0; i < mergedEdges.length; i++) {
        const me = mergedEdges[i];
        if (me.isSmooth) continue;
        const du = me.inX * mainUx + me.inY * mainUy + me.inZ * mainUz;
        const dv = me.inX * vAxisX + me.inY * vAxisY + me.inZ * vAxisZ;
        if (du >  0.5) smoothMinU = false;
        if (du < -0.5) smoothMaxU = false;
        if (dv >  0.5) smoothMinV = false;
        if (dv < -0.5) smoothMaxV = false;
      }

      for (const vi of vertIndices) {
        const u = vx[vi] * mainUx + vy[vi] * mainUy + vz[vi] * mainUz;
        const v = vx[vi] * vAxisX + vy[vi] * vAxisY + vz[vi] * vAxisZ;
        const m0 = smoothMinU ? maxMargin : Math.min(maxMargin, Math.max(0.0, u - minU));
        const m1 = smoothMaxU ? maxMargin : Math.min(maxMargin, Math.max(0.0, maxU - u));
        const m2 = smoothMinV ? maxMargin : Math.min(maxMargin, Math.max(0.0, v - minV));
        const m3 = smoothMaxV ? maxMargin : Math.min(maxMargin, Math.max(0.0, maxV - v));
        const o4 = vi * 4;
        if (!vertWritten[vi]) {
          margins[o4] = m0; margins[o4 + 1] = m1; margins[o4 + 2] = m2; margins[o4 + 3] = m3;
          vertWritten[vi] = 1;
        } else {
          margins[o4]     = Math.min(margins[o4],     m0);
          margins[o4 + 1] = Math.min(margins[o4 + 1], m1);
          margins[o4 + 2] = Math.min(margins[o4 + 2], m2);
          margins[o4 + 3] = Math.min(margins[o4 + 3], m3);
        }
      }
    }
  }

  geometry.setAttribute('aMargins', new THREE.BufferAttribute(margins, 4));
  return geometry;
}
