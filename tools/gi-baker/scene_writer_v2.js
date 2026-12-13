// scene_writer_v2.js — Zero-Dependency Binary GIB1/GIB2 Scene Writer, Per-Vertex Contact AO Exporter,
// and MaxRects Box-Packed UV2 Lightmap Atlas Generator for C++20 GI Baker v2.
// Works identically in Browser ESM, Apple JavaScriptCore (`jsc -m`), and Node.js.

export const GI_FLAG_CAST_SHADOW      = 1 << 0; // bit 0: occludes sun shadow rays
export const GI_FLAG_RECEIVE_LIGHTMAP = 1 << 1; // bit 1: rasterized into 2D UV2 lightmap
export const GI_FLAG_DOUBLE_SIDED     = 1 << 2; // bit 2: flip shading normal on backfaces
export const GI_FLAG_TRANSMISSIVE     = 1 << 3; // bit 3: foliage/shoji/stained-glass colored transmission

export const SCENE_HEADER_BYTES = 132;
export const TRI_RECORD_BYTES   = 124;

function normalize3(v) {
  const x = v[0] || 0, y = v[1] || 0, z = v[2] || 0;
  const len = Math.hypot(x, y, z);
  return len > 1e-12 ? [x / len, y / len, z / len] : [0, 1, 0];
}

function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4 + 0];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function computeNormalMatrix3(m) {
  const a00 = m[0], a01 = m[4], a02 = m[8];
  const a10 = m[1], a11 = m[5], a12 = m[9];
  const a20 = m[2], a21 = m[6], a22 = m[10];

  const c00 =  (a11 * a22 - a12 * a21);
  const c01 = -(a10 * a22 - a12 * a20);
  const c02 =  (a10 * a21 - a11 * a20);

  const c10 = -(a01 * a22 - a02 * a21);
  const c11 =  (a00 * a22 - a02 * a20);
  const c12 = -(a00 * a21 - a01 * a20);

  const c20 =  (a01 * a12 - a02 * a11);
  const c21 = -(a00 * a12 - a02 * a10);
  const c22 =  (a00 * a11 - a01 * a10);

  const det = a00 * c00 + a01 * c01 + a02 * c02;
  const invDet = Math.abs(det) > 1e-12 ? (1.0 / det) : 1.0;

  return {
    det,
    n00: c00 * invDet, n01: c01 * invDet, n02: c02 * invDet,
    n10: c10 * invDet, n11: c11 * invDet, n12: c12 * invDet,
    n20: c20 * invDet, n21: c21 * invDet, n22: c22 * invDet,
  };
}

function writeBinaryHost(path, bytes) {
  if (typeof globalThis.writeFile === 'function') {
    globalThis.writeFile(path, bytes);
    return true;
  }
  if (typeof process !== 'undefined' && process.versions?.node) {
    // Dynamic ESM-safe write via Function-hidden require or node:fs sync fallback
    throw new Error('[scene_writer_v2] In Node ESM, use packContactVerts() + fs.writeFileSync(path, bytes), or run in Apple JSC.');
  }
  return false;
}

// ============================================================================
// 1. GISceneWriter (v2 defaults: 2048x2048, 256 spp, 5 bounces, GIB1-compatible)
// ============================================================================
export class GISceneWriter {
  constructor(opts = {}) {
    this.lmWidth = (opts.lmWidth ?? 2048) >>> 0;
    this.lmHeight = (opts.lmHeight ?? 2048) >>> 0;
    this.lmSamples = (opts.lmSamples ?? 256) >>> 0;
    this.maxBounces = (opts.maxBounces ?? 5) >>> 0;
    this.probeDims = [
      (opts.probeDims?.[0] ?? 28) >>> 0,
      (opts.probeDims?.[1] ?? 14) >>> 0,
      (opts.probeDims?.[2] ?? 28) >>> 0,
    ];
    this.probeSamples = (opts.probeSamples ?? 128) >>> 0;
    this.probeMin = opts.probeMin ? [...opts.probeMin] : [-12, 0, -12];
    this.probeMax = opts.probeMax ? [...opts.probeMax] : [12, 10, 12];
    this.sunDir = normalize3(opts.sunDir ?? [0.45, 0.72, 0.52]);
    this.sunRadiance = opts.sunRadiance ? [...opts.sunRadiance] : [6.0, 5.0, 3.6];
    this.skyZenith = opts.skyZenith ? [...opts.skyZenith] : [0.22, 0.42, 0.85];
    this.skyHorizon = opts.skyHorizon ? [...opts.skyHorizon] : [0.68, 0.72, 0.78];
    this.skyGround = opts.skyGround ? [...opts.skyGround] : [0.12, 0.10, 0.08];
    this.sunAngularRadius = opts.sunAngularRadius ?? 0.025;

    this._capacity = Math.max(1024, opts.initialCapacity ?? 32768);
    this._count = 0;
    this._f32 = new Float32Array(this._capacity * 30);
    this._flags = new Uint32Array(this._capacity);
  }

  get triCount() {
    return this._count;
  }

  _ensureCapacity(extra) {
    const needed = this._count + extra;
    if (needed <= this._capacity) return;
    let nextCap = this._capacity;
    while (nextCap < needed) nextCap *= 2;
    const nextF32 = new Float32Array(nextCap * 30);
    nextF32.set(this._f32.subarray(0, this._count * 30));
    const nextFlags = new Uint32Array(nextCap);
    nextFlags.set(this._flags.subarray(0, this._count));
    this._f32 = nextF32;
    this._flags = nextFlags;
    this._capacity = nextCap;
  }

