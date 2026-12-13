# C++20 Multi-Bounce Global Illumination Baker (`tools/gi-baker`)

Ultra-fast 10-thread C++20 BVH path tracer + zero-dependency Three.js (`three@0.170.0`) browser loader for pre-baked multi-bounce indirect diffuse GI lightmaps, directional bounce maps, and 3D volumetric L1 Spherical Harmonics light probes.

## Quick Build & Self-Test

```bash
cd /Users/brandonvelez/Documents/GitHub/bevelez-ai/tools/gi-baker
./build.sh
./gi_baker --selftest /tmp/gi_selftest
```

## CLI Usage

```bash
./gi_baker <scene.bin> <out_dir> [options]

Options:
  --threads N     Worker threads (default: all hardware cores, e.g. 10 on Apple Silicon)
  --spp N         Override lightmap samples per texel
  --probe-spp N   Override 3D L1 SH probe spherical samples
  --bounces N     Override max indirect bounces (1..8)
  --no-denoise    Disable 3-pass edge-preserving A-Trous wavelet denoiser
  --preview-ppm   Also output tone-mapped lightmap_preview.ppm for inspection
```

### Outputs Written to `<out_dir>`

| File | Format | Description |
| --- | --- | --- |
| `lightmap_irradiance.rgbe.gz` | `W × H × 4` Ward RGBE (gzip) | Unclamped linear HDR indirect irradiance (3-pass A-Trous denoised + 8px seam dilation) |
| `lightmap_direction.rgba.gz` | `W × H × 4` RGBA8 (gzip) | `RGB = dominantBounceDir * 0.5 + 0.5`, `A = contact/hemisphere baked AO [0..1]` |
| `probes_sh.bin.gz` | `48B GIP1 header + 4 × (Dx·Dy·Dz·4)` biased RGBE (gzip) | 3D L1 SH irradiance probes (`c0`, `c1x+2c0`, `c1y+2c0`, `c1z+2c0`) with auto wall-nudge |
| `gi_meta.json` | JSON | Dimensions, bounds, lighting params, bake stats, compressed byte sizes |

---

## Binary Input Format (`scene.bin`, Little-Endian, Packed)

### Header (`132 bytes`)

| Offset | Type | Field | Notes |
| --- | --- | --- | --- |
| `0` | `char[4]` | `magic` | `'G', 'I', 'B', '1'` |
| `4` | `uint32` | `version` | `1` |
| `8` | `uint32` | `triCount` | Number of `TriRecord` entries |
| `12` | `uint32` | `lmWidth` | Lightmap width (e.g. `1024`) |
| `16` | `uint32` | `lmHeight` | Lightmap height (e.g. `1024`) |
| `20` | `uint32` | `lmSamples` | Hemisphere samples/texel (e.g. `128`) |
| `24` | `uint32` | `maxBounces` | Indirect bounces (e.g. `3`) |
| `28` | `uint32[3]` | `probeDims` | 3D SH grid `[dimX, dimY, dimZ]` |
| `40` | `uint32` | `probeSamples` | Spherical rays/probe (e.g. `128`) |
| `44` | `float32[3]` | `probeMin` | World-space AABB min |
| `56` | `float32[3]` | `probeMax` | World-space AABB max |
| `68` | `float32[3]` | `sunDir` | Unit vector **TOWARD** the sun |
| `80` | `float32[3]` | `sunRadiance` | Linear HDR direct sun irradiance RGB |
| `92` | `float32[3]` | `skyZenith` | Linear HDR sky zenith radiance RGB |
| `104` | `float32[3]` | `skyHorizon` | Linear HDR sky horizon radiance RGB |
| `116` | `float32[3]` | `skyGround` | Linear HDR lower-hemisphere radiance RGB |
| `128` | `float32` | `sunAngularRadius` | Sun half-angle in radians (e.g. `0.025`) |

### Triangle Array (`triCount × 124 bytes`)

| Offset | Type | Field | Notes |
| --- | --- | --- | --- |
| `0` | `float32[9]` | `v0, v1, v2` | World-space triangle vertices |
| `36` | `float32[9]` | `n0, n1, n2` | World-space vertex normals (auto-fallback to face normal if zero) |
| `72` | `float32[6]` | `uv0, uv1, uv2` | Non-overlapping UV2 atlas coordinates in `[0, 1]²` |
| `96` | `float32[3]` | `albedo` | Linear diffuse reflectance `[0, 1]` |
| `108` | `float32[3]` | `emissive` | Linear HDR surface emission (lanterns, stained glass, etc.) |
| `120` | `uint32` | `flags` | Bitmask (see below) |

