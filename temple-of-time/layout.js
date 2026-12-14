// temple-of-time/layout.js — Single Source of Truth for Afterlight Temple of Time
// Pure zero-dependency ESM module shared identically by:
//   - architecture-core.js (procedural Gothic masonry + UV2 MaxRects atlas)
//   - bake-gi-v2.mjs (headless Apple JSC scene + GLB BVH + per-vertex Contact AO exporter)
//   - props.js (runtime 16 Blender .glb hero models, ivy, trees, banners, scree)
//   - main.js (camera viewpoints, planar puddles, volumetric shafts, lights, collision)

export const SUN_DIR = (() => {
  const x = 0.30, y = 0.78, z = -0.55;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
})();

export const TEMPLE_LAYOUT = {
  // Core nave & aisle coordinates (Y-up meters, North Sanctuary = -Z, South Entrance = +Z)
  naveHalfWidth: 5.6,     // Pier centerlines X = ±5.6m (clear nave between plinths ~9.6m)
  aisleHalfWidth: 9.4,    // Outer side aisle walls X = ±9.4m (total interior width 18.8m)
  southWallZ: 14.0,       // Solid South Narthex portal wall
  chancelArchZ: -13.5,    // Triumphal arch separating nave from elevated sacred apse
  apseWallZ: -20.5,       // North Apse wall holding 3 Sage Lancets + 6.56m Triforce Rose Window
  baySpacing: 5.4,        // Exact match to gothic_pier_arch.glb (5.54m span -> seamless crown overlap)
  pierZs: [10.8, 5.4, 0.0, -5.4, -10.8],
  bayCenterZs: [8.1, 2.7, -2.7, -8.1],
  springY: 11.4,          // Gothic pier springline height (matches gothic_pier_arch.glb)
  aisleCeilingY: 10.3,    // Side aisle outer vault cornice
  clerestoryTopY: 14.6,   // Top of nave arcade/clerestory wall
  vaultApexY: 17.2,       // Pointed Gothic nave vault ridge height

  // Elevated Chancel & Sacred Dais
  lowerChancelY: 0.42,    // 3 broad marble steps rising from Z = -10.8 to -11.9
  upperDaisY: 0.84,       // 3 broad steps rising from Z = -14.0 to -15.1
  pedestalPos: [0.0, 0.84, -16.6],

  // Collapsed Clerestory Vault Breach (sunlit +X upper bay, Z = -8.1 .. -2.7)
  breachZMin: -8.1,
  breachZMax: -2.7,

  // C++ GI v2 Bake Parameters (2048x2048 dual-layer, 5 bounces, 256 spp, 32x20x44 6-face ambient cube)
  lightmapSize: 2048,
  probeBounds: {
    dims: [32, 20, 44],
    min: [-10.0, -0.2, -21.2],
    max: [10.0, 17.8, 14.6],
  },
};

// 7 organic shallow rainwater basins gathered along the center marble nave & beneath the collapsed breach
// Format: [centerX, centerZ, radiusX, radiusZ] -> consumed by afterlight-material.js wetPatches
export const WET_PATCHES = [
  [0.15,   7.4,  2.05, 3.15], // Foreground reflective pool catching the Rose Window & chandeliers
  [-0.25,  2.2,  2.35, 3.60], // Broad central nave mirror right beneath the diagonal sunbeam!
  [1.65,  -1.8,  2.20, 2.65], // Rainwater gathered directly under the collapsed +X vault breach
  [-0.10, -4.6,  1.95, 2.75], // Mid-north sanctuary approach pool reflecting the Master Sword & lancets
  [-1.15, -8.8,  1.65, 2.10], // Foot of the chancel steps reflecting the stained-glass lancets
  [6.95,   2.6,  1.35, 2.25], // Rain blown in through East shattered lancet bay Z=+2.7
  [6.85,  -2.8,  1.45, 2.30], // Rain blown in through East shattered lancet bay Z=-2.7
];

