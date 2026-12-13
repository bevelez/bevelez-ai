// temple-of-time/props.js — 16 Blender 4.5 .glb Hero Models, Foliage Sprite-Sheet UV Remapping,
// Exact Per-Vertex Contact AO Binding, Flickering Candle Flames, Verlet Hyrule Banners & 3,800+ Scree

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScreeScatterer, createSimulatedBanner } from '../engine/afterlight/scree-cloth.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { TEMPLE_LAYOUT, buildHeroPlacements, BANNER_PLACEMENTS } from './layout.js';

const MODELS_BASE = './assets/temple-v2/models';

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
// Foliage Sprite-Sheet UV Remapping (3x2 Ivy Atlas / 2x2 Courtyard Tree Atlas)
// Finds each connected leaf-card mesh component via Union-Find and maps its [0..1]
// UVs into a deterministic sprite cell (col, row), flipping V for flipY=false!
// ============================================================================
function remapFoliageCardUVs(geometry, cols, rows, seed = 42) {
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
    // Card v=1 is stem/top, v=0 is leaf tip; with flipY=false image top is v'=0 -> invert v!
    const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
    newUv[i * 2]     = (c + u) / cols;
    newUv[i * 2 + 1] = (r + v) / rows;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
}

// Extract connected wick centroids from a candle_wick mesh so flame glows sit millimeter-perfect!
function extractWickCentroids(geometry) {
  const posAttr = geometry?.attributes?.position;
  if (!posAttr) return [];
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
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3]     : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const r0 = find(i0), r1 = find(i1), r2 = find(i2);
    parent[r1] = r0; parent[r2] = r0;
  }

  const acc = new Map();
  for (let i = 0; i < vertCount; i++) {
    const r = find(i);
    let rec = acc.get(r);
    if (!rec) { rec = { sx: 0, sy: 0, sz: 0, maxY: -Infinity, n: 0 }; acc.set(r, rec); }
    const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
    rec.sx += x; rec.sy += y; rec.sz += z;
    if (y > rec.maxY) rec.maxY = y;
    rec.n++;
  }

  const out = [];
  for (const rec of acc.values()) {
    out.push(new THREE.Vector3(rec.sx / rec.n, rec.maxY + 0.035, rec.sz / rec.n));
  }
  return out;
}

// Soft procedural HDR candle flame glow sprite texture (additive warm teardrop + golden halo)
function createCandleFlameTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Outer warm amber aura
  const halo = ctx.createRadialGradient(64, 72, 2, 64, 68, 56);
  halo.addColorStop(0.0, 'rgba(255, 245, 200, 0.95)');
  halo.addColorStop(0.22, 'rgba(255, 190, 86, 0.72)');
  halo.addColorStop(0.55, 'rgba(255, 122, 32, 0.22)');
  halo.addColorStop(1.0, 'rgba(255, 80, 10, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Crisp luminous teardrop core
  ctx.save();
  ctx.translate(64, 72);
  ctx.scale(0.52, 1.0);
  const core = ctx.createRadialGradient(0, 2, 1, 0, -6, 30);
  core.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  core.addColorStop(0.45, 'rgba(255, 224, 130, 0.88)');
  core.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, -4, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Build 6 Pre-Simulated Verlet Royal Hyrule Banners hanging from the triforium arches
function buildHyruleBanners(materials) {
  const group = new THREE.Group();
  group.name = 'HyruleBanners';
  const banners = [];
  const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.72, 10);
  rodGeo.rotateZ(Math.PI * 0.5);
  const finialGeo = new THREE.SphereGeometry(0.055, 10, 8);
  const ironMat = materials.arch.wroughtIron;

  for (const b of BANNER_PLACEMENTS) {
    const holder = new THREE.Group();
    holder.name = b.key;
    holder.position.set(b.position[0], b.position[1], b.position[2]);
    holder.rotation.y = b.rotY;

    // Forged wrought-iron crossbar & finials anchoring the banner to the triforium arch
    const rod = new THREE.Mesh(rodGeo, ironMat);
    rod.position.set(0, 0.03, 0);
    rod.castShadow = true;
    holder.add(rod);

    for (const side of [-0.88, 0.88]) {
      const fin = new THREE.Mesh(finialGeo, materials.glb.brazier_gold);
      fin.position.set(side, 0.03, 0);
      holder.add(fin);
    }

    // Offline Verlet drapery with real hyrule_banner_cloth.webp RGBA frayed tattered hem!
    // tearDepth: 0.0 preserves the full texture's authentic photorealistic frayed bottom threads!
    const cloth = createSimulatedBanner({
      name: `${b.key}_cloth`,
      width: b.width,
      height: b.height,
      segX: 20,
      segY: 38,
      pinMode: 'rings',
      sag: 0.05,
      tearDepth: 0.0,
      wind: b.wind,
      steps: 170,
      seed: b.seed,
      material: materials.hyruleBanner,
      castShadow: true,
      receiveShadow: true,
    });
    holder.add(cloth);
    group.add(holder);
    banners.push({ mesh: cloth, seed: b.seed, baseRotX: 0 });
  }

  return { group, banners };
}

