// roads/v2-assets.js — High-Fidelity Headless Blender 4.5 GLB & PBR WebP Texture Suite
// Shared loader (with concurrency-limited queue, URL deduplication & automatic retry),
// PBR material binder, foliage atlas accent builder & draw-call merger for Night Drive v2

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeSimpleGeometries } from './gi-nightdrive.js';

const V2_TEX_BASE = './assets/night-drive-v2/tex/';
const V2_MODEL_BASE = './assets/night-drive-v2/models/';

function makeSolidFallback(THREE, rgba, isSRGB = false) {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads all 18 high-res `.webp` PBR textures in `assets/night-drive-v2/tex/`
 * through a concurrency-limited ImageBitmap/Image loader queue (max 4 in-flight + 3 retries)
 * with URL deduplication so local HTTP servers and mobile networks never drop sockets.
 */
export function createNightDriveV2Assets({ THREE, renderer, onSkyReady = null }) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const gltfLoader = new GLTFLoader();

  // Deduplicated Image loader with concurrency cap & exponential retry
  const MAX_CONCURRENT_IMAGES = 4;
  let activeImageLoads = 0;
  const imageQueue = [];
  const imageWaiters = new Map(); // filename -> { img, listeners[] }

  function pumpImageQueue() {
    while (activeImageLoads < MAX_CONCURRENT_IMAGES && imageQueue.length > 0) {
      const job = imageQueue.shift();
      activeImageLoads++;
      startImageJob(job);
    }
  }

  function startImageJob(job) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      activeImageLoads--;
      const entry = imageWaiters.get(job.filename);
      if (entry) {
        entry.img = img;
        const cbs = entry.listeners.splice(0);
        for (const cb of cbs) cb(img);
      }
      pumpImageQueue();
    };
    img.onerror = () => {
      activeImageLoads--;
      if (job.attempt < 3) {
        const delay = 180 * (job.attempt + 1);
        setTimeout(() => {
          imageQueue.push({ filename: job.filename, attempt: job.attempt + 1 });
          pumpImageQueue();
        }, delay);
      } else {
        console.warn(`[NightDrive v2] Texture notice (${job.filename}): load failed after retries`);
      }
      pumpImageQueue();
    };
    img.src = V2_TEX_BASE + job.filename;
  }

  function requestImage(filename, cb) {
    let entry = imageWaiters.get(filename);
    if (entry) {
      if (entry.img) {
        cb(entry.img);
      } else {
        entry.listeners.push(cb);
      }
      return;
    }
    entry = { img: null, listeners: [cb] };
    imageWaiters.set(filename, entry);
    imageQueue.push({ filename, attempt: 0 });
    pumpImageQueue();
  }

  // Create a ready-to-bind THREE.Texture (leaves image unset until WebP arrives so WebGL2
  // allocates texStorage2D ONCE at full native resolution — zero GL_INVALID_VALUE 1281!)
  function createQueuedTexture(filename, {
    srgb = false,
    flipY = false,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    repeatX = 1,
    repeatY = 1,
    onLoad = null
  } = {}) {
    const tex = new THREE.Texture();
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.flipY = flipY;
    tex.wrapS = wrapS;
    tex.wrapT = wrapT;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;

    requestImage(filename, (img) => {
      tex.image = img;
      tex.needsUpdate = true;
      if (onLoad) onLoad(tex);
    });

    return tex;
  }

  // Priority 1: Asphalt maps (visible immediately on every single road mode!)
  const asphaltAlbedo = createQueuedTexture('la_asphalt_albedo.webp', {
    srgb: true, flipY: true, placeholderRgba: [54, 54, 60, 255]
  });
  const asphaltNormal = createQueuedTexture('la_asphalt_albedo-n.webp', {
    srgb: false, flipY: true, placeholderRgba: [128, 128, 255, 255]
  });
  const asphaltRough = createQueuedTexture('la_asphalt_albedo-r.webp', {
    srgb: false, flipY: true, placeholderRgba: [204, 204, 204, 255]
  });
  const asphaltPuddle = createQueuedTexture('la_asphalt_puddle_mask.webp', {
    srgb: false, flipY: true, placeholderRgba: [36, 36, 36, 255]
  });

  // Priority 2: Photorealistic Dusk & Sunset Panoramic Cloud Sky Maps (v=0 horizon, v=1 zenith)
  const laDuskSky = createQueuedTexture('la_dusk_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [48, 24, 56, 255],
    onLoad: (t) => onSkyReady && onSkyReady(3, t)
  });
  const mojaveSunsetSky = createQueuedTexture('mojave_sunset_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [72, 34, 28, 255],
    onLoad: (t) => onSkyReady && onSkyReady(4, t)
  });

  // Priority 3: Architectural Concrete & Palm Foliage (Mode 1 Outrun + Mode 4 The Drive)
  const concreteAlbedo = createQueuedTexture('viaduct_concrete.webp', {
    srgb: true, flipY: false, repeatX: 2.0, repeatY: 2.0, placeholderRgba: [145, 140, 134, 255]
  });
  const concreteNormal = createQueuedTexture('viaduct_concrete-n.webp', {
    srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0, placeholderRgba: [128, 128, 255, 255]
  });
  const concreteRough = createQueuedTexture('viaduct_concrete-r.webp', {
    srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0, placeholderRgba: [215, 215, 215, 255]
  });

  // Shares the exact same underlying deduplicated image load w/ 2x1 barrier repeat!
  const barrierConcreteAlbedo = createQueuedTexture('viaduct_concrete.webp', {
    srgb: true, flipY: false, repeatX: 2.0, repeatY: 1.0, placeholderRgba: [130, 124, 138, 255]
  });
  const barrierConcreteNormal = createQueuedTexture('viaduct_concrete-n.webp', {
    srgb: false, flipY: false, repeatX: 2.0, repeatY: 1.0, placeholderRgba: [128, 128, 255, 255]
  });
  const barrierConcreteRough = createQueuedTexture('viaduct_concrete-r.webp', {
    srgb: false, flipY: false, repeatX: 2.0, repeatY: 1.0, placeholderRgba: [215, 215, 215, 255]
  });

  const palmAtlasAlbedo = createQueuedTexture('palm_frond_atlas.webp', {
    srgb: true,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [48, 86, 36, 0]
  });
  const palmAtlasNormal = createQueuedTexture('palm_frond_atlas-n.webp', {
    srgb: false,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [128, 128, 255, 255]
  });
  const palmAtlasRough = createQueuedTexture('palm_frond_atlas-r.webp', {
    srgb: false,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [168, 168, 168, 255]
  });

  // Priority 4: Mojave Sandstone & Joshua Tree Foliage (Mode 5 Windmill)
  const sandstoneAlbedo = createQueuedTexture('desert_sandstone.webp', {
    srgb: true, flipY: false, repeatX: 2.2, repeatY: 2.2, placeholderRgba: [152, 92, 66, 255]
  });
  const sandstoneNormal = createQueuedTexture('desert_sandstone-n.webp', {
    srgb: false, flipY: false, repeatX: 2.2, repeatY: 2.2, placeholderRgba: [128, 128, 255, 255]
  });
  const sandstoneRough = createQueuedTexture('desert_sandstone-r.webp', {
    srgb: false, flipY: false, repeatX: 2.2, repeatY: 2.2, placeholderRgba: [228, 228, 228, 255]
  });

  // Shares the exact same deduplicated sandstone image load w/ wide dune floor tiling!
  const desertFloorAlbedo = createQueuedTexture('desert_sandstone.webp', {
    srgb: true, flipY: true, repeatX: 16, repeatY: 16, placeholderRgba: [132, 84, 58, 255]
  });
  const desertFloorNormal = createQueuedTexture('desert_sandstone-n.webp', {
    srgb: false, flipY: true, repeatX: 16, repeatY: 16, placeholderRgba: [128, 128, 255, 255]
  });
  const desertFloorRough = createQueuedTexture('desert_sandstone-r.webp', {
    srgb: false, flipY: true, repeatX: 16, repeatY: 16, placeholderRgba: [232, 232, 232, 255]
  });

  const joshuaAtlasAlbedo = createQueuedTexture('joshua_foliage_atlas.webp', {
    srgb: true,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [68, 96, 46, 0]
  });
  const joshuaAtlasNormal = createQueuedTexture('joshua_foliage_atlas-n.webp', {
    srgb: false,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [128, 128, 255, 255]
  });
  const joshuaAtlasRough = createQueuedTexture('joshua_foliage_atlas-r.webp', {
    srgb: false,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [184, 184, 184, 255]
  });

  const textures = {
    asphalt: {
      albedo: asphaltAlbedo,
      normal: asphaltNormal,
      rough: asphaltRough,
      puddle: asphaltPuddle
    },
    concrete: {
      albedo: concreteAlbedo,
      normal: concreteNormal,
      rough: concreteRough
    },
    barrierConcrete: {
      albedo: barrierConcreteAlbedo,
      normal: barrierConcreteNormal,
      rough: barrierConcreteRough
    },
    sandstone: {
      albedo: sandstoneAlbedo,
      normal: sandstoneNormal,
      rough: sandstoneRough
    },
    desertFloor: {
      albedo: desertFloorAlbedo,
      normal: desertFloorNormal,
      rough: desertFloorRough
    },
    palmAtlas: {
      albedo: palmAtlasAlbedo,
      normal: palmAtlasNormal,
      rough: palmAtlasRough
    },
    joshuaAtlas: {
      albedo: joshuaAtlasAlbedo,
      normal: joshuaAtlasNormal,
      rough: joshuaAtlasRough
    },
    skies: {
      laDusk: laDuskSky,
      mojaveSunset: mojaveSunsetSky
    },
    fallbacks: {
      neutralNormal: makeSolidFallback(THREE, [128, 128, 255, 255], false),
      neutralRough: makeSolidFallback(THREE, [200, 200, 200, 255], false)
    }
  };

  // Shared high-fidelity PBR materials for the 7 Blender 4.5 roadside GLBs
  const sharedMaterials = {
    palm_trunk: new THREE.MeshStandardMaterial({
      name: 'palm_trunk',
      color: new THREE.Color('#5a4636'),
      normalMap: sandstoneNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: sandstoneRough,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.35
    }),
    palm_skirt: new THREE.MeshStandardMaterial({
      name: 'palm_skirt',
      color: new THREE.Color('#6b4d2e'),
      normalMap: sandstoneNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.25
    }),
    palm_fronds: new THREE.MeshStandardMaterial({
      name: 'palm_fronds',
      color: new THREE.Color('#3b642c'),
      emissive: new THREE.Color('#142410'),
      emissiveIntensity: 0.35,
      roughness: 0.58,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.55
    }),
    palm_fan_cards: new THREE.MeshStandardMaterial({
      name: 'palm_fan_cards',
      map: palmAtlasAlbedo,
      normalMap: palmAtlasNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: palmAtlasRough,
      roughness: 0.62,
      metalness: 0.0,
      alphaTest: 0.38,
      transparent: false,
      side: THREE.DoubleSide,
      color: new THREE.Color('#b8cc9e'),
      emissive: new THREE.Color('#182814'),
      emissiveIntensity: 0.28,
      envMapIntensity: 0.50
    }),

    viaduct_concrete: new THREE.MeshStandardMaterial({
      name: 'viaduct_concrete',
      map: concreteAlbedo,
      normalMap: concreteNormal,
      normalScale: new THREE.Vector2(0.90, 0.90),
      roughnessMap: concreteRough,
      color: new THREE.Color('#cfc6be'),
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.32
    }),
    viaduct_steel: new THREE.MeshStandardMaterial({
      name: 'viaduct_steel',
      color: new THREE.Color('#a4acb8'),
      roughness: 0.34,
      metalness: 0.86,
      envMapIntensity: 0.92
    }),
    viaduct_lamp_pole: new THREE.MeshStandardMaterial({
      name: 'lamp_pole',
      color: new THREE.Color('#363b45'),
      roughness: 0.38,
      metalness: 0.80,
      envMapIntensity: 0.78
    }),
    viaduct_lamp_glow: new THREE.MeshStandardMaterial({
      name: 'lamp_glow',
      color: new THREE.Color('#fff0c8'),
      emissive: new THREE.Color('#ffbe5e'),
      emissiveIntensity: 2.35,
      roughness: 0.14,
      metalness: 0.0
    }),

    gantry_steel: new THREE.MeshStandardMaterial({
      name: 'gantry_steel',
      color: new THREE.Color('#747d88'),
      roughness: 0.42,
      metalness: 0.82,
      envMapIntensity: 0.82
    }),
    gantry_lamp: new THREE.MeshStandardMaterial({
      name: 'gantry_lamp',
      color: new THREE.Color('#fff4d8'),
      emissive: new THREE.Color('#ffe09e'),
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.0
    }),

    joshua_bark: new THREE.MeshStandardMaterial({
      name: 'joshua_bark',
      color: new THREE.Color('#5a4332'),
      normalMap: sandstoneNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: sandstoneRough,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.25
    }),
    joshua_foliage: new THREE.MeshStandardMaterial({
      name: 'joshua_foliage',
      color: new THREE.Color('#5a753a'),
      emissive: new THREE.Color('#1d2610'),
      emissiveIntensity: 0.30,
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.40
    }),
    joshua_rosette_cards: new THREE.MeshStandardMaterial({
      name: 'joshua_rosette_cards',
      map: joshuaAtlasAlbedo,
      normalMap: joshuaAtlasNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: joshuaAtlasRough,
      roughness: 0.72,
      metalness: 0.0,
      alphaTest: 0.40,
      transparent: false,
      side: THREE.DoubleSide,
      color: new THREE.Color('#c8d4a6'),
      emissive: new THREE.Color('#1c2210'),
      emissiveIntensity: 0.26,
      envMapIntensity: 0.35
    }),
    desert_sandstone: new THREE.MeshStandardMaterial({
      name: 'desert_sandstone',
      map: sandstoneAlbedo,
      normalMap: sandstoneNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: sandstoneRough,
      color: new THREE.Color('#d49e80'),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.24
    }),

    turbine_white: new THREE.MeshStandardMaterial({
      name: 'turbine_white',
      color: new THREE.Color('#ebe4dc'),
      roughness: 0.34,
      metalness: 0.06,
      envMapIntensity: 0.68
    }),
    turbine_steel: new THREE.MeshStandardMaterial({
      name: 'turbine_steel',
      color: new THREE.Color('#666d76'),
      roughness: 0.42,
      metalness: 0.82,
      envMapIntensity: 0.78
    }),
    turbine_beacon: new THREE.MeshStandardMaterial({
      name: 'turbine_beacon',
      color: new THREE.Color('#ff3824'),
      emissive: new THREE.Color('#ff1c10'),
      emissiveIntensity: 2.6,
      roughness: 0.16,
      metalness: 0.0
    }),

    outrun_barrier: new THREE.MeshStandardMaterial({
      name: 'barrier_concrete',
      map: barrierConcreteAlbedo,
      normalMap: barrierConcreteNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: barrierConcreteRough,
      color: new THREE.Color('#746c86'),
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.34
    }),
    outrun_lamp_pole: new THREE.MeshStandardMaterial({
      name: 'outrun_lamp_pole',
      color: new THREE.Color('#282b3b'),
      roughness: 0.32,
      metalness: 0.84,
      envMapIntensity: 0.86
    }),
    outrun_lamp_glow: new THREE.MeshStandardMaterial({
      name: 'outrun_lamp_glow',
      color: new THREE.Color('#ffe4c4'),
      emissive: new THREE.Color('#ff9d56'),
      emissiveIntensity: 2.15,
      roughness: 0.14,
      metalness: 0.0
    })
  };

  function buildPalmCrownFanAccents() {
    const geos = [];
    const crownCenter = new THREE.Vector3(1.06, 13.78, 0.18);
    const numCards = 6;
    for (let i = 0; i < numCards; i++) {
      const ang = (i / numCards) * Math.PI * 2 + 0.35;
      const col = i % 2;
      const row = Math.floor(i / 2) % 2;
      const u0 = col * 0.5 + 0.015;
      const u1 = (col + 1) * 0.5 - 0.015;
      const v0 = row * 0.5 + 0.015;
      const v1 = (row + 1) * 0.5 - 0.015;

      const card = new THREE.PlaneGeometry(2.45, 2.45, 2, 2);
      const pos = card.attributes.position;
      for (let vi = 0; vi < pos.count; vi++) {
        const px = pos.getX(vi);
        const py = pos.getY(vi);
        const r2 = px * px + py * py;
        pos.setZ(vi, -r2 * 0.12);
      }
      card.computeVertexNormals();

      const uv = card.attributes.uv;
      for (let vi = 0; vi < uv.count; vi++) {
        const ou = uv.getX(vi);
        const ov = 1.0 - uv.getY(vi);
        uv.setXY(vi, u0 + ou * (u1 - u0), v0 + ov * (v1 - v0));
      }

      const m = new THREE.Matrix4();
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.68 - (i % 2) * 0.24);
      const q = qYaw.multiply(qPitch);
      const radial = new THREE.Vector3(Math.sin(ang) * 1.35, -0.05 + (i % 2) * 0.42, Math.cos(ang) * 1.35);
      m.compose(crownCenter.clone().add(radial), q, new THREE.Vector3(1, 1, 1));
      card.applyMatrix4(m);
      geos.push(card);
    }
    const merged = mergeSimpleGeometries(THREE, geos);
    const mesh = new THREE.Mesh(merged, sharedMaterials.palm_fan_cards);
    mesh.name = 'PalmCrownFanAccents';
    return mesh;
  }

  function buildJoshuaRosetteAccents() {
    const geos = [];
    const tips = [
      { x: -1.78, y: 5.85, z: 0.22, s: 1.45, qIdx: 0 },
      { x: 1.62, y: 5.55, z: -0.35, s: 1.40, qIdx: 1 },
      { x: 0.15, y: 6.18, z: 0.42, s: 1.50, qIdx: 2 },
      { x: -0.62, y: 4.85, z: -0.68, s: 1.25, qIdx: 3 }
    ];
    for (const tip of tips) {
      const col = tip.qIdx % 2;
      const row = Math.floor(tip.qIdx / 2) % 2;
      const u0 = col * 0.5 + 0.015;
      const u1 = (col + 1) * 0.5 - 0.015;
      const v0 = row * 0.5 + 0.015;
      const v1 = (row + 1) * 0.5 - 0.015;

      for (const yaw of [0.25, Math.PI * 0.5 + 0.25]) {
        const card = new THREE.PlaneGeometry(tip.s, tip.s);
        const uv = card.attributes.uv;
        for (let vi = 0; vi < uv.count; vi++) {
          const ou = uv.getX(vi);
          const ov = 1.0 - uv.getY(vi);
          uv.setXY(vi, u0 + ou * (u1 - u0), v0 + ov * (v1 - v0));
        }
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(tip.x, tip.y, tip.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
          new THREE.Vector3(1, 1, 1)
        );
        card.applyMatrix4(m);
        geos.push(card);
      }
    }
    const merged = mergeSimpleGeometries(THREE, geos);
    const mesh = new THREE.Mesh(merged, sharedMaterials.joshua_rosette_cards);
    mesh.name = 'JoshuaRosetteAccents';
    return mesh;
  }

  // GLB template cache & loader with retry
  const modelCache = new Map();
  const pendingLoads = new Map();

  function applyDefaultMaterialsToModel(key, sceneRoot) {
    sceneRoot.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mName = (child.material.name || '').toLowerCase();

      if (key === 'la_palm_tree') {
        if (mName === 'palm_trunk') child.material = sharedMaterials.palm_trunk;
        else if (mName === 'palm_skirt') child.material = sharedMaterials.palm_skirt;
        else if (mName === 'palm_fronds') child.material = sharedMaterials.palm_fronds;
      } else if (key === 'la_viaduct_bay') {
        if (mName === 'viaduct_concrete') child.material = sharedMaterials.viaduct_concrete;
        else if (mName === 'viaduct_steel') child.material = sharedMaterials.viaduct_steel;
        else if (mName === 'lamp_pole') child.material = sharedMaterials.viaduct_lamp_pole;
        else if (mName === 'lamp_glow') child.material = sharedMaterials.viaduct_lamp_glow;
      } else if (key === 'la_highway_gantry') {
        if (mName === 'gantry_steel') child.material = sharedMaterials.gantry_steel;
        else if (mName === 'gantry_lamp') child.material = sharedMaterials.gantry_lamp;
      } else if (key === 'mojave_joshua_tree') {
        if (mName === 'joshua_bark') child.material = sharedMaterials.joshua_bark;
        else if (mName === 'joshua_foliage') child.material = sharedMaterials.joshua_foliage;
      } else if (key === 'mojave_boulder_cluster') {
        if (mName === 'desert_sandstone') child.material = sharedMaterials.desert_sandstone;
      } else if (key === 'wind_turbine_modern') {
        if (mName === 'turbine_white') child.material = sharedMaterials.turbine_white;
        else if (mName === 'turbine_steel') child.material = sharedMaterials.turbine_steel;
        else if (mName === 'turbine_beacon') child.material = sharedMaterials.turbine_beacon;
      } else if (key === 'outrun_highway_lamp') {
        if (mName === 'barrier_concrete') child.material = sharedMaterials.outrun_barrier;
        else if (mName === 'lamp_pole') child.material = sharedMaterials.outrun_lamp_pole;
        else if (mName === 'lamp_glow') child.material = sharedMaterials.outrun_lamp_glow;
      }
    });

    if (key === 'la_palm_tree') {
      sceneRoot.add(buildPalmCrownFanAccents());
    } else if (key === 'mojave_joshua_tree') {
      sceneRoot.add(buildJoshuaRosetteAccents());
    }
  }

  function loadModel(key, attempt = 0) {
    if (modelCache.has(key)) return Promise.resolve(modelCache.get(key));
    if (attempt === 0 && pendingLoads.has(key)) return pendingLoads.get(key);

    const url = `${V2_MODEL_BASE}${key}.glb`;
    const promise = new Promise((resolve) => {
      gltfLoader.load(
        url,
        (gltf) => {
          pendingLoads.delete(key);
          applyDefaultMaterialsToModel(key, gltf.scene);
          modelCache.set(key, gltf.scene);
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          if (attempt < 3) {
            setTimeout(() => {
              loadModel(key, attempt + 1).then(resolve);
            }, 220 * (attempt + 1));
            return;
          }
          pendingLoads.delete(key);
          console.warn(`[NightDrive v2] Failed to load ${url}:`, err);
          resolve(null);
        }
      );
    });
    if (attempt === 0) pendingLoads.set(key, promise);
    return promise;
  }

  function loadModels(keys) {
    // Load sequentially/pair-wise cleanly to keep socket queues smooth
    return Promise.all(keys.map((k) => loadModel(k))).then((results) => {
      const out = {};
      keys.forEach((k, i) => {
        out[k] = results[i];
      });
      return out;
    });
  }

  function getModel(key) {
    return modelCache.get(key) || null;
  }

  function mergeGroupByMaterial(rootGroup, name = 'MergedV2Segment') {
    rootGroup.updateMatrixWorld(true);
    const buckets = new Map();

    rootGroup.traverse((child) => {
      if (!child.isMesh || !child.geometry || !child.material) return;
      const mat = child.material;
      let list = buckets.get(mat);
      if (!list) {
        list = [];
        buckets.set(mat, list);
      }
      const g = child.geometry.clone();
      g.applyMatrix4(child.matrixWorld);
      list.push(g);
    });

    const out = new THREE.Group();
    out.name = name;
    for (const [mat, geos] of buckets.entries()) {
      const mergedGeo = mergeSimpleGeometries(THREE, geos);
      const mesh = new THREE.Mesh(mergedGeo, mat);
      mesh.name = mat.name || 'MergedMesh';
      out.add(mesh);
    }
    return out;
  }

  return {
    textures,
    sharedMaterials,
    loadModel,
    loadModels,
    getModel,
    mergeGroupByMaterial
  };
}
