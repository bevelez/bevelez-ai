import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadGLBQueued, loadTextureQueued } from '../engine/afterlight/net-queue.js';

// -----------------------------------------------------------------------------
// Whitepine Powder Run v2 — Blender 4.5 GLB & WebP PBR Asset Loader
// Concurrency-capped, deduplicated, WebGL2 texStorage2D-safe (zero 1281 errors!)
// -----------------------------------------------------------------------------

const V2_TEX_BASE = './assets/wave1-v2/tex/';
const V2_MODEL_BASE = './assets/vehicles-v2/models/';

export function makeSolidFallback(rgba, isSRGB = false) {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createWhitepineV2Assets(renderer) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const gltfLoader = new GLTFLoader();
  const trackPromises = [];

  /**
   * Creates a WebGL2-safe THREE.Texture routed through the global max-4 / 5x-retry net-queue.
   */
  function createWebPTexture(
    filename,
    {
      srgb = false,
      flipY = false,
      wrapS = THREE.RepeatWrapping,
      wrapT = THREE.RepeatWrapping,
      repeatX = 1,
      repeatY = 1,
      onLoad = null,
    } = {}
  ) {
    const useMips = wrapT !== THREE.ClampToEdgeWrapping || filename.indexOf('_sky') === -1;
    let resolveP;
    const p = new Promise((resolve) => { resolveP = resolve; });
    const tex = loadTextureQueued(V2_TEX_BASE + filename, {
      srgb,
      flipY,
      wrapS,
      wrapT,
      anisotropy: maxAniso,
      generateMipmaps: useMips,
      minFilter: useMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      onLoad: (t) => {
        if (onLoad) onLoad(t);
        resolveP(t);
      },
      onError: () => resolveP(null),
    });
    tex.repeat.set(repeatX, repeatY);
    trackPromises.push(p);
    return { tex, ready: p };
  }

  function loadGLB(filename) {
    const url = V2_MODEL_BASE + filename;
    const p = loadGLBQueued(gltfLoader, url).catch((err) => {
      console.warn(`[Whitepine v2] Failed to load GLB ${filename}:`, err);
      return null;
    });
    trackPromises.push(p);
    return p;
  }

  // 1) Alpine Snow Terrain & Snow Cap PBR Maps
  const snowTerrainAlbedo = createWebPTexture('alpine_snow_packed.webp', {
    srgb: true,
    flipY: true,
  });
  const snowTerrainNormal = createWebPTexture('alpine_snow_packed-n.webp', {
    srgb: false,
    flipY: true,
  });
  const snowTerrainRough = createWebPTexture('alpine_snow_packed-r.webp', {
    srgb: false,
    flipY: true,
  });

  // GLB snow_cap shares deduplicated image loads with flipY = false
  const snowCapAlbedo = createWebPTexture('alpine_snow_packed.webp', {
    srgb: true,
    flipY: false,
    repeatX: 2.0,
    repeatY: 2.0,
  });
  const snowCapNormal = createWebPTexture('alpine_snow_packed-n.webp', {
    srgb: false,
    flipY: false,
    repeatX: 2.0,
    repeatY: 2.0,
  });
  const snowCapRough = createWebPTexture('alpine_snow_packed-r.webp', {
    srgb: false,
    flipY: false,
    repeatX: 2.0,
    repeatY: 2.0,
  });

  // 2) Alpine Spruce Bark PBR Maps (GLB flipY = false)
  const barkAlbedo = createWebPTexture('alpine_spruce_bark.webp', {
    srgb: true,
    flipY: false,
  });
  const barkNormal = createWebPTexture('alpine_spruce_bark-n.webp', {
    srgb: false,
    flipY: false,
  });
  const barkRough = createWebPTexture('alpine_spruce_bark-r.webp', {
    srgb: false,
    flipY: false,
  });

  // 3) 2x2 Spruce Bough Cutout Atlas (GLB flipY = false, halo-free RGBA!)
  const boughAlbedo = createWebPTexture('spruce_bough_atlas.webp', {
    srgb: true,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
  const boughNormal = createWebPTexture('spruce_bough_atlas-n.webp', {
    srgb: false,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
  const boughRough = createWebPTexture('spruce_bough_atlas-r.webp', {
    srgb: false,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });

  // 4) Rose-Gold Alpenglow & Sapphire Winter Twilight Panoramic Sky
  const twilightSky = createWebPTexture('alpine_twilight_sky.webp', {
    srgb: true,
    flipY: true,
    wrapS: THREE.MirroredRepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });

  // 5) Blender 4.5 Sculpted GLBs (Craft-v4 25.7K-tri Snowmobile + Articulated Rider + Catmull-Clark Spruce v3!)
  const snowmobileGLB = loadGLBQueued(gltfLoader, './assets/craft-v3/alpine_snowmobile_v4.glb').catch((err) => {
    console.warn('[Whitepine v4] Falling back to v3 snowmobile GLB:', err);
    return loadGLBQueued(gltfLoader, './assets/craft-v3/alpine_snowmobile_v3.glb');
  });
  trackPromises.push(snowmobileGLB);
  const spruceGLB = loadGLBQueued(gltfLoader, './assets/craft-v3/alpine_spruce_v3.glb').catch((err) => {
    console.warn('[Whitepine v3] Falling back to legacy spruce GLB:', err);
    return loadGLB('alpine_spruce_snow.glb');
  });
  trackPromises.push(spruceGLB);

  let _ready = false;
  const readyPromise = Promise.all(trackPromises).then(() => {
    _ready = true;
    return true;
  });

  return {
    textures: {
      snowTerrain: {
        albedo: snowTerrainAlbedo.tex,
        normal: snowTerrainNormal.tex,
        rough: snowTerrainRough.tex,
        ready: Promise.all([
          snowTerrainAlbedo.ready,
          snowTerrainNormal.ready,
          snowTerrainRough.ready,
        ]),
      },
      snowCap: {
        albedo: snowCapAlbedo.tex,
        normal: snowCapNormal.tex,
        rough: snowCapRough.tex,
      },
      bark: {
        albedo: barkAlbedo.tex,
        normal: barkNormal.tex,
        rough: barkRough.tex,
      },
      bough: {
        albedo: boughAlbedo.tex,
        normal: boughNormal.tex,
        rough: boughRough.tex,
      },
      sky: {
        twilight: twilightSky.tex,
        ready: twilightSky.ready,
      },
    },
    models: {
      snowmobile: snowmobileGLB,
      spruce: spruceGLB,
    },
    isReady: () => _ready,
    whenReady: () => readyPromise,
  };
}
