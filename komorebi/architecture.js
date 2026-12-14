// KOMOREBI v2 — Deterministic Procedural Kyoto Onsen Bathhouse & Shinto Courtyard Architecture
// Zero Three.js dependency: runs identically in Apple JSC (offline C++20 GI v2 bake) and Browser WebGL2.
// Packs clean non-overlapping MaxRects UV2 charts via tools/gi-baker/scene_writer_v2.js.

import {
  packUV2Atlas,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
} from '../tools/gi-baker/scene_writer_v2.js';
import { LAYOUT } from './config.js';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class MeshBuilder {
  constructor(name, materialKey, opts = {}) {
    this.name = name;
    this.materialKey = materialKey;
    this.albedo = opts.albedo ?? [0.5, 0.5, 0.5];
    this.emissive = opts.emissive ?? [0, 0, 0];
    this.receiveLightmap = opts.receiveLightmap ?? true;
    this.uvScale = opts.uvScale ?? 1.0;
    this.texScale = opts.texScale ?? 0.5; // world meters -> UV repeats
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
    this.postAtlasOps = [];
  }

  recordPostOp(fn, adjust) {
    const startTri = this.idx.length / 3;
    fn();
    const endTri = this.idx.length / 3;
    if (endTri > startTri) {
      this.postAtlasOps.push({ startTri, endTri, adjust });
    }
  }

  addQuad(p0, p1, p2, p3, n, u0, v0, u1, v1) {
    const base = this.pos.length / 3;
    this.pos.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    for (let i = 0; i < 4; i++) this.nrm.push(n[0], n[1], n[2]);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addTri(p0, p1, p2, n, uv0, uv1, uv2) {
    const base = this.pos.length / 3;
    this.pos.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2]
    );
    for (let i = 0; i < 3; i++) this.nrm.push(n[0], n[1], n[2]);
    this.uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    this.idx.push(base, base + 1, base + 2);
  }

  /**
   * Adds an axis-aligned box [x0..x1, y0..y1, z0..z1] with crisp outward normals and metric UVs.
   * `skipFaces` bitmask: 1:+X, 2:-X, 4:+Y, 8:-Y, 16:+Z, 32:-Z
   */
  addBox(x0, y0, z0, x1, y1, z1, opts = {}) {
    const skip = opts.skipFaces ?? 0;
    const s = opts.texScale ?? this.texScale;
    const uOff = opts.uOff ?? 0;
    const vOff = opts.vOff ?? 0;
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (w <= 1e-5 || h <= 1e-5 || d <= 1e-5) return;

    // +Y (top)
    if (!(skip & 4)) {
      this.addQuad(
        [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
        [0, 1, 0],
        x0 * s + uOff, z0 * s + vOff, x1 * s + uOff, z1 * s + vOff
      );
    }
    // -Y (bottom)
    if (!(skip & 8)) {
      this.addQuad(
        [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
        [0, -1, 0],
        x0 * s + uOff, z0 * s + vOff, x1 * s + uOff, z1 * s + vOff
      );
    }
    // +Z (front / south)
    if (!(skip & 16)) {
      this.addQuad(
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
        [0, 0, 1],
        x0 * s + uOff, y0 * s + vOff, x1 * s + uOff, y1 * s + vOff
      );
    }
    // -Z (back / north)
    if (!(skip & 32)) {
      this.addQuad(
        [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
        [0, 0, -1],
        x0 * s + uOff, y0 * s + vOff, x1 * s + uOff, y1 * s + vOff
      );
    }
    // +X (east)
    if (!(skip & 1)) {
      this.addQuad(
        [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
        [1, 0, 0],
        z0 * s + uOff, y0 * s + vOff, z1 * s + uOff, y1 * s + vOff
      );
    }
    // -X (west)
    if (!(skip & 2)) {
      this.addQuad(
        [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
        [-1, 0, 0],
        z0 * s + uOff, y0 * s + vOff, z1 * s + uOff, y1 * s + vOff
      );
    }
  }

  /**
   * Adds a rotated rectangular beam/slab from pA to pB with cross-section (width along side, height along up).
   */
  addBeam(pA, pB, width, height, opts = {}) {
    const s = opts.texScale ?? this.texScale;
    const dx = pB[0] - pA[0], dy = pB[1] - pA[1], dz = pB[2] - pA[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const fx = dx / len, fy = dy / len, fz = dz / len;

    // Right axis perpendicular to forward & world Y (cross(up, forward))
    let rx = fz, ry = 0, rz = -fx;
    let rl = Math.hypot(rx, rz);
    if (rl < 1e-4) { rx = 1; ry = 0; rz = 0; rl = 1; }
    rx /= rl; rz /= rl;

    // Local Up = cross(forward, right) -> right-handed basis (right, up, forward) with r x u = f!
    const ux = fy * rz - fz * ry;
    const uy = fz * rx - fx * rz;
    const uz = fx * ry - fy * rx;

    const hw = width * 0.5, hh = height * 0.5;
    const pt = (end, sr, su) => [
      end[0] + rx * (sr * hw) + ux * (su * hh),
      end[1] + ry * (sr * hw) + uy * (su * hh),
      end[2] + rz * (sr * hw) + uz * (su * hh),
    ];

    const a00 = pt(pA, -1, -1), a10 = pt(pA, 1, -1), a11 = pt(pA, 1, 1), a01 = pt(pA, -1, 1);
    const b00 = pt(pB, -1, -1), b10 = pt(pB, 1, -1), b11 = pt(pB, 1, 1), b01 = pt(pB, -1, 1);

    // Top (+u): (+f) x (+r) = +u
    this.addQuad(a01, b01, b11, a11, [ux, uy, uz], 0, 0, len * s, width * s);
    // Bottom (-u): (+r) x (+f) = -u
    this.addQuad(a00, a10, b10, b00, [-ux, -uy, -uz], 0, 0, width * s, len * s);
    // Right (+r): (+u) x (+f) = +r
    this.addQuad(a10, a11, b11, b10, [rx, ry, rz], 0, 0, height * s, len * s);
    // Left (-r): (+u) x (-f) = -r
    this.addQuad(b00, b01, a01, a00, [-rx, -ry, -rz], 0, 0, height * s, len * s);
    // End caps
    if (!opts.skipCaps) {
      // End A (-f): (+u) x (+r) = -f
      this.addQuad(a00, a01, a11, a10, [-fx, -fy, -fz], 0, 0, height * s, width * s);
      // End B (+f): (+r) x (+u) = +f
      this.addQuad(b00, b10, b11, b01, [fx, fy, fz], 0, 0, width * s, height * s);
    }
  }

  /**
   * Adds a horizontal octagonal/irregular stone stepping slab centered at (cx, y0..y1, cz).
   */
  addSteppingStone(cx, y0, y1, cz, rx, rz, yaw = 0, sides = 8) {
    const s = this.texScale;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const ringTop = [];
    const ringBot = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
      // Subtle organic beveling of rectangular-oval garden stepping stone
      const ca = Math.cos(a), sa = Math.sin(a);
      const sq = 1.0 / Math.pow(Math.pow(Math.abs(ca), 3.2) + Math.pow(Math.abs(sa), 3.2), 1.0 / 3.2);
      const lx = ca * sq * rx;
      const lz = sa * sq * rz;
      const wx = cx + lx * c - lz * sn;
      const wz = cz + lx * sn + lz * c;
      ringTop.push([wx, y1, wz]);
      ringBot.push([wx, y0, wz]);
    }
    // Top polygon fan (CCW looking from +Y -> reverse order)
    const centerTop = [cx, y1, cz];
    for (let i = 0; i < sides; i++) {
      const p1 = ringTop[i];
      const p2 = ringTop[(i + 1) % sides];
      this.addTri(
        centerTop, p2, p1,
        [0, 1, 0],
        [cx * s, cz * s], [p2[0] * s, p2[2] * s], [p1[0] * s, p1[2] * s]
      );
    }
    // Side vertical strips (outward CCW winding!)
    for (let i = 0; i < sides; i++) {
      const t0 = ringTop[i], t1 = ringTop[(i + 1) % sides];
      const b0 = ringBot[i], b1 = ringBot[(i + 1) % sides];
      const ex = b1[0] - b0[0], ez = b1[2] - b0[2];
      const el = Math.hypot(ex, ez) || 1;
      const nx = ez / el, nz = -ex / el;
      this.addQuad(b1, b0, t0, t1, [nx, 0, nz], 0, y0 * s, el * s, y1 * s);
    }
  }

  /**
   * Adds a high-resolution smooth-shaded river-worn mossy garden boulder (for volume-lit static shoreline boulders).
   */
  addBoulder(cx, cy, cz, rx, ry, rz, seed = 1) {
    const rng = mulberry32(seed);
    const stacks = 12, slices = 18;
    const baseV = this.pos.length / 3;
    const verts = [];
    const s = this.texScale * 1.15;

    for (let st = 0; st <= stacks; st++) {
      const phi = (st / stacks) * Math.PI;
      const sinP = Math.sin(phi), cosP = Math.cos(phi);
      for (let sl = 0; sl <= slices; sl++) {
        const theta = (sl / slices) * Math.PI * 2;
        const ux = sinP * Math.cos(theta);
        const uy = cosP;
        const uz = sinP * Math.sin(theta);
        // Multi-frequency organic river-stone displacement
        const n = 1.0
          + 0.14 * Math.sin(ux * 3.1 + seed) * Math.cos(uz * 2.9 - seed * 0.6)
          + 0.08 * Math.cos(uy * 3.9 + ux * 2.7 + seed * 1.7)
          + 0.04 * Math.sin((ux - uz) * 5.8 + uy * 4.2 + seed * 2.3);
        let ly = uy * ry * n;
        if (ly < -ry * 0.34) ly = -ry * 0.34 + (ly + ry * 0.34) * 0.22;
        const px = cx + ux * rx * n;
        const py = cy + ly + ry * 0.26;
        const pz = cz + uz * rz * n;
        verts.push([px, py, pz]);
        this.pos.push(px, py, pz);
        this.nrm.push(0, 0, 0); // accumulated smooth normals below
        // Smooth triplanar-free cylindrical/spherical granite UVs (eliminates vertical diagonal UV stretching on macro boulders!)
        const absUx = Math.abs(ux), absUy = Math.abs(uy), absUz = Math.abs(uz);
        if (absUy >= absUx && absUy >= absUz) {
          this.uv.push(px * s * 0.9, pz * s * 0.9);
        } else if (absUx >= absUz) {
          this.uv.push(pz * s * 0.9, py * s * 0.9);
        } else {
          this.uv.push(px * s * 0.9, py * s * 0.9);
        }
      }
    }

    const rowStride = slices + 1;
    const accN = new Float32Array(verts.length * 3);
    const addTriSmooth = (ia, ib, ic) => {
      const a = verts[ia], b = verts[ib], c = verts[ic];
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
      const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      const gx = e1y * e2z - e1z * e2y;
      const gy = e1z * e2x - e1x * e2z;
      const gz = e1x * e2y - e1y * e2x;
      if (gx * gx + gy * gy + gz * gz < 1e-12) return;
      this.idx.push(baseV + ia, baseV + ib, baseV + ic);
      for (const vi of [ia, ib, ic]) {
        accN[vi * 3]     += gx;
        accN[vi * 3 + 1] += gy;
        accN[vi * 3 + 2] += gz;
      }
    };

    for (let st = 0; st < stacks; st++) {
      for (let sl = 0; sl < slices; sl++) {
        const i00 = st * rowStride + sl;
        const i10 = (st + 1) * rowStride + sl;
        const i11 = i10 + 1;
        const i01 = i00 + 1;
        if (st > 0) addTriSmooth(i00, i11, i10);
        if (st < stacks - 1) addTriSmooth(i00, i01, i11);
      }
    }

    // Weld seam normals across sl=0 and sl=slices so lighting is 100% seamless around every boulder!
    for (let st = 0; st <= stacks; st++) {
      const i0 = (st * rowStride) * 3;
      const i1 = (st * rowStride + slices) * 3;
      const sx = accN[i0] + accN[i1];
      const sy = accN[i0 + 1] + accN[i1 + 1];
      const sz = accN[i0 + 2] + accN[i1 + 2];
      accN[i0] = accN[i1] = sx;
      accN[i0 + 1] = accN[i1 + 1] = sy;
      accN[i0 + 2] = accN[i1 + 2] = sz;
    }

    for (let i = 0; i < verts.length; i++) {
      const nx = accN[i * 3], ny = accN[i * 3 + 1], nz = accN[i * 3 + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      const outO = (baseV + i) * 3;
      this.nrm[outO]     = nx / l;
      this.nrm[outO + 1] = ny / l;
      this.nrm[outO + 2] = nz / l;
    }
    void rng();
  }

  toPlainMesh() {
    return {
      name: this.name,
      materialKey: this.materialKey,
      albedo: this.albedo,
      emissive: this.emissive,
      receiveLightmap: this.receiveLightmap,
      uvScale: this.uvScale,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      uvs: new Float32Array(this.uv),
      indices: new Uint32Array(this.idx),
      flags: this.receiveLightmap
        ? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP)
        : GI_FLAG_CAST_SHADOW,
      postAtlasOps: this.postAtlasOps,
    };
  }
}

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
          adjust(pos, vi * 3);
        }
      }
    }
    delete m.postAtlasOps;
  }
}

