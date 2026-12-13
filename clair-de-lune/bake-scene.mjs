// CLAIR DE LUNE — Cassette No. 01
// Offline C++20 Multi-Bounce Moonlight + Candle-Desk GI Scene Exporter (Apple JSC `-m`)
//
// Usage:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m clair-de-lune/bake-scene.mjs
//   ./tools/gi-baker/gi_baker /tmp/clair_de_lune_scene.bin ./assets/clair-de-lune --threads 10 --spp 128 --probe-spp 128 --bounces 3

import {
  buildConservatoryGeometryData,
  CONSERVATORY_CONFIG
} from './conservatory.js';
import { GISceneWriter } from '../tools/gi-baker/scene_writer.js';

const OUT_BIN = '/tmp/clair_de_lune_scene.bin';

const sceneData = buildConservatoryGeometryData();
const cfg = CONSERVATORY_CONFIG;

const writer = new GISceneWriter({
  lmWidth: 1024,
  lmHeight: 1024,
  lmSamples: 128,
  maxBounces: 3,
  probeDims: cfg.probeDims, // [16, 10, 16]
  probeSamples: 128,
  probeMin: cfg.probeMin,
  probeMax: cfg.probeMax,
  sunDir: cfg.moonDir,
  sunRadiance: cfg.moonRadiance,
  skyZenith: cfg.skyZenith,
  skyHorizon: cfg.skyHorizon,
  skyGround: cfg.skyGround,
  sunAngularRadius: cfg.moonAngularRadius,
  initialCapacity: 12000
});

for (const grp of Object.values(sceneData.groups)) {
  const pos = grp.positions;
  const norm = grp.normals;
  const uv2 = grp.uv2s;
  const idx = grp.indices;
  const albedo = grp.albedo;
  const emissive = grp.emissive;
  const flags = grp.flags;

  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2];
    writer.addTriangle(
      [pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]],
      [pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]],
      [pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]],
      [norm[i0 * 3], norm[i0 * 3 + 1], norm[i0 * 3 + 2]],
      [norm[i1 * 3], norm[i1 * 3 + 1], norm[i1 * 3 + 2]],
      [norm[i2 * 3], norm[i2 * 3 + 1], norm[i2 * 3 + 2]],
      [uv2[i0 * 2], uv2[i0 * 2 + 1]],
      [uv2[i1 * 2], uv2[i1 * 2 + 1]],
      [uv2[i2 * 2], uv2[i2 * 2 + 1]],
      albedo,
      emissive,
      flags
    );
  }
}

const bytes = writer.toUint8Array();

if (typeof writeFile === 'function') {
  writeFile(OUT_BIN, bytes);
  print(
    `[CLAIR DE LUNE bake-scene] Wrote ${OUT_BIN} (${(bytes.length / 1024).toFixed(1)} KB, ` +
    `${writer.triCount} tris, ${sceneData.atlasStats.chartCount} UV2 charts @ ` +
    `${sceneData.atlasStats.texelsPerMeter} tex/m, fill ${(sceneData.atlasStats.fillRatio * 100).toFixed(1)}%)`
  );
} else {
  throw new Error('Expected Apple JSC writeFile() builtin');
}