  addTriangle(
    v0, v1, v2,
    n0, n1, n2,
    uv0, uv1, uv2,
    albedo,
    emissive = [0, 0, 0],
    flags = GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP
  ) {
    this._ensureCapacity(1);
    const o = this._count * 30;
    const f = this._f32;
    f[o + 0] = v0[0]; f[o + 1] = v0[1]; f[o + 2] = v0[2];
    f[o + 3] = v1[0]; f[o + 4] = v1[1]; f[o + 5] = v1[2];
    f[o + 6] = v2[0]; f[o + 7] = v2[1]; f[o + 8] = v2[2];

    f[o + 9]  = n0[0]; f[o + 10] = n0[1]; f[o + 11] = n0[2];
    f[o + 12] = n1[0]; f[o + 13] = n1[1]; f[o + 14] = n1[2];
    f[o + 15] = n2[0]; f[o + 16] = n2[1]; f[o + 17] = n2[2];

    f[o + 18] = uv0[0]; f[o + 19] = uv0[1];
    f[o + 20] = uv1[0]; f[o + 21] = uv1[1];
    f[o + 22] = uv2[0]; f[o + 23] = uv2[1];

    f[o + 24] = albedo[0];   f[o + 25] = albedo[1];   f[o + 26] = albedo[2];
    f[o + 27] = emissive[0]; f[o + 28] = emissive[1]; f[o + 29] = emissive[2];

    this._flags[this._count] = flags >>> 0;
    this._count++;
  }

  addMesh(geometry, matrixWorld = null, opts = {}) {
    const attrs = geometry?.attributes;
    const posArr = attrs?.position?.array ?? geometry?.positions ?? null;
    if (!posArr) return 0;

    const normArr = attrs?.normal?.array ?? geometry?.normals ?? null;
    const uvAttrName = opts.uv2Attr ?? 'uv2';
    const uvArr =
      attrs?.[uvAttrName]?.array ??
      geometry?.uv2s ??
      (opts.fallbackUv1 ? (attrs?.uv?.array ?? geometry?.uvs ?? null) : null);

    const indexArr = geometry?.index?.array ?? geometry?.indices ?? null;
    const numVerts = indexArr ? indexArr.length : Math.floor(posArr.length / 3);
    const numTris = Math.floor(numVerts / 3);
    if (numTris <= 0) return 0;

    const albedo = opts.albedo ?? [0.5, 0.5, 0.5];
    const emissive = opts.emissive ?? [0, 0, 0];
    let flags = opts.flags ?? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP);
    if (!uvArr) {
      flags &= ~GI_FLAG_RECEIVE_LIGHTMAP;
    }

    const m = matrixWorld ? (matrixWorld.elements ?? matrixWorld) : null;
    const nm = m ? computeNormalMatrix3(m) : null;
    const flipWinding = nm ? (nm.det < 0) : false;

    this._ensureCapacity(numTris);
    const f = this._f32;
    const fl = this._flags;
    let added = 0;

