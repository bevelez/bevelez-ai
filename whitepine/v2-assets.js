import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

  // Deduplicated Image queue (max 4 concurrent + 3 retries)
  const MAX_CONCURRENT = 4;
  let inFlight = 0;
  const queue = [];
  const waiters = new Map(); // filename -> { img, listeners[], failed }
  const trackPromises = [];

  function pump() {
    while (inFlight < MAX_CONCURRENT && queue.length > 0) {
      const job = queue.shift();
      inFlight++;
      loadOne(job);
    }
  }

  function loadOne(job) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      inFlight--;
      const entry = waiters.get(job.filename);
      if (entry) {
        entry.img = img;
        const cbs = entry.listeners.splice(0);
        for (const cb of cbs) cb(img, null);
      }
      pump();
    };
    img.onerror = () => {
      inFlight--;
      if (job.attempt < 3) {
        setTimeout(() => {
          queue.push({ filename: job.filename, attempt: job.attempt + 1 });
          pump();
        }, 160 * (job.attempt + 1));
      } else {
        const entry = waiters.get(job.filename);
        if (entry) {
          entry.failed = true;
          const cbs = entry.listeners.splice(0);
          for (const cb of cbs) cb(null, new Error(`Failed to load ${job.filename}`));
        }
      }
      pump();
    };
    img.src = V2_TEX_BASE + job.filename;
  }

  function requestImage(filename) {
    return new Promise((resolve, reject) => {
      let entry = waiters.get(filename);
      if (entry) {
        if (entry.img) {
          resolve(entry.img);
          return;
        }
        if (entry.failed) {
          reject(new Error(`Image previously failed: ${filename}`));
          return;
        }
        entry.listeners.push((img, err) => (err ? reject(err) : resolve(img)));
        return;
      }
      entry = {
        img: null,
        failed: false,
        listeners: [(img, err) => (err ? reject(err) : resolve(img))],
      };
      waiters.set(filename, entry);
      queue.push({ filename, attempt: 0 });
      pump();
    });
  }

  /**
   * Creates a WebGL2-safe THREE.Texture whose .image remains null until WebP arrives,
   * ensuring texStorage2D allocates ONCE at native full resolution.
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
    const tex = new THREE.Texture();
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.flipY = flipY;
    tex.wrapS = wrapS;
    tex.wrapT = wrapT;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    const useMips = wrapT !== THREE.ClampToEdgeWrapping || filename.indexOf('_sky') === -1;
    tex.generateMipmaps = useMips;
    tex.minFilter = useMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    const p = requestImage(filename)
      .then((img) => {
        tex.image = img;
        tex.needsUpdate = true;
        if (onLoad) onLoad(tex);
        return tex;
      })
      .catch(() => null);
    trackPromises.push(p);
    return { tex, ready: p };
  }

  function loadGLB(filename, attempt = 0) {
    const url = V2_MODEL_BASE + filename;
    const p = new Promise((resolve) => {
      gltfLoader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        () => {
          if (attempt < 3) {
            setTimeout(() => {
              loadGLB(filename, attempt + 1).then(resolve);
            }, 180 * (attempt + 1));
          } else {
            resolve(null);
          }
        }
      );
    });
    if (attempt === 0) trackPromises.push(p);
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

  // 5) Blender 4.5 Sculpted GLBs
  const snowmobileGLB = loadGLB('sport_snowmobile.glb');
  const spruceGLB = loadGLB('alpine_spruce_snow.glb');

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
