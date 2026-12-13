// cosmodrome/materials.js — Afterlight WebGL2 PBR Material & Texture Library for Cosmodrome Bay 4
// Wires high-res .webp PBR maps (cosmodrome_concrete_weathered, cosmodrome_rust_steel,
// cosmodrome_hazard_floor, cosmodrome_dust_sky + Temple 3x2 ivy_foliage_atlas) onto
// createAfterlightMaterial() with:
//   - Dual-layer C++ GI v2 lightmaps (giMode: 'lightmap') on static hangar concrete & steel
//   - 6-Face 3D Ambient-Cube + per-vertex aContactAO (giMode: 'volume', flipY = false!) on ALL Blender .glb assets
//   - Stochastic triGrid anti-tiling on vaulted concrete ceilings & monolithic walls
//   - Organic rainwater floor wetPatches beneath the broken skylight + weathered stencil & hazard curb textures!

import * as THREE from 'three';
import { createAfterlightMaterial } from '../engine/afterlight/afterlight-material.js';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';
import { FLOOR_WET_PATCHES, COSMODROME_LAYOUT } from './layout.js';

const COSMO_TEX_BASE = './assets/wave1-v2/tex';
const TEMPLE_TEX_BASE = './assets/temple-v2/tex';

// Deterministic PRNG for weathered industrial stencil & hazard canvas textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// High-res weathered industrial concrete & riveted-steel header plaque:
// "BAY 04 // BURAN-ENERGIA LAUNCH ASSEMBLY" + subtle Baikonur MIK-112 markings
function createBlastStencilTexture(aniso) {
  const w = 2048;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(404112);

  // Brutalist weathered concrete-steel base plate
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#444649');
  bg.addColorStop(0.5, '#555758');
  bg.addColorStop(1.0, '#3e4042');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle concrete aggregate noise & panel seam lines
  for (let i = 0; i < 4800; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 1 + rng() * 3.5;
    const v = 50 + Math.floor(rng() * 55);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},${0.06 + rng() * 0.10})`;
    ctx.fillRect(x, y, r, r);
  }

  // Dark weathered safety framing bands top & bottom
  ctx.fillStyle = 'rgba(205, 118, 34, 0.72)';
  ctx.fillRect(36, 26, w - 72, 12);
  ctx.fillRect(36, h - 38, w - 72, 12);

  // Rivet/anchor bolts along plate perimeter
  ctx.fillStyle = '#2b2c2e';
  for (let x = 70; x <= w - 70; x += 140) {
    for (const y of [62, h - 62]) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      // Subtle rust drip from each anchor bolt
      const dripLen = 20 + rng() * 65;
      const dg = ctx.createLinearGradient(x, y, x, y + dripLen);
      dg.addColorStop(0, 'rgba(110, 54, 24, 0.42)');
      dg.addColorStop(1, 'rgba(110, 54, 24, 0.0)');
      ctx.fillStyle = dg;
      ctx.fillRect(x - 4, y, 8, dripLen);
      ctx.fillStyle = '#2b2c2e';
    }
  }

  // Main weathered Soviet aerospace stencil typography (clean generous horizontal margins!)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(238, 230, 210, 0.90)';
  ctx.font = '700 66px "Space Grotesk", "Arial Black", sans-serif';
  ctx.fillText('BAY 04  //  BURAN-ENERGIA LAUNCH ASSEMBLY', w * 0.5, h * 0.44);

  // Secondary engineering stencil designation
  ctx.fillStyle = 'rgba(228, 154, 68, 0.80)';
  ctx.font = '600 30px "JetBrains Mono", monospace';
  ctx.fillText('MIK-112  ·  ORBITAL INTEGRATION HALL  ·  SECTOR 04-N  ·  ЦЕХ 04', w * 0.5, h * 0.72);

  // Weathering scuffs, vertical rain-soot streaks, and paint chipping across letters!
  for (let i = 0; i < 160; i++) {
    const sx = rng() * w;
    const sy = rng() * h * 0.4;
    const sw = 3 + rng() * 14;
    const sh = 60 + rng() * 240;
    const g = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, `rgba(28, 25, 22, ${0.12 + rng() * 0.16})`);
    g.addColorStop(1, 'rgba(28, 25, 22, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, sy, sw, sh);
  }
  for (let i = 0; i < 650; i++) {
    const x = 60 + rng() * (w - 120);
    const y = 70 + rng() * (h - 140);
    const rw = 2 + rng() * 11;
    const rh = 2 + rng() * 6;
    ctx.fillStyle = `rgba(74, 73, 70, ${0.25 + rng() * 0.45})`;
    ctx.fillRect(x, y, rw, rh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// High-res weathered industrial safety-yellow & charcoal-black hazard chevron curbing texture
function createHazardCurbTexture(aniso) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(90210);

  // Worn dusty ochre safety-yellow concrete base (desaturated photographic industrial yellow!)
  ctx.fillStyle = '#c89124';
  ctx.fillRect(0, 0, size, size);

  // Diagonal charcoal-black hazard chevrons (seamless 45-degree tiling!)
  ctx.fillStyle = '#202225';
  const stripeW = size / 8;
  for (let k = -size; k < size * 2; k += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + stripeW, 0);
    ctx.lineTo(k + stripeW - size, size);
    ctx.lineTo(k - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Heavy concrete chipping, tire scuffs & hydraulic oil grime so curbing looks genuinely aged
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 2 + rng() * 18;
    const h = 2 + rng() * 14;
    const concreteChip = rng() < 0.58;
    ctx.fillStyle = concreteChip
      ? `rgba(116, 112, 106, ${0.18 + rng() * 0.42})`
      : `rgba(26, 24, 22, ${0.14 + rng() * 0.34})`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Heavy woven Soviet olive-khaki waxed canvas fabric for Verlet draped equipment tarps
function createCanvasTarpTexture(aniso) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(77123);

  ctx.fillStyle = '#5d6149';
  ctx.fillRect(0, 0, size, size);

  // Cross-hatch heavy canvas weave
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(32,34,26,0.16)' : 'rgba(130,132,108,0.10)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(32,34,26,0.14)' : 'rgba(130,132,108,0.09)';
    ctx.fillRect(x, 0, 1, size);
  }
  // Stitched panel seams & dust smudges
  ctx.strokeStyle = 'rgba(36, 36, 28, 0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 24;
    ctx.fillStyle = rng() < 0.5
      ? `rgba(148, 134, 102, ${0.03 + rng() * 0.06})`
      : `rgba(30, 28, 22, ${0.04 + rng() * 0.07})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createCosmodromeMaterials(renderer, giBake = null, opts = {}) {
  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const maxAniso = Math.min(isMobile ? 2 : 8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
  const texCache = new Map();
  const texPromises = [];
  const ownedCanvasTex = [];
  const afterlightMats = [];
  let texLoadedCount = 0;
  let texTotalCount = 0;
  const onTexProgress = typeof opts.onTexProgress === 'function' ? opts.onTexProgress : null;

  function loadTex(baseUrl, filename, { srgb = true, flipY = true, wrap = THREE.RepeatWrapping, aniso = maxAniso } = {}) {
    const key = `${baseUrl}/${filename}|${srgb ? 1 : 0}|${flipY ? 1 : 0}|${wrap}`;
    if (texCache.has(key)) return texCache.get(key);
    texTotalCount++;
    let resolveTex;
    texPromises.push(new Promise((r) => { resolveTex = r; }));
    const settle = () => {
      texLoadedCount++;
      onTexProgress?.(texLoadedCount, texTotalCount, filename);
      resolveTex();
    };
    const tex = loadTextureQueued(`${baseUrl}/${filename}`, {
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

  function loadPBRSet(baseUrl, baseName, opts = {}) {
    const flipY = opts.flipY ?? true;
    const wrap = opts.wrap ?? THREE.RepeatWrapping;
    return {
      map: loadTex(baseUrl, `${baseName}.webp`, { srgb: true, flipY, wrap }),
      normalMap: loadTex(baseUrl, `${baseName}-n.webp`, { srgb: false, flipY, wrap }),
      roughnessMap: loadTex(baseUrl, `${baseName}-r.webp`, { srgb: false, flipY, wrap }),
    };
  }

  function makeAL(opts) {
    const m = createAfterlightMaterial({
      giBake,
      giIntensity: 1.48,
      giSkyScale: 1.24,
      giBounceScale: 1.58,
      envMapIntensity: 0.56,
      ...opts,
    });
    afterlightMats.push(m);
    return m;
  }

  // =========================================================================
  // 1. STATIC BRUTALIST ARCHITECTURE MATERIALS (giMode: 'lightmap', flipY = true)
  // =========================================================================
  const concreteSet = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_concrete_weathered', { flipY: true });
  const rustSet     = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_rust_steel',         { flipY: true });
  const floorSet    = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_hazard_floor',       { flipY: true });

  const stencilTex = createBlastStencilTexture(maxAniso);
  const hazardTex  = createHazardCurbTexture(maxAniso);
  const tarpTex    = createCanvasTarpTexture(maxAniso);
  ownedCanvasTex.push(stencilTex, hazardTex, tarpTex);

  const arch = {
    hangarFloor: makeAL({
      ...floorSet,
      color: 0xd8d5ce,
      roughness: 0.78,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.05, 1.05),
      giMode: 'lightmap',
      antiTile: false, // Preserve crisp expansion-joint slab grid!
      roundEdgeRadius: 0.014,
      edgeWearStrength: 0.10,
      dampHeight: 0.24,
      dampFloorY: 0.0,
      mossStrength: 0.06, // Subtle dry steppe dust/lichen specks along damp cracks
      mossColor: 0x3b442c,
      wetPatches: FLOOR_WET_PATCHES,
      wetStrength: 1.0,
      envMapIntensity: 0.56,
    }),

    trenchConcrete: makeAL({
      ...concreteSet,
      color: 0xa8a6a0,
      roughness: 0.84,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.15, 1.15),
      giMode: 'lightmap',
      antiTile: true,
      antiTileScale: 0.75,
      roundEdgeRadius: 0.022,
      edgeWearStrength: 0.12,
      dampHeight: 1.15, // Heavy dark damp capillary soak rising cleanly above trenchWaterY (-0.34m)!
      dampFloorY: COSMODROME_LAYOUT.trenchWaterY,
      streakStrength: 0.62,
      envMapIntensity: 0.36,
    }),

    hazardCurb: makeAL({
      map: hazardTex,
      normalMap: floorSet.normalMap,
      roughnessMap: floorSet.roughnessMap,
      color: 0xe8e0d0,
      roughness: 0.72,
      metalness: 0.04,
      normalScale: new THREE.Vector2(0.85, 0.85),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.024,
      edgeWearStrength: 0.20,
      dampHeight: 0.16,
      dampFloorY: 0.0,
      envMapIntensity: 0.42,
    }),

    brutalistConcrete: makeAL({
      ...concreteSet,
      color: 0xdad7d0,
      roughness: 0.88,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.18, 1.18),
      giMode: 'lightmap',
      antiTile: false, // Keeps authentic vertical Soviet board-formwork & tie-rod rust streaks vertical!
      roundEdgeRadius: 0.032,
      edgeWearStrength: 0.16,
      dampHeight: 1.75,
      dampFloorY: 0.0,
      streakStrength: 0.58,
      peelBlend: 0.18,
      peelColor: 0x625f58,
      envMapIntensity: 0.26,
    }),

    vaultConcrete: makeAL({
      ...concreteSet,
      color: 0xd0cec8,
      roughness: 0.90,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.12, 1.12),
      giMode: 'lightmap',
      antiTile: true, // Stochastic triGrid breaks up repetition across the colossal 48m vaulted roof!
      antiTileScale: 0.65,
      roundEdgeRadius: 0.028,
      edgeWearStrength: 0.14,
      streakStrength: 0.48,
      peelBlend: 0.20,
      peelColor: 0x5c5852,
      envMapIntensity: 0.22,
    }),

    rivetedSteel: makeAL({
      ...rustSet,
      color: 0xa2a6ac, // Sculpted oxidized steel blast doors & assembly cradles with clear rivet legibility!
      roughness: 0.56,
      metalness: 0.54,
      normalScale: new THREE.Vector2(1.15, 1.15),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.018,
      edgeWearStrength: 0.24,
      dampHeight: 0.95,
      dampFloorY: 0.0,
      streakStrength: 0.34,
      envMapIntensity: 0.96,
    }),

    craneOrange: makeAL({
      ...rustSet,
      color: 0xf07a32, // Iconic Soviet safety-orange weathered bridge crane double box-girder!
      roughness: 0.58,
      metalness: 0.34,
      normalScale: new THREE.Vector2(1.05, 1.05),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.022,
      edgeWearStrength: 0.20,
      streakStrength: 0.32,
      envMapIntensity: 0.64,
    }),

    blastStencil: makeAL({
      map: stencilTex,
      normalMap: concreteSet.normalMap,
      roughnessMap: concreteSet.roughnessMap,
      color: 0xf4f0e8,
      roughness: 0.80,
      metalness: 0.12,
      normalScale: new THREE.Vector2(0.55, 0.55),
      giMode: 'lightmap',
      antiTile: false,
      roundEdgeRadius: 0.0,
      envMapIntensity: 0.36,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),

    shadowShell: new THREE.MeshBasicMaterial({
      color: 0x101114,
      colorWrite: false,
      depthWrite: false,
    }),

    controlGlass: new THREE.MeshStandardMaterial({
      color: 0x18222a,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      envMapIntensity: 1.15,
    }),
  };

  // =========================================================================
  // 2. BLENDER 4.5 .GLB HERO PROP MATERIALS (flipY = false! giMode: 'volume' + Contact AO!)
  // =========================================================================
  const glbConcrete = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_concrete_weathered', { flipY: false });
  const glbRust     = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_rust_steel',         { flipY: false });
  const glbFloor    = loadPBRSet(COSMO_TEX_BASE, 'cosmodrome_hazard_floor',       { flipY: false });
  const glbIvy      = loadPBRSet(TEMPLE_TEX_BASE, 'ivy_foliage_atlas', { flipY: false, wrap: THREE.ClampToEdgeWrapping });

  const makeVol = (opts) => makeAL({
    giMode: 'volume',
    useContactAO: false, // Enabled per-mesh on 1:1 baked aContactAO attachment!
    roundEdgeRadius: 0.0,
    giIntensity: 1.45,
    giSkyScale: 1.0,
    giBounceScale: 1.0,
    ...opts,
  });

  const glb = {
    // --- Orbital Booster Stage (24m Energia/Buran Hero Centerpiece!) ---
    booster_white_paint: makeVol({
      normalMap: glbFloor.normalMap,
      roughnessMap: glbFloor.roughnessMap,
      color: 0xf2ede3, // Crisp aerospace thermal-white fuselage gleaming in afternoon steppe sun!
      roughness: 0.42,
      metalness: 0.16,
      normalScale: new THREE.Vector2(0.30, 0.30),
      streakStrength: 0.20,
      peelBlend: 0.07,
      peelColor: 0x8a8378,
      giIntensity: 1.55,
      envMapIntensity: 0.95,
    }),
    booster_orange_band: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xe45e20, // Authentic Soviet aerospace safety-orange interstage & tank stripe
      roughness: 0.46,
      metalness: 0.14,
      normalScale: new THREE.Vector2(0.40, 0.40),
      streakStrength: 0.20,
      giIntensity: 1.52,
      envMapIntensity: 0.80,
    }),
    booster_dark_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x6a727e, // Sculpted forged aerospace steel thrust bulkhead (readable metallic detail in shadows!)
      roughness: 0.42,
      metalness: 0.66,
      normalScale: new THREE.Vector2(0.60, 0.60),
      giIntensity: 1.65,
      envMapIntensity: 1.38,
    }),
    engine_bell_titanium: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xc8d2e2, // Heat-tempered regenerative-cooled titanium bells catching dramatic golden glints!
      roughness: 0.22,
      metalness: 0.88,
      normalScale: new THREE.Vector2(0.34, 0.34),
      giIntensity: 1.55,
      envMapIntensity: 1.85,
    }),
    cryo_pipe_metal: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xc2cad2,
      roughness: 0.26,
      metalness: 0.88,
      normalScale: new THREE.Vector2(0.30, 0.30),
      envMapIntensity: 1.32,
    }),

    // --- Overhead Safety-Orange Gantry Crane Hook Block ---
    crane_orange: makeVol({
      ...glbRust,
      color: 0xf47a2e,
      roughness: 0.52,
      metalness: 0.28,
      normalScale: new THREE.Vector2(0.85, 0.85),
      streakStrength: 0.24,
      giIntensity: 1.22,
      envMapIntensity: 0.74,
    }),
    crane_dark_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x464b52,
      roughness: 0.36,
      metalness: 0.88,
      normalScale: new THREE.Vector2(0.65, 0.65),
      envMapIntensity: 1.10,
    }),
    crane_cable: makeVol({
      color: 0x686d74,
      roughness: 0.42,
      metalness: 0.84,
      envMapIntensity: 0.95,
    }),

    // --- Scissor Lift Maintenance Platform (5.07m tall) ---
    lift_yellow_orange: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0xe69820,
      roughness: 0.50,
      metalness: 0.22,
      normalScale: new THREE.Vector2(0.55, 0.55),
      dampHeight: 0.36,
      streakStrength: 0.20,
      giIntensity: 1.18,
      envMapIntensity: 0.68,
    }),
    lift_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x626870,
      roughness: 0.42,
      metalness: 0.82,
      normalScale: new THREE.Vector2(0.65, 0.65),
      dampHeight: 0.30,
      envMapIntensity: 0.92,
    }),
    lift_rubber: makeVol({
      color: 0x222428,
      roughness: 0.86,
      metalness: 0.04,
      dampHeight: 0.22,
      envMapIntensity: 0.24,
    }),

    // --- Cryogenic LOX/LH2 Tank Manifold Skids ---
    tank_painted: makeVol({
      normalMap: glbConcrete.normalMap,
      roughnessMap: glbFloor.roughnessMap,
      color: 0xc5cec4, // Industrial Soviet pale sage-grey pressurized tank coating
      roughness: 0.56,
      metalness: 0.18,
      normalScale: new THREE.Vector2(0.42, 0.42),
      dampHeight: 0.45,
      streakStrength: 0.34,
      giIntensity: 1.15,
      envMapIntensity: 0.58,
    }),
    pipe_steel: makeVol({
      normalMap: glbRust.normalMap,
      roughnessMap: glbRust.roughnessMap,
      color: 0x9aa4ae,
      roughness: 0.34,
      metalness: 0.86,
      normalScale: new THREE.Vector2(0.45, 0.45),
      envMapIntensity: 1.12,
    }),
    valve_red: makeVol({
      color: 0xc22e24,
      roughness: 0.44,
      metalness: 0.22,
      envMapIntensity: 0.66,
    }),

    // --- Hangar Catwalk Trusses (Intact & Sheared Broken) ---
    truss_steel: makeVol({
      ...glbRust,
      color: 0x70757c,
      roughness: 0.56,
      metalness: 0.72,
      normalScale: new THREE.Vector2(0.95, 0.95),
      streakStrength: 0.28,
      giIntensity: 1.15,
      envMapIntensity: 0.74,
    }),
    rust_accent: makeVol({
      ...glbRust,
      color: 0x9a4d2a,
      roughness: 0.78,
      metalness: 0.40,
      normalScale: new THREE.Vector2(1.05, 1.05),
      envMapIntensity: 0.40,
    }),
    lamp_glow: new THREE.MeshStandardMaterial({
      color: 0xfff2d2,
      emissive: new THREE.Color(0xffb852),
      emissiveIntensity: 1.75,
      roughness: 0.22,
      metalness: 0.05,
    }),

    // --- Industrial Clutter: Oil Drums, Cable Reels, Tool Crates ---
    drum_rust: makeVol({
      ...glbRust,
      color: 0x8a543a,
      roughness: 0.68,
      metalness: 0.48,
      normalScale: new THREE.Vector2(0.90, 0.90),
      dampHeight: 0.32,
      envMapIntensity: 0.52,
    }),
    cable_black: makeVol({
      color: 0x202226,
      roughness: 0.58,
      metalness: 0.12,
      envMapIntensity: 0.42,
    }),
    crate_olive: makeVol({
      normalMap: glbFloor.normalMap,
      roughnessMap: glbFloor.roughnessMap,
      color: 0x566045,
      roughness: 0.72,
      metalness: 0.14,
      normalScale: new THREE.Vector2(0.55, 0.55),
      dampHeight: 0.28,
      giIntensity: 1.15,
      envMapIntensity: 0.38,
    }),
    wood_spool: makeVol({
      normalMap: glbConcrete.normalMap,
      roughnessMap: glbConcrete.roughnessMap,
      color: 0x9a7d58,
      roughness: 0.86,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.65, 0.65),
      dampHeight: 0.30,
      envMapIntensity: 0.24,
    }),

    // --- Reusable Botanical Climbing Ivy from Temple (3x2 RGBA Alpha-Cutout Atlas!) ---
    ivy_stem: makeVol({
      color: 0x524938,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
    foliage_ivy_cards: makeVol({
      ...glbIvy,
      color: 0xe6f0d4,
      roughness: 0.58,
      metalness: 0.0,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      normalScale: new THREE.Vector2(0.70, 0.70),
      emissive: new THREE.Color(0x16260c), // Subtle backlit leaf translucency in steppe sunlight!
      emissiveIntensity: 0.30,
      giIntensity: 1.38,
      envMapIntensity: 0.32,
    }),
  };

  // =========================================================================
  // 3. VERLET DRAPED CANVAS TARP & HIGH-DENSITY MICRO-DEBRIS SCREE MATERIALS
  // =========================================================================
  const drapedTarp = makeVol({
    map: tarpTex,
    normalMap: concreteSet.normalMap,
    roughnessMap: concreteSet.roughnessMap,
    color: 0xd8d2c0,
    roughness: 0.86,
    metalness: 0.02,
    normalScale: new THREE.Vector2(0.45, 0.45),
    dampHeight: 0.22,
    side: THREE.DoubleSide,
    giIntensity: 1.20,
    envMapIntensity: 0.26,
  });

  const scree = {
    concreteChunk: makeVol({
      color: 0x8f8c84,
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.20,
    }),
    concreteSlab: makeVol({
      color: 0xa4a096,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.26,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    rebarBolt: makeVol({
      color: 0x6e432d,
      roughness: 0.62,
      metalness: 0.76,
      envMapIntensity: 0.58,
    }),
    plasterChip: makeVol({
      color: 0xbcb6aa,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    steppeLeaf: makeVol({
      color: 0x8a7242, // Dry wind-blown golden-ochre Kazakhstan steppe leaves & twigs!
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.20,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  };

  // Kazakhstan Steppe Golden-Afternoon Sky Dome Texture (1344x756)
  const skyTexture = loadTex(COSMO_TEX_BASE, 'cosmodrome_dust_sky.webp', {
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

  function setFloorPlanarReflect(tex) {
    arch.hangarFloor.userData?.afterlight?.setPlanarReflect?.(tex);
  }

  function dispose() {
    for (const tex of texCache.values()) tex.dispose();
    for (const tex of ownedCanvasTex) tex.dispose();
    for (const m of afterlightMats) m.dispose();
    arch.shadowShell.dispose();
    arch.controlGlass.dispose();
    glb.lamp_glow.dispose();
  }

  const texturesReady = Promise.all(texPromises);

  return {
    arch,
    glb,
    drapedTarp,
    scree,
    skyTexture,
    afterlightMats,
    texturesReady,
    get texCount() { return texTotalCount; },
    bindGIBake,
    setFloorPlanarReflect,
    dispose,
  };
}