    for (let t = 0; t < numTris; t++) {
      const idx0 = indexArr ? indexArr[t * 3 + 0] : (t * 3 + 0);
      const idx1 = indexArr ? indexArr[t * 3 + (flipWinding ? 2 : 1)] : (t * 3 + (flipWinding ? 2 : 1));
      const idx2 = indexArr ? indexArr[t * 3 + (flipWinding ? 1 : 2)] : (t * 3 + (flipWinding ? 1 : 2));

      const p0 = idx0 * 3, p1 = idx1 * 3, p2 = idx2 * 3;
      let v0x = posArr[p0], v0y = posArr[p0 + 1], v0z = posArr[p0 + 2];
      let v1x = posArr[p1], v1y = posArr[p1 + 1], v1z = posArr[p1 + 2];
      let v2x = posArr[p2], v2y = posArr[p2 + 1], v2z = posArr[p2 + 2];

      if (m) {
        const t0x = m[0] * v0x + m[4] * v0y + m[8]  * v0z + m[12];
        const t0y = m[1] * v0x + m[5] * v0y + m[9]  * v0z + m[13];
        const t0z = m[2] * v0x + m[6] * v0y + m[10] * v0z + m[14];
        v0x = t0x; v0y = t0y; v0z = t0z;

        const t1x = m[0] * v1x + m[4] * v1y + m[8]  * v1z + m[12];
        const t1y = m[1] * v1x + m[5] * v1y + m[9]  * v1z + m[13];
        const t1z = m[2] * v1x + m[6] * v1y + m[10] * v1z + m[14];
        v1x = t1x; v1y = t1y; v1z = t1z;

        const t2x = m[0] * v2x + m[4] * v2y + m[8]  * v2z + m[12];
        const t2y = m[1] * v2x + m[5] * v2y + m[9]  * v2z + m[13];
        const t2z = m[2] * v2x + m[6] * v2y + m[10] * v2z + m[14];
        v2x = t2x; v2y = t2y; v2z = t2z;
      }

      const e1x = v1x - v0x, e1y = v1y - v0y, e1z = v1z - v0z;
      const e2x = v2x - v0x, e2y = v2y - v0y, e2z = v2z - v0z;
      const gx = e1y * e2z - e1z * e2y;
      const gy = e1z * e2x - e1x * e2z;
      const gz = e1x * e2y - e1y * e2x;
      const gLen = Math.hypot(gx, gy, gz);
      if (gLen < 1e-10) continue;
      const fnx = gx / gLen, fny = gy / gLen, fnz = gz / gLen;

      let n0x = fnx, n0y = fny, n0z = fnz;
      let n1x = fnx, n1y = fny, n1z = fnz;
      let n2x = fnx, n2y = fny, n2z = fnz;

      if (normArr) {
        n0x = normArr[p0]; n0y = normArr[p0 + 1]; n0z = normArr[p0 + 2];
        n1x = normArr[p1]; n1y = normArr[p1 + 1]; n1z = normArr[p1 + 2];
        n2x = normArr[p2]; n2y = normArr[p2 + 1]; n2z = normArr[p2 + 2];
        if (nm) {
          const r0x = nm.n00 * n0x + nm.n01 * n0y + nm.n02 * n0z;
          const r0y = nm.n10 * n0x + nm.n11 * n0y + nm.n12 * n0z;
          const r0z = nm.n20 * n0x + nm.n21 * n0y + nm.n22 * n0z;
          const l0 = Math.hypot(r0x, r0y, r0z);
          if (l0 > 1e-8) { n0x = r0x / l0; n0y = r0y / l0; n0z = r0z / l0; } else { n0x = fnx; n0y = fny; n0z = fnz; }

          const r1x = nm.n00 * n1x + nm.n01 * n1y + nm.n02 * n1z;
          const r1y = nm.n10 * n1x + nm.n11 * n1y + nm.n12 * n1z;
          const r1z = nm.n20 * n1x + nm.n21 * n1y + nm.n22 * n1z;
          const l1 = Math.hypot(r1x, r1y, r1z);
          if (l1 > 1e-8) { n1x = r1x / l1; n1y = r1y / l1; n1z = r1z / l1; } else { n1x = fnx; n1y = fny; n1z = fnz; }

          const r2x = nm.n00 * n2x + nm.n01 * n2y + nm.n02 * n2z;
          const r2y = nm.n10 * n2x + nm.n11 * n2y + nm.n12 * n2z;
          const r2z = nm.n20 * n2x + nm.n21 * n2y + nm.n22 * n2z;
          const l2 = Math.hypot(r2x, r2y, r2z);
          if (l2 > 1e-8) { n2x = r2x / l2; n2y = r2y / l2; n2z = r2z / l2; } else { n2x = fnx; n2y = fny; n2z = fnz; }
        }
      }

      const o = this._count * 30;
      f[o + 0] = v0x; f[o + 1] = v0y; f[o + 2] = v0z;
      f[o + 3] = v1x; f[o + 4] = v1y; f[o + 5] = v1z;
      f[o + 6] = v2x; f[o + 7] = v2y; f[o + 8] = v2z;

      f[o + 9]  = n0x; f[o + 10] = n0y; f[o + 11] = n0z;
      f[o + 12] = n1x; f[o + 13] = n1y; f[o + 14] = n1z;
      f[o + 15] = n2x; f[o + 16] = n2y; f[o + 17] = n2z;

      if (uvArr) {
        const u0 = idx0 * 2, u1 = idx1 * 2, u2 = idx2 * 2;
        f[o + 18] = uvArr[u0];     f[o + 19] = uvArr[u0 + 1];
        f[o + 20] = uvArr[u1];     f[o + 21] = uvArr[u1 + 1];
        f[o + 22] = uvArr[u2];     f[o + 23] = uvArr[u2 + 1];
      } else {
        f[o + 18] = 0; f[o + 19] = 0;
        f[o + 20] = 0; f[o + 21] = 0;
        f[o + 22] = 0; f[o + 23] = 0;
      }

      f[o + 24] = albedo[0];   f[o + 25] = albedo[1];   f[o + 26] = albedo[2];
      f[o + 27] = emissive[0]; f[o + 28] = emissive[1]; f[o + 29] = emissive[2];

      fl[this._count] = flags >>> 0;
      this._count++;
      added++;
    }
    return added;
  }

  addThreeScene(root, resolveMaterial) {
    if (typeof root.updateMatrixWorld === 'function') {
      root.updateMatrixWorld(true);
    }
    let total = 0;
    const visit = (obj) => {
      if (!obj || obj.visible === false) return;
      if (obj.isMesh && obj.geometry) {
        if (obj.isInstancedMesh && obj.instanceMatrix?.array) {
          const count = obj.count ?? 0;
          const instArr = obj.instanceMatrix.array;
          const baseM = obj.matrixWorld?.elements ?? null;
          for (let i = 0; i < count; i++) {
            const matOpts = resolveMaterial ? resolveMaterial(obj, i) : {};
            if (!matOpts) continue;
            const instM = instArr.subarray(i * 16, i * 16 + 16);
            const worldM = baseM ? mulMat4(baseM, instM) : instM;
            total += this.addMesh(obj.geometry, worldM, matOpts);
          }
        } else {
          const matOpts = resolveMaterial ? resolveMaterial(obj, -1) : {};
          if (matOpts) {
            total += this.addMesh(obj.geometry, obj.matrixWorld?.elements ?? null, matOpts);
          }
        }
      }
      if (obj.children) {
        for (let i = 0; i < obj.children.length; i++) visit(obj.children[i]);
      }
    };
    visit(root);
    return total;
  }

  toArrayBuffer() {
    const totalBytes = SCENE_HEADER_BYTES + this._count * TRI_RECORD_BYTES;
    const buf = new ArrayBuffer(totalBytes);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);

    // Keep 'GIB1' magic for 100% compatibility with gi_baker & gi_baker_v2
    u8[0] = 0x47; u8[1] = 0x49; u8[2] = 0x42; u8[3] = 0x31;
    dv.setUint32(4, 1, true);
    dv.setUint32(8, this._count, true);
    dv.setUint32(12, this.lmWidth, true);
    dv.setUint32(16, this.lmHeight, true);
    dv.setUint32(20, this.lmSamples, true);
    dv.setUint32(24, this.maxBounces, true);
    dv.setUint32(28, this.probeDims[0], true);
    dv.setUint32(32, this.probeDims[1], true);
    dv.setUint32(36, this.probeDims[2], true);
    dv.setUint32(40, this.probeSamples, true);

    let off = 44;
    const writeVec3 = (v) => {
      dv.setFloat32(off, v[0], true); off += 4;
      dv.setFloat32(off, v[1], true); off += 4;
      dv.setFloat32(off, v[2], true); off += 4;
    };
    writeVec3(this.probeMin);
    writeVec3(this.probeMax);
    writeVec3(this.sunDir);
    writeVec3(this.sunRadiance);
    writeVec3(this.skyZenith);
    writeVec3(this.skyHorizon);
    writeVec3(this.skyGround);
    dv.setFloat32(off, this.sunAngularRadius, true);

    let triOff = SCENE_HEADER_BYTES;
    const f = this._f32;
    const fl = this._flags;
    for (let i = 0; i < this._count; i++) {
      const fo = i * 30;
      for (let k = 0; k < 30; k++) {
        dv.setFloat32(triOff + k * 4, f[fo + k], true);
      }
      dv.setUint32(triOff + 120, fl[i], true);
      triOff += TRI_RECORD_BYTES;
    }

    return buf;
  }

  toUint8Array() {
    return new Uint8Array(this.toArrayBuffer());
  }

  writeToFile(path) {
    const bytes = this.toUint8Array();
    writeBinaryHost(path, bytes);
    return { path, byteLength: bytes.byteLength, triCount: this._count, bytes };
  }
}

