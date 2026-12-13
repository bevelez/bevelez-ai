// KOMOREBI v2 — Minimal Zero-Dependency Binary glTF 2.0 (.glb) Reader for Apple JSC
// Extracts uncompressed POSITION, NORMAL, indices, and material names from Blender 4.5 .glb files
// so offline C++20 GI v2 baking includes exact world-space triangles + per-vertex Contact AO!

function readTypedArray(binBytes, gltf, accessorIdx) {
  const acc = gltf.accessors[accessorIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const byteOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const dims = acc.type === 'SCALAR' ? 1 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC3' ? 3 : 4;
  const count = acc.count * dims;
  const dv = new DataView(binBytes.buffer, binBytes.byteOffset + byteOffset);

  if (acc.componentType === 5126) {
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) out[i] = dv.getFloat32(i * 4, true);
    return out;
  }
  if (acc.componentType === 5123) {
    const out = new Uint16Array(count);
    for (let i = 0; i < count; i++) out[i] = dv.getUint16(i * 2, true);
    return out;
  }
  if (acc.componentType === 5125) {
    const out = new Uint32Array(count);
    for (let i = 0; i < count; i++) out[i] = dv.getUint32(i * 4, true);
    return out;
  }
  if (acc.componentType === 5121) {
    const out = new Uint8Array(count);
    for (let i = 0; i < count; i++) out[i] = dv.getUint8(i);
    return out;
  }
  throw new Error(`[glb-reader] Unsupported accessor componentType=${acc.componentType}`);
}

function decodeUtf8(u8) {
  let str = '';
  for (let i = 0; i < u8.length; i += 4096) {
    const end = Math.min(u8.length, i + 4096);
    let chunk = '';
    for (let j = i; j < end; j++) chunk += String.fromCharCode(u8[j]);
    str += chunk;
  }
  return str;
}

/**
 * Parses an uncompressed glTF 2.0 .glb Uint8Array into mesh primitives:
 *   [{ meshName, materialName, positions: Float32Array, normals: Float32Array|null, indices: TypedArray|null }]
 */
export function parseGLB(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) {
    throw new Error(`[glb-reader] Invalid GLB magic: 0x${magic.toString(16)}`);
  }
  const totalLen = dv.getUint32(8, true);

  let off = 12;
  let gltf = null;
  let binChunk = null;

  while (off + 8 <= totalLen) {
    const chunkLen = dv.getUint32(off, true);
    const chunkType = dv.getUint32(off + 4, true);
    off += 8;
    if (chunkType === 0x4e4f534a) {
      gltf = JSON.parse(decodeUtf8(u8.subarray(off, off + chunkLen)));
    } else if (chunkType === 0x004e4942) {
      binChunk = u8.subarray(off, off + chunkLen);
    }
    off += chunkLen;
  }

  if (!gltf || !binChunk) {
    throw new Error('[glb-reader] Missing JSON or BIN chunk in GLB');
  }

  const materials = gltf.materials ?? [];
  const outMeshes = [];

  for (let mi = 0; mi < (gltf.meshes?.length ?? 0); mi++) {
    const mesh = gltf.meshes[mi];
    const meshName = mesh.name ?? `mesh_${mi}`;
    const prims = mesh.primitives ?? [];
    for (let pi = 0; pi < prims.length; pi++) {
      const pr = prims[pi];
      const posIdx = pr.attributes?.POSITION;
      if (posIdx === undefined) continue;
      const positions = readTypedArray(binChunk, gltf, posIdx);
      const normals = pr.attributes.NORMAL !== undefined ? readTypedArray(binChunk, gltf, pr.attributes.NORMAL) : null;
      const indices = pr.indices !== undefined ? readTypedArray(binChunk, gltf, pr.indices) : null;
      const matObj = pr.material !== undefined ? materials[pr.material] : null;
      const materialName = matObj?.name ?? 'default';
      outMeshes.push({
        meshName: prims.length > 1 ? `${meshName}_${pi}` : meshName,
        materialName,
        positions,
        normals,
        indices,
        vertCount: positions.length / 3,
      });
    }
  }

  return outMeshes;
}

/**
 * Builds a column-major 4x4 TRS matrix (XYZ Euler order matching Three.js Object3D default).
 */
export function composeMatrix4(pos, rot, scale) {
  const [tx, ty, tz] = pos;
  const [rx, ry, rz] = rot;
  const [sx, sy, sz] = scale;

  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // R = Rz * Ry * Rx? Three.js default Euler order 'XYZ' computes M = Rx * Ry * Rz!
  const ae = cx * cz, af = cx * szr, be = sxr * cz, bf = sxr * szr;

  const m00 = cy * cz;
  const m01 = -cy * szr;
  const m02 = syr;

  const m10 = af + be * syr;
  const m11 = ae - bf * syr;
  const m12 = -sxr * cy;

  const m20 = bf - ae * syr;
  const m21 = be + af * syr;
  const m22 = cx * cy;

  const m = new Float32Array(16);
  m[0] = m00 * sx; m[1] = m10 * sx; m[2]  = m20 * sx; m[3]  = 0;
  m[4] = m01 * sy; m[5] = m11 * sy; m[6]  = m21 * sy; m[7]  = 0;
  m[8] = m02 * sz; m[9] = m12 * sz; m[10] = m22 * sz; m[11] = 0;
  m[12] = tx;      m[13] = ty;      m[14] = tz;       m[15] = 1;
  return m;
}