// 8 Pre-Simulated Verlet Royal Hyrule Banners draped prominently into the main nave & chancel sightlines!
export const BANNER_PLACEMENTS = [
  { key: 'banner_w1', position: [-4.68, 8.65,  8.1], rotY:  Math.PI * 0.5, width: 1.66, height: 5.10, seed: 101, wind: [ 0.52, 0.0, 0.24] },
  { key: 'banner_w2', position: [-4.68, 8.65,  2.7], rotY:  Math.PI * 0.5, width: 1.66, height: 5.20, seed: 207, wind: [ 0.68, 0.0, 0.34] },
  { key: 'banner_w3', position: [-4.68, 8.65, -2.7], rotY:  Math.PI * 0.5, width: 1.68, height: 5.25, seed: 313, wind: [ 0.58, 0.0, 0.26] },
  { key: 'banner_e1', position: [ 4.68, 8.65,  8.1], rotY: -Math.PI * 0.5, width: 1.66, height: 5.10, seed: 419, wind: [-0.56, 0.0, 0.26] },
  { key: 'banner_e2', position: [ 4.68, 8.65,  2.7], rotY: -Math.PI * 0.5, width: 1.66, height: 5.18, seed: 523, wind: [-0.78, 0.0, 0.38] },
  { key: 'banner_e3', position: [ 4.68, 8.65, -2.7], rotY: -Math.PI * 0.5, width: 1.68, height: 5.25, seed: 631, wind: [-0.62, 0.0, 0.28] },
  // Twin Hero Chancel Triforce Banners angled toward the viewer framing the Master Sword sanctuary!
  { key: 'banner_chancel_w', position: [-4.55, 7.85, -9.8], rotY:  0.46, width: 1.72, height: 5.05, seed: 743, wind: [ 0.44, 0.0, 0.52] },
  { key: 'banner_chancel_e', position: [ 4.55, 7.85, -9.8], rotY: -0.46, width: 1.72, height: 5.05, seed: 857, wind: [-0.48, 0.0, 0.52] },
];

