// gi_loader.js — Zero-Dependency Browser Loader & GLSL Helpers for C++20 Multi-Bounce GI Bakes
// Decompresses .rgbe.gz / .rgba.gz / probes_sh.bin.gz natively via DecompressionStream('gzip')
// and constructs hardware-filterable Three.js RGBA16F DataTexture & Data3DTexture assets.

import * as THREE from 'three';

export {
  GISceneWriter,
  packSceneBin,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
  SCENE_HEADER_BYTES,
  TRI_RECORD_BYTES,
} from './scene_writer.js';

// ============================================================================
// Reusable GLSL Snippets for Custom PBR / Volumetric Shaders
// ============================================================================

export const GLSL_RGBE_DECODE = /* glsl */ `
vec3 decodeRGBE(vec4 rgbe) {
  if (rgbe.a <= 0.0) return vec3(0.0);
  return rgbe.rgb * (255.0 / 256.0) * exp2(rgbe.a * 255.0 - 128.0);
}
`;

// Directional Lightmap Sampling (Energy-Preserving Frostbite/Valve Normal Ratio)
// Returns linear HDR indirect IRRADIANCE (multiply by albedo / PI for Lambertian exitant radiance).
// Compatible with both GLSL 1.00 and GLSL 3.00 es (Three.js onBeforeCompile & ShaderMaterial).
export const GLSL_SAMPLE_GI_LIGHTMAP = /* glsl */ `
uniform sampler2D uGiIrradiance;
uniform sampler2D uGiDirection;

vec3 sampleGILightmap(vec2 uv2, vec3 geomNormal, vec3 bumpNormal, out float bakedAO) {
#if __VERSION__ >= 300
  vec3 irrad = texture(uGiIrradiance, uv2).rgb;
  vec4 dirSample = texture(uGiDirection, uv2);
#else
  vec3 irrad = texture2D(uGiIrradiance, uv2).rgb;
  vec4 dirSample = texture2D(uGiDirection, uv2);
#endif
  bakedAO = dirSample.a;
  vec3 domDir = dirSample.rgb * 2.0 - 1.0;
  float lenD = length(domDir);
  domDir = lenD > 1e-4 ? (domDir / lenD) : geomNormal;

  float hlBump = dot(bumpNormal, domDir) * 0.5 + 0.5;
  float hlGeom = max(dot(geomNormal, domDir) * 0.5 + 0.5, 0.25);
  float dirMod = clamp(hlBump / hlGeom, 0.45, 1.55);
  return max(irrad * dirMod, vec3(0.0));
}

vec3 sampleGILightmapSimple(vec2 uv2) {
#if __VERSION__ >= 300
  return max(texture(uGiIrradiance, uv2).rgb, vec3(0.0));
#else
  return max(texture2D(uGiIrradiance, uv2).rgb, vec3(0.0));
#endif
}
`;

