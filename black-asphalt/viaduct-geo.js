// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — Coastal Highway Spline & Viaduct Track Geometry
// Closed-loop 20m-wide elevated California US 1 coastal viaduct deck overlooking the Pacific Ocean,
// with exact arc-length parameterization, tangent/normal projection, soft barrier bounds, and 10 checkpoint gates.

import * as THREE from 'three';

export const ROAD_HALF_WIDTH = 10.2;   // 20.4m wide 4-lane coastal US 1 viaduct deck
export const PARAPET_HEIGHT = 0.92;    // Low sculptural concrete parapet keeping sunset ocean 100% open!
export const OCEAN_Y = -14.0;          // Sparkling Sunset Pacific Ocean 14m below the viaduct deck
export const TRACK_SAMPLES = 300;

// 8 sweeping coastal highway & LA viaduct control points (clockwise loop, West/NW faces open Pacific Ocean)
const CONTROL_POINTS = [
  new THREE.Vector3(-56, 0,  64), // South Coastal Entry
  new THREE.Vector3(-68, 0,  -4), // US 1 Pacific Cliff Straight (sunset blazing left-ahead!)
  new THREE.Vector3(-48, 0, -78), // Bixby Viaduct Ocean Sweeper
  new THREE.Vector3( 12, 0, -114), // North Headland Overlook
  new THREE.Vector3( 72, 0, -72), // LA Concrete Viaduct Arches North
  new THREE.Vector3( 66, 0,   4), // Arroyo Canyon Straight
  new THREE.Vector3( 52, 0,  72), // South Viaduct Sweeper
  new THREE.Vector3( -4, 0,  98)  // Pacific Return Bend
];

export const GATE_NAMES = [
  'PACIFIC CLIFF STRAIGHT',
  'BIXBY OVERLOOK',
  'SUNSET HEADLAND',
  'MALIBU COVE APEX',
  'SIXTH STREET ARCHES',
  'ARROYO VIADUCT',
  'CANYON OVERPASS',
  'GOLDEN PROMENADE',
  'PALM HARBOR BEND',
  'US 1 FINISH LINE'
];

