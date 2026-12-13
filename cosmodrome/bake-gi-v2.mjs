// cosmodrome/bake-gi-v2.mjs — Headless C++20 GI v2 Scene & Per-Vertex Contact AO Exporter
// Runs natively in Apple JavaScriptCore (`jsc -m cosmodrome/bake-gi-v2.mjs`).
// Exports:
//   1. /tmp/cosmodrome_v2_scene.bin         (GIB1 binary: watertight brutalist hangar + ALL Blender .glb BVH casters)
//   2. /tmp/cosmodrome_v2_contact_verts.bin (u32 count + f32[6] world pos/nrm for ALL placed Blender .glb props)
//   3. assets/cosmodrome-v2/gi/contact_manifest.json (exact per-instance offset/count map for 1:1 runtime aContactAO binding)

import { generateCosmodromeArchitectureData } from './architecture-core.js';
import { COSMODROME_LAYOUT, SUN_DIR, buildHeroPlacements } from './layout.js';
import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
} from '../tools/gi-baker/scene_writer_v2.js';

const REPO_ROOT = '/Users/brandonvelez/Documents/GitHub/bevelez-ai';
const COSMO_MODELS_DIR = `${REPO_ROOT}/assets/cosmodrome-v2/models`;
const TEMPLE_MODELS_DIR = `${REPO_ROOT}/assets/temple-v2/models`;
const OUT_SCENE_BIN = '/tmp/cosmodrome_v2_scene.bin';
const OUT_CONTACT_BIN = '/tmp/cosmodrome_v2_contact_verts.bin';
const OUT_MANIFEST_JSON = `${REPO_ROOT}/assets/cosmodrome-v2/gi/contact_manifest.json`;

// Column-major 4x4 TRS matrix matching Three.js Object3D default Euler order 'XYZ'
function composeMatrixXYZ(pos, rot, scale) {
  const [tx, ty, tz] = pos;
  const [rx, ry, rz] = rot;
  const [sx, sy, sz] = scale;

  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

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

function normalMatrixFromMat4(m) {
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
  const inv = Math.abs(det) > 1e-12 ? 1.0 / det : 1.0;
  return [
    c00 * inv, c01 * inv, c02 * inv,
    c10 * inv, c11 * inv, c12 * inv,
    c20 * inv, c21 * inv, c22 * inv,
  ];
}

// Pure-JS uncompressed binary glTF 2.0 (.glb) parser for Apple JSC
const glbCache = new Map();
function loadGLBPrimitives(baseDir, filename) {
  const cacheKey = `${baseDir}/${filename}`;
  if (glbCache.has(cacheKey)) return glbCache.get(cacheKey);
  const dir = baseDir === 'temple' ? TEMPLE_MODELS_DIR : COSMO_MODELS_DIR;
  const fullPath = `${dir}/${filename}`;
  const raw = readFile(fullPath, 'binary');
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);

  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546C67) {
    throw new Error(`[bake-gi-v2] Invalid GLB magic in ${fullPath}`);
  }
  const jsonLen = dv.getUint32(12, true);
  let jsonStr = '';
  for (let i = 0; i < jsonLen; i++) {
    jsonStr += String.fromCharCode(raw[20 + i]);
  }
  const gltf = JSON.parse(jsonStr);
  const binChunkOff = 20 + jsonLen;
  const binDataOff = binChunkOff + 8;

  const readAccessor = (accIdx) => {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const byteOff = binDataOff + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type] ?? 1;
    const total = acc.count * comps;
    if (acc.componentType === 5126) {
      const out = new Float32Array(total);
      for (let i = 0; i < total; i++) out[i] = dv.getFloat32(byteOff + i * 4, true);
      return out;
    }
    if (acc.componentType === 5123) {
      const out = new Uint32Array(total);
      for (let i = 0; i < total; i++) out[i] = dv.getUint16(byteOff + i * 2, true);
      return out;
    }
    if (acc.componentType === 5125) {
      const out = new Uint32Array(total);
      for (let i = 0; i < total; i++) out[i] = dv.getUint32(byteOff + i * 4, true);
      return out;
    }
    throw new Error(`[bake-gi-v2] Unsupported componentType ${acc.componentType} in ${filename}`);
  };

  const prims = [];
  const mats = gltf.materials ?? [];
  const meshes = gltf.meshes ?? [];
  let primCounter = 0;
  for (let mi = 0; mi < meshes.length; mi++) {
    const m = meshes[mi];
    for (let pi = 0; pi < (m.primitives?.length ?? 0); pi++) {
      const pr = m.primitives[pi];
      const positions = readAccessor(pr.attributes.POSITION);
      const normals = pr.attributes.NORMAL !== undefined ? readAccessor(pr.attributes.NORMAL) : null;
      const indices = pr.indices !== undefined ? readAccessor(pr.indices) : null;
      const matName = pr.material !== undefined ? (mats[pr.material]?.name ?? `mat_${pr.material}`) : 'default';
      prims.push({
        primIndex: primCounter++,
        matName,
        positions,
        normals,
        indices,
        vertCount: Math.floor(positions.length / 3),
      });
    }
  }

  glbCache.set(cacheKey, prims);
  return prims;
}

