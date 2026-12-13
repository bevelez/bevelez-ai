// BLACK ASPHALT: WRECKAGE — Offline C++20 Multi-Bounce GI Scene Exporter (Zero-Dep ESM for Apple JSC `-m`)
// Exports the EXACT static brutalist viaduct concrete megastructure, non-overlapping 1024^2 UV2 lightmap
// charts, flooded tarmac floor deck, steel fixtures, and emissive overhead sodium-vapor floodlight strips
// into a GIB1 binary scene for `tools/gi-baker/gi_baker`.
//
// Usage:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m black-asphalt/bake-scene.mjs
//   ./tools/gi-baker/gi_baker /tmp/black_asphalt_scene.bin ./assets/black-asphalt --threads 10 --spp 128 --probe-spp 128 --bounces 3 --preview-ppm

import {
  buildViaductStaticData,
  GI_BAKE_CONFIG
} from './viaduct-geo.js';
import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED
} from '../tools/gi-baker/scene_writer.js';

const OUT_BIN = (typeof arguments !== 'undefined' && arguments[0])
  ? arguments[0]
  : '/tmp/black_asphalt_scene.bin';

const staticData = buildViaductStaticData();

const writer = new GISceneWriter({
  lmWidth: GI_BAKE_CONFIG.lmWidth,
  lmHeight: GI_BAKE_CONFIG.lmHeight,
  lmSamples: GI_BAKE_CONFIG.lmSamples,
  maxBounces: GI_BAKE_CONFIG.maxBounces,
  probeDims: GI_BAKE_CONFIG.probeDims,
  probeSamples: GI_BAKE_CONFIG.probeSamples,
  probeMin: GI_BAKE_CONFIG.probeMin,
  probeMax: GI_BAKE_CONFIG.probeMax,
  sunDir: GI_BAKE_CONFIG.sunDir,
  sunRadiance: GI_BAKE_CONFIG.sunRadiance,
  skyZenith: GI_BAKE_CONFIG.skyZenith,
  skyHorizon: GI_BAKE_CONFIG.skyHorizon,
  skyGround: GI_BAKE_CONFIG.skyGround,
  sunAngularRadius: GI_BAKE_CONFIG.sunAngularRadius,
  initialCapacity: 32768
});

// 1. Static Brutalist Concrete Megastructure (Blast Walls, Parapets, Buttresses, Overpass Arches, Ribs, Coffer Baffles)
// Physically calibrated weathered board-formed concrete linear diffuse reflectance (~0.42..0.46) for strong 3-bounce sodium/twilight carry
{
  const { positions, normals, uv2s, indices } = staticData.concrete;
  const concreteAlbedo = [0.46, 0.45, 0.44];
  const flags = GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP;

  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
    const v0 = [positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]];
    const v1 = [positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]];
    const v2 = [positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]];

    const n0 = [normals[i0 * 3], normals[i0 * 3 + 1], normals[i0 * 3 + 2]];
    const n1 = [normals[i1 * 3], normals[i1 * 3 + 1], normals[i1 * 3 + 2]];
    const n2 = [normals[i2 * 3], normals[i2 * 3 + 1], normals[i2 * 3 + 2]];

    const u0 = [uv2s[i0 * 2], uv2s[i0 * 2 + 1]];
    const u1 = [uv2s[i1 * 2], uv2s[i1 * 2 + 1]];
    const u2 = [uv2s[i2 * 2], uv2s[i2 * 2 + 1]];

    writer.addTriangle(v0, v1, v2, n0, n1, n2, u0, u1, u2, concreteAlbedo, [0, 0, 0], flags);
  }
}

