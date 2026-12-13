// cosmodrome/props.js — 10 Cycles-Verified Blender 4.5 .glb Cosmodrome Hero Assets + Botanical Ivy,
// Exact Per-Vertex Contact AO Binding, Verlet Draped Canvas Tarps & 3,600+ Instanced Micro-Debris!

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScreeScatterer, createDrapedCloth } from '../engine/afterlight/scree-cloth.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { COSMODROME_LAYOUT, buildHeroPlacements, DRAPED_TARP_PLACEMENTS } from './layout.js';

const COSMO_MODELS_BASE = './assets/cosmodrome-v2/models';
const TEMPLE_MODELS_BASE = './assets/temple-v2/models';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Botanical 3x2 Foliage Sprite-Sheet UV Remapping for climbing_ivy_cluster.glb
// Assigns each connected leaf-card component a deterministic cell in ivy_foliage_atlas.webp!
// ============================================================================
function remapFoliageCardUVs(geometry, cols, rows, seed = 701) {
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !uvAttr) return;

  const vertCount = posAttr.count;
  const idx = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((idx ? idx.length : vertCount) / 3);

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3]     : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    unite(i0, i1);
    unite(i1, i2);
  }

  const rng = mulberry32(seed);
  const compCell = new Map();
  const totalCells = cols * rows;
  const newUv = new Float32Array(vertCount * 2);
  const srcUv = uvAttr.array;

  for (let i = 0; i < vertCount; i++) {
    const root = find(i);
    let cell = compCell.get(root);
    if (cell === undefined) {
      cell = Math.floor(rng() * totalCells);
      compCell.set(root, cell);
    }
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    const u = Math.min(0.985, Math.max(0.015, srcUv[i * 2]));
    // flipY = false on GLB textures -> invert V so leaf stem stays at top of cell!
    const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
    newUv[i * 2]     = (c + u) / cols;
    newUv[i * 2 + 1] = (r + v) / rows;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
}

// Custom procedural bent rusted steel rebar & industrial hex-bolt fragment geometry for scree
function makeRebarShardGeo() {
  const geo = new THREE.CylinderGeometry(0.011, 0.013, 0.34, 6, 3);
  geo.rotateZ(Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Subtle organic bend in sheared concrete rebar
    const bend = x * x * 1.4;
    pos.setXYZ(i, x, y + 0.014 + bend * 0.35, z + bend * 0.65);
  }
  geo.computeVertexNormals();
  return geo;
}

// Build Offline Verlet-Simulated Draped Canvas Equipment Tarps (createDrapedCloth)
function buildDrapedTarps(materials) {
  const group = new THREE.Group();
  group.name = 'DrapedCanvasTarps';

  // Underlying spare equipment crate block for the East tarp (West tarp drapes right over tool_crate_wm_1/2!)
  const palletGeo = new THREE.BoxGeometry(1.76, 0.88, 1.20);
  const palletMesh = new THREE.Mesh(palletGeo, materials.glb.crate_olive);
  palletMesh.name = 'east_tarp_spare_housing';
  palletMesh.position.set(8.8, 0.44, -7.4);
  palletMesh.rotation.y = -0.22;
  palletMesh.castShadow = true;
  palletMesh.receiveShadow = true;
  group.add(palletMesh);

  for (const t of DRAPED_TARP_PLACEMENTS) {
    const cloth = createDrapedCloth({
      name: t.key,
      width: t.width,
      depth: t.depth,
      segX: 28,
      segZ: 24,
      surfaceWidth: t.surfaceWidth,
      surfaceHeight: t.surfaceHeight,
      surfaceDepth: t.surfaceDepth,
      startY: t.startY,
      floorY: 0.0,
      wind: [0.12, 0.0, 0.08],
      steps: 200,
      seed: t.seed,
      material: materials.drapedTarp,
      castShadow: true,
      receiveShadow: true,
    });
    cloth.position.set(t.position[0], t.position[1], t.position[2]);
    cloth.rotation.y = t.rotY;
    group.add(cloth);
  }

  return group;
}