export function createCoastalTrack() {
  const curve = new THREE.CatmullRomCurve3(CONTROL_POINTS, true, 'centripetal', 0.5);
  const totalLength = curve.getLength();

  // Build dense uniform arc-length sampled frames for exact 60Hz physics + seamless mesh ribbons
  const frames = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const u = i / TRACK_SAMPLES;
    const pos = curve.getPointAt(u);
    pos.y = 0;
    const tangent = curve.getTangentAt(u);
    tangent.y = 0;
    tangent.normalize();
    // Right-hand side vector (pointing inland/east on the coastal straight where tangent ≈ (0,0,-1))
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const yaw = Math.atan2(tangent.x, tangent.z);
    frames.push({
      index: i,
      u,
      s: u * totalLength,
      pos,
      tangent,
      right,
      yaw,
      curvature: 0
    });
  }

  // Compute signed curvature at each sample (useful for smooth AI Cruise Pilot & road banking cues)
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const prev = frames[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = frames[(i + 1) % TRACK_SAMPLES];
    let dYaw = next.yaw - prev.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const ds = (2 * totalLength) / TRACK_SAMPLES;
    frames[i].curvature = dYaw / Math.max(0.001, ds);
  }

  function sampleAtS(s) {
    const wrapped = ((s % totalLength) + totalLength) % totalLength;
    const fIdx = (wrapped / totalLength) * TRACK_SAMPLES;
    const i0 = Math.floor(fIdx) % TRACK_SAMPLES;
    const i1 = (i0 + 1) % TRACK_SAMPLES;
    const t = fIdx - Math.floor(fIdx);

    const a = frames[i0];
    const b = frames[i1];
    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, t);
    const tangent = new THREE.Vector3().lerpVectors(a.tangent, b.tangent, t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const yaw = Math.atan2(tangent.x, tangent.z);
    const curvature = a.curvature + (b.curvature - a.curvature) * t;
    return { s: wrapped, u: wrapped / totalLength, pos, tangent, right, yaw, curvature };
  }

  // Fast closest-point projection onto the coastal highway spline
  function projectPoint(x, z, hintIndex = -1) {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex >= 0 && hintIndex < TRACK_SAMPLES) {
      // Local search window first (±18 samples)
      for (let off = -18; off <= 18; off++) {
        const idx = (hintIndex + off + TRACK_SAMPLES) % TRACK_SAMPLES;
        const p = frames[idx].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      // Fallback full scan if far from hint
      if (bestDistSq > 480) {
        for (let i = 0; i < TRACK_SAMPLES; i++) {
          const p = frames[i].pos;
          const dx = x - p.x;
          const dz = z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < TRACK_SAMPLES; i++) {
        const p = frames[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    // Refine smoothly between neighbor segments
    const f = frames[bestIdx];
    const fPrev = frames[(bestIdx - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const fNext = frames[(bestIdx + 1) % TRACK_SAMPLES];
    const dx = x - f.pos.x;
    const dz = z - f.pos.z;
    const along = dx * f.tangent.x + dz * f.tangent.z;
    const segLen = totalLength / TRACK_SAMPLES;
    const refinedS = ((f.s + along) % totalLength + totalLength) % totalLength;

    const neighbor = along >= 0 ? fNext : fPrev;
    const blend = Math.min(1, Math.abs(along) / Math.max(0.01, segLen));
    const cx = f.pos.x + (neighbor.pos.x - f.pos.x) * blend;
    const cz = f.pos.z + (neighbor.pos.z - f.pos.z) * blend;
    const tx = f.tangent.x + (neighbor.tangent.x - f.tangent.x) * blend;
    const tz = f.tangent.z + (neighbor.tangent.z - f.tangent.z) * blend;
    const tLen = Math.hypot(tx, tz) || 1;
    const ntx = tx / tLen;
    const ntz = tz / tLen;
    // right = tangent x up = (-ntz, ntx)
    const rrx = -ntz;
    const rrz = ntx;

    const lateral = (x - cx) * rrx + (z - cz) * rrz;
    const yaw = Math.atan2(ntx, ntz);

    return {
      index: bestIdx,
      s: refinedS,
      u: refinedS / totalLength,
      centerX: cx,
      centerZ: cz,
      tangentX: ntx,
      tangentZ: ntz,
      rightX: rrx,
      rightZ: rrz,
      lateral,
      yaw,
      curvature: f.curvature
    };
  }

  // Build 10 Time-Attack / Drift Checkpoint Gates around the coastal viaduct loop
  const gates = [];
  const gateCount = GATE_NAMES.length;
  for (let i = 0; i < gateCount; i++) {
    // First gate sits cleanly ahead of the coastal straight start (s = 72m)
    const s = ((72 + i * (totalLength / gateCount)) % totalLength + totalLength) % totalLength;
    const sample = sampleAtS(s);
    gates.push({
      id: i,
      name: GATE_NAMES[i],
      s,
      pos: sample.pos.clone(),
      tangent: sample.tangent.clone(),
      right: sample.right.clone(),
      yaw: sample.yaw
    });
  }

  // Build planar road deck BufferGeometry at y = 0.0 (uv.x = lateral -1..+1, uv.y = distance along track in meters)
  function buildRoadDeckGeometry() {
    const segs = TRACK_SAMPLES;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const normals = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const f = frames[i % segs];
      const distS = (i / segs) * totalLength;
      const lx = f.pos.x - f.right.x * ROAD_HALF_WIDTH;
      const lz = f.pos.z - f.right.z * ROAD_HALF_WIDTH;
      const rx = f.pos.x + f.right.x * ROAD_HALF_WIDTH;
      const rz = f.pos.z + f.right.z * ROAD_HALF_WIDTH;

      const v0 = i * 2;
      const v1 = v0 + 1;

      positions[v0 * 3 + 0] = lx;
      positions[v0 * 3 + 1] = 0.0;
      positions[v0 * 3 + 2] = lz;

      positions[v1 * 3 + 0] = rx;
      positions[v1 * 3 + 1] = 0.0;
      positions[v1 * 3 + 2] = rz;

      normals[v0 * 3 + 1] = 1.0;
      normals[v1 * 3 + 1] = 1.0;

      uvs[v0 * 2 + 0] = -1.0;
      uvs[v0 * 2 + 1] = distS;
      uvs[v1 * 2 + 0] = 1.0;
      uvs[v1 * 2 + 1] = distS;

      if (i < segs) {
        const a = v0;
        const b = v1;
        const c = v0 + 2;
        const d = v1 + 2;
        // Winding (a, b, c) -> (right) x (tangent) = +Y UPWARD!
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  // Build sculpted elevated concrete viaduct fascia, sloped safety curb, low parapet rails & underside box girder!
  function buildViaductDeckStructureGeometry() {
    // 2D cross-section profiles swept smoothly along both sides of the highway (100% continuous, zero seam gaps!)
    // Profile points: [lateralOffsetFromCenter, y]
    const buildRibbonStrip = (profilePts) => {
      const segs = TRACK_SAMPLES;
      const pCount = profilePts.length;
      const positions = [];
      const uvs = [];
      const indices = [];

      // Compute perimeter arc length along profile for crisp concrete UV tiling
      const pDist = [0];
      for (let k = 1; k < pCount; k++) {
        const dl = profilePts[k][0] - profilePts[k - 1][0];
        const dy = profilePts[k][1] - profilePts[k - 1][1];
        pDist.push(pDist[k - 1] + Math.hypot(dl, dy));
      }

      for (let i = 0; i <= segs; i++) {
        const f = frames[i % segs];
        const distS = (i / segs) * totalLength;
        for (let k = 0; k < pCount; k++) {
          const [lat, y] = profilePts[k];
          positions.push(
            f.pos.x + f.right.x * lat,
            y,
            f.pos.z + f.right.z * lat
          );
          uvs.push(distS * 0.14, pDist[k] * 0.25);
        }
      }

      for (let i = 0; i < segs; i++) {
        for (let k = 0; k < pCount - 1; k++) {
          const a = i * pCount + k;
          const b = a + 1;
          const c = (i + 1) * pCount + k;
          const d = c + 1;
          // Outward CCW winding relative to track tangent
          indices.push(a, b, c);
          indices.push(b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const hw = ROAD_HALF_WIDTH;
    // Left (Ocean side) sculpted California highway parapet + cantilevered viaduct apron (outward-facing profile)
    const leftParapet = buildRibbonStrip([
      [-hw - 1.15, -2.20],
      [-hw - 1.45, -0.35],
      [-hw - 0.96,  0.94],
      [-hw - 0.42,  0.94],
      [-hw - 0.24,  0.26],
      [-hw + 0.08,  0.00]
    ]);

    // Right (Inland side) sculpted parapet + cantilevered viaduct apron (outward-facing profile)
    const rightParapet = buildRibbonStrip([
      [hw - 0.08,  0.00],
      [hw + 0.24,  0.26],
      [hw + 0.42,  0.94],
      [hw + 0.96,  0.94],
      [hw + 1.45, -0.35],
      [hw + 1.15, -2.20]
    ]);

    // Underside structural box-girder belly spanning cleanly below the highway deck (downward-facing profile)
    const underDeck = buildRibbonStrip([
      [ hw + 1.15, -2.20],
      [ hw - 1.40, -3.10],
      [-hw + 1.40, -3.10],
      [-hw - 1.15, -2.20]
    ]);

    return { leftParapet, rightParapet, underDeck };
  }

  return {
    curve,
    frames,
    totalLength,
    roadHalfWidth: ROAD_HALF_WIDTH,
    gates,
    sampleAtS,
    projectPoint,
    buildRoadDeckGeometry,
    buildViaductDeckStructureGeometry
  };
}