export function packSceneBin(headerOpts, triangles) {
  const writer = new GISceneWriter({ ...headerOpts, initialCapacity: Math.max(64, triangles.length) });
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    writer.addTriangle(
      t.v0, t.v1, t.v2,
      t.n0 ?? [0, 0, 0], t.n1 ?? [0, 0, 0], t.n2 ?? [0, 0, 0],
      t.uv0 ?? [0, 0], t.uv1 ?? [0, 0], t.uv2 ?? [0, 0],
      t.albedo ?? [0.5, 0.5, 0.5],
      t.emissive ?? [0, 0, 0],
      t.flags ?? (GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP)
    );
  }
  return writer.toUint8Array();
}

// ============================================================================
// 2. Per-Vertex Contact GI/AO Exporter (--contact-in <verts.bin>)
//    Format: uint32 count, followed by count * float32[6] (px,py,pz,nx,ny,nz)
// ============================================================================
function extractMeshList(meshesOrRoot) {
  const out = [];
  const list = Array.isArray(meshesOrRoot) ? meshesOrRoot : [meshesOrRoot];
  const visit = (item) => {
    if (!item) return;
    if (item.geometry?.attributes?.position?.array || item.positions) {
      out.push(item);
      return;
    }
    if (item.children && item.children.length) {
      for (let i = 0; i < item.children.length; i++) visit(item.children[i]);
    }
  };
  for (let i = 0; i < list.length; i++) visit(list[i]);
  return out;
}

export function packContactVerts(meshesOrRoot) {
  const meshes = extractMeshList(meshesOrRoot);
  let totalVerts = 0;
  const ranges = [];

  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    const pos = m.geometry?.attributes?.position?.array ?? m.positions;
    const count = pos ? Math.floor(pos.length / 3) : 0;
    ranges.push({ meshIndex: i, name: m.name ?? `mesh_${i}`, offset: totalVerts, count });
    totalVerts += count;
  }

  const buf = new ArrayBuffer(4 + totalVerts * 24);
  const dv = new DataView(buf);
  dv.setUint32(0, totalVerts, true);

  let writeOff = 4;
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    if (typeof mesh.updateMatrixWorld === 'function') mesh.updateMatrixWorld(true);
    const pos = mesh.geometry?.attributes?.position?.array ?? mesh.positions;
    const nrm = mesh.geometry?.attributes?.normal?.array ?? mesh.normals ?? null;
    if (!pos) continue;

    const count = Math.floor(pos.length / 3);
    const mat = mesh.matrixWorld ? (mesh.matrixWorld.elements ?? mesh.matrixWorld) : null;
    const nm = mat ? computeNormalMatrix3(mat) : null;

    for (let v = 0; v < count; v++) {
      const o3 = v * 3;
      let px = pos[o3], py = pos[o3 + 1], pz = pos[o3 + 2];
      if (mat) {
        const tx = mat[0] * px + mat[4] * py + mat[8]  * pz + mat[12];
        const ty = mat[1] * px + mat[5] * py + mat[9]  * pz + mat[13];
        const tz = mat[2] * px + mat[6] * py + mat[10] * pz + mat[14];
        px = tx; py = ty; pz = tz;
      }

      let nx = nrm ? nrm[o3] : 0;
      let ny = nrm ? nrm[o3 + 1] : 1;
      let nz = nrm ? nrm[o3 + 2] : 0;
      if (nm) {
        const rx = nm.n00 * nx + nm.n01 * ny + nm.n02 * nz;
        const ry = nm.n10 * nx + nm.n11 * ny + nm.n12 * nz;
        const rz = nm.n20 * nx + nm.n21 * ny + nm.n22 * nz;
        const l = Math.hypot(rx, ry, rz);
        if (l > 1e-8) { nx = rx / l; ny = ry / l; nz = rz / l; }
        else { nx = 0; ny = 1; nz = 0; }
      } else {
        const l = Math.hypot(nx, ny, nz);
        if (l > 1e-8) { nx /= l; ny /= l; nz /= l; }
        else { nx = 0; ny = 1; nz = 0; }
      }

      dv.setFloat32(writeOff + 0,  px, true);
      dv.setFloat32(writeOff + 4,  py, true);
      dv.setFloat32(writeOff + 8,  pz, true);
      dv.setFloat32(writeOff + 12, nx, true);
      dv.setFloat32(writeOff + 16, ny, true);
      dv.setFloat32(writeOff + 20, nz, true);
      writeOff += 24;
    }
  }

  return {
    count: totalVerts,
    byteLength: buf.byteLength,
    bytes: new Uint8Array(buf),
    ranges,
  };
}