// Build 3,600+ Instanced Micro-Debris Pieces across Hangar Floor, Skylight Collapse Zone, Trench Curbs & Piers!
function buildCosmodromeScree(materials) {
  const L = COSMODROME_LAYOUT;
  const tw = L.trenchHalfW;
  const cw = L.curbWidth;

  // Exclude the open flooded flame trench interior & assembly cradle footprints so debris never floats over water!
  const exclude = (x, z) => {
    if (Math.abs(x) < tw + cw + 0.08 && z > L.trenchMinZ - cw - 0.08 && z < L.trenchMaxZ + cw + 0.08) {
      return true;
    }
    // Keep camera starting spots crisp & un-clipped
    for (const cz of L.cradleZs) {
      if (Math.abs(x) < tw + 1.55 && Math.abs(z - cz) < 1.1) return true;
    }
    return false;
  };

  // Biased rubble mounds beneath the shattered skylight & fallen East catwalk truss
  const collapsePiles = [
    { type: 'pile', x:  8.9, z: -3.4, radius: 3.6, height: 0.30, weight: 4.5 }, // Fallen broken catwalk impact zone!
    { type: 'pile', x:  6.4, z: -1.8, radius: 2.8, height: 0.16, weight: 3.0 }, // Under central skylight breach
    { type: 'pile', x:  9.5, z:  3.6, radius: 2.6, height: 0.18, weight: 2.8 }, // Under sheared East upper truss
    { type: 'pile', x:  5.8, z:  6.2, radius: 2.4, height: 0.10, weight: 2.0 },
    { type: 'pile', x:  7.8, z: 11.8, radius: 2.2, height: 0.08, weight: 1.5 }, // Under South-East skylight Bay C
    { type: 'pile', x: -7.2, z:  1.4, radius: 2.0, height: 0.06, weight: 1.0 },
  ];

  // Debris drifts along the colossal brutalist wall bases, portal piers & flame-trench curbs
  const wallAndCurbAnchors = [
    { type: 'wall', x0: -L.halfWidth + 0.2, z0: -22.5, x1: -L.halfWidth + 0.2, z1: 22.5, normalX:  1, normalZ: 0, spread: 2.2, weight: 1.6 },
    { type: 'wall', x0:  L.halfWidth - 0.2, z0: -22.5, x1:  L.halfWidth - 0.2, z1: 22.5, normalX: -1, normalZ: 0, spread: 2.6, weight: 2.4 },
    { type: 'wall', x0: -(tw + cw + 0.12), z0: L.trenchMinZ, x1: -(tw + cw + 0.12), z1: L.trenchMaxZ, normalX: -1, normalZ: 0, spread: 1.4, weight: 1.4 },
    { type: 'wall', x0:  (tw + cw + 0.12), z0: L.trenchMinZ, x1:  (tw + cw + 0.12), z1: L.trenchMaxZ, normalX:  1, normalZ: 0, spread: 1.8, weight: 1.9 },
    { type: 'wall', x0: -11.5, z0: -22.8, x1: 11.5, z1: -22.8, normalX: 0, normalZ: 1, spread: 2.0, weight: 1.2 },
  ];

  const pierAnchors = [];
  for (const rz of L.ribZs) {
    pierAnchors.push({ type: 'plinth', x: -L.halfWidth + 0.8, z: rz, radius: 1.1, spread: 1.7, weight: 0.8 });
    pierAnchors.push({ type: 'plinth', x:  L.halfWidth - 0.8, z: rz, radius: 1.1, spread: 1.9, weight: 1.1 });
  }

  const rebarGeo = makeRebarShardGeo();
  // Lift scree base 10mm above hangar floor Y=0 so flat slabs, spall & steppe leaves never z-fight!
  const sampleHeight = () => 0.010;

  const scree = createScreeScatterer([
    {
      name: 'scree_concrete_chunks',
      kind: 'rubbleChunk',
      count: 1050,
      seed: 1988,
      material: materials.scree.concreteChunk,
      instanceColor: 0xa29f97,
      colorJitter: 0.24,
      scaleMin: 0.55,
      scaleMax: 2.35,
      tiltMax: 0.52,
      maxDistance: 52,
      sampleHeight,
      exclude,
      anchors: [...collapsePiles, ...wallAndCurbAnchors, ...pierAnchors],
    },
    {
      name: 'scree_concrete_slabs',
      kind: 'marbleTile',
      count: 680,
      seed: 2049,
      material: materials.scree.concreteSlab,
      instanceColor: 0xb0aca2,
      colorJitter: 0.22,
      scaleMin: 0.65,
      scaleMax: 2.15,
      tiltMax: 0.18,
      maxDistance: 50,
      sampleHeight,
      exclude,
      anchors: [
        ...collapsePiles,
        ...wallAndCurbAnchors,
        { type: 'rect', minX: 3.8, maxX: 11.6, minZ: -14.0, maxZ: 16.0, weight: 2.2 },
      ],
    },
    {
      name: 'scree_fallen_rebar_bolts',
      geometry: rebarGeo,
      count: 420,
      seed: 3112,
      material: materials.scree.rebarBolt,
      instanceColor: 0x8e5638,
      colorJitter: 0.28,
      scaleMin: 0.65,
      scaleMax: 1.85,
      tiltMax: 0.14,
      maxDistance: 44,
      castShadow: true,
      sampleHeight,
      exclude,
      anchors: [...collapsePiles, ...wallAndCurbAnchors],
    },
    {
      name: 'scree_plaster_spall',
      kind: 'plasterFlake',
      count: 850,
      seed: 4219,
      material: materials.scree.plasterChip,
      instanceColor: 0xc2bcb0,
      colorJitter: 0.18,
      scaleMin: 0.70,
      scaleMax: 2.10,
      tiltMax: 0.08,
      maxDistance: 40,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [
        ...collapsePiles,
        ...wallAndCurbAnchors,
        { type: 'rect', minX: -11.5, maxX: 11.5, minZ: -20.0, maxZ: 20.0, weight: 2.0 },
      ],
    },
    {
      name: 'scree_steppe_leaves_dust',
      kind: 'leaf',
      count: 650,
      seed: 5309,
      material: materials.scree.steppeLeaf,
      instanceColor: 0x9b8048,
      colorJitter: 0.34,
      scaleMin: 0.75,
      scaleMax: 1.85,
      tiltMax: 0.12,
      maxDistance: 42,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [
        { type: 'pile', x:  7.2, z: -2.0, radius: 5.5, height: 0.01, weight: 3.5 },
        { type: 'pile', x:  6.8, z:  5.5, radius: 5.0, height: 0.01, weight: 3.0 },
        { type: 'pile', x: -6.5, z: 12.0, radius: 4.5, height: 0.01, weight: 1.8 },
        ...wallAndCurbAnchors,
      ],
    },
  ]);

  const origDispose = scree.dispose;
  scree.dispose = () => {
    origDispose();
    rebarGeo.dispose();
  };

  return scree;
}

