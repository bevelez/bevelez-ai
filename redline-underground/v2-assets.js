// REDLINE UNDERGROUND — Blender 4.5 GLB & High-Res WebP PBR Asset Suite
// Deduplicated concurrency-limited WebP texture queue (zero WebGL2 texStorage2D resize errors)
// + cached GLTFLoader for JDM Tuner Coupe, Street Overpass Pillar & 40ft Shipping Container.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V2_TEX_BASE = './assets/wave1-v2/tex/';
const V2_MODEL_BASE = './assets/vehicles-v2/models/';

function makePlaceholder1x1(rgba, isSRGB = false) {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createRedlineV2Assets(renderer) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const gltfLoader = new GLTFLoader();

  // Deduplicated concurrency-limited image loader (max 4 in-flight, 3 retries)
  const MAX_CONCURRENT = 4;
  let activeCount = 0;
  const queue = [];
  const imageCache = new Map(); // filename -> { img, listeners[], failed }

  function pump() {
    while (activeCount < MAX_CONCURRENT && queue.length > 0) {
      const job = queue.shift();
      activeCount++;
      startJob(job);
    }
  }

  function startJob(job) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      activeCount--;
      const entry = imageCache.get(job.filename);
      if (entry) {
        entry.img = img;
        const cbs = entry.listeners.splice(0);
        for (let i = 0; i < cbs.length; i++) cbs[i](img);
      }
      pump();
    };
    img.onerror = () => {
      activeCount--;
      if (job.attempt < 3) {
        setTimeout(() => {
          queue.push({ filename: job.filename, attempt: job.attempt + 1 });
          pump();
        }, 160 * (job.attempt + 1));
      } else {
        const entry = imageCache.get(job.filename);
        if (entry) entry.failed = true;
        console.warn(`[Redline v2] Texture failed to load: ${job.filename}`);
      }
      pump();
    };
    img.src = V2_TEX_BASE + job.filename;
  }

  function requestImage(filename, cb) {
    let entry = imageCache.get(filename);
    if (entry) {
      if (entry.img) cb(entry.img);
      else if (!entry.failed) entry.listeners.push(cb);
      return;
    }
    entry = { img: null, listeners: [cb], failed: false };
    imageCache.set(filename, entry);
    queue.push({ filename, attempt: 0 });
    pump();
  }

  // Track readiness across all textures + GLBs for clean inspection & zero-pop swaps
  const readyPromises = [];
  const status = {
    texturesLoaded: 0,
    texturesTotal: 0,
    modelsLoaded: 0,
    modelsTotal: 3,
    skyLoaded: false,
    asphaltLoaded: false,
    coupeLoaded: false,
    pillarLoaded: false,
    containerLoaded: false,
  };

  // Creates a THREE.Texture safe for MeshStandardMaterial / MeshPhysicalMaterial
  // (leaves image unset until decoded so WebGL2 allocates texStorage2D ONCE at native res!)
  function createMaterialTexture(filename, {
    srgb = false,
    flipY = false,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    repeatX = 1,
    repeatY = 1,
    onLoad = null
  } = {}) {
    status.texturesTotal++;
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

    const p = new Promise((resolve) => {
      requestImage(filename, (img) => {
        tex.image = img;
        tex.needsUpdate = true;
        status.texturesLoaded++;
        if (onLoad) onLoad(tex, img);
        resolve(tex);
      });
    });
    readyPromises.push(p);
    return tex;
  }

  // Creates a ShaderMaterial uniform slot backed by a 1x1 DataTexture initially, then swaps
  // in a freshly allocated full-res THREE.Texture once decoded (zero black frame, zero GL_INVALID_VALUE!).
  function createShaderTextureUniform(filename, {
    srgb = false,
    flipY = true,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    placeholderRgba = [64, 64, 70, 255],
    onLoad = null
  } = {}) {
    status.texturesTotal++;
    const placeholder = makePlaceholder1x1(placeholderRgba, srgb);
    const uniform = { value: placeholder };

    const p = new Promise((resolve) => {
      requestImage(filename, (img) => {
        const tex = new THREE.Texture(img);
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.flipY = flipY;
        tex.wrapS = wrapS;
        tex.wrapT = wrapT;
        tex.anisotropy = maxAniso;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        uniform.value = tex;
        status.texturesLoaded++;
        if (onLoad) onLoad(tex, img);
        resolve(tex);
      });
    });
    readyPromises.push(p);
    return { uniform, promise: p, placeholder };
  }

  // --- 1. High-Res Wet Midnight Asphalt PBR Suite (ShaderMaterial uniforms) ---
  const asphaltLoadCallbacks = [];
  let asphaltMapsDone = 0;
  function markAsphaltMapReady() {
    asphaltMapsDone++;
    if (asphaltMapsDone >= 4) {
      status.asphaltLoaded = true;
      asphaltLoadCallbacks.forEach((cb) => cb());
    }
  }

  const asphaltAlbedoSlot = createShaderTextureUniform('underground_wet_asphalt.webp', {
    srgb: true, flipY: true, placeholderRgba: [42, 44, 50, 255], onLoad: markAsphaltMapReady
  });
  const asphaltNormalSlot = createShaderTextureUniform('underground_wet_asphalt-n.webp', {
    srgb: false, flipY: true, placeholderRgba: [128, 128, 255, 255], onLoad: markAsphaltMapReady
  });
  const asphaltRoughSlot = createShaderTextureUniform('underground_wet_asphalt-r.webp', {
    srgb: false, flipY: true, placeholderRgba: [200, 200, 200, 255], onLoad: markAsphaltMapReady
  });
  const asphaltPuddleSlot = createShaderTextureUniform('underground_puddle_mask.webp', {
    srgb: false, flipY: true, placeholderRgba: [52, 52, 52, 255], onLoad: markAsphaltMapReady
  });

  // --- 2. Brooding Rainy Midnight Metropolis Sky Dome (1344x756) ---
  const skyCallbacks = [];
  let loadedSkyTex = null;
  const skySlot = createShaderTextureUniform('underground_neon_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    placeholderRgba: [14, 22, 42, 255],
    onLoad: (tex) => {
      loadedSkyTex = tex;
      status.skyLoaded = true;
      skyCallbacks.forEach((cb) => cb(tex));
    }
  });

  // --- 3. Weathered Concrete & Industrial Rust Steel PBR (GLB flipY=false + Procedural flipY=true) ---
  const concreteGLB = {
    map: createMaterialTexture('cosmodrome_concrete_weathered.webp', {
      srgb: true, flipY: false, repeatX: 2.0, repeatY: 2.0
    }),
    normalMap: createMaterialTexture('cosmodrome_concrete_weathered-n.webp', {
      srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0
    }),
    roughnessMap: createMaterialTexture('cosmodrome_concrete_weathered-r.webp', {
      srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0
    }),
  };

  const concreteRoad = {
    map: createMaterialTexture('cosmodrome_concrete_weathered.webp', {
      srgb: true, flipY: true, repeatX: 1.0, repeatY: 1.0
    }),
    normalMap: createMaterialTexture('cosmodrome_concrete_weathered-n.webp', {
      srgb: false, flipY: true, repeatX: 1.0, repeatY: 1.0
    }),
    roughnessMap: createMaterialTexture('cosmodrome_concrete_weathered-r.webp', {
      srgb: false, flipY: true, repeatX: 1.0, repeatY: 1.0
    }),
  };

  const rustSteelGLB = {
    map: createMaterialTexture('cosmodrome_rust_steel.webp', {
      srgb: true, flipY: false, repeatX: 2.0, repeatY: 2.0
    }),
    normalMap: createMaterialTexture('cosmodrome_rust_steel-n.webp', {
      srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0
    }),
    roughnessMap: createMaterialTexture('cosmodrome_rust_steel-r.webp', {
      srgb: false, flipY: false, repeatX: 2.0, repeatY: 2.0
    }),
  };

  // Dedicated repeat for 40ft corrugated container paint (normal + roughness micro-wear, clean paint hue)
  const containerWearGLB = {
    normalMap: createMaterialTexture('cosmodrome_rust_steel-n.webp', {
      srgb: false, flipY: false, repeatX: 3.0, repeatY: 1.5
    }),
    roughnessMap: createMaterialTexture('cosmodrome_rust_steel-r.webp', {
      srgb: false, flipY: false, repeatX: 3.0, repeatY: 1.5
    }),
  };

  // --- 4. Blender 4.5 GLB Models ---
  function loadGLB(filename, flagKey) {
    const p = new Promise((resolve) => {
      gltfLoader.load(
        V2_MODEL_BASE + filename,
        (gltf) => {
          status.modelsLoaded++;
          status[flagKey] = true;
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[Redline v2] Failed loading ${filename}:`, err);
          resolve(null);
        }
      );
    });
    readyPromises.push(p);
    return p;
  }

  const coupePromise = loadGLB('jdm_tuner_coupe.glb', 'coupeLoaded');
  const pillarPromise = loadGLB('street_overpass_pillar.glb', 'pillarLoaded');
  const containerPromise = loadGLB('shipping_container.glb', 'containerLoaded');

  const allReadyPromise = Promise.all(readyPromises);

  return {
    asphalt: {
      albedoUniform: asphaltAlbedoSlot.uniform,
      normalUniform: asphaltNormalSlot.uniform,
      roughUniform: asphaltRoughSlot.uniform,
      puddleUniform: asphaltPuddleSlot.uniform,
      onReady: (cb) => {
        if (status.asphaltLoaded) cb();
        else asphaltLoadCallbacks.push(cb);
      },
    },
    sky: {
      uniform: skySlot.uniform,
      getTexture: () => loadedSkyTex,
      onReady: (cb) => {
        if (loadedSkyTex) cb(loadedSkyTex);
        else skyCallbacks.push(cb);
      },
    },
    concreteGLB,
    concreteRoad,
    rustSteelGLB,
    containerWearGLB,
    models: {
      coupePromise,
      pillarPromise,
      containerPromise,
    },
    allReadyPromise,
    getStatus: () => ({
      ...status,
      allReady: status.modelsLoaded >= status.modelsTotal && status.texturesLoaded >= status.texturesTotal,
    }),
  };
}
