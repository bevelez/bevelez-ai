// scree-cloth.js — High-Density Instanced Debris Scatterer & Offline Verlet Cloth Simulator
// Built for Next-Gen Afterlight WebGL2 architectural scenes (Three.js r170):
//   - createScreeScatterer(configs): high-density InstancedMesh fields (broken marble tiles,
//     stone rubble chunks, pebbles, plaster flakes, fallen leaves) biased toward wall bases,
//     column plinths, and rubble piles with per-instance color/scale/rotation jitter & distance culling.
//   - createSimulatedBanner(opts): offline Verlet cloth banner with gravity, wind, pin constraints,
//     and organic tattered hem tears.
//   - createDrapedCloth(opts): offline Verlet altar cloth / shroud draped over tables, plinths, or boxes.

import * as THREE from 'three';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Procedural Debris Geometry Presets
// ============================================================================
function makeBrokenMarbleTileGeo(seed = 11) {
  const rng = mulberry32(seed);
  const sides = 5 + Math.floor(rng() * 3); // 5..7 jagged fracture edges
  const shape = new THREE.Shape();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const r = 0.08 + rng() * 0.08;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, 0.004, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeRubbleChunkGeo(seed = 23) {
  const rng = mulberry32(seed);
  const geo = new THREE.IcosahedronGeometry(0.085, 1);
  const pos = geo.attributes.position;
  // Quantized spatial noise so shared vertices displace identically
  const offsets = new Map();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let disp = offsets.get(k);
    if (disp === undefined) {
      disp = 0.68 + rng() * 0.55;
      offsets.set(k, disp);
    }
    let nx = x * disp * 1.15;
    let ny = y * disp * 0.72;
    let nz = z * disp * 0.95;
    if (ny < -0.025) ny = -0.025 + (ny + 0.025) * 0.25; // natural flat resting underside
    pos.setXYZ(i, nx, ny + 0.032, nz);
  }
  const flat = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  flat.computeVertexNormals();
  return flat;
}