// ============================================================================
// Master Blender .glb Loader, Foliage Sprite Remapper, Tarps, Scree & Contact AO Binder
// ============================================================================
export async function loadCosmodromeProps(materials, opts = {}) {
  const group = new THREE.Group();
  group.name = 'CosmodromeProps';

  const placements = buildHeroPlacements();
  const uniqueSpecs = new Map();
  for (const p of placements) {
    const key = `${p.baseDir}/${p.model}`;
    if (!uniqueSpecs.has(key)) uniqueSpecs.set(key, { baseDir: p.baseDir, model: p.model });
  }
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

  const gltfLoader = new GLTFLoader();
  const loadedTemplates = new Map();
  const totalModels = uniqueSpecs.size;
  let loadedModels = 0;

  await Promise.all(
    [...uniqueSpecs.entries()].map(async ([specKey, spec]) => {
      const base = spec.baseDir === 'temple' ? TEMPLE_MODELS_BASE : COSMO_MODELS_BASE;
      const gltf = await loadGLBQueued(gltfLoader, `${base}/${spec.model}`);
      const root = gltf.scene;
      const primMeshes = [];

      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        const origMatName = obj.material?.name ?? '';

        // 3x2 botanical sprite-sheet UV remapping for Temple climbing ivy!
        if (spec.model === 'climbing_ivy_cluster.glb' && origMatName === 'foliage_ivy_cards') {
          remapFoliageCardUVs(obj.geometry, 3, 2, 701);
        }

        const mappedMat = materials.glb[origMatName] ?? materials.glb.truss_steel;
        obj.material = mappedMat;
        obj.userData.origMatName = origMatName;
        primMeshes.push(obj);
      });

      loadedTemplates.set(specKey, { root, primMeshes });
      loadedModels++;
      onProgress?.(loadedModels, totalModels, spec.model);
    })
  );

  const heroRecords = new Map();
  let boosterRoot = null;
  let craneHookRoot = null;

  for (const p of placements) {
    const specKey = `${p.baseDir}/${p.model}`;
    const tpl = loadedTemplates.get(specKey);
    if (!tpl) continue;

    const instRoot = new THREE.Group();
    instRoot.name = p.key;
    instRoot.position.set(p.position[0], p.position[1], p.position[2]);
    instRoot.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    instRoot.scale.set(p.scale[0], p.scale[1], p.scale[2]);

    const instPrims = [];
    for (let i = 0; i < tpl.primMeshes.length; i++) {
      const srcMesh = tpl.primMeshes[i];
      // Lightweight BufferGeometry wrapper: shares GPU vertex/index buffers while holding unique per-instance aContactAO!
      const geo = new THREE.BufferGeometry();
      for (const attrName of Object.keys(srcMesh.geometry.attributes)) {
        geo.setAttribute(attrName, srcMesh.geometry.attributes[attrName]);
      }
      if (srcMesh.geometry.index) geo.setIndex(srcMesh.geometry.index);
      geo.boundingBox = srcMesh.geometry.boundingBox;
      geo.boundingSphere = srcMesh.geometry.boundingSphere;

      const mesh = new THREE.Mesh(geo, srcMesh.material);
      mesh.name = `${p.key}_prim_${i}`;
      const isFoliage = srcMesh.userData.origMatName?.includes('foliage');
      mesh.castShadow = !isFoliage;
      mesh.receiveShadow = true;
      mesh.userData.origMatName = srcMesh.userData.origMatName;

      instRoot.add(mesh);
      instPrims.push(mesh);
    }

    group.add(instRoot);
    heroRecords.set(p.key, { placement: p, root: instRoot, prims: instPrims });
    if (p.key === 'orbital_booster_stage') boosterRoot = instRoot;
    if (p.key === 'gantry_crane_hook') craneHookRoot = instRoot;
  }

  // Add Offline Verlet Draped Canvas Tarps
  const tarpsGroup = buildDrapedTarps(materials);
  group.add(tarpsGroup);

  // Add 3,650 Instanced Micro-Debris Scree Pieces
  const screeGroup = buildCosmodromeScree(materials);
  group.add(screeGroup);

  // Exact 1:1 Per-Vertex Baked Contact AO Binding from C++ GI v2!
  function bindContactAO(contactAO, manifest) {
    if (!contactAO || !manifest?.instances) return { boundVerts: 0, boundPrims: 0 };
    let boundVerts = 0;
    let boundPrims = 0;

    for (const [key, entries] of Object.entries(manifest.instances)) {
      const rec = heroRecords.get(key);
      if (!rec) continue;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const mesh = rec.prims[entry.primIndex];
        if (!mesh?.geometry?.attributes?.position) continue;
        const vc = mesh.geometry.attributes.position.count;
        if (vc !== entry.count) {
          console.warn(`[CosmodromeProps] ContactAO vert mismatch on ${key}[${entry.primIndex}]: ${vc} vs ${entry.count}`);
          continue;
        }
        mesh.geometry.setAttribute('aContactAO', contactAO.createAttribute(entry.offset, entry.count));
        const alU = mesh.material?.userData?.afterlight?.uniforms;
        if (alU?.uContactAoStrength) {
          alU.uContactAoStrength.value = entry.matName === 'foliage_ivy_cards' ? 0.55 : 0.92;
        }
        boundVerts += vc;
        boundPrims++;
      }
    }
    return { boundVerts, boundPrims };
  }

  function update(time, cameraPos) {
    // Ultra-subtle thermal wind sway on the suspended multi-ton crane hook block
    if (craneHookRoot) {
      craneHookRoot.rotation.z = Math.sin(time * 0.42) * 0.008;
      craneHookRoot.rotation.x = Math.cos(time * 0.31) * 0.005;
    }
    screeGroup.update(cameraPos);
  }

  function dispose() {
    screeGroup.dispose();
    tarpsGroup.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
    for (const { root } of loadedTemplates.values()) {
      root.traverse((o) => {
        if (o.isMesh && o.geometry) o.geometry.dispose();
      });
    }
  }

  return {
    group,
    heroRecords,
    boosterRoot,
    craneHookRoot,
    screeGroup,
    bindContactAO,
    update,
    dispose,
  };
}
