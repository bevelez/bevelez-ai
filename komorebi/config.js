// KOMOREBI v2 — Master Shared Configuration & Deterministic Asset Manifest
// Shared identically between Offline C++20 GI v2 Baker (Apple JSC) and Runtime WebGL2 Showcase.

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// Golden-hour Kyoto autumn afternoon sun slicing diagonally through the open skylight bays,
// backlighting the eastern shoji veranda, and illuminating the vermilion Torii & crimson maples.
export const SUN_CONFIG = {
  sunDir: norm3(0.60, 0.52, 0.61), // ~31.3 deg elevation, SE azimuth -> diagonal sunbeams into bathhouse!
  sunRadiance: [9.4, 6.4, 3.5],    // Warm golden Kyoto sun irradiance (linear HDR)
  skyZenith: [0.22, 0.42, 0.86],   // Crisp post-rain cerulean zenith for cool-shadow contrast
  skyHorizon: [0.96, 0.72, 0.48],  // Golden autumn horizon glow matching kyoto_autumn_sky.webp
  skyGround: [0.14, 0.11, 0.08],
  sunAngularRadius: 0.022,
  // 32x16x32 6-face ambient-cube volume covering the entire bathhouse, pond, maples & shrine approach
  probeDims: [32, 16, 32],
  probeMin: [-12.0, -1.0, -10.5],
  probeMax: [12.0, 8.2, 18.5],
  lmWidth: 2048,
  lmHeight: 2048,
  lmSamples: 256,
  probeSamples: 128,
  maxBounces: 5,
  contactSamples: 80,
};

// Shared architectural layout bounds (meters, Y-up, water datum Y = 0.00)
export const LAYOUT = {
  waterY: 0.0,
  deckY: 0.24,
  engawaY: 0.56,
  courtyardY: 0.14,
  sanctuaryY: 0.34,
  // Interior sunken onsen soaking pool
  pool: { minX: -3.4, maxX: 3.6, minZ: -6.8, maxZ: -1.0, floorY: -0.68 },
  // Exterior courtyard mirror koi pond
  pond: { minX: -8.6, maxX: 8.6, minZ: 3.6, maxZ: 10.6, floorY: -0.58 },
  // Walkable player bounds
  bounds: { minX: -10.4, maxX: 10.4, minY: 1.55, maxY: 3.4, minZ: -8.3, maxZ: 16.4 },
};

// Organic wet rainwater / onsen splash puddles on the bath deck & courtyard flagstones [cx, cz, rx, rz]
// Overlapping irregular multi-lobe clusters blend naturally into damp dark basalt seams!
export const DECK_WET_PATCHES = [
  [-2.35, -0.15, 0.95, 0.62],
  [-1.55,  0.42, 0.88, 0.58],
  [ 1.35, -0.25, 1.05, 0.55],
  [ 2.15,  0.35, 0.82, 0.52],
  [-4.35, -3.20, 0.95, 1.35],
  [ 0.10,  1.45, 1.25, 0.68],
  [-4.10,  2.75, 1.15, 0.88],
  [ 0.15, 11.45, 1.55, 0.95],
];

// 4 Curated Photographic Viewpoints for Universal Camera UI (1-4 keys & Entry Bar)
export const VIEWPOINTS = [
  {
    id: 'onsen-hall',
    label: 'Onsen Hall',
    position: [-3.25, 1.76, -5.65],
    lookAt: [1.10, 1.72, 5.40],
    focusDist: 6.8,
  },
  {
    id: 'courtyard-torii',
    label: 'Torii Pond',
    position: [-2.45, 1.66, 2.38],
    lookAt: [0.25, 1.98, 12.20],
    focusDist: 8.6,
  },
  {
    id: 'tsukubai-maples',
    label: 'Tsukubai',
    position: [-1.15, 1.38, 1.55],
    lookAt: [-4.45, 1.05, 4.35],
    focusDist: 3.9,
  },
  {
    id: 'shoji-engawa',
    label: 'Shoji',
    position: [5.45, 1.88, -3.65],
    lookAt: [-0.85, 1.62, 2.75],
    focusDist: 6.2,
  },
];