function makePebbleGeo(seed = 37) {
  const rng = mulberry32(seed);
  const geo = new THREE.IcosahedronGeometry(0.028, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 0.88 + 0.22 * Math.sin(x * 45 + seed) * Math.cos(z * 41 + rng() * 0.01);
    pos.setXYZ(i, x * 1.25 * n, y * 0.56 * n + 0.014, z * 0.92 * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function makePlasterFlakeGeo(seed = 51) {
  const rng = mulberry32(seed);
  const shape = new THREE.Shape();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const r = 0.035 + rng() * 0.045;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 1);
  geo.rotateX(-Math.PI * 0.5);
  // Slight natural curled lip on dry flaking plaster
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r2 = x * x + z * z;
    pos.setY(i, 0.003 + r2 * 2.2);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeFallenLeafGeo() {
  const geo = new THREE.PlaneGeometry(0.085, 0.13, 2, 3);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = (z / 0.065); // -1..1
    const taper = Math.max(0.05, 1.0 - t * t * 0.88);
    const fold = Math.abs(x) * 0.18 + (t * t) * 0.012;
    pos.setXYZ(i, x * taper, 0.004 + fold, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildPresetGeometry(kind, seed) {
  switch (kind) {
    case 'marbleTile':   return makeBrokenMarbleTileGeo(seed);
    case 'rubbleChunk':  return makeRubbleChunkGeo(seed);
    case 'pebble':       return makePebbleGeo(seed);
    case 'plasterFlake': return makePlasterFlakeGeo(seed);
    case 'leaf':         return makeFallenLeafGeo();
    default:             return makeRubbleChunkGeo(seed);
  }
}

// ============================================================================
// 1. High-Density Instanced Debris Scatterer
// ============================================================================
/**
 * Builds high-density InstancedMesh debris fields biased toward wall bases, column plinths,
 * and rubble piles, with per-instance color/scale/rotation jitter and distance culling.
 *
 * Returns a `THREE.Group` augmented with `.group`, `.meshes`, `.update(cameraPos)`, `.dispose()`.
 *
 * @param {Array<object>} configs
 */
export function createScreeScatterer(configs = []) {
  const group = new THREE.Group();
  group.name = 'AfterlightScreeScatterer';
  const layerRecords = [];
  const ownedGeos = [];
  const ownedMats = [];

  const list = Array.isArray(configs) ? configs : [configs];
  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color();
  const instCol = new THREE.Color();

  for (let ci = 0; ci < list.length; ci++) {
    const cfg = list[ci];
    if (!cfg) continue;

    const kind = cfg.kind ?? 'rubbleChunk';
    const count = Math.max(1, (cfg.count ?? 400) | 0);
    const seed = (cfg.seed ?? (1337 + ci * 97)) >>> 0;
    const rng = mulberry32(seed);

    let geo = cfg.geometry;
    if (!geo) {
      geo = buildPresetGeometry(kind, seed);
      ownedGeos.push(geo);
    }

    let mat = cfg.material;
    if (!mat) {
      const defaults = {
        marbleTile:   { color: 0xc8c0b2, roughness: 0.42, metalness: 0.02 },
        rubbleChunk:  { color: 0x8a8072, roughness: 0.88, metalness: 0.0 },
        pebble:       { color: 0x767067, roughness: 0.80, metalness: 0.0 },
        plasterFlake: { color: 0xc2b8a6, roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide },
        leaf:         { color: 0x6f5532, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide },
      }[kind] ?? { color: 0x8a8072, roughness: 0.85 };

      mat = new THREE.MeshStandardMaterial({
        ...defaults,
        color: cfg.color ?? defaults.color,
        roughness: cfg.roughness ?? defaults.roughness,
        side: cfg.doubleSided ? THREE.DoubleSide : (defaults.side ?? THREE.FrontSide),
      });
      ownedMats.push(mat);
    }

    const anchors = Array.isArray(cfg.anchors) && cfg.anchors.length > 0
      ? cfg.anchors
      : [{ type: 'rect', minX: -6, maxX: 6, minZ: -6, maxZ: 6, y: 0 }];

    // Compute sampling weights across anchors
    const weights = anchors.map((a) => Math.max(0.01, a.weight ?? 1.0));
    const totalW = weights.reduce((s, w) => s + w, 0);

    const pickAnchor = () => {
      let r = rng() * totalW;
      for (let i = 0; i < anchors.length; i++) {
        r -= weights[i];
        if (r <= 0) return anchors[i];
      }
      return anchors[anchors.length - 1];
    };

    const scaleMin = cfg.scaleMin ?? 0.55;
    const scaleMax = cfg.scaleMax ?? 1.55;
    const colorJitter = cfg.colorJitter ?? 0.14;
    const tiltMax = cfg.tiltMax ?? (kind === 'rubbleChunk' ? 0.42 : 0.14);
    const maxDistance = cfg.maxDistance ?? 38.0;
    const maxDistSq = maxDistance * maxDistance;

    baseCol.set(cfg.instanceColor ?? cfg.color ?? 0xffffff);

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.name = cfg.name ?? `scree_${kind}_${ci}`;
    mesh.castShadow = cfg.castShadow ?? (kind === 'rubbleChunk' || kind === 'marbleTile');
    mesh.receiveShadow = cfg.receiveShadow ?? true;

    const minB = new THREE.Vector3(Infinity, Infinity, Infinity);
    const maxB = new THREE.Vector3(-Infinity, -Infinity, -Infinity);

    let placed = 0;
    const maxAttempts = count * 4;
    for (let attempt = 0; attempt < maxAttempts && placed < count; attempt++) {
      const a = pickAnchor();
      let x = 0, y = a.y ?? 0, z = 0;
      let radialBias = 1.0;

      if (a.type === 'wall') {
        // Biased tightly along wall segment [x0,z0]->[x1,z1] with exponential dropoff along normal
        const t = rng();
        const bx = a.x0 + (a.x1 - a.x0) * t;
        const bz = a.z0 + (a.z1 - a.z0) * t;
        const spread = a.spread ?? 0.9;
        const dist = Math.pow(rng(), 2.3) * spread;
        const nx = a.normalX ?? 0;
        const nz = a.normalZ ?? 1;
        x = bx + nx * dist;
        z = bz + nz * dist;
        radialBias = 1.0 - (dist / Math.max(spread, 1e-4)) * 0.55;
      } else if (a.type === 'plinth') {
        const ang = rng() * Math.PI * 2;
        const spread = a.spread ?? 0.8;
        const r = (a.radius ?? 0.6) + Math.pow(rng(), 2.2) * spread;
        x = (a.x ?? 0) + Math.cos(ang) * r;
        z = (a.z ?? 0) + Math.sin(ang) * r;
        radialBias = 1.0 - ((r - (a.radius ?? 0.6)) / Math.max(spread, 1e-4)) * 0.5;
      } else if (a.type === 'pile') {
        const ang = rng() * Math.PI * 2;
        const rad = a.radius ?? 1.2;
        const u = Math.pow(rng(), 1.65);
        const r = u * rad;
        x = (a.x ?? 0) + Math.cos(ang) * r;
        z = (a.z ?? 0) + Math.sin(ang) * r;
        const dome = Math.max(0, 1.0 - u * u);
        y += dome * (a.height ?? 0.32) * (0.7 + 0.3 * rng());
        radialBias = 0.55 + 0.65 * dome; // larger stones toward pile center, fine scree at edge
      } else {
        const minX = a.minX ?? -5, maxX = a.maxX ?? 5;
        const minZ = a.minZ ?? -5, maxZ = a.maxZ ?? 5;
        x = minX + rng() * (maxX - minX);
        z = minZ + rng() * (maxZ - minZ);
      }

      if (cfg.exclude && cfg.exclude(x, z)) continue;
      if (cfg.sampleHeight) y = cfg.sampleHeight(x, z) + (y - (a.y ?? 0));

      const sBase = (scaleMin + rng() * (scaleMax - scaleMin)) * radialBias;
      const sx = sBase * (0.82 + rng() * 0.36);
      const sy = sBase * (0.75 + rng() * 0.45);
      const sz = sBase * (0.82 + rng() * 0.36);

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        (rng() - 0.5) * 2 * tiltMax,
        rng() * Math.PI * 2,
        (rng() - 0.5) * 2 * tiltMax
      );
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      // Per-instance tonal & warm/cool jitter
      const lumJ = 1.0 + (rng() - 0.5) * 2 * colorJitter;
      const warmJ = (rng() - 0.5) * colorJitter * 0.45;
      instCol.setRGB(
        Math.min(1, Math.max(0.05, baseCol.r * lumJ + warmJ)),
        Math.min(1, Math.max(0.05, baseCol.g * lumJ)),
        Math.min(1, Math.max(0.05, baseCol.b * lumJ - warmJ))
      );
      mesh.setColorAt(placed, instCol);

      minB.x = Math.min(minB.x, x); minB.y = Math.min(minB.y, y); minB.z = Math.min(minB.z, z);
      maxB.x = Math.max(maxB.x, x); maxB.y = Math.max(maxB.y, y); maxB.z = Math.max(maxB.z, z);
      placed++;
    }

    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const center = new THREE.Vector3().addVectors(minB, maxB).multiplyScalar(0.5);
    const radius = Math.max(1.0, center.distanceTo(maxB) + 0.5);
    mesh.boundingSphere = new THREE.Sphere(center, radius);

    group.add(mesh);
    layerRecords.push({ mesh, center, radius, maxDistSq });
  }

  group.group = group;
  group.meshes = layerRecords.map((r) => r.mesh);

  // Distance culling update (call with camera.position each frame)
  group.update = (cameraPosition) => {
    if (!cameraPosition) return;
    for (let i = 0; i < layerRecords.length; i++) {
      const r = layerRecords[i];
      const d = cameraPosition.distanceTo(r.center) - r.radius;
      r.mesh.visible = d <= Math.sqrt(r.maxDistSq);
    }
  };

  group.dispose = () => {
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
  };

  return group;
}

// ============================================================================
// 2. Shared Offline Verlet Cloth Solver
// ============================================================================
function runVerletClothSim(params) {
  const {
    cols, rows,
    positions, // Float32Array (cols * rows * 3)
    pinned,    // Uint8Array (cols * rows)
    active,    // Uint8Array (cols * rows), 0 = torn away
    restDX, restDY,
    gravity = -9.8,
    wind = [0.4, 0.0, 0.25],
    damping = 0.985,
    dt = 1 / 60,
    steps = 160,
    constraintIters = 7,
    colliders = [],
    seed = 42,
  } = params;

  const n = cols * rows;
  const prev = new Float32Array(positions);
  const rng = mulberry32(seed);

  // Build structural + shear + bend constraints
  const constraints = [];
  const addC = (a, b, stiffness) => {
    if (!active[a] || !active[b]) return;
    const dx = positions[b * 3] - positions[a * 3];
    const dy = positions[b * 3 + 1] - positions[a * 3 + 1];
    const dz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const rest = Math.hypot(dx, dy, dz);
    if (rest > 1e-6) constraints.push([a, b, rest, stiffness]);
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c + 1 < cols) addC(i, i + 1, 1.0);
      if (r + 1 < rows) addC(i, i + cols, 1.0);
      if (c + 1 < cols && r + 1 < rows) {
        addC(i, i + cols + 1, 0.72);
        addC(i + 1, i + cols, 0.72);
      }
      if (c + 2 < cols) addC(i, i + 2, 0.35);
      if (r + 2 < rows) addC(i, i + cols * 2, 0.35);
    }
  }

  const dt2 = dt * dt;
  const [wx0, wy0, wz0] = wind;

  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    // Verlet integration step
    for (let i = 0; i < n; i++) {
      if (pinned[i] || !active[i]) continue;
      const o = i * 3;
      const px = positions[o], py = positions[o + 1], pz = positions[o + 2];
      const vx = (px - prev[o]) * damping;
      const vy = (py - prev[o + 1]) * damping;
      const vz = (pz - prev[o + 2]) * damping;

      prev[o] = px; prev[o + 1] = py; prev[o + 2] = pz;

      // Subtle spatially varying wind gusts break symmetry into realistic organic folds
      const gust = 0.72 + 0.45 * Math.sin(t * 2.3 + px * 2.1 + py * 1.4) + 0.18 * Math.cos(pz * 3.1 - t * 1.7);
      const micro = (rng() - 0.5) * 0.08;

      positions[o]     = px + vx + (wx0 * gust + micro) * dt2;
      positions[o + 1] = py + vy + (gravity + wy0 * gust) * dt2;
      positions[o + 2] = pz + vz + (wz0 * gust + micro) * dt2;
    }

    // Distance constraints & collider projection
    for (let iter = 0; iter < constraintIters; iter++) {
      for (let ci = 0; ci < constraints.length; ci++) {
        const [a, b, rest, stiff] = constraints[ci];
        const oa = a * 3, ob = b * 3;
        const dx = positions[ob] - positions[oa];
        const dy = positions[ob + 1] - positions[oa + 1];
        const dz = positions[ob + 2] - positions[oa + 2];
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1e-7) continue;
        const diff = ((dist - rest) / dist) * stiff;
        const pa = pinned[a], pb = pinned[b];
        if (!pa && !pb) {
          const h = 0.5 * diff;
          positions[oa] += dx * h; positions[oa + 1] += dy * h; positions[oa + 2] += dz * h;
          positions[ob] -= dx * h; positions[ob + 1] -= dy * h; positions[ob + 2] -= dz * h;
        } else if (!pa && pb) {
          positions[oa] += dx * diff; positions[oa + 1] += dy * diff; positions[oa + 2] += dz * diff;
        } else if (pa && !pb) {
          positions[ob] -= dx * diff; positions[ob + 1] -= dy * diff; positions[ob + 2] -= dz * diff;
        }
      }

      // Resolve colliders (boxes, cylinders, floor planes)
      if (colliders.length > 0) {
        for (let i = 0; i < n; i++) {
          if (pinned[i] || !active[i]) continue;
          const o = i * 3;
          let x = positions[o], y = positions[o + 1], z = positions[o + 2];

          for (let k = 0; k < colliders.length; k++) {
            const col = colliders[k];
            const pad = col.padding ?? 0.018;
            if (col.type === 'floor') {
              const fy = (col.y ?? 0) + pad;
              if (y < fy) {
                y = fy;
                // Surface friction on floor contact
                prev[o] = x + (prev[o] - x) * 0.55;
                prev[o + 2] = z + (prev[o + 2] - z) * 0.55;
              }
            } else if (col.type === 'box') {
              const hx = (col.width * 0.5) + pad;
              const hy = (col.height * 0.5) + pad;
              const hz = (col.depth * 0.5) + pad;
              const cx = col.cx ?? 0, cy = col.cy ?? 0, cz = col.cz ?? 0;
              const lx = x - cx, ly = y - cy, lz = z - cz;
              if (Math.abs(lx) < hx && Math.abs(ly) < hy && Math.abs(lz) < hz) {
                const dx = hx - Math.abs(lx);
                const dy = hy - Math.abs(ly);
                const dz = hz - Math.abs(lz);
                if (dy <= dx && dy <= dz) {
                  y = cy + (ly >= 0 ? hy : -hy);
                } else if (dx <= dz) {
                  x = cx + (lx >= 0 ? hx : -hx);
                } else {
                  z = cz + (lz >= 0 ? hz : -hz);
                }
                // Subtle cloth-on-stone friction prevents sliding off tables
                prev[o] = x + (prev[o] - x) * 0.65;
                prev[o + 1] = y + (prev[o + 1] - y) * 0.65;
                prev[o + 2] = z + (prev[o + 2] - z) * 0.65;
              }
            } else if (col.type === 'cylinder') {
              const cx = col.cx ?? 0, cz = col.cz ?? 0;
              const yMin = (col.yMin ?? -1) - pad, yMax = (col.yMax ?? 1) + pad;
              const rad = (col.radius ?? 0.5) + pad;
              if (y > yMin && y < yMax) {
                const lx = x - cx, lz = z - cz;
                const r = Math.hypot(lx, lz);
                if (r < rad) {
                  const dyTop = yMax - y;
                  const dr = rad - r;
                  if (dyTop < dr && dyTop < (y - yMin)) {
                    y = yMax;
                  } else if (r > 1e-5) {
                    x = cx + (lx / r) * rad;
                    z = cz + (lz / r) * rad;
                  } else {
                    x = cx + rad;
                  }
                  prev[o] = x + (prev[o] - x) * 0.65;
                  prev[o + 2] = z + (prev[o + 2] - z) * 0.65;
                }
              }
            }
          }

          positions[o] = x; positions[o + 1] = y; positions[o + 2] = z;
        }
      }
    }
  }
}