export function writeContactVerts(path, meshesOrRoot) {
  const packed = packContactVerts(meshesOrRoot);
  if (path) {
    writeBinaryHost(path, packed.bytes);
  }
  return { path: path ?? null, ...packed };
}

// ============================================================================
// 3. MaxRects Box-Packed UV2 Lightmap Atlas Generator
//    Maximizes uniform texels/meter across architectural walls, floors, arches & columns.
// ============================================================================
function tryPackMaxRects(rects, binW, binH, allowRotate) {
  const free = [{ x: 0, y: 0, w: binW, h: binH }];
  const placed = new Array(rects.length);

  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    let bestShort = Infinity;
    let bestLong = Infinity;
    let bestNode = null;

    for (let j = 0; j < free.length; j++) {
      const f = free[j];
      if (f.w >= r.pw && f.h >= r.ph) {
        const leftW = Math.abs(f.w - r.pw);
        const leftH = Math.abs(f.h - r.ph);
        const s = Math.min(leftW, leftH);
        const l = Math.max(leftW, leftH);
        if (s < bestShort || (s === bestShort && l < bestLong)) {
          bestShort = s;
          bestLong = l;
          bestNode = { x: f.x, y: f.y, w: r.pw, h: r.ph, rotated: false };
        }
      }
      if (allowRotate && r.pw !== r.ph && f.w >= r.ph && f.h >= r.pw) {
        const leftW = Math.abs(f.w - r.ph);
        const leftH = Math.abs(f.h - r.pw);
        const s = Math.min(leftW, leftH);
        const l = Math.max(leftW, leftH);
        if (s < bestShort || (s === bestShort && l < bestLong)) {
          bestShort = s;
          bestLong = l;
          bestNode = { x: f.x, y: f.y, w: r.ph, h: r.pw, rotated: true };
        }
      }
    }

    if (!bestNode) return null;
    placed[i] = bestNode;

    // Split intersecting free rectangles
    const nextFree = [];
    const bx = bestNode.x, by = bestNode.y, bw = bestNode.w, bh = bestNode.h;
    for (let j = 0; j < free.length; j++) {
      const f = free[j];
      if (bx >= f.x + f.w || bx + bw <= f.x || by >= f.y + f.h || by + bh <= f.y) {
        nextFree.push(f);
        continue;
      }
      if (bx > f.x && bx < f.x + f.w) {
        nextFree.push({ x: f.x, y: f.y, w: bx - f.x, h: f.h });
      }
      if (bx + bw < f.x + f.w) {
        nextFree.push({ x: bx + bw, y: f.y, w: (f.x + f.w) - (bx + bw), h: f.h });
      }
      if (by > f.y && by < f.y + f.h) {
        nextFree.push({ x: f.x, y: f.y, w: f.w, h: by - f.y });
      }
      if (by + bh < f.y + f.h) {
        nextFree.push({ x: f.x, y: by + bh, w: f.w, h: (f.y + f.h) - (by + bh) });
      }
    }

    // Prune contained free rects
    free.length = 0;
    for (let a = 0; a < nextFree.length; a++) {
      const fa = nextFree[a];
      if (fa.w <= 0 || fa.h <= 0) continue;
      let contained = false;
      for (let b = 0; b < nextFree.length; b++) {
        if (a === b) continue;
        const fb = nextFree[b];
        if (fa.x >= fb.x && fa.y >= fb.y && fa.x + fa.w <= fb.x + fb.w && fa.y + fa.h <= fb.y + fb.h) {
          contained = true;
          break;
        }
      }
      if (!contained) free.push(fa);
    }
  }

  return placed;
}

function dominantAxisId(nx, ny, nz) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ax >= ay && ax >= az) return nx >= 0 ? 0 : 1;
  if (ay >= ax && ay >= az) return ny >= 0 ? 2 : 3;
  return nz >= 0 ? 4 : 5;
}

function chartBasisFromNormal(nx, ny, nz) {
  // Align tangent U horizontally for vertical walls, and with world +X for floors/ceilings
  let ux, uy, uz;
  if (Math.abs(ny) < 0.92) {
    // cross((0,1,0), N) = (nz, 0, -nx)
    const l = Math.hypot(nz, nx) || 1;
    ux = nz / l; uy = 0; uz = -nx / l;
  } else {
    // Floor or ceiling: U = (1,0,0), V = cross(N, U)
    ux = 1; uy = 0; uz = 0;
  }
  const vx = ny * uz - nz * uy;
  const vy = nz * ux - nx * uz;
  const vz = nx * uy - ny * ux;
  const vl = Math.hypot(vx, vy, vz) || 1;
  return {
    u: [ux, uy, uz],
    v: [vx / vl, vy / vl, vz / vl],
  };
}

/**
 * Generates clean non-overlapping, aspect-preserving box-packed UV2 charts across a list
 * of meshes (Three.js Mesh/BufferGeometry OR plain { positions, normals, indices, matrixWorld }).
 * Maximizes texels-per-meter using binary-searched MaxRects bin packing with crisp seam gutters.
 */
