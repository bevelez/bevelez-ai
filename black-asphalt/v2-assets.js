// BLACK ASPHALT: WRECKAGE — Blender 4.5 GLB & High-Res WebP PBR Asset Suite
// Deduplicated concurrency-limited image queue (max 4 in-flight, retry-safe, zero WebGL2 texStorage errors)
// + GLTFLoader cache for sculpted '69 muscle interceptor, 40ft shipping containers & highway overpass piers.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V2_MODEL_BASE = './assets/vehicles-v2/models/';
const V2_TEX_BASE = './assets/wave1-v2/tex/';

function makeSolidDataTex(rgba, isSRGB = false) {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createBlackAsphaltV2Assets(renderer, { onSkyReady = null } = {}) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const gltfLoader = new GLTFLoader();

  // --- Concurrency-Limited Deduplicated Image Loader ---
  const MAX_CONCURRENT = 4;
  let inFlight = 0;
  const queue = [];
  const imageCache = new Map(); // filename -> { img, failed, listeners[] }

  function pumpQueue() {
    while (inFlight < MAX_CONCURRENT && queue.length > 0) {
      const job = queue.shift();
      inFlight++;
      runImageJob(job);
    }
  }

  function runImageJob(job) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      inFlight--;
      const entry = imageCache.get(job.filename);
      if (entry) {
        entry.img = img;
        const cbs = entry.listeners.splice(0);
        for (const cb of cbs) cb(img, null);
      }
      pumpQueue();
    };
    img.onerror = () => {
      inFlight--;
      if (job.attempt < 3) {
        setTimeout(() => {
          queue.push({ filename: job.filename, attempt: job.attempt + 1 });
          pumpQueue();
        }, 160 * (job.attempt + 1));
      } else {
        const entry = imageCache.get(job.filename);
        if (entry) {
          entry.failed = true;
          const cbs = entry.listeners.splice(0);
          for (const cb of cbs) cb(null, new Error(`Failed to load ${job.filename}`));
        }
        console.warn(`[Black Asphalt v2] Texture load failed: ${job.filename}`);
      }
      pumpQueue();
    };
    img.src = V2_TEX_BASE + job.filename;
  }

  function requestImage(filename, cb) {
    let entry = imageCache.get(filename);
    if (entry) {
      if (entry.img) cb(entry.img, null);
      else if (entry.failed) cb(null, new Error(`Failed: ${filename}`));
      else entry.listeners.push(cb);
      return;
    }
    entry = { img: null, failed: false, listeners: [cb] };
    imageCache.set(filename, entry);
    queue.push({ filename, attempt: 0 });
    pumpQueue();
  }

  // Track critical asset completion for clean frame-0 verification
  const pendingPromises = [];
  const createdTextures = [];
  const createdFallbacks = [];

  function trackImagePromise(filename) {
    const p = new Promise((resolve) => {
      requestImage(filename, () => resolve());
    });
    pendingPromises.push(p);
    return p;
  }

  // Creates a WebGL2-safe THREE.Texture (leaves image unset until WebP arrives -> zero texStorage2D mismatch!)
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
    createdTextures.push(tex);

    const p = new Promise((resolve) => {
      requestImage(filename, (img) => {
        if (img) {
          tex.image = img;
          tex.needsUpdate = true;
          if (onLoad) onLoad(tex);
        }
        resolve(tex);
      });
    });
    pendingPromises.push(p);
    return tex;
  }

  // Solid 1x1 fallbacks for custom ShaderMaterials before WebPs finish decoding
  const fallbacks = {
    asphaltAlbedo: makeSolidDataTex([46, 48, 52, 255], true),
    concreteAlbedo: makeSolidDataTex([136, 138, 142, 255], true),
    neutralNormal: makeSolidDataTex([128, 128, 255, 255], false),
    neutralRough: makeSolidDataTex([208, 208, 208, 255], false),
    neutralPuddle: makeSolidDataTex([96, 96, 96, 255], false),
    darkSky: makeSolidDataTex([14, 18, 28, 255], true)
  };
  for (const fb of Object.values(fallbacks)) createdFallbacks.push(fb);

  // Uniform-ready slots for ShaderMaterials (hot-swapped from 1x1 DataTexture -> full WebP on decode)
  function createShaderTextureSlot(filename, fallbackTex, opts = {}) {
    const uniform = { value: fallbackTex };
    const loadedFlag = { value: 0.0 };
    const tex = createQueuedTexture(filename, {
      ...opts,
      onLoad: (t) => {
        uniform.value = t;
        loadedFlag.value = 1.0;
        if (opts.onLoad) opts.onLoad(t);
      }
    });
    return { uniform, loadedFlag, tex };
  }

  // --- 1. WESTLINE-Grade Wet Asphalt PBR Set (flipY = true for planar world XZ UV) ---
  const asphaltAlbedoSlot = createShaderTextureSlot('underground_wet_asphalt.webp', fallbacks.asphaltAlbedo, {
    srgb: true, flipY: true
  });
  const asphaltNormalSlot = createShaderTextureSlot('underground_wet_asphalt-n.webp', fallbacks.neutralNormal, {
    srgb: false, flipY: true
  });
  const asphaltRoughSlot = createShaderTextureSlot('underground_wet_asphalt-r.webp', fallbacks.neutralRough, {
    srgb: false, flipY: true
  });
  const asphaltPuddleSlot = createShaderTextureSlot('underground_puddle_mask.webp', fallbacks.neutralPuddle, {
    srgb: false, flipY: true
  });

  // --- 2. Moody Rainy Industrial Night Sky (flipY = true, MirroredRepeatWrapping S) ---
  const skySlot = createShaderTextureSlot('underground_neon_sky.webp', fallbacks.darkSky, {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    onLoad: (t) => {
      if (onSkyReady) onSkyReady(t);
    }
  });

  // --- 3. Weathered Board-Formed Concrete PBR Set ---
  // Shader triplanar slot (flipY = true)
  const concreteShaderAlbedo = createShaderTextureSlot('cosmodrome_concrete_weathered.webp', fallbacks.concreteAlbedo, {
    srgb: true, flipY: true
  });
  const concreteShaderNormal = createShaderTextureSlot('cosmodrome_concrete_weathered-n.webp', fallbacks.neutralNormal, {
    srgb: false, flipY: true
  });
  const concreteShaderRough = createShaderTextureSlot('cosmodrome_concrete_weathered-r.webp', fallbacks.neutralRough, {
    srgb: false, flipY: true
  });

  // GLB-bound concrete PBR set (strictly flipY = false!)
  const glbConcrete = {
    map: createQueuedTexture('cosmodrome_concrete_weathered.webp', { srgb: true, flipY: false, repeatX: 2.0, repeatY: 2.0 }),
    normalMap: createQueuedTexture('cosmodrome_concrete_weathered-n.webp', { srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0 }),
    roughnessMap: createQueuedTexture('cosmodrome_concrete_weathered-r.webp', { srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0 })
  };

  // --- 4. Weathered Oxidized Rust Steel PBR Set (GLB-bound flipY = false!) ---
  const glbRustSteel = {
    map: createQueuedTexture('cosmodrome_rust_steel.webp', { srgb: true, flipY: false, repeatX: 2.0, repeatY: 1.5 }),
    normalMap: createQueuedTexture('cosmodrome_rust_steel-n.webp', { srgb: false, flipY: false, repeatX: 2.0, repeatY: 1.5 }),
    roughnessMap: createQueuedTexture('cosmodrome_rust_steel-r.webp', { srgb: false, flipY: false, repeatX: 2.0, repeatY: 1.5 })
  };

  // Container corrugated steel maps (tighter repeat across 12.2m container flank, flipY = false!)
  const glbContainerSteel = {
    map: createQueuedTexture('cosmodrome_rust_steel.webp', { srgb: true, flipY: false, repeatX: 3.0, repeatY: 1.5 }),
    normalMap: createQueuedTexture('cosmodrome_rust_steel-n.webp', { srgb: false, flipY: false, repeatX: 3.0, repeatY: 1.5 }),
    roughnessMap: createQueuedTexture('cosmodrome_rust_steel-r.webp', { srgb: false, flipY: false, repeatX: 3.0, repeatY: 1.5 })
  };

  // Vehicle steel bull-bar / trim subtle micro-wear maps (flipY = false!)
  const glbVehicleSteel = {
    normalMap: createQueuedTexture('cosmodrome_rust_steel-n.webp', { srgb: false, flipY: false, repeatX: 2.5, repeatY: 2.5 }),
    roughnessMap: createQueuedTexture('cosmodrome_rust_steel-r.webp', { srgb: false, flipY: false, repeatX: 2.5, repeatY: 2.5 })
  };

  // --- 5. Deduplicated GLB Model Loader ---
  const glbPromises = new Map();
  const glbCache = new Map();

  function loadGLB(filename) {
    if (glbPromises.has(filename)) return glbPromises.get(filename);
    const url = V2_MODEL_BASE + filename;
    const p = new Promise((resolve, reject) => {
      let attempt = 0;
      const tryLoad = () => {
        gltfLoader.load(
          url,
          (gltf) => {
            glbCache.set(filename, gltf);
            resolve(gltf);
          },
          undefined,
          (err) => {
            attempt++;
            if (attempt <= 2) {
              setTimeout(tryLoad, 180 * attempt);
            } else {
              console.error(`[Black Asphalt v2] Failed to load GLB ${url}:`, err);
              reject(err);
            }
          }
        );
      };
      tryLoad();
    });
    glbPromises.set(filename, p);
    pendingPromises.push(p.catch(() => null));
    return p;
  }

  // Kick off all 3 Blender 4.5 GLBs immediately!
  const musclePromise = loadGLB('muscle_interceptor.glb');
  const containerPromise = loadGLB('shipping_container.glb');
  const pillarPromise = loadGLB('street_overpass_pillar.glb');

  let allReady = false;
  const readyPromise = Promise.all(pendingPromises).then(() => {
    allReady = true;
    return true;
  });

  function dispose() {
    for (const t of createdTextures) t.dispose();
    for (const fb of createdFallbacks) fb.dispose();
  }

  return {
    textures: {
      asphalt: {
        albedo: asphaltAlbedoSlot,
        normal: asphaltNormalSlot,
        rough: asphaltRoughSlot,
        puddle: asphaltPuddleSlot
      },
      sky: skySlot,
      concreteShader: {
        albedo: concreteShaderAlbedo,
        normal: concreteShaderNormal,
        rough: concreteShaderRough
      },
      glbConcrete,
      glbRustSteel,
      glbContainerSteel,
      glbVehicleSteel
    },
    models: {
      loadGLB,
      musclePromise,
      containerPromise,
      pillarPromise,
      getCached: (name) => glbCache.get(name) || null
    },
    isReady: () => allReady,
    readyPromise,
    dispose
  };
}
