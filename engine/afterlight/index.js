// engine/afterlight/index.js — Unified Barrel Export for Afterlight WebGL2 Cinema Engine
// All existing individual module imports continue to work with 100% backward compatibility.

export {
  AFTERLIGHT_FILM_STOCKS,
  AFTERLIGHT_TONEMAPPERS,
  CINEMA_POST_PRESETS,
  createAfterlightPost,
} from './afterlight-post.js';

export {
  DEFAULT_WET_PATCHES,
  createAfterlightMaterial,
  updateAfterlightMaterials,
} from './afterlight-material.js';

export {
  CAUSTICS_BEER_LAMBERT_GLSL,
  VOLUMETRIC_PRESETS,
  MOTE_PRESETS,
  AERIAL_SKY_PRESETS,
  createVolumetricShafts,
  createAtmosphereMotes,
  createAerialHazeDome,
} from './volumetric-shafts.js';

export {
  STOCHASTIC_HEX_GLSL,
  METAL_PRESETS,
  generateProceduralPBRMaps,
  applyAntiTiling,
  createMossyStoneMaterial,
  createWetSurfaceMaterial,
  createSubsurfaceFoliageMaterial,
  createSubsurfaceEmberMaterial,
  createBrushedMetalMaterial,
  enhanceMaterialWithMicroDetail,
  updateOrganicMaterials,
} from './organic-materials.js';

export { createDirectorRig } from './director-rig.js';
export { createWireframeSweep } from './wireframe-sweep.js';
export { createUniversalCameraUI } from './universal-camera.js';
export { createGracefulLoader } from './loader-ui.js';
export { applyRoundEdgeMargins } from './round-edge.js';
export {
  createScreeScatterer,
  createSimulatedBanner,
  createDrapedCloth,
} from './scree-cloth.js';
export {
  getNetProgress,
  subscribeNetProgress,
  setNetQueueConcurrency,
  runQueued,
  fetchQueued,
  fetchArrayBufferQueued,
  fetchJSONQueued,
  loadGLBQueued,
  loadTextureQueued,
  mapWithConcurrency,
} from './net-queue.js';
export { createLyriaSoundtrack } from './lyria-audio.js';
export {
  getSavedQualityTier,
  getRecommendedPixelRatio,
  mountMinimalHUD,
} from './minimal-hud.js';
