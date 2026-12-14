// temple-of-time/architecture-core.js — Pure-JS Watertight Gothic Cathedral Geometry & UV2 Atlas
// Zero Three.js dependency: runs identically in Apple JSC (bake-gi-v2.mjs) AND Browser (architecture.js)!
// Generates every architectural masonry piece, stepped chancel, vaulted ribbed nave ceiling with
// collapsed sunlit breach, recessed lancet embrasures, Rose Window circular aperture, stained glass,
// south portal doors, and exterior courtyard stone — then packs clean 2048x2048 MaxRects UV2 charts.

import { TEMPLE_LAYOUT } from './layout.js';
import {
  packUV2Atlas,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
} from '../tools/gi-baker/scene_writer_v2.js';

// Low-level flat-indexed mesh accumulator for crisp architectural faces & exact metric UVs
class MeshBuilder {
  constructor(name, matKey, opts = {}) {
    this.name = name;
    this.matKey = matKey;
    this.albedo = opts.albedo ?? [0.48, 0.44, 0.39];
    this.emissive = opts.emissive ?? [0, 0, 0];
    this.flags = opts.flags ?? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP);
    this.uvScale = opts.uvScale ?? 1.0;
    this.roundEdge = opts.roundEdge ?? true;
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
    this.postAtlasOps = [];
  }

  recordPostOp(fn, fnAdjust) {
    const startTri = this.idx.length / 3;
    fn();
    const endTri = this.idx.length / 3;
    if (endTri > startTri) {
      this.postAtlasOps.push({ startTri, endTri, adjust: fnAdjust });
    }
  }

  // Add oriented quad (v0->v1->v2->v3 CCW when viewed from front along normal)
  addQuad(v0, v1, v2, v3, uv0, uv1, uv2, uv3, flip = false) {
    const base = this.pos.length / 3;
    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }

    const verts = [v0, v1, v2, v3];
    const uvs = [uv0, uv1, uv2, uv3];
    for (let i = 0; i < 4; i++) {
      this.pos.push(verts[i][0], verts[i][1], verts[i][2]);
      this.nrm.push(nx, ny, nz);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
    if (!flip) {
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }

  addTri(v0, v1, v2, uv0, uv1, uv2, flip = false) {
    const base = this.pos.length / 3;
    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }

    const verts = [v0, v1, v2];
    const uvs = [uv0, uv1, uv2];
    for (let i = 0; i < 3; i++) {
      this.pos.push(verts[i][0], verts[i][1], verts[i][2]);
      this.nrm.push(nx, ny, nz);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
    if (!flip) this.idx.push(base, base + 1, base + 2);
    else this.idx.push(base, base + 2, base + 1);
  }

  // Axis-aligned metric stone block with world-space scaled UVs (uvTile = meters per 1 UV repeat)
  addBox(x0, y0, z0, x1, y1, z1, uvTile = 2.6, skipFaces = 0) {
    // skipFaces bitmask: 1=+X, 2=-X, 4=+Y, 8=-Y, 16=+Z, 32=-Z
    const s = 1.0 / uvTile;
    // +Z front
    if (!(skipFaces & 16)) {
      this.addQuad(
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
        [x0 * s, y0 * s], [x1 * s, y0 * s], [x1 * s, y1 * s], [x0 * s, y1 * s]
      );
    }
    // -Z back
    if (!(skipFaces & 32)) {
      this.addQuad(
        [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
        [-x1 * s, y0 * s], [-x0 * s, y0 * s], [-x0 * s, y1 * s], [-x1 * s, y1 * s]
      );
    }
    // +X right
    if (!(skipFaces & 1)) {
      this.addQuad(
        [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
        [-z1 * s, y0 * s], [-z0 * s, y0 * s], [-z0 * s, y1 * s], [-z1 * s, y1 * s]
      );
    }
    // -X left
    if (!(skipFaces & 2)) {
      this.addQuad(
        [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
        [z0 * s, y0 * s], [z1 * s, y0 * s], [z1 * s, y1 * s], [z0 * s, y1 * s]
      );
    }
    // +Y top
    if (!(skipFaces & 4)) {
      this.addQuad(
        [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
        [x0 * s, -z1 * s], [x1 * s, -z1 * s], [x1 * s, -z0 * s], [x0 * s, -z0 * s]
      );
    }
    // -Y bottom
    if (!(skipFaces & 8)) {
      this.addQuad(
        [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
        [x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]
      );
    }
  }

  // Extruded regular/beveled polygon prism (e.g. octagonal sanctuary dais)
  addPolygonPrism(ptsXZ, y0, y1, uvTile = 2.6, skipBottom = true) {
    const n = ptsXZ.length;
    const s = 1.0 / uvTile;
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { cx += ptsXZ[i][0]; cz += ptsXZ[i][1]; }
    cx /= n; cz /= n;

    // Top fan (CCW looking from +Y -> normal +Y)
    for (let i = 0; i < n; i++) {
      const a = ptsXZ[i];
      const b = ptsXZ[(i + 1) % n];
      this.addTri(
        [cx, y1, cz], [b[0], y1, b[1]], [a[0], y1, a[1]],
        [cx * s, -cz * s], [b[0] * s, -b[1] * s], [a[0] * s, -a[1] * s]
      );
    }
    // Sides (ptsXZ are CW from +Y, so b->a crossed with +Y points OUTWARD)
    let perim = 0;
    for (let i = 0; i < n; i++) {
      const a = ptsXZ[i];
      const b = ptsXZ[(i + 1) % n];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.addQuad(
        [b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]],
        [perim * s, y0 * s], [(perim + seg) * s, y0 * s], [(perim + seg) * s, y1 * s], [perim * s, y1 * s]
      );
      perim += seg;
    }
    if (!skipBottom) {
      for (let i = 0; i < n; i++) {
        const a = ptsXZ[i];
        const b = ptsXZ[(i + 1) % n];
        this.addTri(
          [cx, y0, cz], [a[0], y0, a[1]], [b[0], y0, b[1]],
          [cx * s, cz * s], [a[0] * s, a[1] * s], [b[0] * s, b[1] * s]
        );
      }
    }
  }

  // Swept rectangular stone rib along a 3D polyline (for pointed Gothic vault arches & groin ribs)
  addSweptRib(points, halfW, halfH, uvTile = 2.0) {
    if (points.length < 2) return;
    const s = 1.0 / uvTile;
    let dist = 0;
    const rings = [];

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i > 0) {
        dist += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]);
      }
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(points.length - 1, i + 1)];
      let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      // Side axis roughly horizontal perpendicular to tangent
      const refY = Math.abs(ty) < 0.96 ? [0, 1, 0] : [0, 0, 1];
      let sx = ty * refY[2] - tz * refY[1];
      let sy = tz * refY[0] - tx * refY[2];
      let sz = tx * refY[1] - ty * refY[0];
      const sl = Math.hypot(sx, sy, sz) || 1;
      sx /= sl; sy /= sl; sz /= sl;

      let ux = sy * tz - sz * ty;
      let uy = sz * tx - sx * tz;
      let uz = sx * ty - sy * tx;
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;

      const c0 = [p[0] - sx * halfW - ux * halfH, p[1] - sy * halfW - uy * halfH, p[2] - sz * halfW - uz * halfH];
      const c1 = [p[0] + sx * halfW - ux * halfH, p[1] + sy * halfW - uy * halfH, p[2] + sz * halfW - uz * halfH];
      const c2 = [p[0] + sx * halfW + ux * halfH, p[1] + sy * halfW + uy * halfH, p[2] + sz * halfW + uz * halfH];
      const c3 = [p[0] - sx * halfW + ux * halfH, p[1] - sy * halfW + uy * halfH, p[2] - sz * halfW + uz * halfH];
      rings.push({ c: [c0, c1, c2, c3], d: dist });
    }

    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        const v0 = r0.c[k], v1 = r0.c[kn], v2 = r1.c[kn], v3 = r1.c[k];
        this.addQuad(
          v0, v3, v2, v1,
          [r0.d * s, k * 0.25], [r1.d * s, k * 0.25],
          [r1.d * s, (k + 1) * 0.25], [r0.d * s, (k + 1) * 0.25]
        );
      }
    }
    // End caps (outward normals along -t and +t)
    const first = rings[0].c;
    this.addQuad(first[0], first[1], first[2], first[3], [0, 0], [0.25, 0], [0.25, 0.25], [0, 0.25]);
    const last = rings[rings.length - 1].c;
    this.addQuad(last[3], last[2], last[1], last[0], [0, 0], [0.25, 0], [0.25, 0.25], [0, 0.25]);
  }

  build() {
    return {
      name: this.name,
      matKey: this.matKey,
      albedo: this.albedo,
      emissive: this.emissive,
      flags: this.flags,
      uvScale: this.uvScale,
      roundEdge: this.roundEdge,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      uvs: new Float32Array(this.uv),
      indices: new Uint32Array(this.idx),
      postAtlasOps: this.postAtlasOps,
    };
  }
}

