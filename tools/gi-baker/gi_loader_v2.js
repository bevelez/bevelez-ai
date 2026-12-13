// gi_loader_v2.js — Browser Loader & GLSL3 Helpers for C++20 GI Baker v2 Assets
// Loads dual-layer HDR lightmaps (lightmap_sky + lightmap_bounce + lightmap_dir_v2),
// 6-Face 3D Ambient-Cube Volume (volume_cube.bin.gz, magic GIC2 -> stacked Data3DTexture + 6 Data3DTextures),
// and Per-Vertex Baked Contact GI/AO (contact_ao.bin.gz, magic GIV2 -> Float32BufferAttribute('aContactAO', 4)).

import * as THREE from 'three';
import {
  fetchQueued,
  fetchArrayBufferQueued,
  fetchJSONQueued,
} from '../../engine/afterlight/net-queue.js';

export {
  GISceneWriter,
  packSceneBin,
  packContactVerts,
  writeContactVerts,
  packUV2Atlas,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
  SCENE_HEADER_BYTES,
  TRI_RECORD_BYTES,
} from './scene_writer_v2.js';

// ============================================================================
// Reusable GLSL Snippets Matching gi_baker_v2.cpp Bit-For-Bit
// ============================================================================

export const GLSL_RGBE_DECODE = /* glsl */ `
vec3 decodeRGBE(vec4 rgbe) {
  if (rgbe.a <= 0.0) return vec3(0.0);
  return rgbe.rgb * (255.0 / 256.0) * exp2(rgbe.a * 255.0 - 128.0);
}
`;

// Deterministic world-space tangent basis matching gi_baker_v2.cpp::buildWorldTangentBasis()
export const GLSL_GI_TANGENT_BASIS = /* glsl */ `
void buildGiTangentBasis(vec3 n, out vec3 t, out vec3 b) {
  vec3 refUp = abs(n.y) < 0.995 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  t = normalize(cross(refUp, n));
  b = cross(n, t);
}
`;

// Dual-Layer C++ GI v2 Lightmap Sampler (Sky + Multi-Bounce + 2D Tangent-Space Slope + Contact AO)
// Returns total indirect irradiance (skyIrr + directional bounceIrr), plus separate components & contactAO.
export const GLSL_SAMPLE_GI_V2_LIGHTMAP = /* glsl */ `
uniform sampler2D uGiSky;
uniform sampler2D uGiBounce;
uniform sampler2D uGiDirV2;

${GLSL_GI_TANGENT_BASIS}

vec3 sampleGIV2Lightmap(
  vec2 uv2,
  vec3 geomNormal,
  vec3 bumpNormal,
  out vec3 outSkyIrr,
  out vec3 outBounceIrr,
  out float outContactAO
) {
#if __VERSION__ >= 300
  vec3 skyIrr    = max(texture(uGiSky, uv2).rgb, vec3(0.0));
  vec3 bounceIrr = max(texture(uGiBounce, uv2).rgb, vec3(0.0));
  vec4 dirSample = texture(uGiDirV2, uv2);
#else
  vec3 skyIrr    = max(texture2D(uGiSky, uv2).rgb, vec3(0.0));
  vec3 bounceIrr = max(texture2D(uGiBounce, uv2).rgb, vec3(0.0));
  vec4 dirSample = texture2D(uGiDirV2, uv2);
#endif

  vec3 gN = normalize(geomNormal);
  vec3 bN = normalize(bumpNormal);
  vec3 giT, giB;
  buildGiTangentBasis(gN, giT, giB);

  vec2 slope = dirSample.rg * 2.0 - 1.0;
  float dirConf = dirSample.b;
  outContactAO = dirSample.a;

  // Reconstruct dominant incoming bounce direction in world space from 2D tangent-space slope
  float nz = sqrt(max(0.04, 1.0 - clamp(dot(slope, slope), 0.0, 0.96)));
  vec3 domDir = normalize(giT * slope.x + giB * slope.y + gN * nz);

  // Energy-preserving Valve/Frostbite normal-map modulation against dominant bounce slope
  float hlBump = dot(bN, domDir) * 0.5 + 0.5;
  float hlGeom = max(dot(gN, domDir) * 0.5 + 0.5, 0.25);
  float dirMod = mix(1.0, clamp(hlBump / hlGeom, 0.40, 1.68), mix(0.35, 1.0, dirConf));

  // Subtle upward sky tilt relief on normal maps
  float skyRelief = mix(0.84, 1.14, clamp(bN.y * 0.5 + 0.5, 0.0, 1.0));

  outSkyIrr = skyIrr * skyRelief;
  outBounceIrr = bounceIrr * dirMod;
  return outSkyIrr + outBounceIrr;
}
`;

