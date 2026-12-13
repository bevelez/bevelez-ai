// roads/bake-nightdrive.mjs — Modular Repeating-Tile C++20 Multi-Bounce GI Bake Builder
// Generates periodic 5-segment GIB1 binary scenes from the real Night Drive repeating road GLBs
// for all 6 road worlds (outrun, reactor, midgar, city, windmill, tunnel) so tools/gi-baker/gi_baker
// bakes authentic 3-bounce HDR L1 SH volumetric probe grids + repeating-tile highway GI lightmaps.
//
// Run with Apple JavaScriptCore:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m roads/bake-nightdrive.mjs

import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
} from '../tools/gi-baker/scene_writer.js';

const REPO_ROOT = '/Users/brandonvelez/Documents/GitHub/bevelez-ai';
const MODELS_DIR = `${REPO_ROOT}/assets/models`;
const TMP_DIR = '/tmp/nightdrive_gi_scenes';

// ============================================================================
// Minimal Zero-Dependency Uncompressed GLB (glTF 2.0) Parser for Apple JSC
// ============================================================================
function mat4Identity() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

function mat4Multiply(a, b) {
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

function mat4Compose(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const sx = s[0], sy = s[1], sz = s[2];
  return new Float32Array([
    (1 - (yy + zz)) * sx, (xy + wz) * sx,       (xz - wy) * sx,       0,
    (xy - wz) * sy,       (1 - (xx + zz)) * sy, (yz + wx) * sy,       0,
    (xz + wy) * sz,       (yz - wx) * sz,       (1 - (xx + yy)) * sz, 0,
    t[0],                 t[1],                 t[2],                 1,
  ]);
}

function mat4Translate(tx, ty, tz) {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    tx, ty, tz, 1,
  ]);
}

function decodeUtf8(bytes) {
  let out = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
  }
  return out;
}

function parseGLB(filePath) {
  const bytes = readFile(filePath, 'binary');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) {
    throw new Error(`Invalid GLB magic in ${filePath}`);
  }
  let offset = 12;
  let gltf = null;
  let binChunk = null;

  while (offset + 8 <= bytes.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const chunkSlice = bytes.subarray(dataStart, dataStart + chunkLen);
    if (chunkType === 0x4e4f534a) {
      gltf = JSON.parse(decodeUtf8(chunkSlice));
    } else if (chunkType === 0x004e4942) {
      binChunk = chunkSlice;
    }
    offset = dataStart + chunkLen;
  }

  const readAccessor = (accIdx) => {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const compCount = acc.type === 'SCALAR' ? 1 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC3' ? 3 : 4;
    const compSize = acc.componentType === 5126 ? 4 : acc.componentType === 5125 ? 4 : acc.componentType === 5123 ? 2 : 1;
    const stride = bv.byteStride || (compCount * compSize);
    const baseOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const bdv = new DataView(binChunk.buffer, binChunk.byteOffset, binChunk.byteLength);
    const count = acc.count;

    if (acc.componentType === 5126) {
      const out = new Float32Array(count * compCount);
      for (let i = 0; i < count; i++) {
        const ro = baseOff + i * stride;
        for (let c = 0; c < compCount; c++) {
          out[i * compCount + c] = bdv.getFloat32(ro + c * 4, true);
        }
      }
      return out;
    }
    if (acc.componentType === 5125) {
      const out = new Uint32Array(count * compCount);
      for (let i = 0; i < count; i++) {
        const ro = baseOff + i * stride;
        for (let c = 0; c < compCount; c++) {
          out[i * compCount + c] = bdv.getUint32(ro + c * 4, true);
        }
      }
      return out;
    }
    if (acc.componentType === 5123) {
      const out = new Uint16Array(count * compCount);
      for (let i = 0; i < count; i++) {
        const ro = baseOff + i * stride;
        for (let c = 0; c < compCount; c++) {
          out[i * compCount + c] = bdv.getUint16(ro + c * 2, true);
        }
      }
      return out;
    }
    const out = new Uint8Array(count * compCount);
    for (let i = 0; i < count; i++) {
      const ro = baseOff + i * stride;
      for (let c = 0; c < compCount; c++) {
        out[i * compCount + c] = bdv.getUint8(ro + c);
      }
    }
    return out;
  };

  // Extract flat list of mesh primitives with world transforms & material metadata
  const meshes = [];
  const visitNode = (nodeIdx, parentM) => {
    const node = gltf.nodes[nodeIdx];
    const localM = node.matrix
      ? new Float32Array(node.matrix)
      : mat4Compose(node.translation, node.rotation, node.scale);
    const worldM = mat4Multiply(parentM, localM);

    if (node.mesh !== undefined) {
      const meshDef = gltf.meshes[node.mesh];
      for (const prim of meshDef.primitives) {
        const pos = readAccessor(prim.attributes.POSITION);
        const norm = prim.attributes.NORMAL !== undefined ? readAccessor(prim.attributes.NORMAL) : null;
        const idx = prim.indices !== undefined ? readAccessor(prim.indices) : null;
        const mat = prim.material !== undefined ? gltf.materials[prim.material] : null;
        meshes.push({
          nodeName: node.name || meshDef.name || '',
          matName: mat?.name || '',
          mat,
          worldM,
          geometry: {
            attributes: {
              position: { array: pos },
              ...(norm ? { normal: { array: norm } } : {}),
            },
            ...(idx ? { index: { array: idx } } : {}),
          },
        });
      }
    }
    if (node.children) {
      for (const childIdx of node.children) {
        visitNode(childIdx, worldM);
      }
    }
  };

  const sceneDef = gltf.scenes[gltf.scene ?? 0];
  for (const rootIdx of sceneDef.nodes) {
    visitNode(rootIdx, mat4Identity());
  }
  return meshes;
}

