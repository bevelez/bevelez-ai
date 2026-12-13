// KOMOREBI v2 — Offline C++20 GI v2 Scene & Per-Vertex Contact AO Exporter (Apple JSC `-m`)
//
// Usage:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m komorebi/bake-gi-v2.mjs
//   ./tools/gi-baker/gi_baker_v2 /tmp/komorebi_v2_scene.bin ./assets/komorebi-v2/gi \
//     --contact-in /tmp/komorebi_v2_contact.bin --threads 10 --spp 256 --probe-spp 128 --bounces 5 --contact-spp 80

import {
  GISceneWriter,
  writeContactVerts,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
} from '../tools/gi-baker/scene_writer_v2.js';
import { SUN_CONFIG, GLB_PLACEMENTS, GLB_GI_MATERIALS } from './config.js';
import { buildKomorebiArchitecture } from './architecture.js';
import { parseGLB, composeMatrix4 } from './glb-reader.js';

const OUT_SCENE_BIN   = '/tmp/komorebi_v2_scene.bin';
const OUT_CONTACT_BIN = '/tmp/komorebi_v2_contact.bin';
const OUT_MANIFEST    = './assets/komorebi-v2/gi/contact_manifest.json';

if (typeof readFile !== 'function' || typeof writeFile !== 'function') {
  throw new Error('[KOMOREBI bake-gi-v2] Expected Apple JSC readFile() & writeFile() builtins.');
}

// 1. Build deterministic Kyoto Bathhouse & Courtyard architecture + 2048x2048 UV2 atlas
const arch = buildKomorebiArchitecture();

const writer = new GISceneWriter({
  lmWidth: SUN_CONFIG.lmWidth,
  lmHeight: SUN_CONFIG.lmHeight,
  lmSamples: SUN_CONFIG.lmSamples,
  maxBounces: SUN_CONFIG.maxBounces,
  probeDims: SUN_CONFIG.probeDims,
  probeSamples: SUN_CONFIG.probeSamples,
  probeMin: SUN_CONFIG.probeMin,
  probeMax: SUN_CONFIG.probeMax,
  sunDir: SUN_CONFIG.sunDir,
  sunRadiance: SUN_CONFIG.sunRadiance,
  skyZenith: SUN_CONFIG.skyZenith,
  skyHorizon: SUN_CONFIG.skyHorizon,
  skyGround: SUN_CONFIG.skyGround,
  sunAngularRadius: SUN_CONFIG.sunAngularRadius,
  initialCapacity: 262144,
});

// Export static UV2-packed architectural meshes (receive 2048x2048 dual-layer GI lightmaps!)
let archTris = 0;
for (const mesh of arch.lightmapMeshes) {
  archTris += writer.addMesh(mesh, null, {
    albedo: mesh.albedo,
    emissive: mesh.emissive,
    flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP,
  });
}

// Track all meshes whose vertices get baked into contact_ao.bin.gz (mossy boulders + all static GLBs!)
const contactMeshes = [];

// Export volume-lit mossy shoreline boulders (cast shadows/bounce + get baked per-vertex Contact AO!)
for (const mesh of arch.volumeStaticMeshes) {
  archTris += writer.addMesh(mesh, null, {
    albedo: mesh.albedo,
    emissive: mesh.emissive,
    flags: GI_FLAG_CAST_SHADOW,
  });
  contactMeshes.push({
    name: mesh.name,
    positions: mesh.positions,
    normals: mesh.normals,
    matrixWorld: null,
  });
}

// 2. Load each unique Blender .glb once from assets/komorebi-v2/models/
const glbCache = new Map();
function getModelPrims(modelName) {
  if (!glbCache.has(modelName)) {
    const path = `./assets/komorebi-v2/models/${modelName}.glb`;
    const raw = readFile(path, 'binary');
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    glbCache.set(modelName, parseGLB(bytes));
  }
  return glbCache.get(modelName);
}

// Export EVERY placed Blender hero prop into the C++ GI BVH + per-vertex Contact AO stream!
let propTris = 0;
for (const placement of GLB_PLACEMENTS) {
  const prims = getModelPrims(placement.model);
  const mat4 = composeMatrix4(placement.pos, placement.rot, placement.scale);

  for (const pr of prims) {
    const matDef = GLB_GI_MATERIALS[pr.materialName] ?? {
      albedo: [0.45, 0.45, 0.45],
      emissive: [0, 0, 0],
      transmissive: false,
      doubleSided: false,
    };
    let flags = GI_FLAG_CAST_SHADOW;
    if (matDef.doubleSided) flags |= GI_FLAG_DOUBLE_SIDED;
    if (matDef.transmissive) flags |= GI_FLAG_TRANSMISSIVE;

    propTris += writer.addMesh(
      {
        positions: pr.positions,
        normals: pr.normals,
        indices: pr.indices,
      },
      mat4,
      {
        albedo: matDef.albedo,
        emissive: matDef.emissive,
        flags,
      }
    );

    // Register every primitive for per-vertex Contact AO baking!
    contactMeshes.push({
      name: `${placement.id}::${pr.meshName}`,
      positions: pr.positions,
      normals: pr.normals,
      matrixWorld: mat4,
    });
  }
}

// 3. Write scene binary, contact vertex binary, and contact manifest JSON
const sceneRes = writer.writeToFile(OUT_SCENE_BIN);
const contactRes = writeContactVerts(OUT_CONTACT_BIN, contactMeshes);

const manifest = {
  totalVertices: contactRes.count,
  entries: contactRes.ranges.map((r) => ({
    key: r.name,
    offset: r.offset,
    count: r.count,
  })),
};
writeFile(OUT_MANIFEST, JSON.stringify(manifest));

print(
  `[KOMOREBI bake-gi-v2] Export complete:\n` +
  `  Scene BIN   : ${OUT_SCENE_BIN} (${(sceneRes.byteLength / 1024 / 1024).toFixed(2)} MB, ` +
  `${writer.triCount.toLocaleString()} tris = ${archTris.toLocaleString()} arch + ${propTris.toLocaleString()} Blender GLBs)\n` +
  `  UV2 Atlas   : ${arch.atlasStats.atlasSize}x${arch.atlasStats.atlasSize}, ` +
  `${arch.atlasStats.chartCount} charts @ ${arch.atlasStats.texelsPerMeter.toFixed(1)} tex/m, ` +
  `utilization ${(arch.atlasStats.utilization * 100).toFixed(1)}%, area ${arch.atlasStats.totalAreaM2.toFixed(1)} m^2\n` +
  `  Contact Verts: ${OUT_CONTACT_BIN} (${contactRes.count.toLocaleString()} verts across ${contactRes.ranges.length} meshes)`
);