// 6-Face 3D Ambient-Cube Volume Sampler (Single stacked Data3DTexture, 1 texture unit, WebGL2)
// Uses exact half-texel Z clamping per face slab so hardware trilinear filtering NEVER bleeds across faces!
export const GLSL_SAMPLE_AMBIENT_CUBE = /* glsl */ `
uniform highp sampler3D uGiCubeStacked;
uniform vec3 uGiProbeMin;
uniform vec3 uGiProbeMax;
uniform float uGiCubeDimZ;

vec3 sampleAmbientCubeFace(vec3 uvw, float faceIdx) {
  float halfZ = 0.5 / max(uGiCubeDimZ, 1.0);
  float zClamped = clamp(uvw.z, halfZ, 1.0 - halfZ);
  float r = (faceIdx + zClamped) / 6.0;
  return max(texture(uGiCubeStacked, vec3(uvw.x, uvw.y, r)).rgb, vec3(0.0));
}

// Valve 6-Face Ambient Cube evaluation along perturbed world normal N
vec3 sampleGIAmbientCube(vec3 worldPos, vec3 worldNormal) {
  vec3 span = max(uGiProbeMax - uGiProbeMin, vec3(1e-4));
  vec3 uvw = clamp((worldPos - uGiProbeMin) / span, 0.0, 1.0);
  vec3 n = normalize(worldNormal);
  vec3 n2 = n * n;

  vec3 cx = sampleAmbientCubeFace(uvw, n.x >= 0.0 ? 0.0 : 1.0);
  vec3 cy = sampleAmbientCubeFace(uvw, n.y >= 0.0 ? 2.0 : 3.0);
  vec3 cz = sampleAmbientCubeFace(uvw, n.z >= 0.0 ? 4.0 : 5.0);
  return n2.x * cx + n2.y * cy + n2.z * cz;
}
`;

// ============================================================================
// Fast IEEE-754 Float32 -> Float16 (HalfFloat) & Ward RGBE Decoders
// ============================================================================
const _f32Buf = new Float32Array(1);
const _u32Buf = new Uint32Array(_f32Buf.buffer);

export function floatToHalf(val) {
  if (!Number.isFinite(val)) return 0;
  _f32Buf[0] = val;
  const x = _u32Buf[0];
  const sign = (x >>> 16) & 0x8000;
  let exp = ((x >>> 23) & 0xff) - 127 + 15;
  let mant = x & 0x007fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    mant = (mant | 0x00800000) >>> (1 - exp);
    return sign | ((mant + 0x00001000) >>> 13);
  }
  if (exp >= 31) {
    return sign | 0x7bff;
  }
  return sign | (exp << 10) | ((mant + 0x00001000) >>> 13);
}

const RGBE_EXP_TABLE = new Float32Array(256);
RGBE_EXP_TABLE[0] = 0.0;
for (let e = 1; e < 256; e++) {
  RGBE_EXP_TABLE[e] = Math.pow(2.0, e - 136);
}