// Build 3,900+ High-Density Instanced Micro-Debris Scree across Nave, Breach, Plinths & Aisles
function buildTempleScree(materials) {
  const L = TEMPLE_LAYOUT;

  // Height sampler matches floor + lower chancel + upper octagonal dais (+10mm lift prevents floor z-fighting!)
  const sampleHeight = (x, z) => {
    const dDais = Math.hypot(x / 3.2, (z + 16.6) / 2.95);
    if (dDais < 1.0) return L.upperDaisY + 0.010;
    if (z < -11.9 && Math.abs(x) < 5.6) return L.lowerChancelY + 0.010;
    return 0.010;
  };

  // Keep immediate Master Sword pedestal footprint & Goddess plinth centers unobstructed
  const exclude = (x, z) => {
    if (Math.hypot(x, z + 16.6) < 1.95) return true;
    if (Math.hypot(x - 4.15, z + 12.65) < 1.45) return true;
    if (Math.hypot(x + 4.15, z + 12.65) < 1.45) return true;
    return false;
  };

  // Shared anchors biased heavily toward the collapsed +X vault breach, pier plinths, and aisle walls
  const pierAnchors = [];
  for (const pz of L.pierZs) {
    pierAnchors.push({ type: 'plinth', x: -L.naveHalfWidth, z: pz, radius: 0.86, spread: 1.45, weight: 0.9 });
    pierAnchors.push({ type: 'plinth', x:  L.naveHalfWidth, z: pz, radius: 0.86, spread: 1.55, weight: 1.1 });
  }
  const wallAnchors = [
    { type: 'wall', x0: -L.aisleHalfWidth + 0.1, z0: -12.5, x1: -L.aisleHalfWidth + 0.1, z1: 12.5, normalX:  1, normalZ: 0, spread: 1.6, weight: 1.2 },
    { type: 'wall', x0:  L.aisleHalfWidth - 0.1, z0: -12.5, x1:  L.aisleHalfWidth - 0.1, z1: 12.5, normalX: -1, normalZ: 0, spread: 1.8, weight: 1.5 },
    { type: 'wall', x0: -5.4, z0: -10.8, x1: 5.4, z1: -10.8, normalX: 0, normalZ: 1, spread: 1.1, weight: 0.8 },
  ];
  const breachPiles = [
    { type: 'pile', x: 2.65, z: -4.65, radius: 2.85, height: 0.22, weight: 3.6 }, // Main collapse mound!
    { type: 'pile', x: 3.95, z: -5.60, radius: 2.25, height: 0.18, weight: 2.6 },
    { type: 'pile', x: 1.55, z: -2.95, radius: 1.95, height: 0.12, weight: 2.1 },
    { type: 'pile', x: 7.20, z:  2.70, radius: 2.10, height: 0.10, weight: 1.6 }, // Under shattered East lancet 1
    { type: 'pile', x: 7.20, z: -2.70, radius: 2.20, height: 0.12, weight: 1.8 }, // Under shattered East lancet 2
    { type: 'pile', x: -7.1, z:  2.70, radius: 1.85, height: 0.08, weight: 1.1 }, // Under shattered West lancet
  ];

  return createScreeScatterer([
    {
      name: 'scree_marble_tiles',
      kind: 'marbleTile',
      count: 780,
      seed: 1007,
      material: materials.scree.marbleTile,
      instanceColor: 0xd6cfc0,
      colorJitter: 0.24,
      scaleMin: 0.55,
      scaleMax: 1.65,
      tiltMax: 0.14,
      maxDistance: 42,
      sampleHeight,
      exclude,
      anchors: [
        ...breachPiles,
        ...pierAnchors,
        { type: 'rect', minX: -5.2, maxX: 5.2, minZ: -10.5, maxZ: 11.8, weight: 2.4 },
      ],
    },
    {
      name: 'scree_rubble_chunks',
      kind: 'rubbleChunk',
      count: 960,
      seed: 2029,
      material: materials.scree.rubbleChunk,
      instanceColor: 0xb0a798,
      colorJitter: 0.20,
      scaleMin: 0.52,
      scaleMax: 1.85,
      tiltMax: 0.50,
      maxDistance: 44,
      sampleHeight,
      exclude,
      anchors: [...breachPiles, ...pierAnchors, ...wallAnchors],
    },
    {
      name: 'scree_plaster_flakes',
      kind: 'plasterFlake',
      count: 820,
      seed: 3041,
      material: materials.scree.plasterFlake,
      instanceColor: 0xd8cfc0,
      colorJitter: 0.16,
      scaleMin: 0.65,
      scaleMax: 1.75,
      tiltMax: 0.08,
      maxDistance: 36,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [
        ...breachPiles,
        ...wallAnchors,
        { type: 'rect', minX: -8.5, maxX: 8.5, minZ: -12.0, maxZ: 12.0, weight: 1.8 },
      ],
    },
    {
      name: 'scree_pebbles',
      kind: 'pebble',
      count: 760,
      seed: 4057,
      material: materials.scree.pebble,
      instanceColor: 0x999184,
      colorJitter: 0.22,
      scaleMin: 0.60,
      scaleMax: 1.90,
      tiltMax: 0.35,
      maxDistance: 32,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [...breachPiles, ...pierAnchors, ...wallAnchors],
    },
    {
      name: 'scree_fallen_leaves',
      kind: 'leaf',
      count: 680,
      seed: 5077,
      material: materials.scree.leaf,
      instanceColor: 0x7f8e42, // Olive-green & sunlit amber autumn courtyard leaves!
      colorJitter: 0.32,
      scaleMin: 0.72,
      scaleMax: 1.75,
      tiltMax: 0.12,
      maxDistance: 38,
      castShadow: false,
      sampleHeight,
      exclude,
      anchors: [
        { type: 'pile', x: 2.2, z: -4.2, radius: 4.4, height: 0.02, weight: 3.2 },
        { type: 'pile', x: 7.4, z:  2.7, radius: 3.4, height: 0.02, weight: 2.8 },
        { type: 'pile', x: 7.4, z: -2.7, radius: 3.4, height: 0.02, weight: 2.8 },
        { type: 'pile', x: -7.2, z: 2.7, radius: 2.8, height: 0.02, weight: 1.6 },
        { type: 'rect', minX: -4.8, maxX: 5.5, minZ: -14.5, maxZ: 11.0, weight: 1.8 },
      ],
    },
  ]);
}

