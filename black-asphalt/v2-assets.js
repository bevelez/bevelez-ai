// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — WebP PBR Texture Suite
// Deduplicated concurrency-limited image queue (retry-safe, zero WebGL2 texStorage errors)
// Loads wet coastal tarmac and board-formed LA concrete viaduct PBR maps.

import * as THREE from 'three';
import { loadTextureQueued } from '../engine/afterlight/net-queue.js';

const V2_TEX_BASE = './assets/wave1-v2/tex/';

function makeSolidDataTex(rgba, isSRGB = false) {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createCoastalViaductAssets(renderer) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const pendingPromises = [];
  const heroPromises = [];
  const createdTextures = [];
  const createdFallbacks = [];

  function createQueuedTexture(filename, {
    srgb = false,
    flipY = true,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    repeatX = 1,
    repeatY = 1,
    critical = false,
    onLoad = null
  } = {}) {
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
        if (onLoad) onLoad(t);
        resolveP(t);
      },
      onError: () => {
        resolveP(tex);
      }
    });
    tex.repeat.set(repeatX, repeatY);
    createdTextures.push(tex);
    pendingPromises.push(p);
    if (critical) heroPromises.push(p);
    return tex;
  }

  const fallbacks = {
    asphaltAlbedo: makeSolidDataTex([48, 50, 56, 255], true),
    concreteAlbedo: makeSolidDataTex([176, 166, 152, 255], true),
    neutralNormal: makeSolidDataTex([128, 128, 255, 255], false),
    neutralRough: makeSolidDataTex([196, 196, 196, 255], false),
    neutralPuddle: makeSolidDataTex([82, 82, 82, 255], false)
  };
  for (const fb of Object.values(fallbacks)) createdFallbacks.push(fb);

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

  // Coastal damp tarmac PBR maps
  const asphaltAlbedoSlot = createShaderTextureSlot('underground_wet_asphalt.webp', fallbacks.asphaltAlbedo, {
    srgb: true, flipY: true, critical: true
  });
  const asphaltNormalSlot = createShaderTextureSlot('underground_wet_asphalt-n.webp', fallbacks.neutralNormal, {
    srgb: false, flipY: true, critical: true
  });
  const asphaltRoughSlot = createShaderTextureSlot('underground_wet_asphalt-r.webp', fallbacks.neutralRough, {
    srgb: false, flipY: true, critical: true
  });
  const asphaltPuddleSlot = createShaderTextureSlot('underground_puddle_mask.webp', fallbacks.neutralPuddle, {
    srgb: false, flipY: true, critical: true
  });

  // Architectural California board-formed concrete viaduct PBR maps
  const concreteMap = createQueuedTexture('cosmodrome_concrete_weathered.webp', {
    srgb: true, flipY: true, repeatX: 2.0, repeatY: 2.0, critical: true
  });
  const concreteNormal = createQueuedTexture('cosmodrome_concrete_weathered-n.webp', {
    srgb: false, flipY: true, repeatX: 2.0, repeatY: 2.0
  });
  const concreteRough = createQueuedTexture('cosmodrome_concrete_weathered-r.webp', {
    srgb: false, flipY: true, repeatX: 2.0, repeatY: 2.0
  });

  let allReady = false;
  const heroReadyPromise = Promise.all(heroPromises).then(() => true);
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
      concrete: {
        map: concreteMap,
        normalMap: concreteNormal,
        roughnessMap: concreteRough
      }
    },
    isReady: () => allReady,
    heroReadyPromise,
    readyPromise,
    dispose
  };
}