export function decodeRGBEToHalfFloat(rgbeBytes, alphaBytes = null) {
  const numPixels = rgbeBytes.length >>> 2;
  const out = new Uint16Array(numPixels * 4);
  const oneHalf = 0x3c00; // float16(1.0)
  for (let i = 0; i < numPixels; i++) {
    const o = i << 2;
    const e = rgbeBytes[o + 3];
    if (e === 0) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
    } else {
      const s = RGBE_EXP_TABLE[e];
      out[o]     = floatToHalf(rgbeBytes[o]     * s);
      out[o + 1] = floatToHalf(rgbeBytes[o + 1] * s);
      out[o + 2] = floatToHalf(rgbeBytes[o + 2] * s);
    }
    out[o + 3] = alphaBytes ? floatToHalf(alphaBytes[o + 3] / 255.0) : oneHalf;
  }
  return out;
}

export function decodeRGBEToFloat32(rgbeBytes) {
  const numPixels = rgbeBytes.length >>> 2;
  const out = new Float32Array(numPixels * 3);
  for (let i = 0; i < numPixels; i++) {
    const o4 = i << 2;
    const o3 = i * 3;
    const e = rgbeBytes[o4 + 3];
    if (e !== 0) {
      const s = RGBE_EXP_TABLE[e];
      out[o3]     = rgbeBytes[o4]     * s;
      out[o3 + 1] = rgbeBytes[o4 + 1] * s;
      out[o3 + 2] = rgbeBytes[o4 + 2] * s;
    }
  }
  return out;
}

// ============================================================================
// Gzip Fetch + Native Browser DecompressionStream('gzip') via 503-Proof Queue
// ============================================================================
async function fetchGzipBytes(url) {
  let buf;
  try {
    buf = await fetchArrayBufferQueued(url);
  } catch (err) {
    throw new Error(`[gi_loader_v2] Failed to fetch ${url}: ${err?.message ?? err}`);
  }
  const raw = new Uint8Array(buf);
  if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('[gi_loader_v2] Browser does not support DecompressionStream("gzip")');
    }
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return raw;
}
void fetchQueued;

