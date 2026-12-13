// cosmodrome/layout.js — Single Source of Truth for Cosmodrome Bay 4 (Buran-Energia Assembly Hangar)
// Pure-JS, ZERO Three.js dependency: imported identically by Browser AND Apple JSC (bake-gi-v2.mjs)!
// Defines exact hangar dimensions, golden-steppe SUN_DIR, 4 curated viewpoints, walk bounds,
// floor wet patches, and all Blender 4.5 .glb hero placements for 1:1 GI + Contact AO parity.

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// Golden-afternoon Kazakhstan steppe sun pouring diagonally from East-Upper-South (+X, +Y, +Z)
// (~53 deg elevation: slices steeply through the shattered East roof skylight bays & East clerestory
// straight onto the white/orange orbital booster, safety-orange crane hook, and flooded flame trench!)
export const SUN_DIR = norm3([0.48, 0.80, 0.36]);

export const COSMODROME_LAYOUT = {
  // Hangar clear interior volume: 25.6m wide x 17.6m high x 48.0m long (6 exact 8.0m structural bays!)
  halfWidth: 12.8,
  halfLength: 24.0,
  wallThick: 1.0,
  roofY: 17.6,
  vaultSpringY: 13.8,
  corbelY: 11.4,
  catwalkY: 6.20,          // hangar_catwalk_truss.glb base Y (walkway deck sits at Y = 7.10m!)
  catwalkBrokenOffsetY: -0.39, // aligns sheared truss deck millimeter-perfect with intact truss!
  catwalkX: 11.42,         // bolted flush against inner face of the East/West concrete ribs

  // 7 monumental brutalist portal frames on exact 8.000m pitch matching hangar_catwalk_truss.glb!
  ribZs: [-24.0, -16.0, -8.0, 0.0, 8.0, 16.0, 24.0],

  // Recessed Flooded Flame Trench down hangar centerline
  trenchHalfW: 3.15,
  trenchMinZ: -20.8,
  trenchMaxZ: 18.8,
  trenchFloorY: -1.42,
  trenchWaterY: -0.34,
  curbWidth: 0.42,
  curbHeight: 0.13,

  // Overhead Bridge Crane double box-girder position (directly over booster interstage)
  craneZ: -1.6,
  craneGirderBottomY: 12.15,
  craneGirderTopY: 13.55,

  // Hero 24m Orbital Booster Stage centerline & saddle elevation
  boosterPos: [0.0, 1.68, 0.4], // bottom tank sits at Y=1.78m, centerline Y=3.98m, top Y=6.44m
  cradleZs: [-6.8, 0.8, 7.4],   // 3 concrete+steel assembly cradles straddling the flame trench

  // Lightmap & 3D Ambient-Cube Volume specification
  lightmapSize: 2048,
  probeBounds: {
    dims: [32, 20, 44],
    min: [-13.4, -1.6, -24.6],
    max: [13.4, 18.4, 24.6],
  },
};

// Organic shallow rainwater puddles on the main Y=0.0 hangar floor beneath the broken East skylight!
// Format: [centerX, centerZ, radiusX, radiusZ]
export const FLOOR_WET_PATCHES = [
  [ 5.4, -2.6, 2.8, 4.2],
  [ 7.6,  3.2, 2.4, 3.6],
  [ 4.2,  6.4, 1.9, 2.8],
  [-4.6,  4.8, 1.6, 2.5],
  [-5.2, -4.5, 2.1, 3.1],
  [ 6.2, -9.8, 2.0, 2.6],
];

// 4 Curated Architectural Viewpoints matching user brief
export const COSMODROME_VIEWPOINTS = [
  {
    label: 'Bay 04 Floor',
    position: [-4.85, 2.55, 19.8],
    lookAt: [0.65, 4.75, -3.0],
  },
  {
    label: '5-Engine Nozzle Bay',
    position: [4.95, 2.15, 17.2],
    lookAt: [-0.35, 3.95, 9.0],
  },
  {
    label: 'Gantry Catwalk',
    position: [-9.55, 8.65, 13.8],
    lookAt: [1.55, 4.45, -3.6],
  },
  {
    label: 'Flooded Flame Trench',
    position: [2.25, 0.88, 16.8],
    lookAt: [-0.25, 3.55, -5.0],
  },
];