// ============================================================================
// Procedural Helper Primitives (Road Deck w/ Periodic UV2, Emissive Fixtures)
// ============================================================================
function addBox(writer, cx, cy, cz, sx, sy, sz, { albedo, emissive = [0, 0, 0], flags = GI_FLAG_CAST_SHADOW }) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const x0 = cx - hx, x1 = cx + hx;
  const y0 = cy - hy, y1 = cy + hy;
  const z0 = cz - hz, z1 = cz + hz;
  const faces = [
    // +Y
    [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]],
    // -Y
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
    // +X
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
    // -X
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
    // +Z
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
    // -Z
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
  ];
  const zUv = [0, 0];
  for (const [a, b, c, d, n] of faces) {
    writer.addTriangle(a, b, c, n, n, n, zUv, zUv, zUv, albedo, emissive, flags);
    writer.addTriangle(a, c, d, n, n, n, zUv, zUv, zUv, albedo, emissive, flags);
  }
}

// Adds a 5-tile highway asphalt deck:
//   - Center patch [-9.9..+9.9, -0.55*L..+0.55*L] carries RECEIVE_LIGHTMAP with UV2 in [0..1]^2
//     so the repeating tile [-9..+9, -L/2..+L/2] samples interior UV2 [0.04545..0.95455] seamlessly!
//   - Outer aprons extend to [-34..+34, -2.5*L..+2.5*L] so rays never leak below the deck.
function addPeriodicRoadDeck(writer, tileLen, roadAlbedo, apronAlbedo) {
  const halfW = 9.9;
  const halfL = tileLen * 0.55;
  const nUp = [0, 1, 0];
  const lmFlags = GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP;

  // Center lightmap-receiving road slab subdivided 6x8 for crisp texel interpolation
  const nx = 6, nz = 8;
  for (let iz = 0; iz < nz; iz++) {
    const v0 = iz / nz, v1 = (iz + 1) / nz;
    const z0 = -halfL + (2 * halfL) * v0;
    const z1 = -halfL + (2 * halfL) * v1;
    for (let ix = 0; ix < nx; ix++) {
      const u0 = ix / nx, u1 = (ix + 1) / nx;
      const x0 = -halfW + (2 * halfW) * u0;
      const x1 = -halfW + (2 * halfW) * u1;
      const p00 = [x0, 0, z0], p10 = [x1, 0, z0], p11 = [x1, 0, z1], p01 = [x0, 0, z1];
      writer.addTriangle(p00, p01, p11, nUp, nUp, nUp, [u0, v0], [u0, v1], [u1, v1], roadAlbedo, [0, 0, 0], lmFlags);
      writer.addTriangle(p00, p11, p10, nUp, nUp, nUp, [u0, v0], [u1, v1], [u1, v0], roadAlbedo, [0, 0, 0], lmFlags);
    }
  }

  // Non-lightmapped outer continuation floor slabs for periodic bounce & occlusion
  const farZ = tileLen * 2.6;
  const farX = 36;
  const addFlatQuad = (x0, x1, z0, z1, y, alb) => {
    const zUv = [0, 0];
    writer.addTriangle([x0, y, z0], [x0, y, z1], [x1, y, z1], nUp, nUp, nUp, zUv, zUv, zUv, alb, [0, 0, 0], GI_FLAG_CAST_SHADOW);
    writer.addTriangle([x0, y, z0], [x1, y, z1], [x1, y, z0], nUp, nUp, nUp, zUv, zUv, zUv, alb, [0, 0, 0], GI_FLAG_CAST_SHADOW);
  };
  // Ahead & behind the center patch on road
  addFlatQuad(-halfW, halfW, -farZ, -halfL, 0.0, roadAlbedo);
  addFlatQuad(-halfW, halfW, halfL, farZ, 0.0, roadAlbedo);
  // Left & right aprons
  addFlatQuad(-farX, -halfW, -farZ, farZ, -0.05, apronAlbedo);
  addFlatQuad(halfW, farX, -farZ, farZ, -0.05, apronAlbedo);
}