// ============================================================================
// 6-Face 3D Ambient-Cube Volume Parser (magic GIC2)
// ============================================================================
export function parseVolumeCubeGIC2(bytes, T = THREE) {
  if (bytes.length < 48) {
    throw new Error('[gi_loader_v2] volume_cube.bin truncated (<48 bytes)');
  }
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'GIC2') {
    throw new Error(`[gi_loader_v2] Invalid volume cube magic "${magic}" (expected "GIC2")`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true);
  if (version !== 2) {
    throw new Error(`[gi_loader_v2] Unsupported volume cube version ${version}`);
  }
  const dimX = dv.getUint32(8, true);
  const dimY = dv.getUint32(12, true);
  const dimZ = dv.getUint32(16, true);
  const probeMin = [dv.getFloat32(20, true), dv.getFloat32(24, true), dv.getFloat32(28, true)];
  const probeMax = [dv.getFloat32(32, true), dv.getFloat32(36, true), dv.getFloat32(40, true)];

  const totalVoxels = dimX * dimY * dimZ;
  const slabBytes = totalVoxels * 4;
  if (bytes.length < 48 + slabBytes * 6) {
    throw new Error(`[gi_loader_v2] volume_cube.bin truncated (expected ${48 + slabBytes * 6}, got ${bytes.length})`);
  }

  // Decode into both a single stacked Data3DTexture (1 tex unit!) and 6 individual Data3DTextures
  const stackedHalf = new Uint16Array(totalVoxels * 6 * 4);
  const cpuSlabs = new Array(6);
  const faceNames = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  const faces = {};

  const make3D = (data, dZ) => {
    const tex = new T.Data3DTexture(data, dimX, dimY, dZ);
    tex.format = T.RGBAFormat;
    tex.type = T.HalfFloatType;
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tex.wrapR = T.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    return tex;
  };

  for (let f = 0; f < 6; f++) {
    const slabRgbe = bytes.subarray(48 + f * slabBytes, 48 + (f + 1) * slabBytes);
    const faceHalf = decodeRGBEToHalfFloat(slabRgbe);
    stackedHalf.set(faceHalf, f * totalVoxels * 4);
    faces[faceNames[f]] = make3D(faceHalf, dimZ);
    cpuSlabs[f] = decodeRGBEToFloat32(slabRgbe);
  }

  const stackedTexture = make3D(stackedHalf, dimZ * 6);

  const sampleCPU = (wx, wy, wz, nx = 0, ny = 1, nz = 0) => {
    const fx = Math.max(0, Math.min(dimX - 1, ((wx - probeMin[0]) / Math.max(probeMax[0] - probeMin[0], 1e-4)) * dimX - 0.5));
    const fy = Math.max(0, Math.min(dimY - 1, ((wy - probeMin[1]) / Math.max(probeMax[1] - probeMin[1], 1e-4)) * dimY - 0.5));
    const fz = Math.max(0, Math.min(dimZ - 1, ((wz - probeMin[2]) / Math.max(probeMax[2] - probeMin[2], 1e-4)) * dimZ - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
    const x1 = Math.min(dimX - 1, x0 + 1), y1 = Math.min(dimY - 1, y0 + 1), z1 = Math.min(dimZ - 1, z0 + 1);
    const tx = fx - x0, ty = fy - y0, tz = fz - z0;

    const nl = Math.hypot(nx, ny, nz);
    const ux = nl > 1e-6 ? nx / nl : 0;
    const uy = nl > 1e-6 ? ny / nl : 1;
    const uz = nl > 1e-6 ? nz / nl : 0;
    const wx2 = ux * ux, wy2 = uy * uy, wz2 = uz * uz;
    const sX = cpuSlabs[ux >= 0 ? 0 : 1];
    const sY = cpuSlabs[uy >= 0 ? 2 : 3];
    const sZ = cpuSlabs[uz >= 0 ? 4 : 5];

    let r = 0, g = 0, b = 0;
    for (let dz = 0; dz < 2; dz++) {
      const wzf = dz ? tz : (1 - tz);
      const iz = dz ? z1 : z0;
      for (let dy = 0; dy < 2; dy++) {
        const wyf = dy ? ty : (1 - ty);
        const iy = dy ? y1 : y0;
        for (let dx = 0; dx < 2; dx++) {
          const wxf = dx ? tx : (1 - tx);
          const ix = dx ? x1 : x0;
          const w = wxf * wyf * wzf;
          const o3 = ((iz * dimY + iy) * dimX + ix) * 3;
          r += w * (wx2 * sX[o3]     + wy2 * sY[o3]     + wz2 * sZ[o3]);
          g += w * (wx2 * sX[o3 + 1] + wy2 * sY[o3 + 1] + wz2 * sZ[o3 + 1]);
          b += w * (wx2 * sX[o3 + 2] + wy2 * sY[o3 + 2] + wz2 * sZ[o3 + 2]);
        }
      }
    }
    return [r, g, b];
  };

  return {
    dims: [dimX, dimY, dimZ],
    probeMin: new T.Vector3(probeMin[0], probeMin[1], probeMin[2]),
    probeMax: new T.Vector3(probeMax[0], probeMax[1], probeMax[2]),
    stackedTexture,
    faces,
    sampleCPU,
    dispose() {
      stackedTexture.dispose();
      for (const k of faceNames) faces[k].dispose();
    },
  };
}

// ============================================================================
// Per-Vertex Contact GI/AO Parser (magic GIV2 -> Float32BufferAttribute('aContactAO', 4))
// ============================================================================
export function parseContactAOGIV2(bytes, T = THREE) {
  if (bytes.length < 16) {
    throw new Error('[gi_loader_v2] contact_ao.bin truncated (<16 bytes)');
  }
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'GIV2') {
    throw new Error(`[gi_loader_v2] Invalid contact AO magic "${magic}" (expected "GIV2")`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true);
  if (version !== 2) {
    throw new Error(`[gi_loader_v2] Unsupported contact AO version ${version}`);
  }
  const count = dv.getUint32(8, true);
  const expected = 16 + count * 4;
  if (bytes.length < expected) {
    throw new Error(`[gi_loader_v2] contact_ao.bin truncated (expected ${expected}, got ${bytes.length})`);
  }

  const rawUint8 = bytes.subarray(16, expected);
  const data = new Float32Array(count * 4);
  const inv255 = 1.0 / 255.0;
  for (let i = 0; i < count * 4; i++) {
    data[i] = rawUint8[i] * inv255;
  }

  const createAttribute = (offset = 0, vertCount = count - offset) => {
    const slice = data.slice(offset * 4, (offset + vertCount) * 4);
    return new T.Float32BufferAttribute(slice, 4);
  };

  const applyToMeshes = (meshesOrRoot) => {
    const list = Array.isArray(meshesOrRoot) ? meshesOrRoot : [meshesOrRoot];
    let cursor = 0;
    const attach = (obj) => {
      if (!obj) return;
      if (obj.geometry?.attributes?.position) {
        const vc = obj.geometry.attributes.position.count;
        if (cursor + vc <= count) {
          obj.geometry.setAttribute('aContactAO', createAttribute(cursor, vc));
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let m = 0; m < mats.length; m++) {
            const alU = mats[m]?.userData?.afterlight?.uniforms;
            if (alU?.uContactAoStrength) alU.uContactAoStrength.value = 1.0;
          }
          cursor += vc;
        }
        return;
      }
      if (obj.children) {
        for (let i = 0; i < obj.children.length; i++) attach(obj.children[i]);
      }
    };
    for (let i = 0; i < list.length; i++) attach(list[i]);
    return cursor;
  };

  return {
    count,
    data,
    rawUint8,
    createAttribute,
    applyToMeshes,
  };
}

export function createContactAOAttribute(contactData, offset = 0, count = null, T = THREE) {
  const n = count ?? (contactData.count - offset);
  const slice = contactData.data.slice(offset * 4, (offset + n) * 4);
  return new T.Float32BufferAttribute(slice, 4);
}

export function applyContactAOToMeshes(meshesOrRoot, contactData, T = THREE) {
  if (!contactData) return 0;
  if (typeof contactData.applyToMeshes === 'function') {
    return contactData.applyToMeshes(meshesOrRoot);
  }
  const list = Array.isArray(meshesOrRoot) ? meshesOrRoot : [meshesOrRoot];
  let cursor = 0;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const vc = m?.geometry?.attributes?.position?.count ?? 0;
    if (vc > 0 && cursor + vc <= contactData.count) {
      m.geometry.setAttribute('aContactAO', createContactAOAttribute(contactData, cursor, vc, T));
      cursor += vc;
    }
  }
  return cursor;
}

