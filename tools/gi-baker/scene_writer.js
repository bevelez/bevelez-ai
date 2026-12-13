// scene_writer.js — Zero-Dependency Binary GIB1 Scene Serializer for C++20 GI Baker
// Works identically in Browser ESM, JavaScriptCore (jsc -m), and Node.js.
//
// Binary layout (little-endian, packed):
//   SceneHeader : 132 bytes (magic 'GIB1', version 1, settings, probe grid, sun/sky)
//   TriRecord[] : triCount * 124 bytes (v0..2, n0..2, uv0..2, albedo, emissive, flags)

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

// Compute upper-left 3x3 normal matrix (inverse-transpose, column-major) and determinant sign
function computeNormalMatrix3(m) {
  const a00 = m[0], a01 = m[4], a02 = m[8];
  const a10 = m[1], a11 = m[5], a12 = m[9];
  const a20 = m[2], a21 = m[6], a22 = m[10];

  // Cofactor matrix C where (A^-1)^T = C / det(A)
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
    // Row-major application: nx' = n00*nx + n01*ny + n02*nz
    n00: c00 * invDet, n01: c01 * invDet, n02: c02 * invDet,
    n10: c10 * invDet, n11: c11 * invDet, n12: c12 * invDet,
    n20: c20 * invDet, n21: c21 * invDet, n22: c22 * invDet,
  };
}

export class GISceneWriter {
  constructor(opts = {}) {
    this.lmWidth = (opts.lmWidth ?? 1024) >>> 0;
    this.lmHeight = (opts.lmHeight ?? 1024) >>> 0;
    this.lmSamples = (opts.lmSamples ?? 128) >>> 0;
    this.maxBounces = (opts.maxBounces ?? 3) >>> 0;
    this.probeDims = [
      (opts.probeDims?.[0] ?? 24) >>> 0,
      (opts.probeDims?.[1] ?? 12) >>> 0,
      (opts.probeDims?.[2] ?? 24) >>> 0,
    ];
    this.probeSamples = (opts.probeSamples ?? 128) >>> 0;
    this.probeMin = opts.probeMin ? [...opts.probeMin] : [-12, 0, -12];
    this.probeMax = opts.probeMax ? [...opts.probeMax] : [12, 10, 12];
    this.sunDir = normalize3(opts.sunDir ?? [0.45, 0.72, 0.52]);
    this.sunRadiance = opts.sunRadiance ? [...opts.sunRadiance] : [5.5, 4.6, 3.4];
    this.skyZenith = opts.skyZenith ? [...opts.skyZenith] : [0.22, 0.42, 0.85];
    this.skyHorizon = opts.skyHorizon ? [...opts.skyHorizon] : [0.68, 0.72, 0.78];
    this.skyGround = opts.skyGround ? [...opts.skyGround] : [0.12, 0.10, 0.08];
    this.sunAngularRadius = opts.sunAngularRadius ?? 0.025;

    // Growable flat float/uint buffers for low GC overhead on 100k+ triangle scenes
    this._capacity = Math.max(1024, opts.initialCapacity ?? 16384);
    this._count = 0;
    // 30 floats per tri (v:9, n:9, uv:6, albedo:3, emissive:3) + 1 uint32 flags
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

    f[o + 24] = albedo[0]; f[o + 25] = albedo[1]; f[o + 26] = albedo[2];
    f[o + 27] = emissive[0]; f[o + 28] = emissive[1]; f[o + 29] = emissive[2];

    this._flags[this._count] = flags >>> 0;
    this._count++;
  }

  // Adds any Three.js-compatible BufferGeometry (indexed or non-indexed) transformed by
  // a column-major 4x4 matrixWorld array (or null for identity). Handles mirrored negative-scale
  // transforms and non-uniform normal matrix inverse-transpose automatically.
  addMesh(geometry, matrixWorld = null, opts = {}) {
    const attrs = geometry?.attributes;
    const posAttr = attrs?.position;
    if (!posAttr || !posAttr.array) return 0;

    const posArr = posAttr.array;
    const normAttr = attrs.normal;
    const normArr = normAttr?.array ?? null;
    const uvAttrName = opts.uv2Attr ?? 'uv2';
    const uvAttr = attrs[uvAttrName] ?? (opts.fallbackUv1 ? attrs.uv : null);
    const uvArr = uvAttr?.array ?? null;

    const indexAttr = geometry.index;
    const indexArr = indexAttr?.array ?? null;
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

      // Compute geometric face normal (skip degenerate zero-area tris)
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

  // Walks a Three.js Scene/Group/Object3D (including InstancedMesh!), invoking
  // resolveMaterial(mesh, instanceIdx) => { albedo, emissive, flags } | null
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

    // Header (132 bytes)
    u8[0] = 0x47; u8[1] = 0x49; u8[2] = 0x42; u8[3] = 0x31; // 'GIB1'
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
    dv.setFloat32(off, this.sunAngularRadius, true); // offset 128..131

    // Triangles (124 bytes each = 30 floats + 1 uint32)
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