// Curated Auto Tour director stops (smooth glide + macro shallow-DoF bokeh moments!)
export const AUTO_TOUR_STOPS = [
  {
    id: 'tour-onsen-hero',
    label: 'Onsen Hall & Steaming Pool',
    fromPos: [-3.35, 1.78, -5.75],
    toPos:   [-2.85, 1.68, -4.95],
    fromLook:[ 1.05, 1.72,  5.40],
    toLook:  [ 0.55, 1.66,  6.20],
    fov: 48,
    dofEnabled: false,
    focusDist: 6.8,
    aperture: 4.0,
    focalLengthMm: 35,
    duration: 7.5,
  },
  {
    id: 'tour-tsukubai-macro',
    label: 'Tsukubai Bamboo Stream · Macro f/2.4',
    fromPos: [-3.12, 0.96, 1.88],
    toPos:   [-3.26, 0.90, 2.00],
    fromLook:[-4.05, 0.56, 2.75],
    toLook:  [-4.05, 0.54, 2.75],
    fov: 38,
    dofEnabled: true,
    focusDist: 1.22,
    aperture: 2.6,
    focalLengthMm: 54,
    duration: 7.0,
  },
  {
    id: 'tour-koi-torii',
    label: 'Koi Pond & Torii Sunbeams',
    fromPos: [-2.15, 1.56, 2.35],
    toPos:   [-1.05, 1.44, 3.15],
    fromLook:[ 0.15, 1.85, 11.40],
    toLook:  [ 0.10, 1.55, 10.60],
    fov: 46,
    dofEnabled: true,
    focusDist: 5.8,
    aperture: 2.8,
    focalLengthMm: 42,
    duration: 7.5,
  },
  {
    id: 'tour-hinoki-steam-macro',
    label: 'Hinoki & Onsen Steam · Macro f/2.0',
    fromPos: [-0.86, 0.94,  1.28],
    toPos:   [-0.58, 0.88,  1.12],
    fromLook:[-2.18, 0.44, -0.78],
    toLook:  [-2.04, 0.46, -1.04],
    fov: 42,
    dofEnabled: true,
    focusDist: 1.76,
    aperture: 2.6,
    focalLengthMm: 50,
    duration: 6.8,
  },
  {
    id: 'tour-shoji-engawa',
    label: 'Backlit Shoji Engawa',
    fromPos: [ 5.55, 1.88, -4.15],
    toPos:   [ 5.30, 1.76, -2.65],
    fromLook:[-0.65, 1.62,  2.85],
    toLook:  [-0.45, 1.68,  4.45],
    fov: 48,
    dofEnabled: true,
    focusDist: 6.2,
    aperture: 3.2,
    focalLengthMm: 38,
    duration: 7.2,
  },
];

// Live Time-of-Day / Atmosphere Presets (inspired by Island Diorama + Kyoto Golden Hour)
export const ATMOSPHERE_PRESETS = {
  dusk: {
    id: 'dusk',
    label: 'Golden Dusk',
    sunColor: 0xffcf94,
    sunIntensity: 5.4,
    hemiSky: 0x88aae0,
    hemiGround: 0x3b2c1e,
    hemiIntensity: 0.55,
    fogColor: 0x3a2c22,
    fogDensity: 0.0082,
    skyTint: [1.0, 1.0, 1.0],
    skySunGain: 1.0,
    moonAmount: 0.0,
    shaftStrength: 1.0,
    shaftColor: [1.35, 0.88, 0.44],
    steamColorTop: [1.52, 1.16, 0.78],
    steamColorBase: [0.76, 0.78, 0.84],
    steamBoost: 1.0,
    lanternScale: 1.0,
    shojiEmissive: 1.05,
    shojiColor: 0xffcf82,
    exposureEV: 0.14,
    gradeWarmth: 0.06,
    gradeSaturation: 1.06,
    shadowLift: 0.0,
    bloomStrength: 0.17,
    giScale: 1.0,
    waterSunTint: [1.0, 0.86, 0.64],
  },
  dawn: {
    id: 'dawn',
    label: 'Dawn Mist',
    sunColor: 0xffdfcb,
    sunIntensity: 4.15,
    hemiSky: 0x9ec4ec,
    hemiGround: 0x3d4248,
    hemiIntensity: 0.78,
    fogColor: 0x4b5666,
    fogDensity: 0.0155,
    skyTint: [0.84, 0.94, 1.12],
    skySunGain: 0.68,
    moonAmount: 0.0,
    shaftStrength: 1.25,
    shaftColor: [1.18, 1.14, 1.18],
    steamColorTop: [1.34, 1.38, 1.48],
    steamColorBase: [0.78, 0.88, 0.98],
    steamBoost: 1.35,
    lanternScale: 0.85,
    shojiEmissive: 0.82,
    shojiColor: 0xffe4be,
    exposureEV: 0.18,
    gradeWarmth: -0.10,
    gradeSaturation: 1.02,
    shadowLift: 0.014,
    bloomStrength: 0.19,
    giScale: 0.94,
    waterSunTint: [0.95, 0.96, 1.05],
  },
  moonlit: {
    id: 'moonlit',
    label: 'Moonlit Onsen',
    sunColor: 0x6296f5,
    sunIntensity: 0.44,
    hemiSky: 0x182b52,
    hemiGround: 0x0a0d15,
    hemiIntensity: 0.16,
    fogColor: 0x060b16,
    fogDensity: 0.0135,
    skyTint: [0.09, 0.16, 0.38],
    skySunGain: 0.04,
    moonAmount: 1.0,
    shaftStrength: 0.52,
    shaftColor: [0.42, 0.72, 1.42],
    steamColorTop: [0.82, 0.98, 1.36],
    steamColorBase: [0.36, 0.48, 0.70],
    steamBoost: 1.45,
    lanternScale: 3.65,
    shojiEmissive: 2.35,
    shojiColor: 0xff9d36,
    exposureEV: -0.34,
    gradeWarmth: -0.22,
    gradeSaturation: 1.08,
    shadowLift: 0.002,
    bloomStrength: 0.24,
    giScale: 0.18,
    waterSunTint: [0.46, 0.70, 1.24],
  },
};

