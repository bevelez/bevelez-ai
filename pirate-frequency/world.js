// Pirate Frequency (Tape No. 07) — Atomic-Dusk / Neon-Night Mountain View World
// Built from real OpenStreetMap geometry (assets/mountain-view-map.json) with
// spatial-hashed building/rooftop physics, 24 neon grind rails, 18 kicker ramps,
// a 158m Pirate Radio Broadcast Mast, and 19 Mountain View courier zones.

import * as DefaultTHREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchQueued, loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

const CELL_SIZE = 32;

const SPAWN_POINT = Object.freeze({
  x: -75.0,
  y: 0.0,
  z: 535.0,
  yaw: 0.0,
});

const MAST_HUB = Object.freeze({
  x: -128.0,
  z: 262.0,
  height: 158.0,
  deckY: 13.0,
  deckHalf: 4.8,
});

// Hero Nocturnal Coastal Lighthouse & Mossy Basalt Sea-Stack Cove (clear open basin beside Bayfront Promenade)
const LIGHTHOUSE_COVE = Object.freeze({
  x: -148.0,
  y: 0.0,
  z: 468.0,
  basinX: -166.0,
  basinZ: 480.0,
  seawallX: -98.0,
  padY: 8.2,
  lanternY: 33.4,
  spireTopY: 54.0,
  cabinX: -139.8,
  cabinY: 8.2,
  cabinZ: 474.8,
});

// Blender 4.5 craft-v3 Hero Coastal Lighthouse GLB (11.4K tris, embedded WebP PBR + COLOR_0 BVH AO, Beacon_Rotor node)
const HERO_LIGHTHOUSE_GLB_URL = './assets/craft-v3/pirate_radio_lighthouse_v3.glb';

// 19 curated Mountain View spots along the Downtown Castro -> Creek -> Shoreline corridor
// (includes all 14 canonical spots + 5 corridor connectors so every spot has >=2 nearby
// pickups in [180m, 450m] and >=3 dramatic dropoffs in [350m, 950m], all >=23m clear of buildings).
const ZONE_DEFS = [
  { id: 'castro-vinyl', name: 'Castro Vinyl Vault', x: -30.0, y: 0, z: 315.0, neighborhood: 'Downtown Castro' },
  { id: 'dana-espresso', name: 'Dana St Espresso', x: 175.0, y: 0, z: 330.0, neighborhood: 'Downtown East' },
  { id: 'pioneer-park', name: 'Pioneer Park Gazebo', x: -415.0, y: 0, z: 705.0, neighborhood: 'Downtown South' },
  { id: 'civic-center', name: 'Civic Center Plaza', x: -215.0, y: 0, z: 680.0, neighborhood: 'Downtown Castro' },
  { id: 'caltrain-platform', name: 'Caltrain Platform', x: 130.0, y: 0, z: 225.0, neighborhood: 'Transit Center' },
  { id: 'evelyn-tower', name: 'Evelyn Ave Tower', x: -155.0, y: 0, z: 70.0, neighborhood: 'Transit West' },
  { id: 'landels-bridge', name: 'Landels Footbridge', x: 435.0, y: 0, z: 100.0, neighborhood: 'Stevens Creek' },
  { id: 'whisman-skate', name: 'Whisman Skate Spot', x: 610.0, y: 0, z: -225.0, neighborhood: 'Whisman Station' },
  { id: 'rengstorff-bowl', name: 'Rengstorff Bowl', x: -375.0, y: 0, z: -235.0, neighborhood: 'Shoreline West' },
  { id: 'middlefield-hub', name: 'Middlefield Signal Box', x: -200.0, y: 0, z: -510.0, neighborhood: 'Midtown Shoreline' },
  { id: 'stevens-overpass', name: 'Stevens Creek Overpass', x: 295.0, y: 0, z: -670.0, neighborhood: 'Creek Trail' },
  { id: 'moffett-gate', name: 'Moffett Gate', x: 520.0, y: 0, z: -920.0, neighborhood: 'Moffett Corridor' },
  { id: 'bayshore-arch', name: 'Bayshore 101 Overpass', x: -50.0, y: 0, z: -885.0, neighborhood: 'US-101 Crossing' },
  { id: 'la-avenida', name: 'La Avenida Neon Diner', x: -40.0, y: 0, z: -1230.0, neighborhood: 'North Bayshore' },
  { id: 'chm-plaza', name: 'Computer History Plaza', x: 75.0, y: 0, z: -1660.0, neighborhood: 'Silicon Corridor' },
  { id: 'crittenden-trail', name: 'Shoreline Creek Bridge', x: 85.0, y: 0, z: -2040.0, neighborhood: 'Stevens Creek North' },
  { id: 'charleston-arcade', name: 'Charleston Arcade', x: -135.0, y: 0, z: -2430.0, neighborhood: 'Googleplex West' },
  { id: 'gradient-canopy', name: 'Gradient Canopy', x: 45.0, y: 0, z: -2745.0, neighborhood: 'Bayshore Campus' },
  { id: 'shoreline-stage', name: 'Shoreline Tent Stage', x: -130.0, y: 0, z: -3085.0, neighborhood: 'Shoreline Park' },
];

// 24 Neon Grind Rails (CatmullRomCurve3 splines along real streets, bridges, overpasses & rooftops)
const RAIL_DEFS = [
  {
    id: 'rail-castro-plaza',
    name: 'Castro Plaza Median',
    color: 'cyan',
    points: [[-74.2, 1.25, 521.0], [-74.8, 1.34, 496.8], [-74.0, 1.45, 465.0], [-69.7, 1.58, 435.9], [-62.0, 1.65, 405.0], [-47.2, 1.51, 366.2], [-34.0, 1.35, 335.0]],
  },
  {
    id: 'rail-castro-north',
    name: 'Castro Station Express',
    color: 'yellow',
    points: [[-22.0, 1.35, 302.0], [-12.0, 1.43, 276.2], [4.0, 1.6, 245.0], [25.9, 2.07, 218.8], [52.0, 2.4, 202.0], [85.0, 1.98, 208.3], [112.0, 1.45, 220.0]],
  },
  {
    id: 'rail-civic-pioneer',
    name: 'Civic-to-Pioneer Sky Arc',
    color: 'cyan',
    points: [[-138.0, 1.4, 545.0], [-160.7, 12.5, 601.4], [-198.0, 20.5, 662.0], [-255.1, 21.0, 685.2], [-315.0, 21.0, 695.0], [-363.8, 12.5, 701.6], [-398.0, 1.4, 704.0]],
  },
  {
    id: 'rail-villa-west',
    name: 'Villa Street Neon Line',
    color: 'yellow',
    points: [[2.0, 1.4, 242.0], [-30.4, 4.5, 225.8], [-72.0, 10.5, 205.0], [-112.5, 12.2, 189.3], [-145.0, 12.0, 168.0], [-154.6, 10.8, 124.7], [-155.0, 1.4, 86.0]],
  },
  {
    id: 'rail-dana-east',
    name: 'Dana Street Espresso Rail',
    color: 'cyan',
    points: [[-22.0, 1.4, 540.0], [0.8, 1.6, 494.8], [32.0, 1.8, 432.0], [65.5, 1.85, 353.1], [100.0, 1.8, 292.0], [136.2, 1.6, 304.2], [162.0, 1.4, 326.0]],
  },
  {
    id: 'rail-rooftop-castro-east',
    name: 'Bryant-to-Dana Rooftop Zip',
    color: 'yellow',
    rooftop: true,
    points: [[42.0, 11.8, 485.0], [55.1, 12.4, 462.9], [72.0, 13.2, 435.0], [87.4, 13.4, 411.2], [102.0, 13.0, 388.0], [115.4, 11.4, 362.1], [125.0, 10.1, 342.0]],
  },
  {
    id: 'rail-rooftop-downtown-west',
    name: 'Civic Center Rooftop Zip',
    color: 'cyan',
    rooftop: true,
    points: [[-292.0, 20.2, 659.0], [-273.6, 19.4, 600.1], [-250.0, 19.0, 525.0], [-228.9, 18.2, 458.9], [-208.0, 17.0, 395.0], [-184.9, 15.4, 328.4], [-167.0, 14.7, 278.0]],
  },
  {
    id: 'rail-rooftop-hope-skywire',
    name: 'Pirate Mast Highwire',
    color: 'yellow',
    rooftop: true,
    points: [[-34.0, 13.0, 144.0], [-47.6, 14.2, 162.1], [-65.0, 16.0, 185.0], [-80.7, 16.6, 204.9], [-96.0, 16.2, 224.0], [-111.9, 14.9, 243.4], [-124.0, 13.8, 258.0]],
  },
  {
    id: 'rail-caltrain-flyover',
    name: 'Caltrain Transit Flyover',
    color: 'cyan',
    points: [[142.0, 1.5, 218.0], [182.4, 10.2, 202.5], [235.0, 12.0, 182.0], [283.7, 12.6, 162.2], [332.0, 11.8, 142.0], [383.1, 10.2, 119.5], [422.0, 1.6, 102.0]],
  },
  {
    id: 'rail-evelyn-central',
    name: 'Central Expressway Overpass',
    color: 'yellow',
    points: [[-165.0, 1.4, 52.0], [-195.6, 4.12, 9.3], [-235.0, 6.8, -45.0], [-270.4, 7.24, -92.4], [-305.0, 6.4, -138.0], [-340.9, 3.92, -184.8], [-368.0, 1.5, -220.0]],
  },
  {
    id: 'rail-rengstorff-middlefield',
    name: 'Rengstorff Bowl Arc',
    color: 'cyan',
    points: [[-362.0, 1.5, -252.0], [-339.4, 5.68, -289.8], [-310.0, 9.8, -338.0], [-282.3, 10.61, -380.8], [-255.0, 9.4, -422.0], [-227.1, 5.42, -464.2], [-206.0, 1.5, -496.0]],
  },
  {
    id: 'rail-shoreline-midtown',
    name: 'Shoreline Midtown Viaduct',
    color: 'yellow',
    points: [[-148.0, 1.4, 48.0], [-157.0, 5.11, -24.1], [-168.0, 8.8, -120.0], [-176.6, 9.61, -214.2], [-184.0, 8.6, -310.0], [-190.5, 5.04, -411.9], [-195.0, 1.5, -490.0]],
  },
  {
    id: 'rail-landels-whisman',
    name: 'Stevens Creek Levee Rail',
    color: 'cyan',
    points: [[448.0, 1.5, 85.0], [473.2, 5.02, 41.4], [505.0, 8.5, -15.0], [532.3, 9.21, -67.0], [558.0, 8.2, -118.0], [583.3, 4.83, -170.4], [602.0, 1.5, -210.0]],
  },
  {
    id: 'rail-creek-ca85-arch',
    name: 'CA-85 Freeway Overpass Arc',
    color: 'yellow',
    points: [[592.0, 1.6, -242.0], [553.2, 7.22, -302.2], [502.0, 12.8, -380.0], [452.2, 14.03, -450.2], [402.0, 12.5, -520.0], [348.8, 7.03, -595.8], [308.0, 1.6, -654.0]],
  },
  {
    id: 'rail-middlefield-creek',
    name: 'Middlefield Creek Span',
    color: 'cyan',
    points: [[-182.0, 1.5, -518.0], [-113.5, 5.52, -539.9], [-25.0, 9.5, -568.0], [55.9, 10.33, -593.2], [135.0, 9.2, -618.0], [216.5, 5.33, -644.1], [278.0, 1.5, -664.0]],
  },
  {
    id: 'rail-moffett-express',
    name: 'Moffett Boulevard Median',
    color: 'yellow',
    points: [[312.0, 1.5, -682.0], [342.6, 4.02, -717.1], [382.0, 6.5, -762.0], [417.9, 6.96, -801.9], [452.0, 6.2, -840.0], [484.4, 3.83, -877.9], [508.0, 1.5, -906.0]],
  },
  {
    id: 'rail-moffett-to-bayshore',
    name: 'Bayshore Connector Ramp',
    color: 'cyan',
    points: [[495.0, 1.6, -922.0], [416.2, 6.07, -916.8], [315.0, 10.5, -910.0], [224.4, 11.44, -904.1], [135.0, 10.2, -898.0], [38.8, 5.88, -890.8], [-35.0, 1.6, -885.0]],
  },
  {
    id: 'rail-us101-skyway',
    name: 'US-101 Pedestrian Skybridge',
    color: 'yellow',
    points: [[-55.0, 1.6, -902.0], [-52.8, 7.7, -949.1], [-50.0, 13.8, -1010.0], [-47.4, 15.33, -1065.8], [-45.0, 13.8, -1120.0], [-43.2, 7.7, -1174.4], [-42.0, 1.6, -1215.0]],
  },
  {
    id: 'rail-north-shoreline-s',
    name: 'La Avenida S-Curve',
    color: 'cyan',
    points: [[-36.0, 1.5, -1248.0], [-19.4, 4.36, -1308.1], [2.0, 7.2, -1385.0], [21.4, 7.8, -1453.3], [40.0, 7.0, -1520.0], [58.4, 4.24, -1590.4], [72.0, 1.5, -1644.0]],
  },
  {
    id: 'rail-chm-crittenden',
    name: 'Silicon Row Monorail',
    color: 'yellow',
    points: [[78.0, 1.5, -1678.0], [79.9, 4.0, -1730.5], [82.0, 6.5, -1798.0], [83.2, 7.12, -1858.9], [84.0, 6.5, -1918.0], [84.6, 4.05, -1978.5], [85.0, 1.6, -2024.0]],
  },
  {
    id: 'rail-creek-charleston',
    name: 'Stevens Creek North Bridge',
    color: 'cyan',
    points: [[75.0, 1.6, -2058.0], [44.8, 10.2, -2111.4], [6.0, 13.8, -2180.0], [-28.2, 15.0, -2241.6], [-62.0, 13.6, -2302.0], [-99.2, 13.2, -2366.1], [-128.0, 1.5, -2415.0]],
  },
  {
    id: 'rail-charleston-canopy',
    name: 'Charleston Solar Paseo',
    color: 'yellow',
    points: [[-122.0, 1.5, -2445.0], [-98.4, 13.8, -2488.9], [-68.0, 14.5, -2545.0], [-40.9, 15.8, -2594.2], [-14.0, 14.2, -2642.0], [15.4, 12.6, -2692.1], [38.0, 1.5, -2730.0]],
  },
  {
    id: 'rail-canopy-solar-swoop',
    name: 'Gradient Canopy Swoop',
    color: 'cyan',
    points: [[92.0, 1.6, -2062.0], [92.5, 11.8, -2159.4], [92.0, 13.4, -2285.0], [90.0, 13.8, -2397.8], [84.0, 13.4, -2510.0], [67.5, 12.4, -2633.1], [52.0, 1.6, -2728.0]],
  },
  {
    id: 'rail-shoreline-tent-finale',
    name: 'Shoreline Amphitheatre Cable Swoop',
    color: 'yellow',
    points: [[55.0, 1.6, -2765.0], [66.7, 9.5, -2830.9], [68.0, 16.5, -2910.0], [34.0, 31.2, -2967.9], [-15.0, 31.2, -3015.0], [-73.7, 11.2, -3051.1], [-122.0, 1.6, -3074.0]],
  },
];

// 18 Atomic-Orange Kicker Ramps angled toward rooftops & high grind rails
const RAMP_DEFS = [
  { id: 'ramp-castro-launch', x: -82, z: 492, dirX: 0.998, dirZ: -0.056, boostVelY: 22.5, forwardBoost: 16.0 },
  { id: 'ramp-bryant-roof', x: 5, z: 515, dirX: 0.777, dirZ: -0.630, boostVelY: 21.5, forwardBoost: 15.0 },
  { id: 'ramp-civic-arts', x: -235, z: 675, dirX: -0.963, dirZ: -0.270, boostVelY: 25.0, forwardBoost: 17.0 },
  { id: 'ramp-pioneer-kicker', x: -385, z: 695, dirX: 0.996, dirZ: -0.088, boostVelY: 19.5, forwardBoost: 15.5 },
  { id: 'ramp-villa-mast', x: -62, z: 265, dirX: -0.994, dirZ: -0.112, boostVelY: 23.0, forwardBoost: 16.5 },
  { id: 'ramp-hope-rooftop', x: -2, z: 185, dirX: -0.615, dirZ: -0.788, boostVelY: 21.5, forwardBoost: 15.5 },
  { id: 'ramp-dana-roof', x: 161, z: 352, dirX: -0.964, dirZ: -0.268, boostVelY: 20.5, forwardBoost: 15.0 },
  { id: 'ramp-caltrain-arch', x: 155, z: 212, dirX: 0.936, dirZ: -0.351, boostVelY: 21.0, forwardBoost: 16.5 },
  { id: 'ramp-evelyn-west', x: -162, z: 62, dirX: -0.564, dirZ: -0.826, boostVelY: 20.0, forwardBoost: 16.0 },
  { id: 'ramp-landels-creek', x: 442, z: 92, dirX: 0.507, dirZ: -0.862, boostVelY: 20.5, forwardBoost: 16.0 },
  { id: 'ramp-whisman-ca85', x: 598, z: -232, dirX: -0.544, dirZ: -0.839, boostVelY: 22.5, forwardBoost: 17.5 },
  { id: 'ramp-rengstorff-lip', x: -368, z: -244, dirX: 0.525, dirZ: -0.851, boostVelY: 21.0, forwardBoost: 16.0 },
  { id: 'ramp-middlefield-fly', x: -192, z: -515, dirX: 0.953, dirZ: -0.302, boostVelY: 21.5, forwardBoost: 16.5 },
  { id: 'ramp-stevens-trail', x: 302, z: -676, dirX: 0.681, dirZ: -0.732, boostVelY: 20.0, forwardBoost: 16.0 },
  { id: 'ramp-us101-south', x: -54, z: -894, dirX: 0.034, dirZ: -0.999, boostVelY: 23.5, forwardBoost: 18.0 },
  { id: 'ramp-chm-boost', x: 76, z: -1668, dirX: 0.046, dirZ: -0.999, boostVelY: 20.0, forwardBoost: 16.0 },
  { id: 'ramp-charleston-gap', x: -126, z: -2438, dirX: 0.477, dirZ: -0.879, boostVelY: 22.5, forwardBoost: 17.0 },
  { id: 'ramp-shoreline-stage', x: 48, z: -2756, dirX: 0.129, dirZ: -0.992, boostVelY: 23.5, forwardBoost: 18.0 },
];

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

async function loadJsonAsset(relBrowserUrl, fallbackPath) {
  if (typeof fetch === 'function') {
    try {
      const res = await fetchQueued(relBrowserUrl);
      if (res && res.ok) return await res.json();
    } catch (_) {
      // Fall through to Node fs fallback for sandboxed verification suites
    }
  }
  if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    const fs = await import('node:fs/promises');
    const raw = await fs.readFile(fallbackPath, 'utf8');
    return JSON.parse(raw);
  }
  throw new Error(`Unable to load map asset: ${relBrowserUrl}`);
}

// Convert flat decimeter array [x0, y0, ...] to world XZ polygon [[worldX, worldZ], ...]
// normalized so signedArea2 < 0 (CCW when viewed from +Y sky -> +Y roof normal & outward wall normals).
function extractWorldPolygon(flatDecimeters) {
  const nRaw = Math.floor(flatDecimeters.length / 2);
  if (nRaw < 3) return null;
  const pts = [];
  for (let i = 0; i < nRaw; i++) {
    const wx = flatDecimeters[i * 2] * 0.1;
    const wz = -flatDecimeters[i * 2 + 1] * 0.1;
    if (pts.length > 0) {
      const prev = pts[pts.length - 1];
      if (Math.hypot(wx - prev[0], wz - prev[1]) < 0.02) continue;
    }
    pts.push([wx, wz]);
  }
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.02) pts.pop();
  }
  if (pts.length < 3) return null;

  let area2 = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % n];
    area2 += x0 * z1 - x1 * z0;
  }
  if (Math.abs(area2) < 1e-3) return null;
  if (area2 > 0) pts.reverse();
  return pts;
}

// Fast 2D ear-clipping triangulator for normalized world XZ polygons (signedArea2 < 0).
function triangulateXZ(pts) {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

  const V = [];
  for (let i = 0; i < n; i++) V.push(i);

  const tris = [];
  let count = 2 * n;
  let v = n - 1;

  const isPointInTri = (ax, az, bx, bz, cx, cz, px, pz) => {
    const c1 = (bx - ax) * (pz - az) - (bz - az) * (px - ax);
    const c2 = (cx - bx) * (pz - bz) - (cz - bz) * (px - bx);
    const c3 = (ax - cx) * (pz - cz) - (az - cz) * (px - cx);
    return c1 <= 1e-6 && c2 <= 1e-6 && c3 <= 1e-6;
  };

  while (V.length > 2) {
    if (count-- <= 0) {
      // Fallback fan for rare self-touching OSM footprints
      for (let i = 1; i + 1 < V.length; i++) tris.push(V[0], V[i], V[i + 1]);
      break;
    }
    const len = V.length;
    let u = v;
    if (u >= len) u = 0;
    v = u + 1;
    if (v >= len) v = 0;
    let w = v + 1;
    if (w >= len) w = 0;

    const ia = V[u], ib = V[v], ic = V[w];
    const [ax, az] = pts[ia];
    const [bx, bz] = pts[ib];
    const [cx, cz] = pts[ic];

    // Convex corner in signedArea2 < 0 winding has cross <= 0
    const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (cross > -1e-7) continue;

    let ear = true;
    for (let p = 0; p < len; p++) {
      if (p === u || p === v || p === w) continue;
      const [px, pz] = pts[V[p]];
      if (isPointInTri(ax, az, bx, bz, cx, cz, px, pz)) {
        ear = false;
        break;
      }
    }
    if (!ear) continue;

    tris.push(ia, ib, ic);
    V.splice(v, 1);
    count = 2 * V.length;
  }
  return tris;
}

function safeMergeGeometries(THREE, geos) {
  if (!geos || geos.length === 0) return null;
  try {
    const m = mergeGeometries(geos, false);
    if (m && m.attributes && m.attributes.position) return m;
  } catch (_) {
    // Fallback below
  }
  let totalVerts = 0;
  for (const g of geos) {
    const pos = g && g.attributes && g.attributes.position;
    if (pos) totalVerts += pos.count || (pos.array ? pos.array.length / 3 : 0);
  }
  const outPos = new Float32Array(Math.max(3, totalVerts * 3));
  const outNor = new Float32Array(Math.max(3, totalVerts * 3));
  let offset = 0;
  for (const g of geos) {
    const pos = g && g.attributes && g.attributes.position;
    if (!pos || !pos.array) continue;
    const nor = g.attributes.normal;
    if (g.index && g.index.array) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        const k = idx[i] * 3;
        if (offset + 3 > outPos.length) break;
        outPos[offset] = pos.array[k];
        outPos[offset + 1] = pos.array[k + 1];
        outPos[offset + 2] = pos.array[k + 2];
        if (nor && nor.array) {
          outNor[offset] = nor.array[k];
          outNor[offset + 1] = nor.array[k + 1];
          outNor[offset + 2] = nor.array[k + 2];
        } else {
          outNor[offset + 1] = 1;
        }
        offset += 3;
      }
    } else {
      const len = Math.min(pos.array.length, outPos.length - offset);
      outPos.set(pos.array.subarray(0, len), offset);
      if (nor && nor.array) outNor.set(nor.array.subarray(0, len), offset);
      offset += len;
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNor, 3));
  return merged;
}