export function packUV2Atlas(meshesOrRoot, opts = {}) {
  const atlasSize = (opts.atlasSize ?? 2048) | 0;
  const paddingPx = Math.max(2, (opts.paddingPx ?? 10) | 0);
  const allowRotate = opts.allowRotate ?? true;
  const minChartMeters = opts.minChartMeters ?? 0.05;
  const THREE_NS = opts.THREE ?? null;

  const meshes = extractMeshList(meshesOrRoot);
  const allCharts = [];
  const meshStates = [];

  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    const mesh = meshes[mIdx];
    const geom = mesh.geometry ?? mesh;
    const isThreeGeom = Boolean(geom?.attributes?.position);
    const posArr = isThreeGeom ? geom.attributes.position.array : geom.positions;
    if (!posArr || posArr.length < 9) continue;

    if (typeof mesh.updateMatrixWorld === 'function') mesh.updateMatrixWorld(true);
    const mat = mesh.matrixWorld ? (mesh.matrixWorld.elements ?? mesh.matrixWorld) : null;
    const idxAttr = isThreeGeom ? geom.index : null;
    const origIdx = idxAttr ? idxAttr.array : (geom.indices ?? null);
    const vertCount = Math.floor(posArr.length / 3);
    const numTris = Math.floor((origIdx ? origIdx.length : vertCount) / 3);
    if (numTris <= 0) continue;

    const uvWeight = Math.max(0.1, mesh.uvScale ?? mesh.userData?.uvScale ?? 1.0);

    // Transform positions once into world space for true metric sizing
    const worldPos = new Float32Array(vertCount * 3);
    if (mat) {
      for (let v = 0; v < vertCount; v++) {
        const o = v * 3;
        const x = posArr[o], y = posArr[o + 1], z = posArr[o + 2];
        worldPos[o]     = mat[0] * x + mat[4] * y + mat[8]  * z + mat[12];
        worldPos[o + 1] = mat[1] * x + mat[5] * y + mat[9]  * z + mat[13];
        worldPos[o + 2] = mat[2] * x + mat[6] * y + mat[10] * z + mat[14];
      }
    } else {
      worldPos.set(posArr);
    }

    // Group triangles by dominant cardinal axis (+X,-X,+Y,-Y,+Z,-Z) + planar island connectivity
    const triAxis = new Uint8Array(numTris);
    const triNx = new Float32Array(numTris);
    const triNy = new Float32Array(numTris);
    const triNz = new Float32Array(numTris);
    const triArea = new Float32Array(numTris);

    // Map quantized position -> list of triangles for connectivity flood-fill
    const posToTris = new Map();
    const qKey = (vi) => {
      const o = vi * 3;
      return `${Math.round(worldPos[o] * 500)},${Math.round(worldPos[o + 1] * 500)},${Math.round(worldPos[o + 2] * 500)}`;
    };

    for (let t = 0; t < numTris; t++) {
      const i0 = origIdx ? origIdx[t * 3]     : t * 3;
      const i1 = origIdx ? origIdx[t * 3 + 1] : t * 3 + 1;
      const i2 = origIdx ? origIdx[t * 3 + 2] : t * 3 + 2;

      const x0 = worldPos[i0 * 3], y0 = worldPos[i0 * 3 + 1], z0 = worldPos[i0 * 3 + 2];
      const e1x = worldPos[i1 * 3] - x0, e1y = worldPos[i1 * 3 + 1] - y0, e1z = worldPos[i1 * 3 + 2] - z0;
      const e2x = worldPos[i2 * 3] - x0, e2y = worldPos[i2 * 3 + 1] - y0, e2z = worldPos[i2 * 3 + 2] - z0;
      const gx = e1y * e2z - e1z * e2y;
      const gy = e1z * e2x - e1x * e2z;
      const gz = e1x * e2y - e1y * e2x;
      const gl = Math.hypot(gx, gy, gz);
      const area = gl * 0.5;
      triArea[t] = area;
      if (gl > 1e-10) {
        triNx[t] = gx / gl; triNy[t] = gy / gl; triNz[t] = gz / gl;
      } else {
        triNx[t] = 0; triNy[t] = 1; triNz[t] = 0;
      }
      triAxis[t] = dominantAxisId(triNx[t], triNy[t], triNz[t]);

      const keys = [qKey(i0), qKey(i1), qKey(i2)];
      for (let k = 0; k < 3; k++) {
        let arr = posToTris.get(keys[k]);
        if (!arr) { arr = []; posToTris.set(keys[k], arr); }
        arr.push(t);
      }
    }

    const triVisited = new Uint8Array(numTris);
    const meshCharts = [];

    for (let t = 0; t < numTris; t++) {
      if (triVisited[t]) continue;
      const seedAxis = triAxis[t];
      const queue = [t];
      triVisited[t] = 1;
      const tris = [];
      let areaSum = 0;
      let avgNx = 0, avgNy = 0, avgNz = 0;

      for (let q = 0; q < queue.length; q++) {
        const cur = queue[q];
        tris.push(cur);
        const a = Math.max(triArea[cur], 1e-6);
        areaSum += a;
        avgNx += triNx[cur] * a;
        avgNy += triNy[cur] * a;
        avgNz += triNz[cur] * a;

        const v0 = origIdx ? origIdx[cur * 3]     : cur * 3;
        const v1 = origIdx ? origIdx[cur * 3 + 1] : cur * 3 + 1;
        const v2 = origIdx ? origIdx[cur * 3 + 2] : cur * 3 + 2;
        const vs = [v0, v1, v2];
        for (let k = 0; k < 3; k++) {
          const neighbors = posToTris.get(qKey(vs[k]));
          if (!neighbors) continue;
          for (let n = 0; n < neighbors.length; n++) {
            const nt = neighbors[n];
            if (!triVisited[nt] && triAxis[nt] === seedAxis) {
              triVisited[nt] = 1;
              queue.push(nt);
            }
          }
        }
      }

      const nl = Math.hypot(avgNx, avgNy, avgNz) || 1;
      const basis = chartBasisFromNormal(avgNx / nl, avgNy / nl, avgNz / nl);

      // Compute 2D projected bounding box in world meters
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      const vertSet = new Set();
      for (let i = 0; i < tris.length; i++) {
        const ti = tris[i];
        const v0 = origIdx ? origIdx[ti * 3]     : ti * 3;
        const v1 = origIdx ? origIdx[ti * 3 + 1] : ti * 3 + 1;
        const v2 = origIdx ? origIdx[ti * 3 + 2] : ti * 3 + 2;
        vertSet.add(v0); vertSet.add(v1); vertSet.add(v2);
      }

      for (const vi of vertSet) {
        const o = vi * 3;
        const px = worldPos[o], py = worldPos[o + 1], pz = worldPos[o + 2];
        const u = px * basis.u[0] + py * basis.u[1] + pz * basis.u[2];
        const v = px * basis.v[0] + py * basis.v[1] + pz * basis.v[2];
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }

      const widthM = Math.max(minChartMeters, (maxU - minU) * uvWeight);
      const heightM = Math.max(minChartMeters, (maxV - minV) * uvWeight);
      const chart = {
        meshStateIdx: meshStates.length,
        tris,
        basis,
        minU,
        minV,
        spanU: Math.max(1e-5, maxU - minU),
        spanV: Math.max(1e-5, maxV - minV),
        widthM,
        heightM,
        areaM2: areaSum,
      };
      meshCharts.push(chart);
      allCharts.push(chart);
    }

    meshStates.push({
      mesh,
      geom,
      isThreeGeom,
      origIdx,
      worldPos,
      vertCount,
      numTris,
      charts: meshCharts,
    });
  }

  if (allCharts.length === 0) {
    return { atlasSize, paddingPx, chartCount: 0, texelsPerMeter: 0, utilization: 0, totalAreaM2: 0 };
  }

  // Sort charts descending by longest side, then area for optimal MaxRects packing
  const sorted = allCharts.slice().sort((a, b) => {
    const ma = Math.max(a.widthM, a.heightM);
    const mb = Math.max(b.widthM, b.heightM);
    if (Math.abs(mb - ma) > 1e-4) return mb - ma;
    return (b.widthM * b.heightM) - (a.widthM * a.heightM);
  });

  // Compute upper bound for texelsPerMeter from total chart box area
  let totalBoxAreaM2 = 0;
  let totalAreaM2 = 0;
  let maxSideM = 1e-4;
  for (let i = 0; i < sorted.length; i++) {
    totalBoxAreaM2 += sorted[i].widthM * sorted[i].heightM;
    totalAreaM2 += sorted[i].areaM2;
    maxSideM = Math.max(maxSideM, sorted[i].widthM, sorted[i].heightM);
  }

  const usableSpan = atlasSize - paddingPx;
  let hi = Math.min(
    usableSpan / maxSideM,
    Math.sqrt((usableSpan * usableSpan) / Math.max(totalBoxAreaM2, 1e-4)) * 1.15
  );
  let lo = Math.min(hi * 0.05, 1.0);
  let bestTpm = lo;
  let bestPlaced = null;

  const evalScale = (tpm) => {
    const rects = new Array(sorted.length);
    for (let i = 0; i < sorted.length; i++) {
      const c = sorted[i];
      const pw = Math.max(2, Math.ceil(c.widthM * tpm)) + paddingPx;
      const ph = Math.max(2, Math.ceil(c.heightM * tpm)) + paddingPx;
      if (pw > usableSpan || ph > usableSpan) return null;
      rects[i] = { pw, ph };
    }
    return tryPackMaxRects(rects, usableSpan, usableSpan, allowRotate);
  };

  // Ensure lower bound fits
  while (lo > 0.01 && !evalScale(lo)) {
    lo *= 0.5;
  }

  for (let iter = 0; iter < 22; iter++) {
    const mid = (lo + hi) * 0.5;
    const res = evalScale(mid);
    if (res) {
      bestTpm = mid;
      bestPlaced = res;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  if (!bestPlaced) {
    bestPlaced = evalScale(lo);
    bestTpm = lo;
  }
  if (!bestPlaced) {
    throw new Error('[scene_writer_v2] packUV2Atlas failed to fit charts into atlasSize=' + atlasSize);
  }

  let usedPixels = 0;
  const halfPad = paddingPx * 0.5;
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    const p = bestPlaced[i];
    const innerW = Math.max(1, p.w - paddingPx);
    const innerH = Math.max(1, p.h - paddingPx);
    usedPixels += innerW * innerH;
    c.uvRect = {
      u0: (p.x + halfPad + 0.5) / atlasSize,
      v0: (p.y + halfPad + 0.5) / atlasSize,
      du: Math.max(1e-5, (innerW - 1) / atlasSize),
      dv: Math.max(1e-5, (innerH - 1) / atlasSize),
      rotated: p.rotated,
    };
  }

  // Write UV2 coordinates onto each mesh (splitting seam vertices only if shared across charts)
  for (let msIdx = 0; msIdx < meshStates.length; msIdx++) {
    const ms = meshStates[msIdx];
    const { geom, isThreeGeom, origIdx, worldPos, vertCount, numTris, charts } = ms;

    // Check if any vertex belongs to multiple charts
    const vertOwner = new Int32Array(vertCount).fill(-1);
    let needsSplit = false;
    for (let ci = 0; ci < charts.length && !needsSplit; ci++) {
      const tris = charts[ci].tris;
      for (let i = 0; i < tris.length; i++) {
        const t = tris[i];
        for (let k = 0; k < 3; k++) {
          const vi = origIdx ? origIdx[t * 3 + k] : (t * 3 + k);
          if (vertOwner[vi] === -1) vertOwner[vi] = ci;
          else if (vertOwner[vi] !== ci) { needsSplit = true; break; }
        }
        if (needsSplit) break;
      }
    }

    if (needsSplit && origIdx && opts.autoSplitSeams !== false) {
      // De-index cleanly so seam vertices never stretch across UV2 chart boundaries
      const newCount = numTris * 3;
      const newUv2 = new Float32Array(newCount * 2);

      if (isThreeGeom && typeof geom.toNonIndexed === 'function') {
        // Expand all attributes in-place on BufferGeometry
        const attrNames = Object.keys(geom.attributes);
        for (let a = 0; a < attrNames.length; a++) {
          const name = attrNames[a];
          if (name === 'uv2') continue;
          const attr = geom.attributes[name];
          const itemSize = attr.itemSize;
          const src = attr.array;
          const Ctor = src.constructor;
          const dst = new Ctor(newCount * itemSize);
          for (let i = 0; i < newCount; i++) {
            const si = origIdx[i] * itemSize;
            const di = i * itemSize;
            for (let k = 0; k < itemSize; k++) dst[di + k] = src[si + k];
          }
          geom.setAttribute(name, new attr.constructor(dst, itemSize, attr.normalized));
        }
        geom.setIndex(null);
      } else if (!isThreeGeom) {
        const expand = (src, stride) => {
          if (!src) return null;
          const dst = new src.constructor(newCount * stride);
          for (let i = 0; i < newCount; i++) {
            const si = origIdx[i] * stride;
            const di = i * stride;
            for (let k = 0; k < stride; k++) dst[di + k] = src[si + k];
          }
          return dst;
        };
        geom.positions = expand(geom.positions, 3);
        if (geom.normals) geom.normals = expand(geom.normals, 3);
        if (geom.uvs) geom.uvs = expand(geom.uvs, 2);
        const seq = new Uint32Array(newCount);
        for (let i = 0; i < newCount; i++) seq[i] = i;
        geom.indices = seq;
      }

      for (let ci = 0; ci < charts.length; ci++) {
        const c = charts[ci];
        const r = c.uvRect;
        for (let i = 0; i < c.tris.length; i++) {
          const t = c.tris[i];
          for (let k = 0; k < 3; k++) {
            const oldVi = origIdx[t * 3 + k];
            const newVi = t * 3 + k;
            const o = oldVi * 3;
            const px = worldPos[o], py = worldPos[o + 1], pz = worldPos[o + 2];
            const lu = (px * c.basis.u[0] + py * c.basis.u[1] + pz * c.basis.u[2] - c.minU) / c.spanU;
            const lv = (px * c.basis.v[0] + py * c.basis.v[1] + pz * c.basis.v[2] - c.minV) / c.spanV;
            newUv2[newVi * 2]     = r.rotated ? (r.u0 + lv * r.du) : (r.u0 + lu * r.du);
            newUv2[newVi * 2 + 1] = r.rotated ? (r.v0 + lu * r.dv) : (r.v0 + lv * r.dv);
          }
        }
      }

      if (isThreeGeom) {
        const AttrCtor = THREE_NS?.BufferAttribute ?? geom.attributes.position.constructor;
        geom.setAttribute('uv2', new AttrCtor(newUv2, 2));
      } else {
        geom.uv2s = newUv2;
      }
    } else {
      const uv2 = new Float32Array(vertCount * 2);
      for (let ci = 0; ci < charts.length; ci++) {
        const c = charts[ci];
        const r = c.uvRect;
        for (let i = 0; i < c.tris.length; i++) {
          const t = c.tris[i];
          for (let k = 0; k < 3; k++) {
            const vi = origIdx ? origIdx[t * 3 + k] : (t * 3 + k);
            const o = vi * 3;
            const px = worldPos[o], py = worldPos[o + 1], pz = worldPos[o + 2];
            const lu = (px * c.basis.u[0] + py * c.basis.u[1] + pz * c.basis.u[2] - c.minU) / c.spanU;
            const lv = (px * c.basis.v[0] + py * c.basis.v[1] + pz * c.basis.v[2] - c.minV) / c.spanV;
            uv2[vi * 2]     = r.rotated ? (r.u0 + lv * r.du) : (r.u0 + lu * r.du);
            uv2[vi * 2 + 1] = r.rotated ? (r.v0 + lu * r.dv) : (r.v0 + lv * r.dv);
          }
        }
      }

      if (isThreeGeom) {
        const AttrCtor = THREE_NS?.BufferAttribute ?? geom.attributes.position.constructor;
        geom.setAttribute('uv2', new AttrCtor(uv2, 2));
      } else {
        geom.uv2s = uv2;
      }
    }
  }

  return {
    atlasSize,
    paddingPx,
    chartCount: allCharts.length,
    texelsPerMeter: bestTpm,
    utilization: usedPixels / (atlasSize * atlasSize),
    totalAreaM2,
  };
}
