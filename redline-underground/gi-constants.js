// REDLINE UNDERGROUND — Shared Modular C++ GI Coordinate Constants
// Zero-dependency pure ESM module imported by BOTH `bake-scene.mjs` (Apple JSC)
// and runtime WebGL2 shaders (`road.js`, `city.js`, `cars.js`, `main.js`).

export const CANYON_PERIOD = 68.0;       // 2 × 34m streetlamp & billboard rhythm
export const CANYON_Y_BASE = 1.0;        // Canyon road surface Y in modular bake space
export const CANYON_HALF_W = 18.5;       // Flanking weathered brick/glass skyscraper wall X
export const CANYON_ROAD_HALF_W = 12.45; // Road + curb barrier half-width
export const CANYON_WALL_H = 26.0;       // Canyon wall height above CANYON_Y_BASE

export const TUNNEL_PERIOD = 28.0;       // 2 × 14m tunnel bays (Bay 0: Cyan-White, Bay 1: Sodium Amber)
export const TUNNEL_Y_BASE = -13.0;      // Sub-Harbor Tunnel road surface Y in modular bake space
export const TUNNEL_ARCH_W = 12.95;      // ROAD_HALF_WIDTH (11.5) + 1.45
export const TUNNEL_ARCH_H = 9.4;        // Tunnel vault crown height above TUNNEL_Y_BASE (-3.6m world Y)
export const TUNNEL_Z_OFFSET = 14.0;     // Periodic tunnel sample window: z in [14.0, 42.0]

// 3D Volumetric L1 SH Probe Grid covering BOTH Sub-Harbor Tunnel (iy=0..4)
// and Midnight Downtown Street Canyon (iy=8..15), separated by 3 solid buffer voxels (iy=5..7)
// so hardware 3D trilinear filtering has ZERO cross-bleed!
export const PROBE_DIMS = [20, 16, 28];
export const PROBE_MIN  = [-20.0, -13.0, 0.0];
export const PROBE_MAX  = [ 20.0,  15.0, CANYON_PERIOD];

// Safe clamped sample Y ranges (voxel centers: iy=0 is -12.125, iy=4 is -5.125; iy=8 is +1.875, iy=15 is +14.125)
export const TUNNEL_SAMPLE_Y_MIN = -12.125;
export const TUNNEL_SAMPLE_Y_MAX =  -5.125;
export const CANYON_SAMPLE_Y_MIN =   1.875;
export const CANYON_SAMPLE_Y_MAX =  14.125;

// 2D UV2 Modular Lightmap Atlas Rectangles (512x512)
// Tunnel Vault Shell: u = [0.02..0.48] (theta 0..1), v = [0.02..0.98] (z mod 28m)
export const UV2_TUNNEL_U0 = 0.02;
export const UV2_TUNNEL_U1 = 0.48;
export const UV2_TUNNEL_V0 = 0.02;
export const UV2_TUNNEL_V1 = 0.98;

// Canyon Wet Road: u = [0.52..0.72] (x in [-12.45..12.45]), v = [0.02..0.98] (z mod 68m)
export const UV2_ROAD_U0 = 0.52;
export const UV2_ROAD_U1 = 0.72;
export const UV2_ROAD_V0 = 0.02;
export const UV2_ROAD_V1 = 0.98;

// Canyon Walls (Left & Right): v = [0.02..0.98] (z mod 68m)
export const UV2_WALL_L_U0 = 0.76;
export const UV2_WALL_L_U1 = 0.86;
export const UV2_WALL_R_U0 = 0.88;
export const UV2_WALL_R_U1 = 0.98;