export async function loadContactAO(url, options = {}) {
  const T = options.THREE ?? THREE;
  const raw = await fetchGzipBytes(url);
  return parseContactAOGIV2(raw, T);
}

// ============================================================================
// Master GI v2 Asset Loader
// ============================================================================
function makeHDR2DTexture(T, halfData, W, H) {
  const tex = new T.DataTexture(halfData, W, H, T.RGBAFormat, T.HalfFloatType);
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.wrapS = T.ClampToEdgeWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.colorSpace = T.NoColorSpace;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export async function loadGIBakeV2(baseUrl, options = {}) {
  const T = options.THREE ?? THREE;
  const base = baseUrl.replace(/\/+$/, '');
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;

  let meta;
  try {
    meta = await fetchJSONQueued(`${base}/gi_meta.json`);
  } catch (err) {
    throw new Error(`[gi_loader_v2] Failed to fetch ${base}/gi_meta.json: ${err?.message ?? err}`);
  }

  const skyFile    = meta.files?.sky        ?? 'lightmap_sky.rgbe.gz';
  const bounceFile = meta.files?.bounce     ?? 'lightmap_bounce.rgbe.gz';
  const dirFile    = meta.files?.dirV2      ?? 'lightmap_dir_v2.rgba.gz';
  const cubeFile   = meta.files?.volumeCube ?? 'volume_cube.bin.gz';
  const conFile    = options.contactUrl ? null : (meta.files?.contactAO ?? null);

  const fileEntries = [
    { label: skyFile,    url: `${base}/${skyFile}` },
    { label: bounceFile, url: `${base}/${bounceFile}` },
    { label: dirFile,    url: `${base}/${dirFile}` },
    { label: cubeFile,   url: `${base}/${cubeFile}` },
  ];
  if (options.contactUrl) {
    fileEntries.push({ label: 'contact_ao', url: options.contactUrl });
  } else if (conFile) {
    fileEntries.push({ label: conFile, url: `${base}/${conFile}` });
  }

  const totalFiles = fileEntries.length + 1; // +1 for gi_meta.json
  let loadedFiles = 1;
  onProgress?.(loadedFiles, totalFiles, 'gi_meta.json');

  const results = await Promise.all(
    fileEntries.map(async (entry) => {
      const data = await fetchGzipBytes(entry.url);
      loadedFiles++;
      onProgress?.(loadedFiles, totalFiles, entry.label);
      return data;
    })
  );
  const [skyRgbe, bounceRgbe, dirRgba, cubeRaw] = results;
  const contactRaw = results.length > 4 ? results[4] : null;

  const W = meta.lmWidth;
  const H = meta.lmHeight;
  const expected2D = W * H * 4;
  if (skyRgbe.length !== expected2D) {
    throw new Error(`[gi_loader_v2] Sky lightmap size mismatch: got ${skyRgbe.length}, expected ${expected2D}`);
  }
  if (bounceRgbe.length !== expected2D) {
    throw new Error(`[gi_loader_v2] Bounce lightmap size mismatch: got ${bounceRgbe.length}, expected ${expected2D}`);
  }
  if (dirRgba.length !== expected2D) {
    throw new Error(`[gi_loader_v2] DirV2 lightmap size mismatch: got ${dirRgba.length}, expected ${expected2D}`);
  }

  const skyTexture    = makeHDR2DTexture(T, decodeRGBEToHalfFloat(skyRgbe), W, H);
  const bounceTexture = makeHDR2DTexture(T, decodeRGBEToHalfFloat(bounceRgbe, dirRgba), W, H);

  const dirTexture = new T.DataTexture(dirRgba, W, H, T.RGBAFormat, T.UnsignedByteType);
  dirTexture.minFilter = T.LinearFilter;
  dirTexture.magFilter = T.LinearFilter;
  dirTexture.wrapS = T.ClampToEdgeWrapping;
  dirTexture.wrapT = T.ClampToEdgeWrapping;
  dirTexture.flipY = false;
  dirTexture.generateMipmaps = false;
  dirTexture.colorSpace = T.NoColorSpace;
  dirTexture.unpackAlignment = 1;
  dirTexture.needsUpdate = true;

  const volumeCube = parseVolumeCubeGIC2(cubeRaw, T);
  const contactAO = contactRaw ? parseContactAOGIV2(contactRaw, T) : null;

  const uniforms = {
    uGiSky:         { value: skyTexture },
    uGiBounce:      { value: bounceTexture },
    uGiDirV2:       { value: dirTexture },
    uGiCubeStacked: { value: volumeCube.stackedTexture },
    uGiProbeMin:    { value: volumeCube.probeMin },
    uGiProbeMax:    { value: volumeCube.probeMax },
    uGiCubeDimZ:    { value: volumeCube.dims[2] },
    uGiIntensity:   { value: 1.0 },
  };

  return {
    meta,
    skyTexture,
    bounceTexture,
    dirTexture,
    volumeCube,
    contactAO,
    uniforms,
    dispose() {
      skyTexture.dispose();
      bounceTexture.dispose();
      dirTexture.dispose();
      volumeCube.dispose();
    },
  };
}