/**
 * Builds the entire static Kyoto Onsen Bathhouse & Rain-Cleared Shinto Courtyard architecture,
 * and packs all lightmapped architectural meshes into a uniform MaxRects 2048x2048 UV2 atlas.
 */
export function buildKomorebiArchitecture() {
  const { deckY, engawaY, courtyardY, sanctuaryY, pool, pond } = LAYOUT;

  // 1. Lightmapped static architectural groups (receive 2048x2048 5-bounce GI v2 lightmaps!)
  const basaltDeck = new MeshBuilder('arch_basalt_deck', 'basalt_deck', {
    albedo: [0.22, 0.22, 0.23], texScale: 0.42, uvScale: 1.0,
  });
  const graniteCoping = new MeshBuilder('arch_granite_coping', 'granite_coping', {
    albedo: [0.34, 0.34, 0.32], texScale: 0.55, uvScale: 1.05,
  });
  const shikkuiPlaster = new MeshBuilder('arch_shikkui_plaster', 'shikkui_plaster', {
    albedo: [0.76, 0.72, 0.65], texScale: 0.32, uvScale: 1.1,
  });
  const yakisugiTimber = new MeshBuilder('arch_yakisugi_timber', 'yakisugi_timber', {
    albedo: [0.16, 0.13, 0.11], texScale: 0.48, uvScale: 0.9,
  });
  const hinokiTrim = new MeshBuilder('arch_hinoki_trim', 'hinoki_trim', {
    albedo: [0.64, 0.47, 0.29], texScale: 0.65, uvScale: 1.0,
  });
  const tatamiMats = new MeshBuilder('arch_tatami_mats', 'tatami_mats', {
    albedo: [0.56, 0.52, 0.36], texScale: 0.55, uvScale: 1.1,
  });
  const tatamiHeri = new MeshBuilder('arch_tatami_heri', 'tatami_heri', {
    albedo: [0.09, 0.10, 0.13], texScale: 1.0, uvScale: 0.5,
  });
  const courtyardEarth = new MeshBuilder('arch_courtyard_earth', 'courtyard_earth', {
    albedo: [0.18, 0.22, 0.14], texScale: 0.36, uvScale: 0.85,
  });

  // 2. Volume-lit organic mossy shoreline boulders (cast GI shadows/bounce, lit by 6-face ambient cube + contact AO!)
  const mossBoulders = new MeshBuilder('arch_moss_boulders', 'moss_boulders', {
    albedo: [0.24, 0.28, 0.20], texScale: 0.65, receiveLightmap: false,
  });

  // =========================================================================
  // A. BATHHOUSE WET BASALT DECK & SUNKEN THERMAL ONSEN POOL
  // =========================================================================
  // Deck surrounding pool (X: -8.6..+4.4, Z: -8.9..+2.2, top Y = deckY = 0.24)
  // West deck slab
  basaltDeck.addBox(-8.6, -0.75, -8.9, pool.minX, deckY, 2.2, { skipFaces: 8 });
  // East narrow apron strip beside engawa step
  basaltDeck.addBox(pool.maxX, -0.75, -8.9, 4.45, deckY, 2.2, { skipFaces: 8 });
  // North deck slab behind pool
  basaltDeck.addBox(pool.minX, -0.75, -8.9, pool.maxX, deckY, pool.minZ, { skipFaces: 8 });
  // South deck slab between pool & courtyard threshold
  basaltDeck.addBox(pool.minX, -0.75, pool.maxZ, pool.maxX, deckY, 2.2, { skipFaces: 8 });

  // Sunken Onsen Pool floor & underwater soaking ledges (water datum Y = 0.00)
  basaltDeck.addBox(pool.minX, pool.floorY - 0.15, pool.minZ, pool.maxX, pool.floorY, pool.maxZ, { skipFaces: 8 });
  // Underwater basalt soaking bench along north & west interior edges (Y = -0.34)
  basaltDeck.addBox(pool.minX, pool.floorY, pool.minZ, pool.maxX, -0.34, pool.minZ + 0.72, { skipFaces: 8 | 32 });
  basaltDeck.addBox(pool.minX, pool.floorY, pool.minZ + 0.72, pool.minX + 0.68, -0.34, pool.maxZ, { skipFaces: 8 | 2 });
  // Entry underwater step on SE pool corner
  basaltDeck.addBox(pool.maxX - 1.35, pool.floorY, pool.maxZ - 0.75, pool.maxX, -0.26, pool.maxZ, { skipFaces: 8 | 1 | 16 });

  // Beveled Ashlar Granite Pool Coping Curbs (segmented stone blocks around pool edge -> crisp roundEdge highlights!)
  const copeTop = deckY + 0.075;
  const copeW = 0.38;
  // North coping blocks (4 blocks)
  for (let i = 0; i < 4; i++) {
    const sx0 = pool.minX - copeW + i * ((pool.maxX - pool.minX + copeW * 2) / 4);
    const sx1 = pool.minX - copeW + (i + 1) * ((pool.maxX - pool.minX + copeW * 2) / 4) - 0.014;
    graniteCoping.addBox(sx0, 0.01, pool.minZ - copeW, sx1, copeTop, pool.minZ + 0.02, { skipFaces: 8 });
  }
  // South coping blocks (4 blocks)
  for (let i = 0; i < 4; i++) {
    const sx0 = pool.minX - copeW + i * ((pool.maxX - pool.minX + copeW * 2) / 4);
    const sx1 = pool.minX - copeW + (i + 1) * ((pool.maxX - pool.minX + copeW * 2) / 4) - 0.014;
    graniteCoping.addBox(sx0, 0.01, pool.maxZ - 0.02, sx1, copeTop, pool.maxZ + copeW, { skipFaces: 8 });
  }
  // West coping blocks (3 blocks)
  for (let i = 0; i < 3; i++) {
    const sz0 = pool.minZ + 0.02 + i * ((pool.maxZ - pool.minZ - 0.04) / 3);
    const sz1 = pool.minZ + 0.02 + (i + 1) * ((pool.maxZ - pool.minZ - 0.04) / 3) - 0.014;
    graniteCoping.addBox(pool.minX - copeW, 0.01, sz0, pool.minX + 0.02, copeTop, sz1, { skipFaces: 8 });
  }
  // East coping blocks (3 blocks)
  for (let i = 0; i < 3; i++) {
    const sz0 = pool.minZ + 0.02 + i * ((pool.maxZ - pool.minZ - 0.04) / 3);
    const sz1 = pool.minZ + 0.02 + (i + 1) * ((pool.maxZ - pool.minZ - 0.04) / 3) - 0.014;
    graniteCoping.addBox(pool.maxX - 0.02, 0.01, sz0, pool.maxX + copeW, copeTop, sz1, { skipFaces: 8 });
  }

  // Front courtyard threshold apron & step down from bath deck (Z: 2.2..3.65, Y = courtyardY = 0.14)
  basaltDeck.addBox(-8.8, -0.60, 2.2, 8.8, courtyardY, 3.68, { skipFaces: 8 });
  // Wide beveled granite entry step slab at Z = 2.05..2.55
  graniteCoping.addBox(-3.6, courtyardY, 2.18, 3.6, deckY - 0.01, 2.66, { skipFaces: 8 });

  // =========================================================================
  // B. ELEVATED EAST TATAMI ENGAWA VERANDA (X: 4.42..8.50, Z: -8.8..+2.15, Y = 0.56)
  // =========================================================================
  // Supporting hinoki deck platform & step edge
  hinokiTrim.addBox(4.42, deckY, -8.85, 8.55, engawaY, 2.15, { skipFaces: 8 });
  // Intermediate cedar step alongside the pool deck
  hinokiTrim.addBox(4.06, deckY, -5.6, 4.44, deckY + 0.16, 1.4, { skipFaces: 8 });
  // Low wooden balustrade / veranda rail on north-west engawa corner (holds draped onsen linen towel!)
  yakisugiTimber.addBox(4.48, engawaY, -8.4, 4.62, engawaY + 0.72, -8.26);
  yakisugiTimber.addBox(4.48, engawaY, -5.8, 4.62, engawaY + 0.72, -5.66);
  hinokiTrim.addBox(4.46, engawaY + 0.68, -8.48, 4.64, engawaY + 0.76, -5.58);
  // Shoji bottom runner sill (shikii) & top lintel beam (kamoi) along East wall (X = 8.32) & South opening (Z = 1.92)
  hinokiTrim.addBox(8.20, engawaY, -7.2, 8.46, engawaY + 0.035, 1.98);
  yakisugiTimber.addBox(8.18, engawaY + 2.50, -8.85, 8.52, engawaY + 2.74, 2.15);
  hinokiTrim.recordPostOp(
    () => hinokiTrim.addBox(4.45, engawaY, 1.80, 8.46, engawaY + 0.035, 2.04),
    (pos, p) => { if (pos[p] > 8.194) pos[p] = 8.194; }
  );
  yakisugiTimber.recordPostOp(
    () => yakisugiTimber.addBox(4.35, engawaY + 2.50, 1.82, 8.52, engawaY + 2.74, 2.14),
    (pos, p) => { if (pos[p] > 8.174) pos[p] = 8.174; }
  );

  // Modular Kyoto Tatami Mats (2 columns x 4 rows on engawa top Y = 0.565) with dark indigo Heri borders!
  const tatCols = [4.72, 6.42];
  const tatRows = [-7.95, -5.55, -3.15, -0.75];
  const matW = 1.62, matL = 2.30, border = 0.045;
  for (let r = 0; r < tatRows.length; r++) {
    for (let c = 0; c < tatCols.length; c++) {
      const mx0 = tatCols[c];
      const mz0 = tatRows[r];
      const mx1 = mx0 + matW;
      const mz1 = mz0 + matL;
      // Dark Heri border base slab
      tatamiHeri.addBox(mx0, engawaY, mz0, mx1, engawaY + 0.022, mz1, { skipFaces: 8 });
      // Woven Rush Tatami panel inset slightly above heri
      tatamiMats.addBox(mx0 + border, engawaY + 0.018, mz0 + border, mx1 - border, engawaY + 0.026, mz1 - border, {
        skipFaces: 8,
        uOff: c * 0.37,
        vOff: r * 0.29,
      });
    }
  }

  // Warm Hinoki Bath Bench along the West Wall (X: -8.25..-7.45, Z: -5.2..-2.2)
  hinokiTrim.addBox(-8.22, deckY + 0.36, -5.15, -7.45, deckY + 0.44, -2.25);
  yakisugiTimber.addBox(-8.12, deckY, -4.85, -7.56, deckY + 0.36, -4.70);
  yakisugiTimber.addBox(-8.12, deckY, -2.70, -7.56, deckY + 0.36, -2.55);

  // =========================================================================
  // C. BATHHOUSE WALLS (SHINKABE LIME PLASTER + YAKISUGI WAINSCOTING + TOKONOMA)
  // =========================================================================
  const wainscotTop = 1.48;
  const wallTop = 5.45;

  // --- North Back Wall (Z = -8.90, X: -8.65..+8.65) with centered Tokonoma Alcove (X: -2.4..+2.4) ---
  // Wainscoting left & right of alcove
  yakisugiTimber.addBox(-8.65, deckY, -9.02, -2.40, wainscotTop, -8.82);
  yakisugiTimber.addBox( 2.40, deckY, -9.02,  8.65, wainscotTop, -8.82);
  // Beveled cedar chair rail (trim west corner flush with west wall rail post-atlas -> ZERO z-fighting!)
  yakisugiTimber.recordPostOp(
    () => yakisugiTimber.addBox(-8.65, wainscotTop, -9.04, -2.36, wainscotTop + 0.10, -8.76),
    (pos, p) => { if (pos[p] < -8.54) pos[p] = -8.54; }
  );
  yakisugiTimber.addBox( 2.36, wainscotTop, -9.04,  8.65, wainscotTop + 0.10, -8.76);
  // Upper Shikkui plaster walls (left, right, and header above alcove clerestory)
  shikkuiPlaster.addBox(-8.65, wainscotTop + 0.10, -9.08, -2.40, wallTop, -8.86);
  shikkuiPlaster.addBox( 2.40, wainscotTop + 0.10, -9.08,  8.65, wallTop, -8.86);
  // Recessed Tokonoma Sanctuary Niche (Z = -9.55..-8.86, X = -2.4..+2.4)
  graniteCoping.recordPostOp(
    () => graniteCoping.addBox(-2.45, deckY, -9.58, 2.45, deckY + 0.24, -8.82), // stone tokonoma dais
    (pos, p) => { if (pos[p + 2] > -8.85) pos[p + 2] = -8.805; }
  );
  shikkuiPlaster.addBox(-2.45, deckY + 0.24, -9.72, 2.45, 3.88, -9.54); // recessed back plaster wall
  shikkuiPlaster.recordPostOp(
    () => {
      shikkuiPlaster.addBox(-2.55, deckY, -9.72, -2.38, 4.75, -8.86); // niche west cheek
      shikkuiPlaster.addBox( 2.38, deckY, -9.72,  2.55, 4.75, -8.86); // niche east cheek
    },
    (pos, p) => { if (pos[p + 2] > -8.868) pos[p + 2] = -8.868; }
  );
  // Subtle northern transom clerestory opening at Y = 3.88..4.55 with vertical cedar lattice mullions!
  shikkuiPlaster.recordPostOp(
    () => shikkuiPlaster.addBox(-2.45, 4.55, -9.08, 2.45, wallTop, -8.86),
    (pos, p) => { pos[p] = Math.max(-2.40, Math.min(2.40, pos[p])); }
  );
  yakisugiTimber.addBox(-2.48, 3.84, -9.08, 2.48, 3.94, -8.80);
  yakisugiTimber.addBox(-2.48, 4.50, -9.08, 2.48, 4.60, -8.80);
  for (let mx = -1.92; mx <= 1.95; mx += 0.64) {
    yakisugiTimber.addBox(mx - 0.03, 3.94, -8.98, mx + 0.03, 4.50, -8.90);
  }

  // --- West Wall (X = -8.65, Z: -8.90..+2.20) ---
  yakisugiTimber.addBox(-8.82, deckY, -8.90, -8.60, wainscotTop, 2.20);
  yakisugiTimber.addBox(-8.84, wainscotTop, -8.90, -8.54, wainscotTop + 0.10, 2.20);
  shikkuiPlaster.addBox(-8.92, wainscotTop + 0.10, -8.90, -8.64, wallTop, 2.20);
  // Decorative shinkabe vertical timber pilasters & horizontal mid-rails (stepped joinery post-atlas -> ZERO z-fighting!)
  yakisugiTimber.recordPostOp(
    () => {
      for (const pz of [-6.6, -4.4, -2.2, 0.0]) {
        yakisugiTimber.addBox(-8.68, wainscotTop, pz - 0.09, -8.54, wallTop, pz + 0.09);
      }
    },
    (pos, p) => { if (pos[p] > -8.55) pos[p] = -8.532; }
  );
  yakisugiTimber.recordPostOp(
    () => yakisugiTimber.addBox(-8.68, 3.55, -8.85, -8.54, 3.70, 2.15),
    (pos, p) => { if (pos[p] > -8.55) pos[p] = -8.536; }
  );
  yakisugiTimber.recordPostOp(
    () => {
      for (const px of [-6.4, -4.4, 4.4, 6.4]) {
        yakisugiTimber.addBox(px - 0.09, wainscotTop, -8.90, px + 0.09, wallTop, -8.76);
      }
    },
    (pos, p) => { if (pos[p + 2] > -8.77) pos[p + 2] = -8.752; }
  );
  yakisugiTimber.recordPostOp(
    () => {
      yakisugiTimber.addBox(-8.65, 3.55, -8.90, -2.40, 3.70, -8.76);
      yakisugiTimber.addBox( 2.40, 3.55, -8.90,  8.65, 3.70, -8.76);
    },
    (pos, p) => {
      if (pos[p + 2] > -8.77) pos[p + 2] = -8.756;
      if (pos[p] < -8.536) pos[p] = -8.536;
    }
  );

  // --- East Wall Upper Plaster Header & Flanking Solid Bays around the 3 Backlit Shoji Screens ---
  // Solid plaster pier at NE corner (Z: -8.9..-7.15) & upper transoms above shoji screens (Y: 3.25..5.45)
  yakisugiTimber.addBox(8.56, engawaY, -8.90, 8.78, 1.75, -7.12);
  shikkuiPlaster.addBox(8.60, 1.75, -8.90, 8.88, wallTop, -7.12);
  shikkuiPlaster.addBox(8.56, engawaY + 2.74, -7.15, 8.88, wallTop, 2.20);
  // Subtle exterior bamboo garden privacy backdrop slightly east of shoji so sunlight filters through cleanly
  // (Leaving X > 8.6 completely open to the SE golden sun between Y = 0.56 and Y = 3.25!)

  // =========================================================================
  // D. CATHEDRAL TIMBER PAVILION FRAME, BEAMS, RAFTERS & OPEN SKYLIGHT BAYS
  // =========================================================================
  // Primary heavy squared yakisugi columns (hashira) + granite soseki plinths
  const mainColumns = [
    // North wall engaged columns
    [-8.35, -8.65, deckY, 5.50], [-4.35, -8.65, deckY, 5.50],
    [ 4.35, -8.65, engawaY, 5.50], [ 8.35, -8.65, engawaY, 5.50],
    // Mid-hall colonnade flanking the onsen pool
    [-8.35, -4.40, deckY, 5.50], [-4.35, -4.40, deckY, 5.50],
    [ 4.35, -4.40, engawaY, 5.50], [ 8.35, -4.40, engawaY, 5.50],
    // Front courtyard veranda colonnade (dramatically framing the view of the Torii & maples!)
    [-8.35,  1.95, deckY, 4.35], [-4.35,  1.95, deckY, 4.35],
    [ 4.35,  1.95, engawaY, 4.35], [ 8.35,  1.95, engawaY, 4.35],
  ];
  for (const [cx, cz, baseY, topY] of mainColumns) {
    // Beveled granite column foundation plinth (soseki)
    graniteCoping.addBox(cx - 0.25, baseY - 0.02, cz - 0.25, cx + 0.25, baseY + 0.16, cz + 0.25, { skipFaces: 8 });
    // Heavy charred cedar pillar
    yakisugiTimber.addBox(cx - 0.16, baseY + 0.14, cz - 0.16, cx + 0.16, topY, cz + 0.16);
  }

  // Heavy mortised longitudinal beams (along Z) & transverse tie-beams (along X)
  // Front eave header lintel beam (Z = 1.95, Y = 4.10..4.48)
  yakisugiTimber.addBox(-8.85, 4.08, 1.76, 8.85, 4.46, 2.14);
  // Mid-hall dramatic cathedral tie-beams (Z = -4.40, Z = -8.65; proud +/-12mm of columns post-atlas -> ZERO z-fighting!)
  yakisugiTimber.recordPostOp(
    () => yakisugiTimber.addBox(-8.65, 4.88, -4.56, 8.65, 5.26, -4.24),
    (pos, p) => { pos[p + 2] += pos[p + 2] < -4.40 ? -0.012 : 0.012; }
  );
  yakisugiTimber.addBox(-8.65, 4.88, -8.80, 8.65, 5.26, -8.48);
  // Longitudinal purlin tie-beams at X = -8.35, -4.35, +4.35, +8.35 (proud +/-6mm of pilasters post-atlas -> ZERO z-fighting!)
  for (const bx of [-8.35, -4.35, 4.35, 8.35]) {
    yakisugiTimber.recordPostOp(
      () => yakisugiTimber.addBox(bx - 0.14, 4.34, -8.85, bx + 0.14, 4.66, 2.10),
      (pos, p) => { pos[p] += pos[p] < bx ? -0.006 : 0.006; }
    );
  }
  // Traditional diagonal timber knee-braces (hijiki) at colonnade junctions
  for (const bx of [-4.35, 4.35]) {
    yakisugiTimber.addBeam([bx, 3.55, 1.95], [bx + (bx < 0 ? 0.85 : -0.85), 4.22, 1.95], 0.14, 0.16);
    yakisugiTimber.addBeam([bx, 4.15, -4.40], [bx + (bx < 0 ? 0.95 : -0.95), 4.98, -4.40], 0.14, 0.18);
  }

  // Pitched Cathedral Roof Geometry:
  // Ridge along X at Z_ridge = -4.40, Y_ridge = 7.15
  // South slope down to Z_south = +2.20, Y_south = 4.45 (pitch = 22.2 deg)
  // North slope down to Z_north = -9.20, Y_north = 5.45 (meets north wall cleanly!)
  const zRidge = -4.40, yRidge = 7.15;
  const zSouth =  2.20, ySouth = 4.45;
  const zNorth = -9.20, yNorth = 5.45;

  // King posts (tsuka) & upper collar ties at Z = -4.40
  for (const kx of [-8.35, -4.35, 0.0, 4.35, 8.35]) {
    yakisugiTimber.addBox(kx - 0.11, 5.22, zRidge - 0.11, kx + 0.11, yRidge - 0.12, zRidge + 0.11);
  }
  // Massive central ridge beam (munagi) & mid-slope purlins (moya)
  yakisugiTimber.addBox(-8.95, yRidge - 0.24, zRidge - 0.16, 8.95, yRidge + 0.08, zRidge + 0.16);
  const lerpSlopeS = (t) => [zRidge + (zSouth - zRidge) * t, yRidge + (ySouth - yRidge) * t];
  const lerpSlopeN = (t) => [zRidge + (zNorth - zRidge) * t, yRidge + (yNorth - yRidge) * t];

  for (const t of [0.33, 0.67]) {
    const [zs, ys] = lerpSlopeS(t);
    yakisugiTimber.addBox(-8.90, ys - 0.20, zs - 0.11, 8.90, ys + 0.02, zs + 0.11);
    const [zn, yn] = lerpSlopeN(t);
    yakisugiTimber.addBox(-8.90, yn - 0.20, zn - 0.11, 8.90, yn + 0.02, zn + 0.11);
  }

  // Rhythmic Exposed Cathedral Ceiling Rafters (taruki, every ~1.22m along X!)
  for (let rx = -8.4; rx <= 8.45; rx += 1.20) {
    yakisugiTimber.addBeam([rx, yRidge + 0.04, zRidge], [rx, ySouth + 0.04, zSouth], 0.10, 0.16);
    yakisugiTimber.addBeam([rx, yRidge + 0.04, zRidge], [rx, yNorth + 0.04, zNorth], 0.10, 0.16);
  }

  // Solid North Roof Sheathing (complete enclosure on north slope)
  const northMidZ = (zRidge + zNorth) * 0.5;
  const northMidY = (yRidge + yNorth) * 0.5 + 0.16;
  yakisugiTimber.addBeam([0, yRidge + 0.15, zRidge], [0, yNorth + 0.15, zNorth], 18.0, 0.14);
  void northMidZ; void northMidY;

  // South Roof Sheathing WITH 3 SIGNATURE BROKEN/OPEN SKYLIGHT BAYS!
  // Solid lower eave band (t = 0.72..1.0) + solid upper ridge strip (t = 0.0..0.18)
  // Plus solid closed bays on far west/east flanks & central mullion pier,
  // leaving 3 dramatic open sky apertures right over the steaming onsen bath & deck:
  //   Aperture 1: X in [-7.2, -4.6], t in [0.20, 0.70]
  //   Aperture 2: X in [-3.8, -0.4], t in [0.18, 0.72] (HERO SUNBEAM RIGHT INTO ONSEN POOL!)
  //   Aperture 3: X in [+0.6, +3.9], t in [0.18, 0.72] (HERO SUNBEAM ON POOL + ENGAWA STEP!)
  const addSouthRoofPatch = (x0, x1, t0, t1) => {
    const [z0, y0] = lerpSlopeS(t0);
    const [z1, y1] = lerpSlopeS(t1);
    yakisugiTimber.addBeam([(x0 + x1) * 0.5, y0 + 0.15, z0], [(x0 + x1) * 0.5, y1 + 0.15, z1], x1 - x0, 0.14);
  };
  addSouthRoofPatch(-9.0, 9.0, 0.0, 0.18);   // Upper ridge sheathing
  addSouthRoofPatch(-9.0, 9.0, 0.72, 1.02);  // Lower eave band connecting to Blender kawara_roof_eave!
  addSouthRoofPatch(-9.0, -7.2, 0.18, 0.72); // Far-west solid bay
  addSouthRoofPatch(-4.6, -3.8, 0.18, 0.72); // West colonnade divider bay
  addSouthRoofPatch(-0.4,  0.6, 0.18, 0.72); // Center roof beam strip
  addSouthRoofPatch( 3.9,  9.0, 0.18, 0.72); // East roof bay shading the tatami engawa so backlit shoji pop!

  // West & East Gable Wall Infill under Pitched Roof (clean outward-facing inward polygons, zero sky leaks!)
  const addGable = (x, inwardSign) => {
    const n = [inwardSign, 0, 0];
    const s = 0.32;
    const baseY = 4.42;
    const pPeak = [x, yRidge + 0.08, zRidge];
    const pS    = [x, ySouth + 0.04, zSouth];
    const pN    = [x, yNorth + 0.04, zNorth];
    const pBaseN = [x, baseY, zNorth];
    const pBaseS = [x, baseY, zSouth];
    // For inwardSign = +1 (west gable facing +X): e1=(0,0,+z), e2=(0,+y,0) -> e1 x e2 = (-x)!
    // So CCW for +X normal: pBaseS -> pBaseN -> pN -> pPeak -> pS (from viewer at +X looking -X: left=+Z, right=-Z!)
    if (inwardSign > 0) {
      shikkuiPlaster.addTri(pBaseS, pBaseN, pN, n, [zSouth * s, baseY * s], [zNorth * s, baseY * s], [zNorth * s, yNorth * s]);
      shikkuiPlaster.addTri(pBaseS, pN, pPeak,  n, [zSouth * s, baseY * s], [zNorth * s, yNorth * s], [zRidge * s, yRidge * s]);
      shikkuiPlaster.addTri(pBaseS, pPeak, pS,  n, [zSouth * s, baseY * s], [zRidge * s, yRidge * s], [zSouth * s, ySouth * s]);
    } else {
      shikkuiPlaster.addTri(pBaseS, pN, pBaseN, n, [zSouth * s, baseY * s], [zNorth * s, yNorth * s], [zNorth * s, baseY * s]);
      shikkuiPlaster.addTri(pBaseS, pPeak, pN,  n, [zSouth * s, baseY * s], [zRidge * s, yRidge * s], [zNorth * s, yNorth * s]);
      shikkuiPlaster.addTri(pBaseS, pS, pPeak,  n, [zSouth * s, baseY * s], [zSouth * s, ySouth * s], [zRidge * s, yRidge * s]);
    }
  };
  addGable(-8.72,  1);
  addGable( 8.72, -1);

  // =========================================================================
  // E. COURTYARD MIRROR KOI POND, STEPPING STONES & MOSS GARDEN BANKS
  // =========================================================================
  // Koi pond floor (Y = -0.58)
  basaltDeck.addBox(pond.minX - 0.6, pond.floorY - 0.12, pond.minZ - 0.4, pond.maxX + 0.6, pond.floorY, pond.maxZ + 0.4, { skipFaces: 8 });

  // Mossy garden earth banks surrounding the koi pond (recessed 8-12mm below basalt apron post-atlas -> ZERO z-fighting!)
  courtyardEarth.recordPostOp(
    () => {
      courtyardEarth.addBox(-11.2, -0.60, 2.0, -8.2, courtyardY, 11.2, { skipFaces: 8 });
      courtyardEarth.addBox(  8.2, -0.60, 2.0, 11.2, courtyardY, 11.2, { skipFaces: 8 });
    },
    (pos, p) => { pos[p + 1] -= 0.008; }
  );
  // Courtyard NW & NE corner moss shelves framing the maple trees & tsukubai
  courtyardEarth.recordPostOp(
    () => {
      courtyardEarth.addBox(-8.4, -0.60, 2.0, -3.1, courtyardY, 5.4, { skipFaces: 8 });
      courtyardEarth.addBox( 4.6, -0.60, 2.0,  8.4, courtyardY, 4.9, { skipFaces: 8 });
      courtyardEarth.addBox( 4.8, -0.60, 7.6,  8.4, courtyardY, 11.0, { skipFaces: 8 });
      courtyardEarth.addBox(-8.4, -0.60, 8.6, -4.4, courtyardY, 11.0, { skipFaces: 8 });
    },
    (pos, p) => { pos[p + 1] -= 0.014; }
  );

  // Submerged Granite Support Plinths for Pond Torii Gate 1 (X = ±1.60, Z = 7.6) & Pond Yukimi Lanterns!
  graniteCoping.addBox(-2.12, pond.floorY, 7.12, -1.08, 0.06, 8.08, { skipFaces: 8 });
  graniteCoping.addBox( 1.08, pond.floorY, 7.12,  2.12, 0.06, 8.08, { skipFaces: 8 });
  // Yukimi lantern stone pedestals sitting cleanly in the pond edge
  graniteCoping.addSteppingStone(-3.75, pond.floorY, 0.085, 4.35, 0.72, 0.68, 0.25, 8);
  graniteCoping.addSteppingStone( 3.70, pond.floorY, 0.085, 9.15, 0.74, 0.70, -0.35, 8);

  // Tobi-ishi Stepped Basalt Flagstone Pathway gracefully crossing the mirror koi pond!
  // Gently S-curved Kyoto stepping stones from Z = 3.85 to Z = 10.35 (Y = 0.09..0.13)
  const steppingStones = [
    [-0.42, 4.05, 0.66, 0.48,  0.08, 0.125],
    [ 0.18, 4.78, 0.60, 0.44, -0.14, 0.118],
    [-0.28, 5.48, 0.64, 0.46,  0.11, 0.115],
    [ 0.22, 6.20, 0.62, 0.46, -0.09, 0.112],
    [-0.12, 6.92, 0.72, 0.50,  0.05, 0.115],
    [ 0.02, 7.62, 0.76, 0.52, -0.04, 0.120], // directly beneath Pond Torii Gate 1!
    [-0.24, 8.36, 0.64, 0.48,  0.12, 0.122],
    [ 0.24, 9.08, 0.62, 0.46, -0.10, 0.125],
    [-0.08, 9.78, 0.70, 0.50,  0.06, 0.135],
    [ 0.00, 10.42, 0.88, 0.52, 0.00, 0.165],
  ];
  for (const [sx, sz, rx, rz, yaw, topY] of steppingStones) {
    basaltDeck.addSteppingStone(sx, pond.floorY, topY, sz, rx, rz, yaw, 8);
  }

  // =========================================================================
  // F. SHRINE APPROACH TERRACE, STEPS & WALLED COURTYARD ENCLOSURE
  // =========================================================================
  // South courtyard shrine terrace (Z: 10.6..17.3, X: -11.2..+11.2)
  // Flanking moss garden soil beds (recessed 8mm below central basalt paving post-atlas -> ZERO z-fighting!)
  courtyardEarth.recordPostOp(
    () => {
      courtyardEarth.addBox(-11.2, -0.60, 10.6, -2.9, sanctuaryY, 17.3, { skipFaces: 8 });
      courtyardEarth.addBox(  2.9, -0.60, 10.6, 11.2, sanctuaryY, 17.3, { skipFaces: 8 });
    },
    (pos, p) => { pos[p + 1] -= 0.008; }
  );
  // Central basalt approach paving under Torii 2 & Torii 3
  basaltDeck.addBox(-2.95, -0.60, 10.6, 2.95, sanctuaryY, 17.3, { skipFaces: 8 });
  // Granite retaining wall facing the koi pond at Z = 10.6
  graniteCoping.addBox(-11.0, pond.floorY, 10.35, -1.6, sanctuaryY + 0.04, 10.75, { skipFaces: 8 });
  graniteCoping.addBox(  1.6, pond.floorY, 10.35, 11.0, sanctuaryY + 0.04, 10.75, { skipFaces: 8 });
  // Wide stone steps from pond stepping stones up onto Shrine Terrace
  graniteCoping.recordPostOp(
    () => graniteCoping.addBox(-1.65, pond.floorY, 10.35, 1.65, 0.24, 10.82, { skipFaces: 8 }),
    (pos, p) => {
      pos[p] = Math.max(-1.594, Math.min(1.594, pos[p]));
      if (pos[p + 2] < 10.36) pos[p + 2] = 10.344;
    }
  );
  graniteCoping.addBox(-1.65, 0.20, 10.80, 1.65, sanctuaryY + 0.01, 11.22, { skipFaces: 8 });
  // Elevated inner sanctuary platform beneath Torii 3 (Z: 13.7..17.2, Y = 0.46)
  graniteCoping.addBox(-3.6, sanctuaryY - 0.02, 13.75, 3.6, 0.46, 17.20, { skipFaces: 8 });
  graniteCoping.addBox(-2.2, sanctuaryY - 0.02, 13.32, 2.2, 0.40, 13.78, { skipFaces: 8 });

  // --- Courtyard Perimeter Kyoto Plaster Garden Walls (West X = -11.0, East X = +11.0, South Z = +17.2) ---
  // West garden wall (Z: 2.0..17.2)
  graniteCoping.addBox(-11.25, -0.30, 1.9, -10.72, 0.84, 17.35, { skipFaces: 8 });
  shikkuiPlaster.addBox(-11.18, 0.84, 2.0, -10.80, 2.75, 17.30);
  // East garden wall (Z: 2.0..17.2)
  graniteCoping.addBox(10.72, -0.30, 1.9, 11.25, 0.84, 17.35, { skipFaces: 8 });
  shikkuiPlaster.addBox(10.80, 0.84, 2.0, 11.18, 2.75, 17.30);
  // Timber garden wall pilasters (every 3.8m)
  for (let wz = 3.2; wz <= 16.0; wz += 3.8) {
    yakisugiTimber.addBox(-10.84, 0.82, wz - 0.10, -10.70, 2.76, wz + 0.10);
    yakisugiTimber.addBox( 10.70, 0.82, wz - 0.10,  10.84, 2.76, wz + 0.10);
  }
  // South Shrine Sanctuary Backdrop Wall (Z = 17.2, taller monumental wall crowning the Torii procession!)
  graniteCoping.addBox(-11.25, -0.30, 16.92, 11.25, 1.05, 17.52, { skipFaces: 8 });
  shikkuiPlaster.addBox(-11.20, 1.05, 17.02, 11.20, 3.22, 17.45);
  // Recessed dark yakisugi Shinto Sanctuary Shrine Portal Doors centered behind Torii 3 (X: -2.1..+2.1)
  // Post-atlas Z separation guarantees ZERO coplanar z-fighting against the granite wall plinth (Z=16.92):
  //   lintel front Z=16.780 -> jamb front Z=16.820 -> battens Z=16.835..16.905 -> door front Z=16.875 -> granite Z=16.920 -> plaster Z=17.020!
  yakisugiTimber.recordPostOp(
    () => {
      yakisugiTimber.addBox(-2.25, 0.46, 16.82, -1.95, 3.18, 17.08);
      yakisugiTimber.addBox( 1.95, 0.46, 16.82,  2.25, 3.18, 17.08);
    },
    (pos, p) => { if (pos[p + 1] > 2.88) pos[p + 1] = 2.87; }
  );
  yakisugiTimber.addBox(-2.45, 2.86, 16.78,  2.45, 3.18, 17.10);
  yakisugiTimber.recordPostOp(
    () => yakisugiTimber.addBox(-1.96, 0.46, 16.92,  1.96, 2.86, 17.06), // closed carved sanctuary doors
    (pos, p) => { if (pos[p + 2] < 16.95) pos[p + 2] = 16.875; }
  );
  // Vertical cedar battens on sanctuary doors for sculptural relief (40mm proud of door panel, 15mm inside jambs)
  yakisugiTimber.recordPostOp(
    () => {
      for (let sx = -1.60; sx <= 1.65; sx += 0.40) {
        yakisugiTimber.addBox(sx - 0.035, 0.50, 16.87, sx + 0.035, 2.84, 16.94);
      }
    },
    (pos, p) => { pos[p + 2] -= 0.035; }
  );
  // Courtyard wall return wings connecting Bathhouse walls (X = ±8.7) cleanly to Courtyard walls (X = ±11.0) at Z = 2.0
  graniteCoping.recordPostOp(
    () => graniteCoping.addBox(-11.20, -0.30, 1.85, -8.50, 0.84, 2.35, { skipFaces: 8 }),
    (pos, p) => { if (pos[p] < -10.72) pos[p] = -10.72; }
  );
  shikkuiPlaster.recordPostOp(
    () => shikkuiPlaster.addBox(-11.15, 0.84, 1.92, -8.55, 2.80, 2.28),
    (pos, p) => { if (pos[p] < -10.80) pos[p] = -10.80; }
  );
  graniteCoping.recordPostOp(
    () => graniteCoping.addBox(  8.50, -0.30, 1.85, 11.20, 0.84, 2.35, { skipFaces: 8 }),
    (pos, p) => { if (pos[p] > 10.72) pos[p] = 10.72; }
  );
  shikkuiPlaster.recordPostOp(
    () => shikkuiPlaster.addBox(  8.55, 0.84, 1.92, 11.15, 2.80, 2.28),
    (pos, p) => { if (pos[p] > 10.80) pos[p] = 10.80; }
  );

  // =========================================================================
  // G. ORGANIC MOSSY POND SHORELINE BOULDERS (Volume-lit + GI shadow casters!)
  // =========================================================================
  const boulderSpecs = [
    // Around Courtyard Tsukubai nook (-4.05, 2.75) & West Maple (-5.75, 5.15) — clear of Yukimi pedestal!
    [-4.95, 0.08, 3.15, 0.62, 0.40, 0.52, 101],
    [-4.82, 0.06, 2.38, 0.48, 0.28, 0.42, 102],
    [-5.18, 0.08, 4.18, 0.72, 0.46, 0.58, 103],
    [-4.65, 0.02, 5.45, 0.68, 0.36, 0.55, 104],
    [-6.65, 0.10, 6.20, 0.85, 0.52, 0.72, 105],
    [-7.85, 0.08, 7.65, 0.92, 0.58, 0.78, 106],
    [-5.45, 0.04, 8.95, 0.78, 0.44, 0.62, 107],
    [-4.35, 0.02, 9.75, 0.65, 0.36, 0.54, 108],
    // Along East Pond Shoreline & East Maple (+6.35, 8.35)
    [ 4.95, 0.06, 3.85, 0.70, 0.42, 0.58, 201],
    [ 6.15, 0.08, 4.45, 0.84, 0.50, 0.66, 202],
    [ 7.75, 0.08, 5.65, 0.88, 0.56, 0.74, 203],
    [ 7.55, 0.06, 7.25, 0.82, 0.46, 0.64, 204],
    [ 5.65, 0.06, 8.35, 0.76, 0.45, 0.62, 205],
    [ 4.85, 0.04, 9.45, 0.64, 0.36, 0.55, 206],
    // Subtle garden stones framing the Shrine Sanctuary terrace & Kasuga lanterns
    [-4.10, 0.32, 11.35, 0.66, 0.42, 0.52, 301],
    [ 4.25, 0.32, 11.65, 0.72, 0.44, 0.56, 302],
    [-6.45, 0.32, 14.50, 0.86, 0.54, 0.68, 303],
    [ 5.85, 0.32, 14.20, 0.82, 0.50, 0.64, 304],
    // Inside bathhouse NW corner beside pool tsukubai
    [-4.35, 0.22, -6.25, 0.48, 0.32, 0.44, 401],
    [-3.95, 0.22, -6.95, 0.54, 0.36, 0.46, 402],
  ];
  for (const [bx, by, bz, rx, ry, rz, sd] of boulderSpecs) {
    mossBoulders.addBoulder(bx, by, bz, rx, ry, rz, sd);
  }

  // Convert builders to plain mesh descriptors
  const lightmapMeshes = [
    basaltDeck.toPlainMesh(),
    graniteCoping.toPlainMesh(),
    shikkuiPlaster.toPlainMesh(),
    yakisugiTimber.toPlainMesh(),
    hinokiTrim.toPlainMesh(),
    tatamiMats.toPlainMesh(),
    tatamiHeri.toPlainMesh(),
    courtyardEarth.toPlainMesh(),
  ];

  const volumeStaticMeshes = [
    mossBoulders.toPlainMesh(),
  ];

  // Pack ALL lightmapped architectural meshes into a crisp, non-overlapping 2048x2048 MaxRects UV2 atlas!
  const atlasStats = packUV2Atlas(lightmapMeshes, {
    atlasSize: 2048,
    paddingPx: 8,
    allowRotate: true,
    minChartMeters: 0.06,
  });

  // Apply post-atlas millimeter offsets so ZERO coplanar triangles exist while preserving exact baked UV2s!
  applyPostAtlasOps(lightmapMeshes);

  // Walkable floor elevation helper (used by camera walking physics & scree scatterer)
  function sampleFloorY(x, z) {
    if (z <= 2.2) {
      if (x >= 4.35 && z >= -8.85) return engawaY + 0.026;
      if (x > pool.minX && x < pool.maxX && z > pool.minZ && z < pool.maxZ) return pool.floorY;
      return deckY;
    }
    if (z <= 3.68) return courtyardY;
    if (z >= 13.75 && Math.abs(x) <= 3.6) return 0.46;
    if (z >= 10.6) return sanctuaryY;
    // Check stepping stones across koi pond
    for (const [sx, sz, rx, rz, , topY] of steppingStones) {
      const dx = (x - sx) / (rx + 0.14);
      const dz = (z - sz) / (rz + 0.14);
      if (dx * dx + dz * dz <= 1.0) return topY;
    }
    if (x < -8.2 || x > 8.2) return courtyardY;
    if (x < -3.1 && z < 5.4) return courtyardY;
    if (x > 4.6 && z < 4.9) return courtyardY;
    if (x > 4.8 && z > 7.6) return courtyardY;
    if (x < -4.4 && z > 8.6) return courtyardY;
    return pond.floorY;
  }

  // Skylight beam apertures in world space (used by atmosphere.js to align volumetric sunbeams!)
  const skylightBays = [
    { cx: -2.10, cy: 5.95, cz: -1.45, width: 3.1, length: 3.4 },
    { cx:  2.25, cy: 5.95, cz: -1.45, width: 3.0, length: 3.4 },
    { cx: -5.90, cy: 5.95, cz: -1.45, width: 2.3, length: 3.2 },
  ];

  // Solid collision boxes [minX, maxX, minZ, maxZ] so player walks cleanly without clipping through walls/pools
  const colliders = [
    [-9.5, -8.35, -9.8, 2.3],   // West bathhouse wall
    [ 8.25,  9.5, -9.8, 2.3],   // East shoji wall
    [-9.5,  9.5, -9.8, -8.55],  // North bathhouse wall
    [-11.5, -10.55, 1.8, 17.8], // West courtyard wall
    [ 10.55, 11.5,  1.8, 17.8], // East courtyard wall
    [-11.5, 11.5, 16.75, 17.8], // South sanctuary wall
  ];

  return {
    lightmapMeshes,
    volumeStaticMeshes,
    atlasStats,
    steppingStones,
    skylightBays,
    colliders,
    sampleFloorY,
  };
}