// Applies surgical millimeter-level z-fighting fixes AFTER packUV2Atlas() so pre-baked 2K UV2s stay 100% bit-exact!
function applyPostAtlasOps(meshes) {
  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    const m = meshes[mIdx];
    const ops = m.postAtlasOps;
    if (!ops || ops.length === 0) continue;
    const pos = m.positions;
    const idx = m.indices;
    for (let o = 0; o < ops.length; o++) {
      const { startTri, endTri, adjust } = ops[o];
      const visited = new Set();
      for (let t = startTri; t < endTri; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : (t * 3 + k);
          if (visited.has(vi)) continue;
          visited.add(vi);
          const p = vi * 3;
          adjust(pos, p);
        }
      }
    }
    delete m.postAtlasOps;
  }
}

// Pointed Gothic arch curve Y(x) from springline (X = ±halfSpan, Y = springY) to apex (X = 0, Y = apexY)
function pointedArchY(x, halfSpan, springY, apexY) {
  const ax = Math.min(halfSpan, Math.abs(x));
  const t = 1.0 - ax / halfSpan; // 0 at springer, 1 at apex
  // Authentic two-centered equilateral pointed Gothic curve (sharper peak than semicircle)
  const archH = apexY - springY;
  return springY + archH * Math.pow(Math.sin(t * Math.PI * 0.5), 0.78);
}

// Build a solid wall panel around a circular Rose Window cutout (centered at cx, cy, radius R)
function addCircularApertureWall(builder, xMin, xMax, yMin, yMax, zFront, zBack, cx, cy, R, segs = 36, uvTile = 2.8) {
  const s = 1.0 / uvTile;
  const outerPts = [];
  const innerPts = [];

  // Ray-cast from (cx, cy) to bounding rectangle [xMin..xMax, yMin..yMax] for each angle!
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    innerPts.push([cx + dx * R, cy + dy * R]);

    let tMin = Infinity;
    if (dx > 1e-6) tMin = Math.min(tMin, (xMax - cx) / dx);
    else if (dx < -1e-6) tMin = Math.min(tMin, (xMin - cx) / dx);
    if (dy > 1e-6) tMin = Math.min(tMin, (yMax - cy) / dy);
    else if (dy < -1e-6) tMin = Math.min(tMin, (yMin - cy) / dy);
    outerPts.push([cx + dx * tMin, cy + dy * tMin]);
  }

  for (let i = 0; i < segs; i++) {
    const in0 = innerPts[i], in1 = innerPts[i + 1];
    const out0 = outerPts[i], out1 = outerPts[i + 1];

    // Front (+Z) face facing nave
    builder.addQuad(
      [in0[0], in0[1], zFront], [out0[0], out0[1], zFront],
      [out1[0], out1[1], zFront], [in1[0], in1[1], zFront],
      [in0[0] * s, in0[1] * s], [out0[0] * s, out0[1] * s],
      [out1[0] * s, out1[1] * s], [in1[0] * s, in1[1] * s]
    );
    // Back (-Z) face
    builder.addQuad(
      [out0[0], out0[1], zBack], [in0[0], in0[1], zBack],
      [in1[0], in1[1], zBack], [out1[0], out1[1], zBack],
      [-out0[0] * s, out0[1] * s], [-in0[0] * s, in0[1] * s],
      [-in1[0] * s, in1[1] * s], [-out1[0] * s, out1[1] * s]
    );
    // Deep circular stone oculus reveal facing inward toward the Rose Window center!
    const segLen = Math.hypot(in1[0] - in0[0], in1[1] - in0[1]);
    const u0 = (i * segLen) * s;
    const u1 = ((i + 1) * segLen) * s;
    builder.addQuad(
      [in0[0], in0[1], zFront], [in1[0], in1[1], zFront],
      [in1[0], in1[1], zBack],  [in0[0], in0[1], zBack],
      [u0, 0], [u1, 0], [u1, (zFront - zBack) * s], [u0, (zFront - zBack) * s]
    );
  }
}