export const WALK_BOUNDS = {
  minX: -11.4,
  maxX: 11.4,
  minY: 1.0,
  maxY: 15.2,
  minZ: -21.8,
  maxZ: 22.4,
};

// Subtle warm industrial sodium/tungsten worklamps inside the shadowed West/North hangar recesses
// (Strictly low-intensity localized accent lights — NEVER washing out the golden sunlight & C++ GI!)
export const HANGAR_ACCENT_LIGHTS = [
  { pos: [-10.0, 7.6, -12.0], color: 0xffb866, intensity: 2.8, distance: 16.0 },
  { pos: [-10.0, 7.6,   4.0], color: 0xffb866, intensity: 2.4, distance: 15.0 },
  { pos: [  0.0, 14.4, -20.8], color: 0xffca82, intensity: 4.5, distance: 22.0 }, // Monumental blast door header flood
  { pos: [  0.0,  6.5, -21.0], color: 0xffb668, intensity: 3.0, distance: 18.0 }, // Lower blast door riveted steel grazing fill
];

// ============================================================================
// Master Blender 4.5 .glb Hero Placements (Cosmodrome + Reusable Temple Ivy)
// Shared 1:1 between Browser (props.js) and C++ GI v2 Baker (bake-gi-v2.mjs)!
// ============================================================================
export function buildHeroPlacements() {
  const L = COSMODROME_LAYOUT;
  const list = [];

  const add = (key, model, position, rotation = [0, 0, 0], scale = [1, 1, 1], opts = {}) => {
    list.push({
      key,
      model,
      baseDir: opts.baseDir ?? 'cosmodrome', // 'cosmodrome' | 'temple'
      position,
      rotation,
      scale,
      albedo: opts.albedo ?? [0.45, 0.44, 0.42],
      emissive: opts.emissive ?? [0, 0, 0],
      castInGI: opts.castInGI ?? true,
      bakeContactAO: opts.bakeContactAO ?? true,
      isFoliage: opts.isFoliage ?? false,
    });
  };

  // -------------------------------------------------------------------------
  // 1. HERO CENTERPIECE: 24.05m ORBITAL BOOSTER STAGE (Energia-Class Core)
  //    rotY = Math.PI -> 5 gimballed titanium engine bells at +Z (Z=+12.4),
  //    ogive nosecone pointing North (-Z, Z=-11.6) toward the monumental blast doors!
  // -------------------------------------------------------------------------
  add(
    'orbital_booster_stage',
    'orbital_booster_stage.glb',
    L.boosterPos,
    [0, Math.PI, 0],
    [1, 1, 1],
    {
      albedo: [0.68, 0.64, 0.58], // Bright white/orange hull bounces strong warm sunlight into vaults!
    }
  );

  // -------------------------------------------------------------------------
  // 2. OVERHEAD SAFETY-ORANGE GANTRY CRANE HOOK BLOCK
  //    Suspended directly beneath the overhead steel bridge girder (Y=12.15) above booster interstage!
  // -------------------------------------------------------------------------
  add(
    'gantry_crane_hook',
    'gantry_crane_hook.glb',
    [0.0, 7.90, L.craneZ],
    [0, 0, 0],
    [1, 1, 1],
    {
      albedo: [0.78, 0.30, 0.08], // Safety-orange crane hook casts vivid warm orange bounce!
    }
  );

  // -------------------------------------------------------------------------
  // 3. UPPER MAINTENANCE CATWALK TRUSSES (Exact 8.000m seamless Z-tiling!)
  //    West wall (X = -11.42, rotY = +PI/2): 6 intact seamless bays from Z=-24 to Z=+24
  //    East wall (X = +11.42, rotY = -PI/2): intact bays at Z=-20,-12,-4,+12,+20,
  //      and SHEARED collapsed hangar_catwalk_truss_broken.glb at Z=+4 right under the skylight breach!
  // -------------------------------------------------------------------------
  const bayCenters = [-20.0, -12.0, -4.0, 4.0, 12.0, 20.0];
  for (let i = 0; i < bayCenters.length; i++) {
    const cz = bayCenters[i];
    // West wall continuous intact maintenance catwalk
    add(
      `catwalk_west_${i}`,
      'hangar_catwalk_truss.glb',
      [-L.catwalkX, L.catwalkY, cz],
      [0, Math.PI * 0.5, 0],
      [1, 1, 1],
      { albedo: [0.34, 0.30, 0.26] }
    );

    // East wall catwalk — Bay 3 (Z=+4.0) is sheared apart directly under the broken roof skylight!
    if (i === 3) {
      add(
        'catwalk_east_broken_upper',
        'hangar_catwalk_truss_broken.glb',
        [L.catwalkX, L.catwalkY + L.catwalkBrokenOffsetY, cz],
        [0, -Math.PI * 0.5, 0],
        [1, 1, 1],
        { albedo: [0.36, 0.28, 0.22] }
      );
    } else if (i !== 2) {
      // Bay 2 (Z=-4.0) is completely missing/collapsed to the floor below, creating a huge dramatic skylight shaft!
      add(
        `catwalk_east_${i}`,
        'hangar_catwalk_truss.glb',
        [L.catwalkX, L.catwalkY, cz],
        [0, -Math.PI * 0.5, 0],
        [1, 1, 1],
        { albedo: [0.34, 0.30, 0.26] }
      );
    }
  }

  // Fallen collapsed catwalk truss section lying dramatically across concrete rubble on the sunlit East floor!
  add(
    'catwalk_east_fallen_debris',
    'hangar_catwalk_truss_broken.glb',
    [8.85, 0.28, -3.4],
    [0.14, -1.24, -0.22],
    [0.92, 0.92, 0.92],
    { albedo: [0.36, 0.27, 0.20] }
  );

  // -------------------------------------------------------------------------
  // 4. ELEVATED SCISSOR LIFT PLATFORMS (5.07m tall industrial maintenance lifts)
  // -------------------------------------------------------------------------
  add(
    'scissor_lift_east_mid',
    'scissor_lift_platform.glb',
    [5.65, 0.0, 3.6],
    [0, -1.32, 0],
    [1, 1, 1],
    { albedo: [0.76, 0.44, 0.10] }
  );
  add(
    'scissor_lift_west_nozzle',
    'scissor_lift_platform.glb',
    [-6.15, 0.0, 9.6],
    [0, 1.18, 0],
    [1, 1, 1],
    { albedo: [0.76, 0.44, 0.10] }
  );

  // -------------------------------------------------------------------------
  // 5. CRYOGENIC LOX / LH2 TANK MANIFOLD SKIDS (4.5m heavy pressurized vessels)
  // -------------------------------------------------------------------------
  add(
    'cryo_tank_east_north',
    'cryo_tank_manifold.glb',
    [8.95, 0.0, -13.2],
    [0, Math.PI * 0.5, 0],
    [1, 1, 1],
    { albedo: [0.56, 0.58, 0.55] }
  );
  add(
    'cryo_tank_west_mid',
    'cryo_tank_manifold.glb',
    [-9.15, 0.0, -3.6],
    [0, -Math.PI * 0.5, 0],
    [1, 1, 1],
    { albedo: [0.56, 0.58, 0.55] }
  );
  add(
    'cryo_tank_west_north',
    'cryo_tank_manifold.glb',
    [-9.15, 0.0, -13.5],
    [0, -Math.PI * 0.5, 0],
    [1, 1, 1],
    { albedo: [0.56, 0.58, 0.55] }
  );

  // -------------------------------------------------------------------------
  // 6. GROUNDED SOVIET ASSEMBLY BAY CLUTTER: CABLE REELS, OIL DRUMS, TOOL CRATES
  //    Clustered authentically around work zones, engine bay, lifts, and piers!
  // -------------------------------------------------------------------------
  // Foreground-left staging near Bay 04 Floor viewpoint & nozzle bay
  add('cable_reel_sw_1', 'cable_reel.glb', [-6.4, 0.0, 13.8], [0, 0.52, 0], [1, 1, 1], { albedo: [0.42, 0.34, 0.24] });
  add('oil_drum_sw_1',   'oil_drum.glb',   [-8.6, 0.0, 14.5], [0, 0.4, 0],  [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  add('oil_drum_sw_2',   'oil_drum.glb',   [-9.3, 0.0, 14.1], [0, 1.9, 0],  [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  add('oil_drum_sw_3',   'oil_drum.glb',   [-8.95, 0.0, 15.15], [0, 2.7, 0],[1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  add('tool_crate_sw_1', 'tool_crate.glb', [-5.3, 0.0, 12.1], [0, 0.28, 0], [1, 1, 1], { albedo: [0.28, 0.31, 0.22] });
  add('tool_crate_sw_2', 'tool_crate.glb', [-5.1, 0.565, 12.05], [0, -0.18, 0], [0.92, 0.92, 0.92], { albedo: [0.28, 0.31, 0.22] });

  // Nozzle bay East maintenance cluster (visible in Bay 04 Floor & 5-Engine Nozzle Bay!)
  add('cable_reel_se_1', 'cable_reel.glb', [7.8, 0.0, 11.4], [0, -0.78, 0], [1.05, 1.05, 1.05], { albedo: [0.42, 0.34, 0.24] });
  add('tool_crate_se_1', 'tool_crate.glb', [6.2, 0.0, 12.6], [0, -0.45, 0], [1, 1, 1], { albedo: [0.28, 0.31, 0.22] });
  add('tool_crate_se_2', 'tool_crate.glb', [7.6, 0.0, 13.4], [0, 0.35, 0],  [1, 1, 1], { albedo: [0.28, 0.31, 0.22] });
  add('oil_drum_se_1',   'oil_drum.glb',   [9.4, 0.0, 10.6], [0, 0.8, 0],   [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  add('oil_drum_se_2',   'oil_drum.glb',   [10.1, 0.0, 10.9],[0, 2.2, 0],   [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  // Tipped oil drum resting naturally on its side near the sunlit East floor puddle!
  add('oil_drum_se_tipped', 'oil_drum.glb', [6.85, 0.305, 7.6], [Math.PI * 0.5, 0.65, 0.0], [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });

  // Mid-bay work zones flanking the orbital booster
  add('cable_reel_em_1', 'cable_reel.glb', [8.4, 0.0, 5.8],  [0, 1.12, 0], [0.95, 0.95, 0.95], { albedo: [0.42, 0.34, 0.24] });
  add('tool_crate_em_1', 'tool_crate.glb', [5.2, 0.0, -7.8], [0, 0.62, 0], [1, 1, 1], { albedo: [0.28, 0.31, 0.22] });
  add('oil_drum_em_1',   'oil_drum.glb',   [6.4, 0.0, -8.3], [0, 1.1, 0],  [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  add('oil_drum_em_2',   'oil_drum.glb',   [7.1, 0.0, -8.0], [0, 2.5, 0],  [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });

  // West mid-bay staging next to cryo tank manifold & draped tarp crates
  add('tool_crate_wm_1', 'tool_crate.glb', [-6.2, 0.0, 1.8], [0, 0.12, 0], [1.08, 1.08, 1.08], { albedo: [0.28, 0.31, 0.22] });
  add('tool_crate_wm_2', 'tool_crate.glb', [-6.2, 0.0, 0.85],[0, -0.08, 0],[1.05, 1.05, 1.05], { albedo: [0.28, 0.31, 0.22] });
  add('cable_reel_wn_1', 'cable_reel.glb', [-6.8, 0.0, -9.8],[0, -0.35, 0],[1, 1, 1], { albedo: [0.42, 0.34, 0.24] });
  add('oil_drum_wn_1',   'oil_drum.glb',   [-7.5, 0.0, -17.5],[0, 0.5, 0], [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });
  add('oil_drum_wn_2',   'oil_drum.glb',   [-8.2, 0.0, -17.9],[0, 1.8, 0], [1, 1, 1], { albedo: [0.36, 0.22, 0.15] });

  // Upper catwalk maintenance crates (grounded at exact catwalk deck Y = 7.12m!)
  add('tool_crate_catwalk_w1', 'tool_crate.glb', [-10.75, 7.12, 6.4],  [0, 1.52, 0], [0.85, 0.85, 0.85], { albedo: [0.28, 0.31, 0.22] });
  add('oil_drum_catwalk_w1',   'oil_drum.glb',   [-10.85, 7.12, -2.5], [0, 0.6, 0],  [0.88, 0.88, 0.88], { albedo: [0.36, 0.22, 0.15] });

  // -------------------------------------------------------------------------
  // 7. REAL BOTANICAL CLIMBING IVY (Temple climbing_ivy_cluster.glb + 3x2 RGBA Atlas!)
  //    Cascading organically down through the shattered roof skylight lip,
  //    draping over the sheared East catwalk truss and sunlit brutalist concrete ribs!
  //    ZERO flat green triangle blobs!
  // -------------------------------------------------------------------------
  const ivyOpts = {
    baseDir: 'temple',
    albedo: [0.18, 0.32, 0.14],
    castInGI: false, // Thin alpha-cutout leaf cards shouldn't cast chunky opaque GI occluder boxes
    bakeContactAO: true,
    isFoliage: true,
  };

  // Cascading straight down from the broken skylight concrete lip at Y=17.4!
  // (climbing_ivy_cluster.glb spans Y=0..4.04m, so posY = 17.5 - 4.04*scaleY hangs flush from the concrete edge!)
  add('ivy_skylight_1', 'climbing_ivy_cluster.glb', [ 5.8, 11.75, -7.85], [0.06,  0.00, 0.04], [1.45, 1.42, 1.45], ivyOpts);
  add('ivy_skylight_2', 'climbing_ivy_cluster.glb', [10.4, 11.35, -3.40], [0.05, -1.55, 0.04], [1.50, 1.52, 1.50], ivyOpts);
  add('ivy_skylight_3', 'climbing_ivy_cluster.glb', [10.4, 11.55,  3.20], [0.05, -1.58, -0.04],[1.40, 1.48, 1.40], ivyOpts);
  add('ivy_skylight_4', 'climbing_ivy_cluster.glb', [ 1.6, 12.15, -7.85], [0.04,  0.08, 0.03], [1.32, 1.32, 1.32], ivyOpts);
  add('ivy_skylight_5', 'climbing_ivy_cluster.glb', [ 4.8, 12.00,  7.85], [0.04,  3.10, 0.03], [1.35, 1.36, 1.35], ivyOpts);
  add('ivy_skylight_6', 'climbing_ivy_cluster.glb', [ 8.6, 12.10, 15.65], [0.04,  3.05, 0.03], [1.28, 1.32, 1.28], ivyOpts);

  // Draping down the sunlit East concrete ribs & sheared East catwalk truss
  add('ivy_east_rib_1', 'climbing_ivy_cluster.glb', [11.52, 7.6,  0.25], [0, -Math.PI * 0.5, 0], [1.35, 1.50, 1.35], ivyOpts);
  add('ivy_east_rib_2', 'climbing_ivy_cluster.glb', [11.52, 3.8, -7.75], [0, -Math.PI * 0.5, 0], [1.25, 1.40, 1.25], ivyOpts);
  add('ivy_east_rib_3', 'climbing_ivy_cluster.glb', [11.52, 9.6, -8.10], [0, -Math.PI * 0.5, 0], [1.30, 1.38, 1.30], ivyOpts);
  add('ivy_east_broken_truss', 'climbing_ivy_cluster.glb', [10.35, 3.4, 1.65], [0.08, -1.15, 0.06], [1.18, 1.25, 1.18], ivyOpts);
  add('ivy_east_floor_rubble', 'climbing_ivy_cluster.glb', [11.45, 0.0, -3.85], [0, -Math.PI * 0.5, 0], [1.18, 1.22, 1.18], ivyOpts);

  return list;
}

// Verlet Draped Canvas Tarp Placements (created via createDrapedCloth in props.js)
export const DRAPED_TARP_PLACEMENTS = [
  {
    key: 'tarp_west_crates',
    position: [-6.2, 0.0, 1.32], // Drapes cleanly over the twin stacked tool crates on the West floor!
    rotY: 0.08,
    width: 2.35,
    depth: 2.65,
    surfaceWidth: 1.38,
    surfaceHeight: 0.64,
    surfaceDepth: 1.72,
    startY: 0.80,
    seed: 311,
  },
  {
    key: 'tarp_east_spares',
    position: [8.8, 0.0, -7.4], // Heavy olive tarp draped over spare fairing housing pallet on East side!
    rotY: -0.22,
    width: 2.85,
    depth: 2.25,
    surfaceWidth: 1.80,
    surfaceHeight: 0.92,
    surfaceDepth: 1.25,
    startY: 1.08,
    seed: 577,
  },
];
