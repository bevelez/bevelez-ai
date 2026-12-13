// KOMOREBI v2 — Blender 4.5 Hero Props, 3x2 Maple Foliage UV Remapping, Per-Vertex Contact AO,
// Animated Koi Fish, Crystalline Tsukubai Spout Streams, High-Density Scree & Draped Onsen Towels.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScreeScatterer, createDrapedCloth } from '../engine/afterlight/scree-cloth.js';
import { loadGLBQueued } from '../engine/afterlight/net-queue.js';
import { GLB_PLACEMENTS, KOI_CONFIGS, LAYOUT } from './config.js';

const MODEL_BASE = './assets/komorebi-v2/models';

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

/**
 * Remaps each 9-vertex (3x3) foliage card in japanese_maple_tree.glb into a random cell
 * of the 3x2 maple_leaf_atlas.webp sprite sheet so every card renders ONE crisp autumn maple sprig!
 */
function remapMapleFoliageCardsUV(geometry, seed = 42) {
  const uvAttr = geometry.attributes?.uv;
  if (!uvAttr) return;
  const rng = mulberry32(seed);
  const vertCount = uvAttr.count;
  const vertsPerCard = 9;
  const cardCount = Math.floor(vertCount / vertsPerCard);
  const arr = new Float32Array(uvAttr.array.length);
  arr.set(uvAttr.array);

  for (let c = 0; c < cardCount; c++) {
    const cellIdx = Math.floor(rng() * 6);
    const col = cellIdx % 3;
    const row = Math.floor(cellIdx / 3);
    const flipU = rng() < 0.5;
    const base = c * vertsPerCard;
    for (let k = 0; k < vertsPerCard; k++) {
      const o = (base + k) * 2;
      let u = arr[o];
      let v = arr[o + 1];
      if (flipU) u = 1.0 - u;
      // Slight 2% inset avoids filtering bleeding from neighboring sprite cells
      arr[o]     = (col + 0.02 + u * 0.96) / 3.0;
      arr[o + 1] = (row + 0.02 + v * 0.96) / 2.0;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(arr, 2));
}

/**
 * Creates a single curved fallen maple leaf sprig quad mapped to one cell of the 3x2 atlas.
 */
function makeAtlasLeafGeo(cellIdx) {
  const geo = new THREE.PlaneGeometry(0.18, 0.18, 2, 2);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const curl = (x * x + z * z) * 1.45;
    pos.setY(i, 0.006 + curl);
  }
  const uv = geo.attributes.uv;
  const col = cellIdx % 3;
  const row = Math.floor(cellIdx / 3);
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = 1.0 - uv.getY(i); // flipY = false on glbMaple texture!
    uv.setXY(i, (col + 0.04 + u * 0.92) / 3.0, (row + 0.04 + v * 0.92) / 2.0);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a 3-frond arching fern rosette using the bottom row of bamboo_moss_atlas.webp (2x3 grid).
 */
function makeFernTuftGeo() {
  const fronds = 5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const rng = mulberry32(808);

  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const len = 0.44 + rng() * 0.24;
    const wid = 0.26 + rng() * 0.10;
    const lift = 0.24 + rng() * 0.16;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const rx = -sy, rz = cy;
    const col = f % 2; // bottom row (v in 0.02..0.32 with flipY=true -> bottom row of image!)

    const segs = 3;
    const baseV = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const d = t * len;
      const y = Math.sin(t * Math.PI * 0.78) * lift;
      const w = wid * 0.5;
      // Left & right edges of frond
      for (let side = -1; side <= 1; side += 2) {
        const lx = cy * d + rx * (side * w);
        const lz = sy * d + rz * (side * w);
        positions.push(lx, Math.max(0.01, y), lz);
        normals.push(cy * 0.25, 0.94, sy * 0.25);
        const u = (col + (side < 0 ? 0.06 : 0.94)) * 0.5;
        const v = 0.02 + t * 0.31; // bottom third of bamboo_moss_atlas.webp = lush ferns!
        uvs.push(u, v);
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = baseV + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an animated crystalline water stream tube pouring from a tsukubai bamboo spout
 * ([0, 0.453, 0.105] local) smoothly down into the granite stone basin ([0, 0.34, 0.165]).
 */
function createWaterStreamMesh() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.452, 0.105),
    new THREE.Vector3(0.0, 0.438, 0.140),
    new THREE.Vector3(0.0, 0.392, 0.158),
    new THREE.Vector3(0.0, 0.330, 0.166),
  ]);
  const geo = new THREE.TubeGeometry(curve, 14, 0.011, 8, false);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.2);
        float flow = sin(vUv.x * 26.0 - uTime * 15.0) * 0.5 + 0.5;
        float streak = sin(vUv.x * 42.0 - uTime * 23.0 + vUv.y * 6.2831) * 0.5 + 0.5;
        float sparkle = pow(flow * 0.65 + streak * 0.35, 2.2);
        vec3 col = mix(vec3(0.75, 0.90, 0.92), vec3(1.55, 1.42, 1.22), fres * 0.75 + sparkle * 0.45);
        float alpha = clamp(0.42 + fres * 0.42 + sparkle * 0.22, 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'TsukubaiWaterStream';
  return mesh;
}

