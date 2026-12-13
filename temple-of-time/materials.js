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
      giSkyScale: 1.15,
      giBounceScale: 1.48,
      envMapIntensity: 0.48,
      ...opts,
    });
    afterlightMats.push(m);
    return m;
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
      color: 0xf0e8da,
      roughness: 0.62,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.80, 0.80),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.022,
      edgeWearStrength: 0.16,
      dampHeight: 0.16,
      dampFloorY: 0.0,
      mossStrength: 0.14,
      mossColor: 0x2b3d20,
      envMapIntensity: 0.58,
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

  // =========================================================================
  // 2. BACKLIT STAINED-GLASS MATERIALS (Radiant HDR jewel glow + subtle bloom!)
  // =========================================================================
  const roseTex = loadPBRSet('rose_window_triforce', { flipY: true, wrap: THREE.ClampToEdgeWrapping });
  const lancetTex = loadPBRSet('lancet_sage_glass', { flipY: true, wrap: THREE.ClampToEdgeWrapping });

  const makeStainedGlass = (texSet, emissiveTint, emissiveIntensity, alphaTest = 0.0) =>
    new THREE.MeshStandardMaterial({
      map: texSet.map,
      normalMap: texSet.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: texSet.roughnessMap,
      roughness: 0.22,
      metalness: 0.08,
      emissive: new THREE.Color(emissiveTint),
      emissiveMap: texSet.map,
      emissiveIntensity,
      alphaTest,
      side: THREE.DoubleSide,
      envMapIntensity: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

  arch.roseGlass      = makeStainedGlass(roseTex,   0xffe6b0, 3.10, 0.32);
  arch.lancetEmerald  = makeStainedGlass(lancetTex, 0xd8ffe6, 2.35);
  arch.lancetAmber    = makeStainedGlass(lancetTex, 0xffe4a8, 2.85);
  arch.lancetSapphire = makeStainedGlass(lancetTex, 0xd0e6ff, 2.40);
  arch.sideGlassEast  = makeStainedGlass(lancetTex, 0xffe0a4, 2.25);
  arch.sideGlassWest  = makeStainedGlass(lancetTex, 0xb8d4f4, 1.10);

  // =========================================================================
  // 3. BLENDER .GLB HERO ASSET MATERIALS (flipY = false! giMode: 'volume' + Contact AO!)
  // =========================================================================
  const glbAshlar = loadPBRSet('limestone_ashlar', { flipY: false });
  const glbFresco = loadPBRSet('peeling_fresco_stone', { flipY: false });
  const glbTrim   = loadPBRSet('mossy_stone_trim', { flipY: false });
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
    pedestal_stone: makeVol({
      ...glbTrim,
      color: 0xdfd9cc,
      roughness: 0.76,
      normalScale: new THREE.Vector2(1.15, 1.15),
      dampHeight: 0.35,
      dampFloorY: 0.84,
      mossStrength: 0.24,
      mossColor: 0x2d4120,
      envMapIntensity: 0.45,
    }),
    sword_blade_steel: makeVol({
      color: 0xeaf2fc,
      roughness: 0.13,
      metalness: 0.92,
      envMapIntensity: 1.65,
    }),
    sword_hilt_blue: makeVol({
      ...glbGold,
      color: 0x3b76e8,
      roughness: 0.25,
      metalness: 0.48,
      normalScale: new THREE.Vector2(0.55, 0.55),
      emissive: new THREE.Color(0x0c1f48),
      emissiveIntensity: 0.42,
      envMapIntensity: 1.45,
    }),
    sword_gold: makeVol({
      ...glbGold,
      color: 0xfad672,
      roughness: 0.22,
      metalness: 0.86,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 1.45,
    }),
    sword_grip: makeVol({
      ...glbOak,
      color: 0x267456,
      roughness: 0.52,
      metalness: 0.08,
      envMapIntensity: 0.55,
    }),
    stone_emerald: makeVol({
      color: 0x20d674,
      roughness: 0.12,
      metalness: 0.08,
      emissive: new THREE.Color(0x16cc64),
      emissiveIntensity: 1.45,
      envMapIntensity: 1.2,
    }),
    stone_ruby: makeVol({
      color: 0xe6293d,
      roughness: 0.12,
      metalness: 0.08,
      emissive: new THREE.Color(0xdc2234),
      emissiveIntensity: 1.45,
      envMapIntensity: 1.2,
    }),
    stone_sapphire: makeVol({
      color: 0x2e86ff,
      roughness: 0.12,
      metalness: 0.08,
      emissive: new THREE.Color(0x267eff),
      emissiveIntensity: 1.55,
      envMapIntensity: 1.2,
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
      color: 0x241c14,
      emissive: new THREE.Color(0xffbe55),
      emissiveIntensity: 3.4,
      roughness: 0.8,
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
      color: 0xe2ebd0,
      roughness: 0.68,
      metalness: 0.0,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x283614), // Subtle sunlit leaf translucency!
      emissiveIntensity: 0.32,
      envMapIntensity: 0.35,
    }),
  };

  // =========================================================================
  // 4. PRE-SIMULATED VERLET ROYAL HYRULE BANNERS (RGBA Tattered Bottom Hem!)
  // =========================================================================
  const bannerSet = loadPBRSet('hyrule_banner_cloth', { flipY: true, wrap: THREE.ClampToEdgeWrapping });
  const hyruleBanner = makeVol({
    ...bannerSet,
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.16, // Embroidered gold Wingcrest & Triforce catches grazing cathedral light!
    normalScale: new THREE.Vector2(0.95, 0.95),
    emissive: new THREE.Color(0x161d2e),
    emissiveIntensity: 0.35,
    giIntensity: 1.55,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    envMapIntensity: 0.68,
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