// Adds emissive shoulder neon rails & center lane dashes across all 5 tiles
function addHighwayNeonStrips(writer, tileLen, outerColor, innerColor) {
  const spanZ = tileLen * 5.0;
  // Outer shoulder glowing rails
  addBox(writer, -9.0, 0.04, 0, 0.34, 0.05, spanZ, {
    albedo: [0.2, 0.2, 0.2],
    emissive: outerColor,
    flags: GI_FLAG_DOUBLE_SIDED,
  });
  addBox(writer, 9.0, 0.04, 0, 0.34, 0.05, spanZ, {
    albedo: [0.2, 0.2, 0.2],
    emissive: outerColor,
    flags: GI_FLAG_DOUBLE_SIDED,
  });
  // Inner lane guide glow strips
  for (const lx of [-3.0, 0.0, 3.0]) {
    const col = lx === 0 ? innerColor : outerColor;
    const scaled = [col[0] * 0.42, col[1] * 0.42, col[2] * 0.42];
    addBox(writer, lx, 0.03, 0, 0.18, 0.03, spanZ, {
      albedo: [0.15, 0.15, 0.15],
      emissive: scaled,
      flags: GI_FLAG_DOUBLE_SIDED,
    });
  }
}

// ============================================================================
// 6 World Bake Specifications (Authentic Periodic Multi-Bounce GI per Road)
// ============================================================================
const WORLD_SPECS = [
  {
    id: 'outrun',
    glb: 'night-drive-outrun.glb',
    tileLen: 16,
    probeDims: [16, 8, 16],
    probeMin: [-11.5, 0.12, -8.0],
    probeMax: [11.5, 11.5, 8.0],
    sunDir: [0.06, 0.22, -0.97],
    sunRadiance: [3.2, 1.35, 1.75],
    skyZenith: [0.08, 0.03, 0.22],
    skyHorizon: [0.58, 0.16, 0.48],
    skyGround: [0.10, 0.03, 0.16],
    roadAlbedo: [0.16, 0.12, 0.24],
    apronAlbedo: [0.12, 0.05, 0.20],
    outerRail: [2.8, 1.15, 0.32],
    innerRail: [2.8, 0.35, 1.65],
    resolveGLBMat: () => ({
      albedo: [0.26, 0.14, 0.38],
      emissive: [0, 0, 0],
      flags: GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED,
    }),
    addExtraEmitters(writer, tileZ) {
      // Iconic neon Outrun arch emitters + cyan/magenta roadside pylons
      addBox(writer, -9.6, 5.2, tileZ, 0.55, 8.2, 0.9, {
        albedo: [0.2, 0.1, 0.3],
        emissive: [4.6, 0.45, 2.55],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
      addBox(writer, 9.6, 5.2, tileZ, 0.55, 8.2, 0.9, {
        albedo: [0.1, 0.2, 0.3],
        emissive: [0.35, 3.8, 4.9],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
      addBox(writer, 0.0, 9.4, tileZ, 18.8, 0.55, 0.95, {
        albedo: [0.25, 0.15, 0.3],
        emissive: [3.2, 0.75, 2.8],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
    },
  },
  {
    id: 'reactor',
    glb: 'night-drive-reactor.glb',
    tileLen: 16,
    probeDims: [16, 8, 16],
    probeMin: [-11.5, 0.12, -8.0],
    probeMax: [11.5, 12.0, 8.0],
    sunDir: [0.05, 0.32, -0.94],
    sunRadiance: [0.85, 2.85, 2.05],
    skyZenith: [0.03, 0.11, 0.09],
    skyHorizon: [0.08, 0.38, 0.28],
    skyGround: [0.04, 0.14, 0.11],
    roadAlbedo: [0.16, 0.22, 0.22],
    apronAlbedo: [0.14, 0.20, 0.19],
    outerRail: [0.55, 3.8, 2.45],
    innerRail: [3.4, 2.15, 0.28],
    resolveGLBMat: () => ({
      albedo: [0.28, 0.34, 0.34],
      emissive: [0, 0, 0],
      flags: GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED,
    }),
    addExtraEmitters(writer, tileZ) {
      // Mako Reactor 01 glowing emerald pressurized conduits along causeway walls
      for (const side of [-1, 1]) {
        addBox(writer, side * 10.6, 3.8, tileZ, 0.85, 2.4, 10.5, {
          albedo: [0.2, 0.45, 0.38],
          emissive: [0.35, 5.4, 3.45],
          flags: GI_FLAG_DOUBLE_SIDED,
        });
        // Warm sodium industrial catwalk warning worklamps creating dramatic emerald/amber bounce!
        addBox(writer, side * 9.8, 8.2, tileZ + 4.0, 0.9, 0.65, 2.2, {
          albedo: [0.4, 0.3, 0.15],
          emissive: [5.2, 2.75, 0.55],
          flags: GI_FLAG_DOUBLE_SIDED,
        });
      }
      // Overhead steel gantry Mako vent glow slit
      addBox(writer, 0.0, 11.4, tileZ, 12.5, 0.45, 2.4, {
        albedo: [0.2, 0.4, 0.35],
        emissive: [0.45, 4.1, 2.85],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
    },
  },
  {
    id: 'midgar',
    glb: 'night-drive-midgar.glb',
    tileLen: 16,
    probeDims: [16, 8, 16],
    probeMin: [-11.5, 0.12, -8.0],
    probeMax: [11.5, 11.0, 8.0],
    sunDir: [0.08, 0.28, -0.95],
    sunRadiance: [1.1, 2.4, 1.9],
    skyZenith: [0.04, 0.10, 0.12],
    skyHorizon: [0.10, 0.34, 0.32],
    skyGround: [0.05, 0.12, 0.13],
    roadAlbedo: [0.18, 0.22, 0.24],
    apronAlbedo: [0.14, 0.18, 0.20],
    outerRail: [0.45, 3.1, 2.3],
    innerRail: [3.2, 2.1, 0.42],
    resolveGLBMat: () => ({
      albedo: [0.26, 0.31, 0.34],
      emissive: [0, 0, 0],
      flags: GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED,
    }),
    addExtraEmitters(writer, tileZ) {
      // Midgar Expressway sodium highway lamps + Mako-teal sector lightboxes
      for (const side of [-1, 1]) {
        addBox(writer, side * 9.5, 7.6, tileZ, 1.6, 0.42, 1.8, {
          albedo: [0.45, 0.35, 0.2],
          emissive: [5.4, 2.95, 0.85],
          flags: GI_FLAG_DOUBLE_SIDED,
        });
        addBox(writer, side * 11.2, 2.6, tileZ - 4.0, 0.65, 1.8, 6.4, {
          albedo: [0.2, 0.42, 0.40],
          emissive: [0.40, 3.85, 3.05],
          flags: GI_FLAG_DOUBLE_SIDED,
        });
      }
    },
  },
  {
    id: 'city',
    glb: 'night-drive-city.glb',
    tileLen: 16,
    probeDims: [16, 8, 16],
    probeMin: [-12.0, 0.12, -8.0],
    probeMax: [12.0, 12.5, 8.0],
    // Low blazing LA golden-coral dusk sun slicing diagonally through Sixth Street Viaduct arches!
    sunDir: [0.34, 0.24, -0.91],
    sunRadiance: [8.2, 4.15, 2.35],
    skyZenith: [0.14, 0.05, 0.22],
    skyHorizon: [0.92, 0.34, 0.38],
    skyGround: [0.22, 0.10, 0.14],
    roadAlbedo: [0.19, 0.16, 0.22],
    apronAlbedo: [0.28, 0.20, 0.26],
    outerRail: [3.2, 1.75, 0.55],
    innerRail: [2.8, 1.95, 1.15],
    resolveGLBMat: (mesh) => {
      const mat = mesh.mat;
      const base = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.45, 0.36, 0.42, 1.0];
      const emF = mat?.emissiveFactor ?? [0, 0, 0];
      const emS = mat?.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1.0;
      const isEmissive = (emF[0] + emF[1] + emF[2]) > 0.35;
      const boost = isEmissive ? 3.2 : 0.4;
      let flags = GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED;
      if (mesh.matName === 'California_Palm_Fronds') {
        flags |= GI_FLAG_TRANSMISSIVE;
      }
      return {
        // Warm concrete bounces golden sodium + sunset coral across the highway & DeLorean!
        albedo: [
          Math.min(0.82, base[0] * 1.15),
          Math.min(0.76, base[1] * 1.12),
          Math.min(0.76, base[2] * 1.08),
        ],
        emissive: [emF[0] * emS * boost, emF[1] * emS * boost, emF[2] * emS * boost],
        flags,
      };
    },
    addExtraEmitters(writer, tileZ) {
      // Reinforce Sixth Street Viaduct Ribbon-of-Light arch uplights + sodium cobra vapor glow
      for (const side of [-1, 1]) {
        addBox(writer, side * 10.1, 4.6, tileZ, 0.55, 4.8, 2.2, {
          albedo: [0.55, 0.4, 0.32],
          emissive: [4.8, 2.05, 0.85],
          flags: GI_FLAG_DOUBLE_SIDED,
        });
        addBox(writer, side * 8.6, 8.8, tileZ + 3.5, 1.4, 0.35, 1.4, {
          albedo: [0.5, 0.42, 0.28],
          emissive: [5.6, 3.35, 1.15],
          flags: GI_FLAG_DOUBLE_SIDED,
        });
      }
    },
  },
  {
    id: 'windmill',
    glb: 'night-drive-windmill.glb',
    tileLen: 24,
    probeDims: [16, 8, 16],
    probeMin: [-12.0, 0.12, -12.0],
    probeMax: [12.0, 12.0, 12.0],
    // Fiery Mojave golden-hour sunset sun casting warm terracotta desert bounce
    sunDir: [-0.36, 0.20, -0.91],
    sunRadiance: [9.4, 4.85, 1.85],
    skyZenith: [0.16, 0.05, 0.09],
    skyHorizon: [1.05, 0.44, 0.16],
    skyGround: [0.46, 0.19, 0.09],
    roadAlbedo: [0.22, 0.17, 0.16],
    apronAlbedo: [0.56, 0.25, 0.14],
    outerRail: [3.2, 2.25, 0.62],
    innerRail: [3.0, 2.45, 1.45],
    resolveGLBMat: (mesh) => {
      // Skip rotating blades in static GI shadow occluder (dynamic blade shadow strobes run in GLSL volumetrics!)
      if (/Blade/i.test(mesh.nodeName)) return null;
      const mat = mesh.mat;
      const base = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.62, 0.32, 0.18, 1.0];
      const emF = mat?.emissiveFactor ?? [0, 0, 0];
      const emS = mat?.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1.0;
      const isStrongEm = (emF[0] + emF[1] + emF[2]) > 0.35;
      const boost = isStrongEm ? 2.6 : 0.2;
      return {
        albedo: [Math.min(0.88, base[0]), Math.min(0.84, base[1]), Math.min(0.80, base[2])],
        emissive: [emF[0] * emS * boost, emF[1] * emS * boost, emF[2] * emS * boost],
        flags: GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED,
      };
    },
    addExtraEmitters(writer, tileZ) {
      // Sun-baked Mojave terracotta canyon slopes flanking the pass to cast rich warm rock bounce onto the car
      addBox(writer, -18.5, 4.0, tileZ, 6.0, 8.5, 22.0, {
        albedo: [0.66, 0.28, 0.13],
        emissive: [0.22, 0.08, 0.02],
        flags: GI_FLAG_CAST_SHADOW,
      });
      addBox(writer, 18.5, 4.5, tileZ, 6.0, 9.5, 22.0, {
        albedo: [0.64, 0.26, 0.12],
        emissive: [0.28, 0.10, 0.03],
        flags: GI_FLAG_CAST_SHADOW,
      });
    },
  },
  {
    id: 'tunnel',
    glb: 'night-drive-tunnel.glb',
    tileLen: 12,
    probeDims: [16, 8, 16],
    probeMin: [-9.4, 0.12, -6.0],
    probeMax: [9.4, 8.4, 6.0],
    sunDir: [0.0, 0.96, -0.28],
    sunRadiance: [0.35, 1.45, 2.05],
    skyZenith: [0.02, 0.26, 0.44],
    skyHorizon: [0.03, 0.18, 0.34],
    skyGround: [0.02, 0.08, 0.14],
    roadAlbedo: [0.16, 0.22, 0.28],
    apronAlbedo: [0.14, 0.20, 0.26],
    outerRail: [0.35, 3.6, 4.8],
    innerRail: [3.8, 2.2, 0.38],
    resolveGLBMat: (mesh) => {
      if (mesh.nodeName.includes('TunnelFanRotor')) return null;
      if (mesh.nodeName.includes('TunnelArchLED') || mesh.matName === 'TunnelArchLED_Material') {
        return {
          albedo: [0.12, 0.45, 0.72],
          emissive: [0.45, 4.6, 6.2],
          flags: GI_FLAG_DOUBLE_SIDED,
        };
      }
      // Curved subsea concrete + brushed steel bore liner catches multi-bounce aqua & sodium light!
      return {
        albedo: [0.34, 0.42, 0.50],
        emissive: [0, 0, 0],
        flags: GI_FLAG_CAST_SHADOW | GI_FLAG_DOUBLE_SIDED,
      };
    },
    addExtraEmitters(writer, tileZ) {
      // Overhead ocean-caustic pressurized glass skylight strips radiating aqua bounce downward
      addBox(writer, 0.0, 8.25, tileZ, 6.2, 0.28, 8.5, {
        albedo: [0.15, 0.55, 0.75],
        emissive: [0.55, 4.2, 5.8],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
      // Alternating warm sodium-amber safety cove lamps along right/left curbsides for cinematic teal-orange GI contrast!
      addBox(writer, 8.65, 2.3, tileZ - 2.5, 0.42, 0.55, 4.8, {
        albedo: [0.55, 0.38, 0.18],
        emissive: [5.4, 2.75, 0.45],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
      addBox(writer, -8.65, 2.3, tileZ + 2.5, 0.42, 0.55, 4.8, {
        albedo: [0.18, 0.48, 0.65],
        emissive: [0.45, 3.9, 5.4],
        flags: GI_FLAG_DOUBLE_SIDED,
      });
    },
  },
];

// ============================================================================
// Build All 6 Periodic GIB1 Scene Binaries
// ============================================================================
for (const spec of WORLD_SPECS) {
  const glbPath = `${MODELS_DIR}/${spec.glb}`;
  const meshes = parseGLB(glbPath);

  const writer = new GISceneWriter({
    lmWidth: 256,
    lmHeight: 256,
    lmSamples: 96,
    maxBounces: 3,
    probeDims: spec.probeDims,
    probeSamples: 128,
    probeMin: spec.probeMin,
    probeMax: spec.probeMax,
    sunDir: spec.sunDir,
    sunRadiance: spec.sunRadiance,
    skyZenith: spec.skyZenith,
    skyHorizon: spec.skyHorizon,
    skyGround: spec.skyGround,
    sunAngularRadius: 0.035,
    initialCapacity: 65536,
  });

  // 1. Periodic highway asphalt deck (center tile receives UV2 lightmap!)
  addPeriodicRoadDeck(writer, spec.tileLen, spec.roadAlbedo, spec.apronAlbedo);

  // 2. Continuous glowing highway shoulder rails & lane guides
  addHighwayNeonStrips(writer, spec.tileLen, spec.outerRail, spec.innerRail);

  // 3. Tile 5 consecutive copies of the real repeating GLB segment along Z (-2L, -L, 0, +L, +2L)
  for (let k = -2; k <= 2; k++) {
    const zOff = k * spec.tileLen;
    const shiftM = mat4Translate(0, 0, zOff);
    for (const m of meshes) {
      const matOpts = spec.resolveGLBMat(m);
      if (!matOpts) continue;
      const tiledWorldM = mat4Multiply(shiftM, m.worldM);
      writer.addMesh(m.geometry, tiledWorldM, matOpts);
    }
    if (spec.addExtraEmitters) {
      spec.addExtraEmitters(writer, zOff);
    }
  }

  const bin = writer.toUint8Array();
  const outPath = `${TMP_DIR}/${spec.id}.bin`;
  writeFile(outPath, bin);
  print(`[bake-nightdrive] ${spec.id.padEnd(9)} | ${String(writer.triCount).padStart(6)} tris | ${(bin.length / 1024).toFixed(1)} KB -> ${outPath}`);
}