// Pointed Gothic lancet outer arch spandrel filler — seals the two upper corners between a
// rectangular wall opening [yBot..yTop] and the curved pointed arch of lancet_tracery.glb!
function addLancetArchSpandrels(builder, cx, yBase, cz, halfW, height, thickness, normalAxis, uvTile = 2.8) {
  const springH = height * 0.66;
  const steps = 8;
  const s = 1.0 / uvTile;
  const halfT = thickness * 0.5;

  // Build curve points from springline (t=0, x=±halfW) up to pointed apex (t=1, x=0)
  const archW = (t) => halfW * Math.max(0.0, Math.sqrt(Math.max(0, 1.0 - Math.pow(t, 1.58))));
  const topY = yBase + height;

  for (const sgn of [-1, 1]) {
    const outerX = sgn * halfW;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const y0 = yBase + springH + t0 * (height - springH);
      const y1 = yBase + springH + t1 * (height - springH);
      const ax0 = sgn * archW(t0);
      const ax1 = sgn * archW(t1);

      // Map (localX, y, localZ) -> world [x, y, z]
      const toW = (lx, ly, lz) => {
        if (normalAxis === '+Z') return [cx + lx, ly, cz + lz];
        if (normalAxis === '+X') return [cx + lz, ly, cz - lx];
        return [cx - lz, ly, cz + lx];
      };

      const fA0 = toW(ax0, y0, +halfT), fA1 = toW(ax1, y1, +halfT);
      const fO0 = toW(outerX, y0, +halfT), fO1 = toW(outerX, y1, +halfT);
      const bA0 = toW(ax0, y0, -halfT), bA1 = toW(ax1, y1, -halfT);
      const bO0 = toW(outerX, y0, -halfT), bO1 = toW(outerX, y1, -halfT);

      if (sgn > 0) {
        // Front (+localZ)
        builder.addQuad(fA0, fO0, fO1, fA1, [ax0 * s, y0 * s], [outerX * s, y0 * s], [outerX * s, y1 * s], [ax1 * s, y1 * s]);
        // Back (-localZ)
        builder.addQuad(bO0, bA0, bA1, bO1, [-outerX * s, y0 * s], [-ax0 * s, y0 * s], [-ax1 * s, y1 * s], [-outerX * s, y1 * s]);
        // Curved arch intrados reveal facing inward toward window opening
        builder.addQuad(bA0, fA0, fA1, bA1, [0, y0 * s], [thickness * s, y0 * s], [thickness * s, y1 * s], [0, y1 * s]);
      } else {
        builder.addQuad(fO0, fA0, fA1, fO1, [outerX * s, y0 * s], [ax0 * s, y0 * s], [ax1 * s, y1 * s], [outerX * s, y1 * s]);
        builder.addQuad(bA0, bO0, bO1, bA1, [-ax0 * s, y0 * s], [-outerX * s, y0 * s], [-outerX * s, y1 * s], [-ax1 * s, y1 * s]);
        builder.addQuad(fA0, bA0, bA1, fA1, [0, y0 * s], [thickness * s, y0 * s], [thickness * s, y1 * s], [0, y1 * s]);
      }
    }
    // Small cap strip if needed at topY (covered by upper lintel box, zero gap!)
    void topY;
  }
}

// Build a Gothic pointed lancet stained-glass pane mapped to vertical band [uMin..uMax] of lancet_sage_glass.webp
function addLancetGlassPane(builder, cx, yBase, cz, halfW, height, normalAxis, uMin, uMax) {
  const springH = height * 0.68;
  const rows = 8;
  const cols = 4;

  const evalPt = (uFrac, vFrac) => {
    const y = yBase + vFrac * height;
    let wAtY = halfW;
    if (vFrac * height > springH) {
      const archT = (vFrac * height - springH) / (height - springH); // 0..1
      wAtY = halfW * Math.max(0.015, Math.sqrt(Math.max(0, 1.0 - Math.pow(archT, 1.65))));
    }
    const localX = (uFrac * 2 - 1) * wAtY;
    if (normalAxis === '+Z') return [cx + localX, y, cz];
    if (normalAxis === '+X') return [cx, y, cz + localX]; // West wall facing +X
    return [cx, y, cz - localX];                          // East wall facing -X
  };

  for (let r = 0; r < rows; r++) {
    const v0 = r / rows;
    const v1 = (r + 1) / rows;
    for (let c = 0; c < cols; c++) {
      const u0 = c / cols;
      const u1 = (c + 1) / cols;
      const p00 = evalPt(u0, v0);
      const p10 = evalPt(u1, v0);
      const p11 = evalPt(u1, v1);
      const p01 = evalPt(u0, v1);
      const tu0 = uMin + u0 * (uMax - uMin);
      const tu1 = uMin + u1 * (uMax - uMin);
      // For standard flipY=true texture on procedural meshes, v=0 bottom, v=1 top
      if (normalAxis === '+X' || normalAxis === '-X') {
        // Side walls (+X West & -X East): uFrac 0..1 runs right-to-left when facing the wall from inside the nave.
        // Reverse monotonically across the entire pane so left-to-right maps cleanly uMin -> uMax with zero strip shredding!
        const fu0 = uMax - u0 * (uMax - uMin);
        const fu1 = uMax - u1 * (uMax - uMin);
        builder.addQuad(p10, p00, p01, p11, [fu1, v0], [fu0, v0], [fu0, v1], [fu1, v1]);
      } else {
        builder.addQuad(p00, p10, p11, p01, [tu0, v0], [tu1, v0], [tu1, v1], [tu0, v1]);
      }
    }
  }
}