// Per-material GI albedo table for Blender props so booster white/orange & crane orange bounce authentically!
const GLB_MATERIAL_ALBEDOS = {
  booster_white_paint: [0.80, 0.78, 0.74],
  booster_orange_band: [0.84, 0.30, 0.08],
  booster_dark_steel:  [0.22, 0.24, 0.26],
  engine_bell_titanium:[0.44, 0.46, 0.50],
  cryo_pipe_metal:     [0.58, 0.60, 0.62],
  crane_orange:        [0.86, 0.34, 0.09],
  crane_dark_steel:    [0.24, 0.25, 0.27],
  crane_cable:         [0.34, 0.35, 0.37],
  lift_yellow_orange:  [0.82, 0.52, 0.10],
  lift_steel:          [0.34, 0.36, 0.38],
  lift_rubber:         [0.10, 0.10, 0.11],
  tank_painted:        [0.64, 0.68, 0.64],
  pipe_steel:          [0.48, 0.50, 0.52],
  valve_red:           [0.68, 0.14, 0.11],
  truss_steel:         [0.32, 0.33, 0.35],
  rust_accent:         [0.48, 0.23, 0.12],
  lamp_glow:           [0.95, 0.85, 0.65],
  drum_rust:           [0.44, 0.24, 0.15],
  cable_black:         [0.10, 0.11, 0.12],
  crate_olive:         [0.28, 0.32, 0.22],
  wood_spool:          [0.50, 0.40, 0.28],
};

