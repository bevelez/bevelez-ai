// KOMOREBI v2 — Afterlight WebGL2 PBR Material Library
// Loads all 34 high-res .webp PBR maps from assets/komorebi-v2/tex/ and builds
// dual-layer C++ GI v2 lightmapped architectural materials + 6-face ambient-cube GLB materials.

import * as THREE from 'three';
import {
  createAfterlightMaterial,
  updateAfterlightMaterials,
} from '../engine/afterlight/afterlight-material.js';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { DECK_WET_PATCHES, SUN_CONFIG } from './config.js';

const TEX_BASE = './assets/komorebi-v2/tex';

export function createKomorebiMaterials(renderer, opts = {}) {
  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const maxAniso = Math.min(isMobile ? 2 : 8, renderer.capabilities?.getMaxAnisotropy?.() ?? 4);
  const texCache = new Map();
  const texPromises = [];
  const allMaterials = [];
  let texLoadedCount = 0;
  let texTotalCount = 0;
  const onTexProgress = typeof opts.onTexProgress === 'function' ? opts.onTexProgress : null;

  function loadTex(filename, texOpts = {}) {
    const flipY = texOpts.flipY ?? true;
    const isColor = texOpts.isColor ?? true;
    const clamp = texOpts.clamp ?? false;
    const key = `${filename}|${flipY ? 1 : 0}|${isColor ? 1 : 0}|${clamp ? 1 : 0}`;
    if (texCache.has(key)) return texCache.get(key);

    texTotalCount++;
    let resolveTex;
    texPromises.push(new Promise((r) => { resolveTex = r; }));
    const settle = () => {
      texLoadedCount++;
      onTexProgress?.(texLoadedCount, texTotalCount, filename);
      resolveTex();
    };
    const wrap = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    const tex = loadTextureQueued(`${TEX_BASE}/${filename}`, {
      srgb: isColor,
      flipY,
      wrapS: wrap,
      wrapT: wrap,
      anisotropy: maxAniso,
      onLoad: settle,
      onError: settle,
    });
    texCache.set(key, tex);
    return tex;
  }

  function loadPBR(baseName, opts = {}) {
    const flipY = opts.flipY ?? true;
    const clamp = opts.clamp ?? false;
    return {
      map: loadTex(`${baseName}.webp`, { flipY, isColor: true, clamp }),
      normalMap: loadTex(`${baseName}-n.webp`, { flipY, isColor: false, clamp }),
      roughnessMap: loadTex(`${baseName}-r.webp`, { flipY, isColor: false, clamp }),
    };
  }

  function reg(mat) {
    allMaterials.push(mat);
    return mat;
  }

  const probeMin = SUN_CONFIG.probeMin;
  const probeMax = SUN_CONFIG.probeMax;

  // =========================================================================
  // 1. Static Lightmapped Architecture Materials (giMode: 'lightmap')
  // =========================================================================
  const basaltTex = loadPBR('basalt_wet_slate', { flipY: true });
  const graniteTex = loadPBR('granite_moss_lantern', { flipY: true });
  const shikkuiTex = loadPBR('shikkui_plaster_worn', { flipY: true });
  const yakisugiTex = loadPBR('yakisugi_cedar', { flipY: true });
  const hinokiTex = loadPBR('hinoki_bucket_wood', { flipY: true });
  const tatamiTex = loadPBR('tatami_woven_aged', { flipY: true });

  const arch = {
    basalt_deck: reg(createAfterlightMaterial({
      ...basaltTex,
      color: 0xd0d4d8,
      roughness: 0.64,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.15, 1.15),
      envMapIntensity: 0.95,
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.90,
      roundEdgeRadius: 0.012,
      edgeWearStrength: 0.14,
      dampHeight: 0.38,
      dampFloorY: 0.0,
      mossStrength: 0.22,
      mossColor: 0x263b1c,
      wetPatches: DECK_WET_PATCHES,
      wetStrength: 0.88,
      giSkyScale: 1.15,
      giBounceScale: 1.45,
      probeMin,
      probeMax,
    })),

    granite_coping: reg(createAfterlightMaterial({
      ...graniteTex,
      color: 0xd4d2cc,
      roughness: 0.80,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.25, 1.25),
      envMapIntensity: 0.70,
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.85,
      roundEdgeRadius: 0.018,
      edgeWearStrength: 0.18,
      dampHeight: 0.52,
      dampFloorY: 0.0,
      mossStrength: 0.44,
      mossColor: 0x2b421e,
      giSkyScale: 1.15,
      giBounceScale: 1.45,
      probeMin,
      probeMax,
    })),

    shikkui_plaster: reg(createAfterlightMaterial({
      ...shikkuiTex,
      color: 0xf4ece0,
      roughness: 0.90,
      metalness: 0.0,
      normalScale: new THREE.Vector2(1.05, 1.05),
      envMapIntensity: 0.45,
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.72,
      roundEdgeRadius: 0.008,
      edgeWearStrength: 0.08,
      dampHeight: 0.92,
      dampFloorY: 0.24,
      streakStrength: 0.38,
      peelBlend: 0.22,
      peelColor: 0x8e7d64,
      giSkyScale: 1.15,
      giBounceScale: 1.48,
      probeMin,
      probeMax,
    })),

    yakisugi_timber: reg(createAfterlightMaterial({
      ...yakisugiTex,
      color: 0xbaa898,
      roughness: 0.76,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.20, 1.20),
      envMapIntensity: 0.65,
      giMode: 'lightmap',
      antiTile: false, // Preserve authentic vertical timber grain
      roundEdgeRadius: 0.011,
      edgeWearStrength: 0.16,
      dampHeight: 0.50,
      dampFloorY: 0.24,
      giSkyScale: 1.20,
      giBounceScale: 1.65,
      probeMin,
      probeMax,
    })),

    hinoki_trim: reg(createAfterlightMaterial({
      ...hinokiTex,
      color: 0xe6cfa8,
      roughness: 0.62,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 0.68,
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.009,
      edgeWearStrength: 0.12,
      dampHeight: 0.30,
      dampFloorY: 0.24,
      probeMin,
      probeMax,
    })),

    tatami_mats: reg(createAfterlightMaterial({
      ...tatamiTex,
      color: 0xe4dbb8,
      roughness: 0.86,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.95, 0.95),
      envMapIntensity: 0.35,
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.004,
      edgeWearStrength: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      probeMin,
      probeMax,
    })),

    tatami_heri: reg(createAfterlightMaterial({
      color: 0x1d212c,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.30,
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.003,
      edgeWearStrength: 0.04,
      probeMin,
      probeMax,
    })),

    courtyard_earth: reg(createAfterlightMaterial({
      ...graniteTex,
      color: 0x627354,
      roughness: 0.94,
      metalness: 0.0,
      normalScale: new THREE.Vector2(1.30, 1.30),
      envMapIntensity: 0.32,
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.80,
      roundEdgeRadius: 0.005,
      edgeWearStrength: 0.04,
      dampHeight: 0.45,
      dampFloorY: 0.0,
      mossStrength: 0.82,
      mossColor: 0x28411b,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
      probeMin,
      probeMax,
    })),

    // Volume-lit wet dark volcanic granite boulders topped with lush velvet emerald Kyoto moss!
    moss_boulders: reg(createAfterlightMaterial({
      ...graniteTex,
      color: 0x5c625a,
      roughness: 0.50,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.85, 1.85),
      envMapIntensity: 1.18,
      giMode: 'volume',
      antiTile: true,
      antiTileScale: 0.92,
      roundEdgeRadius: 0.008,
      dampHeight: 0.62,
      dampFloorY: 0.0,
      mossStrength: 0.98,
      mossColor: 0x26541b,
      useContactAO: false,
      probeMin,
      probeMax,
    })),
  };

  // Refine basalt deck wetPatches into organic WESTLINE-style rain-slicked slate puddles
  // (multi-scale noise edge dissolution + 5-tap softened MSAA planar reflection lookup, zero engine edits!)
  const origBasaltCompile = arch.basalt_deck.onBeforeCompile;
  arch.basalt_deck.customProgramCacheKey = () => 'afterlight_v2_komorebi_basalt_puddles_1';
  arch.basalt_deck.onBeforeCompile = (shader, r) => {
    origBasaltCompile(shader, r);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        `float microBreak = (alFbm2(xz * 1.45 + vec2(-2.3, 5.1)) - 0.5) * 0.24;
  float f = field + microBreak;

  waterMask = smoothstep(0.04, 0.24, f) * upMask;
  dampRim = smoothstep(-0.22, 0.08, f) * upMask;`,
        `float microBreak = (alFbm2(xz * 1.35 + vec2(-2.3, 5.1)) - 0.5) * 0.38
                         + (alFbm2(xz * 4.40 + vec2(8.7, -3.9)) - 0.5) * 0.22;
  float f = field + microBreak;

  waterMask = smoothstep(-0.02, 0.36, f) * upMask;
  waterMask *= smoothstep(0.18, 0.58, alFbm2(xz * 2.15 + vec2(-6.1, 2.4)));
  dampRim = smoothstep(-0.34, 0.14, f) * upMask;`
      )
      .replace(
        `float w1 = sin(xz.x * 7.0 + time * 1.3) * cos(xz.y * 6.5 - time * 1.1) * 0.008;
    float w2 = cos(xz.x * 5.8 - time * 0.9) * sin(xz.y * 7.4 + time * 1.4) * 0.008;
    rippleN = normalize(vec3(rGrad.x * 0.085 + w1, 1.0, rGrad.y * 0.085 + w2));`,
        `float w1 = sin(xz.x * 8.5 + time * 1.3) * cos(xz.y * 7.8 - time * 1.1) * 0.016
                 + (alFbm2(xz * 6.5 + vec2(time * 0.2, -time * 0.15)) - 0.5) * 0.028;
    float w2 = cos(xz.x * 7.2 - time * 0.9) * sin(xz.y * 8.9 + time * 1.4) * 0.016
                 + (alFbm2(xz * 6.5 + vec2(-time * 0.18, time * 0.22) + 11.3) - 0.5) * 0.028;
    rippleN = normalize(vec3(rGrad.x * 0.115 + w1, 1.0, rGrad.y * 0.115 + w2));`
      )
      .replace(
        `if (alWaterMask > 0.005 && uHasPlanarReflect > 0.5) {
  vec2 alReflUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  alReflUv += alRippleN.xz * (0.024 * alWaterMask);
  vec3 alReflCol = texture2D(tPlanarReflect, clamp(alReflUv, vec2(0.002), vec2(0.998))).rgb;
  vec3 alViewW = normalize(cameraPosition - vAlWorldPos);
  float alFresnel = 0.02 + 0.98 * pow(clamp(1.0 - max(dot(alWorldBumpN, alViewW), 0.0), 0.0, 1.0), 5.0);
  float alReflMix = clamp((0.18 + 0.82 * alFresnel) * alWaterMask * uWetStrength, 0.0, 0.92);
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, alReflCol, alReflMix);
}`,
        `if (alWaterMask > 0.005 && uHasPlanarReflect > 0.5) {
  vec2 alReflUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  alReflUv += alRippleN.xz * (0.036 * alWaterMask) + alWorldBumpN.xz * 0.012;
  vec2 alTap = 2.2 / max(uResolution, vec2(1.0));
  vec3 r0 = texture2D(tPlanarReflect, clamp(alReflUv, vec2(0.003), vec2(0.997))).rgb;
  vec3 r1 = texture2D(tPlanarReflect, clamp(alReflUv + vec2( alTap.x,  alTap.y), vec2(0.003), vec2(0.997))).rgb;
  vec3 r2 = texture2D(tPlanarReflect, clamp(alReflUv + vec2(-alTap.x,  alTap.y), vec2(0.003), vec2(0.997))).rgb;
  vec3 r3 = texture2D(tPlanarReflect, clamp(alReflUv + vec2( alTap.x, -alTap.y), vec2(0.003), vec2(0.997))).rgb;
  vec3 r4 = texture2D(tPlanarReflect, clamp(alReflUv + vec2(-alTap.x, -alTap.y), vec2(0.003), vec2(0.997))).rgb;
  vec3 alReflCol = r0 * 0.36 + (r1 + r2 + r3 + r4) * 0.16;
  alReflCol = alReflCol / (vec3(1.0) + max(alReflCol, vec3(0.0)) * 0.38);
  vec3 alViewW = normalize(cameraPosition - vAlWorldPos);
  float alFresnel = 0.02 + 0.98 * pow(clamp(1.0 - max(dot(alWorldBumpN, alViewW), 0.0), 0.0, 1.0), 4.5);
  float alSoftMask = smoothstep(0.0, 0.92, alWaterMask);
  float alReflMix = clamp((0.10 + 0.78 * alFresnel) * alSoftMask * uWetStrength, 0.0, 0.78);
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, alReflCol, alReflMix);
}`
      );
  };

  // =========================================================================
  // 2. Blender .glb Hero Asset Materials (giMode: 'volume', flipY: false!)
  // =========================================================================
  const glbYakisugi  = loadPBR('yakisugi_cedar',        { flipY: false });
  const glbVermilion = loadPBR('vermilion_lacquer_aged',{ flipY: false });
  const glbKawara    = loadPBR('kawara_roof_tiles',     { flipY: false });
  const glbGranite   = loadPBR('granite_moss_lantern',  { flipY: false });
  const glbBasalt    = loadPBR('basalt_wet_slate',      { flipY: false });
  const glbWashi     = loadPBR('shoji_washi_paper',     { flipY: false });
  const glbHinoki    = loadPBR('hinoki_bucket_wood',    { flipY: false });
  const glbMaple     = loadPBR('maple_leaf_atlas',      { flipY: false, clamp: true });
  const glbBamboo    = loadPBR('bamboo_moss_atlas',     { flipY: true,  clamp: true });

  const makeVol = (opts) => reg(createAfterlightMaterial({
    giMode: 'volume',
    useContactAO: false, // Enabled automatically when contact_ao.bin.gz attaches aContactAO!
    roundEdgeRadius: 0.002,
    edgeWearStrength: 0.06,
    probeMin,
    probeMax,
    ...opts,
  }));

  const glb = {
    torii_stone_base: makeVol({
      ...glbGranite,
      color: 0xbcbab2,
      roughness: 0.84,
      normalScale: new THREE.Vector2(1.15, 1.15),
      dampHeight: 0.46,
      dampFloorY: 0.0,
      mossStrength: 0.48,
      mossColor: 0x2b431d,
    }),
    torii_vermilion: makeVol({
      ...glbVermilion,
      color: 0xf4e4dc,
      roughness: 0.54,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.10, 1.10),
      envMapIntensity: 0.90,
      dampHeight: 0.52,
      dampFloorY: 0.0,
    }),
    torii_dark_cap: makeVol({
      ...glbYakisugi,
      color: 0x5c5b60,
      roughness: 0.58,
      metalness: 0.08,
      envMapIntensity: 0.85,
    }),
    torii_bronze: makeVol({
      color: 0x6f5a38,
      roughness: 0.36,
      metalness: 0.80,
      envMapIntensity: 1.20,
    }),

    maple_bark: makeVol({
      ...glbYakisugi,
      color: 0x9b897a,
      roughness: 0.90,
      normalScale: new THREE.Vector2(1.30, 1.30),
      mossStrength: 0.32,
      mossColor: 0x2b421c,
      dampHeight: 0.55,
      dampFloorY: 0.0,
    }),
    maple_foliage_cards: makeVol({
      ...glbMaple,
      color: 0xfff2e6,
      roughness: 0.48,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.88, 0.88),
      emissive: 0x821e06,
      emissiveIntensity: 0.52, // Vivid backlit crimson/amber autumn subsurface translucency!
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      envMapIntensity: 0.82,
      roundEdgeRadius: 0.0,
    }),

    lantern_granite: makeVol({
      ...glbGranite,
      color: 0xd0cec6,
      roughness: 0.82,
      normalScale: new THREE.Vector2(1.25, 1.25),
      dampHeight: 0.44,
      dampFloorY: 0.0,
      mossStrength: 0.44,
      mossColor: 0x2d451e,
    }),
    lantern_moss: makeVol({
      color: 0x3b5825,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.28,
    }),
    lantern_flame_core: makeVol({
      color: 0xffdc92,
      emissive: 0xff9a34,
      emissiveIntensity: 5.5,
      roughness: 0.25,
      roundEdgeRadius: 0.0,
    }),

    cedar_dark: makeVol({
      ...glbYakisugi,
      color: 0x9a897a,
      roughness: 0.78,
      normalScale: new THREE.Vector2(1.10, 1.10),
    }),
    kawara_tile: makeVol({
      ...glbKawara,
      color: 0xc2c6cc,
      roughness: 0.52,
      metalness: 0.10,
      normalScale: new THREE.Vector2(1.20, 1.20),
      envMapIntensity: 1.05,
      mossStrength: 0.26,
      mossColor: 0x2d451d,
    }),
    roof_moss: makeVol({
      color: 0x364f22,
      roughness: 0.94,
      metalness: 0.0,
    }),

    hinoki_wood: makeVol({
      ...glbHinoki,
      color: 0xf4e0be,
      roughness: 0.54,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.90, 0.90),
      dampHeight: 0.28,
      dampFloorY: 0.20,
    }),
    copper_band: makeVol({
      color: 0xd68c54,
      roughness: 0.30,
      metalness: 0.88,
      envMapIntensity: 1.35,
    }),

    granite_wet: makeVol({
      ...glbBasalt,
      color: 0x868a86,
      roughness: 0.56,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.55, 1.55),
      envMapIntensity: 0.68,
      dampHeight: 0.72,
      dampFloorY: 0.0,
      mossStrength: 0.54,
      mossColor: 0x243e18,
    }),
    bamboo_aged: makeVol({
      color: 0x89944e,
      roughness: 0.44,
      metalness: 0.02,
      envMapIntensity: 0.75,
    }),
    hemp_rope: makeVol({
      color: 0x362b22,
      roughness: 0.95,
      metalness: 0.0,
    }),

    washi_paper: makeVol({
      ...glbWashi,
      color: 0xfff0d4,
      emissive: 0xffa64a,
      emissiveIntensity: 2.55,
      roughness: 0.80,
      side: THREE.DoubleSide,
      roundEdgeRadius: 0.0,
    }),
    lacquer_black: makeVol({
      color: 0x171413,
      roughness: 0.22,
      metalness: 0.14,
      envMapIntensity: 1.25,
    }),

    cedar_frame: makeVol({
      ...glbHinoki,
      color: 0x8e6644,
      roughness: 0.68,
      normalScale: new THREE.Vector2(0.95, 0.95),
    }),
    shoji_paper: makeVol({
      ...glbWashi,
      color: 0xfff8ec,
      emissive: 0xffcf82,
      emissiveIntensity: 1.05,
      roughness: 0.84,
      side: THREE.DoubleSide,
      roundEdgeRadius: 0.0,
      contactAoStrength: 0.10,
    }),

    koi_scales: makeVol({
      color: 0xe84a22,
      roughness: 0.22,
      metalness: 0.06,
      envMapIntensity: 1.1,
      side: THREE.DoubleSide,
      roundEdgeRadius: 0.0,
    }),
  };

  // =========================================================================
  // 3. Organic Scree, Fallen Leaves, Ferns & Draped Linen Towel Materials
  // =========================================================================
  const extras = {
    fallenLeaves: makeVol({
      ...glbMaple,
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.75, 0.75),
      emissive: 0x380d04,
      emissiveIntensity: 0.16,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roundEdgeRadius: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    fernFoliage: makeVol({
      ...glbBamboo,
      color: 0xcce8b0,
      roughness: 0.52,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.95, 0.95),
      emissive: 0x1b340c,
      emissiveIntensity: 0.24,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      envMapIntensity: 0.62,
      roundEdgeRadius: 0.0,
    }),
    wetPebbles: makeVol({
      ...glbBasalt,
      color: 0x585d60,
      roughness: 0.28,
      metalness: 0.05,
      envMapIntensity: 1.15,
      roundEdgeRadius: 0.0,
    }),
    mossChunks: makeVol({
      ...glbGranite,
      color: 0x626b5c,
      roughness: 0.62,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.45, 1.45),
      dampHeight: 0.55,
      dampFloorY: 0.0,
      mossStrength: 0.92,
      mossColor: 0x28551b,
      envMapIntensity: 0.88,
      roundEdgeRadius: 0.0,
    }),
    plasterChips: makeVol({
      ...loadPBR('shikkui_plaster_worn', { flipY: true }),
      color: 0xe0d6c4,
      roughness: 0.90,
      side: THREE.DoubleSide,
      roundEdgeRadius: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    linenTowel: makeVol({
      ...loadPBR('shoji_washi_paper', { flipY: true }),
      color: 0xf0e7d6,
      roughness: 0.92,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.65, 0.65),
      side: THREE.DoubleSide,
      roundEdgeRadius: 0.0,
    }),
  };

  const skyTexture = loadTex('kyoto_autumn_sky.webp', { flipY: true, isColor: true, clamp: false });

  function bindGIBake(giBake) {
    for (let i = 0; i < allMaterials.length; i++) {
      allMaterials[i].userData?.afterlight?.bindGIBake?.(giBake);
    }
  }

  function setPlanarReflect(tex) {
    arch.basalt_deck.userData?.afterlight?.setPlanarReflect?.(tex);
  }

  function update(state) {
    updateAfterlightMaterials(allMaterials, state);
  }

  function registerMaterial(mat) {
    return reg(mat);
  }

  const texturesReady = Promise.all(texPromises);

  return {
    arch,
    glb,
    extras,
    skyTexture,
    allMaterials,
    texturesReady,
    get texCount() { return texTotalCount; },
    bindGIBake,
    setPlanarReflect,
    update,
    registerMaterial,
  };
}
