// test_harness.mjs — End-to-end validation of scene_writer.js -> gi_baker -> gzip outputs
// Run with Apple JavaScriptCore:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m test_harness.mjs

import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_DOUBLE_SIDED,
  GI_FLAG_TRANSMISSIVE,
  SCENE_HEADER_BYTES,
  TRI_RECORD_BYTES,
} from './scene_writer.js';

function makeQuadGeom(w, h, u0, v0, u1, v1) {
  const hw = w * 0.5, hh = h * 0.5;
  return {
    attributes: {
      position: {
        array: new Float32Array([
          -hw, -hh, 0,
           hw, -hh, 0,
           hw,  hh, 0,
          -hw,  hh, 0,
        ]),
      },
      normal: {
        array: new Float32Array([
          0, 0, 1,
          0, 0, 1,
          0, 0, 1,
          0, 0, 1,
        ]),
      },
      uv2: {
        array: new Float32Array([
          u0, v0,
          u1, v0,
          u1, v1,
          u0, v1,
        ]),
      },
    },
    index: { array: new Uint16Array([0, 1, 2, 0, 2, 3]) },
  };
}

const writer = new GISceneWriter({
  lmWidth: 128,
  lmHeight: 128,
  lmSamples: 32,
  maxBounces: 3,
  probeDims: [6, 4, 6],
  probeSamples: 32,
  probeMin: [-2, 0.1, -2],
  probeMax: [2, 3.0, 2],
  sunDir: [0.6, 0.65, 0.45],
  sunRadiance: [6.0, 5.2, 4.0],
  skyZenith: [0.2, 0.4, 0.8],
  skyHorizon: [0.6, 0.65, 0.7],
  skyGround: [0.1, 0.1, 0.1],
  sunAngularRadius: 0.025,
});

// 1. Floor quad (rotated -90 deg around X -> normal +Y), UV2 [0.05..0.45, 0.05..0.45]
const rotFloor = new Float32Array([
  1, 0,  0, 0,
  0, 0, -1, 0,
  0, 1,  0, 0,
  0, 0,  0, 1,
]);
writer.addMesh(makeQuadGeom(4, 4, 0.05, 0.05, 0.45, 0.45), rotFloor, {
  albedo: [0.75, 0.75, 0.75],
  flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP,
});

// 2. Vermilion sunlit wall at x = -2 facing +X (rotated +90 deg around Y)
const rotRedWall = new Float32Array([
  0, 0, -1, 0,
  0, 1,  0, 0,
  1, 0,  0, 0,
 -2, 1.5, 0, 1,
]);
writer.addMesh(makeQuadGeom(4, 3, 0.55, 0.05, 0.95, 0.45), rotRedWall, {
  albedo: [0.80, 0.10, 0.06],
  flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP,
});

// 3. Negative-scale mirrored roof quad at y = 3 facing -Y (tests winding/normal flip!)
const mirroredCeiling = new Float32Array([
 -1, 0, 0, 0,
  0, 0, 1, 0,
  0, 1, 0, 0,
  0, 3, 0, 1,
]);
writer.addMesh(makeQuadGeom(4, 4, 0.05, 0.55, 0.45, 0.95), mirroredCeiling, {
  albedo: [0.75, 0.75, 0.75],
  flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP,
});

// 4. Transmissive autumn leaf / stained-glass canopy panel catching sun at x = 1.2
const leafPanel = new Float32Array([
  0, 0, -1, 0,
  0, 1,  0, 0,
  1, 0,  0, 0,
  1.2, 1.8, 0, 1,
]);
writer.addMesh(makeQuadGeom(2.2, 2.0, 0.55, 0.55, 0.95, 0.95), leafPanel, {
  albedo: [0.85, 0.55, 0.10],
  flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP | GI_FLAG_DOUBLE_SIDED | GI_FLAG_TRANSMISSIVE,
});

const bin = writer.toUint8Array();
const expectedLen = SCENE_HEADER_BYTES + writer.triCount * TRI_RECORD_BYTES;
if (bin.length !== expectedLen) {
  throw new Error(`Size mismatch: ${bin.length} !== ${expectedLen}`);
}
if (writer.triCount !== 8) {
  throw new Error(`Expected 8 triangles, got ${writer.triCount}`);
}

const outPath = '/tmp/gi_harness_scene.bin';
if (typeof writeFile === 'function') {
  writeFile(outPath, bin);
  print(`[test_harness] Wrote ${bin.length} bytes (${writer.triCount} tris) -> ${outPath}`);
} else {
  console.log(`[test_harness] Packed ${bin.length} bytes (${writer.triCount} tris)`);
}
