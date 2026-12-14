// REDLINE UNDERGROUND — Blender 4.5 GLB & High-Res WebP PBR Asset Suite
// Deduplicated concurrency-limited WebP texture queue (zero WebGL2 texStorage2D resize errors)
// + cached GLTFLoader for JDM Tuner Coupe, Street Overpass Pillar & 40ft Shipping Container.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

const V2_TEX_BASE = './assets/wave1-v2/tex/';
const V2_MODEL_BASE = './assets/vehicles-v2/models/';
const SKETCHFAB_MODEL_BASE = './assets/redline-sketchfab/';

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

  // Track readiness across all textures + GLBs (routed through global max-4 / 5x-retry net-queue)
  const readyPromises = [];
  const status = {
    texturesLoaded: 0,
    texturesTotal: 0,
    modelsLoaded: 0,
    modelsTotal: 7,
    skyLoaded: false,
    asphaltLoaded: false,
    coupeLoaded: false,
    pillarLoaded: false,
    containerLoaded: false,
    tiaraLoaded: false,
    rx7Loaded: false,
    porscheLoaded: false,
    streetLightLoaded: false,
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
    let resolveP;
    const p = new Promise((resolve) => { resolveP = resolve; });
    const tex = loadTextureQueued(V2_TEX_BASE + filename, {
      srgb,
      flipY,
      wrapS,
      wrapT,
      anisotropy: maxAniso,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      onLoad: (t) => {
        status.texturesLoaded++;
        if (onLoad) onLoad(t, t.image);
        resolveP(t);
      },
      onError: () => {
        console.warn(`[Redline v2] Texture failed to load: ${filename}`);
        resolveP(tex);
      }
    });
    tex.repeat.set(repeatX, repeatY);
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

    let resolveP;
    const p = new Promise((resolve) => { resolveP = resolve; });
    loadTextureQueued(V2_TEX_BASE + filename, {
      srgb,
      flipY,
      wrapS,
      wrapT,
      anisotropy: maxAniso,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      onLoad: (tex) => {
        uniform.value = tex;
        status.texturesLoaded++;
        if (onLoad) onLoad(tex, tex.image);
        resolveP(tex);
      },
      onError: () => {
        console.warn(`[Redline v2] Texture failed to load: ${filename}`);
        resolveP(placeholder);
      }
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

  // --- 4. Blender 4.5 & CC BY 4.0 Sketchfab GLB Models (via global queued 503-retry pipeline) ---
  function loadGLB(baseUrl, filename, flagKey) {
    const p = loadGLBQueued(gltfLoader, baseUrl + filename)
      .then((gltf) => {
        status.modelsLoaded++;
        status[flagKey] = true;
        return gltf;
      })
      .catch((err) => {
        console.warn(`[Redline v2] Failed loading ${filename}:`, err);
        return null;
      });
    readyPromises.push(p);
    return p;
  }

  const coupePromise = loadGLB(V2_MODEL_BASE, 'jdm_tuner_coupe.glb', 'coupeLoaded');
  const pillarPromise = loadGLB(V2_MODEL_BASE, 'street_overpass_pillar.glb', 'pillarLoaded');
  const containerPromise = loadGLB(V2_MODEL_BASE, 'shipping_container.glb', 'containerLoaded');

  // Museum-grade CC BY 4.0 Sketchfab vehicles & urban highway street light pole
  const tiaraPromise = loadGLB(SKETCHFAB_MODEL_BASE, 'tiara_gt_83.glb', 'tiaraLoaded');
  const rx7Promise = loadGLB(SKETCHFAB_MODEL_BASE, 'mazda_rx7_fd.glb', 'rx7Loaded');
  const porschePromise = loadGLB(SKETCHFAB_MODEL_BASE, 'porsche_930_turbo.glb', 'porscheLoaded');
  const streetLightPromise = loadGLB(SKETCHFAB_MODEL_BASE, 'street_light_pole.glb', 'streetLightLoaded');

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
      tiaraPromise,
      rx7Promise,
      porschePromise,
      streetLightPromise,
    },
    allReadyPromise,
    getStatus: () => ({
      ...status,
      allReady: status.modelsLoaded >= status.modelsTotal && status.texturesLoaded >= status.texturesTotal,
    }),
  };
}