// Physical albedos, emissives, and GI flags per GLB material name for C++ GI v2 baking.
// Used by bake-gi-v2.mjs so every Blender hero prop casts exact shadows & authentic multi-bounce GI!
export const GLB_GI_MATERIALS = {
  torii_stone_base:   { albedo: [0.32, 0.31, 0.28], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  torii_vermilion:    { albedo: [0.68, 0.14, 0.08], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  torii_dark_cap:     { albedo: [0.09, 0.09, 0.10], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  torii_bronze:       { albedo: [0.22, 0.19, 0.12], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  maple_bark:         { albedo: [0.18, 0.14, 0.11], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  maple_foliage_cards:{ albedo: [0.66, 0.16, 0.07], emissive: [0, 0, 0], transmissive: true,  doubleSided: true  },
  lantern_granite:    { albedo: [0.36, 0.35, 0.32], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  lantern_moss:       { albedo: [0.16, 0.28, 0.11], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  lantern_flame_core: { albedo: [0.95, 0.65, 0.28], emissive: [36.0, 15.5, 4.2], transmissive: false, doubleSided: false },
  cedar_dark:         { albedo: [0.14, 0.11, 0.09], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  kawara_tile:        { albedo: [0.18, 0.19, 0.21], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  roof_moss:          { albedo: [0.18, 0.29, 0.12], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  hinoki_wood:        { albedo: [0.62, 0.45, 0.27], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  copper_band:        { albedo: [0.58, 0.34, 0.20], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  granite_wet:        { albedo: [0.22, 0.22, 0.21], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  bamboo_aged:        { albedo: [0.34, 0.38, 0.18], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  hemp_rope:          { albedo: [0.18, 0.14, 0.10], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  washi_paper:        { albedo: [0.85, 0.72, 0.50], emissive: [12.5, 5.8, 1.8], transmissive: true, doubleSided: true },
  lacquer_black:      { albedo: [0.06, 0.05, 0.05], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  cedar_frame:        { albedo: [0.22, 0.15, 0.10], emissive: [0, 0, 0], transmissive: false, doubleSided: false },
  shoji_paper:        { albedo: [0.88, 0.80, 0.65], emissive: [0, 0, 0], transmissive: true,  doubleSided: true },
  koi_scales:         { albedo: [0.82, 0.30, 0.12], emissive: [0, 0, 0], transmissive: false, doubleSided: true },
};

// Exact deterministic placements for ALL static Blender .glb hero assets!
// Order here defines the deterministic contact_ao.bin.gz + contact_manifest.json mapping.
export const GLB_PLACEMENTS = [
  // --- 1. Bathhouse South Courtyard Roofline (4 seamless 4.000m kawara_roof_eave tiles -> 16m span!) ---
  { id: 'eave_hall_0', model: 'kawara_roof_eave', pos: [-6.0, 3.88, 2.55], rot: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'eave_hall_1', model: 'kawara_roof_eave', pos: [-2.0, 3.88, 2.55], rot: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'eave_hall_2', model: 'kawara_roof_eave', pos: [ 2.0, 3.88, 2.55], rot: [0, 0, 0], scale: [1, 1, 1] },
  { id: 'eave_hall_3', model: 'kawara_roof_eave', pos: [ 6.0, 3.88, 2.55], rot: [0, 0, 0], scale: [1, 1, 1] },

  // --- 2. Courtyard West & East Plaster Garden Wall Kawara Roof Coping (seamless corner-to-corner!) ---
  { id: 'eave_wall_w0', model: 'kawara_roof_eave', pos: [-10.75, 2.65, 4.0],  rot: [0,  Math.PI * 0.5, 0], scale: [1, 0.68, 0.55] },
  { id: 'eave_wall_w1', model: 'kawara_roof_eave', pos: [-10.75, 2.65, 8.0],  rot: [0,  Math.PI * 0.5, 0], scale: [1, 0.68, 0.55] },
  { id: 'eave_wall_w2', model: 'kawara_roof_eave', pos: [-10.75, 2.65, 12.0], rot: [0,  Math.PI * 0.5, 0], scale: [1, 0.68, 0.55] },
  { id: 'eave_wall_w3', model: 'kawara_roof_eave', pos: [-10.75, 2.65, 15.6], rot: [0,  Math.PI * 0.5, 0], scale: [0.88, 0.68, 0.55] },
  { id: 'eave_wall_e0', model: 'kawara_roof_eave', pos: [ 10.75, 2.65, 4.0],  rot: [0, -Math.PI * 0.5, 0], scale: [1, 0.68, 0.55] },
  { id: 'eave_wall_e1', model: 'kawara_roof_eave', pos: [ 10.75, 2.65, 8.0],  rot: [0, -Math.PI * 0.5, 0], scale: [1, 0.68, 0.55] },
  { id: 'eave_wall_e2', model: 'kawara_roof_eave', pos: [ 10.75, 2.65, 12.0], rot: [0, -Math.PI * 0.5, 0], scale: [1, 0.68, 0.55] },
  { id: 'eave_wall_e3', model: 'kawara_roof_eave', pos: [ 10.75, 2.65, 15.6], rot: [0, -Math.PI * 0.5, 0], scale: [0.88, 0.68, 0.55] },

  // --- 3. South Shrine Sanctuary Wall Roof Coping (full 22.4m corner-to-corner span!) ---
  { id: 'eave_sanc_w', model: 'kawara_roof_eave', pos: [-9.25, 3.05, 16.95], rot: [0, Math.PI, 0], scale: [0.95, 0.78, 0.68] },
  { id: 'eave_sanc_0', model: 'kawara_roof_eave', pos: [-6.00, 3.05, 16.95], rot: [0, Math.PI, 0], scale: [1,    0.78, 0.68] },
  { id: 'eave_sanc_1', model: 'kawara_roof_eave', pos: [-2.00, 3.05, 16.95], rot: [0, Math.PI, 0], scale: [1,    0.78, 0.68] },
  { id: 'eave_sanc_2', model: 'kawara_roof_eave', pos: [ 2.00, 3.05, 16.95], rot: [0, Math.PI, 0], scale: [1,    0.78, 0.68] },
  { id: 'eave_sanc_3', model: 'kawara_roof_eave', pos: [ 6.00, 3.05, 16.95], rot: [0, Math.PI, 0], scale: [1,    0.78, 0.68] },
  { id: 'eave_sanc_e', model: 'kawara_roof_eave', pos: [ 9.25, 3.05, 16.95], rot: [0, Math.PI, 0], scale: [0.95, 0.78, 0.68] },

  // --- 4. Procession of 3 Sculpted Vermilion Shinto Torii Gates ---
  // Gate 1 rises from stone plinths directly inside the mirror koi pond!
  { id: 'torii_0', model: 'shinto_torii', pos: [0.0, 0.04, 7.6],  rot: [0, 0, 0], scale: [1.0, 1.0, 1.0] },
  { id: 'torii_1', model: 'shinto_torii', pos: [0.0, 0.34, 11.7], rot: [0, 0, 0], scale: [0.96, 0.96, 0.96] },
  { id: 'torii_2', model: 'shinto_torii', pos: [0.0, 0.46, 14.9], rot: [0, 0, 0], scale: [0.92, 0.92, 0.92] },

  // --- 5. 3 Hero Sculpted Japanese Maple Trees (1,037 foliage cards each!) ---
  { id: 'maple_west',  model: 'japanese_maple_tree', pos: [-5.75, 0.14, 5.15], rot: [0, 0.48, 0],  scale: [1.04, 1.04, 1.04] },
  { id: 'maple_east',  model: 'japanese_maple_tree', pos: [ 6.35, 0.14, 8.35], rot: [0, -1.82, 0], scale: [1.10, 1.08, 1.10] },
  { id: 'maple_sanc',  model: 'japanese_maple_tree', pos: [-5.10, 0.34, 13.4], rot: [0, 2.38, 0],  scale: [0.98, 0.96, 0.98] },

  // --- 6. Sliding Shoji Screen Pairs (backlit golden washi seated cleanly ON hinoki sill -> ZERO sill clipping!) ---
  { id: 'shoji_east_0',  model: 'shoji_screen_pair', pos: [8.32, 0.596, -5.85], rot: [0, -Math.PI * 0.5, 0], scale: [1.18, 1.143, 1.0] },
  { id: 'shoji_east_1',  model: 'shoji_screen_pair', pos: [8.32, 0.596, -3.15], rot: [0, -Math.PI * 0.5, 0], scale: [1.18, 1.143, 1.0] },
  { id: 'shoji_east_2',  model: 'shoji_screen_pair', pos: [8.32, 0.596, -0.45], rot: [0, -Math.PI * 0.5, 0], scale: [1.18, 1.143, 1.0] },
  { id: 'shoji_south_0', model: 'shoji_screen_pair', pos: [6.45, 0.596,  1.92], rot: [0, Math.PI, 0],        scale: [1.16, 1.143, 1.0] },

  // --- 7. Glowing Stone Lanterns (Yukimi snow-viewing by water + Kasuga shrine lanterns) ---
  { id: 'lantern_yukimi_w', model: 'stone_lantern_yukimi', pos: [-3.75, 0.08, 4.35],  rot: [0,  0.42, 0], scale: [1.0, 1.0, 1.0], isLantern: true, flameY: 0.72 },
  { id: 'lantern_yukimi_e', model: 'stone_lantern_yukimi', pos: [ 3.70, 0.08, 9.15],  rot: [0, -0.58, 0], scale: [1.0, 1.0, 1.0], isLantern: true, flameY: 0.72 },
  { id: 'lantern_kasuga_w', model: 'stone_lantern_kasuga', pos: [-2.85, 0.34, 11.45], rot: [0,  0.15, 0], scale: [1.0, 1.0, 1.0], isLantern: true, flameY: 1.54 },
  { id: 'lantern_kasuga_e', model: 'stone_lantern_kasuga', pos: [ 2.85, 0.34, 11.45], rot: [0, -0.15, 0], scale: [1.0, 1.0, 1.0], isLantern: true, flameY: 1.54 },
  { id: 'lantern_kasuga_hall', model: 'stone_lantern_kasuga', pos: [-6.15, 0.24, -7.25], rot: [0, 0.55, 0], scale: [0.92, 0.92, 0.92], isLantern: true, flameY: 1.42 },

  // --- 8. Tsukubai Stone Water Basins & Bamboo Kakehi Spouts ---
  // Courtyard moss-garden tsukubai (Hero subject of Viewpoint 3!)
  { id: 'tsukubai_courtyard', model: 'tsukubai_kakehi', pos: [-4.05, 0.14, 2.75], rot: [0, 0.65, 0],  scale: [1.12, 1.12, 1.12], hasWaterSpout: true },
  // Bathhouse interior onsen overflow tsukubai right at NW pool edge!
  { id: 'tsukubai_pool',      model: 'tsukubai_kakehi', pos: [-3.65, 0.24, -5.45], rot: [0, 1.25, 0], scale: [1.05, 1.05, 1.05], hasWaterSpout: true },

  // --- 9. Hanging Chochin Paper Lanterns under South Bathhouse Eave (gently swaying!) ---
  { id: 'chochin_w', model: 'chochin_lantern', pos: [-4.20, 3.08, 2.22], rot: [0, 0.1, 0],  scale: [1.05, 1.05, 1.05], isChochin: true, flameY: 0.37 },
  { id: 'chochin_c', model: 'chochin_lantern', pos: [ 0.00, 3.16, 2.22], rot: [0, -0.2, 0], scale: [1.10, 1.10, 1.10], isChochin: true, flameY: 0.39 },
  { id: 'chochin_e', model: 'chochin_lantern', pos: [ 4.20, 3.08, 2.22], rot: [0, 0.25, 0], scale: [1.05, 1.05, 1.05], isChochin: true, flameY: 0.37 },

  // --- 10. Bathhouse Hinoki Cypress Buckets & Stools grouped organically along coping ---
  { id: 'stool_0',  model: 'hinoki_stool',  pos: [-2.15, 0.24, -0.28], rot: [0,  0.34, 0], scale: [1.08, 1.08, 1.08] },
  { id: 'bucket_0', model: 'hinoki_bucket', pos: [-1.72, 0.24, -0.15], rot: [0, -0.45, 0], scale: [1.06, 1.06, 1.06] },
  { id: 'stool_1',  model: 'hinoki_stool',  pos: [ 2.65, 0.24, -0.32], rot: [0, -0.28, 0], scale: [1.08, 1.08, 1.08], hasTowel: true },
  { id: 'bucket_1', model: 'hinoki_bucket', pos: [ 3.10, 0.24, -0.22], rot: [0,  0.82, 0], scale: [1.06, 1.06, 1.06] },
  { id: 'bucket_2', model: 'hinoki_bucket', pos: [-4.15, 0.24, -2.55], rot: [0,  0.18, 0], scale: [1.05, 1.05, 1.05] },
  { id: 'stool_2',  model: 'hinoki_stool',  pos: [-4.22, 0.24, -3.02], rot: [0,  1.42, 0], scale: [1.06, 1.06, 1.06] },
  { id: 'bucket_3', model: 'hinoki_bucket', pos: [ 4.82, 0.56, -1.95], rot: [0, -0.62, 0], scale: [1.04, 1.04, 1.04] },
];

// Animated Nishikigoi Koi Fish swimming 18–26cm beneath the crystal-clear mirror koi pond (Beer-Lambert submerged!)
export const KOI_CONFIGS = [
  { cx: -1.85, cz: 5.75, rx: 1.35, rz: 0.95, y: -0.225, speed: 0.25, phase: 0.4, scale: 0.96, pattern: 'kohaku',   color: 0xff461a, accent: 0xfffaf0 },
  { cx:  2.15, cz: 5.85, rx: 1.55, rz: 1.12, y: -0.245, speed: 0.22, phase: 2.0, scale: 1.02, pattern: 'yamabuki', color: 0xffbf2e, accent: 0xfff5c4 },
  { cx:  2.55, cz: 7.95, rx: 1.40, rz: 1.00, y: -0.215, speed: -0.24, phase: 4.1, scale: 0.90, pattern: 'sanke',   color: 0xfffaf2, accent: 0xe62e14 },
  { cx: -2.35, cz: 8.15, rx: 1.45, rz: 1.02, y: -0.260, speed: -0.20, phase: 1.2, scale: 0.98, pattern: 'showa',   color: 0xf03a16, accent: 0x181615 },
  { cx:  1.15, cz: 5.10, rx: 1.05, rz: 0.64, y: -0.205, speed: 0.28, phase: 5.0, scale: 0.86, pattern: 'kohaku',   color: 0xff5a1f, accent: 0xffffff },
  { cx: -1.35, cz: 5.05, rx: 1.00, rz: 0.60, y: -0.218, speed: -0.26, phase: 3.2, scale: 0.90, pattern: 'yamabuki', color: 0xffcf40, accent: 0xf47a20 },
  { cx:  4.25, cz: 6.75, rx: 1.20, rz: 1.18, y: -0.250, speed: 0.21, phase: 0.9, scale: 0.94, pattern: 'sanke',    color: 0xff4a1c, accent: 0xfff9f0 },
  { cx: -3.05, cz: 6.55, rx: 1.05, rz: 0.80, y: -0.232, speed: 0.24, phase: 2.7, scale: 0.92, pattern: 'kohaku',   color: 0xff3c14, accent: 0xfffbf4 },
  { cx:  0.85, cz: 6.95, rx: 1.15, rz: 0.78, y: -0.238, speed: -0.23, phase: 4.6, scale: 0.92, pattern: 'yamabuki', color: 0xffc636, accent: 0xfffaea },
];