export function generateTempleArchitectureData() {
  const L = TEMPLE_LAYOUT;

  // Separate material buckets for crisp PBR textures + clean 2048x2048 UV2 packing
  // Albedos are physically calibrated (0.35..0.58) so 5-bounce GI produces rich contrast, NEVER muddy beige!
  const floorMarble   = new MeshBuilder('nave_marble_floor',  'marbleFloor',   { albedo: [0.42, 0.40, 0.37], uvScale: 1.35 });
  const chancelMarble = new MeshBuilder('chancel_dais',       'chancelMarble', { albedo: [0.48, 0.45, 0.40], uvScale: 1.35 });
  const ashlarWalls   = new MeshBuilder('ashlar_walls',       'limestoneWall', { albedo: [0.48, 0.44, 0.38], uvScale: 1.00 });
  const frescoVaults  = new MeshBuilder('fresco_vaults',      'peelingFresco', { albedo: [0.45, 0.42, 0.37], uvScale: 0.90 });
  const stoneTrim     = new MeshBuilder('stone_trim_ribs',    'mossyTrim',     { albedo: [0.44, 0.41, 0.36], uvScale: 0.85 });
  const portalOak     = new MeshBuilder('south_portal_doors', 'carvedOak',     { albedo: [0.16, 0.12, 0.08], uvScale: 0.70 });
  const ironRods      = new MeshBuilder('chandelier_rods',    'wroughtIron',   { albedo: [0.12, 0.11, 0.10], uvScale: 0.20, flags: GI_FLAG_CAST_SHADOW, roundEdge: false });
  const courtyardGnd  = new MeshBuilder('courtyard_exterior', 'courtyardStone',{ albedo: [0.32, 0.34, 0.25], uvScale: 0.45, flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP });

  // Stained Glass Panes (GI_FLAG_TRANSMISSIVE + jewel emissive so 5-bounce C++ GI bounces real colored light!)
  const glassFlags = GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED | GI_FLAG_TRANSMISSIVE;
  const roseGlass      = new MeshBuilder('rose_glass',      'roseGlass',      { albedo: [0.95, 0.78, 0.36], emissive: [2.40, 1.85, 0.78], flags: glassFlags, roundEdge: false });
  const lancetEmerald  = new MeshBuilder('lancet_emerald',  'lancetEmerald',  { albedo: [0.28, 0.88, 0.46], emissive: [0.45, 1.55, 0.72], flags: glassFlags, roundEdge: false });
  const lancetAmber    = new MeshBuilder('lancet_amber',    'lancetAmber',    { albedo: [0.96, 0.78, 0.32], emissive: [2.15, 1.60, 0.56], flags: glassFlags, roundEdge: false });
  const lancetSapphire = new MeshBuilder('lancet_sapphire', 'lancetSapphire', { albedo: [0.28, 0.54, 0.96], emissive: [0.48, 0.92, 1.85], flags: glassFlags, roundEdge: false });
  const sideGlassEast  = new MeshBuilder('side_glass_east', 'sideGlassEast',  { albedo: [0.92, 0.76, 0.38], emissive: [1.65, 1.25, 0.52], flags: glassFlags, roundEdge: false });
  const sideGlassWest  = new MeshBuilder('side_glass_west', 'sideGlassWest',  { albedo: [0.36, 0.56, 0.84], emissive: [0.38, 0.64, 1.08], flags: glassFlags, roundEdge: false });

  // =========================================================================
  // 1. FLOODED CHECKERBOARD MARBLE NAVE & SIDE AISLE FLOOR (Y = 0.00)
  //    Subdivided gently into 3x4 floor bays so UV2 charts pack tightly & cleanly
  // =========================================================================
  const floorTileM = 3.2; // 8 checker squares per 3.2m = crisp 40cm marble squares!
  floorMarble.addBox(-L.aisleHalfWidth - 0.6, -0.35, -13.6, L.aisleHalfWidth + 0.6, 0.0, L.southWallZ + 0.6, floorTileM, 8 | 1 | 2 | 16 | 32);

  // Subtle carved stone runner curbs bordering the side aisles at X = ±5.6
  for (const sgn of [-1, 1]) {
    const xC = sgn * L.naveHalfWidth;
    stoneTrim.addBox(xC - 0.86, 0.0, -11.4, xC + 0.86, 0.06, 11.4, 2.2, 8);
  }

  // =========================================================================
  // 2. ELEVATED SACRED CHANCEL & OCTAGONAL TRIFORCE DAIS (Z = -10.8 .. -20.5)
  // =========================================================================
  // Lower Chancel 3 broad marble steps (Y = 0 -> 0.14 -> 0.28 -> 0.42)
  chancelMarble.addBox(-5.6, 0.00, -11.95, 5.6, 0.14, -10.80, floorTileM, 8);
  chancelMarble.addBox(-5.6, 0.14, -11.95, 5.6, 0.28, -11.18, floorTileM, 8);
  chancelMarble.recordPostOp(
    () => chancelMarble.addBox(-5.6, 0.28, -11.95, 5.6, 0.42, -11.56, floorTileM, 8),
    (pos, p) => { if (pos[p + 2] < -11.935) pos[p + 2] = -11.935; }
  );
  // Lower Chancel main marble terrace floor (Y = 0.42)
  chancelMarble.addBox(-6.0, 0.00, L.apseWallZ - 0.2, 6.0, L.lowerChancelY, -11.94, floorTileM, 8);
  // Side aisle chancel returns (steps up into north apse chapels at X = ±5.6..±9.4)
  for (const sgn of [-1, 1]) {
    const xA = sgn < 0 ? -L.aisleHalfWidth : 5.6;
    const xB = sgn < 0 ? -5.6 : L.aisleHalfWidth;
    stoneTrim.recordPostOp(
      () => stoneTrim.addBox(xA, 0.0, -13.6, xB, 0.21, -12.6, 2.4, 8),
      (pos, p) => { if (pos[p + 2] < -13.574) pos[p + 2] = -13.574; }
    );
    stoneTrim.addBox(xA, 0.0, -14.4, xB, 0.42, -13.58, 2.4, 8);
  }

  // Carved stone plinths for the two monumental Goddess Statues (at X = ±4.15, Z = -12.65)
  for (const sgn of [-1, 1]) {
    const gx = sgn * 4.15;
    const gz = -12.65;
    stoneTrim.addBox(gx - 1.24, L.lowerChancelY, gz - 0.94, gx + 1.24, L.lowerChancelY + 0.16, gz + 0.94, 2.0, 8);
    stoneTrim.addBox(gx - 1.08, L.lowerChancelY + 0.16, gz - 0.80, gx + 1.08, L.lowerChancelY + 0.56, gz + 0.80, 2.0, 8);
  }

  // Upper Sacred Octagonal Dais holding the Master Sword Pedestal (centered at X=0, Z=-16.6, Y = 0.42 -> 0.84)
  const makeOctagon = (cx, cz, rx, rz) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      // CW in XZ when viewed from +Y
      pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
    }
    return pts;
  };
  chancelMarble.addPolygonPrism(makeOctagon(0, -16.6, 3.85, 3.55), L.lowerChancelY,        L.lowerChancelY + 0.14, 2.8);
  chancelMarble.addPolygonPrism(makeOctagon(0, -16.6, 3.45, 3.18), L.lowerChancelY + 0.14, L.lowerChancelY + 0.28, 2.8);
  chancelMarble.addPolygonPrism(makeOctagon(0, -16.6, 3.05, 2.82), L.lowerChancelY + 0.28, L.upperDaisY,           2.6);

  // =========================================================================
  // 3. OUTER SIDE AISLE WALLS (X = -9.4 West, X = +9.4 East) WITH 4 RECESSED LANCETS EACH
  //    Wall spans Z = +14.0 .. -13.6, Y = 0 .. 10.6m. Wall thickness = 0.85m.
  // =========================================================================
  const wallT = 0.85;
  const winHalfW = 1.12;
  const winBotY = 1.92;
  const winTopY = 7.72;

  for (const side of [-1, 1]) {
    const xIn = side * L.aisleHalfWidth;
    const xOut = side * (L.aisleHalfWidth + wallT);
    const x0 = Math.min(xIn, xOut);
    const x1 = Math.max(xIn, xOut);

    // Continuous lower stone dado (Y = 0 .. 1.92) & upper clerestory entablature (Y = 7.72 .. 10.8)
    ashlarWalls.addBox(x0, 0.0, -13.8, x1, winBotY, L.southWallZ + 0.5, 2.8, 8);
    ashlarWalls.addBox(x0, winTopY, -13.8, x1, 10.85, L.southWallZ + 0.5, 2.8, 4);

    // Interior dado molding ledge & sill cornice (catches grazing raking light!)
    const lx0 = side < 0 ? xIn : xIn - 0.16;
    const lx1 = side < 0 ? xIn + 0.16 : xIn;
    stoneTrim.addBox(lx0, winBotY - 0.16, -13.6, lx1, winBotY + 0.04, L.southWallZ, 2.2);
    stoneTrim.addBox(lx0, 9.85, -13.6, lx1, 10.22, L.southWallZ, 2.2);

    // Solid masonry piers between the 4 lancet windows (leaving real open embrasures at Z = 8.1, 2.7, -2.7, -8.1!)
    const zStops = [L.southWallZ + 0.5];
    for (let i = 0; i < L.bayCenterZs.length; i++) {
      const bz = L.bayCenterZs[i];
      zStops.push(bz + winHalfW, bz - winHalfW);
    }
    zStops.push(-13.8);

    for (let i = 0; i < zStops.length; i += 2) {
      const za = zStops[i + 1];
      const zb = zStops[i];
      ashlarWalls.addBox(x0, winBotY, za, x1, winTopY, zb, 2.8, 4 | 8);
    }

    // Interior engaged Gothic pilasters + exterior flying buttress piers at each pier station!
    for (const pz of L.pierZs) {
      const px0 = side < 0 ? xIn : xIn - 0.52;
      const px1 = side < 0 ? xIn + 0.52 : xIn;
      stoneTrim.addBox(px0, 0.0, pz - 0.38, px1, 10.15, pz + 0.38, 2.4, 8);
      // Exterior buttress massing (visible obliquely through shattered lancets!)
      const bx0 = side < 0 ? xOut - 1.4 : xOut;
      const bx1 = side < 0 ? xOut : xOut + 1.4;
      ashlarWalls.addBox(bx0, 0.0, pz - 0.48, bx1, 10.8, pz + 0.48, 3.0, 8);
    }

    // Backlit stained-glass panes + pointed Gothic arch masonry spandrel fillers for EVERY lancet bay!
    //   West (-1): bays 0 (8.1), 2 (-2.7), 3 (-8.1) intact; bay 1 (+2.7) shattered open!
    //   East (+1): bays 0 (8.1), 3 (-8.1) intact; bays 1 (+2.7) & 2 (-2.7) SHATTERED OPEN!
    L.bayCenterZs.forEach((bz, bIdx) => {
      // Seal upper pointed arch shoulders of every side-aisle lancet embrasure (6mm recessed post-atlas -> ZERO z-fighting!)
      const wallMidX = (x0 + x1) * 0.5;
      ashlarWalls.recordPostOp(
        () => addLancetArchSpandrels(
          ashlarWalls,
          wallMidX, winBotY, bz,
          winHalfW + 0.02, winTopY - winBotY + 0.04, wallT,
          side < 0 ? '+X' : '-X', 2.8
        ),
        (pos, p) => {
          const dx = pos[p] - wallMidX;
          if (Math.abs(dx) > 0.1) pos[p] -= Math.sign(dx) * 0.007;
        }
      );
      const isShattered = (side === 1 && (bIdx === 1 || bIdx === 2)) || (side === -1 && bIdx === 1);
      if (isShattered) return;
      const gx = xIn + side * 0.36;
      const glassB = side === 1 ? sideGlassEast : sideGlassWest;
      // Showcase ALL 3 side Sages across the 5 intact lancets (0=Darunia Fire, 1=Nabooru Spirit, 2=Impa Shadow)
      // East North (bIdx=3, z=-8.1) stays Fire Sage Darunia beneath daruniaKey warm amber light!
      const band = side === 1
        ? (bIdx === 3 ? 0 : 1)
        : (bIdx === 3 ? 2 : (bIdx === 2 ? 1 : 0));
      const pad = 0.0025;
      const uMin = band / 3.0 + pad;
      const uMax = (band + 1) / 3.0 - pad;
      addLancetGlassPane(glassB, gx, winBotY + 0.05, bz, winHalfW - 0.04, winTopY - winBotY - 0.06, side < 0 ? '+X' : '-X', uMin, uMax);
    });

    // Side aisle north end wall closing off X = ±5.6 .. ±9.4 at Z = -13.6
    const nx0 = side < 0 ? -L.aisleHalfWidth - wallT : 5.2;
    const nx1 = side < 0 ? -5.2 : L.aisleHalfWidth + wallT;
    ashlarWalls.addBox(nx0, 0.0, -14.4, nx1, 11.4, -13.55, 2.8, 8);

    // Side aisle vaulted ceiling slab sloping from Y = 10.2 (outer wall) up to Y = 11.35 (nave arcade)
    const sxIn = side * 5.25;
    const sxOut = side * (L.aisleHalfWidth + 0.25);
    const zMinA = -13.65, zMaxA = L.southWallZ + 0.15;
    const aisleRoofTopYOut = 10.65, aisleRoofTopYIn = 11.80;
    // Underside ceiling quad facing DOWN (-Y) into aisle + exterior sloped roof facing UP (+Y)
    const xL = side < 0 ? sxOut : sxIn;
    const xR = side < 0 ? sxIn : sxOut;
    const yL = side < 0 ? 10.22 : 11.35;
    const yR = side < 0 ? 11.35 : 10.22;
    const tyL = side < 0 ? aisleRoofTopYOut : aisleRoofTopYIn;
    const tyR = side < 0 ? aisleRoofTopYIn : aisleRoofTopYOut;
    // Underside (e1 = -Z, e2 = +X -> (-Z)x(+X) = -Y DOWNWARD!)
    frescoVaults.addQuad(
      [xL, yL, zMaxA], [xL, yL, zMinA], [xR, yR, zMinA], [xR, yR, zMaxA],
      [0, 0], [0, (zMaxA - zMinA) / 2.8], [4.2 / 2.8, (zMaxA - zMinA) / 2.8], [4.2 / 2.8, 0]
    );
    // Exterior roof top (e1 = +X, e2 = -Z -> (+X)x(-Z) = +Y UPWARD!)
    ashlarWalls.addQuad(
      [xL, tyL, zMaxA], [xR, tyR, zMaxA], [xR, tyR, zMinA], [xL, tyL, zMinA],
      [0, 0], [1, 0], [1, 4], [0, 4]
    );

    // Transverse stone arches across the side aisles at every pier station
    for (const pz of L.pierZs) {
      const ribPts = [];
      const steps = 8;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const x = sxOut + (sxIn - sxOut) * t;
        const baseY = 9.2 + (10.35 - 9.2) * t;
        const archLift = Math.sin(t * Math.PI) * 0.92;
        ribPts.push([x, baseY + archLift, pz]);
      }
      stoneTrim.addSweptRib(ribPts, 0.22, 0.26, 2.0);
    }
  }

  // =========================================================================
  // 4. UPPER NAVE CLERESTORY WALLS (X = ±5.6, Y = 11.35 .. 14.75)
  //    West (-X): closed shadowed triforium & clerestory gallery with tall shadowed lancets
  //    East (+X): open golden clerestory windows letting angled shafts pour in,
  //               PLUS collapsed open breach in Z = -8.1 .. -2.7!
  // =========================================================================
  for (const side of [-1, 1]) {
    const xIn = side * 5.25;
    const xOut = side * 5.95;
    const x0 = Math.min(xIn, xOut);
    const x1 = Math.max(xIn, xOut);

    // Triforium spandrel band above gothic_pier_arch.glb (Y = 14.35 .. 14.95)
    // Skip the collapsed breach bays on the sunlit +X side (Z = 0.0 .. -8.1) so blazing sun pours onto central nave!
    const bayIntervals = [
      [14.1, 10.8], [10.8, 5.4], [5.4, 0.0],
      [0.0, -8.1], // <-- DRAMATIC COLLAPSED BREACH ON +X!
      [-8.1, -13.6],
    ];
    for (const [zHi, zLo] of bayIntervals) {
      const isBreach = (side === 1 && zHi === 0.0 && zLo === -8.1);
      if (isBreach) {
        // Jagged broken stone stubs framing the breach edges (8mm proud post-atlas -> ZERO z-fighting!)
        const stubMidX = (x0 + x1) * 0.5;
        stoneTrim.recordPostOp(
          () => {
            stoneTrim.addBox(x0, 11.4, -0.55, x1, 14.2,  0.05, 2.2);
            stoneTrim.addBox(x0, 11.4, -8.25, x1, 13.7, -7.65, 2.2);
          },
          (pos, p) => {
            const dx = pos[p] - stubMidX;
            if (Math.abs(dx) > 0.05) pos[p] += Math.sign(dx) * 0.008;
          }
        );
        continue;
      }

      // Clerestory wall piers + open clerestory windows on +X (Z = +8.1 & +2.7) and upper spandrel
      const zMid = (zHi + zLo) * 0.5;
      const span = zHi - zLo;
      if (side === 1 && span > 4.8 && (zMid > 1.0 && zMid < 10.0)) {
        // Sunlit +X Clerestory Window aperture (Y = 12.1 .. 14.35, width 2.6m)
        const cwHalf = 1.30;
        ashlarWalls.addBox(x0, 11.35, zLo, x1, 12.15, zHi, 2.6);
        ashlarWalls.addBox(x0, 14.35, zLo, x1, 15.05, zHi, 2.6);
        ashlarWalls.addBox(x0, 12.15, zLo, x1, 14.35, zMid - cwHalf, 2.6);
        ashlarWalls.addBox(x0, 12.15, zMid + cwHalf, x1, 14.35, zHi, 2.6);
        // Central stone mullion bar splitting the clerestory light shaft into twin cathedral beams!
        stoneTrim.addBox(x0 + 0.15, 12.15, zMid - 0.11, x1 - 0.15, 14.35, zMid + 0.11, 2.0);
      } else {
        // Solid weathered stone clerestory wall (keeps West & non-breach bays richly shadowed!)
        ashlarWalls.addBox(x0, 11.35, zLo, x1, 15.05, zHi, 2.8);
      }
    }
    // Triforium stringcourse molding running along the nave arcade at Y = 11.35 (broken at breach)
    const trimX0 = side < 0 ? -5.25 : 5.05;
    const trimX1 = side < 0 ? -5.05 : 5.25;
    if (side < 0) {
      stoneTrim.addBox(trimX0, 11.20, -13.5, trimX1, 11.55, L.southWallZ, 2.2);
    } else {
      stoneTrim.addBox(trimX0, 11.20, -2.7, trimX1, 11.55, L.southWallZ, 2.2);
      stoneTrim.addBox(trimX0, 11.20, -13.5, trimX1, 11.55, -8.1, 2.2);
    }
  }

  // =========================================================================
  // 5. POINTED RIBBED GOTHIC NAVE & APSE VAULT CEILING (Y = 14.5 .. 17.2m)
  //    With the DRAMATIC COLLAPSED VAULT BREACH on the sunlit +X half of Z = -2.7 .. -8.1!
  // =========================================================================
  const vaultSpanHalf = 5.45;
  const vaultSpringY = 14.35;
  const vaultApexY = L.vaultApexY;
  const vaultSegs = 12; // 6 per side (-5.45..0 and 0..+5.45)

  const vaultBays = [
    { z0:  14.1, z1:  10.8, breachedEast: false },
    { z0:  10.8, z1:   5.4, breachedEast: false },
    { z0:   5.4, z1:   0.0, breachedEast: false },
    { z0:   0.0, z1:  -8.1, breachedEast: true  }, // <-- COLLAPSED BREACH POURING GOLDEN SUN ONTO NAVE!
    { z0:  -8.1, z1: -13.5, breachedEast: false },
    { z0: -13.5, z1: -20.6, breachedEast: false }, // Apse sanctuary vault
  ];

  const vTile = 2.8;
  for (const bay of vaultBays) {
    for (let k = 0; k < vaultSegs; k++) {
      const t0 = k / vaultSegs;
      const t1 = (k + 1) / vaultSegs;
      const x0 = -vaultSpanHalf + t0 * vaultSpanHalf * 2;
      const x1 = -vaultSpanHalf + t1 * vaultSpanHalf * 2;
      // Leave the sunlit +X & crown vault panels (k >= 5) OPEN in the collapsed breach bay!
      if (bay.breachedEast && k >= 5) continue;

      const y0 = pointedArchY(x0, vaultSpanHalf, vaultSpringY, vaultApexY);
      const y1 = pointedArchY(x1, vaultSpanHalf, vaultSpringY, vaultApexY);

      const u0 = t0 * 4.5, u1 = t1 * 4.5;
      const vz0 = bay.z0 / vTile, vz1 = bay.z1 / vTile;

      // Interior vault webbing face (normal pointing DOWNWARD into nave)
      frescoVaults.addQuad(
        [x0, y0, bay.z0], [x0, y0, bay.z1], [x1, y1, bay.z1], [x1, y1, bay.z0],
        [u0, vz0], [u0, vz1], [u1, vz1], [u1, vz0]
      );
      // Exterior roof shell 0.42m above vault (blocks sky leakage & casts crisp thickness shadow at breach!)
      const th = 0.42;
      ashlarWalls.addQuad(
        [x0, y0 + th, bay.z1], [x0, y0 + th, bay.z0], [x1, y1 + th, bay.z0], [x1, y1 + th, bay.z1],
        [u0, vz1], [u0, vz0], [u1, vz0], [u1, vz1]
      );
      // Thick fractured masonry lip facing INTO the breach at k === 4!
      if (bay.breachedEast && k === 4) {
        stoneTrim.addQuad(
          [x1, y1, bay.z0], [x1, y1, bay.z1], [x1, y1 + th, bay.z1], [x1, y1 + th, bay.z0],
          [0, 0], [2, 0], [2, 0.2], [0, 0.2]
        );
      }
    }

    // Thick fractured edge caps at the north & south ends of the breach (Z = -2.7 & Z = -8.1)
    if (bay.breachedEast) {
      for (const zEdge of [bay.z0, bay.z1]) {
        const brokenRibPts = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const x = t * vaultSpanHalf;
          const y = pointedArchY(x, vaultSpanHalf, vaultSpringY, vaultApexY);
          brokenRibPts.push([x, y, zEdge]);
        }
        stoneTrim.addSweptRib(brokenRibPts, 0.34, 0.36, 2.0);
      }
      // Jagged snapped stone rib stub jutting partially over the open sky!
      const stubPts = [];
      for (let k = 0; k <= 3; k++) {
        const t = k / 6;
        const x = t * vaultSpanHalf;
        const y = pointedArchY(x, vaultSpanHalf, vaultSpringY, vaultApexY) - k * 0.05;
        stubPts.push([x, y, -5.4]);
      }
      stoneTrim.addSweptRib(stubPts, 0.24, 0.28, 2.0);
    }
  }

  // Sculpted Pointed Transverse Vault Ribs at every pier Z station + Apse Triumphal Arch + Ridge Rib!
  const archZs = [10.8, 5.4, 0.0, -2.7, -8.1, -10.8, -13.5, -17.0];
  for (const az of archZs) {
    const pts = [];
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      const x = -vaultSpanHalf + t * vaultSpanHalf * 2;
      const y = pointedArchY(x, vaultSpanHalf, vaultSpringY - 0.15, vaultApexY - 0.12);
      pts.push([x, y, az]);
    }
    const isTriumphal = (az === -13.5);
    stoneTrim.addSweptRib(pts, isTriumphal ? 0.36 : 0.22, isTriumphal ? 0.42 : 0.28, 2.0);
  }

  // Diagonal Gothic Groin Ribs & Carved Stone Boss Keystones in intact nave bays
  const ribBays = [[10.8, 5.4], [5.4, 0.0], [0.0, -2.7], [-8.1, -13.5], [-13.5, -20.2]];
  for (const [za, zb] of ribBays) {
    const zMid = (za + zb) * 0.5;
    for (const diag of [[-1, 1], [1, -1]]) {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const x = diag[0] * vaultSpanHalf * (1 - t) + diag[1] * vaultSpanHalf * t;
        const z = za * (1 - t) + zb * t;
        const y = pointedArchY(x, vaultSpanHalf, vaultSpringY - 0.12, vaultApexY - 0.10);
        pts.push([x, y, z]);
      }
      stoneTrim.addSweptRib(pts, 0.14, 0.18, 2.0);
    }
    // Central carved boss keystone at apex
    stoneTrim.addBox(-0.42, vaultApexY - 0.44, zMid - 0.42, 0.42, vaultApexY + 0.06, zMid + 0.42, 1.5);
  }
  // Longitudinal Spine Ridge Rib running down the apex
  stoneTrim.addBox(-0.18, vaultApexY - 0.30, -20.4, 0.18, vaultApexY + 0.05, 14.0, 2.0);

  // Thin wrought-iron suspension rods anchoring the 3 wheel chandeliers physically to the vault apex!
  for (const ch of [{ z: 6.8, yTop: 12.6 }, { z: 0.6, yTop: 13.7 }, { z: -8.6, yTop: 14.3 }]) {
    ironRods.addBox(-0.025, ch.yTop, ch.z - 0.025, 0.025, vaultApexY - 0.15, ch.z + 0.025, 1.0);
  }

  // =========================================================================
  // 6. MONUMENTAL NORTH APSE WALL (Z = -20.5) & APSE SIDE WALLS (Z = -13.5 .. -20.5)
  //    Holds the 3 Sage Lancets (Y = 2.0..8.1) & 6.56m Circular Triforce Rose Window (Y = 8.95..15.51)!
  // =========================================================================
  const apseZFront = L.apseWallZ;
  const apseZBack  = L.apseWallZ - 1.15;

  // Apse side walls (X = ±5.65, Z = -13.5 .. -21.6, Y = 0 .. 15.2) with blind Gothic wall pilasters
  for (const side of [-1, 1]) {
    const axIn = side * 5.65;
    const axOut = side * 6.65;
    const x0 = Math.min(axIn, axOut);
    const x1 = Math.max(axIn, axOut);
    ashlarWalls.addBox(x0, 0.0, apseZBack, x1, 15.1, -13.45, 2.8, 8);
    // Engaged blind Gothic pilasters along the apse flank walls
    for (const pz of [-15.2, -17.8, -20.1]) {
      const px0 = side < 0 ? axIn : axIn - 0.38;
      const px1 = side < 0 ? axIn + 0.38 : axIn;
      stoneTrim.addBox(px0, L.lowerChancelY, pz - 0.32, px1, 14.5, pz + 0.32, 2.2, 8);
    }
    // Horizontal stone stringcourse at Y = 8.4m matching the Rose Window sill
    const sx0 = side < 0 ? axIn : axIn - 0.24;
    const sx1 = side < 0 ? axIn + 0.24 : axIn;
    stoneTrim.addBox(sx0, 8.35, apseZFront, sx1, 8.75, -13.5, 2.2);
  }

  // North Apse Lower Wall (Y = 0 .. 8.55) with 3 REAL cutout openings for the 3 Sage Lancets!
  // Lancet cutouts:
  //   Left:   X = [-4.22 .. -1.98], Y = [2.00 .. 8.05]
  //   Center: X = [-1.18 .. +1.18], Y = [2.15 .. 8.38]
  //   Right:  X = [+1.98 .. +4.22], Y = [2.00 .. 8.05]
  ashlarWalls.addBox(-6.6, 0.0, apseZBack, 6.6, 2.02, apseZFront, 2.8, 8); // Lower dado below lancets
  ashlarWalls.recordPostOp(
    () => ashlarWalls.addBox(-1.18, 2.02, apseZBack, 1.18, 2.16, apseZFront, 2.6),
    (pos, p) => { pos[p] = Math.max(-1.158, Math.min(1.158, pos[p])); }
  ); // Slight raised sill for center lancet (trimmed cleanly inside ±1.16 piers!)
  // Vertical piers separating the 3 Sage Lancets
  ashlarWalls.addBox(-6.60, 2.02, apseZBack, -4.20, 8.65, apseZFront, 2.8);
  ashlarWalls.addBox(-2.00, 2.02, apseZBack, -1.16, 8.65, apseZFront, 2.6);
  ashlarWalls.addBox( 1.16, 2.02, apseZBack,  2.00, 8.65, apseZFront, 2.6);
  ashlarWalls.addBox( 4.20, 2.02, apseZBack,  6.60, 8.65, apseZFront, 2.8);
  // Lintels directly above side & center lancets up to Y = 8.65 + pointed arch spandrel fillers!
  ashlarWalls.addBox(-4.20, 8.02, apseZBack, -2.00, 8.65, apseZFront, 2.6);
  ashlarWalls.addBox(-1.16, 8.35, apseZBack,  1.16, 8.65, apseZFront, 2.6);
  ashlarWalls.addBox( 2.00, 8.02, apseZBack,  4.20, 8.65, apseZFront, 2.6);
  // Pointed Gothic arch masonry spandrels seal the upper shoulders of all 3 Apse Sage Lancets (7mm recessed post-atlas -> ZERO z-fighting!)
  const apseMidZ = (apseZFront + apseZBack) * 0.5;
  const apseTh = apseZFront - apseZBack;
  ashlarWalls.recordPostOp(
    () => {
      addLancetArchSpandrels(ashlarWalls, -3.10, 2.00, apseMidZ, 1.12, 6.06, apseTh, '+Z', 2.6);
      addLancetArchSpandrels(ashlarWalls,  0.00, 2.15, apseMidZ, 1.18, 6.24, apseTh, '+Z', 2.6);
      addLancetArchSpandrels(ashlarWalls,  3.10, 2.00, apseMidZ, 1.12, 6.06, apseTh, '+Z', 2.6);
    },
    (pos, p) => {
      const dz = pos[p + 2] - apseMidZ;
      if (Math.abs(dz) > 0.1) pos[p + 2] -= Math.sign(dz) * 0.007;
    }
  );
  // Carved Apse transoms & sill cornice molding
  stoneTrim.addBox(-5.65, 1.84, apseZFront, 5.65, 2.06, apseZFront + 0.24, 2.2);
  stoneTrim.addBox(-5.65, 8.55, apseZFront, 5.65, 8.92, apseZFront + 0.28, 2.2);

  // North Apse Upper Wall (Y = 8.65 .. 17.6) with REAL 6.32m circular cutout for the Triforce Rose Window!
  // Rose window tracery sits at Y = 8.95..15.51 -> center (0, 12.23), radius 3.16m (tucked cleanly behind 3.28m stone rim!)
  addCircularApertureWall(
    ashlarWalls,
    -6.6, 6.6, 8.65, 17.65,
    apseZFront, apseZBack,
    0.0, 12.23, 3.14,
    36, 2.8
  );

  // Backlit Circular Triforce Rose Window Stained-Glass Disc cleanly recessed behind rose_window_tracery.glb (ZERO overlap!)
  {
    const cx = 0.0, cy = 12.23, cz = apseZFront - 0.04, R = 3.155, segs = 40;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      roseGlass.addTri(
        [cx, cy, cz],
        [cx + c0 * R, cy + s0 * R, cz],
        [cx + c1 * R, cy + s1 * R, cz],
        [0.5, 0.5],
        [0.5 + c0 * 0.495, 0.5 + s0 * 0.495],
        [0.5 + c1 * 0.495, 0.5 + s1 * 0.495]
      );
    }
  }

  // 3 Backlit Apse Sage Lancet Stained-Glass Panes cleanly recessed behind lancet_tracery.glb (ZERO z-fighting!)
  addLancetGlassPane(lancetEmerald,  -3.10, 2.04, apseZFront - 0.10, 1.06, 5.95, '+Z', 0.000, 0.333);
  addLancetGlassPane(lancetAmber,     0.00, 2.18, apseZFront - 0.10, 1.14, 6.18, '+Z', 0.333, 0.667);
  addLancetGlassPane(lancetSapphire,  3.10, 2.04, apseZFront - 0.10, 1.06, 5.95, '+Z', 0.667, 1.000);

  // =========================================================================
  // 7. SOLID SOUTH NARTHEX ENTRANCE WALL (Z = +14.0) & CARVED OAK PORTAL DOORS
  //    Encloses the cathedral behind the camera so 5-bounce GI is truly architectural!
  // =========================================================================
  const szIn = L.southWallZ;
  const szOut = L.southWallZ + 1.05;
  // Side aisle south walls + upper south gable wall
  ashlarWalls.addBox(-L.aisleHalfWidth - wallT, 0.0, szIn, -2.4, 17.6, szOut, 2.8, 8);
  ashlarWalls.addBox( 2.4, 0.0, szIn,  L.aisleHalfWidth + wallT, 17.6, szOut, 2.8, 8);
  ashlarWalls.addBox(-2.4, 5.8, szIn,  2.4, 17.6, szOut, 2.8);
  // Deep recessed Gothic portal jambs & arch lintel
  stoneTrim.addBox(-2.85, 0.0, szIn - 0.55, -2.35, 6.2, szIn + 0.1, 2.2, 8);
  stoneTrim.addBox( 2.35, 0.0, szIn - 0.55,  2.85, 6.2, szIn + 0.1, 2.2, 8);
  stoneTrim.addBox(-2.95, 5.75, szIn - 0.60, 2.95, 6.45, szIn + 0.1, 2.2);
  // Heavy double carved oak sanctuary doors (closing the entrance recess)
  portalOak.addBox(-2.36, 0.0, szIn + 0.18, -0.04, 5.80, szIn + 0.45, 2.2, 8);
  portalOak.addBox( 0.04, 0.0, szIn + 0.18,  2.36, 5.80, szIn + 0.45, 2.2, 8);
  stoneTrim.addBox(-0.06, 0.0, szIn + 0.08,  0.06, 5.80, szIn + 0.48, 2.0, 8);

  // =========================================================================
  // 8. EXTERIOR SUNLIT COURTYARD GROUND & CLOISTER RUIN WALLS
  //    Visible through the shattered East & West lancet windows alongside courtyard_tree.glb!
  // =========================================================================
  // East sunlit cloister courtyard ground & low mossy garden wall
  courtyardGnd.addBox(L.aisleHalfWidth + wallT - 0.1, -0.35, -26.0, 28.0, -0.10, 18.0, 3.6, 8 | 1 | 2 | 16 | 32);
  courtyardGnd.addBox(-28.0, -0.35, -26.0, -L.aisleHalfWidth - wallT + 0.1, -0.10, 18.0, 3.6, 8 | 1 | 2 | 16 | 32);
  // Low distant cloister garden wall on East (+X = 21.5) & West (-X = -21.5) framing the trees
  ashlarWalls.addBox(21.5, -0.15, -22.0, 22.3, 2.45, 16.0, 3.0, 8);
  ashlarWalls.addBox(-22.3, -0.15, -22.0, -21.5, 2.45, 16.0, 3.0, 8);

  const staticMeshes = [
    floorMarble.build(),
    chancelMarble.build(),
    ashlarWalls.build(),
    frescoVaults.build(),
    stoneTrim.build(),
    portalOak.build(),
    courtyardGnd.build(),
  ];

  // Pack crisp 2048x2048 MaxRects UV2 atlas identically for C++ bake AND Three.js runtime!
  const atlasStats = packUV2Atlas(staticMeshes, {
    atlasSize: L.lightmapSize,
    paddingPx: 10,
    allowRotate: true,
    autoSplitSeams: true,
  });

  // Apply post-atlas millimeter offsets so ZERO coplanar triangles exist while preserving exact baked UV2s!
  applyPostAtlasOps(staticMeshes);

  const nonLightmapMeshes = [
    ironRods.build(),
    roseGlass.build(),
    lancetEmerald.build(),
    lancetAmber.build(),
    lancetSapphire.build(),
    sideGlassEast.build(),
    sideGlassWest.build(),
  ];

  return {
    staticMeshes,
    nonLightmapMeshes,
    allMeshes: [...staticMeshes, ...nonLightmapMeshes],
    atlasStats,
  };
}