function buildClothGeometry(cols, rows, positions, active) {
  const uvs = new Float32Array(cols * rows * 2);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      uvs[i * 2] = c / (cols - 1);
      uvs[i * 2 + 1] = 1.0 - r / (rows - 1);
    }
  }

  const indices = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      if (active[a] && active[d] && active[b]) indices.push(a, d, b);
      if (active[b] && active[d] && active[e]) indices.push(b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 3. Simulated Hanging Banner (Verlet Physics + Sag + Wind + Torn Hem)
// ============================================================================
/**
 * Generates an offline Verlet-simulated hanging banner with natural sagging folds,
 * wind sway, pin rings, and optional organic tattered tears along the bottom hem.
 *
 * @param {object} [opts]
 * @returns {THREE.Mesh}
 */
export function createSimulatedBanner(opts = {}) {
  const width = opts.width ?? 1.25;
  const height = opts.height ?? 3.4;
  const segX = Math.max(6, (opts.segX ?? 22) | 0);
  const segY = Math.max(8, (opts.segY ?? 44) | 0);
  const cols = segX + 1;
  const rows = segY + 1;
  const pinMode = opts.pinMode ?? 'rings'; // 'top' | 'corners' | 'rings'
  const sag = opts.sag ?? 0.04; // subtle inward pull so banner drapes in natural vertical pleats
  const tearDepth = opts.tearDepth ?? 0.22; // fraction of bottom height with tattered notches
  const seed = (opts.seed ?? 77) >>> 0;
  const rng = mulberry32(seed);

  const positions = new Float32Array(cols * rows * 3);
  const pinned = new Uint8Array(cols * rows);
  const active = new Uint8Array(cols * rows).fill(1);

  // Tattered bottom profile per column
  const colMaxRow = new Int32Array(cols);
  for (let c = 0; c < cols; c++) {
    const u = c / (cols - 1);
    const edgeNotch = Math.sin(u * Math.PI * 5.0 + seed) * 0.5 + 0.5;
    const sharpSlit = rng() < 0.22 ? rng() * 0.85 : 0.0;
    const tearFrac = tearDepth * (0.25 * edgeNotch + 0.75 * sharpSlit);
    colMaxRow[c] = Math.max(Math.floor(rows * 0.45), Math.floor((rows - 1) * (1.0 - tearFrac)));
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const u = c / (cols - 1);
      const v = r / (rows - 1);
      // Slight inward pinch on top bar creates authentic hanging drapery pleats
      const pinch = r === 0 ? (1.0 - sag) : 1.0;
      const x = (u - 0.5) * width * pinch;
      const y = -v * height;
      // Tiny initial sinusoidal Z ripple seeds clean vertical folds
      const z = Math.sin(u * Math.PI * 6.0 + seed) * 0.015 * v;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      if (r > colMaxRow[c]) active[i] = 0;
      if (r === 0) {
        if (pinMode === 'top') pinned[i] = 1;
        else if (pinMode === 'corners' && (c === 0 || c === cols - 1)) pinned[i] = 1;
        else if (pinMode === 'rings' && (c === 0 || c === cols - 1 || c % Math.max(2, Math.floor(cols / 5)) === 0)) pinned[i] = 1;
      }
    }
  }

  runVerletClothSim({
    cols, rows, positions, pinned, active,
    restDX: width / segX,
    restDY: height / segY,
    gravity: opts.gravity ?? -9.8,
    wind: opts.wind ?? [0.55, 0.0, 0.75],
    steps: opts.steps ?? 160,
    colliders: opts.colliders ?? [],
    seed,
  });

  const geo = buildClothGeometry(cols, rows, positions, active);
  const mat = opts.material ?? new THREE.MeshStandardMaterial({
    color: opts.color ?? 0x7c2020,
    roughness: opts.roughness ?? 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = opts.name ?? 'SimulatedBanner';
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  mesh.userData.cloth = { cols, rows, kind: 'banner' };
  return mesh;
}

// ============================================================================
// 4. Simulated Draped Altar Cloth / Shroud (Verlet Physics over Surface Collider)
// ============================================================================
/**
 * Generates an offline Verlet-simulated draped cloth falling naturally over an altar,
 * pedestal, table, or cylinder with pleated waterfall corners and smooth normals.
 *
 * @param {object} [opts]
 * @returns {THREE.Mesh}
 */
export function createDrapedCloth(opts = {}) {
  const width = opts.width ?? 2.2;
  const depth = opts.depth ?? 1.5;
  const segX = Math.max(8, (opts.segX ?? 30) | 0);
  const segZ = Math.max(8, (opts.segZ ?? 24) | 0);
  const cols = segX + 1;
  const rows = segZ + 1;
  const dropHeight = opts.startY ?? 1.05;
  const seed = (opts.seed ?? 109) >>> 0;

  // Default altar box collider if caller didn't supply custom colliders
  const colliders = opts.colliders ?? [
    {
      type: 'box',
      cx: 0,
      cy: (opts.surfaceHeight ?? 0.92) * 0.5,
      cz: 0,
      width: opts.surfaceWidth ?? (width * 0.62),
      height: opts.surfaceHeight ?? 0.92,
      depth: opts.surfaceDepth ?? (depth * 0.56),
      padding: 0.016,
    },
    { type: 'floor', y: opts.floorY ?? 0.0, padding: 0.012 },
  ];

  const positions = new Float32Array(cols * rows * 3);
  const pinned = new Uint8Array(cols * rows);
  const active = new Uint8Array(cols * rows).fill(1);
  const rng = mulberry32(seed);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const u = c / (cols - 1) - 0.5;
      const v = r / (rows - 1) - 0.5;
      positions[i * 3]     = u * width + (rng() - 0.5) * 0.004;
      positions[i * 3 + 1] = dropHeight + (rng() - 0.5) * 0.003;
      positions[i * 3 + 2] = v * depth + (rng() - 0.5) * 0.004;
    }
  }

  runVerletClothSim({
    cols, rows, positions, pinned, active,
    restDX: width / segX,
    restDY: depth / segZ,
    gravity: opts.gravity ?? -9.8,
    wind: opts.wind ?? [0.08, 0.0, 0.05],
    damping: 0.972,
    steps: opts.steps ?? 210,
    constraintIters: 8,
    colliders,
    seed,
  });

  const geo = buildClothGeometry(cols, rows, positions, active);
  const mat = opts.material ?? new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xd8cdb8,
    roughness: opts.roughness ?? 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = opts.name ?? 'DrapedCloth';
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  mesh.userData.cloth = { cols, rows, kind: 'draped' };
  return mesh;
}