// Helper to build exact deterministic placement records for ALL 16 Blender 4.5 .glb hero models.
// Shared 1:1 between bake-gi-v2.mjs (BVH shadow/bounce + Contact AO) and props.js (runtime GLTFLoader)!
export function buildHeroPlacements() {
  const L = TEMPLE_LAYOUT;
  const list = [];
  const add = (rec) => {
    list.push({
      scale: [1, 1, 1],
      rotation: [0, 0, 0],
      castInGI: true,
      bakeContactAO: true,
      albedo: [0.46, 0.43, 0.38],
      emissive: [0, 0, 0],
      transmissive: false,
      ...rec,
    });
  };

  // -------------------------------------------------------------------------
  // 1. HERO CENTERPIECE: Master Sword & Pedestal of Time on Upper Sacred Dais
  // -------------------------------------------------------------------------
  add({
    key: 'master_sword_pedestal',
    model: 'master_sword_pedestal.glb',
    position: [0.0, L.upperDaisY, -16.6],
    rotation: [0, 0, 0],
    scale: [1.12, 1.12, 1.12],
    albedo: [0.50, 0.47, 0.42],
  });

  // -------------------------------------------------------------------------
  // 2. TWO MONUMENTAL GODDESS STATUES flanking the Chancel Stairs on stone plinths
  // -------------------------------------------------------------------------
  add({
    key: 'goddess_statue_west',
    model: 'goddess_statue.glb',
    position: [-4.15, L.lowerChancelY + 0.56, -12.65],
    rotation: [0, 0.38, 0],
    scale: [1.14, 1.14, 1.14],
    albedo: [0.54, 0.51, 0.46],
  });
  add({
    key: 'goddess_statue_east',
    model: 'goddess_statue.glb',
    position: [4.15, L.lowerChancelY + 0.56, -12.65],
    rotation: [0, -0.38, 0],
    scale: [1.14, 1.14, 1.14],
    albedo: [0.54, 0.51, 0.46],
  });

  // -------------------------------------------------------------------------
  // 3. TEN GOTHIC CLUSTERED PIERS & ARCHES (5 per side at 5.4m bay spacing)
  //    Local X = 5.54m arch span -> rotate ±PI/2 so arches span along Z,
  //    and local +Z transverse vault springers project INWARD toward X=0!
  // -------------------------------------------------------------------------
  L.pierZs.forEach((z, idx) => {
    add({
      key: `pier_west_${idx}`,
      model: 'gothic_pier_arch.glb',
      position: [-L.naveHalfWidth, 0.0, z],
      rotation: [0, Math.PI * 0.5, 0],
      scale: [1.0, 1.0, 1.0],
      albedo: [0.50, 0.46, 0.40],
    });
    add({
      key: `pier_east_${idx}`,
      model: 'gothic_pier_arch.glb',
      position: [L.naveHalfWidth, 0.0, z],
      rotation: [0, -Math.PI * 0.5, 0],
      scale: [1.0, 1.0, 1.0],
      albedo: [0.50, 0.46, 0.40],
    });
  });

  // -------------------------------------------------------------------------
  // 4. MONUMENTAL 6.56m TRIFORCE ROSE WINDOW TRACERY (North Apse Wall)
  // -------------------------------------------------------------------------
  add({
    key: 'rose_window_tracery',
    model: 'rose_window_tracery.glb',
    position: [0.0, 8.95, L.apseWallZ + 0.22],
    rotation: [0, 0, 0],
    scale: [1.0, 1.0, 1.0],
    albedo: [0.42, 0.39, 0.34],
  });

  // -------------------------------------------------------------------------
  // 5. ELEVEN GOTHIC LANCET WINDOW TRACERIES (3 Apse + 4 West + 4 East)
  // -------------------------------------------------------------------------
  // 3 Apse Sage Lancets (Emerald left, Amber center, Sapphire right)
  add({
    key: 'lancet_apse_emerald',
    model: 'lancet_tracery.glb',
    position: [-3.10, 2.00, L.apseWallZ + 0.24],
    rotation: [0, 0, 0],
    scale: [0.96, 1.0, 1.0],
    albedo: [0.44, 0.41, 0.36],
  });
  add({
    key: 'lancet_apse_amber',
    model: 'lancet_tracery.glb',
    position: [0.00, 2.15, L.apseWallZ + 0.24],
    rotation: [0, 0, 0],
    scale: [1.02, 1.04, 1.0],
    albedo: [0.44, 0.41, 0.36],
  });
  add({
    key: 'lancet_apse_sapphire',
    model: 'lancet_tracery.glb',
    position: [3.10, 2.00, L.apseWallZ + 0.24],
    rotation: [0, 0, 0],
    scale: [0.96, 1.0, 1.0],
    albedo: [0.44, 0.41, 0.36],
  });

  // 4 West Aisle Lancets (X = -9.4, facing +X into nave)
  L.bayCenterZs.forEach((z, idx) => {
    add({
      key: `lancet_west_${idx}`,
      model: 'lancet_tracery.glb',
      position: [-L.aisleHalfWidth + 0.26, 1.90, z],
      rotation: [0, Math.PI * 0.5, 0],
      scale: [0.96, 0.96, 1.0],
      albedo: [0.44, 0.41, 0.36],
    });
  });

  // 4 East Aisle Lancets (X = +9.4, facing -X into nave; bays 1 & 2 Z=+2.7 & -2.7 are SHATTERED OPEN!)
  L.bayCenterZs.forEach((z, idx) => {
    add({
      key: `lancet_east_${idx}`,
      model: 'lancet_tracery.glb',
      position: [L.aisleHalfWidth - 0.26, 1.90, z],
      rotation: [0, -Math.PI * 0.5, 0],
      scale: [0.96, 0.96, 1.0],
      albedo: [0.44, 0.41, 0.36],
    });
  });

  // -------------------------------------------------------------------------
  // 6. CATHEDRAL OAK PEWS (Intact + Tilted/Splintered Broken Pews under Breach)
  //    Scaled 0.78 -> 2.99m wide; placed at X=±3.25m leaving a 3.5m central mirror aisle!
  // -------------------------------------------------------------------------
  const westPewRows = [
    { z:  8.8, broken: false, yaw:  0.00, tiltZ: 0.00, x: -3.25 },
    { z:  6.4, broken: false, yaw:  0.02, tiltZ: 0.00, x: -3.25 },
    { z:  4.0, broken: false, yaw: -0.01, tiltZ: 0.00, x: -3.25 },
    { z:  1.6, broken: true,  yaw:  0.08, tiltZ: 0.00, x: -3.18 },
    { z: -0.8, broken: false, yaw: -0.02, tiltZ: 0.00, x: -3.25 },
    { z: -3.2, broken: false, yaw:  0.01, tiltZ: 0.00, x: -3.25 },
    { z: -5.6, broken: false, yaw:  0.00, tiltZ: 0.00, x: -3.25 },
    { z: -8.0, broken: false, yaw: -0.01, tiltZ: 0.00, x: -3.25 },
  ];
  const eastPewRows = [
    { z:  8.8, broken: false, yaw:  0.01, tiltZ: 0.00, x:  3.25 },
    { z:  6.4, broken: false, yaw: -0.02, tiltZ: 0.00, x:  3.25 },
    { z:  4.0, broken: false, yaw:  0.03, tiltZ: 0.00, x:  3.25 },
    { z:  1.6, broken: true,  yaw: -0.14, tiltZ: 0.00, x:  3.15 },
    // Directly under collapsed vault breach (Z = -2.7..-8.1): smashed & tilted pews!
    { z: -1.1, broken: true,  yaw:  0.24, tiltZ: 0.04, x:  3.45 },
    { z: -3.9, broken: true,  yaw: -0.36, tiltZ: -0.07, x: 3.12 },
    { z: -6.4, broken: true,  yaw:  0.19, tiltZ: 0.05, x:  3.52 },
    { z: -8.4, broken: false, yaw: -0.04, tiltZ: 0.00, x:  3.25 },
  ];

  westPewRows.forEach((p, i) => {
    add({
      key: `pew_w_${i}`,
      model: p.broken ? 'cathedral_pew_broken.glb' : 'cathedral_pew.glb',
      position: [p.x, 0.0, p.z],
      rotation: [0, p.yaw, p.tiltZ],
      scale: [0.78, 0.86, 0.88],
      albedo: [0.18, 0.13, 0.09],
    });
  });
  eastPewRows.forEach((p, i) => {
    add({
      key: `pew_e_${i}`,
      model: p.broken ? 'cathedral_pew_broken.glb' : 'cathedral_pew.glb',
      position: [p.x, 0.0, p.z],
      rotation: [0, p.yaw, p.tiltZ],
      scale: [0.78, 0.86, 0.88],
      albedo: [0.18, 0.13, 0.09],
    });
  });

  // -------------------------------------------------------------------------
  // 7. THREE HANGING WROUGHT-IRON WHEEL CHANDELIERS down the Nave Centerline
  //    Stepped gracefully upward toward the apse so the 6.56m Triforce Rose Window
  //    shines 100% UNOBSTRUCTED down the Grand Nave sightline!
  // -------------------------------------------------------------------------
  [
    { z:  6.8, y: 8.10 },
    { z:  0.6, y: 9.20 },
    { z: -8.6, y: 9.80 },
  ].forEach((ch, idx) => {
    add({
      key: `chandelier_${idx}`,
      model: 'wheel_chandelier.glb',
      position: [0.0, ch.y, ch.z],
      rotation: [0, idx * 0.42, 0],
      scale: [1.0, 1.0, 1.0],
      albedo: [0.12, 0.11, 0.10],
      castInGI: false,
    });
  });

  // -------------------------------------------------------------------------
  // 8. FOUR STANDING CANDELABRA BRAZIERS flanking Goddess Statues & Master Sword
  // -------------------------------------------------------------------------
  [
    { key: 'candelabra_sw', pos: [-2.85, L.lowerChancelY, -12.15], rotY:  0.35 },
    { key: 'candelabra_se', pos: [ 2.85, L.lowerChancelY, -12.15], rotY: -0.35 },
    { key: 'candelabra_nw', pos: [-2.55, L.upperDaisY,    -15.85], rotY:  0.55 },
    { key: 'candelabra_ne', pos: [ 2.55, L.upperDaisY,    -15.85], rotY: -0.55 },
  ].forEach((c) => {
    add({
      key: c.key,
      model: 'standing_candelabra.glb',
      position: c.pos,
      rotation: [0, c.rotY, 0],
      scale: [1.08, 1.08, 1.08],
      albedo: [0.18, 0.15, 0.11],
      castInGI: false,
    });
  });

  // -------------------------------------------------------------------------
  // 9. RUBBLE SLABS & TERRACOTTA AMPHORAE (Smashed under Breach + Chancel Corners)
  // -------------------------------------------------------------------------
  const rubbleSpecs = [
    // Heavy fallen vault masonry slabs beneath the collapsed +X breach
    { key: 'rubble_a_0', model: 'rubble_slab_a.glb', pos: [ 2.25, 0.0, -4.70], rot: [0.04, 0.65, -0.06], sc: 1.35 },
    { key: 'rubble_b_0', model: 'rubble_slab_b.glb', pos: [ 3.70, 0.0, -5.30], rot: [-0.05, 1.92, 0.08], sc: 1.42 },
    { key: 'rubble_a_1', model: 'rubble_slab_a.glb', pos: [ 1.45, 0.0, -2.95], rot: [0.0, -1.10, 0.04], sc: 1.12 },
    { key: 'rubble_b_1', model: 'rubble_slab_b.glb', pos: [ 4.55, 0.0, -3.15], rot: [0.02, 2.40, -0.03], sc: 1.25 },
    { key: 'rubble_a_2', model: 'rubble_slab_a.glb', pos: [ 6.80, 0.0, -2.40], rot: [0.0, 0.35, 0.0], sc: 1.15 },
    { key: 'rubble_b_2', model: 'rubble_slab_b.glb', pos: [ 7.35, 0.0,  2.95], rot: [0.0, 1.20, 0.0], sc: 1.05 },
    { key: 'rubble_a_3', model: 'rubble_slab_a.glb', pos: [-4.45, 0.0,  1.20], rot: [0.0, 2.75, 0.0], sc: 0.95 },
    { key: 'rubble_b_3', model: 'rubble_slab_b.glb', pos: [-6.70, 0.0,  2.35], rot: [0.0, 0.85, 0.0], sc: 1.10 },
    { key: 'rubble_b_4', model: 'rubble_slab_b.glb', pos: [ 2.45, 0.0, -7.10], rot: [0.03, -0.60, 0.0], sc: 1.20 },
  ];
  rubbleSpecs.forEach((r) => {
    add({
      key: r.key,
      model: r.model,
      position: r.pos,
      rotation: r.rot,
      scale: [r.sc, r.sc, r.sc],
      albedo: [0.46, 0.43, 0.38],
    });
  });

  const amphoraSpecs = [
    { key: 'amphora_int_0', model: 'amphora_intact.glb', pos: [-4.55, 0.0, -9.95], rotY: 0.40, sc: 1.15 },
    { key: 'amphora_int_1', model: 'amphora_intact.glb', pos: [-4.10, 0.0, -10.35], rotY: 1.85, sc: 0.92 },
    { key: 'amphora_int_2', model: 'amphora_intact.glb', pos: [ 4.55, 0.0,  9.90], rotY: 2.30, sc: 1.10 },
    { key: 'amphora_int_3', model: 'amphora_intact.glb', pos: [-4.75, L.lowerChancelY, -14.20], rotY: 0.90, sc: 1.05 },
    { key: 'amphora_int_4', model: 'amphora_intact.glb', pos: [ 4.75, L.lowerChancelY, -14.15], rotY: 2.10, sc: 1.08 },
    { key: 'amphora_brk_0', model: 'amphora_broken.glb', pos: [ 3.95, 0.0, -6.15], rotY: 0.80, sc: 1.15 },
    { key: 'amphora_brk_1', model: 'amphora_broken.glb', pos: [ 1.75, 0.0, -4.15], rotY: 2.60, sc: 1.05 },
    { key: 'amphora_brk_2', model: 'amphora_broken.glb', pos: [-4.60, 0.0,  5.95], rotY: 1.45, sc: 1.02 },
    { key: 'amphora_brk_3', model: 'amphora_broken.glb', pos: [ 7.65, 0.0,  1.85], rotY: 0.25, sc: 1.10 },
  ];
  amphoraSpecs.forEach((a) => {
    add({
      key: a.key,
      model: a.model,
      position: a.pos,
      rotation: [0, a.rotY, 0],
      scale: [a.sc, a.sc, a.sc],
      albedo: [0.46, 0.27, 0.17],
    });
  });

  // -------------------------------------------------------------------------
  // 10. FOURTEEN CLIMBING IVY CLUSTERS (Up Piers, Chancel Walls & Cascading from Breach!)
  //     Model flush at Z≈0 protruding +Z, height 4.04m.
  //     Exclude leaf cards from opaque GI shadow ray blocking; use volume GI!
  // -------------------------------------------------------------------------
  const ivySpecs = [
    // Cascading down from the collapsed +X vault breach & clerestory ribs!
    { key: 'ivy_breach_0', pos: [ 4.82,  9.8, -5.3], rot: [0.06, -Math.PI * 0.5, 0.05], sc: [1.35, 1.40, 1.30] },
    { key: 'ivy_breach_1', pos: [ 4.82, 11.4, -3.4], rot: [0.10, -Math.PI * 0.5, -0.08], sc: [1.25, 1.35, 1.25] },
    { key: 'ivy_breach_2', pos: [ 4.82, 10.8, -7.2], rot: [0.08, -Math.PI * 0.5, 0.06], sc: [1.30, 1.38, 1.25] },
    // Climbing up sunlit East piers (X = +5.6, inner face at +4.95)
    { key: 'ivy_pier_e2',  pos: [ 4.95,  0.0, -5.4], rot: [0, -Math.PI * 0.5, 0], sc: [0.95, 1.45, 1.15] },
    { key: 'ivy_pier_e3',  pos: [ 4.95,  4.2, -5.4], rot: [0, -Math.PI * 0.5, 0], sc: [0.85, 1.35, 1.10] },
    { key: 'ivy_pier_e1',  pos: [ 4.95,  0.0,  0.0], rot: [0, -Math.PI * 0.5, 0], sc: [0.90, 1.30, 1.10] },
    { key: 'ivy_pier_e4',  pos: [ 4.95,  0.0, -10.8], rot: [0, -Math.PI * 0.5, 0], sc: [0.92, 1.25, 1.10] },
    // Climbing up shadowed West piers & behind West Goddess Statue
    { key: 'ivy_pier_w2',  pos: [-4.95,  0.0, -5.4], rot: [0,  Math.PI * 0.5, 0], sc: [0.90, 1.35, 1.10] },
    { key: 'ivy_pier_w3',  pos: [-4.95,  0.0, -10.8], rot: [0,  Math.PI * 0.5, 0], sc: [0.95, 1.40, 1.15] },
    { key: 'ivy_pier_w0',  pos: [-4.95,  0.0,  5.4], rot: [0,  Math.PI * 0.5, 0], sc: [0.85, 1.15, 1.05] },
    // Creeping in through shattered East lancet walls (kept clear of Darunia Fire Sage lancet!)
    { key: 'ivy_wall_e1',  pos: [ 9.25,  1.2,  0.4], rot: [0, -Math.PI * 0.5, 0], sc: [0.95, 1.22, 1.00] },
    { key: 'ivy_wall_e2',  pos: [ 9.25,  1.4, -5.2], rot: [0, -Math.PI * 0.5, 0], sc: [0.85, 1.15, 0.90] },
    // Framing the sacred Apse side pilasters flanking the Goddess Statues & Master Sword!
    { key: 'ivy_apse_w',   pos: [-5.35,  0.42, -16.8], rot: [0,  Math.PI * 0.5, 0], sc: [1.15, 1.45, 1.15] },
    { key: 'ivy_apse_e',   pos: [ 5.35,  0.42, -16.8], rot: [0, -Math.PI * 0.5, 0], sc: [1.15, 1.45, 1.15] },
    { key: 'ivy_apse_nw',  pos: [-4.65,  0.42, -20.25], rot: [0, 0, 0], sc: [1.05, 1.50, 1.15] },
    { key: 'ivy_apse_ne',  pos: [ 4.65,  0.42, -20.25], rot: [0, 0, 0], sc: [1.05, 1.50, 1.15] },
  ];
  ivySpecs.forEach((v) => {
    add({
      key: v.key,
      model: 'climbing_ivy_cluster.glb',
      position: v.pos,
      rotation: v.rot,
      scale: v.sc,
      albedo: [0.16, 0.28, 0.11],
      castInGI: false,
      bakeContactAO: false,
    });
  });

  // -------------------------------------------------------------------------
  // 11. SIX SUNLIT COURTYARD TREES outside the shattered lancet bays!
  //     Positioned so trunks & sunlit dappled foliage frame the shattered East & West windows
  //     AND cast organic dappled canopy shadows without blocking the primary breach sunbeam!
  // -------------------------------------------------------------------------
  const treeSpecs = [
    { key: 'tree_east_0', pos: [ 15.8, -0.15,  7.4], rotY: 0.45, sc: [1.22, 1.26, 1.22] },
    { key: 'tree_east_1', pos: [ 14.8, -0.15, -4.8], rotY: 2.15, sc: [1.32, 1.35, 1.32] },
    { key: 'tree_east_2', pos: [ 14.8, -0.15, 10.2], rotY: 1.20, sc: [1.20, 1.22, 1.20] },
    { key: 'tree_west_0', pos: [-13.4, -0.15,  3.2], rotY: 0.90, sc: [1.30, 1.34, 1.30] },
    { key: 'tree_west_1', pos: [-14.0, -0.15, -5.8], rotY: 2.75, sc: [1.25, 1.28, 1.25] },
    { key: 'tree_north',  pos: [-11.5, -0.15, -24.5], rotY: 1.65, sc: [1.40, 1.45, 1.40] },
  ];
  treeSpecs.forEach((t) => {
    add({
      key: t.key,
      model: 'courtyard_tree.glb',
      position: t.pos,
      rotation: [0, t.rotY, 0],
      scale: t.sc,
      albedo: [0.18, 0.28, 0.12],
      castInGI: false, // Let real-time 4K shadow map cast crisp dappled leaves while keeping GI clean!
      bakeContactAO: false,
    });
  });

  return list;
}

