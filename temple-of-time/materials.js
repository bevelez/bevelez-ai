// temple-of-time/materials.js — Afterlight WebGL2 PBR Material & Texture Library
// Wires all 40 high-res .webp PBR sets onto createAfterlightMaterial() with:
//   - Dual-layer C++ GI v2 lightmaps (giMode: 'lightmap') on static cathedral masonry
//   - 6-Face 3D Ambient-Cube + per-vertex aContactAO (giMode: 'volume') on all 16 Blender .glb models
//   - Stochastic antiTile triGrid on organic vaults/fresco/mossy stone, crisp structured UVs on marble & ashlar
//   - flipY = false texture cache for all glTF/GLB meshes!

import * as THREE from 'three';
import { createAfterlightMaterial } from '../engine/afterlight/afterlight-material.js';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { WET_PATCHES } from './layout.js';

const TEX_BASE = './assets/temple-v2/tex';

export function createTempleMaterials(renderer, giBake = null, opts = {}) {
  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const maxAniso = Math.min(isMobile ? 2 : 8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
  const texCache = new Map();
  const texPromises = [];
  const afterlightMats = [];
  let texLoadedCount = 0;
  let texTotalCount = 0;
  const onTexProgress = typeof opts.onTexProgress === 'function' ? opts.onTexProgress : null;

  function loadTex(filename, { srgb = true, flipY = true, wrap = THREE.RepeatWrapping, aniso = maxAniso } = {}) {
    const key = `${filename}|${srgb ? 1 : 0}|${flipY ? 1 : 0}|${wrap}`;
    if (texCache.has(key)) return texCache.get(key);
    texTotalCount++;
    let resolveTex;
    texPromises.push(new Promise((r) => { resolveTex = r; }));
    const settle = () => {
      texLoadedCount++;
      onTexProgress?.(texLoadedCount, texTotalCount, filename);
      resolveTex();
    };
    const tex = loadTextureQueued(`${TEX_BASE}/${filename}`, {
      srgb,
      flipY,
      wrapS: wrap,
      wrapT: wrap,
      anisotropy: aniso,
      onLoad: settle,
      onError: settle,
    });
    texCache.set(key, tex);
    return tex;
  }

  function loadPBRSet(baseName, opts = {}) {
    const flipY = opts.flipY ?? true;
    const wrap = opts.wrap ?? THREE.RepeatWrapping;
    return {
      map: loadTex(`${baseName}.webp`, { srgb: true, flipY, wrap }),
      normalMap: loadTex(`${baseName}-n.webp`, { srgb: false, flipY, wrap }),
      roughnessMap: loadTex(`${baseName}-r.webp`, { srgb: false, flipY, wrap }),
    };
  }

  function makeAL(opts) {
    const m = createAfterlightMaterial({
      giBake,
      giIntensity: 1.0,
      giSkyScale: 0.72,    // High-contrast chiaroscuro Gothic nave shadows!
      giBounceScale: 1.06, // Deep shadow troughs so sunbeams, stained glass & Master Sword POP!
      envMapIntensity: 0.36,
      ...opts,
    });
    afterlightMats.push(m);
    return m;
  }

  // =========================================================================
  // 0. PROCEDURAL 512x512 ANCIENT CHISELED SACRED MARBLE PBR SET (Tileable!)
  //    Replaces blotchy wall-relief mossy_stone_trim on Master Sword Pedestal
  //    with noble hand-chiseled veined Hyrule marble (honed bevels vs matte pits).
  // =========================================================================
  function createSacredPedestalMarblePBR(aniso) {
    const N = 512;
    const hBuf = new Float32Array(N * N);

    // Tileable periodic 2D value noise (integer-wrapped lattice so edges wrap 100% seamlessly!)
    const hash2 = (ix, iy, seed) => {
      let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
      n = (n ^ (n >>> 13)) | 0;
      n = Math.imul(n, 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const tileNoise = (u, v, period, seed) => {
      const fx = u * period;
      const fy = v * period;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const ix0 = ((x0 % period) + period) % period;
      const iy0 = ((y0 % period) + period) % period;
      const ix1 = (ix0 + 1) % period;
      const iy1 = (iy0 + 1) % period;
      const n00 = hash2(ix0, iy0, seed);
      const n10 = hash2(ix1, iy0, seed);
      const n01 = hash2(ix0, iy1, seed);
      const n11 = hash2(ix1, iy1, seed);
      return (n00 * (1 - sx) + n10 * sx) * (1 - sy) + (n01 * (1 - sx) + n11 * sx) * sy;
    };
    const fbm = (u, v, baseP, octaves, seed) => {
      let sum = 0, amp = 0.5, norm = 0, p = baseP;
      for (let o = 0; o < octaves; o++) {
        sum += tileNoise(u, v, p, seed + o * 19) * amp;
        norm += amp;
        amp *= 0.5;
        p *= 2;
      }
      return sum / norm;
    };

    const colData = new Uint8Array(N * N * 4);
    const rghData = new Uint8Array(N * N * 4);
    const nrmData = new Uint8Array(N * N * 4);

    for (let y = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const idx = y * N + x;

        // Multi-scale mineral strata + warped marble veins
        const warpX = fbm(u, v, 4, 4, 11) - 0.5;
        const warpY = fbm(u + 0.31, v + 0.17, 4, 4, 37) - 0.5;
        const broad = fbm(u + warpX * 0.14, v + warpY * 0.14, 4, 4, 73);
        const fine = fbm(u, v, 32, 3, 131);
        const chisel = tileNoise(u, v, 128, 211) * 0.65 + tileNoise(u, v, 256, 257) * 0.35;

        // Sinuous ancient travertine-marble mineral veins (cool slate + warm ochre fissures)
        const strataPhase = (u * 2.0 + v * 3.0 + warpX * 1.45 + warpY * 1.15) * Math.PI * 2.0;
        const veinRaw = Math.abs(Math.sin(strataPhase));
        const mainVein = Math.pow(Math.max(0.0, 1.0 - veinRaw), 9.0);
        const secPhase = (u * 4.0 - v * 2.0 + warpY * 1.9) * Math.PI * 2.0;
        const hairline = Math.pow(Math.max(0.0, 1.0 - Math.abs(Math.sin(secPhase))), 16.0);

        // Micro-pitting & delicate travertine pores (refined sacred marble, never craggy sandstone!)
        const poreNoise = tileNoise(u + warpX * 0.04, v + warpY * 0.04, 32, 307) * 0.6 + tileNoise(u, v, 64, 353) * 0.4;
        const pit = poreNoise < 0.17 ? (0.17 - poreNoise) / 0.17 : 0.0;

        // Refined heightfield: flush mineral veining with crisp subtle micro-relief (authentic honed Carrara/Pentelic marble!)
        const height =
          broad * 0.22 +
          fine * 0.11 +
          chisel * 0.055 -
          mainVein * 0.045 -
          hairline * 0.085 -
          pit * 0.14;
        hBuf[idx] = height;

        // Albedo: noble ancient honed cool-ivory & dove-grey Hylian sacred marble
        // (Neutral-cool base lets warm golden sunlight blaze amber while shadows drop into cool sapphire-slate!)
        const stoneTone = 0.72 + (broad - 0.5) * 0.16 + (fine - 0.5) * 0.06 + (chisel - 0.5) * 0.025;
        let r = stoneTone * 0.94;
        let g = stoneTone * 0.945;
        let b = stoneTone * 0.965;

        // Sinuous cool blue-slate marble mineral veins
        const vMix = Math.min(0.56, mainVein * 0.52);
        r = r * (1 - vMix) + 0.36 * vMix;
        g = g * (1 - vMix) + 0.40 * vMix;
        b = b * (1 - vMix) + 0.48 * vMix;

        // Delicate antique warm-mineral hairline fissures
        const hMix = Math.min(0.42, hairline * 0.40);
        r = r * (1 - hMix) + 0.48 * hMix;
        g = g * (1 - hMix) + 0.44 * hMix;
        b = b * (1 - hMix) + 0.38 * hMix;

        // Subtle porous travertine micro-pitting
        const pitDark = 1.0 - pit * 0.22;
        r *= pitDark;
        g *= pitDark;
        b *= pitDark;

        const o = idx * 4;
        colData[o]     = Math.max(0, Math.min(255, Math.round(r * 255)));
        colData[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        colData[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        colData[o + 3] = 255;

        // Roughness map: honed marble flats (~0.36..0.52) vs weathered veins & micro-pores (~0.80..0.92)!
        const rgh = Math.max(
          0.32,
          Math.min(0.94, 0.42 + (1.0 - broad) * 0.15 + fine * 0.08 + mainVein * 0.20 + hairline * 0.24 + pit * 0.34)
        );
        const rv = Math.round(rgh * 255);
        rghData[o] = rv;
        rghData[o + 1] = rv;
        rghData[o + 2] = rv;
        rghData[o + 3] = 255;
      }
    }

    // Derive refined Sobel tangent-space normal map from wrapped heightfield
    const bumpStrength = 1.15;
    for (let y = 0; y < N; y++) {
      const ym = (y - 1 + N) % N;
      const yp = (y + 1) % N;
      for (let x = 0; x < N; x++) {
        const xm = (x - 1 + N) % N;
        const xp = (x + 1) % N;
        const tl = hBuf[ym * N + xm], tc = hBuf[ym * N + x], tr = hBuf[ym * N + xp];
        const ml = hBuf[y * N + xm],                         mr = hBuf[y * N + xp];
        const bl = hBuf[yp * N + xm], bc = hBuf[yp * N + x], br = hBuf[yp * N + xp];
        const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
        const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
        let nx = -dx * bumpStrength;
        let ny = -dy * bumpStrength;
        let nz = 1.0;
        const invL = 1.0 / Math.hypot(nx, ny, nz);
        nx *= invL; ny *= invL; nz *= invL;
        const o = (y * N + x) * 4;
        nrmData[o]     = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
        nrmData[o + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
        nrmData[o + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
        nrmData[o + 3] = 255;
      }
    }

    const mkDataTex = (data, srgb) => {
      const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.flipY = false; // glTF/GLB UV convention!
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = aniso;
      t.needsUpdate = true;
      return t;
    };

    return {
      map: mkDataTex(colData, true),
      normalMap: mkDataTex(nrmData, false),
      roughnessMap: mkDataTex(rghData, false),
    };
  }

  // =========================================================================
  // 1. STATIC ARCHITECTURE MATERIALS (giMode: 'lightmap', flipY = true)
  // =========================================================================
  const marbleSet  = loadPBRSet('marble_checker_worn', { flipY: true });
  const ashlarSet  = loadPBRSet('limestone_ashlar', { flipY: true });
  const frescoSet  = loadPBRSet('peeling_fresco_stone', { flipY: true });
  const trimSet    = loadPBRSet('mossy_stone_trim', { flipY: true });
  const oakSet     = loadPBRSet('carved_oak_dark', { flipY: true });
  const ironSet    = loadPBRSet('wrought_iron_oxidized', { flipY: true });

  const arch = {
    marbleFloor: makeAL({
      ...marbleSet,
      color: 0xe6e0d4,
      roughness: 0.74,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.85, 0.85),
      giMode: 'lightmap',
      antiTile: false, // Preserve crisp geometric checkerboard marble!
      roundEdgeRadius: 0.012,
      edgeWearStrength: 0.10,
      dampHeight: 0.22,
      dampFloorY: 0.0,
      mossStrength: 0.16,
      mossColor: 0x2a3b1f,
      wetPatches: WET_PATCHES,
      wetStrength: 1.0,
      envMapIntensity: 0.55,
    }),

    chancelMarble: makeAL({
      ...marbleSet,
      color: 0xe3dacb,
      roughness: 0.54,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.86, 0.86),
      giMode: 'lightmap',
      antiTile: false,
      giSkyScale: 0.60,
      giBounceScale: 0.86,
      roundEdgeRadius: 0.022,
      edgeWearStrength: 0.16,
      dampHeight: 0.14,
      dampFloorY: 0.0,
      mossStrength: 0.12,
      mossColor: 0x2b3d20,
      envMapIntensity: 0.62,
    }),

    limestoneWall: makeAL({
      ...ashlarSet,
      color: 0xe2d9ca,
      roughness: 0.88,
      metalness: 0.0,
      normalScale: new THREE.Vector2(1.15, 1.15),
      giMode: 'lightmap',
      antiTile: false, // Keep horizontal ashlar courses horizontal!
      roundEdgeRadius: 0.024,
      edgeWearStrength: 0.15,
      dampHeight: 1.55,
      dampFloorY: 0.0,
      mossStrength: 0.34,
      mossColor: 0x283a1d,
      streakStrength: 0.52,
      peelBlend: 0.22,
      peelColor: 0x70685b,
      envMapIntensity: 0.28,
    }),

    peelingFresco: makeAL({
      ...frescoSet,
      color: 0xdcd5c6,
      roughness: 0.90,
      metalness: 0.0,
      normalScale: new THREE.Vector2(1.22, 1.22),
      giMode: 'lightmap',
      antiTile: true, // Stochastic triGrid eliminates repetition across huge vaulted ceilings!
      antiTileScale: 0.78,
      roundEdgeRadius: 0.018,
      edgeWearStrength: 0.12,
      dampHeight: 0.9,
      mossStrength: 0.26,
      mossColor: 0x2a3b1f,
      streakStrength: 0.44,
      peelBlend: 0.28,
      peelColor: 0x6a6357,
      envMapIntensity: 0.24,
    }),

    mossyTrim: makeAL({
      ...trimSet,
      color: 0xdfd8c9,
      roughness: 0.86,
      metalness: 0.0,
      normalScale: new THREE.Vector2(1.25, 1.25),
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 1.15,
      roundEdgeRadius: 0.028,
      edgeWearStrength: 0.18,
      dampHeight: 1.25,
      mossStrength: 0.46,
      mossColor: 0x293c1e,
      streakStrength: 0.36,
      envMapIntensity: 0.30,
    }),

    carvedOak: makeAL({
      ...oakSet,
      color: 0xcbbca6,
      roughness: 0.78,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.1, 1.1),
      giMode: 'lightmap',
      roundEdgeRadius: 0.018,
      dampHeight: 0.8,
      envMapIntensity: 0.32,
    }),

    wroughtIron: makeAL({
      ...ironSet,
      color: 0x686460,
      roughness: 0.56,
      metalness: 0.78,
      giMode: 'volume',
      roundEdgeRadius: 0.0,
      envMapIntensity: 0.65,
    }),

    courtyardStone: makeAL({
      ...trimSet,
      color: 0x9fa387,
      roughness: 0.92,
      metalness: 0.0,
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.65,
      roundEdgeRadius: 0.02,
      mossStrength: 0.74,
      mossColor: 0x2c441e,
      envMapIntensity: 0.22,
    }),
  };

  // Grounded Ray-Traced-Style Contact Shadow & Dais Step Crevice Occlusion on arch.chancelMarble
  // Physically anchors the Master Sword Pedestal, 3 Spiritual Stone columns & 2 flanking braziers into the marble dais!
  {
    const baseDaisCompile = arch.chancelMarble.onBeforeCompile;
    const baseDaisKey = arch.chancelMarble.customProgramCacheKey();
    arch.chancelMarble.customProgramCacheKey = () => `${baseDaisKey}_dais_contact_ao_v1`;
    arch.chancelMarble.onBeforeCompile = (shader, r) => {
      baseDaisCompile(shader, r);
      const daisContactBlock = /* glsl */ `
{
  // Analytic grounded contact shadow skirt on the Upper Sacred Dais (Y ≈ 0.84) & Octagonal Dais Risers
  float daisAO = 1.0;
  float upperMask = smoothstep(0.76, 0.835, vAlWorldPos.y) * (1.0 - smoothstep(0.845, 0.92, vAlWorldPos.y)) * smoothstep(0.45, 0.88, vAlWorldNormal.y);
  if (upperMask > 0.001) {
    vec2 dp = vAlWorldPos.xz - vec2(0.0, -16.6);
    vec2 adp = abs(dp);
    // Exact octagonal footprint distance matching master_sword_pedestal.glb (scale 1.12, outer radius 1.28m)
    float octD = max(max(adp.x, adp.y), (adp.x + adp.y) * 0.70710678) - 1.185;
    float pedContact = mix(0.32, 1.0, smoothstep(-0.04, 0.42, octD));
    // Subtle directional cool shadow drop extending slightly toward -X/+Z (away from golden sanctuary key)
    float pedDropD = length((dp + vec2(0.32, -0.09)) * vec2(0.70, 0.80)) - 1.12;
    float pedDropAO = mix(0.62, 1.0, smoothstep(-0.08, 0.58, pedDropD));

    // Three Spiritual Stone column bases (Kokiri Emerald, Goron Ruby, Zora Sapphire)
    float dEm = length(vAlWorldPos.xz - vec2(-1.277, -15.682));
    float dRu = length(vAlWorldPos.xz - vec2( 0.000, -14.898));
    float dSa = length(vAlWorldPos.xz - vec2( 1.277, -15.682));
    float colAO =
      mix(0.36, 1.0, smoothstep(0.22, 0.54, dEm)) *
      mix(0.38, 1.0, smoothstep(0.22, 0.52, dRu)) *
      mix(0.36, 1.0, smoothstep(0.22, 0.54, dSa));

    // Flanking wrought-iron standing candelabra tripod bases
    float dCL = length(vAlWorldPos.xz - vec2(-2.55, -15.85));
    float dCR = length(vAlWorldPos.xz - vec2( 2.55, -15.85));
    float candAO =
      mix(0.56, 1.0, smoothstep(0.30, 0.68, dCL)) *
      mix(0.56, 1.0, smoothstep(0.30, 0.68, dCR));

    daisAO = mix(1.0, pedContact * pedDropAO * colAO * candAO, upperMask);
  }

  // Crisp inner-corner crease shadow on the 3 octagonal dais step treads (Y = 0.42, 0.56, 0.70)
  if (vAlWorldPos.z < -12.6 && vAlWorldPos.y > 0.40 && vAlWorldPos.y < 0.83) {
    vec2 dp = vAlWorldPos.xz - vec2(0.0, -16.6);
    float rx = abs(dp.x) / 3.85;
    float rz = abs(dp.y) / 3.55;
    float octN = max(max(rx, rz), (rx + rz) * 0.70710678);
    // Crevice shadow tucked at the inner joint of each octagonal riser
    float step1 = abs(octN - 0.896);
    float step2 = abs(octN - 0.792);
    float riserJoint = min(step1, step2);
    float treadCrease = mix(0.66, 1.0, smoothstep(0.0, 0.048, riserJoint));
    daisAO *= mix(1.0, treadCrease, smoothstep(0.5, 0.9, vAlWorldNormal.y));
  }

  if (daisAO < 0.999) {
    // Grounded contact shadows deepen indirect bounce, direct light, AND cool the shadow trough!
    vec3 coolTint = mix(vec3(0.76, 0.84, 1.12), vec3(1.0), daisAO);
    reflectedLight.indirectDiffuse *= daisAO * coolTint;
    reflectedLight.indirectSpecular *= mix(0.35, 1.0, daisAO);
    reflectedLight.directDiffuse *= mix(0.46, 1.0, daisAO);
    reflectedLight.directSpecular *= mix(0.30, 1.0, daisAO);
  }
}
if (alWaterMask > 0.005 && uHasPlanarReflect > 0.5) {`;
      shader.fragmentShader = shader.fragmentShader.replace(
        'if (alWaterMask > 0.005 && uHasPlanarReflect > 0.5) {',
        daisContactBlock
      );
    };
  }

  // =========================================================================
  // 1B. WEATHERED APSE & CATHEDRAL MASONRY SHADER HOOK (arch.limestoneWall)
  //     Breaks up uniform ashlar tiling with per-block mineral tone variance,
  //     rising floor/dais dampness, stained-glass sill water-runoff streaks,
  //     and darkened apse/vault corner soot patina (100% GI/Wireframe safe!).
  // =========================================================================
  {
    const baseWallCompile = arch.limestoneWall.onBeforeCompile;
    const baseWallKey = arch.limestoneWall.customProgramCacheKey();
    arch.limestoneWall.customProgramCacheKey = () => `${baseWallKey}_weathered_apse_masonry_v2`;
    arch.limestoneWall.onBeforeCompile = (shader, r) => {
      baseWallCompile(shader, r);

      const wallWeatherInject = /* glsl */ `
{
  // Quantized running-bond world-space ashlar block variation (kills uniform flat brick grid!)
  float alCourseY = floor(vAlWorldPos.y * 2.85);
  float alRunCoord = (abs(vAlWorldNormal.z) > 0.5 ? vAlWorldPos.x : vAlWorldPos.z) * 1.38 + mod(alCourseY, 2.0) * 0.5;
  vec2 alBlockId = vec2(floor(alRunCoord), alCourseY);
  float alBlockRnd = alNoise2(alBlockId * 13.7 + vec2(4.3, 9.1));
  float alBlockWarm = alNoise2(alBlockId * 7.3 + vec2(-11.2, 5.7));
  vec3 alBlockTint = mix(vec3(0.84, 0.85, 0.89), vec3(1.06, 1.00, 0.91), alBlockWarm);
  diffuseColor.rgb *= mix(0.82, 1.09, alBlockRnd) * alBlockTint;

  // Broad centuries-old mineral blotching & masonry mortar wear
  float alMacroGrime = alFbm2(vec2((vAlWorldPos.x + vAlWorldPos.z) * 0.34, vAlWorldPos.y * 0.42 + 1.9));
  diffuseColor.rgb *= mix(0.76, 1.06, alMacroGrime);

  // Deeper floor/dais rising damp & candle soot near the apse & nave wall bases
  float alApseZone = smoothstep(-13.0, -18.5, vAlWorldPos.z);
  float alBaseRise = 1.0 - smoothstep(0.35, 2.35 + alMacroGrime * 0.65, vAlWorldPos.y);
  diffuseColor.rgb *= mix(1.0, 0.58, alBaseRise * (0.55 + 0.35 * alApseZone));

  // Rainwater runoff & dark sill streaks beneath the 3 Apse Sage stained-glass windows (x=-3.1, 0.0, +3.1, y<=2.35)
  float alApseWall = smoothstep(-19.4, -20.1, vAlWorldPos.z);
  float alBelowSill = 1.0 - smoothstep(1.65, 2.48, vAlWorldPos.y);
  float alWinSillX = max(
    exp(-pow((vAlWorldPos.x + 3.10) * 1.15, 2.0)),
    max(exp(-pow(vAlWorldPos.x * 1.10, 2.0)), exp(-pow((vAlWorldPos.x - 3.10) * 1.15, 2.0)))
  );
  float alRunoffStreak = alFbm2(vec2(vAlWorldPos.x * 4.2, vAlWorldPos.y * 0.65 + 7.1));
  float alSillGrime = alApseWall * alBelowSill * alWinSillX * smoothstep(0.28, 0.78, alRunoffStreak);
  diffuseColor.rgb *= mix(1.0, 0.52, alSillGrime * 0.85);

  // Darkened masonry corners flanking the apse walls & high arch springlines
  float alCornerX = smoothstep(3.6, 5.45, abs(vAlWorldPos.x));
  float alCornerSoot = alApseZone * alCornerX * (0.45 + 0.55 * alMacroGrime);
  diffuseColor.rgb *= mix(1.0, 0.62, alCornerSoot * 0.75);
}
if (uWetCount > 0) {`;

      shader.fragmentShader = shader.fragmentShader.replace(
        'if (uWetCount > 0) {',
        wallWeatherInject
      );

      // Subtle per-block roughness variance so rubbed limestone faces catch grazing light while mortar stays matte
      shader.fragmentShader = shader.fragmentShader.replace(
        'roughnessFactor = mix(roughnessFactor, 0.94, alWeatherMoss);',
        `roughnessFactor = mix(roughnessFactor, 0.94, alWeatherMoss);
{
  float alWRghN = alFbm2(vec2((vAlWorldPos.x + vAlWorldPos.z) * 1.6, vAlWorldPos.y * 2.2));
  roughnessFactor = clamp(roughnessFactor + (alWRghN - 0.5) * 0.18, 0.66, 0.97);
}`
      );
    };
  }

  // =========================================================================
  // 2. BACKLIT WIND WAKER STAINED-GLASS CHARACTER WINDOWS (Vivid jewel colors, zero whiteout!)
  // =========================================================================
  const roseTex = loadPBRSet('rose_window_triforce', { flipY: true, wrap: THREE.ClampToEdgeWrapping });
  const lancetTex = loadPBRSet('lancet_sage_glass', { flipY: true, wrap: THREE.ClampToEdgeWrapping });
  const lancetSidesTex = loadPBRSet('lancet_sage_glass_sides', { flipY: true, wrap: THREE.ClampToEdgeWrapping });

  const makeStainedGlass = (texSet, emissiveTint, emissiveIntensity, alphaTest = 0.0, panelsX = 3.0) => {
    const mat = new THREE.MeshStandardMaterial({
      map: texSet.map,
      normalMap: texSet.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: texSet.roughnessMap,
      roughness: 0.28,
      metalness: 0.06,
      emissive: new THREE.Color(emissiveTint),
      emissiveMap: texSet.map,
      emissiveIntensity,
      alphaTest,
      side: THREE.DoubleSide,
      envMapIntensity: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    // Authentic Gothic stone-recess perimeter edge vignette & subtle glass thickness falloff (never flat LCD!)
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uPanelsX = { value: panelsX };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uPanelsX;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          #ifdef USE_MAP
            float sgVig = 1.0;
            if (uPanelsX > 1.5) {
              float pu = fract(vMapUv.x * uPanelsX);
              float ex = min(pu, 1.0 - pu);
              float ey = min(vMapUv.y, 1.0 - vMapUv.y);
              sgVig = mix(0.56, 1.0, smoothstep(0.0, 0.095, ex) * smoothstep(0.0, 0.065, ey));
            } else {
              float rr = length(vMapUv - 0.5) * 2.0;
              sgVig = mix(1.0, 0.68, smoothstep(0.76, 1.0, rr));
            }
            totalEmissiveRadiance *= sgVig;
          #endif`
        );
    };
    mat.customProgramCacheKey = () => `stained_glass_vig_${panelsX}`;
    return mat;
  };

  // Calibrated emissiveIntensity (1.35..1.72) keeps Wind Waker Sage portraits, dark lead cames & Triforce razor-sharp!
  arch.roseGlass      = makeStainedGlass(roseTex,        0xffecc0, 2.15, 0.32, 1.0);
  arch.lancetEmerald  = makeStainedGlass(lancetTex,      0xeefff5, 1.52, 0.0,  3.0);
  arch.lancetAmber    = makeStainedGlass(lancetTex,      0xfff5db, 1.62, 0.0,  3.0);
  arch.lancetSapphire = makeStainedGlass(lancetTex,      0xeaf4ff, 1.55, 0.0,  3.0);
  arch.sideGlassEast  = makeStainedGlass(lancetSidesTex, 0xfff2dc, 1.65, 0.0,  3.0);
  arch.sideGlassWest  = makeStainedGlass(lancetSidesTex, 0xdceaff, 1.38, 0.0,  3.0);

  // =========================================================================
  // 3. BLENDER .GLB HERO ASSET MATERIALS (flipY = false! giMode: 'volume' + Contact AO!)
  // =========================================================================
  const glbAshlar = loadPBRSet('limestone_ashlar', { flipY: false });
  const glbFresco = loadPBRSet('peeling_fresco_stone', { flipY: false });
  const glbTrim   = loadPBRSet('mossy_stone_trim', { flipY: false });
  const glbPedestalMarble = createSacredPedestalMarblePBR(maxAniso);
  const glbOak    = loadPBRSet('carved_oak_dark', { flipY: false });
  const glbIron   = loadPBRSet('wrought_iron_oxidized', { flipY: false });
  const glbGold   = loadPBRSet('gold_bronze_relief', { flipY: false });
  const glbIvy    = loadPBRSet('ivy_foliage_atlas', { flipY: false, wrap: THREE.ClampToEdgeWrapping });
  const glbTree   = loadPBRSet('courtyard_tree_foliage', { flipY: false, wrap: THREE.ClampToEdgeWrapping });

  const makeVol = (opts) => makeAL({
    giMode: 'volume',
    useContactAO: false, // Enabled per-mesh as soon as exact baked aContactAO attribute attaches!
    roundEdgeRadius: 0.0,
    giIntensity: 1.0,
    giSkyScale: 1.0,
    giBounceScale: 1.0,
    ...opts,
  });

  // Base templates cloned per-mesh if needed, or shared cleanly across identically-configured primitives
  const glb = {
    // Gothic Pier & Arch
    cathedral_stone: makeVol({
      ...glbAshlar,
      color: 0xe3dacb,
      roughness: 0.86,
      normalScale: new THREE.Vector2(1.1, 1.1),
      dampHeight: 1.45,
      mossStrength: 0.30,
      mossColor: 0x283a1d,
      streakStrength: 0.42,
      peelBlend: 0.16,
      envMapIntensity: 0.30,
    }),
    cathedral_trim: makeVol({
      ...glbTrim,
      color: 0xe4ddd0,
      roughness: 0.82,
      normalScale: new THREE.Vector2(1.15, 1.15),
      dampHeight: 1.20,
      mossStrength: 0.38,
      mossColor: 0x293b1e,
      streakStrength: 0.32,
      envMapIntensity: 0.34,
    }),
    cathedral_moss: makeVol({
      ...glbTrim,
      color: 0x5c7344,
      roughness: 0.94,
      mossStrength: 0.82,
      mossColor: 0x253819,
      envMapIntensity: 0.16,
    }),

    // Rose & Lancet Stone Tracery
    tracery_stone: makeVol({
      ...glbTrim,
      color: 0xcfc7b8,
      roughness: 0.88,
      normalScale: new THREE.Vector2(1.0, 1.0),
      mossStrength: 0.25,
      streakStrength: 0.30,
      envMapIntensity: 0.26,
    }),
    tracery_lead: makeVol({
      ...glbIron,
      color: 0x3b3936,
      roughness: 0.58,
      metalness: 0.72,
      envMapIntensity: 0.50,
    }),

    // Master Sword & Pedestal of Time (Crown Jewel Hero Centerpiece!)
    // Dedicated procedural Ancient Honed & Chiseled Sacred Marble PBR + sculpted chiaroscuro shader below!
    pedestal_stone: makeVol({
      ...glbPedestalMarble,
      color: 0xd8dce3, // Cool honed ancient marble base -> warm gold under key light, cool sapphire-slate in shadows!
      roughness: 0.90, // Driven dynamically per-fragment: honed marble bevels (~0.32-0.48) vs chiseled cavities (~0.88)!
      metalness: 0.03,
      normalScale: new THREE.Vector2(0.84, 0.84),
      dampHeight: 0.18,
      dampFloorY: 0.84,
      mossStrength: 0.05, // Minimal aged crevice patina strictly on recessed horizontal ledges
      mossColor: 0x24341e,
      envMapIntensity: 0.62,
    }),
    sword_blade_steel: makeVol({
      color: 0xf4f8ff,
      roughness: 0.10,
      metalness: 0.96,
      emissive: new THREE.Color(0x162234),
      emissiveIntensity: 0.22,
      envMapIntensity: 2.25,
    }),
    sword_hilt_blue: makeVol({
      ...glbGold,
      color: 0x2c48c4,
      roughness: 0.22,
      metalness: 0.68,
      normalScale: new THREE.Vector2(0.45, 0.45),
      emissive: new THREE.Color(0x0c1b5c),
      emissiveIntensity: 0.45,
      envMapIntensity: 1.95,
    }),
    sword_gold: makeVol({
      ...glbGold,
      color: 0xffdc68,
      roughness: 0.18,
      metalness: 0.92,
      normalScale: new THREE.Vector2(0.75, 0.75),
      emissive: new THREE.Color(0x523404),
      emissiveIntensity: 0.42,
      envMapIntensity: 2.15,
    }),
    sword_grip: makeVol({
      ...glbOak,
      color: 0x267456,
      roughness: 0.52,
      metalness: 0.08,
      envMapIntensity: 0.55,
    }),
    stone_emerald: makeVol({
      color: 0x16c866,
      roughness: 0.08,
      metalness: 0.16,
      emissive: new THREE.Color(0x0ea852),
      emissiveIntensity: 0.62, // Faceted crystalline jewel shading instead of flat blown-out pastel!
      envMapIntensity: 2.1,
    }),
    stone_ruby: makeVol({
      color: 0xd81f36,
      roughness: 0.08,
      metalness: 0.16,
      emissive: new THREE.Color(0xb81428),
      emissiveIntensity: 0.64,
      envMapIntensity: 2.1,
    }),
    stone_sapphire: makeVol({
      color: 0x1f76f5,
      roughness: 0.08,
      metalness: 0.16,
      emissive: new THREE.Color(0x1662d8),
      emissiveIntensity: 0.68,
      envMapIntensity: 2.1,
    }),

    // Goddess Statues
    statue_stone: makeVol({
      ...glbFresco,
      color: 0xe6dfd2,
      roughness: 0.78,
      normalScale: new THREE.Vector2(0.95, 0.95),
      dampHeight: 0.55,
      dampFloorY: 0.98,
      mossStrength: 0.26,
      mossColor: 0x2a3d1e,
      streakStrength: 0.22,
      envMapIntensity: 0.42,
    }),
    statue_moss: makeVol({
      ...glbTrim,
      color: 0x51683c,
      roughness: 0.95,
      mossStrength: 0.85,
      mossColor: 0x243618,
      envMapIntensity: 0.15,
    }),
    statue_bronze_trim: makeVol({
      ...glbGold,
      color: 0xc9a45c,
      roughness: 0.34,
      metalness: 0.82,
      envMapIntensity: 0.95,
    }),

    // Cathedral Pews (Intact & Broken) — warm satin oak catches grazing sunlight & Rose Window reflection!
    oak_dark: makeVol({
      ...glbOak,
      color: 0xf2e6d4,
      roughness: 0.54,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.05, 1.05),
      dampHeight: 0.28,
      giIntensity: 1.35,
      envMapIntensity: 0.62,
    }),
    iron_hardware: makeVol({
      ...glbIron,
      color: 0x625e59,
      roughness: 0.52,
      metalness: 0.82,
      envMapIntensity: 0.72,
    }),

    // Chandeliers & Candelabras
    wrought_iron: makeVol({
      ...glbIron,
      color: 0x5c5854,
      roughness: 0.50,
      metalness: 0.84,
      envMapIntensity: 0.78,
    }),
    brazier_gold: makeVol({
      ...glbGold,
      color: 0xdcb464,
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 1.0,
    }),
    candle_wax: makeVol({
      color: 0xf4e8ce,
      roughness: 0.56,
      metalness: 0.0,
      emissive: new THREE.Color(0xff9b38),
      emissiveIntensity: 0.28,
      envMapIntensity: 0.25,
    }),
    candle_wick: new THREE.MeshStandardMaterial({
      color: 0x1e1610,
      emissive: new THREE.Color(0xff9b3a),
      emissiveIntensity: 1.85,
      roughness: 0.88,
    }),

    // Rubble & Terracotta Amphorae
    terracotta: makeVol({
      ...glbFresco,
      color: 0xb67252,
      roughness: 0.82,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.85, 0.85),
      dampHeight: 0.26,
      envMapIntensity: 0.28,
    }),
    rubble_stone: makeVol({
      ...glbFresco,
      color: 0xd6cec0,
      roughness: 0.88,
      normalScale: new THREE.Vector2(1.2, 1.2),
      dampHeight: 0.22,
      mossStrength: 0.42,
      mossColor: 0x2b3e1e,
      envMapIntensity: 0.24,
    }),
    rubble_moss: makeVol({
      ...glbTrim,
      color: 0x4e643a,
      roughness: 0.94,
      mossStrength: 0.86,
      mossColor: 0x243818,
      envMapIntensity: 0.14,
    }),

    // Climbing Ivy (3x2 Sprite Sheet w/ RGBA Alpha Cutout!)
    ivy_stem: makeVol({
      ...glbOak,
      color: 0x5c5340,
      roughness: 0.90,
      envMapIntensity: 0.16,
    }),
    foliage_ivy_cards: makeVol({
      ...glbIvy,
      color: 0xf0f8e4,
      roughness: 0.58,
      metalness: 0.0,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      normalScale: new THREE.Vector2(0.7, 0.7),
      emissive: new THREE.Color(0x18280d),
      emissiveIntensity: 0.30,
      giIntensity: 1.40,
      envMapIntensity: 0.34,
    }),

    // Exterior Sunlit Courtyard Trees (2x2 Sprite Sheet w/ RGBA Alpha Cutout!)
    tree_bark: makeAL({
      ...glbOak,
      color: 0x7b6a56,
      roughness: 0.92,
      giMode: 'none',
      roundEdgeRadius: 0.0,
      envMapIntensity: 0.22,
    }),
    foliage_tree_cards: new THREE.MeshStandardMaterial({
      ...glbTree,
      color: 0x1e2e14, // Deep matte forest canopy prevents 7.15-intensity direct sun from blowing out jagged white edges!
      roughness: 0.96,
      metalness: 0.0,
      alphaTest: 0.48,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x16280d),
      emissiveIntensity: 0.42,
      envMapIntensity: 0.12,
    }),
  };

  // =========================================================================
  // 3B. SCULPTED CHIAROSCURO SHADER ELEVATION ON glb.pedestal_stone
  //     - Honed ancient marble bevels (roughness ~0.34-0.50) vs rough chiseled cavities (~0.88-0.94)
  //     - Deep architectural crevice AO, overhanging cornice undercut & base grounded contact shadow
  //     - Cool sapphire-violet cathedral shadow trough vs blazing warm golden sunbeam highlights
  //     - Preserves uGiIntensity, uSplitX, and Shift+W wireframe sweep 100% intact!
  // =========================================================================
  {
    const basePedCompile = glb.pedestal_stone.onBeforeCompile;
    const basePedKey = glb.pedestal_stone.customProgramCacheKey();
    glb.pedestal_stone.customProgramCacheKey = () => `${basePedKey}_sculpted_sacred_marble_v1`;
    glb.pedestal_stone.onBeforeCompile = (shader, r) => {
      basePedCompile(shader, r);

      // Declare pedestal sculpting variables at main() scope (outside weathering's inner { ... } block!)
      shader.fragmentShader = shader.fragmentShader.replace(
        'float alWaterMask = 0.0;',
        `float alWaterMask = 0.0;
float alPedCavity = 1.0;
float alPedEdge = 0.0;
float alPedRecess = 0.0;
float alPedSculptAO = 1.0;`
      );

      // 1. Albedo & micro-patina sculpting: warm ivory honed bevels vs cooler weathered stone recesses
      const pedAlbedoInject = /* glsl */ `
alPedCavity = clamp(vAlContactAO.r, 0.0, 1.0);
alPedEdge = smoothstep(0.46, 0.92, alPedCavity);
alPedRecess = 1.0 - smoothstep(0.08, 0.62, alPedCavity);
float alPedR = length(vAlWorldPos.xz - vec2(0.0, -16.6));
float alPedBaseAO = mix(0.44, 1.0, smoothstep(0.84, 1.01, vAlWorldPos.y));
// Overhanging octagonal cornice shadow undercut (worldY 1.84..2.02 on main pedestal body)
float alPedCorniceBand = smoothstep(1.78, 1.94, vAlWorldPos.y) * (1.0 - smoothstep(1.97, 2.04, vAlWorldPos.y)) * (1.0 - smoothstep(0.78, 0.95, alPedR));
float alPedUnder = 1.0 - smoothstep(-0.45, 0.15, normalize(vAlWorldNormal).y);
// Sword-socket recess darkening around blade entry at altar top
float alPedSocketAO = mix(0.42, 1.0, clamp(smoothstep(0.10, 0.34, alPedR) + (1.0 - smoothstep(2.02, 2.14, vAlWorldPos.y)), 0.0, 1.0));
alPedSculptAO = clamp(mix(0.28, 1.0, pow(alPedCavity, 0.76)) * alPedBaseAO * mix(1.0, 0.52, alPedCorniceBand * (0.45 + 0.55 * alPedUnder)) * alPedSocketAO, 0.16, 1.0);

{
  // Subtle world-space mineral stratification + honed marble variation (never flat grey plastic!)
  float pedStrata = alFbm2(vec2(vAlWorldPos.x * 2.1 + vAlWorldPos.z * 2.1, vAlWorldPos.y * 4.8));
  float pedMicro = alNoise2(vAlWorldPos.xz * 20.0 + vec2(vAlWorldPos.y * 20.0));
  diffuseColor.rgb *= mix(0.88, 1.06, pedStrata) * mix(0.96, 1.03, pedMicro);
  // Subtle warm-ivory honed polish on exposed beveled stone edges vs cool sapphire-slate carved cavities
  vec3 honedEdgeTint = vec3(1.10, 1.06, 0.98);
  vec3 chiseledCavTint = vec3(0.68, 0.75, 0.90);
  diffuseColor.rgb *= mix(vec3(1.0), honedEdgeTint, alPedEdge * 0.68);
  diffuseColor.rgb *= mix(vec3(1.0), chiseledCavTint, alPedRecess * 0.60);
}
if (uWetCount > 0) {`;

      shader.fragmentShader = shader.fragmentShader.replace(
        'if (uWetCount > 0) {',
        pedAlbedoInject
      );

      // 2. Roughness contrast: honed marble bevels (~0.34..0.52) vs rough chiseled cavities (~0.86..0.95)!
      const pedRoughInject = /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.032, alWaterMask);
}
{
  // Exposed beveled edges & rubbed altar ridges polish to honed marble (0.34..0.52);
  // carved recessed panels, undercuts & step joints stay rough hand-chiseled stone (0.86..0.94)!
  float honedRough = clamp(roughnessFactor * 0.50, 0.34, 0.54);
  float cavityRough = clamp(max(roughnessFactor, 0.86), 0.86, 0.95);
  roughnessFactor = mix(roughnessFactor, honedRough, alPedEdge * 0.88);
  roughnessFactor = mix(roughnessFactor, cavityRough, alPedRecess * 0.82);
  // Subtle extra sheen on upward honed altar ledges catching golden sunbeam glints
  roughnessFactor = mix(roughnessFactor, max(0.32, roughnessFactor - 0.10), alPedEdge * smoothstep(0.45, 0.92, normalize(vAlWorldNormal).y) * 0.55);
}`;

      shader.fragmentShader = shader.fragmentShader.replace(
        'roughnessFactor = mix(roughnessFactor, 0.032, alWaterMask);\n}',
        pedRoughInject
      );

      // 3. Sculpted Chiaroscuro GI Trough: lower uniform ambient fill + rich cool sapphire-violet cathedral shadows!
      shader.fragmentShader = shader.fragmentShader.replace(
        'vec3 alFullIndirectDiff = (alCubeIrr + alWarmBounce) * (diffuseColor.rgb * (1.0 - metalnessFactor) * RECIPROCAL_PI) * alVertAO * uGiIntensity;',
        `vec3 alCoolShadowTrough = vec3(0.54, 0.72, 1.42);
  float alShadowSide = 1.0 - smoothstep(-0.55, 0.32, dot(normalize(alWorldBumpN), normalize(vec3(0.42, 0.89, -0.15))));
  vec3 alPedGiTint = mix(vec3(0.82, 0.88, 1.02), alCoolShadowTrough, alShadowSide);
  vec3 alSapphireLift = vec3(0.06, 0.10, 0.24) * alShadowSide * (0.45 + 0.55 * alPedEdge);
  vec3 alFullIndirectDiff = ((alCubeIrr * 0.34 * alPedGiTint) + alSapphireLift + alWarmBounce * 0.20) * (diffuseColor.rgb * (1.0 - metalnessFactor) * RECIPROCAL_PI) * alPedSculptAO * uGiIntensity;`
      );

      // 4. Deep crevice occlusion on direct light + subtle honed bevel specular pop!
      shader.fragmentShader = shader.fragmentShader.replace(
        'reflectedLight.directDiffuse *= mix(1.0, mix(0.72, 1.0, vAlContactAO.r), uContactAoStrength);',
        `reflectedLight.directDiffuse *= mix(1.0, mix(0.34, 1.0, alPedSculptAO), uContactAoStrength);
  reflectedLight.directSpecular *= mix(0.24, 1.28, alPedEdge) * mix(0.36, 1.0, alPedSculptAO);
  reflectedLight.indirectSpecular *= mix(0.22, 1.12, alPedEdge) * alPedSculptAO;`
      );
    };
  }

  // =========================================================================
  // 4. PRE-SIMULATED VERLET ROYAL HYRULE BANNERS (RGBA Tattered Bottom Hem!)
  // =========================================================================
  const bannerSet = loadPBRSet('hyrule_banner_cloth', { flipY: true, wrap: THREE.ClampToEdgeWrapping });
  const hyruleBanner = makeVol({
    ...bannerSet,
    color: 0xffffff,
    roughness: 0.64,
    metalness: 0.22, // Embroidered gold Wingcrest & Triforce catches grazing cathedral sunbeams!
    normalScale: new THREE.Vector2(0.95, 0.95),
    emissive: new THREE.Color(0x3a321e),
    emissiveMap: bannerSet.map,
    emissiveIntensity: 0.72,
    giIntensity: 1.35,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    envMapIntensity: 0.85,
  });

  // =========================================================================
  // 5. HIGH-DENSITY MICRO-DEBRIS SCREE MATERIALS (giMode: 'volume' -> grounded in GI!)
  // =========================================================================
  const scree = {
    marbleTile: makeVol({
      color: 0xc9c1b2,
      roughness: 0.46,
      metalness: 0.02,
      envMapIntensity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    rubbleChunk: makeVol({
      color: 0x999082,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.20,
    }),
    plasterFlake: makeVol({
      color: 0xc8bfae,
      roughness: 0.90,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    pebble: makeVol({
      color: 0x80796f,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.22,
    }),
    leaf: makeVol({
      color: 0x6f7c3c,
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  };

  // Golden-Hour Sky Dome Texture
  const skyTexture = loadTex('golden_cathedral_sky.webp', {
    srgb: true,
    flipY: true,
    wrap: THREE.ClampToEdgeWrapping,
    aniso: 1,
  });

  function bindGIBake(bake) {
    if (!bake) return;
    for (let i = 0; i < afterlightMats.length; i++) {
      afterlightMats[i].userData?.afterlight?.bindGIBake?.(bake);
    }
  }

  function setPlanarReflect(tex) {
    arch.marbleFloor.userData?.afterlight?.setPlanarReflect?.(tex);
  }

  function dispose() {
    for (const tex of texCache.values()) tex.dispose();
    glbPedestalMarble.map.dispose();
    glbPedestalMarble.normalMap.dispose();
    glbPedestalMarble.roughnessMap.dispose();
    for (const m of afterlightMats) m.dispose();
    arch.roseGlass.dispose();
    arch.lancetEmerald.dispose();
    arch.lancetAmber.dispose();
    arch.lancetSapphire.dispose();
    arch.sideGlassEast.dispose();
    arch.sideGlassWest.dispose();
    glb.candle_wick.dispose();
    glb.foliage_tree_cards.dispose();
  }

  const texturesReady = Promise.all(texPromises);

  return {
    arch,
    glb,
    hyruleBanner,
    scree,
    skyTexture,
    afterlightMats,
    texturesReady,
    get texCount() { return texTotalCount; },
    bindGIBake,
    setPlanarReflect,
    dispose,
  };
}