function main() {
  const L = COSMODROME_LAYOUT;
  const archData = generateCosmodromeArchitectureData();

  // High dynamic range Kazakhstan steppe afternoon lighting:
  // Deep cool cobalt-slate sky pouring through the skylight into shadowed bays vs
  // blazing warm golden sunbeams bouncing off the sunlit concrete floor, white booster & safety-orange crane!
  const writer = new GISceneWriter({
    lmWidth: L.lightmapSize,
    lmHeight: L.lightmapSize,
    lmSamples: 256,
    maxBounces: 5,
    probeDims: L.probeBounds.dims,
    probeSamples: 128,
    probeMin: L.probeBounds.min,
    probeMax: L.probeBounds.max,
    sunDir: SUN_DIR,
    sunRadiance: [12.4, 9.1, 5.4],
    skyZenith: [0.15, 0.32, 0.72],
    skyHorizon: [0.88, 0.68, 0.40],
    skyGround: [0.06, 0.055, 0.05],
    sunAngularRadius: 0.024,
    initialCapacity: 262144,
  });

  // 1. Add ALL procedural watertight brutalist hangar architecture + exterior shadow occlusion shell
  let archTris = 0;
  for (const m of archData.allMeshes) {
    archTris += writer.addMesh(m, null, {
      albedo: m.albedo,
      emissive: m.emissive,
      flags: m.flags,
    });
  }

  // 2. Add ALL Blender .glb Hero Placements into BVH (shadow + colored multi-bounce!) AND Contact AO list!
  const placements = buildHeroPlacements();
  let glbBvhTris = 0;
  let totalContactVerts = 0;
  const contactEntries = [];
  const manifest = {};

  for (const p of placements) {
    if (!p.castInGI && !p.bakeContactAO) continue;
    const prims = loadGLBPrimitives(p.baseDir, p.model);
    const mat4 = composeMatrixXYZ(p.position, p.rotation, p.scale);

    if (p.castInGI) {
      for (const pr of prims) {
        const matAlbedo = GLB_MATERIAL_ALBEDOS[pr.matName] ?? p.albedo;
        const matEmissive = pr.matName === 'lamp_glow' ? [2.2, 1.35, 0.55] : p.emissive;
        glbBvhTris += writer.addMesh(
          { positions: pr.positions, normals: pr.normals, indices: pr.indices },
          mat4,
          {
            albedo: matAlbedo,
            emissive: matEmissive,
            flags: GI_FLAG_CAST_SHADOW,
          }
        );
      }
    }

    if (p.bakeContactAO) {
      const mList = [];
      for (const pr of prims) {
        const offset = totalContactVerts;
        const count = pr.vertCount;
        mList.push({ primIndex: pr.primIndex, matName: pr.matName, offset, count });
        contactEntries.push({ pr, mat4 });
        totalContactVerts += count;
      }
      manifest[p.key] = mList;
    }
  }

  // Pack /tmp/cosmodrome_v2_contact_verts.bin (u32 count + f32[6] world pos/normal per vertex)
  const contactBuf = new ArrayBuffer(4 + totalContactVerts * 24);
  const cdv = new DataView(contactBuf);
  cdv.setUint32(0, totalContactVerts, true);

  let writeOff = 4;
  for (const { pr, mat4 } of contactEntries) {
    const pos = pr.positions;
    const nrm = pr.normals;
    const nm = normalMatrixFromMat4(mat4);
    const vc = pr.vertCount;
    for (let v = 0; v < vc; v++) {
      const o = v * 3;
      const lx = pos[o], ly = pos[o + 1], lz = pos[o + 2];
      const wx = mat4[0] * lx + mat4[4] * ly + mat4[8]  * lz + mat4[12];
      const wy = mat4[1] * lx + mat4[5] * ly + mat4[9]  * lz + mat4[13];
      const wz = mat4[2] * lx + mat4[6] * ly + mat4[10] * lz + mat4[14];

      let nx = nrm ? nrm[o] : 0;
      let ny = nrm ? nrm[o + 1] : 1;
      let nz = nrm ? nrm[o + 2] : 0;
      const rx = nm[0] * nx + nm[1] * ny + nm[2] * nz;
      const ry = nm[3] * nx + nm[4] * ny + nm[5] * nz;
      const rz = nm[6] * nx + nm[7] * ny + nm[8] * nz;
      const rl = Math.hypot(rx, ry, rz);
      if (rl > 1e-8) { nx = rx / rl; ny = ry / rl; nz = rz / rl; }
      else { nx = 0; ny = 1; nz = 0; }

      cdv.setFloat32(writeOff +  0, wx, true);
      cdv.setFloat32(writeOff +  4, wy, true);
      cdv.setFloat32(writeOff +  8, wz, true);
      cdv.setFloat32(writeOff + 12, nx, true);
      cdv.setFloat32(writeOff + 16, ny, true);
      cdv.setFloat32(writeOff + 20, nz, true);
      writeOff += 24;
    }
  }

  const sceneBytes = writer.toUint8Array();
  writeFile(OUT_SCENE_BIN, sceneBytes);
  writeFile(OUT_CONTACT_BIN, new Uint8Array(contactBuf));

  const manifestJson = JSON.stringify({
    version: 2,
    totalVerts: totalContactVerts,
    instances: manifest,
  });
  writeFile(OUT_MANIFEST_JSON, manifestJson);

  print(JSON.stringify({
    sceneBin: OUT_SCENE_BIN,
    sceneBytes: sceneBytes.byteLength,
    archTris,
    glbBvhTris,
    totalTris: writer.triCount,
    contactVertsBin: OUT_CONTACT_BIN,
    totalContactVerts,
    contactInstances: Object.keys(manifest).length,
    lmRes: `${L.lightmapSize}x${L.lightmapSize}`,
    probeDims: L.probeBounds.dims,
    atlasUtilizationPct: Number((archData.atlasStats.utilization * 100).toFixed(1)),
    texelsPerMeter: Number(archData.atlasStats.texelsPerMeter.toFixed(2)),
    chartCount: archData.atlasStats.chartCount,
  }, null, 2));
}

main();