// ============================================================================
// Master Hero Props, GLB Loader, Foliage, Banners, Flames & Scree Builder
// ============================================================================
export async function loadTempleProps(materials, opts = {}) {
  const group = new THREE.Group();
  group.name = 'TempleProps';

  const placements = buildHeroPlacements();
  const uniqueModels = [...new Set(placements.map((p) => p.model))];
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

  const gltfLoader = new GLTFLoader();
  const loadedTemplates = new Map();
  let loadedModels = 0;

  await Promise.all(
    uniqueModels.map(async (filename) => {
      const gltf = await loadGLBQueued(gltfLoader, `${MODELS_BASE}/${filename}`);
      const root = gltf.scene;

      // Collect primitive meshes in deterministic glTF order + remap foliage sprite sheets ONCE!
      const primMeshes = [];
      let wickCentroids = [];

      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        const origMatName = obj.material?.name ?? '';

        // Sprite-sheet UV remapping on foliage leaf cards!
        if (filename === 'climbing_ivy_cluster.glb' && origMatName === 'foliage_ivy_cards') {
          remapFoliageCardUVs(obj.geometry, 3, 2, 701);
        } else if (filename === 'courtyard_tree.glb' && origMatName === 'foliage_tree_cards') {
          remapFoliageCardUVs(obj.geometry, 2, 2, 919);
        }

        if (origMatName === 'candle_wick') {
          wickCentroids = extractWickCentroids(obj.geometry);
        }

        // Bind matching Afterlight PBR material (with flipY = false textures!)
        const mappedMat = materials.glb[origMatName] ?? materials.glb.cathedral_stone;
        obj.material = mappedMat;
        obj.userData.origMatName = origMatName;
        primMeshes.push(obj);
      });

      loadedTemplates.set(filename, { root, primMeshes, wickCentroids });
      loadedModels++;
      onProgress?.(loadedModels, uniqueModels.length, filename);
    })
  );

  // Flame sprite pool for chandeliers & standing candelabras
  const flameTex = createCandleFlameTexture();
  const flameMat = new THREE.SpriteMaterial({
    map: flameTex,
    color: 0xffd27d,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.92,
  });
  const flameSprites = [];
  const heroRecords = new Map();
  let masterSwordRoot = null;

  // Instantiate all 66+ placed Blender hero assets with exact layout coordinates
  for (const p of placements) {
    const tpl = loadedTemplates.get(p.model);
    if (!tpl) continue;

    const instRoot = new THREE.Group();
    instRoot.name = p.key;
    instRoot.position.set(p.position[0], p.position[1], p.position[2]);
    instRoot.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    instRoot.scale.set(p.scale[0], p.scale[1], p.scale[2]);

    const instPrims = [];
    for (let i = 0; i < tpl.primMeshes.length; i++) {
      const srcMesh = tpl.primMeshes[i];
      // Lightweight BufferGeometry clone: shares position/normal/uv/index buffers on GPU
      // while allowing each instance to carry its own unique baked per-vertex aContactAO!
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
      mesh.castShadow = !isFoliage || p.model === 'courtyard_tree.glb';
      mesh.receiveShadow = p.model !== 'courtyard_tree.glb';
      mesh.userData.origMatName = srcMesh.userData.origMatName;

      instRoot.add(mesh);
      instPrims.push(mesh);
    }

    // Attach shimmering candle flame sprites to every extracted candle wick!
    if (tpl.wickCentroids.length > 0) {
      const isChandelier = p.model === 'wheel_chandelier.glb';
      for (let w = 0; w < tpl.wickCentroids.length; w++) {
        const wc = tpl.wickCentroids[w];
        const sp = new THREE.Sprite(flameMat);
        sp.position.copy(wc);
        const baseScale = isChandelier ? 0.24 : 0.16;
        sp.scale.set(baseScale * 0.78, baseScale * 1.25, 1);
        instRoot.add(sp);
        flameSprites.push({
          sprite: sp,
          baseScale,
          baseY: wc.y,
          phase: (w * 1.73 + p.position[0] * 3.1 + p.position[2] * 2.3),
        });
      }
    }

    group.add(instRoot);
    heroRecords.set(p.key, { placement: p, root: instRoot, prims: instPrims });
    if (p.key === 'master_sword_pedestal') masterSwordRoot = instRoot;
  }

  // Add 6 Pre-Simulated Verlet Royal Hyrule Banners
  const { group: bannersGroup, banners } = buildHyruleBanners(materials);
  group.add(bannersGroup);

  // Add 4,000 Instanced Micro-Debris Scree Pieces
  const screeGroup = buildTempleScree(materials);
  group.add(screeGroup);

  // Exact 1:1 Per-Vertex Baked Contact AO Binding from C++ GI v2!
  function bindContactAO(contactAO, manifest) {
    if (!contactAO || !manifest?.instances) return 0;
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
          console.warn(`[TempleProps] ContactAO vert mismatch on ${key}[${entry.primIndex}]: ${vc} vs ${entry.count}`);
          continue;
        }
        mesh.geometry.setAttribute('aContactAO', contactAO.createAttribute(entry.offset, entry.count));
        const alU = mesh.material?.userData?.afterlight?.uniforms;
        if (alU?.uContactAoStrength) {
          alU.uContactAoStrength.value = entry.matName === 'oak_dark' ? 0.72 : 1.0;
        }
        boundVerts += vc;
        boundPrims++;
      }
    }
    return { boundVerts, boundPrims };
  }

  function update(time, cameraPos) {
    // Organic candle flame flicker
    for (let i = 0; i < flameSprites.length; i++) {
      const f = flameSprites[i];
      const flick = 1.0 + 0.14 * Math.sin(time * 9.5 + f.phase) + 0.08 * Math.cos(time * 16.3 + f.phase * 1.7);
      const sx = f.baseScale * 0.78 * (0.94 + 0.12 * flick);
      const sy = f.baseScale * 1.25 * flick;
      f.sprite.scale.set(sx, sy, 1);
      f.sprite.position.y = f.baseY + (flick - 1.0) * 0.015;
    }

    // Subtle cathedral draft sway on hanging Royal Hyrule banners
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      b.mesh.rotation.x = Math.sin(time * 0.85 + b.seed) * 0.024 + Math.cos(time * 1.55 + b.seed * 0.5) * 0.010;
    }

    // Distance-cull micro-debris scree layers
    screeGroup.update(cameraPos);
  }

  function dispose() {
    flameTex.dispose();
    flameMat.dispose();
    screeGroup.dispose();
    for (const { root } of loadedTemplates.values()) {
      root.traverse((o) => {
        if (o.isMesh && o.geometry) o.geometry.dispose();
      });
    }
  }

  return {
    group,
    heroRecords,
    masterSwordRoot,
    screeGroup,
    banners,
    bindContactAO,
    update,
    dispose,
  };
}