// 5 Curated Editorial Viewpoints for Universal Camera UI (matching exact brief specs!)
export const TEMPLE_VIEWPOINTS = [
  {
    label: 'Grand Nave',
    position: [0.0, 2.25, 10.6],
    lookAt: [0.0, 4.45, -16.8],
  },
  {
    label: 'Master Sword & Pedestal',
    position: [1.55, 2.38, -11.45],
    lookAt: [0.0, 2.32, -16.6],
  },
  {
    label: 'Flooded Chancel',
    position: [-0.85, 0.96, 4.4],
    lookAt: [0.0, 3.85, -18.5],
  },
  {
    label: 'Collapsed Vault & Vines',
    position: [-2.65, 1.85, 2.4],
    lookAt: [3.2, 6.2, -5.2],
  },
  {
    label: 'Rose Window Gallery',
    position: [-3.4, 7.2, -1.8],
    lookAt: [0.0, 8.6, -20.0],
  },
];

// Camera walking bounds & simple circle/AABB obstacle avoidance
export const WALK_BOUNDS = {
  minX: -8.6,
  maxX:  8.6,
  minY:  0.6,
  maxY: 15.2,
  minZ: -19.2,
  maxZ:  12.8,
};

// Warm flickering point light specs (localized candlelight + subtle sacred altar rim bounce!)
export const CANDLE_LIGHT_POSITIONS = [
  { pos: [ 0.0, 9.25,  6.8], color: 0xffb866, intensity: 11.0, distance: 15.0 },
  { pos: [ 0.0, 10.35, 0.6], color: 0xffb866, intensity: 11.5, distance: 15.5 },
  { pos: [ 0.0, 10.95,-8.6], color: 0xffb866, intensity: 12.0, distance: 16.0 },
  // Chancel candelabra braziers warming the Goddess Statues & flickering amber rim-fill on the Master Sword pedestal
  { pos: [-2.85, 2.35, -12.15], color: 0xffb662, intensity: 7.5, distance: 10.0 },
  { pos: [ 2.85, 2.35, -12.15], color: 0xffb662, intensity: 7.5, distance: 10.0 },
  { pos: [-2.55, 2.55, -15.85], color: 0xffa042, intensity: 4.3, distance: 4.8 },
  { pos: [ 2.55, 2.55, -15.85], color: 0xffa64a, intensity: 4.0, distance: 5.0 },
];