function buildFlatPolygonsGeometry(THREE, polys) {
  if (!polys || !polys.length) return null;
  const shapeGeos = [];
  for (const poly of polys) {
    if (!poly.p || poly.p.length < 6) continue;
    try {
      const s = new THREE.Shape();
      for (let i = 0; i < poly.p.length; i += 2) {
        const x = poly.p[i] * 0.1;
        const y = poly.p[i + 1] * 0.1;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      const g = new THREE.ShapeGeometry(s);
      if (g.attributes && g.attributes.position && g.attributes.position.count > 0) {
        g.rotateX(-Math.PI / 2);
        shapeGeos.push(g);
      }
    } catch (_) {
      // Skip degenerate shapes
    }
  }
  if (shapeGeos.length > 0) {
    const merged = safeMergeGeometries(THREE, shapeGeos);
    for (const g of shapeGeos) if (typeof g.dispose === 'function') g.dispose();
    if (merged) return merged;
  }

  // Pure-JS fallback for lightweight headless THREE mocks without ShapeGeometry triangulation
  const positions = [];
  const normals = [];
  for (const poly of polys) {
    if (!poly.p || poly.p.length < 6) continue;
    let pts = extractWorldPolygon(poly.p);
    if (!pts) continue;
    if (pts.length > 96) {
      const step = Math.ceil(pts.length / 96);
      pts = pts.filter((_, idx) => idx % step === 0);
    }
    const tris = triangulateXZ(pts);
    for (let i = 0; i < tris.length; i++) {
      const [x, z] = pts[tris[i]];
      positions.push(x, 0, z);
      normals.push(0, 1, 0);
    }
  }
  if (!positions.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return g;
}

function buildRibbonGeometry(THREE, lines, defaultWidth, y) {
  const positions = [];
  const normals = [];
  const indices = [];
  const halfDefault = defaultWidth * 0.5;
  let lineIdx = 0;

  for (const line of lines || []) {
    if (!line.p || line.p.length < 4) continue;
    const ly = y + (lineIdx++ % 7) * 0.002;
    const pts = [];
    for (let i = 0; i < line.p.length; i += 2) {
      const wx = line.p[i] * 0.1;
      const wz = -line.p[i + 1] * 0.1;
      if (pts.length > 0) {
        const prev = pts[pts.length - 1];
        if (Math.hypot(wx - prev[0], wz - prev[1]) < 0.05) continue;
      }
      pts.push([wx, wz]);
    }
    if (pts.length < 2) continue;
    const halfW = line.w ? line.w * 0.5 : halfDefault;
    const base = positions.length / 3;

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const curr = pts[i];
      const next = pts[Math.min(pts.length - 1, i + 1)];

      let d1x = i === 0 ? next[0] - prev[0] : curr[0] - prev[0];
      let d1z = i === 0 ? next[1] - prev[1] : curr[1] - prev[1];
      const l1 = Math.hypot(d1x, d1z) || 1;
      d1x /= l1; d1z /= l1;

      let d2x = i === pts.length - 1 ? next[0] - prev[0] : next[0] - curr[0];
      let d2z = i === pts.length - 1 ? next[1] - prev[1] : next[1] - curr[1];
      const l2 = Math.hypot(d2x, d2z) || 1;
      d2x /= l2; d2z /= l2;

      const n1x = -d1z, n1z = d1x;
      const n2x = -d2z, n2z = d2x;
      let nx = n1x + n2x, nz = n1z + n2z;
      const nl = Math.hypot(nx, nz);
      if (nl < 1e-5) { nx = n1x; nz = n1z; } else { nx /= nl; nz /= nl; }

      const dot = Math.max(0.45, nx * n1x + nz * n1z);
      const miter = Math.min(2.1, 1.0 / dot) * halfW;
      const ox = nx * miter, oz = nz * miter;

      positions.push(curr[0] + ox, ly, curr[1] + oz, curr[0] - ox, ly, curr[1] - oz);
      normals.push(0, 1, 0, 0, 1, 0);

      if (i > 0) {
        const a = base + (i - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (positions.length / 3 > 65535 && THREE.Uint32BufferAttribute) {
    g.setIndex(new THREE.Uint32BufferAttribute(indices, 1));
  } else {
    g.setIndex(indices);
  }
  return g;
}

function fitFootprintBox(flatDecimeters) {
  const pts = [];
  for (let i = 0; i < flatDecimeters.length; i += 2) {
    pts.push([flatDecimeters[i] * 0.1, flatDecimeters[i + 1] * 0.1]);
  }
  const n = pts.length || 1;
  let cx = 0, cy = 0;
  for (const [x, y] of pts) { cx += x; cy += y; }
  cx /= n; cy /= n;

  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) {
    const dx = x - cx, dy = y - cy;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of pts) {
    const u = (x - cx) * ca + (y - cy) * sa;
    const v = -(x - cx) * sa + (y - cy) * ca;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const u0 = (minU + maxU) * 0.5;
  const v0 = (minV + maxV) * 0.5;
  return {
    worldX: cx + u0 * ca - v0 * sa,
    worldZ: -(cy + u0 * sa + v0 * ca),
    ang,
    len: Math.max(4, maxU - minU),
    wid: Math.max(4, maxV - minV),
  };
}

// Pure Catmull-Rom spline evaluation (guarantees identical finite positions/tangents even in headless mocks)
function evalCatmullRomPoint(pts, t) {
  const n = pts.length - 1;
  if (n <= 0) return [pts[0][0], pts[0][1], pts[0][2]];
  const clamped = clamp(t, 0, 1);
  const f = clamped * n;
  const i = Math.min(n - 1, Math.max(0, Math.floor(f)));
  const s = f - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n, i + 2)];
  const s2 = s * s, s3 = s2 * s;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const v0 = (p2[k] - p0[k]) * 0.5;
    const v1 = (p3[k] - p1[k]) * 0.5;
    out[k] =
      (2 * p1[k] - 2 * p2[k] + v0 + v1) * s3 +
      (-3 * p1[k] + 3 * p2[k] - 2 * v0 - v1) * s2 +
      v0 * s +
      p1[k];
  }
  return out;
}

function makeGlowSpriteTexture(THREE, innerRgba, midRgba) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.min(1, Math.hypot(x - c, y - c) / c);
      const edgeFade = Math.max(0, 1 - r * r);
      const falloff = Math.exp(-r * r * 5.2) * edgeFade;
      const core = Math.exp(-r * r * 18.0);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(clamp(midRgba[0] * falloff + innerRgba[0] * core, 0, 255));
      data[idx + 1] = Math.round(clamp(midRgba[1] * falloff + innerRgba[1] * core, 0, 255));
      data[idx + 2] = Math.round(clamp(midRgba[2] * falloff + innerRgba[2] * core, 0, 255));
      data[idx + 3] = Math.round(clamp(255 * Math.min(1, falloff * 0.92 + core * 0.65), 0, 255));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export async function createPirateWorld({ THREE: InjectedTHREE, scene, renderer = null, onProgress } = {}) {
  const THREE = InjectedTHREE || DefaultTHREE;
  const report = (pct, label) => {
    if (typeof onProgress === 'function') {
      try { onProgress(pct, label); } catch (_) { /* ignore UI progress hook errors */ }
    }
  };

  // Shared 2K WebP PBR texture & PMREM loader helpers via global 503-proof queue (safe in headless mocks)
  const canLoadWebGLAssets = Boolean(
    typeof THREE.TextureLoader === 'function' &&
    (renderer?.capabilities || typeof document !== 'undefined')
  );
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);

  function makeNeutralTex(r, g, b, a = 255) {
    if (typeof THREE.DataTexture !== 'function') return null;
    const dt = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
    dt.needsUpdate = true;
    return dt;
  }

  function loadPbrTex(url, { srgb = false, flipY = true, wrap = THREE.RepeatWrapping, rx = 1, ry = 1, onLoad } = {}) {
    if (!canLoadWebGLAssets || typeof THREE.Texture !== 'function') return null;
    const tex = loadTextureQueued(url, {
      srgb,
      flipY,
      wrapS: wrap,
      wrapT: wrap,
      anisotropy: maxAniso,
      onLoad: (loaded) => {
        if (rx !== 1 || ry !== 1) loaded.repeat.set(rx, ry);
        loaded.needsUpdate = true;
        if (onLoad) onLoad(loaded);
      },
    });
    if (rx !== 1 || ry !== 1) tex.repeat.set(rx, ry);
    return tex;
  }

  // Storm-Ocean nocturnal PMREM reflections for brushed steel, riveted brass, mahogany & wet streets
  let envRT = null;
  if (
    canLoadWebGLAssets &&
    renderer?.capabilities &&
    typeof THREE.PMREMGenerator === 'function' &&
    scene
  ) {
    const pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader?.();
    loadTextureQueued('./assets/classics-v2/tex/storm_ocean_sky.webp', {
      srgb: true,
      flipY: true,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      anisotropy: maxAniso,
      onLoad: (skyTex) => {
        if (THREE.EquirectangularReflectionMapping !== undefined) {
          skyTex.mapping = THREE.EquirectangularReflectionMapping;
        }
        try {
          envRT = pmremGen.fromEquirectangular(skyTex);
          scene.environment = envRT.texture;
        } catch (_) { /* ignore */ }
        skyTex.dispose?.();
        pmremGen.dispose?.();
      },
      onError: () => { pmremGen.dispose?.(); },
    });
  }

  // Shared 2K WebP PBR sets
  const metalAlbedo = loadPbrTex('./assets/classics-v2/tex/kronos_brushed_metal.webp', { srgb: true, rx: 2, ry: 2 });
  const metalNormal = loadPbrTex('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', { srgb: false, rx: 2, ry: 2 });
  const metalRough = loadPbrTex('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', { srgb: false, rx: 2, ry: 2 });

  const mahoganyAlbedo = loadPbrTex('./assets/classics-v2/tex/airship_mahogany_planks.webp', { srgb: true, rx: 2, ry: 2 });
  const mahoganyNormal = loadPbrTex('./assets/classics-v2/tex/airship_mahogany_planks-n.webp', { srgb: false, rx: 2, ry: 2 });
  const mahoganyRough = loadPbrTex('./assets/classics-v2/tex/airship_mahogany_planks-r.webp', { srgb: false, rx: 2, ry: 2 });

  const brassAlbedo = loadPbrTex('./assets/classics-v2/tex/airship_brass_riveted.webp', { srgb: true, rx: 2, ry: 2 });
  const brassNormal = loadPbrTex('./assets/classics-v2/tex/airship_brass_riveted-n.webp', { srgb: false, rx: 2, ry: 2 });
  const brassRough = loadPbrTex('./assets/classics-v2/tex/airship_brass_riveted-r.webp', { srgb: false, rx: 2, ry: 2 });

  // Coastal Lighthouse masonry, wet mossy basalt, oxidized wrought iron & weathered quay PBR maps
  const ashlarAlbedo = loadPbrTex('./assets/temple-v2/tex/limestone_ashlar.webp', { srgb: true, rx: 3, ry: 5 });
  const ashlarNormal = loadPbrTex('./assets/temple-v2/tex/limestone_ashlar-n.webp', { srgb: false, rx: 3, ry: 5 });
  const ashlarRough = loadPbrTex('./assets/temple-v2/tex/limestone_ashlar-r.webp', { srgb: false, rx: 3, ry: 5 });

  const mossyRockAlbedo = loadPbrTex('./assets/temple-v2/tex/mossy_stone_trim.webp', { srgb: true, rx: 3, ry: 3 });
  const mossyRockNormal = loadPbrTex('./assets/temple-v2/tex/mossy_stone_trim-n.webp', { srgb: false, rx: 3, ry: 3 });
  const mossyRockRough = loadPbrTex('./assets/temple-v2/tex/mossy_stone_trim-r.webp', { srgb: false, rx: 3, ry: 3 });

  const ironAlbedo = loadPbrTex('./assets/temple-v2/tex/wrought_iron_oxidized.webp', { srgb: true, rx: 2, ry: 2 });
  const ironNormal = loadPbrTex('./assets/temple-v2/tex/wrought_iron_oxidized-n.webp', { srgb: false, rx: 2, ry: 2 });
  const ironRough = loadPbrTex('./assets/temple-v2/tex/wrought_iron_oxidized-r.webp', { srgb: false, rx: 2, ry: 2 });

  const quayStoneAlbedo = loadPbrTex('./assets/classics-v2/tex/solstice_moss_pavers.webp', { srgb: true, rx: 4, ry: 12 });
  const quayStoneNormal = loadPbrTex('./assets/classics-v2/tex/solstice_moss_pavers-n.webp', { srgb: false, rx: 4, ry: 12 });
  const quayStoneRough = loadPbrTex('./assets/classics-v2/tex/solstice_moss_pavers-r.webp', { srgb: false, rx: 4, ry: 12 });

  const concreteAlbedo = loadPbrTex('./assets/wave1-v2/tex/cosmodrome_concrete_weathered.webp', { srgb: true, rx: 2, ry: 2 });
  const concreteNormal = loadPbrTex('./assets/wave1-v2/tex/cosmodrome_concrete_weathered-n.webp', { srgb: false, rx: 2, ry: 2 });
  const concreteRough = loadPbrTex('./assets/wave1-v2/tex/cosmodrome_concrete_weathered-r.webp', { srgb: false, rx: 2, ry: 2 });

  // World-space 2K WebP road asphalt PBR maps for wet nocturnal streets
  let asphReadyCount = 0;
  const roadAsphaltPBR = {
    tAlbedo: { value: makeNeutralTex(72, 68, 86, 255) },
    tNormal: { value: makeNeutralTex(128, 128, 255, 255) },
    tRough: { value: makeNeutralTex(210, 210, 210, 255) },
    tPuddle: { value: makeNeutralTex(128, 128, 128, 255) },
    uReady: { value: 0.0 },
  };
  if (canLoadWebGLAssets) {
    const bumpReady = () => { if (++asphReadyCount >= 3) roadAsphaltPBR.uReady.value = 1.0; };
    loadPbrTex('./assets/night-drive-v2/tex/la_asphalt_albedo.webp', { srgb: true, onLoad: (t) => { roadAsphaltPBR.tAlbedo.value = t; bumpReady(); } });
    loadPbrTex('./assets/night-drive-v2/tex/la_asphalt_albedo-n.webp', { srgb: false, onLoad: (t) => { roadAsphaltPBR.tNormal.value = t; bumpReady(); } });
    loadPbrTex('./assets/night-drive-v2/tex/la_asphalt_albedo-r.webp', { srgb: false, onLoad: (t) => { roadAsphaltPBR.tRough.value = t; bumpReady(); } });
    loadPbrTex('./assets/night-drive-v2/tex/la_asphalt_puddle_mask.webp', { srgb: false, onLoad: (t) => { roadAsphaltPBR.tPuddle.value = t; } });
  }

  report(0.08, 'Tuning 107.7 FM — Loading Mountain View OSM…');
  const bundle = await loadJsonAsset('./assets/mountain-view-map.json?v=3', './assets/mountain-view-map.json');
  const bounds = (bundle.bounds || [-36260, -45641, 34491, 54547]).map((v) => v * 0.1);

  const group = new THREE.Group();
  group.name = 'pirate-frequency-world';
  const osmShowcaseHidden = [];
  const showcaseOnlyGroup = new THREE.Group();
  showcaseOnlyGroup.name = 'coastal-showcase-horizon';
  group.add(showcaseOnlyGroup);
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
    scene.background = new THREE.Color(0x040812);
    scene.fog = new THREE.FogExp2(0x060d1c, 0.00315);
  }

  // ------------------------------------------------------------------
  // 1. 2D Spatial Hash Collision Grid (cellSize = 32m) & Rooftop Access
  // ------------------------------------------------------------------
  report(0.22, 'Indexing rooftops & collision grid…');
  const spatialCells = new Map();
  const solidBuildings = [];
  const cellKey = (gx, gz) => `${gx}:${gz}`;

  for (let idx = 0; idx < bundle.buildings.length; idx++) {
    const b = bundle.buildings[idx];
    if (!b.p || b.p.length < 6) continue;
    const pts = extractWorldPolygon(b.p);
    if (!pts) continue;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const n = pts.length;
    const edgeNx = new Float32Array(n);
    const edgeNz = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[(i + 1) % n];
      if (x0 < minX) minX = x0;
      if (x0 > maxX) maxX = x0;
      if (z0 < minZ) minZ = z0;
      if (z0 > maxZ) maxZ = z0;
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz) || 1;
      // With signedArea2 < 0 winding, outward horizontal normal is (-dz/len, dx/len)
      edgeNx[i] = -dz / len;
      edgeNz[i] = dx / len;
    }

    const rec = {
      id: idx,
      pts,
      edgeNx,
      edgeNz,
      minX,
      maxX,
      minZ,
      maxZ,
      height: Math.max(2.5, Number(b.h) || 4.5),
      kind: b.k || '',
    };
    solidBuildings.push(rec);

    const gx0 = Math.floor(minX / CELL_SIZE);
    const gx1 = Math.floor(maxX / CELL_SIZE);
    const gz0 = Math.floor(minZ / CELL_SIZE);
    const gz1 = Math.floor(maxZ / CELL_SIZE);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = cellKey(gx, gz);
        let bucket = spatialCells.get(k);
        if (!bucket) {
          bucket = [];
          spatialCells.set(k, bucket);
        }
        bucket.push(rec);
      }
    }
  }

  function pointInBuilding(px, pz, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1];
      const xj = pts[j][0], zj = pts[j][1];
      if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  function getMaxBuildingHeightNear(px, pz, margin = 2.5) {
    const gx0 = Math.floor((px - margin) / CELL_SIZE);
    const gx1 = Math.floor((px + margin) / CELL_SIZE);
    const gz0 = Math.floor((pz - margin) / CELL_SIZE);
    const gz1 = Math.floor((pz + margin) / CELL_SIZE);
    let maxH = 0;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = spatialCells.get(cellKey(gx, gz));
        if (!bucket) continue;
        for (let bIdx = 0; bIdx < bucket.length; bIdx++) {
          const b = bucket[bIdx];
          if (b.height <= maxH) continue;
          if (px < b.minX - margin || px > b.maxX + margin || pz < b.minZ - margin || pz > b.maxZ + margin) continue;
          if (pointInBuilding(px, pz, b.pts)) {
            maxH = b.height;
            continue;
          }
          const pts = b.pts;
          for (let i = 0, n = pts.length; i < n; i++) {
            const x0 = pts[i][0], z0 = pts[i][1];
            const x1 = pts[(i + 1) % n][0], z1 = pts[(i + 1) % n][1];
            const ux = x1 - x0, uz = z1 - z0;
            const l2 = ux * ux + uz * uz;
            const t = l2 > 0 ? clamp(((px - x0) * ux + (pz - z0) * uz) / l2, 0, 1) : 0;
            const d = Math.hypot(px - (x0 + ux * t), pz - (z0 + uz * t));
            if (d <= margin) {
              maxH = b.height;
              break;
            }
          }
        }
      }
    }
    return maxH;
  }

  function getGroundHeight(x, z, currentY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
    let groundY = 0;
    const hasCurrentY = Number.isFinite(currentY);

    if (hasCurrentY) {
      // Pirate Mast elevated sky-deck landing pad (connects to rail-rooftop-hope-skywire)
      if (
        currentY >= MAST_HUB.deckY - 0.45 &&
        Math.abs(x - MAST_HUB.x) <= MAST_HUB.deckHalf &&
        Math.abs(z - MAST_HUB.z) <= MAST_HUB.deckHalf
      ) {
        groundY = Math.max(groundY, MAST_HUB.deckY);
      }

      const bucket = spatialCells.get(cellKey(Math.floor(x / CELL_SIZE), Math.floor(z / CELL_SIZE)));
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          if (b.height <= groundY) continue;
          if (currentY < b.height - 0.4) continue;
          if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
          if (pointInBuilding(x, z, b.pts)) {
            groundY = b.height;
          }
        }
      }
    }
    return groundY;
  }

  const visitedStamp = new Int32Array(solidBuildings.length + 64);
  let queryToken = 1;

  function resolveHorizontalCollision(pos, radius = 0.9, playerY) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
      return { hit: false, normalX: 0, normalZ: 0, buildingHeight: 0 };
    }
    const r = Number.isFinite(radius) && radius > 0 ? radius : 0.9;
    const py = Number.isFinite(playerY) ? playerY : (Number.isFinite(pos.y) ? pos.y : 0);

    let hit = false;
    let outNx = 0;
    let outNz = 1;
    let hitHeight = 0;

    for (let pass = 0; pass < 3; pass++) {
      queryToken = (queryToken + 1) | 0;
      if (queryToken <= 0) {
        visitedStamp.fill(0);
        queryToken = 1;
      }

      const gx0 = Math.floor((pos.x - r) / CELL_SIZE);
      const gx1 = Math.floor((pos.x + r) / CELL_SIZE);
      const gz0 = Math.floor((pos.z - r) / CELL_SIZE);
      const gz1 = Math.floor((pos.z + r) / CELL_SIZE);

      let passHit = false;
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const bucket = spatialCells.get(cellKey(gx, gz));
          if (!bucket) continue;

          for (let bIdx = 0; bIdx < bucket.length; bIdx++) {
            const b = bucket[bIdx];
            if (visitedStamp[b.id] === queryToken) continue;
            visitedStamp[b.id] = queryToken;

            // Rooftop rule: if playerY >= bldg.height - 0.4, player rides freely atop roof
            if (py >= b.height - 0.4) continue;
            if (pos.x < b.minX - r || pos.x > b.maxX + r || pos.z < b.minZ - r || pos.z > b.maxZ + r) continue;

            const pts = b.pts;
            const n = pts.length;
            let bestDistSq = Infinity;
            let bestCx = 0, bestCz = 0, bestEdge = 0;

            for (let i = 0; i < n; i++) {
              const x0 = pts[i][0], z0 = pts[i][1];
              const x1 = pts[(i + 1) % n][0], z1 = pts[(i + 1) % n][1];
              const ux = x1 - x0, uz = z1 - z0;
              const l2 = ux * ux + uz * uz;
              const t = l2 > 0 ? clamp(((pos.x - x0) * ux + (pos.z - z0) * uz) / l2, 0, 1) : 0;
              const cx = x0 + ux * t;
              const cz = z0 + uz * t;
              const dx = pos.x - cx;
              const dz = pos.z - cz;
              const d2 = dx * dx + dz * dz;
              if (d2 < bestDistSq) {
                bestDistSq = d2;
                bestCx = cx;
                bestCz = cz;
                bestEdge = i;
              }
            }

            const inside = pointInBuilding(pos.x, pos.z, pts);
            if (!inside && bestDistSq >= r * r) continue;

            const dist = Math.sqrt(bestDistSq);
            let nx = b.edgeNx[bestEdge];
            let nz = b.edgeNz[bestEdge];

            if (!inside) {
              if (dist > 1e-5) {
                nx = (pos.x - bestCx) / dist;
                nz = (pos.z - bestCz) / dist;
              }
              const push = r - dist + 0.002;
              pos.x += nx * push;
              pos.z += nz * push;
            } else {
              if (dist > 1e-5) {
                nx = (bestCx - pos.x) / dist;
                nz = (bestCz - pos.z) / dist;
              }
              pos.x = bestCx + nx * (r + 0.004);
              pos.z = bestCz + nz * (r + 0.004);
            }

            const nl = Math.hypot(nx, nz) || 1;
            outNx = nx / nl;
            outNz = nz / nl;
            hitHeight = Math.max(hitHeight, b.height);
            hit = true;
            passHit = true;
          }
        }
      }
      if (!passHit) break;
    }

    return {
      hit,
      normalX: hit ? outNx : 0,
      normalZ: hit ? outNz : 0,
      buildingHeight: hit ? hitHeight : 0,
    };
  }

  // ------------------------------------------------------------------
  // 2. Nocturnal Coastal Sky Dome, Moonlight, Toggleable Lightning & Horizon
  // ------------------------------------------------------------------
  report(0.35, 'Igniting moonlit coastal sky & horizon…');
  let lightningFlash = 0.0;
  let nextAutoLightningSec = 14.0;

  const hemiLight = new THREE.HemisphereLight(0x4a78a8, 0x0b1220, 0.85);
  const moonDir = new THREE.Vector3(-0.74, 0.44, -0.50).normalize();
  const sunsetDir = moonDir; // Keep uniform alias for wet-asphalt & water glints
  const moonLight = new THREE.DirectionalLight(0x9ecbff, 1.18);
  moonLight.position.copy(moonDir).multiplyScalar(1800);
  const sunsetLight = moonLight;
  const bayRimLight = new THREE.DirectionalLight(0xff9b48, 0.58);
  bayRimLight.position.set(1100, 480, 950);
  const lightningDirLight = new THREE.DirectionalLight(0xcbe8ff, 0.0);
  lightningDirLight.position.set(-400, 900, 120);
  group.add(hemiLight, moonLight, bayRimLight, lightningDirLight);

  const skyUniforms = {
    uTop: { value: new THREE.Color('#03060f') },
    uMid: { value: new THREE.Color('#0a162d') },
    uBand: { value: new THREE.Color('#142844') },
    uHorizon: { value: new THREE.Color('#273b56') },
    uSunDir: { value: moonDir.clone() },
    uTime: { value: 0 },
    uLightning: { value: 0 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(12000, 48, 28),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop, uMid, uBand, uHorizon, uSunDir;
        uniform float uTime;
        uniform float uLightning;
        varying vec3 vDir;

        float skyHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }
        float skyNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x),
            mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float skyFbm(vec2 p) {
          float v = 0.0, a = 0.5;
          mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * skyNoise(p);
            p = m * p * 2.04 + vec2(3.1, 1.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -0.08, 1.0);
          float t1 = smoothstep(-0.04, 0.12, h);
          float t2 = smoothstep(0.09, 0.36, h);
          float t3 = smoothstep(0.28, 0.85, h);
          vec3 col = mix(uHorizon, uBand, t1);
          col = mix(col, uMid, t2);
          col = mix(col, uTop, t3);

          // Subtle coastal storm-cloud strata catching moonlight & warm distant city glow
          vec2 cloudUv = dir.xz / max(dir.y + 0.16, 0.08);
          float c1 = skyFbm(cloudUv * 0.95 + vec2(uTime * 0.008, -uTime * 0.005));
          float c2 = skyFbm(cloudUv * 2.1 - vec2(uTime * 0.012, uTime * 0.004));
          float cloudMask = smoothstep(0.36, 0.78, c1 * 0.72 + c2 * 0.28) * smoothstep(0.01, 0.22, h) * (1.0 - smoothstep(0.45, 0.92, h));

          vec3 mDir = normalize(uSunDir);
          float cosA = max(dot(dir, mDir), 0.0);

          // Silver-rimmed coastal clouds with multi-lobe Henyey-Greenstein forward scattering
          float hgSilver = 0.08 / pow(max(1.0 + 0.68 * 0.68 - 2.0 * 0.68 * cosA, 0.04), 1.5);
          float cloudRim = smoothstep(0.32, 0.64, c1) * (1.0 - smoothstep(0.64, 0.88, c1));
          vec3 cloudCol = mix(vec3(0.04, 0.08, 0.16), vec3(0.24, 0.42, 0.66), clamp(pow(cosA, 3.0) * 0.65 + cloudRim * hgSilver * 0.35, 0.0, 1.0));
          cloudCol += vec3(0.55, 0.78, 1.0) * uLightning * 0.65 * (0.4 + 0.6 * c2);
          col = mix(col, cloudCol, cloudMask * 0.64);

          // Photoreal cratered coastal full moon with spherical limb darkening & soft silver-indigo Mie corona (zero flat white clip!)
          float cosEdge = 0.99906;
          float moonDisc = smoothstep(cosEdge - 0.00004, cosEdge + 0.00008, cosA);
          float rNorm = clamp(sqrt(max(0.0, 1.0 - max(0.0, cosA - cosEdge) / (1.0 - cosEdge))), 0.0, 1.0);
          float limbDark = pow(sqrt(max(0.0, 1.0 - rNorm * rNorm)), 0.48);
          // Tangent-plane coordinates locked cleanly onto the lunar face
          vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
          vec3 mUp = cross(mDir, mRight);
          vec2 mFace = vec2(dot(dir, mRight), dot(dir, mUp)) / max(sqrt(max(1e-6, 1.0 - cosEdge * cosEdge)), 0.01);
          float mareMacro = skyFbm(mFace * 2.15 + vec2(1.4, -0.9));
          float mareDetail = skyFbm(mFace * 5.8 - vec2(2.3, 1.7));
          float craters = skyNoise(mFace * 14.0 + vec2(0.7, 3.2));
          float mariaMask = smoothstep(0.36, 0.68, mareMacro * 0.72 + mareDetail * 0.28);
          vec3 highlands = vec3(0.84, 0.88, 0.94);
          vec3 mariaBasalt = vec3(0.34, 0.39, 0.48);
          vec3 moonTex = mix(mariaBasalt, highlands, mariaMask) * (0.86 + 0.18 * craters);
          // Keep lunar face below AgX blowout threshold so craters & maria stay razor-legible!
          col = mix(col, moonTex * (0.28 + 0.68 * limbDark), moonDisc * (1.0 - cloudMask * 0.46));
          float moonHalo = pow(cosA, 34.0) * 0.16 + pow(cosA, 180.0) * 0.28;
          col += vec3(0.30, 0.52, 0.80) * moonHalo * (1.0 - cloudMask * 0.28);

          // Warm amber harbor horizon glow + subtle cyan/magenta atmospheric night mist
          float horizBand = exp(-abs(h - 0.025) * 14.0);
          float eastFacing = clamp(dot(normalize(dir.xz + vec2(1e-5)), normalize(vec2(0.75, 0.25))), 0.0, 1.0);
          col += vec3(0.42, 0.22, 0.10) * horizBand * (0.28 + 0.45 * eastFacing);
          col += vec3(0.06, 0.28, 0.40) * horizBand * 0.32;

          // Lightning sheet sky flash
          col += vec3(0.32, 0.48, 0.72) * uLightning * (0.35 + 0.65 * cloudMask);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  skyDome.frustumCulled = false;
  skyDome.userData.skipWireframe = true;
  group.add(skyDome);

  // Twinkling night stars
  {
    const rnd = mulberry32(707);
    const starCount = 1500;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(1 - rnd() * 0.82);
      const r = 21500;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 900;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe8ecff,
      size: 2.3,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    stars.userData.skipWireframe = true;
    group.add(stars);
  }

  // Smooth atmospheric coastal mountain & ocean-mist silhouette ring (288-seg feathered horizon, ZERO jagged black pixel bar!)
  {
    const segs = 288;
    const radius = 9800;
    const mPos = [];
    const mUv = [];
    const mIdx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const westRidge = Math.max(0, -ca * 0.6 + sa * 0.8);
      const eastRidge = Math.max(0, ca * 0.85 + sa * 0.25);
      const ridgeNoise =
        Math.sin(a * 7.0 + 0.4) * 0.26 +
        Math.sin(a * 15.0 + 1.7) * 0.14 +
        Math.cos(a * 29.0) * 0.07 +
        Math.sin(a * 53.0 + 0.9) * 0.03;
      const h = 38 + (westRidge * 440 + eastRidge * 310) * (0.64 + ridgeNoise);
      const x = ca * radius, z = sa * radius;
      mPos.push(x, -120, z, x, h, z);
      mUv.push(u, 0, u, 1);
      if (i > 0) {
        const b = (i - 1) * 2;
        mIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const ridgeGeo = new THREE.BufferGeometry();
    ridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    ridgeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mUv, 2));
    ridgeGeo.setIndex(mIdx);
    const ridgeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        void main() {
          // Soft misty nocturnal coastal ridge melting seamlessly into twilight sea-fog (zero stark black bar!)
          vec3 baseCol = vec3(0.026, 0.048, 0.088);
          vec3 crestCol = vec3(0.068, 0.112, 0.175);
          vec3 col = mix(baseCol, crestCol, smoothstep(0.18, 0.96, vUv.y));
          float alpha = smoothstep(1.0, 0.72, vUv.y) * 0.88;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const ridgeMesh = new THREE.Mesh(ridgeGeo, ridgeMat);
    ridgeMesh.frustumCulled = false;
    ridgeMesh.userData.skipWireframe = true;
    group.add(ridgeMesh);
  }

  // ------------------------------------------------------------------
  // 3. Ground, Parks, Bay Water, Roads, Creeks & Caltrain Tracks
  // ------------------------------------------------------------------
  report(0.48, 'Paving neon-dusk streets & creeks…');
  const asphaltUniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uCombo: { value: 0 },
    uSunDir: { value: sunsetDir.clone() },
    uPlayerPos: { value: new THREE.Vector3(SPAWN_POINT.x, 0, SPAWN_POINT.z) },
    uMastPos: { value: new THREE.Vector3(MAST_HUB.x, MAST_HUB.height, MAST_HUB.z) },
    uLighthousePos: { value: new THREE.Vector3(LIGHTHOUSE_COVE.x, LIGHTHOUSE_COVE.lanternY, LIGHTHOUSE_COVE.z) },
    uBeamYaw: { value: 0 },
    uLightning: { value: 0 },
  };

  function applyWetAsphaltShader(mat, puddleStrength = 1.0) {
    if (!mat) return mat;
    // Ultra-dark nocturnal PMREM ceiling so puddles stay deep glossy obsidian mirrors (never light-grey amoeba blobs!)
    mat.envMapIntensity = 0.03;
    mat.customProgramCacheKey = () => `pirate-wet-asphalt-v6-obsidian-mirror-${puddleStrength.toFixed(2)}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = asphaltUniforms.uTime;
      shader.uniforms.uBeat = asphaltUniforms.uBeat;
      shader.uniforms.uCombo = asphaltUniforms.uCombo;
      shader.uniforms.uSunDir = asphaltUniforms.uSunDir;
      shader.uniforms.uPlayerPos = asphaltUniforms.uPlayerPos;
      shader.uniforms.uMastPos = asphaltUniforms.uMastPos;
      shader.uniforms.uLighthousePos = asphaltUniforms.uLighthousePos;
      shader.uniforms.uBeamYaw = asphaltUniforms.uBeamYaw;
      shader.uniforms.uLightning = asphaltUniforms.uLightning;
      shader.uniforms.uPuddleStrength = { value: puddleStrength };
      shader.uniforms.tAsphAlbedo = roadAsphaltPBR.tAlbedo;
      shader.uniforms.tAsphNormal = roadAsphaltPBR.tNormal;
      shader.uniforms.tAsphRough = roadAsphaltPBR.tRough;
      shader.uniforms.tAsphPuddle = roadAsphaltPBR.tPuddle;
      shader.uniforms.uHasAsphPBR = roadAsphaltPBR.uReady;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAsphaltWPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vAsphaltWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uBeat;
          uniform float uCombo;
          uniform vec3 uSunDir;
          uniform vec3 uPlayerPos;
          uniform vec3 uMastPos;
          uniform vec3 uLighthousePos;
          uniform float uBeamYaw;
          uniform float uLightning;
          uniform float uPuddleStrength;
          uniform sampler2D tAsphAlbedo;
          uniform sampler2D tAsphNormal;
          uniform sampler2D tAsphRough;
          uniform sampler2D tAsphPuddle;
          uniform float uHasAsphPBR;
          varying vec3 vAsphaltWPos;

          float pfAsphHash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }

          float pfAsphNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            float a = pfAsphHash21(i);
            float b = pfAsphHash21(i + vec2(1.0, 0.0));
            float c = pfAsphHash21(i + vec2(0.0, 1.0));
            float d = pfAsphHash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
          }

          float pfAsphFbm(vec2 p) {
            float v = 0.0;
            float amp = 0.5;
            mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
            for (int i = 0; i < 3; i++) {
              v += amp * pfAsphNoise(p);
              p = rot * p * 2.03 + vec2(17.1, 31.7);
              amp *= 0.5;
            }
            return v;
          }

          // Concentric raindrop ripple normal perturbation inside puddles (Afterlight benchmark)
          vec2 pfRainRipples(vec2 p, float t) {
            vec2 acc = vec2(0.0);
            for (int i = 0; i < 2; i++) {
              float scale = (i == 0) ? 0.52 : 0.86;
              vec2 gp = p * scale;
              vec2 cell = floor(gp);
              vec2 loc = fract(gp) - 0.5;
              float rnd = pfAsphHash21(cell + float(i) * 19.3);
              float age = fract(t * (0.58 + rnd * 0.34) + rnd * 6.283);
              vec2 ctr = vec2(pfAsphHash21(cell + 4.1) - 0.5, pfAsphHash21(cell + 8.7) - 0.5) * 0.48;
              vec2 d = loc - ctr;
              float dist = length(d);
              float radius = age * 0.46;
              float ring = exp(-pow((dist - radius) * 26.0, 2.0)) * (1.0 - age) * smoothstep(0.0, 0.08, age);
              float wave = sin((dist - radius) * 58.0);
              acc += (d / max(dist, 0.015)) * ring * wave * 0.042;
            }
            return acc;
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float asphDist = length(cameraPosition - vAsphaltWPos);
          float asphDetailFade = 1.0 - smoothstep(140.0, 560.0, asphDist);
          vec2 pCoord = vAsphaltWPos.xz;
          // Longitudinal wet-road drainage sheets & natural rain streaks (zero sharp amoeba blob islands!)
          float pMacro = pfAsphFbm(vec2(pCoord.x * 0.036, pCoord.y * 0.015));
          float pMid = pfAsphNoise(pCoord * 0.10 + vec2(3.7, -5.3));
          float pField = pMacro * 0.74 + pMid * 0.26;
          float pfPbrRough = 0.78;
          if (uHasAsphPBR > 0.5) {
            vec2 pUv = pCoord * 0.11;
            vec3 aTex = texture2D(tAsphAlbedo, pUv).rgb;
            float aLuma = dot(aTex, vec3(0.299, 0.587, 0.114));
            float pTex = texture2D(tAsphPuddle, pCoord * 0.035).r;
            pField = mix(pField, smoothstep(0.18, 0.82, pTex), 0.16);
            pfPbrRough = texture2D(tAsphRough, pUv).g;
            diffuseColor.rgb *= mix(0.62, 1.10, clamp(aLuma * 2.0, 0.0, 1.0));
          }
          float pfPuddle = smoothstep(0.34, 0.82, pField) * uPuddleStrength;
          float pfDamp = smoothstep(0.18, 0.64, pField) * uPuddleStrength;
          float pfGrain = pfAsphNoise(pCoord * 1.65);
          // Physically accurate wet darkening: wet puddles are ALWAYS darker glossy obsidian than dry matte asphalt!
          float wetAlbedo = mix(0.56, 0.06, pfPuddle) * mix(1.0, 0.68, pfDamp * (1.0 - pfPuddle));
          diffuseColor.rgb *= wetAlbedo * (0.86 + 0.22 * pfGrain);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          // Dry tarmac stays matte (0.68..0.84) while standing puddles drop to crisp obsidian mirror (0.035)!
          roughnessFactor = mix(roughnessFactor, clamp(pfPbrRough * 0.88, 0.58, 0.86), asphDetailFade * 0.70);
          roughnessFactor = mix(roughnessFactor, 0.40, pfDamp * 0.55);
          roughnessFactor = mix(roughnessFactor, 0.035, pfPuddle);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (uHasAsphPBR > 0.5 && asphDetailFade > 0.01) {
            vec3 nAsph = texture2D(tAsphNormal, vAsphaltWPos.xz * 0.11).xyz * 2.0 - 1.0;
            float nAmt = asphDetailFade * (1.0 - pfPuddle * 0.85) * 0.16;
            normal = normalize(normal + mat3(viewMatrix) * vec3(nAsph.x * nAmt, 0.0, nAsph.y * nAmt));
          }`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          // Water is pure dielectric (F0=0.02, metalness=0): prevents bright overcast mirror chrome blotches looking down!
          metalnessFactor = mix(metalnessFactor, 0.0, pfPuddle);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            vec3 viewDirW = normalize(cameraPosition - vAsphaltWPos);
            float ripT = uTime * 1.7;
            float rx = sin(vAsphaltWPos.x * 1.85 + vAsphaltWPos.z * 0.65 + ripT) * 0.012;
            float rz = cos(vAsphaltWPos.z * 1.75 - vAsphaltWPos.x * 0.85 + ripT * 1.1) * 0.012;
            vec2 rainR = pfRainRipples(vAsphaltWPos.xz, uTime) * pfPuddle * asphDetailFade;
            vec3 puddleN = normalize(vec3((rx + rainR.x) * asphDetailFade, 1.0, (rz + rainR.y) * asphDetailFade));
            vec3 reflDir = reflect(-viewDirW, puddleN);
            reflDir.y = max(reflDir.y, 0.012);

            float ndv = clamp(dot(puddleN, viewDirW), 0.0, 1.0);
            // Physically exact dielectric water Schlick Fresnel: inky obsidian looking down, mirror streaks at grazing angles!
            float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.2);

            // Ultra-deep midnight obsidian sky bounce (NEVER lighter grey than dry asphalt!)
            float rh = clamp(reflDir.y, 0.0, 1.0);
            vec3 skyRefl = mix(vec3(0.008, 0.018, 0.042), vec3(0.003, 0.008, 0.022), smoothstep(0.0, 0.24, rh));
            skyRefl = mix(skyRefl, vec3(0.001, 0.003, 0.010), smoothstep(0.24, 0.70, rh));
            skyRefl += vec3(0.28, 0.50, 0.82) * uLightning * 0.45;

            // Crisp razor-tight silver moonlight specular glint on rippled puddles
            vec3 mDir = normalize(uSunDir);
            float moonTight = pow(max(dot(reflDir, mDir), 0.0), 180.0);
            skyRefl += vec3(0.76, 0.90, 1.0) * moonTight * 1.10;

            // Vertically-stretched warm tungsten, sodium & cyan neon waterfront reflections slashing across black puddles!
            vec2 projXZ = vAsphaltWPos.xz + reflDir.xz * (10.0 / max(reflDir.y, 0.16));
            vec2 bldgCell = floor(projXZ * 0.052);
            float bldgSeed = pfAsphHash21(bldgCell);
            float bldgH = 0.08 + bldgSeed * 0.22;
            float inSkyline = (1.0 - smoothstep(bldgH - 0.03, bldgH + 0.03, rh)) * smoothstep(0.008, 0.042, rh);

            float colWave = pow(0.5 + 0.5 * sin(projXZ.x * 0.42 + projXZ.y * 0.34 + (rx + rainR.x) * 32.0 + bldgSeed * 6.2831), 3.4);
            float winStreak = smoothstep(0.36, 0.92, colWave);
            float winLit = winStreak * inSkyline * smoothstep(0.36, 0.70, pfAsphNoise(projXZ * 0.12));

            float cPick = pfAsphHash21(bldgCell * 2.17 + vec2(11.3, 7.9));
            vec3 winTint = cPick < 0.64
              ? vec3(1.0, 0.62, 0.20)
              : (cPick < 0.88 ? vec3(0.0, 0.88, 1.0) : vec3(1.0, 0.36, 0.14));
            float beatEq = 1.0 + uBeat * (0.20 + 0.26 * uCombo) * step(0.45, pfAsphHash21(bldgCell * 1.3));
            vec3 windowRefl = winTint * winLit * 0.72 * beatEq * (0.35 + 0.65 * asphDetailFade);

            // Warm 2700K sodium streetlamp vertical streak reflections on wet mirror asphalt
            vec2 lampGrid = vec2(mod(vAsphaltWPos.x + 12.0, 26.0) - 13.0, mod(vAsphaltWPos.z + 14.0, 28.0) - 14.0);
            float lampPool = exp(-dot(lampGrid * vec2(1.4, 0.55), lampGrid * vec2(1.4, 0.55)) * 0.055) * (0.25 + 0.75 * pfPuddle);
            vec3 sodiumRefl = vec3(1.0, 0.58, 0.18) * lampPool * 0.18 * asphDetailFade;

            // Coastal Lighthouse warm amber lantern reflection & sweeping beam glint across obsidian puddles
            vec2 reflXZDir = normalize(reflDir.xz + vec2(1e-5, 0.0));
            vec2 toLH = uLighthousePos.xz - vAsphaltWPos.xz;
            float lhDist = length(toLH);
            vec2 lhDirXZ = toLH / max(lhDist, 1.0);
            float lhAlign = pow(max(dot(reflXZDir, lhDirXZ), 0.0), 34.0);
            float lhFalloff = exp(-lhDist * 0.0052);
            vec2 beamDir = vec2(sin(uBeamYaw), cos(uBeamYaw));
            float beamWash = pow(max(abs(dot(-lhDirXZ, beamDir)), 0.0), 14.0);
            vec3 lhRefl = vec3(1.0, 0.70, 0.24)
                        * lhAlign * lhFalloff * (0.75 + beamWash * 1.45) * (1.0 - smoothstep(0.04, 0.52, rh));

            // Smooth local hoverboard plasma underglow reflection beneath courier (zero binary dry-mask speckle!)
            vec2 dPlayer = vAsphaltWPos.xz - uPlayerPos.xz;
            float playerGlow = exp(-dot(dPlayer, dPlayer) * 0.052) * (0.45 + 0.55 * pfPuddle);
            vec3 boardRefl = mix(vec3(0.0, 0.94, 1.0), vec3(1.0, 0.84, 0.28), uCombo * 0.55) * playerGlow * (0.28 + 0.16 * uBeat);

            // Subtle crisp highlight on concentric raindrop ripple crests
            float rippleGlint = clamp(length(rainR) * 18.0, 0.0, 1.0) * pfPuddle * (0.25 + 0.75 * fresnel);

            float puddleWeight = pfPuddle * fresnel * 0.95;
            float dampSheen = pfDamp * (1.0 - pfPuddle) * fresnel * 0.24;

            vec3 combinedRefl = (skyRefl * 0.26 + windowRefl * 1.08 + lhRefl * 1.45) * puddleWeight
                              + (skyRefl * 0.12 + lhRefl * 0.28) * dampSheen
                              + vec3(0.55, 0.74, 0.92) * rippleGlint * 0.16
                              + sodiumRefl
                              + boardRefl;
            float reflFarFade = 1.0 - smoothstep(380.0, 1350.0, asphDist);
            totalEmissiveRadiance += clamp(combinedRefl * reflFarFade, vec3(0.0), vec3(3.8));
          }`
        );
    };
    return mat;
  }

  const flatLayerMat = (hex, order, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.88,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -order * 0.08,
      polygonOffsetUnits: -order * 4,
      ...extra,
    });

  // Wet coastal slate-asphalt base ground (toggles cleanly with OSM city during Gameplay; Showcase uses continuous ocean!)
  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(48000, 48000),
    applyWetAsphaltShader(flatLayerMat('#090e1a', 0, { roughness: 0.82, metalness: 0.10 }), 0.62)
  );
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set((bounds[0] + bounds[2]) * 0.5, -0.35, -(bounds[1] + bounds[3]) * 0.5);
  group.add(groundPlane);
  osmShowcaseHidden.push(groundPlane);

  const addPolygonLayer = (polys, mat, y) => {
    const g = buildFlatPolygonsGeometry(THREE, polys);
    if (!g) return null;
    const m = new THREE.Mesh(g, mat);
    m.position.y = y;
    group.add(m);
    osmShowcaseHidden.push(m);
    return m;
  };

  addPolygonLayer(bundle.wetland, flatLayerMat('#132332', 1), 0.02);
  addPolygonLayer(bundle.parks, flatLayerMat('#142a2d', 2), 0.05);
  if (bundle.aero) {
    addPolygonLayer(bundle.aero.aprons, applyWetAsphaltShader(flatLayerMat('#1b1933', 4), 0.65), 0.09);
  }

  // Shimmering neon-dusk Bay & Shoreline Lake water
  let waterUniforms = null;
  {
    const waterGeo = buildFlatPolygonsGeometry(THREE, bundle.water);
    if (waterGeo) {
      waterUniforms = {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#0c1738') },
        uShallow: { value: new THREE.Color('#193869') },
        uGlow: { value: new THREE.Color('#ff6b3d') },
      };
      const waterMat = new THREE.ShaderMaterial({
        uniforms: waterUniforms,
        polygonOffset: true,
        polygonOffsetFactor: -0.25,
        polygonOffsetUnits: -12,
        vertexShader: `
          varying vec3 vWPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uDeep, uShallow, uGlow;
          varying vec3 vWPos;
          void main() {
            vec2 p = vWPos.xz;
            float wave = sin(p.x * 0.09 + uTime * 1.4) * 0.5 + cos(p.y * 0.08 - uTime * 1.1) * 0.5;
            vec3 col = mix(uDeep, uShallow, 0.45 + 0.35 * wave);
            float shimmer = smoothstep(0.72, 0.98, sin(p.x * 0.16 - p.y * 0.12 + uTime * 2.2));
            col += uGlow * shimmer * 0.18;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = 0.095;
      group.add(waterMesh);
      osmShowcaseHidden.push(waterMesh);
    }
  }

  // Streets & arterials with bold graphic curb casings (strictly separated Y & polygonOffset orders)
  const ROAD_W = { mw: 13, mwl: 8, tr: 12, trl: 7, pr: 13, prl: 7, se: 10.5, sel: 6, te: 8.5, tel: 6, re: 6.5, pe: 4.0, cy: 2.4 };
  const ROAD_ORDER = ['cy', 'pe', 're', 'tel', 'te', 'sel', 'se', 'prl', 'pr', 'trl', 'tr', 'mwl', 'mw'];
  const ROAD_SURFACE_Y = {};
  const ROAD_PALETTE = {
    re: ['#0e1322', '#172036'],
    te: ['#101627', '#1c2640'],
    se: ['#12182b', '#202b48'],
    pr: ['#141b30', '#253252'],
    tr: ['#161d34', '#2a385c'],
    mw: ['#19213a', '#314066'],
    pe: ['#121828', '#1f2942'],
    cy: ['#0e2534', '#0e2534'],
  };
  const roadsByClass = {};
  for (const r of bundle.roads || []) {
    (roadsByClass[r.c] ||= []).push(r);
  }
  ROAD_ORDER.forEach((c, idx) => {
    const lines = roadsByClass[c];
    if (!lines || !lines.length) return;
    const palKey = ROAD_PALETTE[c] ? c : c.replace(/l$/, '');
    const [fillHex, caseHex] = ROAD_PALETTE[palKey] || ROAD_PALETTE.re;
    const w = ROAD_W[c] || 7;
    const y = 0.15 + idx * 0.035;
    ROAD_SURFACE_Y[c] = y + 0.02;
    if (c !== 'cy') {
      const curbM = new THREE.Mesh(buildRibbonGeometry(THREE, lines, w + 1.8, y), flatLayerMat(caseHex, 8 + idx * 2));
      group.add(curbM);
      osmShowcaseHidden.push(curbM);
    }
    const puddleAmt = c === 'cy' ? 0.55 : 1.0;
    const roadM = new THREE.Mesh(
      buildRibbonGeometry(THREE, lines, w, y + 0.02),
      applyWetAsphaltShader(flatLayerMat(fillHex, 9 + idx * 2, { roughness: 0.78 }), puddleAmt)
    );
    group.add(roadM);
    osmShowcaseHidden.push(roadM);
  });

  if (bundle.streams && bundle.streams.length) {
    const sm = new THREE.Mesh(buildRibbonGeometry(THREE, bundle.streams, 3.6, 0.07), flatLayerMat('#113a62', 3, { emissive: 0x072540, emissiveIntensity: 0.45 }));
    group.add(sm); osmShowcaseHidden.push(sm);
  }
  if (bundle.rail && bundle.rail.length) {
    const rm = new THREE.Mesh(buildRibbonGeometry(THREE, bundle.rail, 3.6, 0.65), flatLayerMat('#3a335c', 36, { metalness: 0.4, roughness: 0.5 }));
    group.add(rm); osmShowcaseHidden.push(rm);
  }
  if (bundle.aero) {
    if (bundle.aero.taxiways && bundle.aero.taxiways.length) {
      const tm = new THREE.Mesh(buildRibbonGeometry(THREE, bundle.aero.taxiways, 22, 0.11), applyWetAsphaltShader(flatLayerMat('#201d38', 6), 0.65));
      group.add(tm); osmShowcaseHidden.push(tm);
    }
    if (bundle.aero.runways && bundle.aero.runways.length) {
      const rw = bundle.aero.runways.map((r) => ({ ...r, w: (r.w || 6) * 10 }));
      const rwm = new THREE.Mesh(buildRibbonGeometry(THREE, rw, 60, 0.13), applyWetAsphaltShader(flatLayerMat('#262342', 7), 0.70));
      group.add(rwm); osmShowcaseHidden.push(rwm);
    }
  }

  // Arterial glowing center dashes aligned cleanly above each road class (zero coplanar rail/road z-fighting)
  {
    const dashPositions = [];
    for (const r of bundle.roads || []) {
      if (!['pr', 'se', 'te', 'tr', 'mw'].includes(r.c)) continue;
      const dashY = (ROAD_SURFACE_Y[r.c] ?? 0.45) + 0.04;
      const p = r.p;
      let carry = 4;
      for (let i = 2; i < p.length; i += 2) {
        const x0 = p[i - 2] * 0.1, z0 = -p[i - 1] * 0.1;
        const x1 = p[i] * 0.1, z1 = -p[i + 1] * 0.1;
        // Focus detail within playable & visible city radius
        if (Math.abs(x0) > 2200 || z0 < -3700 || z0 > 1300) continue;
        const dx = x1 - x0, dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        for (; carry < len; carry += 11) {
          const t = carry / len;
          dashPositions.push(x0 + dx * t, dashY, z0 + dz * t, Math.atan2(-dz, dx));
        }
        carry -= len;
      }
    }
    const dashCount = Math.min(12000, Math.floor(dashPositions.length / 4));
    if (dashCount > 0) {
      const dashGeo = new THREE.BoxGeometry(2.8, 0.036, 0.18);
      const dashMat = new THREE.MeshBasicMaterial({
        color: 0xffb347,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -6,
      });
      const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const sc = new THREE.Vector3(1, 1, 1);
      const pv = new THREE.Vector3();
      for (let i = 0; i < dashCount; i++) {
        pv.set(dashPositions[i * 4], dashPositions[i * 4 + 1], dashPositions[i * 4 + 2]);
        q.setFromAxisAngle(up, dashPositions[i * 4 + 3]);
        m4.compose(pv, q, sc);
        dashMesh.setMatrixAt(i, m4);
      }
      group.add(dashMesh);
      osmShowcaseHidden.push(dashMesh);
    }

    // Streetlight glow sprites along major streets
    const lampPts = [];
    const rndL = mulberry32(404);
    for (const r of bundle.roads || []) {
      if (!['pr', 'se', 'te', 'pe'].includes(r.c)) continue;
      const p = r.p;
      let d = 12;
      for (let i = 2; i < p.length; i += 2) {
        const x0 = p[i - 2] * 0.1, z0 = -p[i - 1] * 0.1;
        const x1 = p[i] * 0.1, z1 = -p[i + 1] * 0.1;
        if (Math.abs(x0) > 2100 || z0 < -3600 || z0 > 1200) continue;
        const dx = x1 - x0, dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const nx = -dz / len, nz = dx / len;
        for (; d < len; d += 44) {
          const t = d / len;
          const side = rndL() > 0.5 ? 1 : -1;
          const lx = x0 + dx * t + nx * 8.5 * side;
          const lz = z0 + dz * t + nz * 8.5 * side;
          // Keep Coastal Lighthouse Cove & Sea-Stack headland strictly clear of stray floating streetlamp dots!
          if (lx > -265 && lx < -92 && lz > 400 && lz < 570) continue;
          lampPts.push(lx, 7.2, lz);
        }
        d -= len;
      }
    }
    if (lampPts.length > 0) {
      const lampGeo = new THREE.BufferGeometry();
      lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPts, 3));
      const lampMat = new THREE.PointsMaterial({
        map: makeGlowSpriteTexture(THREE, [255, 245, 210], [255, 145, 55]),
        color: 0xffcf86,
        size: 7.2,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.76,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      lampMat.customProgramCacheKey = () => 'pf-lamp-glow-clamped';
      lampMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          'gl_PointSize = size;',
          'gl_PointSize = min(size, 26.0);'
        ).replace(
          'gl_PointSize *= ( scale / - mvPosition.z );',
          'gl_PointSize = min(gl_PointSize * ( scale / - mvPosition.z ), 26.0);'
        );
      };
      const lampPoints = new THREE.Points(lampGeo, lampMat);
      lampPoints.frustumCulled = false;
      lampPoints.userData.skipWireframe = true;
      group.add(lampPoints);
      osmShowcaseHidden.push(lampPoints);
    }
  }

  // ------------------------------------------------------------------
  // 4. Merged Cel-Dusk OSM Buildings + Rooftop Neon Trim + Landmarks
  // ------------------------------------------------------------------
  report(0.64, 'Raising 8,011 neon-lit Mountain View buildings…');
  const buildingUniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uCombo: { value: 0 },
  };

  // Shared Volumetric Pirate-Radio Broadcast Light Beam shader factory
  const beamSharedUniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uCombo: { value: 0 },
  };
  const volumetricBeams = [];
  let bldgTrimMesh = null;
  const showcaseHiddenRailMeshes = [];

  function createVolumetricBeam({
    parent,
    x = 0,
    y = 0,
    z = 0,
    length = 480,
    bottomR = 1.8,
    topR = 30.0,
    colorHex = 0x00f0ff,
    intensity = 0.34,
    phase = 0,
    yawSpeed = 0.24,
    yawBase = 0,
    tiltBase = 0.56,
    tiltAmp = 0.18,
    tiltSpeed = 0.38,
  }) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);

    const coneGeo = new THREE.CylinderGeometry(topR, bottomR, length, 24, 1, true);
    if (typeof coneGeo.translate === 'function') {
      coneGeo.translate(0, length * 0.5, 0);
    }

    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: beamSharedUniforms.uTime,
        uBeat: beamSharedUniforms.uBeat,
        uCombo: beamSharedUniforms.uCombo,
        uColor: { value: new THREE.Color(colorHex) },
        uIntensity: { value: intensity },
        uPhase: { value: phase },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBeat;
        uniform float uCombo;
        uniform vec3 uColor;
        uniform float uIntensity;
        uniform float uPhase;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          // Ultra-steep radial edge dissolve so searchlights melt silkily into night mist (zero flat paper triangles!)
          float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
          float edgeFade = pow(clamp(ndv, 0.0, 1.0), 3.4);

          // Smooth axial / height attenuation from emitter into nocturnal coastal sky
          float emitterFade = smoothstep(0.0, 0.08, vUv.y);
          float skyFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.1);

          // Organic mist wisps & atmospheric scattering striations inside the beam
          float wisp1 = 0.5 + 0.5 * sin(vUv.y * 12.0 - uTime * 1.4 + uPhase + sin(vUv.x * 12.566) * 1.6);
          float wisp2 = 0.5 + 0.5 * cos(vUv.y * 23.0 + uTime * 0.9 - vUv.x * 18.84955 + uPhase);
          float fogDensity = 0.42 + 0.58 * (wisp1 * 0.65 + wisp2 * 0.35);

          float beatSurge = 0.85 + uBeat * (0.24 + 0.18 * uCombo) + uCombo * 0.14;
          float coreHot = exp(-vUv.y * 5.2);
          vec3 col = mix(uColor, vec3(1.0, 0.95, 0.86), coreHot * 0.36);

          float alpha = clamp(edgeFade * emitterFade * skyFade * fogDensity * uIntensity * 0.55 * beatSurge, 0.0, 0.36);
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.frustumCulled = false;
    coneMesh.userData.skipWireframe = true;
    pivot.add(coneMesh);
    if (parent && typeof parent.add === 'function') {
      parent.add(pivot);
    }

    const rec = { pivot, mesh: coneMesh, yawSpeed, yawBase, tiltBase, tiltAmp, tiltSpeed, phase };
    pivot.rotation.y = yawBase;
    pivot.rotation.z = tiltBase;
    volumetricBeams.push(rec);
    return rec;
  }

  {
    const WALL_PALETTE = [
      new THREE.Color('#0c1220'),
      new THREE.Color('#0f1626'),
      new THREE.Color('#121826'),
      new THREE.Color('#0a101c'),
      new THREE.Color('#131b2b'),
      new THREE.Color('#0e1522'),
    ];
    const ROOF_COLOR = new THREE.Color('#090e1a');
    const TRIM_COLORS = [
      new THREE.Color('#00f0ff'),
      new THREE.Color('#ff6b1a'),
      new THREE.Color('#ffe042'),
      new THREE.Color('#ff2e88'),
    ];

    const posArr = [];
    const norArr = [];
    const uvArr = [];
    const colArr = [];
    const seedArr = [];
    const bhArr = [];

    const trimPos = [];
    const trimCol = [];

    const rndB = mulberry32(1999);
    const landmarkGroup = new THREE.Group();
    landmarkGroup.name = 'mountain-view-landmarks';

    const buildLandmark = (b) => {
      const box = fitFootprintBox(b.p);
      const H = Math.max(8, Number(b.h) || 20);

      if (b.k === 'hangar1' || b.k === 'hangar') {
        const silver = b.k === 'hangar1';
        const W = box.wid, L = box.len;
        const archSegs = 24;
        const p = [], idx = [];
        for (let zSide = 0; zSide <= 1; zSide++) {
          const xLocal = (zSide - 0.5) * L;
          for (let i = 0; i <= archSegs; i++) {
            const u = -1 + (2 * i) / archSegs;
            const y = H * Math.pow(Math.max(0, 1 - u * u), silver ? 0.62 : 0.5);
            p.push(xLocal, y, u * W * 0.5);
          }
        }
        const stride = archSegs + 1;
        for (let i = 0; i < archSegs; i++) {
          const a = i, c = i + stride;
          idx.push(a, a + 1, c, a + 1, c + 1, c);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({
            color: silver ? 0x4b5888 : 0x383054,
            emissive: silver ? 0x0b1c3d : 0x120a24,
            emissiveIntensity: 0.52,
            roughness: silver ? 0.30 : 0.65,
            metalness: silver ? 0.82 : 0.28,
            map: silver ? metalAlbedo : mahoganyAlbedo,
            normalMap: silver ? metalNormal : mahoganyNormal,
            roughnessMap: silver ? metalRough : mahoganyRough,
            envMapIntensity: silver ? 1.75 : 0.95,
            side: THREE.DoubleSide,
          })
        );
        m.position.set(box.worldX, 0, box.worldZ);
        m.rotation.y = box.ang;
        landmarkGroup.add(m);
        return;
      }

      if (b.k === 'amphitheatre') {
        // Shoreline Amphitheatre iconic glowing twin-peaked tensile tent + stage uplights
        const a = box.len * 0.5, c = box.wid * 0.5;
        const nr = 18, nt = 48;
        const p = [], idx = [];
        const peak = (u, v, px) => Math.exp(-((u - px) * (u - px) + v * v) / 0.075);
        for (let i = 0; i <= nr; i++) {
          const r = i / nr;
          for (let j = 0; j <= nt; j++) {
            const th = (2 * Math.PI * j) / nt;
            const u = r * Math.cos(th), v = r * Math.sin(th);
            const edge = Math.pow(Math.max(0, 1 - r * r), 0.45);
            const h = 5.5 + (H - 5.5) * Math.max(peak(u, v, -0.42), peak(u, v, 0.42)) * (0.35 + 0.65 * edge) + 3.8 * edge;
            p.push(u * a, h, v * c);
          }
        }
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nt; j++) {
            const q = i * (nt + 1) + j;
            idx.push(q, q + nt + 1, q + 1, q + 1, q + nt + 1, q + nt + 2);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const tent = new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({
            color: 0xeae6ff,
            emissive: 0x5c2d91,
            emissiveIntensity: 0.72,
            roughness: 0.45,
            side: THREE.DoubleSide,
          })
        );
        tent.position.set(box.worldX, 0, box.worldZ);
        tent.rotation.y = box.ang;
        const mastMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
        for (const px of [-0.42, 0.42]) {
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.8, H + 12, 8), mastMat);
          spire.position.set(px * a, (H + 12) * 0.5, 0);
          tent.add(spire);
          createVolumetricBeam({
            parent: tent,
            x: px * a,
            y: H + 10.5,
            z: 0,
            length: 420,
            bottomR: 1.7,
            topR: 28.0,
            colorHex: px < 0 ? 0x00f0ff : 0xff2e88,
            intensity: 0.28,
            phase: px < 0 ? 0.4 : 3.5,
            yawSpeed: px < 0 ? 0.22 : -0.20,
            yawBase: px < 0 ? 0.3 : 2.6,
            tiltBase: 0.46,
            tiltAmp: 0.16,
            tiltSpeed: 0.34,
          });
        }
        landmarkGroup.add(tent);
        return;
      }

      if (b.k === 'canopy') {
        // Gradient Canopy / Bay View dragonscale solar pavilion
        const dome = new THREE.Mesh(
          new THREE.CylinderGeometry(box.wid * 0.24, box.len * 0.48, H, 16, 1, false),
          new THREE.MeshStandardMaterial({
            color: 0x34467e,
            emissive: 0x0e2a47,
            emissiveIntensity: 0.60,
            roughness: 0.28,
            metalness: 0.74,
            map: metalAlbedo,
            normalMap: metalNormal,
            roughnessMap: metalRough,
            envMapIntensity: 1.65,
          })
        );
        dome.position.set(box.worldX, H * 0.5, box.worldZ);
        dome.rotation.y = box.ang;
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(box.len * 0.42, 0.45, 6, 32),
          new THREE.MeshBasicMaterial({ color: 0x00f0ff })
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.y = -H * 0.18;
        dome.add(rim);
        landmarkGroup.add(dome);
      }
    };

    for (let bIdx = 0; bIdx < bundle.buildings.length; bIdx++) {
      const b = bundle.buildings[bIdx];
      const k = b.k || '';
      if (k === 'hangar1' || k === 'hangar' || k === 'amphitheatre' || k === 'canopy') {
        buildLandmark(b);
        continue;
      }
      const pts = extractWorldPolygon(b.p);
      if (!pts) continue;

      const h = Math.max(2.6, Number(b.h) || 4.5);
      const seed = rndB();
      const wallTint = WALL_PALETTE[Math.floor(rndB() * WALL_PALETTE.length)];
      const n = pts.length;

      // Extrude walls with exact outward normals & meter-scaled UVs
      let perim = 0;
      for (let i = 0; i < n; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[(i + 1) % n];
        const dx = x1 - x0, dz = z1 - z0;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.05) continue;
        const nx = -dz / segLen, nz = dx / segLen;
        const u0 = perim, u1 = perim + segLen;
        perim = u1;

        // Two CCW triangles: (V00, V10, V11) & (V00, V11, V01)
        posArr.push(
          x0, 0, z0, x1, 0, z1, x1, h, z1,
          x0, 0, z0, x1, h, z1, x0, h, z0
        );
        for (let v = 0; v < 6; v++) {
          norArr.push(nx, 0, nz);
          colArr.push(wallTint.r, wallTint.g, wallTint.b);
          seedArr.push(seed);
          bhArr.push(h);
        }
        uvArr.push(
          u0, 0, u1, 0, u1, h,
          u0, 0, u1, h, u0, h
        );
      }

      // Roof cap
      const roofTris = triangulateXZ(pts);
      for (let i = 0; i < roofTris.length; i++) {
        const [rx, rz] = pts[roofTris[i]];
        posArr.push(rx, h, rz);
        norArr.push(0, 1, 0);
        uvArr.push(rx * 0.1, rz * 0.1);
        colArr.push(ROOF_COLOR.r, ROOF_COLOR.g, ROOF_COLOR.b);
        seedArr.push(seed);
        bhArr.push(h);
      }

      // Crisp rooftop neon trim on taller landmarks (h >= 8.5m) & corridor roofs (h >= 6.2m)
      const px0 = pts[0][0], pz0 = pts[0][1];
      const inCorridor = px0 > -650 && px0 < 750 && pz0 > -3250 && pz0 < 820;
      if (h >= 8.5 || (inCorridor && h >= 6.2 && seed > 0.35)) {
        const tc = TRIM_COLORS[Math.floor(seed * 17) % TRIM_COLORS.length];
        const trimH = 0.28;
        const yBot = h - 0.05, yTop = h + trimH;
        for (let i = 0; i < n; i++) {
          const [x0, z0] = pts[i];
          const [x1, z1] = pts[(i + 1) % n];
          trimPos.push(
            x0, yBot, z0, x1, yBot, z1, x1, yTop, z1,
            x0, yBot, z0, x1, yTop, z1, x0, yTop, z0
          );
          for (let v = 0; v < 6; v++) trimCol.push(tc.r, tc.g, tc.b);
        }
      }
    }

    const bldgGeo = new THREE.BufferGeometry();
    bldgGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    bldgGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norArr, 3));
    bldgGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    bldgGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    bldgGeo.setAttribute('seed', new THREE.Float32BufferAttribute(seedArr, 1));
    bldgGeo.setAttribute('bh', new THREE.Float32BufferAttribute(bhArr, 1));

    const bldgMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.06,
      envMapIntensity: 0.22,
      vertexColors: true,
    });
    bldgMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = buildingUniforms.uTime;
      shader.uniforms.uBeat = buildingUniforms.uBeat;
      shader.uniforms.uCombo = buildingUniforms.uCombo;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float seed;
          attribute float bh;
          varying float vSeed;
          varying float vBh;
          varying vec3 vWPos;
          varying float vWallMask;
          varying vec2 vWallUv;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vSeed = seed;
          vBh = bh;
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWallMask = 1.0 - smoothstep(0.35, 0.65, abs(objectNormal.y));
          vWallUv = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uBeat;
          uniform float uCombo;
          varying float vSeed;
          varying float vBh;
          varying vec3 vWPos;
          varying float vWallMask;
          varying vec2 vWallUv;
          float hash21(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Architectural pilaster banding, damp base darkening & moonlight roof rim
          float groundAO = mix(0.42, 1.06, smoothstep(0.0, 6.5, vWPos.y));
          float pilaster = 0.90 + 0.10 * smoothstep(0.10, 0.22, fract(vWallUv.x / 2.8));
          float floorLedge = 0.92 + 0.08 * smoothstep(0.06, 0.14, fract(vWPos.y / 3.2));
          float roofRim = smoothstep(vBh - 0.85, vBh - 0.08, vWPos.y) * 0.24;
          diffuseColor.rgb *= mix(1.0, groundAO * pilaster * floorLedge + roofRim, vWallMask);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if (vWallMask > 0.5 && vBh > 3.4) {
            vec2 cell = vec2(floor(vWallUv.x / 2.8), floor(vWPos.y / 3.2));
            vec2 f = vec2(fract(vWallUv.x / 2.8), fract(vWPos.y / 3.2));
            float win = step(0.20, f.x) * step(f.x, 0.80) * step(0.22, f.y) * step(f.y, 0.78);
            // Mullion bars inside illuminated windows
            float mullion = 1.0 - 0.55 * (step(0.47, f.x) * step(f.x, 0.53));
            float interiorGrad = mix(0.65, 1.18, 1.0 - f.y);
            win *= step(1.1, vWPos.y) * step(vWPos.y, vBh - 0.45);
            float rnd = hash21(cell + vSeed * 19.7);
            float lit = step(0.56, rnd) * win;
            // Muted atmospheric nocturnal tungsten & warm sodium apartments (receding gently into sea mist!)
            vec3 cWarm2700 = vec3(0.92, 0.58, 0.24);
            vec3 cTungsten = vec3(0.96, 0.74, 0.40);
            vec3 cCyan = vec3(0.24, 0.66, 0.78);
            vec3 cAmber = vec3(0.84, 0.42, 0.16);
            float pick = hash21(cell * 2.3 + vSeed * 7.1);
            vec3 winCol = pick < 0.52 ? cWarm2700 : (pick < 0.78 ? cTungsten : (pick < 0.94 ? cAmber : cCyan));
            float blinds = 0.62 + 0.38 * hash21(cell * 4.1 + vSeed * 3.3);
            // Distance & coastal height-mist attenuation so distant shoreline blocks melt into atmospheric depth!
            float bDist = length(cameraPosition - vWPos);
            float mistFade = exp(-bDist * 0.0046) * (0.45 + 0.55 * smoothstep(0.0, 14.0, vWPos.y));
            float eqPulse = 1.0 + uBeat * (0.10 + 0.16 * uCombo) * step(0.75, vSeed);
            totalEmissiveRadiance += winCol * lit * mullion * interiorGrad * blinds * mistFade * 0.82 * eqPulse;
          }
          // Subtle coastal sea-mist wrap around dark lower shoreline building bases
          {
            float baseDist = length(cameraPosition - vWPos);
            float lowMist = (1.0 - exp(-baseDist * 0.0056)) * exp(-max(vWPos.y, 0.0) * 0.10);
            totalEmissiveRadiance += vec3(0.018, 0.036, 0.068) * lowMist * 0.55;
          }`
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          // Rich nocturnal coastal sea-fog sinking distant boxy shoreline blocks into atmospheric harbor depth!
          {
            float shDist = length(cameraPosition - vWPos);
            float shFog = 1.0 - exp(-pow(shDist * 0.0046, 1.75));
            float lowBand = 0.62 + 0.38 * exp(-max(vWPos.y, 0.0) * 0.09);
            vec3 seaFogCol = vec3(0.022, 0.044, 0.082);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, seaFogCol, clamp(shFog * lowBand, 0.0, 0.84));
          }`
        );
    };

    const bldgMesh = new THREE.Mesh(bldgGeo, bldgMat);
    group.add(bldgMesh);
    group.add(landmarkGroup);
    osmShowcaseHidden.push(bldgMesh, landmarkGroup);

    if (trimPos.length > 0) {
      const trimGeo = new THREE.BufferGeometry();
      trimGeo.setAttribute('position', new THREE.Float32BufferAttribute(trimPos, 3));
      trimGeo.setAttribute('color', new THREE.Float32BufferAttribute(trimCol, 3));
      const trimMat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      });
      bldgTrimMesh = new THREE.Mesh(trimGeo, trimMat);
      bldgTrimMesh.visible = false; // Hidden in moody coastal Showcase, ignites during Hoverboard Gameplay!
      group.add(bldgTrimMesh);
    }
  }

  // Sculpted Blender 4.5 boulevard palms (la_palm_tree.glb) & oaks (courtyard_tree.glb)
  // (strictly clear of streets, zones & ramps, with clean mock fallback)
  {
    const rndT = mulberry32(909);
    const palmSpots = [];
    for (const r of bundle.roads || []) {
      if (!['pr', 'se', 'pe'].includes(r.c)) continue;
      const p = r.p;
      for (let i = 2; i < p.length; i += 2) {
        const x0 = p[i - 2] * 0.1, z0 = -p[i - 1] * 0.1;
        const x1 = p[i] * 0.1, z1 = -p[i + 1] * 0.1;
        if (Math.abs(x0) > 1400 || z0 < -3300 || z0 > 900) continue;
        const dx = x1 - x0, dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 18) continue;
        const nx = -dz / len, nz = dx / len;
        for (let d = 14; d < len; d += 38) {
          if (rndT() > 0.52) continue;
          const side = rndT() > 0.5 ? 1 : -1;
          const tx = x0 + (dx / len) * d + nx * 11.5 * side;
          const tz = z0 + (dz / len) * d + nz * 11.5 * side;
          if (getMaxBuildingHeightNear(tx, tz, 3.0) > 0) continue;
          if (Math.hypot(tx - SPAWN_POINT.x, tz - SPAWN_POINT.z) < 34) continue;
          // Keep our Hero Moonlit Lighthouse Cove & Bayfront Promenade strictly clear of random road trees
          if (tx > -245 && tx < -88 && tz > 406 && tz < 564) continue;
          const dSpawn = Math.hypot(tx - SPAWN_POINT.x, tz - SPAWN_POINT.z);
          palmSpots.push({ x: tx, z: tz, s: 0.78 + rndT() * 0.36, rot: rndT() * Math.PI * 2, isOak: rndT() < 0.28, dSpawn });
          if (palmSpots.length >= 640) break;
        }
        if (palmSpots.length >= 640) break;
      }
      if (palmSpots.length >= 640) break;
    }

    // Add curated coastal palm silhouettes flanking the Bayfront Promenade north & south seawall corners
    const coastalPalmAnchors = [
      { x: -102, z: 556, s: 1.05, rot: 0.4, isOak: false },
      { x: -94, z: 562, s: 0.92, rot: 2.1, isOak: false },
      { x: -103, z: 418, s: 1.12, rot: 1.3, isOak: false },
      { x: -94, z: 412, s: 0.95, rot: 3.7, isOak: false },
      { x: -56, z: 554, s: 1.08, rot: 0.9, isOak: false },
      { x: -55, z: 444, s: 1.02, rot: 2.8, isOak: false },
      { x: -182, z: 416, s: 0.98, rot: 4.1, isOak: false },
    ];
    for (const cp of coastalPalmAnchors) {
      palmSpots.push({ ...cp, dSpawn: Math.hypot(cp.x - SPAWN_POINT.x, cp.z - SPAWN_POINT.z) });
    }

    // Mount fast procedural fallback palms immediately ONLY in non-WebGL mocks; in real browsers stream Blender GLBs non-blocking!
    if (palmSpots.length > 0 && canLoadWebGLAssets && typeof GLTFLoader === 'function') {
      const treeLoader = new GLTFLoader();
      Promise.all([
        loadGLBQueued(treeLoader, './assets/night-drive-v2/models/la_palm_tree.glb'),
        loadGLBQueued(treeLoader, './assets/temple-v2/models/courtyard_tree.glb'),
      ]).then(([palmGltf, oakGltf]) => {
        const palmList = palmSpots.filter((s) => !s.isOak);
        const oakList = palmSpots.filter((s) => s.isOak);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
        const pv = new THREE.Vector3(), sc = new THREE.Vector3();

        if (palmList.length > 0) {
          const pm = {};
          palmGltf.scene.traverse((obj) => {
            if (!obj.isMesh || !obj.geometry) return;
            const mn = (obj.material?.name || '').toLowerCase();
            if (mn === 'palm_trunk') pm.trunk = obj.geometry.clone();
            else if (mn === 'palm_skirt') pm.skirt = obj.geometry.clone();
            else if (mn === 'palm_fronds') pm.fronds = obj.geometry.clone();
          });
          if (pm.trunk && pm.fronds) {
            const sandN = loadPbrTex('./assets/night-drive-v2/tex/desert_sandstone-n.webp', { srgb: false, flipY: false });
            const sandR = loadPbrTex('./assets/night-drive-v2/tex/desert_sandstone-r.webp', { srgb: false, flipY: false });
            const palmTex = loadPbrTex('./assets/night-drive-v2/tex/palm_frond_atlas.webp', { srgb: true, flipY: false, wrap: THREE.ClampToEdgeWrapping });
            const palmN = loadPbrTex('./assets/night-drive-v2/tex/palm_frond_atlas-n.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });
            const palmR = loadPbrTex('./assets/night-drive-v2/tex/palm_frond_atlas-r.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });

            const pTrunkMat = new THREE.MeshStandardMaterial({
              color: 0x262534,
              normalMap: sandN,
              normalScale: new THREE.Vector2(0.55, 0.55),
              roughnessMap: sandR,
              roughness: 0.90,
              envMapIntensity: 0.45,
            });
            const pSkirtMat = new THREE.MeshStandardMaterial({
              color: 0x2e262e,
              roughness: 0.92,
              side: THREE.DoubleSide,
              envMapIntensity: 0.35,
            });
            const pFrondMat = new THREE.MeshStandardMaterial({
              color: 0x123840,
              emissive: 0x051a22,
              emissiveIntensity: 0.35,
              roughness: 0.58,
              side: THREE.DoubleSide,
              envMapIntensity: 0.80,
            });
            const pFanMat = new THREE.MeshStandardMaterial({
              map: palmTex,
              normalMap: palmN,
              roughnessMap: palmR,
              color: 0x2e6f72,
              emissive: 0x061e26,
              emissiveIntensity: 0.32,
              roughness: 0.60,
              alphaTest: 0.38,
              side: THREE.DoubleSide,
              envMapIntensity: 0.72,
            });

            const cardGeos = [];
            const crownCenter = new THREE.Vector3(1.06, 13.78, 0.18);
            for (let ci = 0; ci < 6; ci++) {
              const ang = (ci / 6) * Math.PI * 2 + 0.35;
              const col = ci % 2, row = Math.floor(ci / 2) % 2;
              const u0 = col * 0.5 + 0.015, u1 = (col + 1) * 0.5 - 0.015;
              const v0 = row * 0.5 + 0.015, v1 = (row + 1) * 0.5 - 0.015;
              const card = new THREE.PlaneGeometry(2.45, 2.45, 2, 2);
              const pa = card.attributes.position;
              for (let vi = 0; vi < pa.count; vi++) {
                const pxA = pa.getX(vi), pyA = pa.getY(vi);
                pa.setZ(vi, -(pxA * pxA + pyA * pyA) * 0.12);
              }
              card.computeVertexNormals();
              const uva = card.attributes.uv;
              for (let vi = 0; vi < uva.count; vi++) {
                uva.setXY(vi, u0 + uva.getX(vi) * (u1 - u0), v0 + (1.0 - uva.getY(vi)) * (v1 - v0));
              }
              const mc = new THREE.Matrix4();
              const qY = new THREE.Quaternion().setFromAxisAngle(up, ang);
              const qP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.68 - (ci % 2) * 0.24);
              const rad = new THREE.Vector3(Math.sin(ang) * 1.35, -0.05 + (ci % 2) * 0.42, Math.cos(ang) * 1.35);
              mc.compose(crownCenter.clone().add(rad), qY.multiply(qP), new THREE.Vector3(1, 1, 1));
              card.applyMatrix4(mc);
              cardGeos.push(card.toNonIndexed());
            }
            const fanGeo = safeMergeGeometries(THREE, cardGeos);
            cardGeos.forEach((g) => g.dispose?.());

            const iTrunk = new THREE.InstancedMesh(pm.trunk, pTrunkMat, palmList.length);
            const iSkirt = pm.skirt ? new THREE.InstancedMesh(pm.skirt, pSkirtMat, palmList.length) : null;
            const iFronds = new THREE.InstancedMesh(pm.fronds, pFrondMat, palmList.length);
            const iFans = fanGeo ? new THREE.InstancedMesh(fanGeo, pFanMat, palmList.length) : null;
            palmList.forEach((sp, i) => {
              pv.set(sp.x, 0, sp.z);
              q.setFromAxisAngle(up, sp.rot);
              sc.set(sp.s * 0.85, sp.s * 0.90, sp.s * 0.85);
              m4.compose(pv, q, sc);
              iTrunk.setMatrixAt(i, m4);
              if (iSkirt) iSkirt.setMatrixAt(i, m4);
              iFronds.setMatrixAt(i, m4);
              if (iFans) iFans.setMatrixAt(i, m4);
            });
            group.add(iTrunk, iFronds);
            if (iSkirt) group.add(iSkirt);
            if (iFans) group.add(iFans);
            // Hide distant suburban OSM street palms during pure coastal Showcase; ignite cleanly in Gameplay!
            iTrunk.visible = !showcaseModeActive;
            iFronds.visible = !showcaseModeActive;
            osmShowcaseHidden.push(iTrunk, iFronds);
            if (iSkirt) { iSkirt.visible = !showcaseModeActive; osmShowcaseHidden.push(iSkirt); }
            if (iFans) { iFans.visible = !showcaseModeActive; osmShowcaseHidden.push(iFans); }
          }
        }

        if (oakList.length > 0) {
          const ct = {};
          oakGltf.scene.traverse((obj) => {
            if (!obj.isMesh || !obj.geometry) return;
            const mn = (obj.material?.name || '').toLowerCase();
            if (mn === 'tree_bark') ct.bark = obj.geometry.clone();
            else if (mn === 'foliage_tree_cards') ct.foliage = obj.geometry.clone();
          });
          if (ct.bark && ct.foliage) {
            const posA = ct.foliage.attributes.position, uvA = ct.foliage.attributes.uv;
            if (posA && uvA) {
              const vc = posA.count, idxA = ct.foliage.index ? ct.foliage.index.array : null;
              const tc = Math.floor((idxA ? idxA.length : vc) / 3);
              const par = new Int32Array(vc);
              for (let i = 0; i < vc; i++) par[i] = i;
              const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
              for (let t = 0; t < tc; t++) {
                const a = idxA ? idxA[t * 3] : t * 3, b = idxA ? idxA[t * 3 + 1] : t * 3 + 1, c = idxA ? idxA[t * 3 + 2] : t * 3 + 2;
                const ra = find(a), rb = find(b), rc = find(c);
                par[rb] = ra; par[rc] = ra;
              }
              const rUv = mulberry32(919);
              const cMap = new Map();
              const nuv = new Float32Array(vc * 2), suv = uvA.array;
              for (let i = 0; i < vc; i++) {
                const rt = find(i);
                let cell = cMap.get(rt);
                if (cell === undefined) { cell = Math.floor(rUv() * 4); cMap.set(rt, cell); }
                nuv[i * 2] = ((cell % 2) + clamp(suv[i * 2], 0.015, 0.985)) * 0.5;
                nuv[i * 2 + 1] = (Math.floor(cell / 2) + clamp(1.0 - suv[i * 2 + 1], 0.015, 0.985)) * 0.5;
              }
              ct.foliage.setAttribute('uv', new THREE.BufferAttribute(nuv, 2));
            }
            const oBarkTex = loadPbrTex('./assets/temple-v2/tex/carved_oak_dark.webp', { srgb: true, flipY: false });
            const oBarkN = loadPbrTex('./assets/temple-v2/tex/carved_oak_dark-n.webp', { srgb: false, flipY: false });
            const oLeafTex = loadPbrTex('./assets/temple-v2/tex/courtyard_tree_foliage.webp', { srgb: true, flipY: false, wrap: THREE.ClampToEdgeWrapping });
            const oLeafN = loadPbrTex('./assets/temple-v2/tex/courtyard_tree_foliage-n.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });
            const oBarkMat = new THREE.MeshStandardMaterial({
              map: oBarkTex, normalMap: oBarkN, color: 0x262432, roughness: 0.90, envMapIntensity: 0.45,
            });
            const oLeafMat = new THREE.MeshStandardMaterial({
              map: oLeafTex, normalMap: oLeafN, color: 0x2b5f5c, emissive: 0x061b22, emissiveIntensity: 0.32,
              roughness: 0.62, alphaTest: 0.38, side: THREE.DoubleSide, envMapIntensity: 0.72,
            });
            const iOBark = new THREE.InstancedMesh(ct.bark, oBarkMat, oakList.length);
            const iOLeaf = new THREE.InstancedMesh(ct.foliage, oLeafMat, oakList.length);
            oakList.forEach((sp, i) => {
              pv.set(sp.x, 0, sp.z);
              q.setFromAxisAngle(up, sp.rot);
              sc.set(sp.s * 1.1, sp.s * 1.12, sp.s * 1.1);
              m4.compose(pv, q, sc);
              iOBark.setMatrixAt(i, m4);
              iOLeaf.setMatrixAt(i, m4);
            });
            group.add(iOBark, iOLeaf);
            iOBark.visible = !showcaseModeActive;
            iOLeaf.visible = !showcaseModeActive;
            osmShowcaseHidden.push(iOBark, iOLeaf);
          }
        }
      }).catch(() => { /* ignore in offline/headless mock */ });
    } else if (palmSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 8.5, 6);
      trunkGeo.translate(0, 4.25, 0);
      const crownGeo = new THREE.ConeGeometry(2.9, 2.6, 7);
      crownGeo.translate(0, 8.9, 0);
      const trunkMesh = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshStandardMaterial({ color: 0x1f2233, roughness: 0.9 }),
        palmSpots.length
      );
      const crownMesh = new THREE.InstancedMesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ color: 0x164147, emissive: 0x051c22, emissiveIntensity: 0.35, roughness: 0.8 }),
        palmSpots.length
      );
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      const pv = new THREE.Vector3(), sc = new THREE.Vector3();
      palmSpots.forEach((sp, i) => {
        pv.set(sp.x, 0, sp.z);
        q.setFromAxisAngle(up, sp.rot);
        sc.set(sp.s, sp.s, sp.s);
        m4.compose(pv, q, sc);
        trunkMesh.setMatrixAt(i, m4);
        crownMesh.setMatrixAt(i, m4);
      });
      group.add(trunkMesh, crownMesh);
      osmShowcaseHidden.push(trunkMesh, crownMesh);
    }
  }

  // ------------------------------------------------------------------
  // 5A. HERO LANDMARK: NOCTURNAL COASTAL PIRATE RADIO LIGHTHOUSE,
  //     MOSSY BASALT SEA-STACK, MOONLIT OCEAN SWELLS, 2700K VACUUM-TUBE
  //     & CRT BROADCAST CABIN, RADIO AURORA & BAYFRONT PROMENADE
  // ------------------------------------------------------------------
  report(0.70, 'Sculpting coastal lighthouse, basalt sea-stack & moonlit cove…');

  const coastalHeroGroup = new THREE.Group();
  coastalHeroGroup.name = 'pirate-coastal-lighthouse-cove';
  group.add(coastalHeroGroup);

  // Shared animation uniforms for the coastal cove, moored ship reflections, CRT oscilloscopes, aurora & coastal fog
  const coastalWaterUniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uBeamYaw: { value: 0.45 },
    uLightning: { value: 0 },
    uMoonDir: { value: moonDir.clone() },
    uLighthousePos: { value: new THREE.Vector3(LIGHTHOUSE_COVE.x, LIGHTHOUSE_COVE.lanternY, LIGHTHOUSE_COVE.z) },
    uCabinPos: { value: new THREE.Vector3(LIGHTHOUSE_COVE.cabinX, LIGHTHOUSE_COVE.cabinY + 2.4, LIGHTHOUSE_COVE.cabinZ) },
    uShipPos: { value: new THREE.Vector3(-194.0, 4.8, 454.0) },
    uEndlessBay: { value: 1.0 },
  };
  const crtGreenUniforms = { uTime: { value: 0 }, uBeat: { value: 0 }, uMode: { value: 0.0 } };
  const crtAmberUniforms = { uTime: { value: 0 }, uBeat: { value: 0 }, uMode: { value: 1.0 } };
  const auroraUniforms = { uTime: { value: 0 }, uBeat: { value: 0 }, uCombo: { value: 0 } };
  const coastalFogUniforms = {
    uTime: { value: 0 },
    uBeamYaw: { value: 0.45 },
    uLightning: { value: 0 },
    uLighthouseXZ: { value: new THREE.Vector2(LIGHTHOUSE_COVE.x, LIGHTHOUSE_COVE.z) },
  };

  let lighthouseFresnelRig = null;
  let lighthouseProceduralOptics = null;
  let glbBeaconRotor = null;
  let lighthouseTowerShell = null;
  let lighthouseSpireAntennas = null;
  const cabinTapeReels = [];
  const cabinTubeFilaments = [];
  const navBeaconMats = { port: null, starboard: null };
  let lighthouseLanternLight = null;
  let cabinWarmLight = null;
  let bokehRainPoints = null;
  let bokehRainBasePos = null;
  let heroLighthouseRoot = null;
  let showcaseModeActive = true;

  // --- 5A.1. Wet Granite Cobblestone & Lantern-Lit Timber Harbor Quay Promenade + Seawall ---
  {
    // Procedural 512px running-bond wet granite cobblestone quay PBR texture set (zero empty matte grey slab!)
    const cobbleSize = 512;
    const makeCobbleCanvas = (w, h) => {
      if (typeof document === 'undefined' || !document.createElement) return null;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    const cobbleAlbC = makeCobbleCanvas(cobbleSize, cobbleSize);
    const cobbleNrmC = makeCobbleCanvas(cobbleSize, cobbleSize);
    const cobbleRghC = makeCobbleCanvas(cobbleSize, cobbleSize);
    const caCtx = cobbleAlbC?.getContext?.('2d');
    const cnCtx = cobbleNrmC?.getContext?.('2d');
    const crCtx = cobbleRghC?.getContext?.('2d');
    if (caCtx && cnCtx && crCtx) {
      caCtx.fillStyle = '#0c1118';
      caCtx.fillRect(0, 0, cobbleSize, cobbleSize);
      cnCtx.fillStyle = 'rgb(128,128,255)';
      cnCtx.fillRect(0, 0, cobbleSize, cobbleSize);
      crCtx.fillStyle = 'rgb(218,218,218)';
      crCtx.fillRect(0, 0, cobbleSize, cobbleSize);

      const rows = 16;
      const cols = 8;
      const rowH = cobbleSize / rows;
      const colW = cobbleSize / cols;
      const rndC = mulberry32(94421);
      for (let r = 0; r < rows; r++) {
        const stagger = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + stagger + 2.5;
          const y = r * rowH + 2.5;
          const w = colW - 5.0;
          const h = rowH - 5.0;
          const tone = 30 + Math.floor(rndC() * 26);
          const warmShift = Math.floor((rndC() - 0.5) * 10);
          caCtx.fillStyle = `rgb(${tone + warmShift},${tone + 5},${tone + 14})`;
          caCtx.fillRect(x, y, w, h);
          caCtx.fillStyle = `rgba(140,165,195,${0.08 + rndC() * 0.08})`;
          caCtx.fillRect(x + 1, y + 1, w - 2, 3);
          caCtx.fillStyle = 'rgba(4,7,12,0.52)';
          caCtx.fillRect(x, y + h - 3, w, 3);
          cnCtx.fillStyle = 'rgb(128,178,242)';
          cnCtx.fillRect(x, y, w, 3);
          cnCtx.fillStyle = 'rgb(128,78,242)';
          cnCtx.fillRect(x, y + h - 3, w, 3);
          cnCtx.fillStyle = 'rgb(84,128,242)';
          cnCtx.fillRect(x, y, 3, h);
          cnCtx.fillStyle = 'rgb(172,128,242)';
          cnCtx.fillRect(x + w - 3, y, 3, h);
          const rVal = 110 + Math.floor(rndC() * 58);
          crCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
          crCtx.fillRect(x + 1, y + 1, w - 2, h - 2);
        }
      }
      for (let s = 0; s < 2200; s++) {
        const sx = rndC() * cobbleSize;
        const sy = rndC() * cobbleSize;
        const bright = rndC() > 0.5;
        caCtx.fillStyle = bright ? 'rgba(170,192,220,0.11)' : 'rgba(6,10,16,0.18)';
        caCtx.fillRect(sx, sy, 2, 2);
      }
    }
    const makeCobbleTex = (canvas, srgb = false) => {
      if (!canvas) return null;
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(34, 52);
      t.anisotropy = maxAniso;
      if (srgb && 'colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const cobbleAlbTex = makeCobbleTex(cobbleAlbC, true);
    const cobbleNrmTex = makeCobbleTex(cobbleNrmC, false);
    const cobbleRghTex = makeCobbleTex(cobbleRghC, false);

    const promMat = new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      map: cobbleAlbTex,
      normalMap: cobbleNrmTex,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: cobbleRghTex,
      roughness: 0.78,
      metalness: 0.06,
      envMapIntensity: 0.34,
    });
    promMat.customProgramCacheKey = () => 'pf-wet-cobble-harbor-quay-v2';
    promMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = coastalWaterUniforms.uTime;
      shader.uniforms.uBeamYaw = coastalWaterUniforms.uBeamYaw;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vQuayWPos;`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvQuayWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uTime;
          uniform float uBeamYaw;
          varying vec3 vQuayWPos;
          float qHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
          float qNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(qHash(i), qHash(i+vec2(1,0)), f.x), mix(qHash(i+vec2(0,1)), qHash(i+vec2(1,1)), f.x), f.y);
          }
          float qPuddle(vec2 xz){
            float n1 = qNoise(xz * 0.085);
            float n2 = qNoise(xz * 0.24 + vec2(4.2, -2.7));
            return smoothstep(0.48, 0.74, n1 * 0.64 + n2 * 0.36);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float qp = qPuddle(vQuayWPos.xz);
          // Rich dark midnight wet basalt harbor cobblestones (deep glossy puddles, zero pale frosted glare!)
          diffuseColor.rgb *= mix(0.78, 0.36, qp);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float qpR = qPuddle(vQuayWPos.xz);
          roughnessFactor = mix(roughnessFactor, 0.12, qpR * 0.88);`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          {
            // Rich 2700K golden harbor streetlamp & crate-lantern reflections shimmering over dark rain-wet granite setts!
            float qpE = qPuddle(vQuayWPos.xz);
            vec3 qV = normalize(cameraPosition - vQuayWPos);
            float fres = pow(1.0 - max(qV.y, 0.0), 4.0);
            vec3 lampGlint = vec3(0.0);
            float lzNear = clamp(floor((vQuayWPos.z - 422.0) / 25.0 + 0.5) * 25.0 + 422.0, 422.0, 550.0);
            vec3 lp1 = vec3(-92.8, 7.6, lzNear);
            vec3 lp2 = vec3(-58.1, 7.6, clamp(floor((vQuayWPos.z - 456.0) / 29.0 + 0.5) * 29.0 + 456.0, 456.0, 544.0));
            for (int k = 0; k < 2; k++) {
              vec3 lp = (k == 0) ? lp1 : lp2;
              vec3 toL = lp - vQuayWPos;
              float dL = length(toL.xz);
              vec3 H = normalize(normalize(toL) + qV);
              float spec = pow(max(H.y, 0.0), mix(22.0, 110.0, qpE)) * exp(-dL * 0.058);
              float pool = exp(-dL * dL * 0.014) * 0.32;
              lampGlint += vec3(1.0, 0.62, 0.20) * (spec * (0.40 + 1.55 * qpE) + pool * (0.45 + 0.55 * qpE));
            }
            // Local warm crate hurricane-lantern puddle bounce around (-81.5, 526.2) and (-78.0, 513.0)
            float dLan1 = length(vQuayWPos.xz - vec2(-81.5, 526.2));
            float dLan2 = length(vQuayWPos.xz - vec2(-78.0, 513.0));
            float crateGlow = (exp(-dLan1 * dLan1 * 0.065) + exp(-dLan2 * dLan2 * 0.065)) * (0.28 + 0.55 * qpE);
            vec3 toLH = vec3(${LIGHTHOUSE_COVE.x.toFixed(1)}, 33.4, ${LIGHTHOUSE_COVE.z.toFixed(1)}) - vQuayWPos;
            vec3 hLH = normalize(normalize(toLH) + qV);
            float lhRef = pow(max(hLH.y, 0.0), mix(28.0, 130.0, qpE)) * exp(-length(toLH.xz) * 0.012);
            vec3 moonSky = vec3(0.018, 0.036, 0.068) * fres * (0.14 + 0.58 * qpE);
            gl_FragColor.rgb += lampGlint + vec3(1.0, 0.58, 0.18) * crateGlow + vec3(1.0, 0.78, 0.42) * lhRef * (0.22 + 0.72 * qpE) + moonSky;
          }`);
    };
    const promMesh = new THREE.Mesh(new THREE.PlaneGeometry(118, 178), promMat);
    promMesh.rotation.x = -Math.PI / 2;
    promMesh.position.set(-40.0, 0.12, 496.0);
    coastalHeroGroup.add(promMesh);

    // Sculpted weathered granite seawall along x = -98 separating wet Promenade from moonlit cove swells
    const seawallMat = new THREE.MeshStandardMaterial({
      color: 0x3b4859,
      map: quayStoneAlbedo,
      normalMap: quayStoneNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: quayStoneRough,
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 1.15,
    });
    const seawallCapMat = new THREE.MeshStandardMaterial({
      color: 0x4f5f72,
      map: concreteAlbedo,
      normalMap: concreteNormal,
      roughnessMap: concreteRough,
      roughness: 0.52,
      metalness: 0.12,
      envMapIntensity: 1.25,
    });
    const seawallBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 152), seawallMat);
    seawallBody.position.set(LIGHTHOUSE_COVE.seawallX, -0.35, 486.0);
    const seawallCoping = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.34, 152.6), seawallCapMat);
    seawallCoping.position.set(LIGHTHOUSE_COVE.seawallX, 0.88, 486.0);
    coastalHeroGroup.add(seawallBody, seawallCoping);

    // Mossy wet granite apron steps & wrought-iron harbor chain bollards along the seawall edge
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x262e3a,
      map: ironAlbedo,
      normalMap: ironNormal,
      roughnessMap: ironRough,
      roughness: 0.42,
      metalness: 0.82,
      envMapIntensity: 1.55,
    });
    const timberWetMat = new THREE.MeshStandardMaterial({
      color: 0x463226,
      map: mahoganyAlbedo,
      normalMap: mahoganyNormal,
      roughnessMap: mahoganyRough,
      roughness: 0.56,
      metalness: 0.08,
      envMapIntensity: 1.10,
    });
    const mossCollarMat = new THREE.MeshStandardMaterial({
      color: 0x284e3c,
      map: mossyRockAlbedo,
      normalMap: mossyRockNormal,
      roughnessMap: mossyRockRough,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.85,
    });

    const bollardGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.92, 10);
    const bollardCapGeo = new THREE.SphereGeometry(0.22, 10, 8);
    for (let z = 420; z <= 552; z += 12) {
      if (z >= 486 && z <= 498) continue; // Keep timber pier entrance open
      const bPost = new THREE.Mesh(bollardGeo, ironMat);
      bPost.position.set(LIGHTHOUSE_COVE.seawallX + 0.6, 1.48, z);
      const bCap = new THREE.Mesh(bollardCapGeo, ironMat);
      bCap.position.set(LIGHTHOUSE_COVE.seawallX + 0.6, 1.96, z);
      coastalHeroGroup.add(bPost, bCap);

      // Timber fender pilings rising out of the moonlit water against the seawall
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 4.4, 9), timberWetMat);
      piling.position.set(LIGHTHOUSE_COVE.seawallX - 2.35, 0.15, z + 3.0);
      piling.rotation.z = (z % 24 === 0 ? 0.04 : -0.03);
      const mossWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.95, 9), mossCollarMat);
      mossWrap.position.set(LIGHTHOUSE_COVE.seawallX - 2.35, 0.28, z + 3.0);
      coastalHeroGroup.add(piling, mossWrap);

      // Drooping forged-iron harbor anchor chains linking seawall bollards (skip pier entrance!)
      if (z < 552 && !(z >= 474 && z <= 498)) {
        const cPts = [];
        for (let ci = 0; ci <= 8; ci++) {
          const cu = ci / 8;
          cPts.push(new THREE.Vector3(LIGHTHOUSE_COVE.seawallX + 0.6, 1.78 - Math.sin(cu * Math.PI) * 0.52, z + cu * 12));
        }
        const chainMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cPts), 14, 0.055, 6, false), ironMat);
        coastalHeroGroup.add(chainMesh);
      }
    }

    // Dressed Showcase Harbor Quay Foreground: Weathered Timber Boardwalk, Coiled Rope Bollards, Benches, Planters & Smuggler Crates/Barrels!
    // (Placed in showcaseOnlyGroup so Gameplay carving remains 100% open and obstacle-free!)
    {
      const hempRopeMat = new THREE.MeshStandardMaterial({
        color: 0x8e724e,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.35,
      });
      const crateWoodMat = new THREE.MeshStandardMaterial({
        color: 0x5c3e28,
        map: mahoganyAlbedo,
        normalMap: mahoganyNormal,
        roughnessMap: mahoganyRough,
        roughness: 0.74,
        metalness: 0.06,
        envMapIntensity: 0.72,
      });
      const foliageScrubMat = new THREE.MeshStandardMaterial({
        color: 0x1e3c2a,
        roughness: 0.90,
        metalness: 0.02,
        envMapIntensity: 0.25,
      });

      // 1) Weathered Timber Harbor Boardwalk Deck Apron hugging the granite seawall coping (x = -93.4, z = 418..560)
      const boardwalkMat = new THREE.MeshStandardMaterial({
        color: 0x553b2c,
        map: mahoganyAlbedo,
        normalMap: mahoganyNormal,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: mahoganyRough,
        roughness: 0.44,
        metalness: 0.08,
        envMapIntensity: 0.85,
      });
      const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 142), boardwalkMat);
      boardwalk.position.set(-93.4, 0.18, 489.0);
      const curbStone = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 142), seawallCapMat);
      curbStone.position.set(-90.4, 0.22, 489.0);
      showcaseOnlyGroup.add(boardwalk, curbStone);

      // 2) Cast-iron maritime cleats & coiled braided hemp hawser ropes along the waterfront bollards
      for (const bz of [468, 480, 504, 516, 528, 540]) {
        const ropeStack = new THREE.Group();
        ropeStack.position.set(-96.2, 0.28, bz + 1.4);
        for (let r = 0; r < 3; r++) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(0.46 - r * 0.05, 0.085, 8, 18), hempRopeMat);
          coil.rotation.x = Math.PI / 2;
          coil.position.y = r * 0.13;
          ropeStack.add(coil);
        }
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 7, 14), hempRopeMat);
        wrap.rotation.x = Math.PI / 2;
        wrap.position.set(-1.2, 1.05, -1.4);
        ropeStack.add(wrap);
        showcaseOnlyGroup.add(ropeStack);
      }

      // 3) Sculpted Slatted Oak & Wrought-Iron Waterfront Harbor Benches facing the Lighthouse Bay!
      const benchCoords = [
        [-88.4, 531.0, Math.PI * 0.5],
        [-88.4, 513.5, Math.PI * 0.5],
        [-88.4, 474.0, Math.PI * 0.5],
        [-75.5, 520.5, Math.PI * 0.35],
        [-70.5, 497.0, Math.PI * 0.42],
      ];
      for (const [bx, bz, byaw] of benchCoords) {
        const bGrp = new THREE.Group();
        bGrp.position.set(bx, 0.16, bz);
        bGrp.rotation.y = byaw;
        for (const lx of [-1.25, 0, 1.25]) {
          const legF = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.52, 0.56), ironMat);
          legF.position.set(lx, 0.26, 0);
          const armRest = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 0.58), ironMat);
          armRest.position.set(lx, 0.68, 0.02);
          const backStanchion = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.09), ironMat);
          backStanchion.position.set(lx, 0.80, -0.26);
          backStanchion.rotation.x = -0.18;
          bGrp.add(legF, armRest, backStanchion);
        }
        for (let sl = 0; sl < 4; sl++) {
          const seat = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.055, 0.11), timberWetMat);
          seat.position.set(0, 0.52, -0.18 + sl * 0.13);
          bGrp.add(seat);
        }
        for (let sl = 0; sl < 3; sl++) {
          const back = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.11, 0.05), timberWetMat);
          back.position.set(0, 0.72 + sl * 0.15, -0.27 - sl * 0.03);
          back.rotation.x = -0.18;
          bGrp.add(back);
        }
        showcaseOnlyGroup.add(bGrp);
      }

      // 4) Cedar Timber & Riveted-Iron Coastal Planter Boxes (planted with real sculpted Monterey cypress foliage on GLB load!)
      const planterSoilMat = new THREE.MeshStandardMaterial({ color: 0x181512, roughness: 0.96, metalness: 0.0 });
      const planterCoords = [
        [-88.6, 536.5], [-88.6, 522.0], [-88.6, 505.5], [-88.6, 481.0],
        [-71.2, 526.5], [-68.5, 507.0], [-74.0, 488.0],
      ];
      for (let pi = 0; pi < planterCoords.length; pi++) {
        const [px, pz] = planterCoords[pi];
        const pGrp = new THREE.Group();
        pGrp.position.set(px, 0.15, pz);
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.82, 1.75), crateWoodMat);
        box.position.y = 0.41;
        const soil = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.08, 1.60), planterSoilMat);
        soil.position.y = 0.79;
        const rim = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 1.88), ironMat);
        rim.position.y = 0.84;
        const baseBand = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.10, 1.82), ironMat);
        baseBand.position.y = 0.10;
        pGrp.add(box, soil, rim, baseBand);
        // Sculpted layered coastal agave/fern leaves around base rim (sharp arching blades, ZERO broccoli spheres!)
        const pRnd = mulberry32(6100 + pi * 97);
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 + pRnd() * 0.25;
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78 + pRnd() * 0.35, 5), foliageScrubMat);
          frond.position.set(Math.cos(ang) * 0.34, 0.98 + pRnd() * 0.10, Math.sin(ang) * 0.34);
          frond.rotation.set(Math.sin(ang) * 0.62, ang, -Math.cos(ang) * 0.62);
          pGrp.add(frond);
        }
        showcaseOnlyGroup.add(pGrp);
      }

      // 5) Pirate-Radio Harbor Cargo Clusters: Wooden Supply Crates, Iron-Hooped Oak Barrels & Brass Hurricane Lanterns!
      const cargoSpots = [
        [-81.5, 526.2, 0.35],
        [-78.0, 513.0, -0.52],
        [-85.2, 499.5, 0.22],
      ];
      const lanternBulbSmallMat = new THREE.MeshStandardMaterial({
        color: 0xffdf9a,
        emissive: 0xff9b32,
        emissiveIntensity: 3.6,
        roughness: 0.15,
      });
      for (const [kx, kz, kyaw] of cargoSpots) {
        const cGrp = new THREE.Group();
        cGrp.position.set(kx, 0.14, kz);
        cGrp.rotation.y = kyaw;
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 1.15), crateWoodMat);
        c1.position.set(0, 0.46, 0);
        const c1Rim = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.08, 1.20), ironMat);
        c1Rim.position.set(0, 0.88, 0);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.76), crateWoodMat);
        c2.position.set(-0.18, 1.24, 0.12);
        c2.rotation.y = 0.28;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 1.02, 14), timberWetMat);
        barrel.position.set(0.95, 0.51, 0.22);
        const hoop1 = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.024, 6, 16), ironMat);
        hoop1.rotation.x = Math.PI / 2;
        hoop1.position.set(0.95, 0.28, 0.22);
        const hoop2 = hoop1.clone();
        hoop2.position.y = 0.76;
        const lanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 10), ironMat);
        lanBase.position.set(0.32, 0.96, -0.22);
        const lanGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.22, 10), lanternBulbSmallMat);
        lanGlass.position.set(0.32, 1.10, -0.22);
        const lanHood = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.09, 10), ironMat);
        lanHood.position.set(0.32, 1.24, -0.22);
        cGrp.add(c1, c1Rim, c2, barrel, hoop1, hoop2, lanBase, lanGlass, lanHood);
        showcaseOnlyGroup.add(cGrp);
      }
    }

    // Weathered Timber Harbor Pier extending from Promenade Seawall (-98, 492) toward the Sea-Stack (-128, 478)
    const pierGroup = new THREE.Group();
    const pierStart = new THREE.Vector3(-98.0, 0.96, 492.0);
    const pierEnd = new THREE.Vector3(-129.0, 1.15, 478.0);
    const pierVec = pierEnd.clone().sub(pierStart);
    const pierLen = pierVec.length();
    const pierYaw = Math.atan2(pierVec.x, pierVec.z);
    pierGroup.position.copy(pierStart).add(pierEnd).multiplyScalar(0.5);
    pierGroup.rotation.y = pierYaw;
    coastalHeroGroup.add(pierGroup);

    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, pierLen), timberWetMat);
    pierGroup.add(pierDeck);
    for (const sx of [-2.05, 2.05]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, pierLen), timberWetMat);
      curb.position.set(sx, 0.24, 0);
      pierGroup.add(curb);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, pierLen), ironMat);
      topRail.position.set(sx, 1.15, 0);
      pierGroup.add(topRail);
    }

    const warmLanternGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffdf9a,
      emissive: 0xff9b32,
      emissiveIntensity: 3.4,
      roughness: 0.14,
      metalness: 0.1,
    });
    const brassHardwareMat = new THREE.MeshStandardMaterial({
      color: 0xdca854,
      map: brassAlbedo,
      normalMap: brassNormal,
      roughnessMap: brassRough,
      roughness: 0.30,
      metalness: 0.88,
      envMapIntensity: 1.9,
    });

    const pilingSteps = 6;
    for (let i = 0; i <= pilingSteps; i++) {
      const lz = -pierLen * 0.46 + (i / pilingSteps) * (pierLen * 0.92);
      for (const sx of [-2.25, 2.25]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 5.0, 9), timberWetMat);
        pile.position.set(sx, -0.65, lz);
        pierGroup.add(pile);
        const mBand = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 1.0, 9), mossCollarMat);
        mBand.position.set(sx, -0.95, lz);
        pierGroup.add(mBand);
        // Brass harbor hurricane lantern perched on alternate pilings
        if (i % 2 === 1) {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.12, 8), brassHardwareMat);
          cap.position.set(sx, 1.88, lz);
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.34, 8), warmLanternGlassMat);
          bulb.position.set(sx, 2.08, lz);
          const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 8), brassHardwareMat);
          hood.position.set(sx, 2.30, lz);
          pierGroup.add(cap, bulb, hood);
        }
      }
    }
    if (typeof THREE.PointLight === 'function') {
      const pierWarmLight = new THREE.PointLight(0xffa648, 18, 28, 1.45);
      pierWarmLight.position.set(-113.5, 4.2, 485.0);
      coastalHeroGroup.add(pierWarmLight);
    }
  }

  // --- 5A.2. Glistening Moonlit Ocean / Bay Swells (Storm Passage Shader + Endless Showcase Bay!) ---
  {
    const coveGeo = new THREE.PlaneGeometry(240, 220, 128, 120);
    coveGeo.rotateX(-Math.PI / 2);
    const makeOceanShaderMat = (isOuterHorizon = false) => new THREE.ShaderMaterial({
      uniforms: coastalWaterUniforms,
      transparent: !isOuterHorizon,
      depthWrite: true,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uEndlessBay;
        varying vec3 vWPos;
        varying vec2 vLocalUv;
        varying float vWaveH;

        float evalWaveHeight(vec2 p, float t) {
          float w = 0.0;
          w += sin(dot(p, vec2(0.18, 0.09)) + t * 1.45) * 0.24;
          w += sin(dot(p, vec2(-0.12, 0.22)) - t * 1.18) * 0.18;
          w += sin(dot(p, vec2(0.34, -0.26)) + t * 2.10) * 0.09;
          w += cos(dot(p, vec2(-0.42, -0.31)) - t * 2.55) * 0.06;
          return w;
        }

        void main() {
          vLocalUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec2 eDist = (uv - 0.5) * 2.0;
          float edgeMask = 1.0 - smoothstep(0.68, 0.98, length(eDist));
          float wh = ${isOuterHorizon ? '0.0' : 'evalWaveHeight(wp.xz, uTime) * (0.35 + 0.65 * edgeMask)'};
          wp.y += wh;
          vWaveH = wh;
          vWPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uBeat;
        uniform float uBeamYaw;
        uniform float uLightning;
        uniform vec3 uMoonDir;
        uniform vec3 uLighthousePos;
        uniform vec3 uCabinPos;
        uniform vec3 uShipPos;
        uniform float uEndlessBay;

        varying vec3 vWPos;
        varying vec2 vLocalUv;
        varying float vWaveH;

        float wHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float wNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
            mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        vec3 evalWaveNormal(vec2 p, float t, float capAtten) {
          float dx = 0.0;
          float dz = 0.0;
          // Primary North Atlantic swells (matching outer ocean seamlessly, smooth & alias-free at all distances)
          float a1 = dot(p, vec2(0.18, 0.09)) + t * 1.45;
          dx += cos(a1) * 0.18 * 0.24 * (0.34 + 0.66 * capAtten);
          dz += cos(a1) * 0.09 * 0.24 * (0.34 + 0.66 * capAtten);
          float a2 = dot(p, vec2(-0.12, 0.22)) - t * 1.18;
          dx += cos(a2) * -0.12 * 0.19 * (0.34 + 0.66 * capAtten);
          dz += cos(a2) * 0.22 * 0.19 * (0.34 + 0.66 * capAtten);
          float a3 = dot(p, vec2(0.34, -0.26)) + t * 2.10;
          dx += cos(a3) * 0.34 * 0.10 * capAtten;
          dz += cos(a3) * -0.26 * 0.10 * capAtten;
          float a4 = dot(p, vec2(-0.42, -0.31)) - t * 2.55;
          dx -= sin(a4) * -0.42 * 0.06 * capAtten;
          dz -= sin(a4) * -0.31 * 0.06 * capAtten;
          // Grazing-angle & distance attenuated capillary ripples (crisp near glints, ZERO distant moire striping!)
          float c1 = sin(p.x * 1.85 + p.y * 1.25 + t * 3.0) * 0.055 * capAtten;
          float c2 = cos(p.x * 1.45 - p.y * 2.15 - t * 2.6) * 0.055 * capAtten;
          float n1 = (wNoise(p * 1.15 + vec2(t * 0.48, -t * 0.34)) - 0.5) * 0.11 * (0.20 + 0.80 * capAtten);
          float n2 = (wNoise(p * 2.80 - vec2(t * 0.44, t * 0.56)) - 0.5) * 0.08 * capAtten;
          float n3 = (wNoise(p * 5.60 + vec2(-t * 0.62, t * 0.48)) - 0.5) * 0.05 * capAtten * capAtten;
          return normalize(vec3(-(dx + c1 + n1 + n3), 1.0, -(dz + c2 + n2 - n3)));
        }

        void main() {
          // Clip cleanly east of the granite seawall strictly where the Bayfront Promenade stands!
          float inPromenade = smoothstep(-98.8, -97.6, vWPos.x)
                            * smoothstep(406.0, 412.0, vWPos.z)
                            * (1.0 - smoothstep(582.0, 588.0, vWPos.z))
                            * (1.0 - smoothstep(18.0, 24.0, vWPos.x));
          ${isOuterHorizon
            ? `if (inPromenade > 0.5) discard;
               float alpha = 1.0;`
            : `vec2 eUv = (vLocalUv - 0.5) * 2.0;
               float organicR = length(eUv) + (wNoise(vWPos.xz * 0.05) - 0.5) * 0.10;
               float covMask = 1.0 - smoothstep(0.62, 0.98, organicR);
               float seawallClip = (uEndlessBay > 0.5)
                 ? (1.0 - inPromenade)
                 : (1.0 - smoothstep(-99.5, -97.2, vWPos.x));
               float alpha = clamp(covMask * seawallClip, 0.0, 1.0);
               if (alpha < 0.01) discard;`
          }

          vec3 toCam = cameraPosition - vWPos;
          float camDist = length(toCam);
          vec3 V = toCam / max(camDist, 1e-4);
          // Grazing-angle + distance mip attenuation kills all distant checkerboard/moire ocean striping!
          float capAtten = smoothstep(0.05, 0.36, clamp(V.y, 0.0, 1.0)) * (1.0 - smoothstep(28.0, 125.0, camDist));
          vec3 N = evalWaveNormal(vWPos.xz, uTime, capAtten);
          vec3 R = reflect(-V, N);
          R.y = max(R.y, 0.015);

          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

          // Storm Passage moody obsidian navy-indigo ocean absorption + subtle dark teal crest translucency
          vec3 deepCol = vec3(0.002, 0.007, 0.018);
          vec3 crestCol = vec3(0.005, 0.025, 0.044);
          float crestMask = smoothstep(-0.14, 0.38, vWaveH);
          vec3 waterBody = mix(deepCol, crestCol, crestMask * (0.42 + 0.58 * (1.0 - ndv)));

          // Deep moody midnight indigo sky reflection (ZERO pale milky-cyan wash!)
          float rh = clamp(R.y, 0.0, 1.0);
          vec3 skyRefl = mix(vec3(0.010, 0.024, 0.050), vec3(0.003, 0.010, 0.026), smoothstep(0.0, 0.26, rh));
          skyRefl = mix(skyRefl, vec3(0.001, 0.003, 0.010), smoothstep(0.26, 0.74, rh));

          // Razor-crisp capillary silver moonlight diamond sparkles (silky obsidian in distance, crisp near glints!)
          vec3 Lmoon = normalize(uMoonDir);
          vec3 Hmoon = normalize(Lmoon + V);
          float moonSpec = pow(max(dot(N, Hmoon), 0.0), 420.0) * 3.8 + pow(max(dot(N, Hmoon), 0.0), 68.0) * 0.13;
          vec3 moonGlint = vec3(0.78, 0.90, 1.0) * moonSpec * (0.25 + 0.75 * capAtten);

          // Warm 2700K Lighthouse Lantern, Broadcast Cabin & Moored Pirate Galleon golden reflection ribbons!
          vec3 toLH = uLighthousePos - vWPos;
          float dLH = length(toLH.xz);
          vec3 hLH = normalize(normalize(toLH) + V);
          float lhSpec = pow(max(dot(N, hLH), 0.0), 140.0) * 3.2 + pow(max(dot(N, hLH), 0.0), 24.0) * 0.22;
          float lhAtten = exp(-dLH * 0.0078);
          vec3 lhGlint = vec3(1.0, 0.66, 0.20) * lhSpec * lhAtten;

          vec3 toCab = uCabinPos - vWPos;
          float dCab = length(toCab.xz);
          vec3 hCab = normalize(normalize(toCab) + V);
          float cabSpec = pow(max(dot(N, hCab), 0.0), 92.0) * 3.4 + pow(max(dot(N, hCab), 0.0), 18.0) * 0.34;
          float cabAtten = exp(-dCab * 0.021);
          vec3 cabGlint = vec3(1.0, 0.56, 0.15) * cabSpec * cabAtten;

          vec3 toShip = uShipPos - vWPos;
          float dShip = length(toShip.xz);
          vec3 hShip = normalize(normalize(toShip) + V);
          float shipSpec = pow(max(dot(N, hShip), 0.0), 74.0) * 2.8 + pow(max(dot(N, hShip), 0.0), 16.0) * 0.38;
          float shipAtten = exp(-dShip * 0.022);
          vec3 shipGlint = vec3(1.0, 0.64, 0.22) * shipSpec * shipAtten;

          // Vivid Port Red & Starboard Emerald maritime nav-beacon reflections shimmering on dark swells
          vec3 portPos = uLighthousePos + vec3(-4.6, -2.0, 1.5);
          vec3 stbdPos = uLighthousePos + vec3(4.6, -2.0, -1.5);
          vec3 hPort = normalize(normalize(portPos - vWPos) + V);
          vec3 hStbd = normalize(normalize(stbdPos - vWPos) + V);
          vec3 navGlint = vec3(1.0, 0.14, 0.20) * pow(max(dot(N, hPort), 0.0), 110.0) * exp(-length(portPos.xz - vWPos.xz) * 0.015) * 1.45
                        + vec3(0.10, 1.0, 0.56) * pow(max(dot(N, hStbd), 0.0), 110.0) * exp(-length(stbdPos.xz - vWPos.xz) * 0.015) * 1.45;

          // Subtle Lighthouse Fresnel Beam glinting off dark wave crests (zero flat beige sandbar wash!)
          vec2 fromLH = vWPos.xz - uLighthousePos.xz;
          float rLH = length(fromLH);
          vec2 dirLH = fromLH / max(rLH, 0.5);
          vec2 bAxis = vec2(sin(uBeamYaw), cos(uBeamYaw));
          float beamHit = pow(max(abs(dot(dirLH, bAxis)), 0.0), 34.0) * smoothstep(16.0, 36.0, rLH) * exp(-rLH * 0.012);
          vec3 beamWash = vec3(1.0, 0.72, 0.26) * beamHit * (0.10 + 0.32 * pow(crestMask, 1.6)) * (0.35 + 0.65 * capAtten);

          // Ultra-smooth atmospheric teal-indigo aurora sheen (ZERO high-freq pink/cyan moire stripes!)
          float aurWave = 0.5 + 0.5 * sin(vWPos.x * 0.016 + vWPos.z * 0.012 + uTime * 0.28 + N.x * 0.55 * capAtten);
          vec3 auroraRefl = mix(vec3(0.02, 0.30, 0.44), vec3(0.10, 0.22, 0.38), aurWave) * fresnel * 0.04 * (0.85 + 0.15 * uBeat);

          // Organic 2-layer breaking-wave lacy white waterline surf foam hugging the granite sea-stack, chamfered crags, seawall & galleon hull!
          float dMainRock = length(vWPos.xz - uLighthousePos.xz);
          float dCabRock = length(vWPos.xz - vec2(-140.4, 474.9));
          float dWestSh = length(vWPos.xz - vec2(-162.0, 474.5));
          float dSat1 = length(vWPos.xz - vec2(-178.5, 452.5));
          float dSat2 = length(vWPos.xz - vec2(-175.0, 503.0));
          float dSat3 = length(vWPos.xz - vec2(-212.0, 494.0));
          float dSat4 = length(vWPos.xz - vec2(-197.0, 480.0));
          float dWall = abs(vWPos.x - (-99.4)) + step(566.0, vWPos.z) * 20.0 + step(vWPos.z, 408.0) * 20.0;
          // Elliptical bow/hull surf collar around the moored wooden galleon!
          vec2 spRel = vWPos.xz - uShipPos.xz;
          float cs = cos(0.76), sn = sin(0.76);
          vec2 spLoc = vec2(spRel.x * cs - spRel.y * sn, spRel.x * sn + spRel.y * cs);
          float dHull = length(spLoc * vec2(1.0 / 5.5, 1.0 / 14.5));

          float fFine = wNoise(vWPos.xz * 2.15 + vec2(uTime * 0.62, -uTime * 0.44));
          float fMicro = wNoise(vWPos.xz * 5.20 - vec2(uTime * 0.55, uTime * 0.48));
          float fLace = abs(wNoise(vWPos.xz * 3.85 - vec2(uTime * 0.36, uTime * 0.52)) - 0.5) * 2.0;
          float lacyWeb = smoothstep(0.46, 0.86, fFine * 0.52 + (1.0 - fLace) * 0.50 + fMicro * 0.24);
          float surgePulse = 0.5 + 0.5 * sin(uTime * 2.35 - dMainRock * 1.55 + fFine * 4.2);

          // Main granite island + cabin terrace + western buttress surf collar
          float dIslandEdge = min(dMainRock - 16.4, min(dCabRock - 9.2, dWestSh - 5.2));
          float foamMainRim = (1.0 - smoothstep(0.0, 1.9, max(dIslandEdge, 0.0))) * smoothstep(0.28, 0.72, fFine * 0.6 + fMicro * 0.45 + 0.2);
          float foamMainLace = (1.0 - smoothstep(0.4, 4.4, max(dIslandEdge, 0.0))) * smoothstep(0.44, 0.84, lacyWeb * 0.74 + surgePulse * 0.34);

          // Offshore chamfered obsidian reef crag surf collars (tight bright splash rim + outer lacy tendrils!)
          float dReefMin = min(min(dSat1 - 4.8, dSat2 - 3.6), min(dSat3 - 5.0, dSat4 - 3.4));
          float reefSurge = 0.5 + 0.5 * sin(uTime * 2.55 - dReefMin * 2.2 + fFine * 3.8);
          float foamReefRim = (1.0 - smoothstep(0.0, 1.5, max(dReefMin, 0.0))) * smoothstep(0.26, 0.72, fFine * 0.58 + fMicro * 0.45 + 0.22);
          float foamReefLace = (1.0 - smoothstep(0.5, 4.2, max(dReefMin, 0.0))) * smoothstep(0.42, 0.84, lacyWeb * 0.78 + reefSurge * 0.32);

          float foamWall = (1.0 - smoothstep(0.2, 2.2, dWall)) * lacyWeb;
          float foamHull = (1.0 - smoothstep(0.84, 1.42, dHull)) * smoothstep(0.36, 0.80, fFine * 0.58 + fMicro * 0.28 + 0.30 * sin(uTime * 2.7 - dHull * 6.5));
          float foam = clamp(
            foamMainRim * 0.88 + foamMainLace * 0.72
            + foamReefRim * 0.94 + foamReefLace * 0.76
            + foamWall * 0.60 + foamHull * 0.88,
            0.0, 1.0
          ) * (0.34 + 0.66 * capAtten);

          vec3 col = mix(waterBody, skyRefl, fresnel * 0.54);
          col += moonGlint + lhGlint + cabGlint + shipGlint + navGlint + beamWash + auroraRefl;

          // Lightning flash across crests & wave slopes
          col += vec3(0.50, 0.76, 1.0) * uLightning * (0.30 + 0.90 * fresnel + 0.55 * crestMask);

          // Crisp lacy moonlit white sea-foam collar wrapping every rocky crag & ship waterline
          vec3 foamTint = vec3(0.68, 0.78, 0.88) + vec3(0.44, 0.28, 0.12) * max(cabAtten, shipAtten) + vec3(0.45, 0.65, 0.85) * uLightning;
          col = mix(col, foamTint, foam * 0.74);

          // Seamless nocturnal ocean-to-horizon sea-mist fade!
          float fogAmt = 1.0 - exp(-pow(camDist * 0.00225, 1.75));
          vec3 horizMistCol = vec3(0.044, 0.074, 0.124);
          col = mix(col, horizMistCol, clamp(fogAmt, 0.0, 0.96));

          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), alpha);
        }
      `,
    });
    const coveMat = makeOceanShaderMat(false);
    const coveWaterMesh = new THREE.Mesh(coveGeo, coveMat);
    coveWaterMesh.position.set(LIGHTHOUSE_COVE.basinX - 10.0, 0.16, LIGHTHOUSE_COVE.basinZ);
    coveWaterMesh.userData.skipWireframe = true;
    coastalHeroGroup.add(coveWaterMesh);

    // Endless nocturnal Showcase ocean extending smoothly to the misty horizon (ZERO flat suburban OSM road/cubes!)
    const outerOceanGeo = new THREE.PlaneGeometry(5200, 5200, 1, 1);
    outerOceanGeo.rotateX(-Math.PI / 2);
    const outerOceanMesh = new THREE.Mesh(outerOceanGeo, makeOceanShaderMat(true));
    outerOceanMesh.position.set(LIGHTHOUSE_COVE.x, 0.145, LIGHTHOUSE_COVE.z);
    outerOceanMesh.userData.skipWireframe = true;
    showcaseOnlyGroup.add(outerOceanMesh);
  }

  // --- 5A.3. Chiseled Angular Matte Granite Sea-Stack, Chamfered Obsidian Reef Crags & Asymmetric Rugged Sea-Cliff Headlands ---
  let sampleHeadlandSurface = null;
  let headlandSpecs = [];
  {
    // Shared volcanic basalt / coastal granite PBR maps (cc0 procedural Blender textures from assets/craft-v3/tex)
    const cliffBasaltAlb = loadPbrTex('./assets/craft-v3/tex/volcanic_basalt_albedo.webp', { srgb: true, flipY: false, rx: 5, ry: 5 });
    const cliffBasaltN = loadPbrTex('./assets/craft-v3/tex/volcanic_basalt_normal.webp', { srgb: false, flipY: false, rx: 5, ry: 5 });

    // Deterministic 2D value noise & ridged multi-octave FBM for craggy coastal geology (zero UV-sphere domes!)
    function geoHash2(ix, iz, seed) {
      let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed | 0, 1442695041);
      n = (n ^ (n >>> 13)) >>> 0;
      n = Math.imul(n, 1274126177) >>> 0;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    function geoNoise2(x, z, seed) {
      const ix = Math.floor(x), iz = Math.floor(z);
      const fx = x - ix, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx);
      const uz = fz * fz * (3 - 2 * fz);
      const a = geoHash2(ix, iz, seed);
      const b = geoHash2(ix + 1, iz, seed);
      const c = geoHash2(ix, iz + 1, seed);
      const d = geoHash2(ix + 1, iz + 1, seed);
      return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
    }
    function geoRidgedFbm(x, z, seed, octaves = 4) {
      let sum = 0, amp = 0.54, freq = 1.0, norm = 0;
      for (let o = 0; o < octaves; o++) {
        const n = geoNoise2(x * freq, z * freq, seed + o * 97);
        const r = 1.0 - Math.abs(n * 2.0 - 1.0);
        sum += r * r * amp;
        norm += amp;
        freq *= 2.07;
        amp *= 0.48;
      }
      return sum / Math.max(norm, 1e-4);
    }

    // 1) Pure 3D World-Space Triplanar Chiseled Matte Coastal Granite Material (ZERO UV stretching 360° around Sea-Stack!)
    const cliffRockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.10,
    });
    cliffRockMat.customProgramCacheKey = () => 'pf-chiseled-matte-granite-v4';
    cliffRockMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vCliffWPos;\nvarying vec3 vCliffWNorm;`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvCliffWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCliffWNorm = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vCliffWPos;\nvarying vec3 vCliffWNorm;
          float pfCliffHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
          float pfCliffNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(pfCliffHash(i), pfCliffHash(i+vec2(1,0)), f.x), mix(pfCliffHash(i+vec2(0,1)), pfCliffHash(i+vec2(1,1)), f.x), f.y);
          }
          float pfTriNoise(vec3 p, vec3 w){
            return pfCliffNoise(p.yz) * w.x + pfCliffNoise(p.xz) * w.y + pfCliffNoise(p.xy) * w.z;
          }
          float pfGraniteFacet(vec3 wp, vec3 wTri){
            float n1 = 1.0 - abs(pfTriNoise(wp * 0.52, wTri) * 2.0 - 1.0);
            float n2 = 1.0 - abs(pfTriNoise(wp * 1.48 + vec3(4.1, -2.3, 1.7), wTri) * 2.0 - 1.0);
            float n3 = pfTriNoise(wp * 4.20 + vec3(-1.9, 3.4, 2.6), wTri);
            float stepH = sin(wp.y * 3.8 + n1 * 2.4);
            float strata = smoothstep(-0.32, 0.32, stepH) * 0.42;
            return n1 * n1 * 0.56 + n2 * n2 * 0.34 + n3 * 0.14 + strata * 0.28;
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 wTri = pow(abs(normalize(vCliffWNorm)), vec3(4.0));
          wTri /= max(wTri.x + wTri.y + wTri.z, 1e-4);
          float facetH = pfGraniteFacet(vCliffWPos, wTri);
          float crack = smoothstep(0.18, 0.62, facetH);
          float fineMineral = 0.76 + 0.42 * pfTriNoise(vCliffWPos * 3.8, wTri);
          float microSpeck = 0.86 + 0.28 * pfTriNoise(vCliffWPos * 11.5, wTri);
          float wetSplash = 1.0 - smoothstep(0.12, 1.65, vCliffWPos.y);
          float topCap = smoothstep(0.66, 0.94, vCliffWNorm.y);
          vec3 darkCrevice = vec3(0.032, 0.040, 0.052);
          vec3 graniteFace = vec3(0.105, 0.122, 0.145) * fineMineral * microSpeck;
          diffuseColor.rgb = mix(darkCrevice, graniteFace, crack) * mix(0.74, 1.12, clamp(dot(diffuseColor.rgb, vec3(1.2)), 0.0, 1.0)) * mix(1.0, 0.48, wetSplash);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.050, 0.036) * fineMineral, topCap * 0.58);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec3 nW = normalize(vCliffWNorm);
            vec3 wTriN = pow(abs(nW), vec3(4.0));
            wTriN /= max(wTriN.x + wTriN.y + wTriN.z, 1e-4);
            float eps = 0.08;
            float h0 = pfGraniteFacet(vCliffWPos, wTriN);
            vec3 gW = vec3(
              pfGraniteFacet(vCliffWPos + vec3(eps, 0.0, 0.0), wTriN) - h0,
              pfGraniteFacet(vCliffWPos + vec3(0.0, eps, 0.0), wTriN) - h0,
              pfGraniteFacet(vCliffWPos + vec3(0.0, 0.0, eps), wTriN) - h0
            ) / eps;
            vec3 sGradW = gW - nW * dot(gW, nW);
            vec3 bumpV = (viewMatrix * vec4(sGradW, 0.0)).xyz;
            normal = normalize(normal - bumpV * 0.34);
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float wetBandR = 1.0 - smoothstep(0.10, 1.65, vCliffWPos.y);
          float dryRough = clamp(0.90 + 0.07 * pfCliffNoise(vCliffWPos.xz * 2.8), 0.90, 0.97);
          roughnessFactor = mix(dryRough, 0.44, wetBandR * 0.78);`);
    };

    function buildOrganicSeaStack(cx, cz, baseR, topR, maxH, seed, flatSummit = false, targetParent = coastalHeroGroup) {
      const stackGroup = new THREE.Group();
      stackGroup.position.set(cx, 0, cz);

      // High-res 96x36 chiseled angular stratified granite sea-stack (stepped ledges & sharp vertical fractures — ZERO melted mud!)
      const radSegs = 96;
      const hSegs = 36;
      const geo = new THREE.CylinderGeometry(topR, baseR, maxH + 2.4, radSegs, hSegs, false);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const halfH = (maxH + 2.4) * 0.5;

      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        const hNorm = clamp((vy + halfH) / (maxH + 2.4), 0, 1);
        const rXZ = Math.hypot(vx, vz);
        const ang = Math.atan2(vz, vx);

        // Sharp angular stepped horizontal granite strata benches + ridged cleavage facets
        const strataPhase = Math.sin(hNorm * Math.PI * 5.5 + Math.sin(ang * 3.0 + seed) * 0.75);
        const shelfStep = Math.tanh(strataPhase * 2.8) * 0.068;
        const facet7 = (1.0 - Math.abs(Math.sin(ang * 3.5 + seed * 0.7))) * 0.16 - 0.07;
        const facet11 = (1.0 - Math.abs(Math.cos(ang * 5.5 - hNorm * 1.8 + seed * 1.3))) * 0.11 - 0.05;
        const ridgeN = (geoRidgedFbm(Math.cos(ang) * 2.2 + hNorm * 1.4, Math.sin(ang) * 2.2 - hNorm * 0.9, seed, 3) - 0.5) * 0.24;
        const verticalCleavage = Math.tanh(Math.sin(ang * 9.0 + seed * 2.1) * 2.4) * 0.055;

        // Keep top cabin/lighthouse deck flat while chiseling dramatic terraced cliff walls below!
        const sideEnvelope = flatSummit ? (1.0 - smoothstep(0.84, 0.99, hNorm) * 0.85) : 1.18;
        const cliffProfile = 1.0 + (facet7 + facet11 + ridgeN + shelfStep + verticalCleavage) * sideEnvelope;

        if (rXZ > 0.01) {
          vx *= cliffProfile;
          vz *= cliffProfile;
        }
        if (!flatSummit && hNorm > 0.58) {
          const pk = (hNorm - 0.58) / 0.42;
          const jag = (1.0 - Math.abs(Math.sin(ang * 3.0 + seed))) * 1.65 + Math.tanh(Math.cos(ang * 6.0 - seed) * 2.2) * 0.65;
          vy += jag * pk;
        } else if (flatSummit && hNorm > 0.93) {
          // Slight terraced rim bevel strictly on outer edge, keeping interior summit dead-level under cabin porch!
          const rimFrac = smoothstep(0.74, 1.0, rXZ / Math.max(topR, 1.0));
          vy += (Math.tanh(Math.sin(ang * 8.0 + seed) * 2.2) * 0.16) * rimFrac;
        }

        pos.setXYZ(i, vx, vy, vz);

        const wetZone = 1.0 - smoothstep(0.0, 0.24, hNorm);
        const mossZone = smoothstep(0.76, 0.96, hNorm);
        const crevice = 0.60 + 0.40 * clamp(0.5 + ridgeN * 2.2 + verticalCleavage * 2.8, 0, 1);
        let cr = lerp(0.16, 0.060, wetZone);
        let cg = lerp(0.18, 0.072, wetZone);
        let cb = lerp(0.22, 0.095, wetZone);
        cr = lerp(cr, 0.065, mossZone) * crevice;
        cg = lerp(cg, 0.105, mossZone) * crevice;
        cb = lerp(cb, 0.082, mossZone) * crevice;
        colors[i * 3] = cr;
        colors[i * 3 + 1] = cg;
        colors[i * 3 + 2] = cb;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, cliffRockMat);
      mesh.position.y = halfH - 2.0;
      stackGroup.add(mesh);
      targetParent.add(stackGroup);
      return stackGroup;
    }

    function smoothstep(e0, e1, x) {
      const t = clamp((x - e0) / Math.max(e1 - e0, 1e-5), 0, 1);
      return t * t * (3 - 2 * t);
    }

    // Chiseled angular matte dark granite sea-stack supporting the Lighthouse + Cabin terrace + flanking ledges
    buildOrganicSeaStack(LIGHTHOUSE_COVE.x, LIGHTHOUSE_COVE.z, 18.6, 10.6, LIGHTHOUSE_COVE.padY, 7107, true);
    buildOrganicSeaStack(LIGHTHOUSE_COVE.cabinX + 0.6, LIGHTHOUSE_COVE.cabinZ + 0.8, 10.4, 6.2, LIGHTHOUSE_COVE.padY - 0.12, 7209, true);
    buildOrganicSeaStack(-159.5, 474.0, 9.4, 4.2, 5.0, 7311, false);
    buildOrganicSeaStack(-136.5, 460.0, 8.8, 3.6, 4.4, 7417, false);

    // 2) Sharply Sculpted Dark Wet Obsidian Volcanic Sea-Stack Crag Clusters (3D triplanar basalt grain — ZERO flat grey shard polygons!)
    const obsidianCragMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.12,
    });
    obsidianCragMat.customProgramCacheKey = () => 'pf-chamfered-obsidian-crag-v2';
    obsidianCragMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vObsWPos;\nvarying vec3 vObsWNorm;`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvObsWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvObsWNorm = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vObsWPos;\nvarying vec3 vObsWNorm;
          float pfObsH(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
          float pfObsN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(pfObsH(i), pfObsH(i+vec2(1,0)), f.x), mix(pfObsH(i+vec2(0,1)), pfObsH(i+vec2(1,1)), f.x), f.y);
          }
          float pfObsTri(vec3 p, vec3 w){
            return pfObsN(p.yz) * w.x + pfObsN(p.xz) * w.y + pfObsN(p.xy) * w.z;
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 wTriO = pow(abs(normalize(vObsWNorm)), vec3(4.0));
          wTriO /= max(wTriO.x + wTriO.y + wTriO.z, 1e-4);
          float nGrain = 0.72 + 0.44 * pfObsTri(vObsWPos * 2.6, wTriO);
          float nSpeck = 0.85 + 0.30 * pfObsTri(vObsWPos * 8.2, wTriO);
          float jointLine = smoothstep(0.05, 0.22, abs(fract(vObsWPos.y * 0.95 + pfObsTri(vObsWPos * 0.65, wTriO) * 0.42) - 0.5));
          float wetSplash = 1.0 - smoothstep(0.10, 1.75, vObsWPos.y);
          float topSlant = smoothstep(0.62, 0.95, vObsWNorm.y);
          vec3 obsCol = vec3(0.038, 0.048, 0.066) * nGrain * nSpeck * mix(0.62, 1.08, jointLine);
          diffuseColor.rgb = obsCol * mix(1.0, 0.46, wetSplash);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.026, 0.048, 0.038) * nGrain, topSlant * 0.52);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec3 nW = normalize(vObsWNorm);
            vec3 wTriON = pow(abs(nW), vec3(4.0));
            wTriON /= max(wTriON.x + wTriON.y + wTriON.z, 1e-4);
            float e = 0.07;
            float h0 = pfObsTri(vObsWPos * 2.2, wTriON) * 0.65 + pfObsTri(vObsWPos * 5.8, wTriON) * 0.35;
            vec3 gW = vec3(
              (pfObsTri((vObsWPos + vec3(e,0,0)) * 2.2, wTriON) * 0.65 + pfObsTri((vObsWPos + vec3(e,0,0)) * 5.8, wTriON) * 0.35) - h0,
              (pfObsTri((vObsWPos + vec3(0,e,0)) * 2.2, wTriON) * 0.65 + pfObsTri((vObsWPos + vec3(0,e,0)) * 5.8, wTriON) * 0.35) - h0,
              (pfObsTri((vObsWPos + vec3(0,0,e)) * 2.2, wTriON) * 0.65 + pfObsTri((vObsWPos + vec3(0,0,e)) * 5.8, wTriON) * 0.35) - h0
            ) / e;
            vec3 sGrad = gW - nW * dot(gW, nW);
            normal = normalize(normal - (viewMatrix * vec4(sGrad, 0.0)).xyz * 0.28);
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float wetObsR = 1.0 - smoothstep(0.10, 1.75, vObsWPos.y);
          float topObsR = smoothstep(0.62, 0.95, vObsWNorm.y);
          roughnessFactor = mix(0.90, 0.34, wetObsR * 0.82);
          roughnessFactor = max(roughnessFactor, topObsR * 0.94);`);
    };

    function buildChamferedSpireGeo(sides, baseR, topR, height, seed) {
      const rand = mulberry32(seed);
      const rings = 7;
      const geo = new THREE.CylinderGeometry(topR * 0.64, baseR, height, Math.max(sides * 2, 12), rings, false);
      const pos = geo.attributes.position;
      const halfH = height * 0.5;
      const tiltDirX = (rand() - 0.5) * 0.44;
      const tiltDirZ = (rand() - 0.5) * 0.44;
      const aspectX = 0.80 + rand() * 0.42;
      const aspectZ = 0.80 + rand() * 0.42;
      const angleOffsets = [];
      for (let s = 0; s < sides; s++) angleOffsets.push(0.78 + rand() * 0.42);

      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        const hNorm = clamp((vy + halfH) / Math.max(height, 0.1), 0, 1);
        const r = Math.hypot(vx, vz);
        const ang = Math.atan2(vz, vx);
        const fSec = (((ang / (Math.PI * 2)) * sides) % sides + sides) % sides;
        const s0 = Math.floor(fSec) % sides;
        const s1 = (s0 + 1) % sides;
        const sf = fSec - Math.floor(fSec);
        const interpOff = lerp(angleOffsets[s0], angleOffsets[s1], sf * sf * (3 - 2 * sf));
        const strataLedge = Math.tanh(Math.sin(hNorm * Math.PI * 4.5 + seed) * 2.2) * 0.08;
        const chamfer = hNorm > 0.78 ? lerp(1.0, 0.54, (hNorm - 0.78) / 0.22) : (1.0 + strataLedge);
        const radialScale = interpOff * chamfer;
        if (r > 1e-4) {
          vx = vx * radialScale * aspectX;
          vz = vz * radialScale * aspectZ;
        }
        if (hNorm > 0.55) {
          const topWeight = (hNorm - 0.55) / 0.45;
          vy += (vx * tiltDirX + vz * tiltDirZ) * 0.58 * topWeight;
        }
        pos.setXYZ(i, vx, vy, vz);
      }
      geo.computeVertexNormals();
      const fPos = geo.attributes.position;
      const fNorm = geo.attributes.normal;
      const fCols = new Float32Array(fPos.count * 3);
      for (let i = 0; i < fPos.count; i++) {
        const py = (fPos.getY(i) + halfH) / Math.max(height, 0.1);
        const ny = fNorm.getY(i);
        const edgeLight = clamp(0.62 + Math.max(0, ny) * 0.28 + py * 0.14, 0.42, 1.05);
        fCols[i * 3] = 0.20 * edgeLight;
        fCols[i * 3 + 1] = 0.24 * edgeLight;
        fCols[i * 3 + 2] = 0.30 * edgeLight;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(fCols, 3));
      return geo;
    }

    function buildChamferedObsidianCragCluster(cx, cz, radius, maxH, seed, spireCount = 7) {
      const rand = mulberry32(seed);
      const cluster = new THREE.Group();
      cluster.position.set(cx, 0, cz);
      // Cohesive fractured dark basalt reef plinth unifying the crag cluster solidly at the waterline (zero detached shark-teeth!)
      const plinthGeo = buildChamferedSpireGeo(7, radius * 1.24, radius * 0.88, Math.max(2.4, maxH * 0.42) + 2.4, seed + 17);
      const plinth = new THREE.Mesh(plinthGeo, obsidianCragMat);
      plinth.position.set(0, Math.max(2.4, maxH * 0.42) * 0.5 - 2.1, 0);
      plinth.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      cluster.add(plinth);
      for (let k = 0; k < spireCount; k++) {
        const isCore = k === 0;
        const ang = (k / Math.max(spireCount - 1, 1)) * Math.PI * 2 + (rand() - 0.5) * 0.65;
        const dist = isCore ? 0 : radius * (0.18 + rand() * 0.44);
        const h = isCore ? maxH : maxH * (0.42 + rand() * 0.52);
        const baseR = isCore ? radius * 0.72 : radius * (0.38 + rand() * 0.30);
        const topR = baseR * (0.56 + rand() * 0.24);
        const sides = 5 + (k % 3); // irregular 5, 6, 7-sided interlocking chamfered volcanic rock masses
        const spireGeo = buildChamferedSpireGeo(sides, baseR, topR, h + 2.8, seed + k * 71);
        const m = new THREE.Mesh(spireGeo, obsidianCragMat);
        m.position.set(Math.cos(ang) * dist, h * 0.5 - 2.1, Math.sin(ang) * dist);
        // Natural geological volcanic cant (8°–20° outward interlock — cohesive craggy rock mass, ZERO vertical fence-posts!)
        const lean = isCore ? (0.06 + rand() * 0.08) : (0.12 + rand() * 0.20);
        m.rotation.set(Math.sin(ang) * lean, rand() * Math.PI * 2, -Math.cos(ang) * lean);
        cluster.add(m);
      }
      coastalHeroGroup.add(cluster);
      return cluster;
    }

    const chamferedCragClusters = [
      // Organic chamfered obsidian cliff shoulders buttressing the lighthouse granite sea-stack
      [-162.0, 474.5, 5.4, 7.2, 9101, 7],
      [-156.5, 453.0, 5.2, 6.4, 9109, 6],
      [-136.5, 456.0, 4.8, 5.6, 9117, 6],
      [-164.5, 484.5, 4.6, 5.2, 9123, 6],
      // Offshore chamfered dark wet volcanic sea-stack reefs wrapped by lacy white surf foam!
      [-178.5, 452.5, 5.4, 6.8, 9201, 7],
      [-175.0, 503.0, 4.2, 4.5, 9211, 6],
      [-212.0, 494.0, 5.6, 6.4, 9221, 7],
      [-197.0, 480.0, 3.8, 3.8, 9231, 5],
      [-104.5, 548.0, 3.8, 4.0, 9241, 5],
    ];
    for (const [cx, cz, cr, ch, cseed, cnt] of chamferedCragClusters) {
      buildChamferedObsidianCragCluster(cx, cz, cr, ch, cseed, cnt);
    }

    // 3) Asymmetric Rugged Craggy Coastal Sea-Cliff Headland Ridges (Multi-octave rocky cliff strata + cool silver moonlight rim + sea-mist aerial fog!)
    const headlandCliffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.14,
    });
    headlandCliffMat.customProgramCacheKey = () => 'pf-rugged-coastal-headland-v2';
    headlandCliffMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vHdWPos;\nvarying vec3 vHdWNorm;`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvHdWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHdWNorm = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vHdWPos;\nvarying vec3 vHdWNorm;
          float pfHdH(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
          float pfHdN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(pfHdH(i), pfHdH(i+vec2(1,0)), f.x), mix(pfHdH(i+vec2(0,1)), pfHdH(i+vec2(1,1)), f.x), f.y);
          }
          float pfHdStrata(vec3 wp){
            float n1 = 1.0 - abs(pfHdN(wp.xz * 0.055 + vec2(wp.y * 0.04, -wp.y * 0.03)) * 2.0 - 1.0);
            float n2 = pfHdN(wp.xz * 0.18 + vec2(-wp.y * 0.14, wp.y * 0.12));
            float beds = 0.5 + 0.5 * sin(wp.y * 0.92 + n1 * 4.2);
            return n1 * 0.52 + n2 * 0.28 + beds * 0.34;
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float strataVal = pfHdStrata(vHdWPos);
          float gully = smoothstep(0.24, 0.74, strataVal);
          float cragTex = 0.72 + 0.48 * pfHdN(vHdWPos.xz * 0.28 + vec2(vHdWPos.y * 0.32, -vHdWPos.y * 0.24));
          float cliffSteep = 1.0 - smoothstep(0.42, 0.84, clamp(vHdWNorm.y, 0.0, 1.0));
          vec3 cliffSlate = mix(vec3(0.036, 0.050, 0.072), vec3(0.115, 0.142, 0.185), gully) * cragTex;
          vec3 heathSlope = vec3(0.028, 0.052, 0.058) * cragTex;
          diffuseColor.rgb = mix(heathSlope, cliffSlate, cliffSteep);`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          {
            vec3 hN = normalize(vHdWNorm);
            vec3 hV = normalize(cameraPosition - vHdWPos);
            vec3 Lmoon = normalize(vec3(-0.34, 0.44, -0.83));
            float stDetail = pfHdStrata(vHdWPos);
            float moonSlope = pow(max(dot(hN, Lmoon) * 0.65 + 0.35, 0.0), 1.8) * smoothstep(2.0, 26.0, vHdWPos.y);
            float crestRim = pow(1.0 - abs(dot(hN, hV)), 2.4) * smoothstep(0.12, 0.88, hN.y) * smoothstep(8.0, 34.0, vHdWPos.y);
            gl_FragColor.rgb += vec3(0.20, 0.30, 0.46) * moonSlope * (0.12 + 0.18 * stDetail)
                              + vec3(0.36, 0.50, 0.72) * crestRim * 0.24;
            float hdDist = length(cameraPosition - vHdWPos);
            float distMist = 1.0 - exp(-pow(hdDist * 0.00245, 1.50));
            float baseMist = smoothstep(16.0, -2.5, vHdWPos.y) * 0.46 * smoothstep(110.0, 280.0, hdDist);
            float mistAmt = clamp(max(distMist, baseMist), 0.0, 0.68);
            vec3 seaMistCol = vec3(0.044, 0.074, 0.124);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, seaMistCol, mistAmt);
          }`);
    };

    function evalHeadlandLocalH(u, v, maxH, seed) {
      // u, v in [-1, 1] across the elongated promontory footprint
      // Asymmetric coastal spine: serrated cliff ridge curved gently across u, sheer windward sea-cliff drop toward +v!
      const spineCenter = Math.sin(u * 2.15 + seed * 0.37) * 0.20 + Math.cos(u * 3.8 - seed * 0.19) * 0.09;
      const dv = v - spineCenter;
      // Asymmetric cross-section: steep sheer sea-cliff drop facing the bay (+v), rugged terraced slope behind (-v)
      const vStretch = dv > 0 ? 1.52 : 0.96;
      const distEllip = Math.hypot(u * 0.96, dv * vStretch);
      if (distEllip >= 1.02) return -5.5;

      // Smooth footprint envelope that plunges steeply into ocean (-5.5m) around the shore
      const env = Math.pow(clamp(1.0 - distEllip, 0, 1), 0.72);
      const ridge1 = geoRidgedFbm(u * 2.6 + seed * 0.13, v * 2.4 - seed * 0.11, seed, 4);
      const ridge2 = geoRidgedFbm(u * 5.8 - seed * 0.07, v * 5.4 + seed * 0.09, seed + 503, 3);
      // Multi-peak serrated silhouette along the ridge axis (ZERO single smooth melon bump!)
      const peakMod = 0.62 + 0.38 * (1.0 - Math.abs(Math.sin(u * 3.2 + seed * 0.55)))
                    + 0.22 * Math.sin(u * 6.4 - seed * 0.8);
      const rawH = env * maxH * clamp(peakMod, 0.35, 1.28) * (0.42 + 0.68 * ridge1 + 0.26 * ridge2);
      // Geological horizontal basalt strata terraces carved into cliff slopes
      const terracedH = rawH + Math.tanh(Math.sin(rawH * 0.62 + ridge2 * 2.4) * 2.1) * 0.85 * clamp(rawH / Math.max(maxH, 1.0), 0, 1);
      return terracedH - 4.8 * (1.0 - smoothstep(0.0, 0.24, env));
    }

    // Exact Three.js local-UV -> world (wx, wy, wz) sampler matching mesh.rotation.y = yaw (ZERO floating tree mismatch!)
    sampleHeadlandSurface = (spec, u, v) => {
      const [cx, cz, spanW, spanD, maxH, yaw, seed] = spec;
      const lx = u * spanW * 0.5;
      const lz = v * spanD * 0.5;
      // Right-handed Three.js Y-axis rotation: x' = x*cos(y) + z*sin(y), z' = -x*sin(y) + z*cos(y)
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const wx = cx + lx * c + lz * s;
      const wz = cz - lx * s + lz * c;
      const wy = evalHeadlandLocalH(u, v, maxH, seed);
      // Sample 4 tight neighbors to guarantee tree never perches over a sheer cliff drop!
      const wyMin = Math.min(
        wy,
        evalHeadlandLocalH(u + 0.028, v, maxH, seed),
        evalHeadlandLocalH(u - 0.028, v, maxH, seed),
        evalHeadlandLocalH(u, v + 0.032, maxH, seed),
        evalHeadlandLocalH(u, v - 0.032, maxH, seed)
      );
      return { wx, wy, wyMin, wz };
    };

    function buildCoastalHeadland(spec) {
      const [cx, cz, spanW, spanD, maxH, yaw, seed] = spec;
      // Pure non-polar topographic terrain grid (ZERO UV-sphere poles in shaded OR wireframe!)
      const segW = 68;
      const segD = 38;
      const geo = new THREE.PlaneGeometry(spanW, spanD, segW, segD);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const halfW = spanW * 0.5;
      const halfD = spanD * 0.5;

      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const u = lx / halfW;
        const v = lz / halfD;
        const h = evalHeadlandLocalH(u, v, maxH, seed);
        pos.setY(i, h);
        const hf = clamp(h / Math.max(maxH, 1.0), 0, 1);
        const shade = lerp(0.55, 1.05, hf);
        colors[i * 3] = shade * 0.86;
        colors[i * 3 + 1] = shade * 0.94;
        colors[i * 3 + 2] = shade * 1.06;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, headlandCliffMat);
      m.position.set(cx, 0, cz);
      m.rotation.y = yaw;
      showcaseOnlyGroup.add(m);
    }

    headlandSpecs = [
      // [cx, cz, spanW, spanD, maxH, yaw, seed] — epic wide overlapping Faroe/Big-Sur coastal fjord headlands!
      [-378, 375, 250, 145, 39, 0.46, 8101],   // West Cape Promontory behind moored galleon
      [-248, 200, 320, 155, 48, -0.22, 8209],  // Distant North-West Fjord Mountain Ridge behind lighthouse
      [-22, 188, 275, 140, 41, -0.50, 8317],   // North-East Misty Sea-Cliff Ridge
      [-435, 508, 225, 140, 33, 1.15, 8423],   // Far South-West Outer Headland Spur
      [-128, 262, 72, 72, 11.5, 0.35, 8539],   // Rugged dark sea-skerry island anchoring all 4 legs of the 107.7 FM Relay Mast in Showcase
    ];
    for (const spec of headlandSpecs) {
      buildCoastalHeadland(spec);
    }
  }

  // --- 5A.4. Sculpted Weathered Octagonal Coastal Lighthouse & Rotating Brass Fresnel Lantern ---
  {
    heroLighthouseRoot = new THREE.Group();
    heroLighthouseRoot.name = 'hero-pirate-radio-lighthouse';
    heroLighthouseRoot.position.set(LIGHTHOUSE_COVE.x, LIGHTHOUSE_COVE.padY, LIGHTHOUSE_COVE.z);
    coastalHeroGroup.add(heroLighthouseRoot);

    // Clean modular tower shell container (hidden by default; ONLY shown as offline fallback if hero GLB fails!)
    lighthouseTowerShell = new THREE.Group();
    lighthouseTowerShell.name = 'lighthouse-procedural-shell';
    lighthouseTowerShell.visible = false;
    heroLighthouseRoot.add(lighthouseTowerShell);

    const lhStoneMat = new THREE.MeshStandardMaterial({
      color: 0xc8c2b4,
      map: ashlarAlbedo,
      normalMap: ashlarNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: ashlarRough,
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.95,
    });
    const lhBandCrimsonMat = new THREE.MeshStandardMaterial({
      color: 0x742523,
      map: ashlarAlbedo,
      normalMap: ashlarNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: ashlarRough,
      roughness: 0.68,
      metalness: 0.08,
      envMapIntensity: 0.90,
    });
    const lhDarkIronMat = new THREE.MeshStandardMaterial({
      color: 0x202733,
      map: ironAlbedo,
      normalMap: ironNormal,
      roughnessMap: ironRough,
      roughness: 0.42,
      metalness: 0.85,
      envMapIntensity: 1.55,
    });
    const lhCopperDomeMat = new THREE.MeshStandardMaterial({
      color: 0x2b6258,
      map: metalAlbedo,
      normalMap: metalNormal,
      roughnessMap: metalRough,
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 1.65,
    });
    const lhBrassMat = new THREE.MeshStandardMaterial({
      color: 0xe8b960,
      map: brassAlbedo,
      normalMap: brassNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: brassRough,
      roughness: 0.24,
      metalness: 0.92,
      envMapIntensity: 2.15,
    });
    const lhWarmWindowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xff9a36,
      emissiveIntensity: 3.1,
      roughness: 0.18,
      metalness: 0.05,
    });

    // Stepped octagonal masonry plinth
    const plinthLow = new THREE.Mesh(new THREE.CylinderGeometry(5.9, 6.45, 2.2, 8), lhStoneMat);
    plinthLow.position.y = 1.1;
    const plinthTrim = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.95, 0.55, 8), lhDarkIronMat);
    plinthTrim.position.y = 2.45;
    lighthouseTowerShell.add(plinthLow, plinthTrim);

    // 3-tier weathered octagonal tapered stone shaft with classic crimson-rust coastal stripe band
    const shaftBot = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 5.35, 8.2, 8), lhStoneMat);
    shaftBot.position.y = 6.8;
    const shaftMidBand = new THREE.Mesh(new THREE.CylinderGeometry(4.02, 4.55, 6.2, 8), lhBandCrimsonMat);
    shaftMidBand.position.y = 14.0;
    const shaftTop = new THREE.Mesh(new THREE.CylinderGeometry(3.52, 4.02, 6.0, 8), lhStoneMat);
    shaftTop.position.y = 20.1;
    lighthouseTowerShell.add(shaftBot, shaftMidBand, shaftTop);

    // Riveted iron structural belt hoops around octagonal shaft
    for (const [hy, hr] of [[10.9, 4.62], [17.1, 4.08], [22.9, 3.60]]) {
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr + 0.06, 0.34, 8), lhDarkIronMat);
      hoop.position.y = hy;
      lighthouseTowerShell.add(hoop);
    }

    // Deeply recessed warm 2700K arched lighthouse porthole windows on 4 facades
    for (let wIdx = 0; wIdx < 4; wIdx++) {
      const wy = 5.4 + wIdx * 4.7;
      const wr = 5.02 - wIdx * 0.38;
      const wAng = (wIdx % 2 === 0 ? 0.38 : 1.18) + (wIdx >= 2 ? Math.PI * 0.5 : 0);
      for (const sideAng of [wAng, wAng + Math.PI]) {
        const winFrame = new THREE.Group();
        winFrame.position.set(Math.sin(sideAng) * wr, wy, Math.cos(sideAng) * wr);
        winFrame.rotation.y = sideAng;
        const surround = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.82, 0.38), lhDarkIronMat);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.20, 0.52), lhStoneMat);
        sill.position.set(0, -0.94, 0.08);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.48), lhWarmWindowMat);
        glass.position.set(0, 0, 0.21);
        const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.50, 0.06), lhDarkIronMat);
        mullV.position.set(0, 0, 0.23);
        const mullH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.06), lhDarkIronMat);
        mullH.position.set(0, 0.14, 0.23);
        winFrame.add(surround, sill, glass, mullV, mullH);
        lighthouseTowerShell.add(winFrame);
      }
    }

    // Cantilevered corbelled stone watch gallery at local y = 23.1m (world y = 31.3m)
    const galleryY = 23.1;
    const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.78, 4.52, 0.62, 16), lhStoneMat);
    galleryDeck.position.y = galleryY;
    lighthouseTowerShell.add(galleryDeck);

    // 16 sculpted stone corbel brackets supporting the cantilevered gallery
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const corb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.35, 1.25), lhStoneMat);
      corb.position.set(Math.sin(a) * 3.92, galleryY - 0.85, Math.cos(a) * 3.92);
      corb.rotation.y = a;
      corb.rotation.x = 0.38;
      lighthouseTowerShell.add(corb);
    }

    // Wrought-iron gallery railing & stanchions
    const railTop = new THREE.Mesh(new THREE.TorusGeometry(4.58, 0.065, 8, 36), lhDarkIronMat);
    railTop.rotation.x = Math.PI / 2;
    railTop.position.y = galleryY + 1.32;
    const railMid = new THREE.Mesh(new THREE.TorusGeometry(4.58, 0.045, 6, 36), lhDarkIronMat);
    railMid.rotation.x = Math.PI / 2;
    railMid.position.y = galleryY + 0.72;
    lighthouseTowerShell.add(railTop, railMid);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 6), lhDarkIronMat);
      st.position.set(Math.sin(a) * 4.58, galleryY + 0.72, Math.cos(a) * 4.58);
      lighthouseTowerShell.add(st);
    }

    // Port Red & Starboard Emerald maritime navigation beacons on the watch gallery wings
    navBeaconMats.port = new THREE.MeshStandardMaterial({
      color: 0xff8088,
      emissive: 0xff1e2d,
      emissiveIntensity: 3.4,
      roughness: 0.15,
    });
    navBeaconMats.starboard = new THREE.MeshStandardMaterial({
      color: 0x90ffd0,
      emissive: 0x16ff8e,
      emissiveIntensity: 3.4,
      roughness: 0.15,
    });
    const portNav = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), navBeaconMats.port);
    portNav.position.set(-4.65, galleryY + 1.56, 1.45);
    const stbdNav = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), navBeaconMats.starboard);
    stbdNav.position.set(4.65, galleryY + 1.56, -1.45);
    lighthouseTowerShell.add(portNav, stbdNav);

    // Lantern Room Parapet, 12-Mullion Glass Drum & Ribbed Patinated Copper Cupola
    const lanternBaseY = galleryY + 0.31;
    const lanternParapet = new THREE.Mesh(new THREE.CylinderGeometry(3.22, 3.36, 1.25, 12), lhDarkIronMat);
    lanternParapet.position.y = lanternBaseY + 0.62;
    lighthouseTowerShell.add(lanternParapet);

    const glassH = 4.05;
    const glassCenterY = lanternBaseY + 1.25 + glassH * 0.5;
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(3.16, 3.16, glassH, 24, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xd8f0ff,
        emissive: 0x3b2814,
        emissiveIntensity: 0.45,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.30,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    lanternGlass.position.y = glassCenterY;
    lanternGlass.userData.skipWireframe = true;
    lighthouseTowerShell.add(lanternGlass);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mull = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, glassH + 0.15, 6), lhDarkIronMat);
      mull.position.set(Math.sin(a) * 3.20, glassCenterY, Math.cos(a) * 3.20);
      lighthouseTowerShell.add(mull);
    }

    const lanternRoofRing = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.38, 0.48, 12), lhDarkIronMat);
    lanternRoofRing.position.y = lanternBaseY + 1.25 + glassH + 0.24;
    const cupolaDome = new THREE.Mesh(
      new THREE.SphereGeometry(3.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      lhCopperDomeMat
    );
    cupolaDome.position.y = lanternRoofRing.position.y + 0.18;
    const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), lhBrassMat);
    finialBall.position.y = cupolaDome.position.y + 3.45;
    lighthouseTowerShell.add(lanternRoofRing, cupolaDome, finialBall);

    // Pirate FM Radio Steel-Truss Transmission Mast rising cleanly above the Copper Cupola!
    const mastBaseY = cupolaDome.position.y + 3.6;
    const mastH = 14.5;
    const fmCorePole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.44, mastH, 8), lhDarkIronMat);
    fmCorePole.position.y = mastBaseY + mastH * 0.5;
    const fmTrussCage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 1.25, mastH * 0.85, 4, 5, true),
      new THREE.MeshStandardMaterial({ color: 0x3b485c, metalness: 0.85, roughness: 0.35, wireframe: true })
    );
    fmTrussCage.position.y = mastBaseY + mastH * 0.42;
    lighthouseTowerShell.add(fmCorePole, fmTrussCage);

    // Glowing Pirate FM Transmission Dipole Rings & Rotating Yagi Array
    lighthouseSpireAntennas = new THREE.Group();
    lighthouseSpireAntennas.position.y = mastBaseY + mastH - 2.6;
    const cyanSignalMat = new THREE.MeshStandardMaterial({
      color: 0xaef9ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 3.2,
      roughness: 0.15,
    });
    const amberSignalMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xffa832,
      emissiveIntensity: 3.0,
      roughness: 0.15,
    });
    for (let i = 0; i < 4; i++) {
      const boom = new THREE.Mesh(new THREE.BoxGeometry(5.6 - i * 0.6, 0.10, 0.10), lhBrassMat);
      boom.rotation.y = (i * Math.PI) / 4;
      boom.position.y = -i * 1.45;
      lighthouseSpireAntennas.add(boom);
      const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), i % 2 === 0 ? cyanSignalMat : amberSignalMat);
      tipL.position.set(Math.cos(boom.rotation.y) * (2.8 - i * 0.3), boom.position.y, -Math.sin(boom.rotation.y) * (2.8 - i * 0.3));
      const tipR = tipL.clone();
      tipR.position.x = -tipL.position.x;
      tipR.position.z = -tipL.position.z;
      lighthouseSpireAntennas.add(tipL, tipR);
    }
    const apexStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), cyanSignalMat);
    apexStrobe.position.y = 2.6;
    lighthouseSpireAntennas.add(apexStrobe);
    lighthouseTowerShell.add(lighthouseSpireAntennas);

    // Rotating Multi-Ring Brass Fresnel Bullseye Optics Drum + Dual Silky Volumetric Lighthouse Beams!
    lighthouseFresnelRig = new THREE.Group();
    lighthouseFresnelRig.position.y = glassCenterY;
    heroLighthouseRoot.add(lighthouseFresnelRig);

    lighthouseProceduralOptics = new THREE.Group();
    lighthouseProceduralOptics.visible = false;
    lighthouseFresnelRig.add(lighthouseProceduralOptics);

    const lensCoreBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfff8e0,
        emissive: 0xffd278,
        emissiveIntensity: 5.5,
        roughness: 0.1,
      })
    );
    lighthouseProceduralOptics.add(lensCoreBulb);

    // Sculpted brass Fresnel rings & twin bullseye optic barrels (fallback when procedural shell active)
    for (let ri = -2; ri <= 2; ri++) {
      const fRing = new THREE.Mesh(new THREE.TorusGeometry(1.52 - Math.abs(ri) * 0.12, 0.065, 8, 28), lhBrassMat);
      fRing.rotation.x = Math.PI / 2;
      fRing.position.y = ri * 0.42;
      lighthouseProceduralOptics.add(fRing);
    }
    for (const dirSign of [-1, 1]) {
      const bullseye = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.11, 10, 24), lhBrassMat);
      bullseye.position.set(0, 0, dirSign * 1.56);
      const lensDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.82, 20),
        new THREE.MeshStandardMaterial({
          color: 0xfff3d0,
          emissive: 0xffcc66,
          emissiveIntensity: 4.5,
          roughness: 0.08,
          side: THREE.DoubleSide,
        })
      );
      lensDisc.position.set(0, 0, dirSign * 1.58);
      lighthouseProceduralOptics.add(bullseye, lensDisc);

      // Silky Volumetric Warm-Gold Fresnel Lighthouse Beam cutting horizontally through layered coastal fog!
      const beamLen = 215.0;
      const beamGeo = new THREE.CylinderGeometry(24.0, 1.15, beamLen, 28, 1, true);
      beamGeo.translate(0, beamLen * 0.5, 0);
      beamGeo.rotateX(Math.PI * 0.5 * dirSign);
      const beamMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: beamSharedUniforms.uTime,
          uBeat: beamSharedUniforms.uBeat,
          uColor: { value: new THREE.Color(0xffe4ae) },
          uPhase: { value: dirSign > 0 ? 0.0 : 3.14 },
        },
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNView;
          varying vec3 vVDir;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNView = normalize(normalMatrix * normal);
            vVDir = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform float uTime;
          uniform float uBeat;
          uniform vec3 uColor;
          uniform float uPhase;
          varying vec2 vUv;
          varying vec3 vNView;
          varying vec3 vVDir;

          float bHash(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 19.19);
            return fract(p.x * p.y);
          }
          float bNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x),
              mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float bFbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 3; i++) {
              v += a * bNoise(p);
              p = p * 2.05 + vec2(7.3, 4.1);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            // Pure warm golden-white Fresnel lighthouse beam cone with silky Gaussian falloff (ZERO RGB rainbow fringes!)
            float ndv = abs(dot(normalize(vNView), normalize(vVDir)));
            float softEdge = pow(clamp(ndv, 0.0, 1.0), 3.6);
            float originFade = smoothstep(0.0, 0.06, vUv.y);
            float distFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.2);
            float mist1 = bFbm(vec2(vUv.y * 4.6 - uTime * 0.12 + uPhase, vUv.x * 3.5 + uTime * 0.06));
            float fogWisp = 0.58 + 0.42 * smoothstep(0.22, 0.86, mist1);
            float coreWhite = exp(-vUv.y * 6.5);
            vec3 col = mix(vec3(1.0, 0.89, 0.68), vec3(1.0, 0.98, 0.92), coreWhite * 0.58);
            float alpha = clamp(softEdge * originFade * distFade * fogWisp * (0.21 + 0.025 * uBeat), 0.0, 0.34);
            if (alpha < 0.003) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(0, 0, dirSign * 1.6);
      beamMesh.rotation.x = dirSign * 0.055; // Slight graceful downward grazing pitch over the moonlit bay!
      beamMesh.frustumCulled = false;
      beamMesh.userData.skipWireframe = true;
      lighthouseFresnelRig.add(beamMesh);
    }

    if (typeof THREE.PointLight === 'function') {
      lighthouseLanternLight = new THREE.PointLight(0xffcb74, 42, 72, 1.25);
      lighthouseLanternLight.position.set(0, glassCenterY, 0);
      heroLighthouseRoot.add(lighthouseLanternLight);
    }
  }

  // --- 5A.5. Weathered Coastal Timber & Corrugated-Metal Transmitter House (Warm Tungsten Interior) ---
  {
    const cabinGroup = new THREE.Group();
    cabinGroup.name = 'vacuum-tube-broadcast-cabin';
    cabinGroup.position.set(LIGHTHOUSE_COVE.cabinX, LIGHTHOUSE_COVE.cabinY, LIGHTHOUSE_COVE.cabinZ);
    cabinGroup.rotation.y = 0.72; // Angled SE toward the Promenade, Timber Pier & Macro Camera!
    coastalHeroGroup.add(cabinGroup);

    const cabWoodMat = new THREE.MeshStandardMaterial({
      color: 0x3b2b22,
      map: mahoganyAlbedo,
      normalMap: mahoganyNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: mahoganyRough,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.58,
    });
    const cabStonePlinthMat = new THREE.MeshStandardMaterial({
      color: 0x32363c,
      map: ashlarAlbedo,
      normalMap: ashlarNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: ashlarRough,
      roughness: 0.90,
      metalness: 0.04,
      envMapIntensity: 0.42,
    });
    const cabBrassMat = new THREE.MeshStandardMaterial({
      color: 0x8e7246,
      map: brassAlbedo,
      normalMap: brassNormal,
      roughnessMap: brassRough,
      roughness: 0.44,
      metalness: 0.78,
      envMapIntensity: 1.15,
    });
    const cabSteelMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      map: metalAlbedo,
      normalMap: metalNormal,
      roughnessMap: metalRough,
      roughness: 0.54,
      metalness: 0.74,
      envMapIntensity: 0.95,
    });
    const cabRoofMat = new THREE.MeshStandardMaterial({
      color: 0x162127,
      map: ironAlbedo,
      normalMap: ironNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: ironRough,
      roughness: 0.82,
      metalness: 0.36,
      envMapIntensity: 0.55,
    });

    // Deeply embedded weathered granite masonry plinth + heavy timber porch deck (zero gap over irregular sea-stack!)
    const stonePlinth = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.45, 7.4), cabStonePlinthMat);
    stonePlinth.position.set(0, -0.58, 0.35);
    const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.32, 6.9), cabWoodMat);
    porchFloor.position.set(0, 0.24, 0.38);
    cabinGroup.add(stonePlinth, porchFloor);

    // Back wall, side walls, front wainscot & solid corner timber piers (authentic recessed casement windows — NOT a flat open neon glass box!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.85, 0.36), cabWoodMat);
    backWall.position.set(0, 2.28, -2.4);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.85, 5.12), cabWoodMat);
    leftWall.position.set(-3.65, 2.28, 0.0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.85, 5.12), cabWoodMat);
    rightWall.position.set(3.65, 2.28, 0.0);
    const frontKneeWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.38, 0.38), cabWoodMat);
    frontKneeWall.position.set(0, 1.05, 2.42);
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.68, 0.42), cabWoodMat);
    frontHeader.position.set(0, 3.88, 2.42);
    // Solid weathered timber side piers framing the recessed central studio casement bays
    const pierL = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.15, 0.40), cabWoodMat);
    pierL.position.set(-3.32, 2.68, 2.42);
    const pierR = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.15, 0.40), cabWoodMat);
    pierR.position.set(3.32, 2.68, 2.42);
    const pierMidL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.15, 0.38), cabWoodMat);
    pierMidL.position.set(-1.12, 2.68, 2.42);
    const pierMidR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.15, 0.38), cabWoodMat);
    pierMidR.position.set(1.12, 2.68, 2.42);
    cabinGroup.add(backWall, leftWall, rightWall, frontKneeWall, frontHeader, pierL, pierR, pierMidL, pierMidR);

    // Exterior vertical board-and-batten timber siding ribs on front wainscot & side walls
    for (let bx = -3.45; bx <= 3.46; bx += 0.58) {
      const batten = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.36, 0.06), cabSteelMat);
      batten.position.set(bx, 1.05, 2.62);
      cabinGroup.add(batten);
    }

    // Weathered wrought-iron multi-pane casement mullions & upper transom bar
    for (const mx of [-2.86, -2.02, -1.32, -0.02, 1.32, 2.02, 2.86]) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.98, 0.22), cabSteelMat);
      mull.position.set(mx, 2.68, 2.44);
      cabinGroup.add(mull);
    }
    const transomBar = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.09, 0.24), cabSteelMat);
    transomBar.position.set(0, 3.16, 2.44);
    cabinGroup.add(transomBar);

    // Rain-sheened maritime studio casement glass with subtle salt-haze specular sheen
    const windowGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(5.9, 1.92),
      new THREE.MeshPhysicalMaterial({
        color: 0x9ab8cc,
        roughness: 0.16,
        metalness: 0.08,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      })
    );
    windowGlass.position.set(0, 2.68, 2.46);
    windowGlass.userData.skipWireframe = true;
    cabinGroup.add(windowGlass);

    // Steeper pitched standing-seam weathered corrugated metal gable roof + structural gable triangles & eave rafters
    const roofPitch = 0.42;
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.22, 3.85), cabRoofMat);
    roofL.position.set(0, 4.92, -1.52);
    roofL.rotation.x = -roofPitch;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.22, 4.25), cabRoofMat);
    roofR.position.set(0, 4.82, 1.66);
    roofR.rotation.x = roofPitch;
    const roofRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 9.1, 8), cabSteelMat);
    roofRidge.rotation.z = Math.PI / 2;
    roofRidge.position.set(0, 5.66, 0.02);
    cabinGroup.add(roofL, roofR, roofRidge);

    // Gable end-wall triangular timber pediments (seals the pitched roof cleanly!)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-2.65, 0);
    gableShape.lineTo(2.65, 0);
    gableShape.lineTo(0, 1.48);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.34, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    const gableL = new THREE.Mesh(gableGeo, cabWoodMat);
    gableL.position.set(-3.82, 4.18, 0.0);
    const gableR = new THREE.Mesh(gableGeo, cabWoodMat);
    gableR.position.set(3.48, 4.18, 0.0);
    cabinGroup.add(gableL, gableR);

    // Corrugated standing-seam metal ribs along both roof slopes
    for (let sx = -4.2; sx <= 4.21; sx += 0.56) {
      const seamF = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 4.20), cabSteelMat);
      seamF.position.set(sx, 4.92, 1.66);
      seamF.rotation.x = roofPitch;
      const seamB = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 3.80), cabSteelMat);
      seamB.position.set(sx, 5.02, -1.52);
      seamB.rotation.x = -roofPitch;
      cabinGroup.add(seamF, seamB);
    }

    // Timber porch posts & exterior drip-edge window sill
    for (const px of [-3.65, 3.65]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, 3.72, 0.20), cabWoodMat);
      post.position.set(px, 2.22, 3.32);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), cabWoodMat);
      brace.position.set(px, 3.65, 2.95);
      brace.rotation.x = 0.72;
      cabinGroup.add(post, brace);
    }
    const windowSillExt = new THREE.Mesh(new THREE.BoxGeometry(7.72, 0.12, 0.48), cabWoodMat);
    windowSillExt.position.set(0, 1.72, 2.48);
    cabinGroup.add(windowSillExt);

    // Rooftop weathered iron chimney flue, warm red/amber roof beacon & maritime telemetry dish with taut guy-wires
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 1.95, 10), cabSteelMat);
    flue.position.set(2.85, 5.85, -0.85);
    const flueCap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 10), cabSteelMat);
    flueCap.position.set(2.85, 6.88, -0.85);
    const roofBeaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 2.8, 8), cabSteelMat);
    roofBeaconMast.position.set(-2.35, 6.75, 0.02);
    const roofBeaconCage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.26, 8, 1, true), cabSteelMat);
    roofBeaconCage.position.set(-2.35, 8.20, 0.02);
    const roofBeaconBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffb878, emissive: 0xd94b1e, emissiveIntensity: 1.85, roughness: 0.2 })
    );
    roofBeaconBulb.position.set(-2.35, 8.20, 0.02);
    // Rooftop directional VHF dipole crossbar
    const vhfCross1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.04, 0.04), cabSteelMat);
    vhfCross1.position.set(-2.35, 7.65, 0.02);
    vhfCross1.rotation.y = 0.4;
    const vhfCross2 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.04, 0.04), cabSteelMat);
    vhfCross2.position.set(-2.35, 7.15, 0.02);
    vhfCross2.rotation.y = -0.35;
    cabinGroup.add(flue, flueCap, roofBeaconMast, roofBeaconCage, roofBeaconBulb, vhfCross1, vhfCross2);

    // Taut steel roof guy-wires anchoring the VHF mast down to the eaves
    const guyMat = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.65, metalness: 0.65 });
    for (const [gx, gy, gz] of [[-4.25, 4.15, 3.1], [-4.25, 4.25, -2.95], [0.45, 5.55, 0.02]]) {
      const p0 = new THREE.Vector3(-2.35, 7.85, 0.02);
      const p1 = new THREE.Vector3(gx, gy, gz);
      const dir = p1.clone().sub(p0);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, dir.length(), 4), guyMat);
      wire.position.copy(p0).add(p1).multiplyScalar(0.5);
      wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      cabinGroup.add(wire);
    }

    // Subtle recessed warm-amber ON-AIR studio plate centered cleanly in left bay clear of mullions
    const onAirBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.14), cabSteelMat);
    onAirBox.position.set(-2.44, 3.40, 2.12);
    let onAirTex = null;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 128;
      const ctx = cv.getContext?.('2d');
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 512, 128);
        g.addColorStop(0, '#3a0e08'); g.addColorStop(0.5, '#7c1e12'); g.addColorStop(1, '#3a0e08');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = 'rgba(235,190,126,0.55)'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 496, 112);
        ctx.fillStyle = '#f5dfb8'; ctx.font = 'bold 42px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('107.7 FM · ON AIR', 256, 67);
        onAirTex = new THREE.CanvasTexture(cv);
        onAirTex.colorSpace = THREE.SRGBColorSpace;
      }
    }
    const onAirFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 0.17),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: onAirTex,
        emissive: 0xc84820,
        emissiveMap: onAirTex,
        emissiveIntensity: onAirTex ? 1.05 : 1.3,
        roughness: 0.28,
      })
    );
    onAirFace.position.set(-2.44, 3.40, 2.20);
    cabinGroup.add(onAirBox, onAirFace);

    // Back-wall acoustic dark-timber slats & muted studio tape library shelf (ZERO neon rainbow blocks!)
    for (let si = -3.1; si <= 3.11; si += 0.44) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.08), cabWoodMat);
      slat.position.set(si, 2.45, -2.21);
      cabinGroup.add(slat);
    }
    const shelfBoard = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.36), cabWoodMat);
    shelfBoard.position.set(2.0, 2.72, -2.02);
    cabinGroup.add(shelfBoard);
    const tapeCols = [0x3d2e24, 0x2c343b, 0x4a3928, 0x382826, 0x2e3530];
    for (let tc = 0; tc < 9; tc++) {
      const tapeCase = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.24, 0.18),
        new THREE.MeshStandardMaterial({ color: tapeCols[tc % tapeCols.length], roughness: 0.78, metalness: 0.06 })
      );
      tapeCase.position.set(1.18 + tc * 0.20, 2.88, -2.02);
      tapeCase.rotation.z = (tc % 3 === 0 ? 0.06 : -0.04);
      cabinGroup.add(tapeCase);
    }

    // Front-panel analog rotary brass knobs & subtle warm tungsten pilot lamps
    const ledWarmMat = new THREE.MeshStandardMaterial({ color: 0xe6c894, emissive: 0xc87424, emissiveIntensity: 1.05 });
    const ledDimGreenMat = new THREE.MeshStandardMaterial({ color: 0x88b89a, emissive: 0x2a7d52, emissiveIntensity: 0.85 });
    for (let ki = 0; ki < 5; ki++) {
      const kx = -2.65 + ki * 0.38;
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.065, 0.08, 12), cabBrassMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(kx, 1.72, 1.56);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), ki % 3 === 0 ? ledDimGreenMat : ledWarmMat);
      led.position.set(kx, 1.82, 1.55);
      cabinGroup.add(knob, led);
    }

    // Vintage chrome ribbon studio broadcast microphone on brass boom stand beside CRT!
    const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.06, 12), cabBrassMat);
    micBase.position.set(-0.78, 1.60, 1.68);
    const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.56, 8), cabBrassMat);
    micStem.position.set(-0.78, 1.88, 1.68);
    const micHead = new THREE.Mesh(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.065, 0.11, 6, 12) : new THREE.CylinderGeometry(0.065, 0.065, 0.20, 12), cabSteelMat);
    micHead.position.set(-0.78, 2.22, 1.68);
    micHead.rotation.x = 0.25;
    cabinGroup.add(micBase, micStem, micHead);

    // 2 understated caged brass maritime bulkhead exterior lamps flanking the entry bays
    for (const sx of [-3.32, 3.32]) {
      const sconceBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.12, 10), cabSteelMat);
      sconceBase.rotation.x = Math.PI / 2;
      sconceBase.position.set(sx, 3.18, 2.66);
      const sconceHood = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 10), cabSteelMat);
      sconceHood.position.set(sx, 3.26, 2.74);
      const sconceBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffdfb0, emissive: 0xd97d28, emissiveIntensity: 1.9, roughness: 0.2 })
      );
      sconceBulb.position.set(sx, 3.14, 2.74);
      cabinGroup.add(sconceBase, sconceHood, sconceBulb);
    }

    // --- DETAILED 3D BROADCAST INTERIOR (Designed for Macro Bokeh Close-Up & Subtle Wide-Shot Glow!) ---
    // Rich dark oiled mahogany broadcast studio desk + analog fader mixer strip
    const deskDarkMat = new THREE.MeshStandardMaterial({
      color: 0x331f15,
      map: mahoganyAlbedo,
      normalMap: mahoganyNormal,
      roughnessMap: mahoganyRough,
      roughness: 0.56,
      metalness: 0.06,
      envMapIntensity: 0.52,
    });
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 2.2), deskDarkMat);
    deskTop.position.set(0, 1.48, 0.95);
    const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(6.28, 0.08, 2.28), cabBrassMat);
    deskTrim.position.set(0, 1.44, 0.95);
    const mixerStrip = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.34), cabSteelMat);
    mixerStrip.position.set(0.75, 1.59, 1.76);
    cabinGroup.add(deskTop, deskTrim, mixerStrip);
    for (let fi = 0; fi < 6; fi++) {
      const fCap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.09), cabBrassMat);
      fCap.position.set(0.22 + fi * 0.21, 1.64, 1.70 + ((fi % 3) - 1) * 0.05);
      cabinGroup.add(fCap);
    }

    // 1) Compact Vintage Vacuum-Tube Linear Amplifier Chassis (subtle warm tungsten tubes — ZERO cartoon equalizer bars!)
    const ampChassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.32, 0.88), cabSteelMat);
    ampChassis.position.set(-1.95, 1.72, 1.02);
    cabinGroup.add(ampChassis);

    const tubeEnvelopeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe4c4,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
    });
    const anodePlateMat = new THREE.MeshStandardMaterial({ color: 0x20242d, metalness: 0.82, roughness: 0.42 });

    for (let ti = 0; ti < 6; ti++) {
      const col = ti % 3;
      const row = Math.floor(ti / 3);
      const tx = -2.42 + col * 0.46;
      const tz = 0.86 + row * 0.38;
      const tH = row === 1 ? 0.34 : 0.26;
      const tR = row === 1 ? 0.085 : 0.068;

      const socket = new THREE.Mesh(new THREE.CylinderGeometry(tR * 1.15, tR * 1.24, 0.08, 12), cabSteelMat);
      socket.position.set(tx, 1.90, tz);
      const anode = new THREE.Mesh(new THREE.CylinderGeometry(tR * 0.56, tR * 0.56, tH * 0.65, 8), anodePlateMat);
      anode.position.set(tx, 1.94 + tH * 0.34, tz);

      // Restrained 2400K warm tungsten heater filament core (cinematic studio warmth, never neon!)
      const filMat = new THREE.MeshStandardMaterial({
        color: 0xffd088,
        emissive: 0xd96818,
        emissiveIntensity: 1.55,
        roughness: 0.18,
      });
      const filament = new THREE.Mesh(new THREE.CylinderGeometry(tR * 0.22, tR * 0.26, tH * 0.52, 8), filMat);
      filament.position.set(tx, 1.94 + tH * 0.34, tz);
      cabinTubeFilaments.push({ mat: filMat, phase: ti * 0.85 });

      const glassTube = new THREE.Mesh(new THREE.CylinderGeometry(tR, tR, tH, 14), tubeEnvelopeMat);
      glassTube.position.set(tx, 1.94 + tH * 0.5, tz);
      const glassTip = new THREE.Mesh(new THREE.SphereGeometry(tR, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), tubeEnvelopeMat);
      glassTip.position.set(tx, 1.94 + tH, tz);

      cabinGroup.add(socket, anode, filament, glassTube, glassTip);
    }

    // 2) Dual Recessed Warm-Amber & Soft-Sage Phosphor CRT Oscilloscopes (restrained cinema exposure!)
    function makeCrtOscilloscopeShader(uniforms) {
      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform float uTime;
          uniform float uBeat;
          uniform float uMode;
          varying vec2 vUv;

          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float vig = 1.0 - dot(p * vec2(0.78, 0.88), p * vec2(0.78, 0.88)) * 0.62;
            vec3 bgCol = (uMode < 0.5) ? vec3(0.010, 0.036, 0.026) : vec3(0.048, 0.024, 0.006);
            vec3 traceCol = (uMode < 0.5) ? vec3(0.24, 0.78, 0.54) : vec3(0.92, 0.60, 0.18);

            vec2 g = abs(fract((vUv - 0.5) * 8.0 + 0.5) - 0.5);
            float grid = (1.0 - smoothstep(0.02, 0.06, min(g.x, g.y))) * 0.14;

            float freq = (uMode < 0.5) ? 7.5 : 11.0;
            float amp = (0.34 + 0.20 * uBeat) * (0.72 + 0.28 * cos(p.x * 2.2));
            float wave1 = sin(p.x * freq + uTime * 7.8) * amp
                        + sin(p.x * (freq * 2.15) - uTime * 12.4) * (0.12 + 0.10 * uBeat);
            float wave2 = cos(p.x * (freq * 0.65) - uTime * 5.2) * (0.20 + 0.12 * uBeat);

            float d1 = abs(p.y - wave1);
            float d2 = abs(p.y - wave2);
            float core1 = exp(-d1 * 34.0);
            float halo1 = exp(-d1 * 8.0) * 0.36;
            float core2 = exp(-d2 * 28.0) * 0.42;

            float scan = 0.86 + 0.14 * sin(vUv.y * 120.0);
            vec3 col = bgCol + traceCol * (grid + (core1 * 1.45 + halo1 + core2) * 0.72);
            col += vec3(0.85, 0.92, 0.86) * core1 * 0.38;
            col *= scan * clamp(vig, 0.22, 1.0);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
    }

    // Phosphor CRT Oscilloscope (Center-Left, deeply recessed in steel rack)
    const crtGreenBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.86, 1.02), cabSteelMat);
    crtGreenBox.position.set(0.02, 2.00, 0.85);
    const crtGreenBezel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.76, 0.08), cabSteelMat);
    crtGreenBezel.position.set(0.02, 2.00, 1.35);
    const crtGreenScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.62), makeCrtOscilloscopeShader(crtGreenUniforms));
    crtGreenScreen.position.set(0.02, 2.00, 1.40);
    cabinGroup.add(crtGreenBox, crtGreenBezel, crtGreenScreen);

    // Amber CRT Spectrum Monitor (Right-Center, slightly angled toward desk)
    const crtAmberGroup = new THREE.Group();
    crtAmberGroup.position.set(1.62, 1.98, 0.96);
    crtAmberGroup.rotation.y = -0.26;
    const crtAmberBox = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.82, 0.96), cabSteelMat);
    const crtAmberBezel = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.72, 0.08), cabSteelMat);
    crtAmberBezel.position.z = 0.47;
    const crtAmberScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.58), makeCrtOscilloscopeShader(crtAmberUniforms));
    crtAmberScreen.position.z = 0.52;
    crtAmberGroup.add(crtAmberBox, crtAmberBezel, crtAmberScreen);
    cabinGroup.add(crtAmberGroup);

    // 3) Spinning Reel-to-Reel Broadcast Tape Console + Restrained Backlit Warm Analog VU Meters
    const r2rDeck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.85, 0.65), cabSteelMat);
    r2rDeck.position.set(-0.2, 2.52, -1.65);
    cabinGroup.add(r2rDeck);
    for (const rx of [-0.68, 0.28]) {
      const reelPivot = new THREE.Group();
      reelPivot.position.set(rx, 2.95, -1.28);
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 18), cabBrassMat);
      flange.rotation.x = Math.PI / 2;
      reelPivot.add(flange);
      for (let sp = 0; sp < 3; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.07), cabSteelMat);
        spoke.rotation.z = (sp * Math.PI) / 3;
        reelPivot.add(spoke);
      }
      cabinGroup.add(reelPivot);
      cabinTapeReels.push(reelPivot);
    }
    let vuTex = null;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 144;
      const ctx = cv.getContext?.('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(128, 125, 16, 128, 95, 140);
        g.addColorStop(0, '#ebd28f'); g.addColorStop(0.7, '#a8651c'); g.addColorStop(1, '#3b1d08');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 144);
        ctx.strokeStyle = '#1b1008'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(128, 134, 88, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
        ctx.strokeStyle = '#991810'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(128, 134, 88, Math.PI * 1.66, Math.PI * 1.82); ctx.stroke();
        ctx.strokeStyle = '#140c06'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(128, 136); ctx.lineTo(176, 54); ctx.stroke();
        ctx.fillStyle = '#1d1108'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'center';
        ctx.fillText('VU  dB', 128, 108);
        vuTex = new THREE.CanvasTexture(cv);
        vuTex.colorSpace = THREE.SRGBColorSpace;
      }
    }
    const vuMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: vuTex,
      emissive: 0xd98428,
      emissiveMap: vuTex,
      emissiveIntensity: vuTex ? 0.95 : 1.1,
      roughness: 0.28,
    });
    for (const vx of [-0.60, 0.20]) {
      const vu = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.34), vuMat);
      vu.position.set(vx, 2.02, -1.30);
      cabinGroup.add(vu);
    }

    // Hanging overhead warm 2500K maritime brass studio pendant lamp inside cabin (recessed warmth)
    const pendantCord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), cabSteelMat);
    pendantCord.position.set(0.0, 3.85, 0.55);
    const pendantShade = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.28, 14, 1, true), cabSteelMat);
    pendantShade.position.set(0.0, 3.36, 0.55);
    const pendantBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xe68a2e, emissiveIntensity: 2.3 })
    );
    pendantBulb.position.set(0.0, 3.24, 0.55);
    cabinGroup.add(pendantCord, pendantShade, pendantBulb);

    // Exterior parabolic telemetry dish mounted beside rear-west gable eave
    const dishPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 1.85, 8), cabSteelMat);
    dishPole.position.set(-4.35, 3.85, -2.55);
    const dishBowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      new THREE.MeshStandardMaterial({ color: 0x3b4757, roughness: 0.52, metalness: 0.68, envMapIntensity: 0.85, side: THREE.DoubleSide })
    );
    dishBowl.position.set(-4.35, 4.72, -2.62);
    dishBowl.rotation.set(1.12, -0.42, 0);
    const dishFeed = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.45, 6), cabBrassMat);
    dishFeed.position.set(-4.18, 4.86, -2.35);
    dishFeed.rotation.set(1.12, -0.42, 0);
    cabinGroup.add(dishPole, dishBowl, dishFeed);

    if (typeof THREE.PointLight === 'function') {
      cabinWarmLight = new THREE.PointLight(0xff9236, 18, 28, 1.45);
      cabinWarmLight.position.set(0.0, 2.72, 1.15);
      cabinGroup.add(cabinWarmLight);
    }
  }

  // --- 5A.6. Shimmering Cyan / Gold / Magenta Radio-Wave Aurora Arcs Overhead ---
  {
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: auroraUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uBeat;
        uniform float uCombo;
        varying vec2 vUv;
        varying vec3 vWPos;

        float aHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 19.19);
          return fract(p.x * p.y);
        }
        float aNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(aHash(i), aHash(i + vec2(1.0, 0.0)), f.x),
            mix(aHash(i + vec2(0.0, 1.0)), aHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          // Ultra-silky wide feathered aurora edges (zero hard rectangular ribbon ends!)
          float edgeX = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
          float baseSharp = smoothstep(0.0, 0.30, vUv.y);
          float topFeather = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.35);
          float env = edgeX * baseSharp * topFeather;

          // Smooth ethereal flowing polar aurora veil (zero harsh blocky vertical segments!)
          float drift = aNoise(vec2(vUv.x * 4.2 - uTime * 0.06, vUv.y * 1.8 + uTime * 0.05));
          float fold1 = 0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 0.72 + drift * 4.2);
          float fold2 = 0.5 + 0.5 * cos(vUv.x * 26.0 + uTime * 0.48 - vUv.y * 2.2 + drift * 2.5);
          float curtain = pow(clamp(fold1 * 0.62 + fold2 * 0.38, 0.0, 1.0), 1.45);

          // Traveling 118 BPM radio carrier shimmer
          float carrier = 0.76 + 0.24 * sin(vUv.x * 32.0 - uTime * 3.1) + 0.22 * uBeat;

          // Subtle monochromatic high-altitude emerald-teal polar aurora veil (ZERO rainbow RGB stripes crossing the warm lighthouse beam!)
          vec3 cTeal = vec3(0.08, 0.56, 0.62);
          vec3 cIndigo = vec3(0.10, 0.34, 0.56);
          float bandMix = clamp(vUv.y * 1.05 + 0.12 * sin(vUv.x * 5.0 + uTime * 0.25), 0.0, 1.0);
          vec3 col = mix(cTeal, cIndigo, smoothstep(0.18, 0.86, bandMix));

          float alpha = clamp(env * curtain * carrier * (0.14 + 0.06 * uCombo), 0.0, 0.20);
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    function buildAuroraArc(pts, ribbonHeight) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const segs = 88;
      const pos = [];
      const uvs = [];
      const idx = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const pt = curve.getPoint(u);
        const sway = Math.sin(u * Math.PI * 2.5) * 8.0;
        pos.push(pt.x + sway, pt.y, pt.z);
        pos.push(pt.x + sway * 0.35, pt.y + ribbonHeight * (0.45 + 0.55 * Math.sin(u * Math.PI)), pt.z - 8.0);
        uvs.push(u, 0, u, 1);
        if (i > 0) {
          const b = (i - 1) * 2;
          idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, auroraMat);
      mesh.frustumCulled = false;
      mesh.userData.skipWireframe = true;
      coastalHeroGroup.add(mesh);
    }

    // 2 Delicate High-Altitude Polar Aurora Curtains kept strictly in upper sky well above the golden Fresnel beam!
    buildAuroraArc(
      [[-345, 92, 430], [-255, 108, 378], [-160, 116, 342], [-65, 106, 322], [35, 90, 302]],
      36.0
    );
    buildAuroraArc(
      [[-320, 104, 340], [-225, 124, 298], [-138, 134, 266], [-55, 120, 238], [30, 102, 212]],
      38.0
    );
  }

  // --- 5A.7. Thick Layered Volumetric Coastal Fog Banks & Atmospheric Mist/Rain Bokeh ---
  {
    const fogRibbonMat = new THREE.ShaderMaterial({
      uniforms: coastalFogUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uBeamYaw;
        uniform float uLightning;
        uniform vec2 uLighthouseXZ;
        varying vec2 vUv;
        varying vec3 vWPos;

        float fHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float fNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x),
            mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec2 c = vUv * 2.0 - 1.0;
          float radial = smoothstep(1.0, 0.15, length(c));
          float n1 = fNoise(vUv * 3.5 + vec2(uTime * 0.035, -uTime * 0.015));
          float n2 = fNoise(vUv * 7.2 - vec2(uTime * 0.055, uTime * 0.022));
          float wisp = smoothstep(0.26, 0.85, n1 * 0.65 + n2 * 0.35) * radial;

          // Mist catches sweeping warm lighthouse beam + moonlight + lightning
          vec2 fromLH = vWPos.xz - uLighthouseXZ;
          vec2 bAxis = vec2(sin(uBeamYaw), cos(uBeamYaw));
          float beamScatter = pow(max(abs(dot(normalize(fromLH + vec2(1e-4)), bAxis)), 0.0), 10.0) * exp(-length(fromLH) * 0.008);
          vec3 col = vec3(0.06, 0.12, 0.20) + vec3(0.52, 0.38, 0.18) * beamScatter + vec3(0.45, 0.66, 0.92) * uLightning;
          float alpha = wisp * 0.28;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const fogSpecs = [
      [-152, 2.0, 496, 74, 11, 0.18],
      [-172, 2.5, 468, 82, 13, -0.45],
      [-132, 1.9, 444, 70, 10, 0.55],
      [-186, 4.2, 434, 92, 16, 0.12],
      [-118, 2.0, 514, 64, 10, -0.28],
      [-126, 2.2, 482, 56, 9, 0.42],
      [-164, 6.8, 488, 84, 15, 0.34],
      [-140, 11.5, 448, 96, 18, -0.18],
      [-196, 9.5, 486, 96, 20, 0.62],
      [-110, 3.6, 456, 78, 12, -0.12],
      [-86, 4.8, 442, 88, 16, -0.35],
      [-64, 5.4, 422, 96, 18, -0.20],
    ];
    for (const [fx, fy, fz, fw, fh, frot] of fogSpecs) {
      const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), fogRibbonMat);
      fPlane.position.set(fx, fy, fz);
      fPlane.rotation.y = frot;
      fPlane.userData.skipWireframe = true;
      coastalHeroGroup.add(fPlane);
    }

    // Floating Atmospheric Coastal Mist & Warm/Cyan Bokeh Motes (for creamy DoF orbs!)
    const moteCount = 650;
    const motePos = new Float32Array(moteCount * 3);
    const moteCol = new Float32Array(moteCount * 3);
    bokehRainBasePos = new Float32Array(moteCount * 3);
    const rndM = mulberry32(8181);
    for (let i = 0; i < moteCount; i++) {
      const mx = -215 + rndM() * 175;
      const my = 1.0 + rndM() * 36.0;
      const mz = 410 + rndM() * 155;
      motePos[i * 3] = mx; motePos[i * 3 + 1] = my; motePos[i * 3 + 2] = mz;
      bokehRainBasePos[i * 3] = mx; bokehRainBasePos[i * 3 + 1] = my; bokehRainBasePos[i * 3 + 2] = mz;
      const warmPick = rndM();
      if (warmPick < 0.48) {
        moteCol[i * 3] = 0.72; moteCol[i * 3 + 1] = 0.84; moteCol[i * 3 + 2] = 0.96;
      } else if (warmPick < 0.84) {
        moteCol[i * 3] = 0.96; moteCol[i * 3 + 1] = 0.80; moteCol[i * 3 + 2] = 0.54;
      } else {
        moteCol[i * 3] = 0.52; moteCol[i * 3 + 1] = 0.86; moteCol[i * 3 + 2] = 0.96;
      }
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
    const moteMat = new THREE.PointsMaterial({
      map: makeGlowSpriteTexture(THREE, [255, 255, 255], [200, 224, 245]),
      vertexColors: true,
      size: 0.62,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    bokehRainPoints = new THREE.Points(moteGeo, moteMat);
    bokehRainPoints.frustumCulled = false;
    bokehRainPoints.userData.skipWireframe = true;
    coastalHeroGroup.add(bokehRainPoints);
  }

  // --- 5A.8. Sculpted Cast-Iron Coastal Sodium Streetlamps + 4 Warm-Lit Bayfront Storefronts ---
  {
    const lampIronMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      map: ironAlbedo,
      normalMap: ironNormal,
      roughnessMap: ironRough,
      roughness: 0.38,
      metalness: 0.86,
      envMapIntensity: 1.5,
    });
    const sodiumBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffebb8,
      emissive: 0xff9a2e,
      emissiveIntensity: 4.0,
      roughness: 0.12,
    });
    const lampConeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffb24c) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float ndv = abs(dot(normalize(vN), normalize(vV)));
          float edge = pow(smoothstep(0.08, 0.92, ndv), 2.6);
          float topFade = smoothstep(1.0, 0.78, vUv.y);
          float botFade = smoothstep(0.0, 0.55, vUv.y);
          float a = edge * topFade * botFade * 0.14;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    // Catenary-sagged coax transmission cables & harbor mooring lines (high-segment gravity sag, zero rigid sticks!)
    {
      const cableMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.62, metalness: 0.55 });
      function addCatenaryCable(pA, pB, sag, radius = 0.055) {
        const pts = [];
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const x = pA[0] + (pB[0] - pA[0]) * u;
          const y = pA[1] + (pB[1] - pA[1]) * u - Math.sin(u * Math.PI) * sag;
          const z = pA[2] + (pB[2] - pA[2]) * u;
          pts.push(new THREE.Vector3(x, y, z));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, radius, 6, false), cableMat);
        coastalHeroGroup.add(mesh);
      }
      // Coax feedlines swooping cleanly from rear-west cabin roof up to lighthouse side gallery (zero overlap over front masonry or window!)
      addCatenaryCable([-143.4, 12.6, 471.8], [-149.8, 28.4, 467.8], 2.0, 0.046);
      addCatenaryCable([-143.9, 12.5, 471.4], [-149.4, 33.0, 468.2], 2.5, 0.042);
      // Harbor power/signal catenary from far northeast roof corner to pier piling & anchored directly to waterfront lamp pole (-94.5, 7.8, 502.0)!
      addCatenaryCable([-136.6, 11.4, 471.4], [-115.5, 3.6, 485.0], 1.5, 0.042);
      addCatenaryCable([-115.5, 3.6, 485.0], [-94.5, 7.8, 502.0], 1.4, 0.042);
    }

    const promenadeLampCoords = [
      [-94.5, 550, 1], [-94.5, 526, 1], [-94.5, 502, 1], [-94.5, 476, 1], [-94.5, 448, 1], [-94.5, 422, 1],
      [-56.5, 544, -1], [-56.5, 514, -1], [-56.5, 484, -1], [-56.5, 456, -1],
    ];
    for (let li = 0; li < promenadeLampCoords.length; li++) {
      const [lx, lz, armDir] = promenadeLampCoords[li];
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, 0.12, lz);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.15, 8), lampIronMat);
      plinth.position.y = 0.58;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 7.6, 8), lampIronMat);
      pole.position.y = 4.3;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.10, 0.10), lampIronMat);
      arm.position.set(armDir * 0.85, 7.95, 0);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.24, 10), lampIronMat);
      hood.position.set(armDir * 1.65, 7.88, 0);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), sodiumBulbMat);
      globe.position.set(armDir * 1.65, 7.66, 0);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 7.4, 14, 1, true), lampConeMat);
      cone.position.set(armDir * 1.65, 3.85, 0);
      cone.userData.skipWireframe = true;
      lGroup.add(plinth, pole, arm, hood, globe, cone);
      coastalHeroGroup.add(lGroup);

      // Add real PointLights on key hero lamps right around Spawn & Promenade!
      if ((li === 1 || li === 2 || li === 6 || li === 7) && typeof THREE.PointLight === 'function') {
        const pLight = new THREE.PointLight(0xffa445, 16, 26, 1.5);
        pLight.position.set(lx + armDir * 1.65, 7.2, lz);
        coastalHeroGroup.add(pLight);
      }
    }

    // 4 Sculpted Nocturnal Bayfront Storefronts along East Promenade (x = -38, z = 458..542)
    // Strictly clear of SPAWN (-75, 535), rail-castro-plaza (-74..-62), and all OSM buildings!
    const storefrontSpecs = [
      { x: -38, z: 540, w: 18, d: 21, h: 11.2, facadeHex: 0x222a3a, awningHex: 0x8e2a28, neonHex: 0x00f0ff },
      { x: -38, z: 514, w: 18, d: 22, h: 9.4,  facadeHex: 0x2b2434, awningHex: 0x1e5c56, neonHex: 0xff9e32 },
      { x: -38, z: 486, w: 18, d: 22, h: 12.6, facadeHex: 0x1c2536, awningHex: 0x7a381e, neonHex: 0xffe042 },
      { x: -38, z: 458, w: 18, d: 22, h: 10.5, facadeHex: 0x242c3e, awningHex: 0x2a3b68, neonHex: 0xff2e88 },
    ];
    // Custom warm 2700K recessed interior shopfront shader (mullions, warm lamp pools, shelf silhouettes — zero flat beige rectangles!)
    const shopWarmGlassMat = new THREE.ShaderMaterial({
      uniforms: { uIsUpper: { value: 0.0 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uIsUpper;
        varying vec2 vUv;
        void main() {
          // Dark exterior iron frame + crisp glass mullions
          float frame = step(0.05, vUv.x) * step(vUv.x, 0.95) * step(0.06, vUv.y) * step(vUv.y, 0.94);
          float mullV = 1.0 - 0.82 * (step(0.47, vUv.x) * step(vUv.x, 0.53));
          float mullH = 1.0 - 0.80 * (step(0.62, vUv.y) * step(vUv.y, 0.67));

          // Cozy warm 2700K hanging lamp glow + deeper back room + vinyl/cafe counter silhouette
          vec2 lp1 = vUv - vec2(0.28, 0.72);
          vec2 lp2 = vUv - vec2(0.72, 0.72);
          float bulb = exp(-dot(lp1, lp1) * 18.0) + exp(-dot(lp2, lp2) * 18.0);
          float roomGrad = mix(0.28, 0.92, smoothstep(0.05, 0.85, vUv.y));
          float counterSil = (uIsUpper < 0.5) ? smoothstep(0.24, 0.30, vUv.y) : smoothstep(0.12, 0.22, vUv.y);

          vec3 darkRoom = vec3(0.14, 0.07, 0.03);
          vec3 warmGlow = vec3(1.0, 0.62, 0.22);
          vec3 hotBulb = vec3(1.0, 0.88, 0.58);
          vec3 col = mix(darkRoom, warmGlow, roomGrad * (0.45 + 0.55 * counterSil)) + hotBulb * bulb * 0.95;
          col *= mix(0.14, 1.0, frame * mullV * mullH);
          // Subtle glass sky reflection sheen near top
          col += vec3(0.05, 0.11, 0.18) * smoothstep(0.5, 1.0, vUv.y) * 0.35;
          gl_FragColor = vec4(col * (uIsUpper < 0.5 ? 1.45 : 1.05), 1.0);
        }
      `,
    });
    const upperWinMat = shopWarmGlassMat.clone();
    upperWinMat.uniforms = { uIsUpper: { value: 1.0 } };

    for (let si = 0; si < storefrontSpecs.length; si++) {
      const sf = storefrontSpecs[si];
      const sfGroup = new THREE.Group();
      sfGroup.position.set(sf.x, 0.12, sf.z);
      // Keep Castro arcade storefronts hidden during pure coastal Showcase views (ZERO shoebox town or neon strips in Sea-Stack!); restore 100% in Gameplay!
      sfGroup.visible = !showcaseModeActive;
      osmShowcaseHidden.push(sfGroup);
      coastalHeroGroup.add(sfGroup);

      const facMat = new THREE.MeshStandardMaterial({
        color: sf.facadeHex,
        map: concreteAlbedo,
        normalMap: concreteNormal,
        roughnessMap: concreteRough,
        roughness: 0.72,
        metalness: 0.10,
        envMapIntensity: 0.95,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(sf.w, sf.h, sf.d), facMat);
      body.position.y = sf.h * 0.5;
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(sf.w + 0.7, 0.55, sf.d + 0.7), lampIronMat);
      cornice.position.y = sf.h + 0.15;
      sfGroup.add(body, cornice);

      // Ground-floor warm glowing multi-pane storefront windows facing the Promenade (-X)
      const awningMat = new THREE.MeshStandardMaterial({ color: sf.awningHex, roughness: 0.78, metalness: 0.05 });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, sf.d - 2.4), awningMat);
      awning.position.set(-sf.w * 0.5 - 0.95, 3.85, 0);
      awning.rotation.z = 0.28;
      sfGroup.add(awning);

      // Glowing neon fascia bar above awning
      const fasciaBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, sf.d - 3.6),
        new THREE.MeshStandardMaterial({ color: sf.neonHex, emissive: sf.neonHex, emissiveIntensity: 2.8, roughness: 0.15 })
      );
      fasciaBar.position.set(-sf.w * 0.5 - 0.15, 4.48, 0);
      sfGroup.add(fasciaBar);

      for (let wz = -sf.d * 0.34; wz <= sf.d * 0.35; wz += 4.6) {
        const shopWin = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.45), shopWarmGlassMat);
        shopWin.rotation.y = -Math.PI / 2;
        shopWin.position.set(-sf.w * 0.5 - 0.04, 1.95, wz);
        sfGroup.add(shopWin);

        // Upper story illuminated apartment windows
        const stories = sf.h > 11.5 ? 2 : 1;
        for (let st = 0; st < stories; st++) {
          const upWin = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.75), upperWinMat);
          upWin.rotation.y = -Math.PI / 2;
          upWin.position.set(-sf.w * 0.5 - 0.04, 6.2 + st * 3.1, wz);
          sfGroup.add(upWin);
        }
      }

      // Rooftop mechanical HVAC box + antenna mast silhouette
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 3.8), lampIronMat);
      hvac.position.set(1.5, sf.h + 1.0, (si % 2 === 0 ? -3.0 : 3.2));
      sfGroup.add(hvac);

      // Register storefront footprint into spatialCells collision grid so hoverboard rides cleanly around & atop roofs!
      const minX = sf.x - sf.w * 0.5, maxX = sf.x + sf.w * 0.5;
      const minZ = sf.z - sf.d * 0.5, maxZ = sf.z + sf.d * 0.5;
      const pts = [[minX, minZ], [minX, maxZ], [maxX, maxZ], [maxX, minZ]];
      const edgeNx = new Float32Array([-1, 0, 1, 0]);
      const edgeNz = new Float32Array([0, 1, 0, -1]);
      const rec = {
        id: solidBuildings.length,
        pts,
        edgeNx,
        edgeNz,
        minX,
        maxX,
        minZ,
        maxZ,
        height: sf.h,
        kind: 'bayfront-storefront',
      };
      solidBuildings.push(rec);
      for (let gx = Math.floor(minX / CELL_SIZE); gx <= Math.floor(maxX / CELL_SIZE); gx++) {
        for (let gz = Math.floor(minZ / CELL_SIZE); gz <= Math.floor(maxZ / CELL_SIZE); gz++) {
          const k = cellKey(gx, gz);
          let bucket = spatialCells.get(k);
          if (!bucket) { bucket = []; spatialCells.set(k, bucket); }
          bucket.push(rec);
        }
      }
    }
  }

  // Blender 4.5 Hero Coastal Lighthouse GLB + Sculpted Basalt Crags + Mossy Boulders + Monterey Cypresses
  // (Preserves ALL embedded WebP PBR maps + COLOR_0 BVH AO vertexColors; syncs Beacon_Rotor to volumetric beams!)
  async function swapHeroLighthouseGLB(glbUrl = './assets/craft-v3/pirate_radio_lighthouse_v3.glb') {
    if (!glbUrl || !heroLighthouseRoot || !canLoadWebGLAssets || typeof GLTFLoader !== 'function') return false;
    try {
      const loaderGlb = new GLTFLoader();
      const gltf = await loadGLBQueued(loaderGlb, glbUrl);
      if (!gltf || !gltf.scene) return false;
      const model = gltf.scene;
      const scale = 1.32;
      model.scale.setScalar(scale);
      model.position.set(0, -0.35, 0);

      glbBeaconRotor = null;
      model.traverse((obj) => {
        if (obj.name === 'Beacon_Rotor') {
          glbBeaconRotor = obj;
        }
        if (!obj.isMesh || !obj.material) return;
        const matsArr = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matsArr) {
          const mn = (m.name || '').toLowerCase();
          if (obj.geometry?.attributes?.color) {
            m.vertexColors = true;
          }
          if (mn.includes('warm_cabin_glow')) {
            m.emissive = new THREE.Color(0xff9a36);
            m.emissiveIntensity = 2.4;
          } else if (mn.includes('neon_accent')) {
            // Tone down harsh glowing cyan neon trim into weathered coastal brass-patina telemetry steel
            m.color = new THREE.Color(0x2d434d);
            m.emissive = new THREE.Color(0x2c6878);
            m.emissiveIntensity = 0.42;
            m.roughness = 0.44;
            m.metalness = 0.76;
          } else if (mn.includes('aviation_strobe')) {
            m.emissive = new THREE.Color(0xe62b22);
            m.emissiveIntensity = 3.2;
          } else if (mn.includes('brass_fresnel') || mn.includes('cupola')) {
            m.envMapIntensity = 2.0;
          } else if (mn.includes('lantern_glass')) {
            m.transparent = true;
            m.opacity = 0.34;
            m.roughness = 0.08;
            m.envMapIntensity = 1.8;
            obj.userData.skipWireframe = true;
          } else if (mn.includes('tower_stone')) {
            // Preserve @blender-craft's upgraded 24x12 weathered North Sea granite ashlar coursework + rain streaks & tidal sea-moss!
            const maps = [m.map, m.normalMap, m.roughnessMap, m.aoMap];
            for (const tx of maps) {
              if (!tx) continue;
              tx.wrapS = THREE.RepeatWrapping;
              tx.wrapT = THREE.RepeatWrapping;
              tx.repeat.set(1.15, 1.15);
              tx.needsUpdate = true;
            }
            m.roughness = 0.88;
            m.metalness = 0.04;
            m.envMapIntensity = 0.48;
            if (m.normalScale) m.normalScale.set(1.65, 1.65);
            m.customProgramCacheKey = () => 'pf-lighthouse-granite-v2';
            m.onBeforeCompile = (shader) => {
              shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>\nvarying vec3 vLhWPos;`)
                .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvLhWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
              shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', `#include <common>\nvarying vec3 vLhWPos;
                  float pfLhH(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
                  float pfLhN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
                    return mix(mix(pfLhH(i), pfLhH(i+vec2(1,0)), f.x), mix(pfLhH(i+vec2(0,1)), pfLhH(i+vec2(1,1)), f.x), f.y);
                  }`)
                .replace('#include <color_fragment>', `#include <color_fragment>
                  float hRel = max(0.0, vLhWPos.y - 8.0);
                  float angW = atan(vLhWPos.z - 468.0, vLhWPos.x + 148.0);
                  float gSpec = 0.84 + 0.28 * pfLhN(vec2(angW * 24.0, hRel * 3.6));
                  float rainStreak = 0.82 + 0.18 * pfLhN(vec2(angW * 9.0, hRel * 0.18));
                  float baseMoss = (1.0 - smoothstep(0.0, 9.0, hRel)) * smoothstep(0.34, 0.78, pfLhN(vec2(angW * 7.5, hRel * 0.85)));
                  float saltFade = smoothstep(14.0, 24.0, hRel) * smoothstep(0.45, 0.85, pfLhN(vec2(angW * 6.0, hRel * 0.45)));
                  vec3 graniteBase = diffuseColor.rgb * gSpec * rainStreak;
                  graniteBase = mix(graniteBase, vec3(0.068, 0.125, 0.078), baseMoss * 0.55);
                  graniteBase = mix(graniteBase, vec3(0.46, 0.48, 0.50), saltFade * 0.16);
                  diffuseColor.rgb = graniteBase;`);
            };
          } else {
            m.envMapIntensity = 1.15;
          }
          m.needsUpdate = true;
        }
      });

      if (lighthouseTowerShell) lighthouseTowerShell.visible = false;
      if (lighthouseProceduralOptics) lighthouseProceduralOptics.visible = false;
      const prevCustom = heroLighthouseRoot.getObjectByName('custom-hero-lighthouse-glb');
      if (prevCustom) heroLighthouseRoot.remove(prevCustom);
      model.name = 'custom-hero-lighthouse-glb';
      heroLighthouseRoot.add(model);

      // Align volumetric Fresnel beams & PointLight to EXACT center of Beacon_Rotor (20.75 * scale)!
      const rotorLocalY = 20.75 * scale - 0.35;
      if (lighthouseFresnelRig) lighthouseFresnelRig.position.y = rotorLocalY;
      if (lighthouseLanternLight) lighthouseLanternLight.position.y = rotorLocalY;
      coastalWaterUniforms.uLighthousePos.value.set(LIGHTHOUSE_COVE.x, LIGHTHOUSE_COVE.padY + rotorLocalY, LIGHTHOUSE_COVE.z);
      return true;
    } catch (_) {
      return false;
    }
  }

  // Await Blender 4.5 Hero Lighthouse BEFORE revealing frame 1 so legacy procedural tower NEVER overlaps or flashes!
  if (HERO_LIGHTHOUSE_GLB_URL && canLoadWebGLAssets && typeof GLTFLoader === 'function') {
    const lhLoaded = await swapHeroLighthouseGLB(HERO_LIGHTHOUSE_GLB_URL);
    if (!lhLoaded) {
      if (lighthouseTowerShell) lighthouseTowerShell.visible = true;
      if (lighthouseProceduralOptics) lighthouseProceduralOptics.visible = true;
    }

    const craftLoader = new GLTFLoader();
    // 1) Sculpted Velvet-Mossy Coastal Boulders along the Sea-Stack shelves, Cabin terrace, Reef Crag bases & Seawall
    // (Note: tall upright basalt_crag_v3 fence-posts replaced cleanly by procedural chamfered obsidian sea-stack crags above!)
    loadGLBQueued(craftLoader, './assets/craft-v3/mossy_boulder_cluster_v3.glb').then((gltf) => {
      if (!gltf?.scene) return;
      gltf.scene.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.geometry?.attributes?.color) obj.material.vertexColors = true;
        obj.material.envMapIntensity = 0.72;
        obj.material.roughness = Math.max(obj.material.roughness ?? 0.85, 0.84);
      });
      const boulderPlacements = [
        [-144.8, 7.85, 478.6, 1.55, 0.5],
        [-135.2, 7.8, 471.5, 1.45, 1.9],
        [-154.5, 7.9, 476.0, 1.75, 3.1],
        [-142.8, 7.85, 479.8, 1.25, 2.2],
        [-134.8, 7.82, 475.8, 1.20, 4.7],
        [-132.5, 1.0, 480.8, 1.75, 4.2],
        [-162.8, 0.4, 475.2, 1.85, 1.4],
        [-175.8, 0.3, 502.2, 1.50, 3.8],
        [-100.2, 0.6, 510.0, 1.35, 0.8],
        [-100.2, 0.6, 464.0, 1.40, 2.4],
      ];
      for (const [bx, by, bz, sc, ry] of boulderPlacements) {
        const clone = gltf.scene.clone(true);
        clone.position.set(bx, by, bz);
        clone.scale.setScalar(sc);
        clone.rotation.y = ry;
        coastalHeroGroup.add(clone);
      }
    }).catch(() => {});

    // 2) Windswept Monterey Coastal Cypress Silhouettes: foreground accents + small-scale (0.22–0.34x) dense clustered headland groves!
    loadGLBQueued(craftLoader, './assets/craft-v3/mv_coastal_cypress.glb').then((gltf) => {
      if (!gltf?.scene) return;
      gltf.scene.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.geometry?.attributes?.color) obj.material.vertexColors = true;
        obj.material.envMapIntensity = 0.55;
      });
      // Windswept coastal cypress clusters (replace lone lollipop rock tree with low wind-bent rocky headland cluster + waterfront groves!)
      const cypressPlacements = [
        // Stunted wind-bent sea-stack headland scrub cluster (hugging rock terrace, ZERO lone lollipop!)
        [-157.8, 7.35, 462.6, 0.42, 0.6, 0.12, -0.14],
        [-156.4, 7.25, 461.2, 0.34, 2.3, 0.16, -0.10],
        [-159.0, 7.15, 463.8, 0.28, 4.1, 0.10, -0.18],
        // Harbor promenade seawall cypress grove accents
        [-101.5, 0.2, 542.0, 0.88, 1.8, 0.04, 0.03],
        [-99.8, 0.2, 545.8, 0.62, 3.9, -0.05, 0.04],
        [-101.5, 0.2, 428.0, 0.92, 3.4, 0.05, -0.03],
        [-98.5, 0.2, 423.5, 0.66, 1.1, -0.04, -0.05],
        [-52.0, 0.1, 558.0, 0.86, 0.9, 0.03, 0.02],
      ];
      for (const [tx, ty, tz, sc, ry, rx, rz] of cypressPlacements) {
        const clone = gltf.scene.clone(true);
        clone.position.set(tx, ty, tz);
        clone.scale.setScalar(sc);
        clone.rotation.set(rx, ry, rz);
        coastalHeroGroup.add(clone);
      }

      // Plant miniature sculpted Monterey cypress bonsai trees right inside the 7 Showcase harbor quay planters!
      const quayPlanterTrees = [
        [-88.6, 0.85, 536.5, 0.22, 0.7], [-88.6, 0.85, 522.0, 0.25, 2.1], [-88.6, 0.85, 505.5, 0.21, 3.8],
        [-88.6, 0.85, 481.0, 0.24, 1.4], [-71.2, 0.85, 526.5, 0.23, 4.9], [-68.5, 0.85, 507.0, 0.22, 2.8],
        [-74.0, 0.85, 488.0, 0.25, 0.3],
      ];
      for (const [px, py, pz, psc, pry] of quayPlanterTrees) {
        const pTree = gltf.scene.clone(true);
        pTree.position.set(px, py, pz);
        pTree.scale.set(psc * 1.15, psc, psc * 1.15);
        pTree.rotation.y = pry;
        showcaseOnlyGroup.add(pTree);
      }

      // Dedicated atmospheric sea-mist template for distant headland pine/cypress groves (small-scale monumental proportions!)
      const distantCypressProto = gltf.scene.clone(true);
      const mistMatCache = new Map();
      distantCypressProto.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        let dm = mistMatCache.get(obj.material);
        if (!dm) {
          dm = obj.material.clone();
          dm.color?.multiplyScalar?.(0.58);
          dm.roughness = 0.95;
          dm.envMapIntensity = 0.14;
          dm.customProgramCacheKey = () => 'pf-distant-headland-cypress-v1';
          dm.onBeforeCompile = (shader) => {
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', `#include <common>\nvarying vec3 vCypWPos;`)
              .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvCypWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', `#include <common>\nvarying vec3 vCypWPos;`)
              .replace('#include <dithering_fragment>', `#include <dithering_fragment>
                float cd = length(cameraPosition - vCypWPos);
                float cm = clamp(1.0 - exp(-pow(cd * 0.00295, 1.55)), 0.0, 0.88);
                gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.044, 0.074, 0.124), cm);`);
          };
          mistMatCache.set(obj.material, dm);
        }
        obj.material = dm;
      });

      // Scatter small-scale (0.46..0.78 — ~0.22–0.32x old 2.6x!) dense clustered coastal cypress groves hugging the rugged ridge flanks & saddles!
      if (typeof sampleHeadlandSurface === 'function' && headlandSpecs.length >= 4) {
        const treeRand = mulberry32(41077);
        const groveSeeds = [
          // [headlandIdx, clusterCount, treesPerCluster]
          [0, 4, 4], // West Cape Promontory behind galleon (16 small clustered cypresses)
          [1, 5, 4], // Distant North-West Fjord Range (20 small clustered cypresses)
          [2, 4, 3], // North-East Misty Sea-Cliff Ridge (12 small clustered cypresses)
          [3, 3, 3], // Far South-West Outer Cape (9 small clustered cypresses)
        ];
        for (const [hIdx, clusters, perCluster] of groveSeeds) {
          const spec = headlandSpecs[hIdx];
          if (!spec) continue;
          const maxH = spec[4];
          for (let c = 0; c < clusters; c++) {
            // Place organic grove centers along mid-ridge benches & saddles (not a lone giant tree on the bare peak!)
            const baseU = lerp(-0.56, 0.56, (c + 0.25 + treeRand() * 0.5) / clusters);
            const baseV = (treeRand() - 0.5) * 0.36;
            for (let t = 0; t < perCluster; t++) {
              const u = baseU + (treeRand() - 0.5) * 0.12;
              const v = baseV + (treeRand() - 0.5) * 0.14;
              const pt = sampleHeadlandSurface(spec, u, v);
              // Embed strictly on solid upper benches/ridges where ALL 4 neighbor points are grounded (ZERO floating trees!)
              if (pt.wy < 5.5 || pt.wyMin < 3.5 || (pt.wy - pt.wyMin) > 4.2 || pt.wy > maxH * 0.90) continue;
              const sc = 0.44 + treeRand() * 0.30; // True coastal scale (~4.2m–7.0m tall on a 38–48m cliff!)
              const clone = distantCypressProto.clone(true);
              // Sink root firmly into the lower local slope height so trunk base is 100% buried in rock!
              clone.position.set(pt.wx, pt.wyMin - 0.85, pt.wz);
              clone.scale.set(sc * (0.90 + treeRand() * 0.22), sc * (0.88 + treeRand() * 0.24), sc * (0.90 + treeRand() * 0.22));
              clone.rotation.set((treeRand() - 0.5) * 0.12, treeRand() * Math.PI * 2, (treeRand() - 0.5) * 0.12);
              showcaseOnlyGroup.add(clone);
            }
          }
        }
      }
    }).catch(() => {});
  }

  // ------------------------------------------------------------------
  // 5B. Towering North Pirate Radio Relay Mast (107.7 FM) + Offshore Hovering Sky-Galleon
  // ------------------------------------------------------------------
  report(0.78, 'Erecting 107.7 FM North Relay Mast & Offshore Sky-Galleon…');
  const mastGroup = new THREE.Group();
  mastGroup.name = 'pirate-radio-mast';
  mastGroup.position.set(MAST_HUB.x, 0, MAST_HUB.z);
  group.add(mastGroup);

  const mastWaveRings = [];
  let mastBeaconOrb = null;
  let mastAntennaArray = null;
  let pirateSkyGalleon = null;
  // Moored weathered dark-timber coastal schooner silhouette gently riding moonlit bay swells west of the lighthouse
  const GALLEON_ANCHOR = { x: -196.0, y: -0.25, z: 452.0, baseYaw: 0.64 };
  {
    const H = MAST_HUB.height;
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x44366e,
      emissive: 0x120829,
      emissiveIntensity: 0.42,
      map: metalAlbedo,
      normalMap: metalNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: metalRough,
      roughness: 0.34,
      metalness: 0.86,
      envMapIntensity: 1.75,
    });
    const deckMahoganyMat = new THREE.MeshStandardMaterial({
      color: 0x8a523c,
      emissive: 0x180a10,
      emissiveIntensity: 0.25,
      map: mahoganyAlbedo,
      normalMap: mahoganyNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: mahoganyRough,
      roughness: 0.62,
      metalness: 0.12,
      envMapIntensity: 1.15,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe6b968,
      emissive: 0x3b2204,
      emissiveIntensity: 0.25,
      map: brassAlbedo,
      normalMap: brassNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: brassRough,
      roughness: 0.32,
      metalness: 0.88,
      envMapIntensity: 1.85,
    });
    const orangeNeonMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const cyanNeonMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const yellowNeonMat = new THREE.MeshBasicMaterial({ color: 0xffe042 });

    // 4 arched wide-stance legs (drive-through portal underneath!)
    const baseHalf = 10.5;
    const deckHalf = 4.2;
    const legGeo = new THREE.CylinderGeometry(0.42, 0.72, 1, 8);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [sx, sz] of corners) {
      const p0 = new THREE.Vector3(sx * baseHalf, 0, sz * baseHalf);
      const p1 = new THREE.Vector3(sx * deckHalf, MAST_HUB.deckY, sz * deckHalf);
      const dir = p1.clone().sub(p0);
      const len = dir.length();
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.copy(p0).add(p1).multiplyScalar(0.5);
      leg.scale.set(1, len, 1);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mastGroup.add(leg);
    }

    // Elevated Broadcast Sky-Deck at y = 13m (rideable rooftop platform w/ mahogany deck & riveted brass frame!)
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(MAST_HUB.deckHalf * 2, 0.9, MAST_HUB.deckHalf * 2),
      deckMahoganyMat
    );
    deck.position.y = MAST_HUB.deckY - 0.45;
    const deckBrassBand = new THREE.Mesh(
      new THREE.BoxGeometry(MAST_HUB.deckHalf * 2 + 0.18, 0.52, MAST_HUB.deckHalf * 2 + 0.18),
      brassTrimMat
    );
    deckBrassBand.position.y = MAST_HUB.deckY - 0.56;
    const deckTrim = new THREE.Mesh(
      new THREE.BoxGeometry(MAST_HUB.deckHalf * 2 + 0.35, 0.24, MAST_HUB.deckHalf * 2 + 0.35),
      cyanNeonMat
    );
    deckTrim.position.y = MAST_HUB.deckY - 0.12;
    mastGroup.add(deck, deckBrassBand, deckTrim);

    // Upper tapered lattice spire from y = 13m to y = 158m
    const spireH = H - MAST_HUB.deckY;
    const coreSpire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 2.6, spireH, 8, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xff5a1f,
        emissive: 0x6e1b08,
        emissiveIntensity: 0.65,
        wireframe: true,
      })
    );
    coreSpire.position.y = MAST_HUB.deckY + spireH * 0.5;
    mastGroup.add(coreSpire);

    const innerCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.95, spireH, 8),
      steelMat
    );
    innerCore.position.y = MAST_HUB.deckY + spireH * 0.5;
    mastGroup.add(innerCore);

    // Alternating glowing neon broadcast collars + riveted brass mounts up the mast
    for (let i = 0; i < 8; i++) {
      const frac = i / 7;
      const y = 24 + frac * (H - 34);
      const r = 2.8 * (1 - frac * 0.72) + 0.6;
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.2, 8, 24),
        i % 2 === 0 ? cyanNeonMat : (i % 4 === 1 ? orangeNeonMat : yellowNeonMat)
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = y;
      mastGroup.add(collar);
    }

    // Weathered Dark-Timber Coastal Schooner Silhouette (smooth billowing curved canvas sails, taut standing rigging,
    // dark oiled hull planks & warm brass masthead/stern lanterns — blends authentically into the moonlit cove mist!)
    {
      const gWoodAlb = loadPbrTex('./assets/classics-v2/tex/airship_mahogany_planks.webp', { srgb: true, flipY: false, rx: 2.5, ry: 1.5 });
      const gWoodN = loadPbrTex('./assets/classics-v2/tex/airship_mahogany_planks-n.webp', { srgb: false, flipY: false, rx: 2.5, ry: 1.5 });
      const gWoodR = loadPbrTex('./assets/classics-v2/tex/airship_mahogany_planks-r.webp', { srgb: false, flipY: false, rx: 2.5, ry: 1.5 });
      const gSailAlb = loadPbrTex('./assets/craft-v3/tex/dirigible_canvas_albedo.webp', { srgb: true, flipY: false, rx: 2.2, ry: 2.2 });
      const gSailN = loadPbrTex('./assets/craft-v3/tex/dirigible_canvas_normal.webp', { srgb: false, flipY: false, rx: 2.2, ry: 2.2 });
      const gSailOrm = loadPbrTex('./assets/craft-v3/tex/dirigible_canvas_orm.webp', { srgb: false, flipY: false, rx: 2.2, ry: 2.2 });

      const hullMat = new THREE.MeshStandardMaterial({
        map: gWoodAlb,
        normalMap: gWoodN,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: gWoodR,
        color: 0x26201d,
        roughness: 0.78,
        metalness: 0.06,
        envMapIntensity: 0.42,
      });
      const sparMat = new THREE.MeshStandardMaterial({
        map: gWoodAlb,
        normalMap: gWoodN,
        color: 0x332821,
        roughness: 0.84,
        metalness: 0.04,
        envMapIntensity: 0.36,
      });
      const riggingMat = new THREE.MeshStandardMaterial({
        color: 0x161b24,
        roughness: 0.85,
        metalness: 0.25,
      });
      const schoonerBrassMat = new THREE.MeshStandardMaterial({
        color: 0x9c7b48,
        roughness: 0.38,
        metalness: 0.82,
        envMapIntensity: 1.1,
      });
      const lanternGlassMat = new THREE.MeshStandardMaterial({
        color: 0xffe0a8,
        emissive: 0xe68828,
        emissiveIntensity: 2.6,
        roughness: 0.16,
      });
      const portholeWarmMat = new THREE.MeshStandardMaterial({
        color: 0xffd292,
        emissive: 0xc96a1c,
        emissiveIntensity: 1.65,
        roughness: 0.22,
      });

      // Smooth weathered coastal linen sail material with moonlight edge wrap + sea-mist atmospheric depth
      const sailMat = new THREE.MeshStandardMaterial({
        map: gSailAlb,
        normalMap: gSailN,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: gSailOrm,
        color: 0x5c6876,
        roughness: 0.90,
        metalness: 0.0,
        side: THREE.DoubleSide,
        envMapIntensity: 0.26,
      });
      sailMat.customProgramCacheKey = () => 'pf-schooner-weathered-canvas-v3';
      sailMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nvarying vec2 vSUv;\nvarying vec3 vSWPos;\nvarying vec3 vSWNorm;`)
          .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvSUv = uv;\nvSWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSWNorm = normalize(mat3(modelMatrix) * objectNormal);`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec2 vSUv;\nvarying vec3 vSWPos;\nvarying vec3 vSWNorm;`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            float seamV = smoothstep(0.015, 0.06, abs(fract(vSUv.x * 5.0) - 0.5));
            float reefH = smoothstep(0.015, 0.055, abs(fract(vSUv.y * 3.0) - 0.5));
            float dampBot = mix(0.62, 1.0, smoothstep(0.0, 0.55, vSUv.y));
            diffuseColor.rgb *= mix(0.80, 1.0, seamV) * mix(0.86, 1.0, reefH) * dampBot;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            {
              vec3 sN = normalize(vSWNorm) * (gl_FrontFacing ? 1.0 : -1.0);
              vec3 sV = normalize(cameraPosition - vSWPos);
              vec3 Lmoon = normalize(vec3(-0.34, 0.44, -0.83));
              float rim = pow(1.0 - abs(dot(sN, sV)), 2.6) * smoothstep(2.0, 18.0, vSWPos.y);
              float wrap = max(dot(sN, Lmoon) * 0.45 + 0.55, 0.0);
              vec3 moonEdge = vec3(0.28, 0.42, 0.62) * (rim * 0.24 + wrap * 0.06);
              // Gentle atmospheric sea-mist veil blending the offshore schooner seamlessly into the bay!
              float distCam = length(cameraPosition - vSWPos);
              float mist = clamp(1.0 - exp(-pow(distCam * 0.0028, 1.45)), 0.0, 0.42);
              totalEmissiveRadiance += moonEdge + vec3(0.035, 0.058, 0.095) * mist;
            }`);
      };

      // Parametric lofted smooth coastal schooner hull (sharp clipper bow, flared bulwarks, graceful sheer, tucked stern)
      function buildSchoonerHullGeo() {
        const lenSegs = 26;
        const radSegs = 12;
        const positions = [];
        const uvs = [];
        const indices = [];
        const halfLen = 13.5;
        for (let i = 0; i <= lenSegs; i++) {
          const u = i / lenSegs; // 0 = stern (-Z), 1 = bow (+Z)
          const z = (u - 0.5) * halfLen * 2.0;
          // Sleek beam profile: narrow stern transom, broad midships, fine clipper bow
          const beam = 3.55 * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.96) + (u < 0.12 ? (1.0 - u / 0.12) * 1.15 : 0);
          const sheerY = 3.35 + Math.pow(Math.max(0, u - 0.45), 2.0) * 4.2 + Math.pow(Math.max(0, 0.35 - u), 2.0) * 2.4;
          const keelY = -1.65 + Math.pow(Math.max(0, u - 0.72), 1.8) * 3.2;
          for (let j = 0; j <= radSegs; j++) {
            const v = j / radSegs; // 0 = port gunwale -> 0.5 = keel -> 1 = stbd gunwale
            const ang = (v - 0.5) * Math.PI; // -pi/2 .. +pi/2
            const flare = 1.0 + 0.14 * Math.pow(Math.abs(Math.sin(ang)), 1.6);
            const x = Math.sin(ang) * beam * flare;
            const yT = 1.0 - Math.cos(ang); // 0 at keel, 1 at gunwale
            const y = keelY + (sheerY - keelY) * Math.pow(yT, 0.88);
            positions.push(x, y, z);
            uvs.push(u * 4.0, v * 2.0);
          }
        }
        const stride = radSegs + 1;
        for (let i = 0; i < lenSegs; i++) {
          for (let j = 0; j < radSegs; j++) {
            const a = i * stride + j;
            const b = (i + 1) * stride + j;
            const c = (i + 1) * stride + (j + 1);
            const d = i * stride + (j + 1);
            indices.push(a, d, b, b, d, c);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      }

      // Smoothly curved quad/gaff sail builder with graceful wind belly (ZERO jagged triangles!)
      function buildCurvedSailGeo(p00, p10, p11, p01, belly = 1.35, segU = 14, segV = 14) {
        const positions = [];
        const uvs = [];
        const indices = [];
        for (let iv = 0; iv <= segV; iv++) {
          const v = iv / segV;
          for (let iu = 0; iu <= segU; iu++) {
            const u = iu / segU;
            // Bilinear corner interpolation + smooth windward pillow curvature along +X
            const bx0 = p00[0] + (p10[0] - p00[0]) * u;
            const by0 = p00[1] + (p10[1] - p00[1]) * u;
            const bz0 = p00[2] + (p10[2] - p00[2]) * u;
            const bx1 = p01[0] + (p11[0] - p01[0]) * u;
            const by1 = p01[1] + (p11[1] - p01[1]) * u;
            const bz1 = p01[2] + (p11[2] - p01[2]) * u;
            let x = bx0 + (bx1 - bx0) * v;
            let y = by0 + (by1 - by0) * v;
            let z = bz0 + (bz1 - bz0) * v;
            const windCurve = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
            const catenaryDroop = -Math.sin(u * Math.PI) * 0.22 * (1.0 - v);
            x += windCurve * belly;
            y += catenaryDroop;
            positions.push(x, y, z);
            uvs.push(u, v);
          }
        }
        const stride = segU + 1;
        for (let iv = 0; iv < segV; iv++) {
          for (let iu = 0; iu < segU; iu++) {
            const a = iv * stride + iu;
            const b = a + 1;
            const c = a + stride + 1;
            const d = a + stride;
            indices.push(a, b, c, a, c, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      }

      pirateSkyGalleon = new THREE.Group();
      pirateSkyGalleon.name = 'pirate-broadcast-moored-schooner';
      pirateSkyGalleon.position.set(GALLEON_ANCHOR.x, GALLEON_ANCHOR.y, GALLEON_ANCHOR.z);
      pirateSkyGalleon.rotation.y = GALLEON_ANCHOR.baseYaw;

      const hullMesh = new THREE.Mesh(buildSchoonerHullGeo(), hullMat);
      pirateSkyGalleon.add(hullMesh);

      // Flush dark wet timber deck, low coastal deckhouse & stern transom cap
      const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 22.8), hullMat);
      deckMesh.position.set(0, 3.25, -0.4);
      const cabinHouse = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.55, 6.4), hullMat);
      cabinHouse.position.set(0, 4.10, -5.8);
      const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.22, 6.8), sparMat);
      cabinRoof.position.set(0, 4.94, -5.8);
      pirateSkyGalleon.add(deckMesh, cabinHouse, cabinRoof);

      // 3 tiny round brass cabin portholes per side (subtle warm amber glints, ZERO blocky glowing window wall!)
      for (const side of [-1, 1]) {
        for (const pz of [-4.0, -5.8, -7.6]) {
          const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 16), schoonerBrassMat);
          bezel.rotation.y = Math.PI / 2;
          bezel.position.set(side * 1.72, 4.18, pz);
          const glass = new THREE.Mesh(new THREE.CircleGeometry(0.21, 12), portholeWarmMat);
          glass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          glass.position.set(side * 1.73, 4.18, pz);
          pirateSkyGalleon.add(bezel, glass);
        }
      }

      // Twin gently raked coastal schooner masts + jib bowsprit + booms & gaffs
      const foreMast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 21.5, 10), sparMat);
      foreMast.position.set(0, 13.6, 4.6);
      foreMast.rotation.x = -0.05;
      const mainMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 25.0, 10), sparMat);
      mainMast.position.set(0, 15.2, -3.4);
      mainMast.rotation.x = -0.06;
      const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 9.8, 8), sparMat);
      bowsprit.position.set(0, 5.4, 16.4);
      bowsprit.rotation.x = Math.PI * 0.41;

      const foreBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 8.2, 8), sparMat);
      foreBoom.rotation.x = Math.PI / 2;
      foreBoom.position.set(0.3, 6.2, 0.5);
      const foreGaff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.6, 8), sparMat);
      foreGaff.rotation.x = Math.PI * 0.38;
      foreGaff.position.set(0.2, 16.8, 1.4);

      const mainBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 10.6, 8), sparMat);
      mainBoom.rotation.x = Math.PI / 2;
      mainBoom.position.set(0.35, 6.5, -8.8);
      const mainGaff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8.2, 8), sparMat);
      mainGaff.rotation.x = Math.PI * 0.37;
      mainGaff.position.set(0.25, 19.2, -7.2);
      pirateSkyGalleon.add(foreMast, mainMast, bowsprit, foreBoom, foreGaff, mainBoom, mainGaff);

      // Smoothly billowing gaff mainsail, foresail, and dual staysail/jib sails!
      const mainSail = new THREE.Mesh(
        buildCurvedSailGeo([0.1, 6.6, -3.7], [0.4, 6.5, -13.6], [0.3, 20.6, -10.4], [0.05, 17.8, -4.1], 1.45),
        sailMat
      );
      const foreSail = new THREE.Mesh(
        buildCurvedSailGeo([0.1, 6.3, 4.3], [0.35, 6.2, -3.2], [0.25, 18.0, -1.5], [0.05, 15.6, 4.0], 1.18),
        sailMat
      );
      const jibOuter = new THREE.Mesh(
        buildCurvedSailGeo([0.0, 6.8, 20.2], [0.2, 6.2, 12.2], [0.1, 12.5, 9.0], [0.0, 21.8, 4.0], 0.92),
        sailMat
      );
      const jibInner = new THREE.Mesh(
        buildCurvedSailGeo([0.0, 6.1, 13.8], [0.18, 5.8, 5.5], [0.12, 13.2, 4.6], [0.0, 17.4, 4.1], 0.76),
        sailMat
      );
      pirateSkyGalleon.add(mainSail, foreSail, jibOuter, jibInner);

      // Taut standing rigging stays & shrouds connecting masts, bowsprit, and chainplates
      const stays = [
        [[0, 23.6, 4.1], [0, 6.8, 20.4]],
        [[0, 27.2, -4.2], [0, 23.2, 4.1]],
        [[0, 27.2, -4.2], [0, 5.2, -13.2]],
        [[0, 21.8, 4.2], [-3.2, 3.6, 4.2]],
        [[0, 21.8, 4.2], [3.2, 3.6, 4.2]],
        [[0, 25.0, -4.0], [-3.3, 3.6, -3.8]],
        [[0, 25.0, -4.0], [3.3, 3.6, -3.8]],
      ];
      for (const [pA, pB] of stays) {
        const vA = new THREE.Vector3(...pA);
        const vB = new THREE.Vector3(...pB);
        const d = vB.clone().sub(vA);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, d.length(), 4), riggingMat);
        rope.position.copy(vA).add(vB).multiplyScalar(0.5);
        rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        pirateSkyGalleon.add(rope);
      }

      // Glowing brass masthead riding lantern + warm stern taffrail lantern
      const mastLanternFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.58, 6, 1, true), schoonerBrassMat);
      mastLanternFrame.position.set(0.32, 26.9, -3.55);
      const mastLanternGlobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe4b2, emissive: 0xff9830, emissiveIntensity: 3.6, roughness: 0.14 })
      );
      mastLanternGlobe.position.set(0.32, 26.9, -3.55);
      const sternLanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6), schoonerBrassMat);
      sternLanternPost.position.set(0, 4.75, -13.1);
      const sternLanternGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lanternGlassMat);
      sternLanternGlobe.position.set(0, 5.58, -13.1);
      pirateSkyGalleon.add(mastLanternFrame, mastLanternGlobe, sternLanternPost, sternLanternGlobe);

      if (typeof THREE.PointLight === 'function') {
        const sternWarmLight = new THREE.PointLight(0xff9636, 14, 34, 1.5);
        sternWarmLight.position.set(0, 6.2, -12.6);
        const mastWarmLight = new THREE.PointLight(0xffb458, 12, 32, 1.5);
        mastWarmLight.position.set(0, 27.2, -4.0);
        pirateSkyGalleon.add(sternWarmLight, mastWarmLight);
      }
      group.add(pirateSkyGalleon);
    }

    // Rotating Yagi directional antenna cross-arms near the summit
    mastAntennaArray = new THREE.Group();
    mastAntennaArray.position.y = H - 10;
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(11, 0.22, 0.22), yellowNeonMat);
      arm.rotation.y = (i * Math.PI) / 4;
      arm.position.y = (i % 2) * 2.4;
      mastAntennaArray.add(arm);
    }
    mastGroup.add(mastAntennaArray);

    // Apex glowing Pirate Radio Beacon Orb
    mastBeaconOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    mastBeaconOrb.position.y = H;
    mastGroup.add(mastBeaconOrb);

    // 6 Delicate Gossamer Radio-Wave Pulse Rings rising subtly from the North Relay Mast
    const ringColors = [0x00f0ff, 0xf4be58, 0xff2e88, 0x00f0ff, 0xf4be58, 0x00f0ff];
    for (let i = 0; i < 6; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: ringColors[i],
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 8, 48), rMat);
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.y = H;
      rMesh.userData.skipWireframe = true;
      mastGroup.add(rMesh);
      mastWaveRings.push({ mesh: rMesh, mat: rMat, phaseOffset: i / 6 });
    }

    // Restrained Atmospheric Volumetric Searchlights on North Relay Mast (silky backdrop, never overpowering the Coastal Lighthouse!)
    createVolumetricBeam({
      parent: mastGroup,
      x: 3.4,
      y: MAST_HUB.deckY + 0.8,
      z: 3.4,
      length: 480,
      bottomR: 1.8,
      topR: 28.0,
      colorHex: 0x00e5ff,
      intensity: 0.11,
      phase: 0.4,
      yawSpeed: 0.20,
      yawBase: -0.35,
      tiltBase: 0.72,
      tiltAmp: 0.14,
      tiltSpeed: 0.30,
    });
    createVolumetricBeam({
      parent: mastGroup,
      x: -3.4,
      y: MAST_HUB.deckY + 0.8,
      z: -3.4,
      length: 460,
      bottomR: 1.8,
      topR: 26.0,
      colorHex: 0xf4be58,
      intensity: 0.10,
      phase: 2.1,
      yawSpeed: -0.18,
      yawBase: 2.65,
      tiltBase: 0.78,
      tiltAmp: 0.14,
      tiltSpeed: 0.28,
    });
    createVolumetricBeam({
      parent: mastGroup,
      y: H * 0.56,
      length: 440,
      bottomR: 1.6,
      topR: 24.0,
      colorHex: 0xff2e88,
      intensity: 0.08,
      phase: 3.8,
      yawSpeed: 0.16,
      yawBase: 0.85,
      tiltBase: 0.86,
      tiltAmp: 0.12,
      tiltSpeed: 0.24,
    });
    createVolumetricBeam({
      parent: mastGroup,
      y: H - 1.5,
      length: 480,
      bottomR: 1.9,
      topR: 28.0,
      colorHex: 0x00f0ff,
      intensity: 0.11,
      phase: 0.0,
      yawSpeed: 0.22,
      yawBase: 0.35,
      tiltBase: 0.68,
      tiltAmp: 0.16,
      tiltSpeed: 0.32,
    });
  }

  // ------------------------------------------------------------------
  // 6. 24 Grindable Neon Rails (CatmullRomCurve3) + Support Posts
  // ------------------------------------------------------------------
  report(0.86, 'Welding 24 HDR neon grind rails & 18 kicker ramps…');
  const railsGroup = new THREE.Group();
  railsGroup.name = 'grind-rails';
  group.add(railsGroup);

  const railCyanMat = new THREE.MeshStandardMaterial({
    color: 0x80f8ff,
    emissive: 0x00f0ff,
    emissiveIntensity: 1.55,
    roughness: 0.15,
    metalness: 0.2,
  });
  const railYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3a8,
    emissive: 0xffe042,
    emissiveIntensity: 1.48,
    roughness: 0.15,
    metalness: 0.2,
  });
  const railPostMat = new THREE.MeshStandardMaterial({
    color: 0x3b315e,
    emissive: 0x0e0820,
    map: metalAlbedo,
    normalMap: metalNormal,
    roughnessMap: metalRough,
    roughness: 0.38,
    metalness: 0.84,
    envMapIntensity: 1.55,
  });

  const rails = [];
  const railById = new Map();
  const postInstances = [];

  for (let rIdx = 0; rIdx < RAIL_DEFS.length; rIdx++) {
    const def = RAIL_DEFS[rIdx];

    // Resample to 15 smooth control points & enforce vertical clearance over any intermediate building roof
    const densePts = [];
    const SAMPLES_CTRL = 14;
    for (let k = 0; k <= SAMPLES_CTRL; k++) {
      const u = k / SAMPLES_CTRL;
      const [px, py, pz] = evalCatmullRomPoint(def.points, u);
      let safeY = py;
      if (!def.rooftop && k > 0 && k < SAMPLES_CTRL) {
        const bh = getMaxBuildingHeightNear(px, pz, 2.8);
        if (bh > 0 && safeY < bh + 1.5) safeY = bh + 1.65;
      }
      densePts.push([px, safeY, pz]);
    }
    // 1-pass upward-only smoothing so lifted arches transition silkily
    for (let k = 1; k < SAMPLES_CTRL; k++) {
      const avgNeighborY = 0.5 * (densePts[k - 1][1] + densePts[k + 1][1]);
      if (avgNeighborY > densePts[k][1] + 0.5) {
        densePts[k][1] = 0.55 * densePts[k][1] + 0.45 * avgNeighborY;
      }
    }

    const vecPts = densePts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vecPts, false, 'catmullrom', 0.5);

    // Precompute exact 128-segment arc-length lookup table (fast O(1) sampleRail & AABB-culled findNearestRail)
    const SEGMENTS = 128;
    const rawPts = new Array(SEGMENTS + 1);
    const cumLen = new Float64Array(SEGMENTS + 1);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      let pt = null;
      if (typeof curve.getPoint === 'function') {
        try {
          const cp = curve.getPoint(t);
          if (cp && Number.isFinite(cp.x) && Number.isFinite(cp.y) && Number.isFinite(cp.z)) {
            pt = [cp.x, cp.y, cp.z];
          }
        } catch (_) { /* fallback below */ }
      }
      if (!pt) pt = evalCatmullRomPoint(densePts, t);
      rawPts[i] = pt;
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
      if (pt[2] < minZ) minZ = pt[2];
      if (pt[2] > maxZ) maxZ = pt[2];
      if (i > 0) {
        const prev = rawPts[i - 1];
        cumLen[i] = cumLen[i - 1] + Math.hypot(pt[0] - prev[0], pt[1] - prev[1], pt[2] - prev[2]);
      }
    }
    const totalLength = Math.max(0.01, cumLen[SEGMENTS]);

    // Resample uniformly by arc-length u in [0, 1]
    const arcPts = new Float32Array((SEGMENTS + 1) * 3);
    const arcTans = new Float32Array((SEGMENTS + 1) * 3);
    let cursor = 0;
    for (let i = 0; i <= SEGMENTS; i++) {
      const targetS = (i / SEGMENTS) * totalLength;
      while (cursor < SEGMENTS - 1 && cumLen[cursor + 1] < targetS) cursor++;
      const s0 = cumLen[cursor], s1 = cumLen[cursor + 1];
      const alpha = s1 > s0 ? clamp((targetS - s0) / (s1 - s0), 0, 1) : 0;
      const p0 = rawPts[cursor], p1 = rawPts[cursor + 1];
      arcPts[i * 3] = p0[0] + (p1[0] - p0[0]) * alpha;
      arcPts[i * 3 + 1] = p0[1] + (p1[1] - p0[1]) * alpha;
      arcPts[i * 3 + 2] = p0[2] + (p1[2] - p0[2]) * alpha;
    }
    for (let i = 0; i <= SEGMENTS; i++) {
      const iPrev = Math.max(0, i - 1);
      const iNext = Math.min(SEGMENTS, i + 1);
      let tx = arcPts[iNext * 3] - arcPts[iPrev * 3];
      let ty = arcPts[iNext * 3 + 1] - arcPts[iPrev * 3 + 1];
      let tz = arcPts[iNext * 3 + 2] - arcPts[iPrev * 3 + 2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      arcTans[i * 3] = tx;
      arcTans[i * 3 + 1] = ty;
      arcTans[i * 3 + 2] = tz;
    }

    const evalAtU = (u) => {
      const cu = Number.isFinite(u) ? clamp(u, 0, 1) : 0;
      const f = cu * SEGMENTS;
      const idx = Math.min(SEGMENTS - 1, Math.max(0, Math.floor(f)));
      const frac = f - idx;
      const i0 = idx * 3, i1 = (idx + 1) * 3;
      const px = arcPts[i0] + (arcPts[i1] - arcPts[i0]) * frac;
      const py = arcPts[i0 + 1] + (arcPts[i1 + 1] - arcPts[i0 + 1]) * frac;
      const pz = arcPts[i0 + 2] + (arcPts[i1 + 2] - arcPts[i0 + 2]) * frac;
      let tx = arcTans[i0] + (arcTans[i1] - arcTans[i0]) * frac;
      let ty = arcTans[i0 + 1] + (arcTans[i1 + 1] - arcTans[i0 + 1]) * frac;
      let tz = arcTans[i0 + 2] + (arcTans[i1 + 2] - arcTans[i0 + 2]) * frac;
      const tl = Math.hypot(tx, ty, tz) || 1;
      return {
        point: new THREE.Vector3(px, py, pz),
        tangent: new THREE.Vector3(tx / tl, ty / tl, tz / tl),
        length: totalLength,
      };
    };

    // Ensure curve methods exist even if running under a lightweight mock THREE
    if (typeof curve.getPointAt !== 'function') curve.getPointAt = (u) => evalAtU(u).point;
    if (typeof curve.getTangentAt !== 'function') curve.getTangentAt = (u) => evalAtU(u).tangent;
    if (typeof curve.getPoint !== 'function') curve.getPoint = (t) => evalAtU(t).point;
    if (typeof curve.getTangent !== 'function') curve.getTangent = (t) => evalAtU(t).tangent;
    if (typeof curve.getLength !== 'function') curve.getLength = () => totalLength;

    const isCyan = def.color === 'cyan';
    const tubeGeo = new THREE.TubeGeometry(curve, 72, 0.23, 8, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, isCyan ? railCyanMat : railYellowMat);
    tubeMesh.userData.railId = def.id;
    // Hide ALL arcade neon grind rails during pure coastal Showcase views (restore 100% instantaneously in START BROADCAST gameplay!)
    const hideInShowcase = true;
    if (hideInShowcase) {
      tubeMesh.visible = false;
      showcaseHiddenRailMeshes.push(tubeMesh);
    }
    railsGroup.add(tubeMesh);

    // Support stanchions along the rail down to rooftop or street
    const postSpacing = 26;
    const postSteps = Math.max(2, Math.floor(totalLength / postSpacing));
    for (let s = 0; s <= postSteps; s++) {
      const u = s / postSteps;
      const sample = evalAtU(u);
      const px = sample.point.x, py = sample.point.y, pz = sample.point.z;
      const baseH = getGroundHeight(px, pz, py);
      const h = py - baseH;
      if (h > 0.35 && h < 26) {
        postInstances.push({ x: px, y: baseH + h * 0.5, z: pz, h, hideInShowcase });
      }
    }

    const railRecord = {
      id: def.id,
      name: def.name,
      color: isCyan ? '#00f0ff' : '#ffe042',
      curve,
      length: totalLength,
      minX, maxX, minY, maxY, minZ, maxZ,
      arcPts,
      arcTans,
      segments: SEGMENTS,
      evalAtU,
      mesh: tubeMesh,
    };
    rails.push(railRecord);
    railById.set(def.id, railRecord);
  }

  if (postInstances.length > 0) {
    const postGeo = new THREE.CylinderGeometry(0.11, 0.16, 1, 6);
    const buildPostsInstanced = (list, hideShowcase) => {
      if (!list.length) return;
      const postsMesh = new THREE.InstancedMesh(postGeo, railPostMat, list.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sc = new THREE.Vector3();
      list.forEach((p, idx) => {
        pv.set(p.x, p.y, p.z);
        sc.set(1, p.h, 1);
        m4.compose(pv, q, sc);
        postsMesh.setMatrixAt(idx, m4);
      });
      if (hideShowcase) {
        postsMesh.visible = false;
        showcaseHiddenRailMeshes.push(postsMesh);
      }
      railsGroup.add(postsMesh);
    };
    buildPostsInstanced(postInstances.filter((p) => !p.hideInShowcase), false);
    buildPostsInstanced(postInstances.filter((p) => p.hideInShowcase), true);
  }

  function sampleRail(railId, u) {
    let rail = railById.get(railId);
    if (!rail && typeof railId === 'number') rail = rails[railId];
    if (!rail && railId && typeof railId === 'object' && railId.id) rail = railById.get(railId.id);
    if (!rail) return null;
    return rail.evalAtU(u);
  }

  function findNearestRail(pos, maxDist = 3.2) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) return null;
    const limit = Number.isFinite(maxDist) && maxDist > 0 ? maxDist : 3.2;
    const limitSq = limit * limit;
    const px = pos.x, py = pos.y, pz = pos.z;

    let bestRail = null;
    let bestDistSq = limitSq;
    let bestU = 0;

    for (let rIdx = 0; rIdx < rails.length; rIdx++) {
      const r = rails[rIdx];
      if (
        px < r.minX - limit || px > r.maxX + limit ||
        py < r.minY - limit || py > r.maxY + limit ||
        pz < r.minZ - limit || pz > r.maxZ + limit
      ) {
        continue;
      }
      const pts = r.arcPts;
      const segs = r.segments;
      for (let i = 0; i < segs; i++) {
        const k0 = i * 3, k1 = (i + 1) * 3;
        const x0 = pts[k0], y0 = pts[k0 + 1], z0 = pts[k0 + 2];
        const ux = pts[k1] - x0, uy = pts[k1 + 1] - y0, uz = pts[k1 + 2] - z0;
        const l2 = ux * ux + uy * uy + uz * uz;
        const t = l2 > 1e-8 ? clamp(((px - x0) * ux + (py - y0) * uy + (pz - z0) * uz) / l2, 0, 1) : 0;
        const dx = px - (x0 + ux * t);
        const dy = py - (y0 + uy * t);
        const dz = pz - (z0 + uz * t);
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 <= bestDistSq) {
          bestDistSq = d2;
          bestRail = r;
          bestU = (i + t) / segs;
        }
      }
    }

    if (!bestRail) return null;
    const sampled = bestRail.evalAtU(bestU);
    return {
      railId: bestRail.id,
      curve: bestRail.curve,
      u: bestU,
      point: sampled.point,
      tangent: sampled.tangent,
      dist: Math.sqrt(bestDistSq),
    };
  }

  // ------------------------------------------------------------------
  // 7. 18 Atomic-Orange Kicker Ramps
  // ------------------------------------------------------------------
  const rampsGroup = new THREE.Group();
  rampsGroup.name = 'kicker-ramps';
  group.add(rampsGroup);

  const rampBodyMat = new THREE.MeshStandardMaterial({
    color: 0xff6b1a,
    emissive: 0xc23400,
    emissiveIntensity: 0.95,
    normalMap: brassNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: brassRough,
    roughness: 0.34,
    metalness: 0.52,
    envMapIntensity: 1.45,
    side: THREE.DoubleSide,
  });
  const rampStripMat = new THREE.MeshBasicMaterial({ color: 0xffe042, side: THREE.DoubleSide });

  // Build reusable wedge geometry (width along X, length along +Z from -L/2 low toe to +L/2 high lip)
  const RAMP_W = 7.4, RAMP_L = 10.6, RAMP_H = 2.7;
  const wedgeGeo = (() => {
    const hw = RAMP_W * 0.5, hl = RAMP_L * 0.5;
    // Curved kicker profile in 4 steps along Z
    const steps = 4;
    const p = [], idx = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const z = -hl + t * RAMP_L;
      const y = RAMP_H * Math.pow(t, 1.35);
      p.push(-hw, y, z, hw, y, z, -hw, 0, z, hw, 0, z);
      if (i > 0) {
        const b = (i - 1) * 4;
        // Deck top (+Y/+Z)
        idx.push(b, b + 4, b + 1, b + 1, b + 4, b + 5);
        // Left & right side walls
        idx.push(b + 2, b + 6, b, b, b + 6, b + 4);
        idx.push(b + 1, b + 5, b + 3, b + 3, b + 5, b + 7);
      }
    }
    // Back vertical face at z = +hl
    const last = steps * 4;
    idx.push(last + 2, last + 1, last, last + 2, last + 3, last + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();

  const ramps = [];
  let worldElapsed = 0;

  for (let i = 0; i < RAMP_DEFS.length; i++) {
    const def = RAMP_DEFS[i];
    const dl = Math.hypot(def.dirX, def.dirZ) || 1;
    const fx = def.dirX / dl, fz = def.dirZ / dl;
    const rx = fz, rz = -fx;
    const yaw = Math.atan2(fx, fz);

    const rGroup = new THREE.Group();
    rGroup.position.set(def.x, 0.05, def.z);
    rGroup.rotation.y = yaw;
    rGroup.userData.rampId = def.id;

    const body = new THREE.Mesh(wedgeGeo, rampBodyMat);
    rGroup.add(body);

    // Glowing cyber-yellow boost chevrons along the ramp deck
    for (let c = 0; c < 3; c++) {
      const t = 0.25 + c * 0.28;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(RAMP_W * 0.72, 0.08, 0.55), rampStripMat);
      strip.position.set(0, RAMP_H * Math.pow(t, 1.35) + 0.06, -RAMP_L * 0.5 + t * RAMP_L);
      strip.rotation.x = -0.26;
      rGroup.add(strip);
    }
    rampsGroup.add(rGroup);
    // Hide ALL arcade flat orange kicker ramps during pure coastal Showcase views; restore 100% instantaneously in Gameplay!
    rGroup.visible = !showcaseModeActive;
    osmShowcaseHidden.push(rGroup);

    // Launch normal tilted upward + forward along ramp lip
    const normal = new THREE.Vector3(fx * 0.34, 0.94, fz * 0.34).normalize();
    ramps.push({
      id: def.id,
      x: def.x,
      y: 0,
      z: def.z,
      fx,
      fz,
      rx,
      rz,
      halfW: RAMP_W * 0.5,
      halfL: RAMP_L * 0.5,
      height: RAMP_H,
      boostVelY: def.boostVelY,
      forwardBoost: def.forwardBoost,
      normal,
      lastTriggerElapsed: -10,
      mesh: rGroup,
    });
  }

  function checkRampTrigger(pos) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return null;
    const py = Number.isFinite(pos.y) ? pos.y : 0;

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = pos.x - r.x;
      const dz = pos.z - r.z;
      if (Math.abs(dx) > 10 && Math.abs(dz) > 10) continue;

      const localFwd = dx * r.fx + dz * r.fz;
      const localRight = dx * r.rx + dz * r.rz;

      if (
        Math.abs(localRight) <= r.halfW + 0.9 &&
        Math.abs(localFwd) <= r.halfL + 0.9 &&
        py >= -1.0 &&
        py <= r.height + 2.5
      ) {
        if (
          r.lastTriggerElapsed >= 0 &&
          worldElapsed > r.lastTriggerElapsed &&
          worldElapsed - r.lastTriggerElapsed < 0.38
        ) {
          return null;
        }
        r.lastTriggerElapsed = worldElapsed;
        return {
          id: r.id,
          boostVelY: r.boostVelY,
          forwardBoost: r.forwardBoost,
          normal: r.normal.clone(),
        };
      }
    }
    return null;
  }

  // ------------------------------------------------------------------
  // 8. 19 Delivery Zones + Crazy-Taxi Pillar + Holo Cassette + Mini-Tapes
  // ------------------------------------------------------------------
  report(0.94, 'Deploying bootleg cassette beacons & boost tapes…');
  const zones = ZONE_DEFS.map((z) => {
    const testPos = { x: z.x, y: 0, z: z.z };
    // Safety verification against spatial hash grid
    resolveHorizontalCollision(testPos, 3.5, 0);
    return {
      id: z.id,
      name: z.name,
      x: Math.round(testPos.x * 10) / 10,
      y: 0,
      z: Math.round(testPos.z * 10) / 10,
      neighborhood: z.neighborhood,
    };
  });

  const spawnPoint = { ...SPAWN_POINT };
  resolveHorizontalCollision(spawnPoint, 3.5, 0);

  // Subtle street-level pad rings at every zone so players spot drop zones around town
  const zonePadsGroup = new THREE.Group();
  zonePadsGroup.name = 'zone-pads';
  const padGeo = new THREE.TorusGeometry(6.5, 0.16, 6, 32);
  padGeo.rotateX(Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  for (const z of zones) {
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(z.x, 0.35, z.z);
    zonePadsGroup.add(pad);
  }
  group.add(zonePadsGroup);

  // Active Target Beacon: Sleek Translucent Holographic Radio-Signal Spire + Spinning Holographic Cassette
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'active-zone-beacon';
  beaconGroup.visible = false;
  group.add(beaconGroup);

  const holoSpireUniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uPrimary: { value: new THREE.Color(0x00f0ff) },
    uAccent: { value: new THREE.Color(0xffe042) },
  };
  const holoSpireMat = new THREE.ShaderMaterial({
    uniforms: holoSpireUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNView;
      varying vec3 vVDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNView = normalize(normalMatrix * normal);
        vVDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uBeat;
      uniform vec3 uPrimary;
      uniform vec3 uAccent;
      varying vec2 vUv;
      varying vec3 vNView;
      varying vec3 vVDir;
      void main() {
        float ndv = abs(dot(normalize(vNView), normalize(vVDir)));
        float edgeGlow = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.35) * 0.72 + pow(ndv, 1.6) * 0.35;
        float heightFade = smoothstep(0.0, 0.05, vUv.y) * pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.85);
        float scan = 0.55 + 0.45 * sin(vUv.y * 92.0 - uTime * 6.5);
        float pulseRing = smoothstep(0.82, 0.99, sin(vUv.y * 18.0 - uTime * 3.4));
        vec3 col = mix(uPrimary, uAccent, pulseRing * 0.65 + vUv.y * 0.35);
        float alpha = clamp(edgeGlow * heightFade * (scan * 0.34 + pulseRing * 0.42) * (0.85 + 0.35 * uBeat), 0.0, 0.72);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col * 1.35, alpha);
      }
    `,
  });

  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cassetteShellMat = new THREE.MeshStandardMaterial({
    color: 0x00f0ff,
    emissive: 0x00f0ff,
    emissiveIntensity: 1.75,
    roughness: 0.2,
    metalness: 0.45,
    transparent: true,
    opacity: 0.88,
  });
  const cassetteAccentMat = new THREE.MeshBasicMaterial({ color: 0xffe042 });

  // Slender translucent tapered holographic frequency spire (zero bulky solid cylinder!)
  const outerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 2.85, 86, 24, 1, true), holoSpireMat);
  outerBeam.position.y = 43.0;
  outerBeam.userData.skipWireframe = true;

  const spireHaloRings = [];
  for (let ri = 0; ri < 3; ri++) {
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(3.2 - ri * 0.65, 0.075, 8, 36), beaconRingMat);
    hRing.rotation.x = Math.PI / 2;
    hRing.position.y = 11.5 + ri * 5.2;
    hRing.userData.skipWireframe = true;
    beaconGroup.add(hRing);
    spireHaloRings.push(hRing);
  }

  const groundOuterRing = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.20, 8, 48), beaconRingMat);
  groundOuterRing.rotation.x = Math.PI / 2;
  groundOuterRing.position.y = 0.42;
  groundOuterRing.userData.skipWireframe = true;
  const groundPulseRing = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.14, 8, 48), cassetteAccentMat);
  groundPulseRing.rotation.x = Math.PI / 2;
  groundPulseRing.position.y = 0.50;
  groundPulseRing.userData.skipWireframe = true;
  beaconGroup.add(outerBeam, groundOuterRing, groundPulseRing);

  // Refined Spinning 3D Holographic Bootleg Cassette
  const holoCassette = new THREE.Group();
  holoCassette.position.y = 5.4;
  const shellMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 0.52), cassetteShellMat);
  const labelStrip = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.96, 0.56), cassetteAccentMat);
  labelStrip.position.y = 0.54;
  const bottomRidge = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.52, 0.62), cassetteAccentMat);
  bottomRidge.position.y = -1.10;
  const reelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.62, 12);
  reelGeo.rotateX(Math.PI / 2);
  const leftReel = new THREE.Mesh(reelGeo, cassetteAccentMat);
  leftReel.position.set(-0.96, -0.10, 0);
  const rightReel = new THREE.Mesh(reelGeo, cassetteAccentMat);
  rightReel.position.set(0.96, -0.10, 0);
  const wireCage = new THREE.Mesh(
    new THREE.BoxGeometry(4.65, 3.05, 0.68),
    new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.40 })
  );
  holoCassette.add(shellMesh, labelStrip, bottomRidge, leftReel, rightReel, wireCage);
  beaconGroup.add(holoCassette);

  let activeZoneState = { zoneId: null, kind: null };

  function syncBeaconVisibility() {
    beaconGroup.visible = Boolean(!showcaseModeActive && activeZoneState.zoneId && activeZoneState.kind);
  }

  let miniTapeMesh = null;

  function syncShowcaseStaging() {
    syncBeaconVisibility();
    showcaseOnlyGroup.visible = showcaseModeActive;
    coastalWaterUniforms.uEndlessBay.value = showcaseModeActive ? 1.0 : 0.0;
    if (bldgTrimMesh) {
      bldgTrimMesh.visible = !showcaseModeActive;
    }
    for (let i = 0; i < osmShowcaseHidden.length; i++) {
      osmShowcaseHidden[i].visible = !showcaseModeActive;
    }
    if (miniTapeMesh) {
      miniTapeMesh.visible = !showcaseModeActive;
    }
    for (let i = 0; i < showcaseHiddenRailMeshes.length; i++) {
      showcaseHiddenRailMeshes[i].visible = !showcaseModeActive;
    }
    // Keep distant North Mast crisscrossing searchlights & wave rings off during moody coastal Lighthouse Showcase;
    // ignite all searchlights & rings dynamically when Hoverboard Gameplay begins!
    for (let i = 0; i < volumetricBeams.length; i++) {
      volumetricBeams[i].pivot.visible = !showcaseModeActive;
    }
    for (let i = 0; i < mastWaveRings.length; i++) {
      mastWaveRings[i].mesh.visible = !showcaseModeActive;
    }
  }

  function setShowcaseMode(isShowcase) {
    showcaseModeActive = Boolean(isShowcase);
    syncShowcaseStaging();
  }

  function setActiveZone(zoneId, kind = 'pickup') {
    if (!zoneId || !kind) {
      activeZoneState = { zoneId: null, kind: null };
      syncBeaconVisibility();
      return;
    }
    const target = zones.find((z) => z.id === zoneId);
    if (!target) {
      activeZoneState = { zoneId: null, kind: null };
      syncBeaconVisibility();
      return;
    }
    activeZoneState = { zoneId: target.id, kind };
    beaconGroup.position.set(target.x, target.y, target.z);
    syncBeaconVisibility();

    const isDropoff = kind === 'dropoff';
    const primaryHex = isDropoff ? 0xff6b1a : 0x00f0ff;
    const accentHex = isDropoff ? 0xff2a85 : 0xffe042;
    holoSpireUniforms.uPrimary.value.setHex(primaryHex);
    holoSpireUniforms.uAccent.value.setHex(accentHex);
    beaconRingMat.color.setHex(primaryHex);
    cassetteShellMat.color.setHex(primaryHex);
    cassetteShellMat.emissive.setHex(primaryHex);
    cassetteAccentMat.color.setHex(accentHex);
  }

  // Collectible Signal Boost Mini-Tapes along all 24 grind rails + Castro Plaza lead-in
  const boostPickups = [];
  for (let rIdx = 0; rIdx < rails.length; rIdx++) {
    const r = rails[rIdx];
    const uList = [0.2, 0.4, 0.6, 0.8];
    for (let k = 0; k < uList.length; k++) {
      const s = r.evalAtU(uList[k]);
      boostPickups.push({
        id: `tape-${r.id}-${k}`,
        x: s.point.x,
        baseY: s.point.y + 0.95,
        z: s.point.z,
        collected: false,
        collectedAt: -100,
        phase: (rIdx * 0.7 + k * 0.45) % (Math.PI * 2),
      });
    }
  }
  // Extra street lead-in mini-tapes right ahead of spawnPoint so immediate street carving grabs tapes too
  for (let i = 0; i < 6; i++) {
    boostPickups.push({
      id: `tape-spawn-lead-${i}`,
      x: SPAWN_POINT.x + Math.sin(i * 0.5) * 1.6,
      baseY: 1.35,
      z: SPAWN_POINT.z - 22 - i * 16,
      collected: false,
      collectedAt: -100,
      phase: i * 0.6,
    });
  }

  const miniTapeGeo = new THREE.BoxGeometry(1.15, 0.75, 0.24);
  const miniTapeMat = new THREE.MeshStandardMaterial({
    color: 0xffe042,
    emissive: 0xff9d00,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.3,
  });
  miniTapeMesh = new THREE.InstancedMesh(miniTapeGeo, miniTapeMat, boostPickups.length);
  miniTapeMesh.frustumCulled = false;
  group.add(miniTapeMesh);
  // Apply initial Showcase staging cleanly after miniTapeMesh & all OSM city groups are built!
  syncShowcaseStaging();

  const tmpMat4 = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const zeroScale = new THREE.Vector3(0, 0, 0);
  const yAxis = new THREE.Vector3(0, 1, 0);

  function syncMiniTapes(elapsed = 0) {
    for (let i = 0; i < boostPickups.length; i++) {
      const p = boostPickups[i];
      if (p.collected) {
        tmpPos.set(p.x, -100, p.z);
        tmpMat4.compose(tmpPos, tmpQuat, zeroScale);
      } else {
        const bob = Math.sin(elapsed * 3.4 + p.phase) * 0.24;
        tmpPos.set(p.x, p.baseY + bob, p.z);
        tmpQuat.setFromAxisAngle(yAxis, elapsed * 2.6 + p.phase);
        tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
      }
      miniTapeMesh.setMatrixAt(i, tmpMat4);
    }
    if (miniTapeMesh.instanceMatrix) miniTapeMesh.instanceMatrix.needsUpdate = true;
  }
  syncMiniTapes(0);

  function collectBoostPickups(pos, radius = 2.5) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return 0;
    const py = Number.isFinite(pos.y) ? pos.y : 0;
    const r = (Number.isFinite(radius) && radius > 0 ? radius : 2.5) + 0.9;
    const rSq = r * r;
    let count = 0;

    for (let i = 0; i < boostPickups.length; i++) {
      const p = boostPickups[i];
      if (p.collected) continue;
      const dx = pos.x - p.x;
      const dy = (py + 0.9) - p.baseY;
      const dz = pos.z - p.z;
      if (dx * dx + dy * dy * 0.55 + dz * dz <= rSq) {
        p.collected = true;
        p.collectedAt = worldElapsed;
        count++;
      }
    }
    if (count > 0) syncMiniTapes(worldElapsed);
    return count;
  }

  function resetPickups() {
    for (let i = 0; i < boostPickups.length; i++) {
      boostPickups[i].collected = false;
      boostPickups[i].collectedAt = -100;
    }
    syncMiniTapes(worldElapsed);
  }

  function triggerLightning(strength = 1.0) {
    lightningFlash = Math.max(lightningFlash, clamp(strength, 0.2, 1.25));
  }

  // ------------------------------------------------------------------
  // 9. Per-Frame Beat-Reactive World Update
  // ------------------------------------------------------------------
  function update({ dt = 0.016, elapsed = 0, beatPhase = 0, comboTier = 0, playerPos = null } = {}) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0.0, 0.1) : 0.016;
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : worldElapsed + safeDt;
    worldElapsed = safeElapsed;

    const phase = Number.isFinite(beatPhase) ? ((beatPhase % 1) + 1) % 1 : 0;
    const beatPulse = Math.pow(1 - phase, 2.4);
    const tier = clamp(Number.isFinite(comboTier) ? comboTier : 0, 0, 3);

    // Subtle atmospheric lightning decay (also user-triggerable via [L])
    if (safeElapsed > nextAutoLightningSec) {
      nextAutoLightningSec = safeElapsed + 18.0 + (Math.sin(safeElapsed * 1.7) * 0.5 + 0.5) * 14.0;
      lightningFlash = Math.max(lightningFlash, 0.55);
    }
    lightningFlash *= Math.exp(-5.4 * safeDt);
    if (lightningFlash < 0.002) lightningFlash = 0.0;
    lightningDirLight.intensity = lightningFlash * 2.4;

    // Keep sky dome centered around rider so horizon never shifts
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      skyDome.position.set(playerPos.x, 0, playerPos.z);
      asphaltUniforms.uPlayerPos.value.set(playerPos.x, Number.isFinite(playerPos.y) ? playerPos.y : 0, playerPos.z);
    }

    // Rotate Coastal Lighthouse Brass Fresnel Lantern Beams & Blender Beacon_Rotor in perfect lockstep!
    const lhBeamYaw = 0.62 + safeElapsed * 0.42;
    if (lighthouseFresnelRig) {
      lighthouseFresnelRig.rotation.y = lhBeamYaw;
    }
    if (glbBeaconRotor) {
      glbBeaconRotor.rotation.y = lhBeamYaw;
    }
    if (lighthouseSpireAntennas) {
      lighthouseSpireAntennas.rotation.y = -safeElapsed * 0.35;
    }
    if (lighthouseLanternLight) {
      lighthouseLanternLight.intensity = 38 + beatPulse * 10 + lightningFlash * 14;
    }

    // Animate 2700K Vacuum-Tube Filaments, CRT Oscilloscopes & Spinning Reel-to-Reel Spools!
    crtGreenUniforms.uTime.value = safeElapsed;
    crtGreenUniforms.uBeat.value = beatPulse;
    crtAmberUniforms.uTime.value = safeElapsed;
    crtAmberUniforms.uBeat.value = beatPulse;
    for (let i = 0; i < cabinTapeReels.length; i++) {
      cabinTapeReels[i].rotation.z = -safeElapsed * 2.25;
    }
    for (let i = 0; i < cabinTubeFilaments.length; i++) {
      const f = cabinTubeFilaments[i];
      f.mat.emissiveIntensity = 1.35 + Math.sin(safeElapsed * 6.0 + f.phase) * 0.16 + beatPulse * 0.25;
    }
    if (cabinWarmLight) {
      cabinWarmLight.intensity = 16 + Math.sin(safeElapsed * 3.8) * 1.2 + beatPulse * 2.0;
    }
    if (navBeaconMats.port && navBeaconMats.starboard) {
      const navPulse = 0.55 + 0.45 * Math.sin(safeElapsed * 2.6);
      navBeaconMats.port.emissiveIntensity = 2.4 + navPulse * 2.0;
      navBeaconMats.starboard.emissiveIntensity = 2.4 + (1.0 - navPulse) * 2.0;
    }

    // Update Coastal Cove Water, Aurora, Fog & Bokeh Rain/Mist Motes
    coastalWaterUniforms.uTime.value = safeElapsed;
    coastalWaterUniforms.uBeat.value = beatPulse;
    coastalWaterUniforms.uBeamYaw.value = lhBeamYaw;
    coastalWaterUniforms.uLightning.value = lightningFlash;
    auroraUniforms.uTime.value = safeElapsed;
    auroraUniforms.uBeat.value = beatPulse;
    auroraUniforms.uCombo.value = tier / 3;
    coastalFogUniforms.uTime.value = safeElapsed;
    coastalFogUniforms.uBeamYaw.value = lhBeamYaw;
    coastalFogUniforms.uLightning.value = lightningFlash;

    if (bokehRainPoints && bokehRainBasePos) {
      const posArr = bokehRainPoints.geometry.attributes.position.array;
      const count = posArr.length / 3;
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const bx = bokehRainBasePos[idx];
        const by = bokehRainBasePos[idx + 1];
        const bz = bokehRainBasePos[idx + 2];
        posArr[idx] = bx + Math.sin(safeElapsed * 0.45 + i * 0.37) * 1.6;
        posArr[idx + 1] = 1.0 + ((by - safeElapsed * (0.55 + (i % 5) * 0.12)) % 35.0 + 35.0) % 35.0;
        posArr[idx + 2] = bz + Math.cos(safeElapsed * 0.38 + i * 0.53) * 1.6;
      }
      bokehRainPoints.geometry.attributes.position.needsUpdate = true;
    }

    skyUniforms.uTime.value = safeElapsed;
    skyUniforms.uLightning.value = lightningFlash;
    buildingUniforms.uTime.value = safeElapsed;
    buildingUniforms.uBeat.value = beatPulse;
    buildingUniforms.uCombo.value = tier / 3;
    asphaltUniforms.uTime.value = safeElapsed;
    asphaltUniforms.uBeat.value = beatPulse;
    asphaltUniforms.uCombo.value = tier / 3;
    asphaltUniforms.uBeamYaw.value = lhBeamYaw;
    asphaltUniforms.uLightning.value = lightningFlash;
    beamSharedUniforms.uTime.value = safeElapsed;
    beamSharedUniforms.uBeat.value = beatPulse;
    beamSharedUniforms.uCombo.value = tier / 3;
    if (waterUniforms) waterUniforms.uTime.value = safeElapsed;

    // Sweep volumetric pirate-radio broadcast beams smoothly across twilight sky
    for (let i = 0; i < volumetricBeams.length; i++) {
      const b = volumetricBeams[i];
      b.pivot.rotation.y = b.yawBase + safeElapsed * b.yawSpeed;
      b.pivot.rotation.z = b.tiltBase + Math.sin(safeElapsed * b.tiltSpeed + b.phase) * b.tiltAmp;
    }

    // Pulse neon grind rails with combo tier & beat
    const railBoost = 1.45 + tier * 0.18 + beatPulse * (0.20 + tier * 0.10);
    railCyanMat.emissiveIntensity = railBoost;
    railYellowMat.emissiveIntensity = railBoost * 0.96;

    // Pirate Radio Broadcast Mast wave rings, summit strobe & buoyant moored Pirate Galleon bobbing gently on bay swells!
    if (mastAntennaArray) mastAntennaArray.rotation.y = safeElapsed * 0.55;
    if (pirateSkyGalleon) {
      pirateSkyGalleon.position.y = GALLEON_ANCHOR.y + Math.sin(safeElapsed * 1.15) * 0.24;
      pirateSkyGalleon.rotation.y = GALLEON_ANCHOR.baseYaw + Math.sin(safeElapsed * 0.25) * 0.03;
      pirateSkyGalleon.rotation.z = Math.sin(safeElapsed * 0.92) * 0.026;
      pirateSkyGalleon.rotation.x = Math.cos(safeElapsed * 0.78) * 0.018;
    }
    if (mastBeaconOrb) {
      const orbScale = 1.0 + beatPulse * (0.38 + tier * 0.14);
      mastBeaconOrb.scale.set(orbScale, orbScale, orbScale);
    }
    for (let i = 0; i < mastWaveRings.length; i++) {
      const rw = mastWaveRings[i];
      const prog = (safeElapsed * 0.34 + rw.phaseOffset + phase * 0.06) % 1;
      const radius = 3.5 + prog * (42 + tier * 10);
      rw.mesh.scale.set(radius, radius, Math.max(1, radius * 0.28));
      rw.mesh.position.y = MAST_HUB.height - 6 + prog * 28;
      rw.mat.opacity = (1 - prog) * (0.20 + tier * 0.05 + beatPulse * 0.07);
    }

    // Active Crazy-Taxi Delivery Beacon animation (sleek translucent holographic spire!)
    if (beaconGroup.visible && activeZoneState.zoneId) {
      holoSpireUniforms.uTime.value = safeElapsed;
      holoSpireUniforms.uBeat.value = beatPulse;
      holoCassette.rotation.y = safeElapsed * 2.1;
      holoCassette.rotation.z = Math.sin(safeElapsed * 1.7) * 0.12;
      holoCassette.position.y = 5.4 + Math.sin(safeElapsed * 3.1) * 0.55 + beatPulse * 0.30;
      leftReel.rotation.z = -safeElapsed * 5.0;
      rightReel.rotation.z = -safeElapsed * 5.0;
      for (let ri = 0; ri < spireHaloRings.length; ri++) {
        const s = 0.88 + 0.16 * Math.sin(safeElapsed * 2.8 + ri * 1.4);
        spireHaloRings[ri].scale.set(s, s, 1);
      }

      const ringScale = 0.35 + phase * 0.72;
      groundPulseRing.scale.set(ringScale, ringScale, 1);
    }

    // Auto-respawn collected mini-tapes after 30s so long runs keep flowing
    for (let i = 0; i < boostPickups.length; i++) {
      const p = boostPickups[i];
      if (p.collected && safeElapsed - p.collectedAt > 30) {
        p.collected = false;
      }
    }
    syncMiniTapes(safeElapsed);
  }

  report(1.0, '107.7 FM Broadcast Ready!');

  return {
    group,
    spawnPoint,
    lighthouseCove: LIGHTHOUSE_COVE,
    zones,
    rails,
    ramps,
    boostPickups,
    setActiveZone,
    setShowcaseMode,
    triggerLightning,
    swapHeroLighthouseGLB,
    getGroundHeight,
    resolveHorizontalCollision,
    findNearestRail,
    sampleRail,
    checkRampTrigger,
    collectBoostPickups,
    resetPickups,
    update,
  };
}