### Triangle Flags Bitmask
- `1 << 0` (`GI_FLAG_CAST_SHADOW = 1`): Blocks sun shadow rays.
- `1 << 1` (`GI_FLAG_RECEIVE_LIGHTMAP = 2`): Rasterized into 2D UV2 lightmap (conservative + center coverage).
- `1 << 2` (`GI_FLAG_DOUBLE_SIDED = 4`): Flips shading normal toward incoming ray.
- `1 << 3` (`GI_FLAG_TRANSMISSIVE = 8`): Foliage / shoji paper / stained glass — transmits colored sunlight through shadows (`~0.45 * albedo`) and backlit translucent bounces!

---

## Radiometry & Physical Units (Hybrid Real-Time Sun + Baked Indirect GI)

The baker computes **INDIRECT GI ONLY** (bounce 1 sky + bounces `1..maxBounces` NEE sun bounces + emissives), intentionally excluding the direct sun disc so your real-time directional light + cached shadow map handle crisp direct sunlight without double-counting.

- Both `lightmap_irradiance` and `probes_sh` store **linear HDR irradiance `E`** (same units as Three.js `DirectionalLight` illuminance `sunColor * sunIntensity`).
- In your PBR fragment shader:
  ```glsl
  vec3 directDiffuse   = (albedo / 3.14159265) * sunIrradiance * max(dot(N, sunDir), 0.0) * shadowVis;
  vec3 indirectDiffuse = (albedo / 3.14159265) * giIrradiance * uGiIntensity;
  ```
- Split-screen comparison (`Direct-Only` vs `Full 3-Bounce C++ GI`) simply toggles `uGiIntensity` between `0.0` (left of wipe) and `1.0` (right of wipe) while keeping a tiny ambient floor (~`0.02`) on the direct-only side if desired.

---

## Generating `scene.bin` (Works in JSC, Node, Browser, or Python!)

> **Host Note:** macOS JavaScriptCore (`jsc`) is installed natively at
> `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc` and supports ESM (`-m`) plus raw binary `writeFile(path, uint8Array)`!

```js
import {
  GISceneWriter,
  GI_FLAG_CAST_SHADOW,
  GI_FLAG_RECEIVE_LIGHTMAP,
  GI_FLAG_TRANSMISSIVE,
} from '../tools/gi-baker/scene_writer.js';

const writer = new GISceneWriter({
  lmWidth: 1024, lmHeight: 1024, lmSamples: 128, maxBounces: 3,
  probeDims: [24, 12, 24], probeSamples: 128,
  probeMin: [-14, 0, -11], probeMax: [14, 9, 11],
  sunDir: [0.55, 0.45, 0.70],
  sunRadiance: [6.0, 4.8, 3.4],
  skyZenith: [0.22, 0.42, 0.85],
  skyHorizon: [0.70, 0.65, 0.58],
  skyGround: [0.10, 0.09, 0.08],
});

// Add BufferGeometry directly (or walk an entire Three.js Scene/Group with writer.addThreeScene!):
writer.addMesh(mesh.geometry, mesh.matrixWorld, {
  albedo: [0.72, 0.14, 0.08],
  emissive: [0, 0, 0],
  flags: GI_FLAG_CAST_SHADOW | GI_FLAG_RECEIVE_LIGHTMAP,
});

// In JSC:
writeFile('/tmp/scene.bin', writer.toUint8Array());
```

---

## Browser Runtime Usage (`gi_loader.js`)

```js
import {
  loadGIBake,
  GLSL_SAMPLE_GI_LIGHTMAP,
  GLSL_SAMPLE_SH_PROBES,
} from '../tools/gi-baker/gi_loader.js';

const gi = await loadGIBake('./assets/komorebi');
// Ready-to-bind uniforms:
//   gi.uniforms = { uGiIrradiance, uGiDirection, uGiSh0, uGiShX, uGiShY, uGiShZ,
//                   uGiProbeMin, uGiProbeMax, uGiIntensity }
// Notes:
//   - gi.irradianceTexture is RGBA16F HalfFloat with hardware LinearFilter (flipY = false).
//   - gi.probes.sh0..shZ are RGBA16F Data3DTextures with hardware 3D trilinear LinearFilter.
//   - For custom THREE.ShaderMaterial using GLSL_SAMPLE_SH_PROBES (sampler3D), set
//     `glslVersion: THREE.GLSL3` (or inject into MeshStandardMaterial via onBeforeCompile).
//   - CPU sampling helper for dynamic dust/debug: gi.probes.sampleCPU(x, y, z, nx, ny, nz).
```