/**
 * Loads all 11 Blender 4.5 .glb models, instantiates the hero scene props, binds per-vertex Contact AO,
 * creates animated Koi fish, Tsukubai pouring water streams, Scree debris + Fallen Maple Leaves + Ferns + Draped Cloth!
 */
export async function buildKomorebiProps(scene, materials, archData, opts = {}) {
  const loader = new GLTFLoader();
  const rootGroup = new THREE.Group();
  rootGroup.name = 'KomorebiBlenderProps';
  scene.add(rootGroup);

  // 1. Load all 11 unique GLBs politely through 503-proof queue
  const uniqueModels = [...new Set([...GLB_PLACEMENTS.map((p) => p.model), 'koi_fish'])];
  const templates = new Map();
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  let loadedModels = 0;

  await Promise.all(
    uniqueModels.map(async (modelName) => {
      const gltf = await loadGLBQueued(loader, `${MODEL_BASE}/${modelName}.glb`);
      templates.set(modelName, gltf.scene);
      loadedModels++;
      onProgress?.(loadedModels, uniqueModels.length, modelName);
    })
  );

  // Track placed meshes keyed by `${placement.id}::${meshName}` AND ordered list per placementId
  const contactTargetMap = new Map();
  const contactByPlacement = new Map();
  const swayingChochins = [];
  const waterStreamMats = [];
  const spoutWorldPositions = [];
  const lanternLights = [];

  // 2. Place every static Blender hero prop from GLB_PLACEMENTS
  for (let pi = 0; pi < GLB_PLACEMENTS.length; pi++) {
    const p = GLB_PLACEMENTS[pi];
    const tpl = templates.get(p.model);
    if (!tpl) continue;

    const clone = tpl.clone(true);
    clone.name = p.id;
    clone.position.set(p.pos[0], p.pos[1], p.pos[2]);
    clone.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    clone.scale.set(p.scale[0], p.scale[1], p.scale[2]);

    const placedMeshes = [];
    // Clone geometries so every instance owns its own world-baked aContactAO & maple UVs!
    let primIdx = 0;
    clone.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry = child.geometry.clone();

      const origMatName = child.material?.name ?? 'default';
      // Remap Japanese Maple foliage cards into the 3x2 maple_leaf_atlas.webp sprite sheet!
      if (p.model === 'japanese_maple_tree' && origMatName === 'maple_foliage_cards') {
        remapMapleFoliageCardsUV(child.geometry, 701 + pi * 131);
      }

      const customMat = materials.glb[origMatName];
      if (customMat) {
        child.material = customMat;
      }

      // Foliage cards & translucent shoji/lanterns cast crisp shadows!
      child.castShadow = origMatName !== 'lantern_flame_core';
      child.receiveShadow = origMatName !== 'lantern_flame_core' && origMatName !== 'washi_paper';

      const meshKey = `${p.id}::${child.name || `mesh_${primIdx}`}`;
      contactTargetMap.set(meshKey, child);
      placedMeshes.push(child);
      primIdx++;
    });
    contactByPlacement.set(p.id, placedMeshes);

    // Attach animated crystalline pouring water stream + basin water disc on tsukubai_kakehi!
    if (p.hasWaterSpout) {
      const stream = createWaterStreamMesh();
      clone.add(stream);
      waterStreamMats.push(stream.material);

      // Subtle reflective stone-basin water surface at local Y = 0.345
      const basinDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.19, 20),
        new THREE.MeshStandardMaterial({
          color: 0x162624,
          roughness: 0.08,
          metalness: 0.12,
          envMapIntensity: 1.4,
        })
      );
      basinDisc.rotation.x = -Math.PI * 0.5;
      basinDisc.position.set(0.0, 0.345, 0.075);
      clone.add(basinDisc);

      // Record world splash point for audio/ripples
      clone.updateMatrixWorld(true);
      const wp = new THREE.Vector3(0, 0.345, 0.16).applyMatrix4(clone.matrixWorld);
      spoutWorldPositions.push(wp);
    }

    // Track hanging Chochin paper lanterns + thin suspension cord to eave beam
    if (p.isChochin) {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.58, 6),
        materials.glb.lacquer_black
      );
      cord.position.set(0, 0.94, 0);
      clone.add(cord);
      swayingChochins.push({
        obj: clone,
        baseRotZ: p.rot[2],
        baseRotX: p.rot[0],
        phase: pi * 1.9,
      });
    }

    // Collect warm lantern light coordinates for atmosphere.js flickering PointLights
    if (p.isLantern || p.isChochin) {
      lanternLights.push({
        id: p.id,
        x: p.pos[0],
        y: p.pos[1] + (p.flameY ?? 0.8) * p.scale[1],
        z: p.pos[2],
        isChochin: Boolean(p.isChochin),
      });
    }

    rootGroup.add(clone);
  }

  // 3. Animated Swimming Nishikigoi Koi Fish (7 colorful koi gliding below the mirror koi pond!)
  const koiGroup = new THREE.Group();
  koiGroup.name = 'SwimmingKoi';
  const koiTemplate = templates.get('koi_fish');
  const koiInstances = [];

  if (koiTemplate) {
    for (let i = 0; i < KOI_CONFIGS.length; i++) {
      const cfg = KOI_CONFIGS[i];
      const koi = koiTemplate.clone(true);
      koi.scale.setScalar(cfg.scale);

      // Unique vivid Kohaku / Yamabuki / Sanke scale tint per underwater fish
      const underwaterKoiMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        roughness: 0.22,
        metalness: 0.08,
        emissive: new THREE.Color(cfg.color),
        emissiveIntensity: 0.18,
        side: THREE.DoubleSide,
      });

      koi.traverse((child) => {
        if (!child.isMesh) return;
        child.material = underwaterKoiMat;
        child.castShadow = false;
        child.receiveShadow = true;
      });

      koiGroup.add(koi);
      koiInstances.push({ obj: koi, cfg, lastRippleT: 0 });
    }
  }
  rootGroup.add(koiGroup);

  // 4. High-Density Organic Scree, 2,800+ Fallen Autumn Maple Leaves & Courtyard Ferns (scree-cloth.js!)
  const { pool, pond } = LAYOUT;
  const excludeWater = (x, z) => {
    // Exclude sunken onsen bath interior
    if (x > pool.minX - 0.15 && x < pool.maxX + 0.15 && z > pool.minZ - 0.15 && z < pool.maxZ + 0.15) return true;
    // Exclude raised tatami interior for pebbles (keep leaves on deck/courtyard!)
    if (x > 4.45 && z < 2.0) return true;
    // Exclude open koi pond water except near stepping stones/banks
    if (z > pond.minZ + 0.25 && z < pond.maxZ - 0.25 && x > -7.8 && x < 7.8) {
      if (x < -3.3 && z < 5.3) return false;
      if (x > 4.7 && z < 4.8) return false;
      if (x > 4.9 && z > 7.7) return false;
      if (x < -4.5 && z > 8.7) return false;
      return true;
    }
    return false;
  };

  // Sample ground height cleanly for scree & fallen leaves (+10mm lift prevents deck/terrace z-fighting!)
  const sampleScreeY = (x, z) => {
    const fy = archData.sampleFloorY(x, z);
    return Math.max(0.015, fy + 0.010);
  };

  const leafAnchors = [
    // Dense crimson carpet beneath the 3 hero Japanese maple trees!
    { type: 'pile', x: -5.75, z: 5.15, radius: 4.8, height: 0.015, y: 0.14, weight: 4.2 },
    { type: 'pile', x:  6.35, z: 8.35, radius: 4.6, height: 0.015, y: 0.14, weight: 3.8 },
    { type: 'pile', x: -5.10, z: 13.4, radius: 4.4, height: 0.015, y: 0.34, weight: 3.2 },
    // Courtyard entry apron, tsukubai garden, and sanctuary Torii terrace
    { type: 'rect', minX: -8.0, maxX: 8.0, minZ: 1.8, maxZ: 3.65, y: 0.14, weight: 2.2 },
    { type: 'rect', minX: -9.8, maxX: 9.8, minZ: 10.7, maxZ: 16.5, y: 0.34, weight: 2.8 },
    // Wind-blown fallen maple leaves drifting inside the open bathhouse veranda threshold!
    { type: 'rect', minX: -7.8, maxX: 4.0, minZ: -1.1, maxZ: 2.1, y: 0.24, weight: 1.4 },
    { type: 'wall', x0: -8.5, z0: -8.5, x1: -8.5, z1: 2.0, normalX: 1, normalZ: 0, spread: 1.8, y: 0.24, weight: 0.8 },
  ];

  // 6 instanced maple leaf layers (1 per sprite cell of maple_leaf_atlas.webp -> 2,880 total leaves!)
  const leafConfigs = [];
  for (let cell = 0; cell < 6; cell++) {
    leafConfigs.push({
      name: `fallen_maple_leaves_${cell}`,
      geometry: makeAtlasLeafGeo(cell),
      material: materials.extras.fallenLeaves,
      count: 480,
      seed: 1000 + cell * 197,
      anchors: leafAnchors,
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.55,
      scaleMax: 1.38,
      tiltMax: 0.09,
      colorJitter: 0.12,
      castShadow: false,
      receiveShadow: true,
      maxDistance: 36,
    });
  }

  // Plus ~220 floating crimson maple leaves resting softly right on the koi pond mirror surface!
  const floatingLeafAnchors = [
    { type: 'rect', minX: -6.8, maxX: 6.8, minZ: 3.9, maxZ: 10.2, y: 0.008, weight: 1.0 },
  ];
  const excludeDryLandForPond = (x, z) => {
    const fy = archData.sampleFloorY(x, z);
    return fy > -0.15; // only place on open koi pond water!
  };
  leafConfigs.push({
    name: 'floating_pond_leaves',
    geometry: makeAtlasLeafGeo(1),
    material: materials.extras.fallenLeaves,
    count: 220,
    seed: 2222,
    anchors: floatingLeafAnchors,
    exclude: excludeDryLandForPond,
    sampleHeight: () => 0.014,
    scaleMin: 0.58,
    scaleMax: 1.15,
    tiltMax: 0.02,
    colorJitter: 0.14,
    castShadow: false,
    receiveShadow: true,
    maxDistance: 32,
  });

  // 1,600+ Wet Volcanic Basalt Pebbles, Stone Scree & Fallen Shikkui Plaster Flakes along walls & plinths!
  const wallAndEdgeAnchors = [
    // Bathhouse perimeter walls & pool coping base
    { type: 'wall', x0: -8.55, z0: -8.6, x1: -8.55, z1: 2.0, normalX: 1, normalZ: 0, spread: 1.25, y: 0.24, weight: 1.8 },
    { type: 'wall', x0: -8.5, z0: -8.75, x1: 4.2, z1: -8.75, normalX: 0, normalZ: 1, spread: 1.15, y: 0.24, weight: 1.4 },
    // Courtyard perimeter plaster walls & moss garden banks
    { type: 'wall', x0: -10.6, z0: 2.2, x1: -10.6, z1: 16.8, normalX: 1, normalZ: 0, spread: 2.2, y: 0.14, weight: 2.6 },
    { type: 'wall', x0:  10.6, z0: 2.2, x1:  10.6, z1: 16.8, normalX: -1, normalZ: 0, spread: 2.2, y: 0.14, weight: 2.6 },
    { type: 'wall', x0: -10.6, z0: 16.8, x1: 10.6, z1: 16.8, normalX: 0, normalZ: -1, spread: 2.4, y: 0.34, weight: 2.4 },
    // Tsukubai & Lantern stone bases
    { type: 'plinth', x: -4.05, z: 2.75, radius: 0.55, spread: 1.45, y: 0.14, weight: 1.8 },
    { type: 'plinth', x: -2.85, z: 11.45, radius: 0.45, spread: 1.20, y: 0.34, weight: 1.2 },
    { type: 'plinth', x:  2.85, z: 11.45, radius: 0.45, spread: 1.20, y: 0.34, weight: 1.2 },
    { type: 'plinth', x: -5.75, z: 5.15, radius: 0.65, spread: 2.0, y: 0.14, weight: 1.6 },
    { type: 'plinth', x:  6.35, z: 8.35, radius: 0.65, spread: 2.0, y: 0.14, weight: 1.6 },
  ];

  const debrisConfigs = [
    ...leafConfigs,
    {
      name: 'wet_volcanic_pebbles',
      kind: 'pebble',
      material: materials.extras.wetPebbles,
      count: 1150,
      seed: 3301,
      anchors: wallAndEdgeAnchors,
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.65,
      scaleMax: 1.85,
      tiltMax: 0.30,
      colorJitter: 0.16,
      castShadow: false,
      receiveShadow: true,
      maxDistance: 32,
    },
    {
      name: 'moss_stone_chunks',
      kind: 'rubbleChunk',
      material: materials.extras.mossChunks,
      count: 260,
      seed: 4409,
      anchors: wallAndEdgeAnchors,
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.55,
      scaleMax: 1.55,
      tiltMax: 0.38,
      colorJitter: 0.14,
      castShadow: true,
      receiveShadow: true,
      maxDistance: 30,
    },
    {
      name: 'fallen_shikkui_plaster_flakes',
      kind: 'plasterFlake',
      material: materials.extras.plasterChips,
      count: 340,
      seed: 5517,
      anchors: wallAndEdgeAnchors.slice(0, 5),
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.60,
      scaleMax: 1.45,
      tiltMax: 0.08,
      colorJitter: 0.10,
      castShadow: false,
      receiveShadow: true,
      maxDistance: 28,
    },
    // 180 Lush Forest Fern Tufts nestled around tsukubai, maple roots, lanterns & mossy garden banks!
    {
      name: 'courtyard_fern_tufts',
      geometry: makeFernTuftGeo(),
      material: materials.extras.fernFoliage,
      count: 185,
      seed: 6623,
      anchors: [
        { type: 'plinth', x: -4.05, z: 2.75, radius: 0.52, spread: 1.65, y: 0.14, weight: 2.4 },
        { type: 'plinth', x: -5.75, z: 5.15, radius: 0.65, spread: 2.45, y: 0.14, weight: 2.8 },
        { type: 'plinth', x:  6.35, z: 8.35, radius: 0.65, spread: 2.45, y: 0.14, weight: 2.8 },
        { type: 'plinth', x: -5.10, z: 13.4, radius: 0.60, spread: 2.30, y: 0.34, weight: 2.2 },
        { type: 'wall', x0: -10.5, z0: 2.5, x1: -10.5, z1: 16.5, normalX: 1, normalZ: 0, spread: 1.85, y: 0.14, weight: 2.4 },
        { type: 'wall', x0:  10.5, z0: 2.5, x1:  10.5, z1: 16.5, normalX: -1, normalZ: 0, spread: 1.85, y: 0.14, weight: 2.4 },
        { type: 'wall', x0: -10.2, z0: 16.7, x1: -2.4, z1: 16.7, normalX: 0, normalZ: -1, spread: 1.80, y: 0.34, weight: 1.5 },
        { type: 'wall', x0:   2.4, z0: 16.7, x1: 10.2, z1: 16.7, normalX: 0, normalZ: -1, spread: 1.80, y: 0.34, weight: 1.5 },
      ],
      exclude: excludeWater,
      sampleHeight: sampleScreeY,
      scaleMin: 0.72,
      scaleMax: 1.48,
      tiltMax: 0.14,
      colorJitter: 0.14,
      castShadow: true,
      receiveShadow: true,
      maxDistance: 36,
    },
  ];

  const screeGroup = createScreeScatterer(debrisConfigs);
  rootGroup.add(screeGroup);

  // 5. Offline Verlet-Simulated Draped Woven Onsen Linen Towels (scree-cloth.js!)
  // Towel 1: Draped organically over Hinoki Stool 1 beside the steaming onsen pool coping (2.65, 0.24, -0.32)!
  const towelStool = createDrapedCloth({
    name: 'OnsenLinenTowel_Stool',
    width: 0.56,
    depth: 0.42,
    segX: 22,
    segZ: 18,
    startY: 0.36,
    material: materials.extras.linenTowel,
    seed: 314,
    steps: 190,
    colliders: [
      { type: 'box', cx: 0, cy: 0.14, cz: 0, width: 0.36, height: 0.28, depth: 0.24, padding: 0.012 },
      { type: 'floor', y: 0.0, padding: 0.008 },
    ],
  });
  towelStool.position.set(2.65, 0.24, -0.32);
  towelStool.rotation.y = -0.28;
  rootGroup.add(towelStool);

  // Towel 2: Draped softly over the elevated Engawa wooden balustrade rail (4.55, 0.56, -7.0)!
  const towelRail = createDrapedCloth({
    name: 'OnsenLinenTowel_EngawaRail',
    width: 0.48,
    depth: 0.74,
    segX: 20,
    segZ: 24,
    startY: 0.86,
    material: materials.extras.linenTowel,
    seed: 628,
    steps: 200,
    colliders: [
      { type: 'box', cx: 0, cy: 0.72, cz: 0, width: 0.18, height: 0.09, depth: 1.8, padding: 0.012 },
      { type: 'floor', y: 0.0, padding: 0.01 },
    ],
  });
  towelRail.position.set(4.55, 0.56, -6.95);
  rootGroup.add(towelRail);

  /**
   * Binds exact baked per-vertex Contact AO (contact_ao.bin.gz + contact_manifest.json)
   * onto every static Blender .glb hero prop mesh & volume-lit boulder mesh!
   */
  function applyContactAO(contactAO, manifest, extraNamedMeshes = []) {
    if (!contactAO || !manifest?.entries) return 0;
    const lookup = new Map(contactTargetMap);
    for (const m of extraNamedMeshes) {
      if (m?.name) lookup.set(m.name, m);
    }

    const usedMeshes = new Set();
    let boundCount = 0;
    for (const entry of manifest.entries) {
      let mesh = lookup.get(entry.key);
      // Fallback: match by placement ID + exact vertex count if GLTFLoader sanitized mesh name
      if (!mesh || usedMeshes.has(mesh)) {
        const sep = entry.key.indexOf('::');
        if (sep > 0) {
          const pId = entry.key.slice(0, sep);
          const list = contactByPlacement.get(pId);
          if (list) {
            mesh = list.find((m) => !usedMeshes.has(m) && m.geometry?.attributes?.position?.count === entry.count);
          }
        }
      }
      if (!mesh?.geometry?.attributes?.position) continue;
      const vc = mesh.geometry.attributes.position.count;
      if (vc !== entry.count) continue;
      if (entry.offset + vc > contactAO.count) continue;

      usedMeshes.add(mesh);
      mesh.geometry.setAttribute('aContactAO', contactAO.createAttribute(entry.offset, vc));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const al = mat?.userData?.afterlight;
        const u = al?.uniforms;
        if (u?.uContactAoStrength) {
          u.uContactAoStrength.value = al.opts?.contactAoStrength ?? 1.0;
        }
      }
      boundCount++;
    }
    return boundCount;
  }

  /**
   * Per-frame animation update: swimming koi fish, swaying chochin lanterns, flowing tsukubai streams,
   * and scree distance culling!
   */
  function update(time, cameraPos, addWaterRipple = null) {
    // 1. Animate pouring crystalline bamboo water streams
    for (let i = 0; i < waterStreamMats.length; i++) {
      waterStreamMats[i].uniforms.uTime.value = time;
    }

    // 2. Gentle Kyoto mountain breeze sway on hanging chochin lanterns
    for (let i = 0; i < swayingChochins.length; i++) {
      const c = swayingChochins[i];
      c.obj.rotation.z = c.baseRotZ + Math.sin(time * 1.15 + c.phase) * 0.032;
      c.obj.rotation.x = c.baseRotX + Math.cos(time * 0.85 + c.phase * 1.3) * 0.022;
    }

    // 3. Smoothly swimming Nishikigoi koi fish beneath the pond surface (+ subtle wake ripples!)
    for (let i = 0; i < koiInstances.length; i++) {
      const k = koiInstances[i];
      const { cx, cz, rx, rz, y, speed, phase } = k.cfg;
      const ang = time * speed + phase;
      const x = cx + Math.cos(ang) * rx;
      const z = cz + Math.sin(ang) * rz;
      const dx = -Math.sin(ang) * rx * speed;
      const dz =  Math.cos(ang) * rz * speed;
      const heading = Math.atan2(dx, dz); // +Z forward!

      k.obj.position.set(x, y + Math.sin(time * 1.4 + phase) * 0.014, z);
      // Graceful carp body swim wiggle
      k.obj.rotation.set(
        Math.sin(time * 2.2 + phase) * 0.03,
        heading + Math.sin(time * 5.2 + phase) * 0.085,
        Math.sin(time * 2.6 + phase) * 0.04
      );

      if (addWaterRipple && time - k.lastRippleT > 2.4 + (i % 3) * 0.6) {
        k.lastRippleT = time;
        addWaterRipple(x, z, 0.28);
      }
    }

    // 4. Distance culling on scree layers
    screeGroup.update(cameraPos);
  }

  return {
    rootGroup,
    screeGroup,
    lanternLights,
    spoutWorldPositions,
    applyContactAO,
    update,
  };
}
