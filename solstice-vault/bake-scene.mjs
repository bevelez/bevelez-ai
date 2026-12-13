// SOLSTICE VAULT & CAUSTIC SANCTUM — Headless C++20 Multi-Bounce GI Scene Exporter
// Runs natively in Apple JavaScriptCore:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m solstice-vault/bake-scene.mjs
//   ./tools/gi-baker/gi_baker /tmp/solstice_vault_scene.bin ./assets/solstice-vault --threads 10 --spp 128 --probe-spp 128 --bounces 3

import {
  buildSolsticeTempleGeometryData,
  LIGHTMAP_SIZE,
  PROBE_BOUNDS,
  BAKE_SUN_DIR
} from './geometry.js';

import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP
} from '../tools/gi-baker/scene_writer.js';

const OUT_SCENE_BIN = '/tmp/solstice_vault_scene.bin';

function addUpwardQuad(writer, x0, z0, x1, z1, y, albedo, emissive, flags = 0) {
  const n = [0, 1, 0];
  const z = [0, 0];
  // CCW when viewed from +Y -> normal +Y
  writer.addTriangle([x0, y, z0], [x0, y, z1], [x1, y, z1], n, n, n, z, z, z, albedo, emissive, flags);
  writer.addTriangle([x0, y, z0], [x1, y, z1], [x1, y, z0], n, n, n, z, z, z, albedo, emissive, flags);
}

function addUpwardDisc(writer, cx, cz, y, radius, segs, albedo, emissive, flags = 0) {
  const n = [0, 1, 0];
  const z = [0, 0];
  const center = [cx, y, cz];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const p0 = [cx + Math.cos(a0) * radius, y, cz - Math.sin(a0) * radius];
    const p1 = [cx + Math.cos(a1) * radius, y, cz - Math.sin(a1) * radius];
    writer.addTriangle(center, p0, p1, n, n, n, z, z, z, albedo, emissive, flags);
  }
}