// 2. Flooded Oil-Tarmac Viaduct Floor Deck (Dedicated 320x320 UV2 Chart!)
// Moderate wet-asphalt diffuse bounce albedo [0.24, 0.25, 0.27] bounces warm sodium light back up onto arch undersides & vehicle undercarriages!
{
  const r = staticData.asphaltUv2Rect;
  const mn = r.minXZ;
  const mx = r.maxXZ;
  const up = [0, 1, 0];
  const floorAlbedo = [0.24, 0.25, 0.27];
  const flags = GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP;

  // Subdivide into 4x4 grid for tight BVH culling
  const SUB = 4;
  for (let iz = 0; iz < SUB; iz++) {
    const fz0 = iz / SUB, fz1 = (iz + 1) / SUB;
    const z0 = mn + (mx - mn) * fz0;
    const z1 = mn + (mx - mn) * fz1;
    const v0 = r.v0 + (r.v1 - r.v0) * fz0;
    const v1 = r.v0 + (r.v1 - r.v0) * fz1;
    for (let ix = 0; ix < SUB; ix++) {
      const fx0 = ix / SUB, fx1 = (ix + 1) / SUB;
      const x0 = mn + (mx - mn) * fx0;
      const x1 = mn + (mx - mn) * fx1;
      const u0 = r.u0 + (r.u1 - r.u0) * fx0;
      const u1 = r.u0 + (r.u1 - r.u0) * fx1;

      // CCW upward (+Y normal): (x0,z0) -> (x0,z1) -> (x1,z1) and (x0,z0) -> (x1,z1) -> (x1,z0)
      writer.addTriangle(
        [x0, 0, z0], [x0, 0, z1], [x1, 0, z1],
        up, up, up,
        [u0, v0], [u0, v1], [u1, v1],
        floorAlbedo, [0, 0, 0], flags
      );
      writer.addTriangle(
        [x0, 0, z0], [x1, 0, z1], [x1, 0, z0],
        up, up, up,
        [u0, v0], [u1, v1], [u1, v0],
        floorAlbedo, [0, 0, 0], flags
      );
    }
  }
}

// 3. Static Steel Utility Conduits, Culvert Grates & Lamp Housings (Shadow Casters + Bounce Occluders)
{
  const { positions, normals, indices } = staticData.steel;
  const steelAlbedo = [0.16, 0.18, 0.21];
  const flags = GI_FLAG_CAST_SHADOW;
  const zUv = [0, 0];

  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
    writer.addTriangle(
      [positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]],
      [positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]],
      [positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]],
      [normals[i0 * 3], normals[i0 * 3 + 1], normals[i0 * 3 + 2]],
      [normals[i1 * 3], normals[i1 * 3 + 1], normals[i1 * 3 + 2]],
      [normals[i2 * 3], normals[i2 * 3 + 1], normals[i2 * 3 + 2]],
      zUv, zUv, zUv,
      steelAlbedo, [0, 0, 0], flags
    );
  }
}

// 4. Emissive Overhead Sodium-Vapor Floodlight Strips, Arch Light Troughs & Mid-Wall Culvert Beacons
// Non-shadow-casting emissive area light panels so warm golden-amber sodium GI floods every arch, wall & 3D probe!
{
  const flags = GI_FLAG_DOUBLE_SIDED;
  const zUv = [0, 0];
  for (const em of staticData.bakeEmitters) {
    writer.addTriangle(
      em.v0, em.v1, em.v2,
      em.n, em.n, em.n,
      zUv, zUv, zUv,
      [0.12, 0.08, 0.04],
      em.emissive,
      flags
    );
  }
}

const bytes = writer.toUint8Array();
const stats = staticData.concrete.stats;

if (typeof writeFile === 'function') {
  writeFile(OUT_BIN, bytes);
  print(
    `[BLACK ASPHALT GI Export] Wrote ${OUT_BIN}: ${writer.triCount} tris (${(bytes.byteLength / 1024).toFixed(1)} KB), ` +
    `${stats.chartCount} UV2 charts (${(stats.utilization * 100).toFixed(1)}% util, ${stats.texelsPerMeter.toFixed(2)} tex/m), ` +
    `asphalt UV2=[${staticData.asphaltUv2Rect.u0.toFixed(3)}..${staticData.asphaltUv2Rect.u1.toFixed(3)}, ` +
    `${staticData.asphaltUv2Rect.v0.toFixed(3)}..${staticData.asphaltUv2Rect.v1.toFixed(3)}]`
  );
} else {
  throw new Error('Expected Apple JSC writeFile() builtin');
}