// 3D Volumetric L1 Spherical Harmonics Light Probe Sampling (WebGL2 / GLSL 3.00 es)
// Note: Automatically valid in Three.js MeshStandardMaterial/MeshPhysicalMaterial onBeforeCompile,
// and in ShaderMaterial with { glslVersion: THREE.GLSL3 }.
// Returns linear HDR indirect IRRADIANCE (multiply by albedo / PI for Lambertian diffuse).
export const GLSL_SAMPLE_SH_PROBES = /* glsl */ `
uniform highp sampler3D uGiSh0;
uniform highp sampler3D uGiShX;
uniform highp sampler3D uGiShY;
uniform highp sampler3D uGiShZ;
uniform vec3 uGiProbeMin;
uniform vec3 uGiProbeMax;

vec3 sampleGISHProbes(vec3 worldPos, vec3 worldNormal) {
  vec3 span = max(uGiProbeMax - uGiProbeMin, vec3(1e-4));
  vec3 uvw = clamp((worldPos - uGiProbeMin) / span, 0.0, 1.0);
  vec3 c0 = texture(uGiSh0, uvw).rgb;
  vec3 cx = texture(uGiShX, uvw).rgb;
  vec3 cy = texture(uGiShY, uvw).rgb;
  vec3 cz = texture(uGiShZ, uvw).rgb;

  vec3 n = normalize(worldNormal);
  // Linear L1 SH irradiance + gentle non-negative Geomerics floor to prevent dark ringing
  vec3 linearSH = c0 + cx * n.x + cy * n.y + cz * n.z;
  return max(linearSH, c0 * 0.08);
}

vec3 sampleGISHAmbient(vec3 worldPos) {
  vec3 span = max(uGiProbeMax - uGiProbeMin, vec3(1e-4));
  vec3 uvw = clamp((worldPos - uGiProbeMin) / span, 0.0, 1.0);
  return max(texture(uGiSh0, uvw).rgb, vec3(0.0));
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
    return sign | 0x7bff; // clamp to finite max half (65504) instead of Inf
  }
  return sign | (exp << 10) | ((mant + 0x00001000) >>> 13);
}

// Precompute 2^(e - 136) lookup table for blazing fast RGBE decode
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

// ============================================================================
// Gzip Fetch + Native Browser DecompressionStream('gzip')
// ============================================================================
async function fetchGzipBytes(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`[gi_loader] Failed to fetch ${url} (HTTP ${res.status})`);
  }
  const raw = new Uint8Array(await res.arrayBuffer());
  // Detect RFC 1952 gzip magic (0x1f, 0x8b); if a server already decoded Content-Encoding, pass through cleanly
  if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('[gi_loader] Browser does not support DecompressionStream("gzip")');
    }
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return raw;
}

function parseProbesSH(bytes, T) {
  if (bytes.length < 48) {
    throw new Error('[gi_loader] probes_sh.bin truncated (<48 bytes)');
  }
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'GIP1') {
    throw new Error(`[gi_loader] Invalid probe magic "${magic}" (expected "GIP1")`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true);
  if (version !== 1) {
    throw new Error(`[gi_loader] Unsupported probe version ${version}`);
  }
  const dimX = dv.getUint32(8, true);
  const dimY = dv.getUint32(12, true);
  const dimZ = dv.getUint32(16, true);
  const probeMin = [dv.getFloat32(20, true), dv.getFloat32(24, true), dv.getFloat32(28, true)];
  const probeMax = [dv.getFloat32(32, true), dv.getFloat32(36, true), dv.getFloat32(40, true)];
  const encoding = dv.getUint32(44, true);

  const totalProbes = dimX * dimY * dimZ;
  const blockBytes = totalProbes * 4;
  if (bytes.length < 48 + blockBytes * 4) {
    throw new Error(`[gi_loader] probes_sh.bin payload truncated (expected ${48 + blockBytes * 4}, got ${bytes.length})`);
  }

  const b0 = bytes.subarray(48, 48 + blockBytes);
  const bx = bytes.subarray(48 + blockBytes, 48 + blockBytes * 2);
  const by = bytes.subarray(48 + blockBytes * 2, 48 + blockBytes * 3);
  const bz = bytes.subarray(48 + blockBytes * 3, 48 + blockBytes * 4);

  const h0 = new Uint16Array(totalProbes * 4);
  const hx = new Uint16Array(totalProbes * 4);
  const hy = new Uint16Array(totalProbes * 4);
  const hz = new Uint16Array(totalProbes * 4);

  // Also retain compact Float32 CPU copy for optional CPU particle/debug sampling
  const cpuF32 = new Float32Array(totalProbes * 12);
  const oneHalf = 0x3c00;

  for (let i = 0; i < totalProbes; i++) {
    const o = i << 2;
    const s0 = RGBE_EXP_TABLE[b0[o + 3]];
    const c0r = b0[o] * s0, c0g = b0[o + 1] * s0, c0b = b0[o + 2] * s0;

    const sx = RGBE_EXP_TABLE[bx[o + 3]];
    const sy = RGBE_EXP_TABLE[by[o + 3]];
    const sz = RGBE_EXP_TABLE[bz[o + 3]];

    const biasScale = encoding === 1 ? 2.0 : 0.0;
    const cxr = bx[o] * sx - biasScale * c0r;
    const cxg = bx[o + 1] * sx - biasScale * c0g;
    const cxb = bx[o + 2] * sx - biasScale * c0b;

    const cyr = by[o] * sy - biasScale * c0r;
    const cyg = by[o + 1] * sy - biasScale * c0g;
    const cyb = by[o + 2] * sy - biasScale * c0b;

    const czr = bz[o] * sz - biasScale * c0r;
    const czg = bz[o + 1] * sz - biasScale * c0g;
    const czb = bz[o + 2] * sz - biasScale * c0b;

    h0[o] = floatToHalf(c0r); h0[o + 1] = floatToHalf(c0g); h0[o + 2] = floatToHalf(c0b); h0[o + 3] = oneHalf;
    hx[o] = floatToHalf(cxr); hx[o + 1] = floatToHalf(cxg); hx[o + 2] = floatToHalf(cxb); hx[o + 3] = oneHalf;
    hy[o] = floatToHalf(cyr); hy[o + 1] = floatToHalf(cyg); hy[o + 2] = floatToHalf(cyb); hy[o + 3] = oneHalf;
    hz[o] = floatToHalf(czr); hz[o + 1] = floatToHalf(czg); hz[o + 2] = floatToHalf(czb); hz[o + 3] = oneHalf;

    const co = i * 12;
    cpuF32[co + 0] = c0r; cpuF32[co + 1] = c0g; cpuF32[co + 2] = c0b;
    cpuF32[co + 3] = cxr; cpuF32[co + 4] = cxg; cpuF32[co + 5] = cxb;
    cpuF32[co + 6] = cyr; cpuF32[co + 7] = cyg; cpuF32[co + 8] = cyb;
    cpuF32[co + 9] = czr; cpuF32[co + 10] = czg; cpuF32[co + 11] = czb;
  }

  const make3D = (data) => {
    const tex = new T.Data3DTexture(data, dimX, dimY, dimZ);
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

  const sampleCPU = (wx, wy, wz, nx = 0, ny = 1, nz = 0) => {
    const fx = Math.max(0, Math.min(dimX - 1, ((wx - probeMin[0]) / Math.max(probeMax[0] - probeMin[0], 1e-4)) * dimX - 0.5));
    const fy = Math.max(0, Math.min(dimY - 1, ((wy - probeMin[1]) / Math.max(probeMax[1] - probeMin[1], 1e-4)) * dimY - 0.5));
    const fz = Math.max(0, Math.min(dimZ - 1, ((wz - probeMin[2]) / Math.max(probeMax[2] - probeMin[2], 1e-4)) * dimZ - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
    const x1 = Math.min(dimX - 1, x0 + 1), y1 = Math.min(dimY - 1, y0 + 1), z1 = Math.min(dimZ - 1, z0 + 1);
    const tx = fx - x0, ty = fy - y0, tz = fz - z0;

    const nLen = Math.hypot(nx, ny, nz);
    const ux = nLen > 1e-6 ? nx / nLen : 0;
    const uy = nLen > 1e-6 ? ny / nLen : 1;
    const uz = nLen > 1e-6 ? nz / nLen : 0;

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
          const co = ((iz * dimY + iy) * dimX + ix) * 12;
          const c0r = cpuF32[co], c0g = cpuF32[co + 1], c0b = cpuF32[co + 2];
          r += w * Math.max(c0r * 0.08, c0r + cpuF32[co + 3] * ux + cpuF32[co + 6] * uy + cpuF32[co + 9] * uz);
          g += w * Math.max(c0g * 0.08, c0g + cpuF32[co + 4] * ux + cpuF32[co + 7] * uy + cpuF32[co + 10] * uz);
          b += w * Math.max(c0b * 0.08, c0b + cpuF32[co + 5] * ux + cpuF32[co + 8] * uy + cpuF32[co + 11] * uz);
        }
      }
    }
    return [r, g, b];
  };

  return {
    dims: [dimX, dimY, dimZ],
    probeMin: new T.Vector3(probeMin[0], probeMin[1], probeMin[2]),
    probeMax: new T.Vector3(probeMax[0], probeMax[1], probeMax[2]),
    sh0: make3D(h0),
    shX: make3D(hx),
    shY: make3D(hy),
    shZ: make3D(hz),
    sampleCPU,
  };
}

/**
 * Loads pre-baked C++20 Multi-Bounce GI assets from `baseUrl` (e.g. './assets/komorebi').
 * Returns ready-to-bind Three.js DataTexture (irradiance HDR RGBA16F + direction/AO RGBA8),
 * 4 Data3DTexture L1 SH probe volumes (RGBA16F), metadata, CPU sampler, uniforms, and dispose().
 */
export async function loadGIBake(baseUrl, options = {}) {
  const T = options.THREE ?? THREE;
  const base = baseUrl.replace(/\/+$/, '');

  const metaRes = await fetch(`${base}/gi_meta.json`);
  if (!metaRes.ok) {
    throw new Error(`[gi_loader] Failed to fetch ${base}/gi_meta.json (HTTP ${metaRes.status})`);
  }
  const meta = await metaRes.json();

  const irrFile = meta.files?.irradiance ?? 'lightmap_irradiance.rgbe.gz';
  const dirFile = meta.files?.direction ?? 'lightmap_direction.rgba.gz';
  const prbFile = meta.files?.probes ?? 'probes_sh.bin.gz';

  const [irrRgbe, dirRgba, probesRaw] = await Promise.all([
    fetchGzipBytes(`${base}/${irrFile}`),
    fetchGzipBytes(`${base}/${dirFile}`),
    fetchGzipBytes(`${base}/${prbFile}`),
  ]);

  const W = meta.lmWidth;
  const H = meta.lmHeight;
  const expected2D = W * H * 4;
  if (irrRgbe.length !== expected2D) {
    throw new Error(`[gi_loader] Irradiance size mismatch: got ${irrRgbe.length}, expected ${expected2D}`);
  }
  if (dirRgba.length !== expected2D) {
    throw new Error(`[gi_loader] Direction size mismatch: got ${dirRgba.length}, expected ${expected2D}`);
  }

  // Decode Ward RGBE -> RGBA16F HalfFloat for artifact-free hardware LinearFilter!
  const irrHalf = decodeRGBEToHalfFloat(irrRgbe, dirRgba);
  const irradianceTexture = new T.DataTexture(irrHalf, W, H, T.RGBAFormat, T.HalfFloatType);
  irradianceTexture.minFilter = T.LinearFilter;
  irradianceTexture.magFilter = T.LinearFilter;
  irradianceTexture.wrapS = T.ClampToEdgeWrapping;
  irradianceTexture.wrapT = T.ClampToEdgeWrapping;
  irradianceTexture.flipY = false;
  irradianceTexture.generateMipmaps = false;
  irradianceTexture.colorSpace = T.NoColorSpace;
  irradianceTexture.unpackAlignment = 1;
  irradianceTexture.needsUpdate = true;

  const directionTexture = new T.DataTexture(dirRgba, W, H, T.RGBAFormat, T.UnsignedByteType);
  directionTexture.minFilter = T.LinearFilter;
  directionTexture.magFilter = T.LinearFilter;
  directionTexture.wrapS = T.ClampToEdgeWrapping;
  directionTexture.wrapT = T.ClampToEdgeWrapping;
  directionTexture.flipY = false;
  directionTexture.generateMipmaps = false;
  directionTexture.colorSpace = T.NoColorSpace;
  directionTexture.unpackAlignment = 1;
  directionTexture.needsUpdate = true;

  const probes = parseProbesSH(probesRaw, T);

  const uniforms = {
    uGiIrradiance: { value: irradianceTexture },
    uGiDirection:  { value: directionTexture },
    uGiSh0:        { value: probes.sh0 },
    uGiShX:        { value: probes.shX },
    uGiShY:        { value: probes.shY },
    uGiShZ:        { value: probes.shZ },
    uGiProbeMin:   { value: probes.probeMin },
    uGiProbeMax:   { value: probes.probeMax },
    uGiIntensity:  { value: 1.0 },
  };

  return {
    meta,
    irradianceTexture,
    directionTexture,
    probes,
    uniforms,
    dispose() {
      irradianceTexture.dispose();
      directionTexture.dispose();
      probes.sh0.dispose();
      probes.shX.dispose();
      probes.shY.dispose();
      probes.shZ.dispose();
    },
  };
}