function main() {
  const data = buildSolsticeTempleGeometryData();

  const writer = new GISceneWriter({
    lmWidth: LIGHTMAP_SIZE,
    lmHeight: LIGHTMAP_SIZE,
    lmSamples: 128,
    maxBounces: 3,
    probeDims: PROBE_BOUNDS.dims,
    probeSamples: 128,
    probeMin: PROBE_BOUNDS.min,
    probeMax: PROBE_BOUNDS.max,
    sunDir: BAKE_SUN_DIR,
    // Rich warm solstice golden sunlight streaming through the 5 skylight oculi & portals
    sunRadiance: [8.2, 5.8, 3.0],
    // Mediterranean azure zenith, warm golden horizon, subtle emerald water lower-hemisphere
    skyZenith: [0.24, 0.44, 0.82],
    skyHorizon: [1.35, 0.86, 0.46],
    skyGround: [0.12, 0.18, 0.16],
    sunAngularRadius: 0.026,
    initialCapacity: 112000
  });

  // 1. Export all static brutalist concrete, submerged floor & bronze trim triangles
  // Validate outward winding consistency on every triangle!
  let flippedCount = 0;
  const matConfigs = {
    concrete: {
      // Matte-first warm travertine architectural concrete diffuse reflectance (linear)
      albedo: [0.74, 0.61, 0.45],
      emissive: [0.0, 0.0, 0.0],
      flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP
    },
    floor: {
      // Wet mossy limestone submerged basin floor
      albedo: [0.22, 0.28, 0.25],
      emissive: [0.0, 0.0, 0.0],
      flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP
    },
    trim: {
      // Brushed architectural bronze (casts crisp louver shadows into GI; sampled via L1 SH probes at runtime)
      albedo: [0.72, 0.53, 0.27],
      emissive: [0.0, 0.0, 0.0],
      flags: GI_FLAG_CAST_SHADOW
    }
  };

  for (const [key, cfg] of Object.entries(matConfigs)) {
    const grp = data.groups[key];
    const pos = grp.positions;
    const nrm = grp.normals;
    const uv2 = grp.uv2s;
    const idx = grp.indices;

    for (let i = 0; i < idx.length; i += 3) {
      const i0 = idx[i];
      const i1 = idx[i + 1];
      const i2 = idx[i + 2];

      const v0 = [pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]];
      const v1 = [pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]];
      const v2 = [pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]];

      const n0 = [nrm[i0 * 3], nrm[i0 * 3 + 1], nrm[i0 * 3 + 2]];
      const n1 = [nrm[i1 * 3], nrm[i1 * 3 + 1], nrm[i1 * 3 + 2]];
      const n2 = [nrm[i2 * 3], nrm[i2 * 3 + 1], nrm[i2 * 3 + 2]];

      // Winding sanity check: verify geometric normal aligns with vertex normals
      const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
      const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
      const gx = e1y * e2z - e1z * e2y;
      const gy = e1z * e2x - e1x * e2z;
      const gz = e1x * e2y - e1y * e2x;
      const anX = n0[0] + n1[0] + n2[0];
      const anY = n0[1] + n1[1] + n2[1];
      const anZ = n0[2] + n1[2] + n2[2];
      if (gx * anX + gy * anY + gz * anZ < -1e-6) {
        flippedCount++;
      }

      writer.addTriangle(
        v0, v1, v2,
        n0, n1, n2,
        [uv2[i0 * 2], uv2[i0 * 2 + 1]],
        [uv2[i1 * 2], uv2[i1 * 2 + 1]],
        [uv2[i2 * 2], uv2[i2 * 2 + 1]],
        cfg.albedo,
        cfg.emissive,
        cfg.flags
      );
    }
  }

  // 2. Calm Architectural Mineral-Water Bounce Proxy at y = 0.0 (flags = 0: no shadow cast, no LM chart)
  // Restrained, physically plausible mineral-water upward bounce (warm travertine multi-bounce dominates!)
  // Broad surrounding mineral pool (dark deep mineral slate-emerald with gentle diffuse bounce)
  addUpwardQuad(
    writer, -82, -102, 82, 102, 0.0,
    [0.12, 0.17, 0.16],
    [0.002, 0.006, 0.006],
    0
  );

  // Sunlit central cathedral nave basin (restrained mineral-water upward radiosity)
  addUpwardQuad(
    writer, -11.0, -64, 11.0, 64, 0.012,
    [0.18, 0.26, 0.24],
    [0.010, 0.026, 0.024],
    0
  );

  // Subtle sunlit golden-mineral bounce patches strictly where skylight oculus sunbeams strike y = 0
  const sunShiftScale = 22.0 / Math.max(BAKE_SUN_DIR[1], 0.25);
  const shiftX = -BAKE_SUN_DIR[0] * sunShiftScale;
  const shiftZ = -BAKE_SUN_DIR[2] * sunShiftScale;

  for (const oc of data.oculusSpecs) {
    // Primary sunlit water bounce footprint beneath each oculus sunbeam
    addUpwardDisc(
      writer,
      oc.x + shiftX * 0.42,
      oc.z + shiftZ * 0.42,
      0.022,
      oc.radius * 1.18,
      20,
      [0.36, 0.44, 0.34],
      [0.055, 0.088, 0.068],
      0
    );
    // Secondary soft skylight ambient reflection patch directly beneath the circular oculus
    addUpwardDisc(
      writer,
      oc.x,
      oc.z,
      0.018,
      oc.radius * 0.95,
      16,
      [0.20, 0.30, 0.28],
      [0.018, 0.042, 0.040],
      0
    );
  }

  const bytes = writer.toUint8Array();

  if (typeof writeFile === 'function') {
    writeFile(OUT_SCENE_BIN, bytes);
  } else {
    throw new Error('Expected Apple JSC writeFile() builtin');
  }

  const summary = JSON.stringify({
    sceneBin: OUT_SCENE_BIN,
    bytes: bytes.byteLength,
    triCount: writer.triCount,
    flippedWindingTris: flippedCount,
    lmRes: `${LIGHTMAP_SIZE}x${LIGHTMAP_SIZE}`,
    probeDims: PROBE_BOUNDS.dims,
    atlasCharts: data.atlasStats.chartCount,
    texelsPerMeter: data.atlasStats.texelsPerMeter,
    fillPct: Number((data.atlasStats.fillRatio * 100).toFixed(1))
  }, null, 2);

  if (typeof print === 'function') print(summary);
  else console.log(summary);
}

main();
