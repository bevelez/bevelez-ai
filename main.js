import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CyberAudioEngine } from './audio.js?v=11';
import { createRoadWorld as createOutrunWorld } from './roads/outrun.js?v=2';
import { createRoadWorld as createDriveWorld } from './roads/the-drive.js?v=6';
import { createRoadWorld as createWindmillWorld } from './roads/windmill.js?v=6';
import { createRoadWorld as createTunnelWorld } from './roads/tunnel.js?v=5';
import { createSkyAndPMREMSystem } from './roads/sky-pmrem.js?v=4';
import { createWetAsphaltRoadSystem } from './roads/wet-road-shader.js?v=5';
import { createTrafficArcadeSystem } from './roads/traffic-arcade.js?v=2';
import { createNightDriveV2Assets } from './roads/v2-assets.js?v=2';
import { loadGLBQueued } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import {
  createNanoBananaTextureSet,
  createNightDriveGISystem,
  createVolumetricShaftsSystem,
  attachCarGIProbeShader,
  attachWeatheredPBRAndGIShader,
  AgXNightGradeShader,
  NightDriveClarityShader,
  createEyeAdaptationPass,
  mergeSimpleGeometries,
  makeStrutGeometry
} from './roads/gi-nightdrive.js?v=4';

// ============================================================================
// 0. GRACEFUL LOADING CURTAIN (hooked live to net-queue.js asset progress)
// ============================================================================
const nightDriveLoader = createGracefulLoader({
  title: 'BEVELEZ.AI',
  subtitle: 'Night Drive · Interactive Portfolio',
  accent: '#00f3ff',
  bg: '#0c051c',
  bgMid: '#1c0c38',
  maxWaitMs: 6500
});

// ============================================================================
// 1. INITIALIZE SCENE, CAMERA, RENDERER & BLOOM POST-PROCESSING
// ============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12062c);
scene.fog = new THREE.FogExp2(0x240b3d, 0.0035);

// Never size the renderer or its targets to 0x0 (a tab that has not been laid out yet):
// the bloom mip chain halves the size five times, so keep a floor that survives that.
function viewportSize() {
  return {
    width: Math.max(64, window.innerWidth),
    height: Math.max(64, window.innerHeight)
  };
}

const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
function isMobileViewport() {
  return window.innerWidth <= 768 || isCoarsePointer;
}

// Raised near plane (0.40) and tuned far plane (480) yield 4x+ depth buffer precision on desktop & mobile!
const camera = new THREE.PerspectiveCamera(
  60,
  viewportSize().width / viewportSize().height,
  0.40,
  480
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setSize(viewportSize().width, viewportSize().height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileViewport() ? 1.25 : 1.5));
// Enable real soft PCF directional shadow maps (2048 desktop / 1024 mobile)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const SHADOW_MAP_SIZE = isMobileViewport() ? 1024 : 2048;
// AgX filmic tone mapping + rock-steady per-mode exposure run once cleanly in gradePass
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

// Neon surfaces are authored above 1.0 (HDR) so the bloom threshold only catches true emitters:
// rails, lane dashes, pylon strips, tower crowns, the sun and the tail bar. Asphalt, car paint
// and roadside architecture stay crisp instead of smearing into glow.
const NEON_HDR = 1.38;
function neonColor(hex, intensity = NEON_HDR) {
  return new THREE.Color(hex).multiplyScalar(intensity);
}

// Half-float, multisampled composer target: MSAA survives post-processing and bloom has real HDR headroom.
const composerTarget = new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  samples: isMobileViewport() ? 0 : 2
});

const renderScene = new RenderPass(scene, camera);
// Clean restrained HDR bloom (catches true HDR lamps, sun & taillights without washing out shadow contrast)
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(viewportSize().width, viewportSize().height),
  0.14, // strength
  0.28, // radius
  1.18  // threshold
);

// Upgraded HDR NightGradeShader: GPU Real-Time Eye-Adaptation Auto-Exposure + AgX Filmic Highlight Rolloff
const gradePass = new ShaderPass(AgXNightGradeShader);
gradePass.uniforms.uResolution.value = new THREE.Vector2(
  viewportSize().width * renderer.getPixelRatio(),
  viewportSize().height * renderer.getPixelRatio()
);
// Post-tonemap Clamped Unsharp Mask Clarity Pass (Afterlight-grade optical crispness, zero ringing!)
const clarityPass = new ShaderPass(NightDriveClarityShader);
clarityPass.uniforms.uResolution.value = new THREE.Vector2(
  viewportSize().width * renderer.getPixelRatio(),
  viewportSize().height * renderer.getPixelRatio()
);
const eyeAdaptPass = createEyeAdaptationPass({ THREE, Pass, gradePass });

const composer = new EffectComposer(renderer, composerTarget);
composer.setSize(viewportSize().width, viewportSize().height);
composer.addPass(renderScene);
composer.addPass(bloomPass);
composer.addPass(eyeAdaptPass);
composer.addPass(gradePass);
composer.addPass(clarityPass);
let boostBlend = 0;

// Nano Banana Weathered PBR Textures, C++20 Multi-Bounce GI Volumes & Shadow-Aware Volumetric Shafts
const nanoBanana = createNanoBananaTextureSet({ THREE, renderer });
const giSystem = createNightDriveGISystem({ THREE });
const volumetricShafts = createVolumetricShaftsSystem({ THREE, scene });

// ============================================================================
// 2. CLEAN CINEMATIC LIGHTING RIG + REAL DYNAMIC SHADOWS + SWEEPING GI POOLS
// ============================================================================
// Soft photographic HemisphereLight (sky twilight tint above, deep dark road bounce below — zero flat wash!)
const hemiLight = new THREE.HemisphereLight(0x7e5596, 0x150c1e, 0.56);
scene.add(hemiLight);

// Hero Shadow-Casting Sun/Key DirectionalLight positioned at a dramatic grazing angle per road mode
const sunKeyLight = new THREE.DirectionalLight(0xff9a62, 2.35);
sunKeyLight.castShadow = true;
sunKeyLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
sunKeyLight.shadow.camera.left = -26;
sunKeyLight.shadow.camera.right = 26;
sunKeyLight.shadow.camera.top = 36;
sunKeyLight.shadow.camera.bottom = -42;
sunKeyLight.shadow.camera.near = 2;
sunKeyLight.shadow.camera.far = 140;
sunKeyLight.shadow.bias = -0.0005;
sunKeyLight.shadow.normalBias = 0.045;
sunKeyLight.shadow.radius = 2.2;
sunKeyLight.target.position.set(0, 0, -10);
scene.add(sunKeyLight);
scene.add(sunKeyLight.target);

// Subtle opposite-side Rim Fill DirectionalLight (unshadowed, restrained so real shadow contrast stays crisp)
const rimFillLight = new THREE.DirectionalLight(0x60b8f0, 0.40);
rimFillLight.position.set(34, 18, 36);
scene.add(rimFillLight);

// Texel-snapping scratch vectors so shadow frustum NEVER swims or shimmers as the player steers
const activeSunDir = new THREE.Vector3(-0.62, 0.42, -0.66).normalize();
const _shadowRight = new THREE.Vector3();
const _shadowUp = new THREE.Vector3();
const _shadowFwd = new THREE.Vector3();
const _shadowWorldUp = new THREE.Vector3(0, 1, 0);
const _shadowTarget = new THREE.Vector3();
const SHADOW_LIGHT_DIST = 62;

function updateTexelSnappedShadowLight(carX = 0) {
  _shadowFwd.copy(activeSunDir).negate().normalize();
  _shadowRight.crossVectors(_shadowFwd, _shadowWorldUp);
  if (_shadowRight.lengthSq() < 1e-5) {
    _shadowRight.set(1, 0, 0);
  } else {
    _shadowRight.normalize();
  }
  _shadowUp.crossVectors(_shadowRight, _shadowFwd).normalize();

  const cam = sunKeyLight.shadow.camera;
  const texelW = (cam.right - cam.left) / SHADOW_MAP_SIZE;
  const texelH = (cam.top - cam.bottom) / SHADOW_MAP_SIZE;

  _shadowTarget.set(carX * 0.30, 0, -10);
  const rx = Math.round(_shadowTarget.dot(_shadowRight) / texelW) * texelW;
  const ry = Math.round(_shadowTarget.dot(_shadowUp) / texelH) * texelH;
  const rz = _shadowTarget.dot(_shadowFwd);

  sunKeyLight.target.position
    .copy(_shadowRight).multiplyScalar(rx)
    .addScaledVector(_shadowUp, ry)
    .addScaledVector(_shadowFwd, rz);
  sunKeyLight.position
    .copy(sunKeyLight.target.position)
    .addScaledVector(activeSunDir, SHADOW_LIGHT_DIST);
  sunKeyLight.target.updateMatrixWorld();
}
updateTexelSnappedShadowLight(0);

// 3 Phase-Locked Dynamic Sweeping Overhead GI PointLight Pools (2 on mobile, 3 on desktop)
// Synchronized directly to the scrolling roadside lamp/viaduct/tunnel Z phase so real pools of dynamic light
// glide continuously across the DeLorean's brushed stainless bodywork, louvers, and wet asphalt puddles!
const SWEEP_LIGHT_COUNT = isMobileViewport() ? 2 : 3;
const sweepingLampLights = Array.from({ length: SWEEP_LIGHT_COUNT }, () => {
  const pl = new THREE.PointLight(0xffa462, 34, 26, 1.75);
  pl.position.set(0, 6.5, -10);
  scene.add(pl);
  return pl;
});
const _lampColorA = new THREE.Color('#ffa462');
const _lampColorB = new THREE.Color('#ffa462');

// Dynamic Analytical + Photorealistic Painted Cloud Sky Dome & Procedural PMREM IBL
const skyPmrem = createSkyAndPMREMSystem({ THREE, renderer, scene });

// High-Fidelity Headless Blender 4.5 GLB + 18-Map WebP PBR Texture Suite (Night Drive v2)
const v2Assets = createNightDriveV2Assets({
  THREE,
  renderer,
  onSkyReady: (modeIdx, tex) => {
    skyPmrem.setSkyTexture(modeIdx, tex);
  }
});
skyPmrem.setSkyTexture(3, v2Assets.textures.skies.laDusk);
skyPmrem.setSkyTexture(4, v2Assets.textures.skies.mojaveSunset);
nightDriveLoader.setProgress(0.28, 'Building twilight coastal highway…');

// ============================================================================
// 3. SYNTHWAVE SEGMENTED SUN & STARFIELD AT HORIZON
// ============================================================================
function createSynthwaveSunTexture(stops, isSegmented = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  for (const s of stops) {
    grad.addColorStop(s.offset, s.color);
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.fill();

  if (isSegmented) {
    // Classic synthwave horizontal scanline cutouts in lower half
    ctx.globalCompositeOperation = 'destination-out';
    const stripes = [
      { y: 275, h: 6 },
      { y: 300, h: 9 },
      { y: 330, h: 12 },
      { y: 365, h: 16 },
      { y: 405, h: 22 },
      { y: 452, h: 28 }
    ];
    for (const s of stripes) {
      ctx.fillRect(0, s.y, 512, s.h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sunTextures = [
  // Mode 0: Outrun Palms (pastel yellow -> peach -> orchid segmented)
  createSynthwaveSunTexture([
    { offset: 0.0, color: '#fff078' },
    { offset: 0.5, color: '#ffb347' },
    { offset: 1.0, color: '#f264af' }
  ], true),
  // Mode 1: The Drive (soft cream-gold dusk sun)
  createSynthwaveSunTexture([
    { offset: 0.0, color: '#fff3b0' },
    { offset: 1.0, color: '#ffb870' }
  ], false),
  // Mode 2: Windmill Sunset (pale-gold sunset sun)
  createSynthwaveSunTexture([
    { offset: 0.0, color: '#fff7c2' },
    { offset: 1.0, color: '#ffaa3b' }
  ], false)
];

function createSkyGradientTexture(topHex, midHex, horizonHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topHex);
  if (midHex) {
    grad.addColorStop(0.5, midHex);
  }
  grad.addColorStop(1.0, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const sunGroup = new THREE.Group();
const sunGeo = new THREE.PlaneGeometry(116, 116);
const sunMat = new THREE.MeshBasicMaterial({
  map: sunTextures[0],
  color: neonColor(0xffffff, 1.10),
  transparent: true,
  fog: false,
  depthWrite: false
});
const sunMesh = new THREE.Mesh(sunGeo, sunMat);
sunMesh.position.set(0, 31, -320);
sunMesh.renderOrder = -6;
sunGroup.add(sunMesh);
scene.add(sunGroup);

// Crisp soft-circle twilight starfield (eliminates square pixel confetti!)
function createSoftStarTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.35, 'rgba(235, 240, 255, 0.72)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const starCount = 720;
const starGeo = new THREE.BufferGeometry();
const starPositions = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);

for (let i = 0; i < starCount; i++) {
  starPositions[i * 3] = (Math.random() - 0.5) * 460;
  starPositions[i * 3 + 1] = Math.random() * 145 + 16;
  starPositions[i * 3 + 2] = -Math.random() * 320 - 30;

  const r = Math.random();
  const palette = r > 0.45 ? new THREE.Color(0xfff4e6) : (r > 0.18 ? new THREE.Color(0xc8ecff) : new THREE.Color(0xffb8d8));
  starColors[i * 3] = palette.r;
  starColors[i * 3 + 1] = palette.g;
  starColors[i * 3 + 2] = palette.b;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

const starMat = new THREE.PointsMaterial({
  size: 1.05,
  map: createSoftStarTexture(),
  vertexColors: true,
  transparent: true,
  opacity: 0.62,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fog: false,
  sizeAttenuation: true
});
const starField = new THREE.Points(starGeo, starMat);
scene.add(starField);

// ============================================================================
// 4. ENDLESS HIGHWAY, LANE MARKERS, NEON ARCHES & OUTRUN VALLEY TERRAIN
// ============================================================================
const ROAD_LENGTH = 340;
const ROAD_WIDTH = 18;

// Matte-first weathered asphalt highway surface (Nano Banana aggregate + tar cracks + localized damp sheen)
const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH);
const roadMat = new THREE.MeshStandardMaterial({
  color: 0x262032,
  roughness: 0.68,
  metalness: 0.04
});
const roadMesh = new THREE.Mesh(roadGeo, roadMat);
roadMesh.rotation.x = -Math.PI / 2;
roadMesh.position.set(0, 0, -ROAD_LENGTH / 2 + 25);
roadMesh.receiveShadow = true;
roadMesh.castShadow = false;
scene.add(roadMesh);

const wetRoad = createWetAsphaltRoadSystem({
  THREE,
  renderer,
  scene,
  camera,
  roadMesh,
  roadMat,
  getViewportSize: viewportSize,
  asphaltTexUniform: nanoBanana.getUniform('asphalt'),
  v2AsphaltTextures: v2Assets.textures.asphalt,
  giUniforms: giSystem.uniforms
});

// Continuous shoulder edge lines (MeshStandardMaterial + receiveShadow so real shadows fall cleanly across markings!
// Lifted to Y=0.028 + polygonOffset + depthWrite:false -> ZERO road z-fighting!)
const outerRailMat = new THREE.MeshStandardMaterial({
  color: 0xff9429,
  emissive: new THREE.Color(0xff9429),
  emissiveIntensity: 0.42,
  roughness: 0.72,
  metalness: 0.04,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -3
});
const innerRailMat = new THREE.MeshStandardMaterial({
  color: 0xff55aa,
  emissive: new THREE.Color(0xff55aa),
  emissiveIntensity: 0.36,
  roughness: 0.72,
  metalness: 0.04,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -3
});

function createGlowingRail(xPos, mat, width = 0.22) {
  const geo = new THREE.PlaneGeometry(width, ROAD_LENGTH);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(xPos, 0.028, -ROAD_LENGTH / 2 + 25);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return mesh;
}

// Positioned at +-8.50 and +-8.12 so shoulder markings stay 100% clear of curbs, barriers & bollard baseplates
const outerRails = [
  createGlowingRail(-8.50, outerRailMat, 0.16),
  createGlowingRail(8.50, outerRailMat, 0.16)
];
const innerRails = [
  createGlowingRail(-8.12, innerRailMat, 0.08),
  createGlowingRail(8.12, innerRailMat, 0.08)
];

// Scrolling Dashed Lane Dividers (3 lanes — MeshStandardMaterial + receiveShadow + polygonOffset -> realistic shadowed markings!)
const dashObjects = [];
const dashGeo = new THREE.PlaneGeometry(0.16, 4.2);
const dashMatCyan = new THREE.MeshStandardMaterial({
  color: 0x00f3ff,
  emissive: new THREE.Color(0x00f3ff),
  emissiveIntensity: 0.44,
  roughness: 0.74,
  metalness: 0.04,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4
});
const dashMatPink = new THREE.MeshStandardMaterial({
  color: 0xff007f,
  emissive: new THREE.Color(0xff007f),
  emissiveIntensity: 0.44,
  roughness: 0.74,
  metalness: 0.04,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4
});

const laneXPositions = [-3.0, 0.0, 3.0];
const numDashesPerLane = 28;
const dashSpacing = 11;

for (let l = 0; l < laneXPositions.length; l++) {
  for (let i = 0; i < numDashesPerLane; i++) {
    const mat = l === 1 ? dashMatPink : dashMatCyan;
    const dash = new THREE.Mesh(dashGeo, mat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(laneXPositions[l], 0.032, 20 - i * dashSpacing);
    dash.receiveShadow = true;
    dash.castShadow = false;
    dash.renderOrder = 2;
    scene.add(dash);
    dashObjects.push(dash);
  }
}

// ============================================================================
// 4B. 5-ROAD INTERACTIVE SYSTEM METADATA & 3D PROP ENGINE
// ============================================================================
export const ROAD_MODES = [
  {
    index: 0,
    id: 'outrun',
    name: 'OUTRUN PALMS',
    modelPath: 'assets/models/night-drive-outrun.glb',
    skyTopHex: '#12062c',
    skyMidHex: '#2a0c44',
    skyHorizonHex: '#4a1568',
    fogHex: '#240b3d',
    fogDensity: 0.0035,
    roadColorHex: '#252034',
    roadRoughness: 0.68,
    roadMetalness: 0.04,
    laneDashes: ['#ff9429', '#ff55aa'],
    terrainWireHex: '#a855f7',
    underglowHex: '#ff0077',
    cssCyan: '#00e5ff',
    cssMagenta: '#ff2a85',
    cssBgDeep: '#12062c',
    showSun: true,
    sunTexIndex: 0,
    showTerrain: true,
    showStars: true,
    showCity: false,
    segmentLength: 16,
    hemiSkyHex: '#7e5596',
    hemiGroundHex: '#150c1e',
    hemiIntensity: 0.56,
    sunKeyHex: '#ff9a62',
    sunKeyIntensity: 2.35,
    sunKeyDir: [-0.62, 0.42, -0.66],
    rimHex: '#60b8f0',
    rimIntensity: 0.40,
    rimDir: [0.64, 0.34, 0.68],
    lampPools: {
      spacing: 8,
      zPhaseOffset: 4.0,
      color: '#ffa462',
      intensity: 34,
      distance: 24,
      y: 6.4,
      xAlternating: 5.8
    }
  },
  {
    index: 1,
    id: 'reactor',
    name: 'MAKO REACTOR',
    modelPath: 'assets/models/night-drive-reactor.glb',
    skyTopHex: '#040c0a',
    skyMidHex: '#081814',
    skyHorizonHex: '#0e2822',
    fogHex: '#091f1a',
    fogDensity: 0.0028,
    roadColorHex: '#242e30',
    roadRoughness: 0.68,
    roadMetalness: 0.04,
    laneDashes: ['#44ffcc', '#ffcc00'],
    terrainWireHex: '#33ffbb',
    underglowHex: '#00ffaa',
    cssCyan: '#22ffaa',
    cssMagenta: '#ffcc00',
    cssBgDeep: '#040c0a',
    showSun: false,
    showTerrain: false,
    showStars: false,
    showCity: false,
    showMidgarCity: false,
    showMakoReactor: true,
    segmentLength: 16,
    hemiSkyHex: '#2f6e60',
    hemiGroundHex: '#0a1414',
    hemiIntensity: 0.54,
    sunKeyHex: '#88ffd4',
    sunKeyIntensity: 2.15,
    sunKeyDir: [0.46, 0.62, -0.64],
    rimHex: '#ffaa44',
    rimIntensity: 0.44,
    rimDir: [-0.55, 0.38, 0.74],
    lampPools: {
      spacing: 16,
      zPhaseOffset: -2.0,
      color: '#3effbe',
      altColor: '#ffaa38',
      intensity: 44,
      distance: 26,
      y: 5.8,
      xAlternating: 5.6
    }
  },
  {
    index: 2,
    id: 'midgar',
    name: 'MIDGAR EXPRESSWAY',
    modelPath: 'assets/models/night-drive-midgar.glb',
    skyTopHex: '#050d10',
    skyMidHex: '#0a191e',
    skyHorizonHex: '#122c30',
    fogHex: '#0c2226',
    fogDensity: 0.0031,
    roadColorHex: '#252f34',
    roadRoughness: 0.70,
    roadMetalness: 0.04,
    laneDashes: ['#d8ece8', '#e6b830'],
    terrainWireHex: '#88ffdd',
    underglowHex: '#00e699',
    cssCyan: '#00d68f',
    cssMagenta: '#ff9933',
    cssBgDeep: '#050d10',
    showSun: false,
    showTerrain: false,
    showStars: false,
    showCity: false,
    showMidgarCity: true,
    segmentLength: 16,
    hemiSkyHex: '#35666e',
    hemiGroundHex: '#0b1418',
    hemiIntensity: 0.54,
    sunKeyHex: '#a8f2e4',
    sunKeyIntensity: 2.10,
    sunKeyDir: [-0.48, 0.60, -0.64],
    rimHex: '#ffad4c',
    rimIntensity: 0.44,
    rimDir: [0.56, 0.36, 0.74],
    lampPools: {
      spacing: 16,
      zPhaseOffset: -2.0,
      color: '#ffaa44',
      altColor: '#48f0cc',
      intensity: 42,
      distance: 26,
      y: 5.6,
      xAlternating: 5.8
    }
  },
  {
    index: 3,
    id: 'city',
    name: 'THE DRIVE',
    modelPath: 'assets/models/night-drive-city.glb',
    skyTopHex: '#1f0a28',
    skyMidHex: '#771e48',
    skyHorizonHex: '#e84a6f',
    fogHex: '#4a1638',
    fogDensity: 0.0030,
    roadColorHex: '#0a0a14',
    roadRoughness: 0.22,
    laneDashes: ['#ffaa33', '#ffffff'],
    terrainWireHex: '#ff55aa',
    underglowHex: '#ff7733',
    cssCyan: '#ffaa33',
    cssMagenta: '#ff3377',
    cssBgDeep: '#1f0a28',
    showSun: true,
    sunTexIndex: 1,
    showTerrain: false,
    showStars: true,
    showCity: true,
    segmentLength: 16,
    ambientLightHex: '#2a1424',
    ambientIntensity: 1.5,
    horizonLightHex: '#ff5c77',
    horizonIntensity: 1.8,
    cityRimHex: '#ffaa33',
    cityRimIntensity: 1.3
  },
  {
    index: 4,
    id: 'windmill',
    name: 'WINDMILL SUNSET',
    modelPath: 'assets/models/night-drive-windmill.glb',
    skyTopHex: '#28070e',
    skyMidHex: '#882218',
    skyHorizonHex: '#f26424',
    fogHex: '#5c1818',
    fogDensity: 0.0028,
    roadColorHex: '#120c18',
    roadRoughness: 0.40,
    laneDashes: ['#ffdd55', '#ffffff'],
    terrainWireHex: '#c85a32',
    underglowHex: '#ff8833',
    cssCyan: '#ffcc44',
    cssMagenta: '#ff5533',
    cssBgDeep: '#28070e',
    showSun: true,
    sunTexIndex: 2,
    showTerrain: true,
    showStars: true,
    showCity: false,
    segmentLength: 16,
    ambientLightHex: '#36151a',
    ambientIntensity: 1.3,
    horizonLightHex: '#f25424',
    horizonIntensity: 2.0,
    cityRimHex: '#ffcc44',
    cityRimIntensity: 1.0
  },
  {
    index: 5,
    id: 'tunnel',
    name: 'AMBIENT TUNNEL',
    modelPath: 'assets/models/night-drive-tunnel.glb',
    skyTopHex: '#020408',
    skyMidHex: '#03060c',
    skyHorizonHex: '#040810',
    fogHex: '#050a14',
    fogDensity: 0.012,
    roadColorHex: '#050810',
    roadRoughness: 0.12,
    laneDashes: ['#00ddff', '#ffaa22'],
    terrainWireHex: '#0077ff',
    underglowHex: '#0077ff',
    cssCyan: '#00ddff',
    cssMagenta: '#0055ff',
    cssBgDeep: '#020408',
    showSun: false,
    showTerrain: false,
    showStars: false,
    showCity: false,
    segmentLength: 12,
    ambientLightHex: '#081428',
    ambientIntensity: 1.2,
    horizonLightHex: '#0077ff',
    horizonIntensity: 0.8,
    cityRimHex: '#00e65c',
    cityRimIntensity: 1.1
  }
];

// Instantiate bespoke Road World modules (Modes 0, 3, 4, 5) and merge metadata BEFORE skyTextures precompute
const roadWorlds = {
  0: createOutrunWorld({ THREE, scene, neonColor, v2Assets }),
  3: createDriveWorld({ THREE, scene, neonColor, giSystem, nanoBanana, v2Assets }),
  4: createWindmillWorld({ THREE, scene, neonColor, giSystem, nanoBanana, v2Assets }),
  5: createTunnelWorld({ THREE, scene, neonColor, giSystem, nanoBanana })
};

for (const [idxStr, world] of Object.entries(roadWorlds)) {
  const idx = Number(idxStr);
  if (world?.modeOverrides && ROAD_MODES[idx]) {
    Object.assign(ROAD_MODES[idx], world.modeOverrides);
  }
  if (world?.sunConfig?.stops && ROAD_MODES[idx]) {
    const sunTex = createSynthwaveSunTexture(
      world.sunConfig.stops,
      Boolean(world.sunConfig.isSegmented)
    );
    sunTextures.push(sunTex);
    ROAD_MODES[idx].sunTexIndex = sunTextures.length - 1;
  }
}

// Precompute vertical sky gradient CanvasTextures for all 6 road modes
const skyTextures = ROAD_MODES.map((m) =>
  createSkyGradientTexture(m.skyTopHex, m.skyMidHex, m.skyHorizonHex)
);

const gltfLoader = new GLTFLoader();
const loadedModelTemplates = {};
const activeEnvPropGroups = [];
let activeWindmillRotors = [];
let envPropsSegmentSpacing = 16;
let envPropsTotalSpan = 288;
let currentRoadMode = 0;

const pendingModelLoads = new Map();
function loadModelTemplate(path) {
  if (loadedModelTemplates[path]) {
    return Promise.resolve(loadedModelTemplates[path]);
  }
  if (pendingModelLoads.has(path)) {
    return pendingModelLoads.get(path);
  }
  const promise = loadGLBQueued(gltfLoader, path, { retries: 5, baseDelayMs: 280 })
    .then((gltf) => {
      pendingModelLoads.delete(path);
      gltf.scene.traverse((child) => {
        if (child.isMesh && child.material) {
          // Preserve authored face culling (avoid forcing DoubleSide on closed walls which causes backface bleed/acne)
          const isEmissiveOnly = child.material.isMeshBasicMaterial ||
            (child.material.emissiveIntensity && child.material.emissiveIntensity > 1.5);
          child.castShadow = !isEmissiveOnly;
          child.receiveShadow = !isEmissiveOnly;
        }
      });
      loadedModelTemplates[path] = gltf.scene;
      try {
        renderer.compile(gltf.scene, camera, scene);
      } catch {
        // ignore shader pre-warm notice
      }
      return gltf.scene;
    })
    .catch((err) => {
      pendingModelLoads.delete(path);
      console.warn(`[NightDrive] Model load notice for ${path}:`, err);
      return null;
    });
  pendingModelLoads.set(path, promise);
  return promise;
}

function spawnEnvPropsForMode(modeIdx) {
  const mode = ROAD_MODES[modeIdx];
  for (const prop of activeEnvPropGroups) {
    scene.remove(prop);
  }
  activeEnvPropGroups.length = 0;
  activeWindmillRotors = [];
  Object.values(roadWorlds).forEach((w) => w?.onResetSegments?.());

  const spacing = mode.segmentLength || 16;
  const world = roadWorlds[modeIdx];
  const numSegments = world?.usesV2Segments
    ? (spacing >= 24 ? 10 : 14)
    : Math.round(288 / spacing);
  envPropsSegmentSpacing = spacing;
  envPropsTotalSpan = numSegments * spacing;

  // High-Fidelity Headless Blender 4.5 v2 Segment Builder Path (Modes 0 Outrun, 3 The Drive, 4 Windmill)
  if (world?.usesV2Segments) {
    const firstSeg = world.createSegment(0);
    if (!firstSeg) {
      for (let i = 0; i < numSegments; i++) {
        const placeholder = new THREE.Group();
        placeholder.position.z = spacing - i * spacing;
        if (mode.id === 'windmill') {
          const rotorPlaceholder = new THREE.Group();
          rotorPlaceholder.name = 'Rotor';
          placeholder.add(rotorPlaceholder);
          activeWindmillRotors.push(rotorPlaceholder);
        }
        scene.add(placeholder);
        activeEnvPropGroups.push(placeholder);
      }
      if (window.NightDrive) {
        window.NightDrive.activeWindmillRotors = activeWindmillRotors;
      }
      world.ensureAssetsLoaded().then((ok) => {
        if (ok && currentRoadMode === modeIdx) {
          spawnEnvPropsForMode(modeIdx);
        }
      });
      return;
    }

    for (let i = 0; i < numSegments; i++) {
      const seg = i === 0 ? firstSeg : world.createSegment(i);
      const zPos = spacing - i * spacing;
      seg.position.set(0, seg.userData?.yStagger || 0, zPos);
      scene.add(seg);
      activeEnvPropGroups.push(seg);

      if (mode.id === 'windmill') {
        seg.traverse((child) => {
          if (child.name && /rotor/i.test(child.name)) {
            activeWindmillRotors.push(child);
          }
        });
      }
    }
    if (window.NightDrive) {
      window.NightDrive.activeWindmillRotors = activeWindmillRotors;
    }
    return;
  }

  const template = loadedModelTemplates[mode.modelPath];

  if (!template) {
    for (let i = 0; i < numSegments; i++) {
      const placeholder = new THREE.Group();
      placeholder.position.z = spacing - i * spacing;
      if (mode.id === 'windmill') {
        const rotorPlaceholder = new THREE.Group();
        rotorPlaceholder.name = 'Rotor';
        placeholder.add(rotorPlaceholder);
        activeWindmillRotors.push(rotorPlaceholder);
      }
      scene.add(placeholder);
      activeEnvPropGroups.push(placeholder);
    }
    if (window.NightDrive) {
      window.NightDrive.activeWindmillRotors = activeWindmillRotors;
    }
    loadModelTemplate(mode.modelPath).then((loaded) => {
      if (currentRoadMode === modeIdx && loaded) {
        spawnEnvPropsForMode(modeIdx);
      }
    });
    return;
  }

  for (let i = 0; i < numSegments; i++) {
    const clone = template.clone(true);
    const zPos = spacing - i * spacing;
    // Alternating micro-stagger + tiny Z trim eliminates coplanar seam z-fighting on repeating GLB tiles
    clone.position.set(0, (i % 2) * 0.005, zPos);
    clone.scale.z = 0.9985;
    scene.add(clone);
    activeEnvPropGroups.push(clone);

    roadWorlds[modeIdx]?.onCloneSegment?.(clone, i);

    // Fuse Nano Banana weathered PBR + C++ 3-bounce L1 SH indirect GI onto Modes 0, 1, 2 repeating props
    if (modeIdx === 0 || modeIdx === 1 || modeIdx === 2) {
      clone.traverse((child) => {
        if (!child.isMesh || !child.material || !child.material.isMeshStandardMaterial) return;
        if (modeIdx === 1 || modeIdx === 2) {
          attachWeatheredPBRAndGIShader(child.material, {
            texUniform: nanoBanana.getUniform('steel'),
            giUniforms: giSystem.uniforms,
            scale: 0.28,
            albedoBlend: 0.42,
            sobelStrength: 0.48,
            grimeStrength: 0.34,
            wetSheen: 0.14,
            giScale: modeIdx === 1 ? 1.22 : 1.12,
            useLocalTriplanar: true,
            sampleWorldGI: true,
            tag: modeIdx === 1 ? 'mako-steel' : 'midgar-steel'
          });
        } else {
          attachWeatheredPBRAndGIShader(child.material, {
            texUniform: nanoBanana.getUniform('concrete'),
            giUniforms: giSystem.uniforms,
            scale: 0.24,
            albedoBlend: 0.24,
            sobelStrength: 0.32,
            grimeStrength: 0.18,
            wetSheen: 0.08,
            giScale: 0.98,
            useLocalTriplanar: true,
            sampleWorldGI: true,
            tag: 'outrun-arch'
          });
        }
      });

      // Attach high-fidelity multi-part procedural roadside architecture per mode!
      if (modeIdx === 0) {
        clone.add(outrunRoadsideTemplate.clone(true));
      } else if (modeIdx === 1) {
        clone.add((i % 2 === 0 ? reactorRoadsideTemplates.withCross : reactorRoadsideTemplates.standard).clone(true));
      } else if (modeIdx === 2) {
        clone.add((i % 2 === 0 ? midgarRoadsideTemplates.withCross : midgarRoadsideTemplates.standard).clone(true));
      }
    }

    if (mode.id === 'windmill') {
      clone.traverse((child) => {
        if (child.name && /rotor/i.test(child.name)) {
          activeWindmillRotors.push(child);
        }
      });
    }
  }

  if (window.NightDrive) {
    window.NightDrive.activeWindmillRotors = activeWindmillRotors;
  }
}

// ============================================================================
// 4C. HIGH-FIDELITY PROCEDURAL ROADSIDE MODELS FOR ROADS 1, 2 & 3 (16m TILE)
//   - Road 1 (Outrun Palms): Boulevard lamp posts w/ concrete plinths, beveled
//     sidewalk curbs & raised highway reflector studs
//   - Road 2 & Road 3 (Mako Reactor & Midgar): Layered steel pipe bundles,
//     structural I-beam cross-bracing, elevated maintenance catwalks w/ handrails,
//     yellow/black hazard safety bollards & sagging overhead power conduits
// ============================================================================
function createHazardChevronTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d49a16';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#18191e';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 48, 128);
    ctx.lineTo(i - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle industrial grime overlay
  ctx.fillStyle = 'rgba(20, 22, 24, 0.16)';
  ctx.fillRect(0, 96, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLampPoolTexture(innerRgba, midRgba) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.42, midRgba);
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildOutrunRoadsideTemplate() {
  const tpl = new THREE.Group();
  tpl.name = 'OutrunRoadsideDetail';

  const curbGeos = [];
  const metalGeos = [];
  const studBodyGeos = [];
  const studAmberGeos = [];
  const studCyanGeos = [];
  const lanternGeos = [];

  // Beveled concrete sidewalk curb profile extruded along Z in [-8, +8]
  function makeCurbGeo(side) {
    const sh = new THREE.Shape();
    sh.moveTo(0.0, 0.0);
    sh.lineTo(1.38, 0.0);
    sh.lineTo(1.38, 0.28);
    sh.lineTo(0.14, 0.28);
    sh.lineTo(0.04, 0.20);
    sh.lineTo(0.0, 0.04);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 15.96, bevelEnabled: false });
    g.translate(0, 0, -7.98);
    if (side < 0) g.rotateY(Math.PI);
    g.translate(side * 8.95, 0, 0);
    g.computeVertexNormals();
    return g;
  }

  for (const side of [-1, 1]) {
    curbGeos.push(makeCurbGeo(side));

    // Concrete sidewalk expansion joint seams every 4m
    for (const sz of [-6.0, -2.0, 2.0, 6.0]) {
      const seam = new THREE.BoxGeometry(1.36, 0.03, 0.06);
      seam.translate(side * 9.64, 0.285, sz);
      metalGeos.push(seam);
    }

    // Detailed Multi-Part Boulevard Lamp Post with Stepped Concrete Plinth (staggered z = -6 left, +2 right)
    const lz = side < 0 ? -6.0 : 2.0;
    const lx = side * 9.65;

    // 2-tier stepped octagonal concrete pedestal plinth
    const plinthBot = new THREE.CylinderGeometry(0.36, 0.42, 0.46, 8);
    plinthBot.translate(lx, 0.50, lz);
    curbGeos.push(plinthBot);

    const plinthTop = new THREE.CylinderGeometry(0.28, 0.34, 0.36, 8);
    plinthTop.translate(lx, 0.90, lz);
    curbGeos.push(plinthTop);

    // Fluted dark-iron cast base collar & tapered shaft
    const collar = new THREE.CylinderGeometry(0.18, 0.24, 0.34, 8);
    collar.translate(lx, 1.24, lz);
    metalGeos.push(collar);

    const shaft = new THREE.CylinderGeometry(0.075, 0.12, 4.1, 8);
    shaft.translate(lx, 3.42, lz);
    metalGeos.push(shaft);

    const midRing = new THREE.CylinderGeometry(0.135, 0.135, 0.14, 8);
    midRing.translate(lx, 2.75, lz);
    metalGeos.push(midRing);

    // Curved Miami-boulevard gooseneck lamp arm + decorative diagonal scroll brace
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lx, 5.42, lz),
      new THREE.Vector3(side * 9.25, 6.08, lz),
      new THREE.Vector3(side * 8.30, 6.26, lz),
      new THREE.Vector3(side * 7.56, 6.04, lz)
    ]);
    metalGeos.push(new THREE.TubeGeometry(armCurve, 10, 0.048, 6, false));

    const scrollBrace = makeStrutGeometry(THREE, lx, 4.80, lz, side * 8.62, 6.04, lz, 0.025, 0.025, 5);
    if (scrollBrace) metalGeos.push(scrollBrace);

    // Multi-part hooded boulevard lantern fixture
    const hood = new THREE.ConeGeometry(0.32, 0.22, 8);
    hood.translate(side * 7.50, 6.06, lz);
    metalGeos.push(hood);

    const finial = new THREE.CylinderGeometry(0.02, 0.05, 0.20, 6);
    finial.translate(side * 7.50, 6.24, lz);
    metalGeos.push(finial);

    const globe = new THREE.CylinderGeometry(0.19, 0.14, 0.26, 8);
    globe.translate(side * 7.50, 5.84, lz);
    lanternGeos.push(globe);
  }

  // Highway Reflector Studs ("Botts' Dots" / Cat-Eyes) along lane lines & shoulders every 4m
  for (const sz of [-6.0, -2.0, 2.0, 6.0]) {
    for (const sx of [-8.52, -3.0, 0.0, 3.0, 8.52]) {
      const housing = new THREE.BoxGeometry(0.11, 0.024, 0.11);
      housing.translate(sx, 0.014, sz);
      studBodyGeos.push(housing);

      const lens = new THREE.BoxGeometry(0.075, 0.018, 0.04);
      lens.translate(sx, 0.022, sz + 0.045);
      if (Math.abs(sx) > 7.0 || sx === 0.0) {
        studAmberGeos.push(lens);
      } else {
        studCyanGeos.push(lens);
      }
    }
  }

  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x5c5368,
    roughness: 0.84,
    metalness: 0.04,
    envMapIntensity: 0.30
  });
  const lampMetalMat = new THREE.MeshStandardMaterial({
    color: 0x20192c,
    roughness: 0.52,
    metalness: 0.68,
    envMapIntensity: 0.65
  });
  const studBodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b3844,
    roughness: 0.45,
    metalness: 0.72
  });
  const lanternMat = new THREE.MeshBasicMaterial({ color: neonColor('#ffbe6e', 1.38) });
  const studAmberMat = new THREE.MeshBasicMaterial({ color: neonColor('#ff9d3b', 1.28) });
  const studCyanMat = new THREE.MeshBasicMaterial({ color: neonColor('#28e8ff', 1.24) });

  attachWeatheredPBRAndGIShader(curbMat, {
    texUniform: nanoBanana.getUniform('concrete'),
    giUniforms: giSystem.uniforms,
    scale: 0.30,
    albedoBlend: 0.50,
    sobelStrength: 0.48,
    grimeStrength: 0.30,
    wetSheen: 0.08,
    giScale: 1.12,
    useLocalTriplanar: true,
    sampleWorldGI: true,
    tag: 'outrun-curb-concrete'
  });

  const curbMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, curbGeos), curbMat);
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  tpl.add(curbMesh);

  const metalMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, metalGeos), lampMetalMat);
  metalMesh.castShadow = true;
  metalMesh.receiveShadow = true;
  tpl.add(metalMesh);

  tpl.add(new THREE.Mesh(mergeSimpleGeometries(THREE, studBodyGeos), studBodyMat));
  tpl.add(new THREE.Mesh(mergeSimpleGeometries(THREE, lanternGeos), lanternMat));
  tpl.add(new THREE.Mesh(mergeSimpleGeometries(THREE, studAmberGeos), studAmberMat));
  tpl.add(new THREE.Mesh(mergeSimpleGeometries(THREE, studCyanGeos), studCyanMat));

  // Subtle grounded warm pavement spill beneath each boulevard lamp
  const poolTex = createLampPoolTexture('rgba(255, 186, 108, 0.56)', 'rgba(255, 118, 88, 0.22)');
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0.20,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const poolGeo = new THREE.PlaneGeometry(4.4, 5.6);
  poolGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(poolGeo, poolMat);
    p.position.set(side * 6.3, 0.024, side < 0 ? -6.0 : 2.0);
    p.renderOrder = 1;
    tpl.add(p);
  }

  return tpl;
}

function buildIndustrialCausewayTemplates(variant = 'reactor') {
  const isReactor = variant === 'reactor';
  const catwalkY = isReactor ? 4.35 : 3.90;
  const hazTex = createHazardChevronTexture();

  const steelMat = new THREE.MeshStandardMaterial({
    color: isReactor ? 0x263536 : 0x2c343c,
    roughness: 0.62,
    metalness: 0.58,
    envMapIntensity: 0.60
  });
  const pipeMat = new THREE.MeshStandardMaterial({
    color: isReactor ? 0x364a48 : 0x3e4950,
    roughness: 0.52,
    metalness: 0.66,
    envMapIntensity: 0.68
  });
  const catwalkMat = new THREE.MeshStandardMaterial({
    color: 0x333c42,
    roughness: 0.68,
    metalness: 0.52,
    envMapIntensity: 0.52
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazTex,
    roughness: 0.58,
    metalness: 0.24,
    envMapIntensity: 0.45
  });
  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x1a2024,
    roughness: 0.64,
    metalness: 0.42,
    envMapIntensity: 0.45
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: neonColor(isReactor ? '#38ffbe' : '#ffaa38', 1.32)
  });

  attachWeatheredPBRAndGIShader(steelMat, {
    texUniform: nanoBanana.getUniform('steel'),
    giUniforms: giSystem.uniforms,
    scale: 0.34,
    albedoBlend: 0.44,
    sobelStrength: 0.50,
    grimeStrength: 0.36,
    wetSheen: 0.14,
    giScale: 1.24,
    useLocalTriplanar: true,
    sampleWorldGI: true,
    tag: `${variant}-ibeam-steel`
  });
  attachWeatheredPBRAndGIShader(pipeMat, {
    texUniform: nanoBanana.getUniform('steel'),
    giUniforms: giSystem.uniforms,
    scale: 0.40,
    albedoBlend: 0.38,
    sobelStrength: 0.44,
    grimeStrength: 0.30,
    wetSheen: 0.16,
    giScale: 1.28,
    useLocalTriplanar: true,
    sampleWorldGI: true,
    tag: `${variant}-pipe-steel`
  });
  attachWeatheredPBRAndGIShader(catwalkMat, {
    texUniform: nanoBanana.getUniform('steel'),
    giUniforms: giSystem.uniforms,
    scale: 0.48,
    albedoBlend: 0.40,
    sobelStrength: 0.42,
    grimeStrength: 0.32,
    wetSheen: 0.12,
    giScale: 1.20,
    useLocalTriplanar: true,
    sampleWorldGI: true,
    tag: `${variant}-catwalk-steel`
  });

  function buildTile(hasOverheadCross) {
    const tpl = new THREE.Group();
    const steelGeos = [];
    const pipeGeos = [];
    const catGeos = [];
    const bollardGeos = [];
    const conduitGeos = [];
    const lampGeos = [];

    for (const side of [-1, 1]) {
      // 1. Structural Flanged I-Beam Columns & Diagonal X-Bracing Bays (z = -8, 0, +8)
      const colX = side * 9.75;
      for (const cz of [-7.85, 0.0]) {
        // I-beam web + twin outer/inner flange plates (y = 0..8.6m)
        const web = new THREE.BoxGeometry(0.36, 8.6, 0.10);
        web.translate(colX, 4.3, cz);
        steelGeos.push(web);
        for (const fx of [-0.18, 0.18]) {
          const fl = new THREE.BoxGeometry(0.08, 8.6, 0.34);
          fl.translate(colX + fx, 4.3, cz);
          steelGeos.push(fl);
        }
        // Gusset base pedestal
        const base = new THREE.BoxGeometry(0.58, 0.45, 0.58);
        base.translate(colX, 0.225, cz);
        steelGeos.push(base);
      }

      // Diagonal structural steel X-bracing between bay stanchions (y = 1.6..7.6m)
      for (const [zA, zB] of [[-7.85, 0.0], [0.0, 7.85]]) {
        const d1 = makeStrutGeometry(THREE, colX, 4.6, zA, colX, 7.9, zB, 0.048, 0.048, 5);
        const d2 = makeStrutGeometry(THREE, colX, 7.9, zA, colX, 4.6, zB, 0.048, 0.048, 5);
        if (d1) steelGeos.push(d1);
        if (d2) steelGeos.push(d2);
        // Horizontal longitudinal top tie-beam
        const topTie = new THREE.BoxGeometry(0.24, 0.28, 7.85);
        topTie.translate(colX, 8.2, (zA + zB) * 0.5);
        steelGeos.push(topTie);
      }

      // 2. Layered Industrial Steel Pipe Bundles (3 parallel pressure conduits + bolted flange rings!)
      const pipeSpecs = [
        { x: side * 9.40, y: 1.72, r: 0.24 },
        { x: side * 9.52, y: 2.38, r: 0.165 },
        { x: side * 9.56, y: 2.88, r: 0.115 }
      ];
      for (const ps of pipeSpecs) {
        const p = new THREE.CylinderGeometry(ps.r, ps.r, 15.94, 9);
        p.rotateX(Math.PI / 2);
        p.translate(ps.x, ps.y, 0);
        pipeGeos.push(p);

        // Bolted circular pipe flange collars every 4m
        for (const fz of [-6.0, -2.0, 2.0, 6.0]) {
          const flange = new THREE.CylinderGeometry(ps.r + 0.065, ps.r + 0.065, 0.12, 9);
          flange.rotateX(Math.PI / 2);
          flange.translate(ps.x, ps.y, fz);
          steelGeos.push(flange);
        }
      }
      // Industrial handwheel pressure valve on lower main conduit
      const valveStem = new THREE.CylinderGeometry(0.032, 0.032, 0.34, 6);
      valveStem.rotateZ(Math.PI / 2);
      valveStem.translate(side * 9.08, 1.72, 2.0);
      steelGeos.push(valveStem);
      const valveWheel = new THREE.TorusGeometry(0.18, 0.025, 6, 10);
      valveWheel.rotateY(Math.PI / 2);
      valveWheel.translate(side * 8.92, 1.72, 2.0);
      steelGeos.push(valveWheel);

      // 3. Elevated Cantilevered Maintenance Catwalks with Knee-Braces & Twin Tubular Handrails
      const cwX = side * 9.12;
      // Catwalk grated deck & toe kickplate (15.94m avoids tile seam coplanar z-fighting)
      const deck = new THREE.BoxGeometry(1.16, 0.12, 15.94);
      deck.translate(cwX, catwalkY, 0);
      catGeos.push(deck);
      const kick = new THREE.BoxGeometry(0.06, 0.18, 15.94);
      kick.translate(side * 8.58, catwalkY + 0.14, 0);
      catGeos.push(kick);

      // Angled triangular steel knee-braces supporting catwalk every 4m
      for (const kz of [-6.0, -2.0, 2.0, 6.0]) {
        const brace = makeStrutGeometry(THREE, side * 9.70, catwalkY - 1.05, kz, side * 8.64, catwalkY - 0.04, kz, 0.045, 0.045, 5);
        if (brace) steelGeos.push(brace);
      }

      // Twin continuous tubular safety handrails + vertical stanchion posts every 2m
      for (const ry of [catwalkY + 0.56, catwalkY + 1.06]) {
        const rail = new THREE.CylinderGeometry(0.028, 0.028, 15.94, 6);
        rail.rotateX(Math.PI / 2);
        rail.translate(side * 8.60, ry, 0);
        catGeos.push(rail);
      }
      for (let pz = -7.0; pz <= 7.01; pz += 2.0) {
        const post = new THREE.CylinderGeometry(0.03, 0.032, 1.12, 6);
        post.translate(side * 8.60, catwalkY + 0.56, pz);
        catGeos.push(post);
      }

      // Under-catwalk industrial work-lamp marker
      const lamp = new THREE.BoxGeometry(0.18, 0.09, 0.52);
      lamp.translate(side * 8.78, catwalkY - 0.10, -2.0);
      lampGeos.push(lamp);

      // 4. Yellow/Black Hazard-Striped Safety Bollards along both highway shoulders (every 4m, clear of shoulder rails!)
      for (const bz of [-6.0, -2.0, 2.0, 6.0]) {
        const basePlate = new THREE.BoxGeometry(0.36, 0.05, 0.36);
        basePlate.translate(side * 8.96, 0.025, bz);
        steelGeos.push(basePlate);

        const body = new THREE.CylinderGeometry(0.125, 0.135, 0.98, 10);
        body.translate(side * 8.96, 0.52, bz);
        bollardGeos.push(body);

        const dome = new THREE.SphereGeometry(0.125, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
        dome.translate(side * 8.96, 1.01, bz);
        steelGeos.push(dome);
      }

      // 5. Longitudinal Sagging Overhead Power Conduits draped seamlessly across 16m bays
      for (const [cxOff, cyTop, sag] of [[0.78, 7.95, 0.58], [1.22, 7.62, 0.72]]) {
        const pts = [];
        for (let s = 0; s <= 10; s++) {
          const z = -8.0 + (s / 10) * 16.0;
          const u = Math.abs(z) / 8.0; // 0 at z=0 pole bracket, 1 at tile seam z=+-8
          const y = cyTop - sag * (2.0 * u - u * u);
          pts.push(new THREE.Vector3(side * (9.75 - cxOff), y, z));
        }
        conduitGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.044, 5, false));
      }
      // Outrigger insulator arm holding longitudinal overhead conduits at z = 0
      const arm = new THREE.BoxGeometry(1.45, 0.12, 0.14);
      arm.translate(side * 9.02, 7.95, 0);
      steelGeos.push(arm);
    }

    // 6. Alternating Overhead Industrial I-Beam Bridge & Cross-Road Sagging Power Conduits (every 32m!)
    if (hasOverheadCross) {
      // Overhead steel truss beam spanning x in [-9.8, +9.8] at y = 8.4..9.15m
      for (const cy of [8.45, 9.15]) {
        const chord = new THREE.BoxGeometry(19.8, 0.16, 0.22);
        chord.translate(0, cy, 0);
        steelGeos.push(chord);
      }
      for (let x = -9.0; x < 8.9; x += 1.8) {
        const d1 = makeStrutGeometry(THREE, x, 8.45, 0, x + 1.8, 9.15, 0, 0.042, 0.042, 5);
        const d2 = makeStrutGeometry(THREE, x + 1.8, 8.45, 0, x, 9.15, 0, 0.042, 0.042, 5);
        if (d1) steelGeos.push(d1);
        if (d2) steelGeos.push(d2);
      }
      // Twin heavy armored sagging power conduits arcing across the expressway!
      for (const [zOff, sagY] of [[-1.6, 0.95], [1.6, 1.25]]) {
        const crossCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-9.4, 8.25, zOff),
          new THREE.Vector3(-4.5, 8.25 - sagY * 0.72, zOff),
          new THREE.Vector3(0.0,  8.25 - sagY, zOff),
          new THREE.Vector3(4.5,  8.25 - sagY * 0.72, zOff),
          new THREE.Vector3(9.4,  8.25, zOff)
        ]);
        conduitGeos.push(new THREE.TubeGeometry(crossCurve, 14, 0.052, 5, false));
      }
    }

    const steelMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, steelGeos), steelMat);
    steelMesh.castShadow = true;
    steelMesh.receiveShadow = true;
    tpl.add(steelMesh);

    const pipeMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, pipeGeos), pipeMat);
    pipeMesh.castShadow = true;
    pipeMesh.receiveShadow = true;
    tpl.add(pipeMesh);

    const catMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, catGeos), catwalkMat);
    catMesh.castShadow = true;
    catMesh.receiveShadow = true;
    tpl.add(catMesh);

    const bollardMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, bollardGeos), hazardMat);
    bollardMesh.castShadow = true;
    bollardMesh.receiveShadow = true;
    tpl.add(bollardMesh);

    const conduitMesh = new THREE.Mesh(mergeSimpleGeometries(THREE, conduitGeos), conduitMat);
    conduitMesh.castShadow = true;
    conduitMesh.receiveShadow = false;
    tpl.add(conduitMesh);

    tpl.add(new THREE.Mesh(mergeSimpleGeometries(THREE, lampGeos), beaconMat));
    return tpl;
  }

  return {
    standard: buildTile(false),
    withCross: buildTile(true)
  };
}

const outrunRoadsideTemplate = buildOutrunRoadsideTemplate();
const reactorRoadsideTemplates = buildIndustrialCausewayTemplates('reactor');
const midgarRoadsideTemplates = buildIndustrialCausewayTemplates('midgar');

// highwayProps alias for backwards compatibility
const highwayProps = activeEnvPropGroups;

// Sequentially preload all 6 road environment packages in background (v2 Blender GLBs for 0/3/4, legacy GLBs for 1/2/5)
(async () => {
  for (const m of ROAD_MODES) {
    const world = roadWorlds[m.index];
    if (world?.usesV2Segments) {
      const ok = await world.ensureAssetsLoaded();
      if (currentRoadMode === m.index && ok) {
        spawnEnvPropsForMode(m.index);
      }
    } else {
      const template = await loadModelTemplate(m.modelPath);
      if (currentRoadMode === m.index && template) {
        spawnEnvPropsForMode(m.index);
      }
    }
  }
})();

// Scrolling Outrun Wireframe Canyon / Mountains flanking the highway
function createTerrainChunk(zOffset) {
  const width = 220;
  const length = 140;
  const segW = 44;
  const segL = 28;

  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const distFromRoad = Math.abs(x) - (ROAD_WIDTH / 2 + 2.5);

    if (distFromRoad > 0) {
      // Smoothly rise into synthwave mountains on both sides of the highway
      const factor = Math.min(distFromRoad / 42, 1.8);
      const wave1 = Math.sin(x * 0.08) * Math.cos(z * 0.089) * 8.5;
      const wave2 = Math.sin(x * 0.19 + z * 0.13) * 3.8;
      const ridge = Math.pow(factor, 1.55) * 16 + Math.abs(wave1 + wave2) * factor;
      pos.setY(i, ridge);
    } else {
      pos.setY(i, -0.15);
    }
  }
  geo.computeVertexNormals();

  const chunkGroup = new THREE.Group();

  const solidMat = new THREE.MeshStandardMaterial({
    color: 0x060212,
    roughness: 0.85,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });
  attachWeatheredPBRAndGIShader(solidMat, {
    texUniform: nanoBanana.getUniform('rock'),
    giUniforms: null,
    scale: 0.085,
    albedoBlend: 0.48,
    sobelStrength: 0.44,
    grimeStrength: 0.16,
    wetSheen: 0.0,
    giScale: 0.0,
    useLocalTriplanar: true,
    sampleWorldGI: false,
    tag: 'terrain-rock'
  });
  const solidMesh = new THREE.Mesh(geo, solidMat);
  chunkGroup.add(solidMesh);

  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x9d00ff,
    wireframe: true,
    transparent: true,
    opacity: 0.42
  });
  const wireMesh = new THREE.Mesh(geo, wireMat);
  chunkGroup.add(wireMesh);

  chunkGroup.position.z = zOffset;
  scene.add(chunkGroup);
  return { group: chunkGroup, solidMat, wireMat, length };
}

const terrainChunks = [
  createTerrainChunk(-30),
  createTerrainChunk(-170)
];

// ============================================================================
// 5. CYBERPUNK MEGACITY SKYLINE AT THE HORIZON
// ============================================================================
function createBuildingWindowTexture(accentColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#05020f';
  ctx.fillRect(0, 0, 128, 256);

  const cols = 8;
  const rows = 24;
  const padX = 4;
  const padY = 4;
  const w = (128 - padX * (cols + 1)) / cols;
  const h = (256 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    const floorLitProbability = Math.random() * 0.65;
    for (let c = 0; c < cols; c++) {
      if (Math.random() < floorLitProbability) {
        ctx.fillStyle = Math.random() > 0.25 ? accentColor : '#ffffff';
        ctx.globalAlpha = 0.55 + Math.random() * 0.45;
        ctx.fillRect(padX + c * (w + padX), padY + r * (h + padY), w, h);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const windowTextures = [
  createBuildingWindowTexture('#00f3ff'),
  createBuildingWindowTexture('#ff007f'),
  createBuildingWindowTexture('#ffae00'),
  createBuildingWindowTexture('#9d4edd')
];

const cityGroup = new THREE.Group();
cityGroup.position.z = -245;
scene.add(cityGroup);

const reactiveCityCaps = [];
const NUM_BUILDINGS = 74;

for (let i = 0; i < NUM_BUILDINGS; i++) {
  // Leave a narrow gap right down the center highway corridor so the road leads into the city core
  const angleSpread = (i / NUM_BUILDINGS - 0.5) * 240;
  let x = angleSpread + (Math.random() - 0.5) * 8;
  if (Math.abs(x) < 9) {
    x += (x < 0 ? -1 : 1) * 9;
  }

  const zDepth = -Math.random() * 55;
  const distCenter = Math.abs(x);
  const maxHeight = Math.max(18, 78 - distCenter * 0.48);
  const height = 14 + Math.random() * maxHeight;
  const width = 4.2 + Math.random() * 6.5;
  const depth = 4.2 + Math.random() * 6.5;

  const tex = windowTextures[i % windowTextures.length];
  const bldgGeo = new THREE.BoxGeometry(width, height, depth);
  const bldgMat = new THREE.MeshStandardMaterial({
    color: 0x090418,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.15,
    roughness: 0.4,
    metalness: 0.6
  });

  const bldg = new THREE.Mesh(bldgGeo, bldgMat);
  bldg.position.set(x, height / 2 - 1, zDepth);
  cityGroup.add(bldg);

  // Glowing neon crown / spire on tall towers
  if (height > 28) {
    const capColor = i % 2 === 0 ? 0x00f3ff : 0xff007f;
    const capGeo = new THREE.BoxGeometry(width * 1.03, 0.55, depth * 1.03);
    const capMat = new THREE.MeshBasicMaterial({ color: neonColor(capColor, 1.3) });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(x, height - 0.8, zDepth);
    cityGroup.add(cap);

    reactiveCityCaps.push({
      mesh: cap,
      baseY: height - 0.8,
      band: i % 16
    });

    if (Math.random() > 0.45) {
      const spireH = 5 + Math.random() * 10;
      const spireGeo = new THREE.CylinderGeometry(0.08, 0.18, spireH, 6);
      const spire = new THREE.Mesh(spireGeo, capMat);
      spire.position.set(x, height + spireH / 2 - 0.8, zDepth);
      cityGroup.add(spire);
    }
  }
}

// ============================================================================
// 5B. FF7 REMAKE MIDGAR METROPOLIS 3D HORIZON SKYLINE (ROAD 5)
// ============================================================================
const midgarCityGroup = new THREE.Group();
midgarCityGroup.position.set(0, 0, 0);
scene.add(midgarCityGroup);

const midgarSearchlights = [];
const midgarMakoCores = [];

// Shared Materials for Midgar Horizon Megastructure (fog: false prevents haze washout)
const shinraHullMat = new THREE.MeshStandardMaterial({
  color: 0x1e242c,
  roughness: 0.50,
  metalness: 0.40,
  fog: false
});
const shinraExoMat = new THREE.MeshStandardMaterial({
  color: 0x2e353f,
  roughness: 0.40,
  metalness: 0.65,
  fog: false
});
const windowCyanMat = new THREE.MeshBasicMaterial({ color: 0x88ffdd, fog: false });
const windowGoldMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e, fog: false });
const makoCoreMat = new THREE.MeshBasicMaterial({ color: 0x00e699, fog: false });
const reactorHullMat = new THREE.MeshStandardMaterial({
  color: 0x222830,
  roughness: 0.50,
  metalness: 0.50,
  fog: false
});
const stackGlowMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, fog: false });
const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xff2222, fog: false });
const plateMat = new THREE.MeshStandardMaterial({
  color: 0x1c2128,
  roughness: 0.55,
  metalness: 0.45,
  fog: false
});
const searchlightMat = new THREE.MeshBasicMaterial({
  color: 0x88ffdd,
  transparent: true,
  opacity: 0.32,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  fog: false
});
const coolingRingMat = new THREE.MeshBasicMaterial({ color: 0xc8ffe8, fog: false });
const craneSteelMat = new THREE.MeshStandardMaterial({
  color: 0x2a323c,
  roughness: 0.45,
  metalness: 0.55,
  fog: false
});
[shinraHullMat, shinraExoMat, reactorHullMat, plateMat, craneSteelMat].forEach((m, i) => {
  attachWeatheredPBRAndGIShader(m, {
    texUniform: nanoBanana.getUniform('steel'),
    giUniforms: null,
    scale: 0.16,
    albedoBlend: 0.38,
    sobelStrength: 0.42,
    grimeStrength: 0.28,
    wetSheen: 0.22,
    giScale: 0.0,
    useLocalTriplanar: false,
    sampleWorldGI: false,
    tag: `midgar-landmark-${i}`
  });
});
const craneWarnMat = new THREE.MeshStandardMaterial({
  color: 0xd4a017,
  roughness: 0.40,
  metalness: 0.40,
  fog: false
});

// Horizon Skyline Group at z = -238m, y = -3.0m so entire 6-tier Shinra Tower (0..140m) frames cleanly below top HUD bar
const midgarHorizonGroup = new THREE.Group();
midgarHorizonGroup.position.set(0, -3.0, -238);
midgarCityGroup.add(midgarHorizonGroup);

// Dedicated Mako architectural illumination for the sculpted 3D Shinra Building (3/4 Side Profile) & Reactors
const shinraApronLight = new THREE.PointLight(0x44ffcc, 2200, 200, 1.4);
shinraApronLight.position.set(-28, 36, 56);
midgarHorizonGroup.add(shinraApronLight);

const shinraDrumKeyLight = new THREE.PointLight(0x66ffe0, 2900, 250, 1.4);
shinraDrumKeyLight.position.set(28, 68, 62);
midgarHorizonGroup.add(shinraDrumKeyLight);

const shinraSpireRimLight = new THREE.PointLight(0xffe0a8, 2400, 250, 1.4);
shinraSpireRimLight.position.set(-36, 108, 48);
midgarHorizonGroup.add(shinraSpireRimLight);

// ----------------------------------------------------------------------------
// A. Authentic Sculpted 3D Midgar City & Shinra Building (assets/models/night-drive-midgar-city.glb)
// ----------------------------------------------------------------------------
let midgarCityModel = null;
loadGLBQueued(gltfLoader, 'assets/models/night-drive-midgar-city.glb', { retries: 5, baseDelayMs: 280 })
  .then((gltf) => {
    midgarCityModel = gltf.scene;
    midgarCityModel.scale.set(0.84, 0.84, 0.84);
    midgarCityModel.traverse((child) => {
      if (child.isMesh && child.material) {
        child.material.fog = false;
        if (child.material.isMeshStandardMaterial) {
          child.material.roughness = 0.36;
          child.material.metalness = 0.58;
          child.material.emissiveIntensity = 1.35;
          attachWeatheredPBRAndGIShader(child.material, {
            texUniform: nanoBanana.getUniform('steel'),
            giUniforms: null,
            scale: 0.08,
            albedoBlend: 0.34,
            sobelStrength: 0.36,
            grimeStrength: 0.24,
            wetSheen: 0.18,
            giScale: 0.0,
            useLocalTriplanar: true,
            sampleWorldGI: false,
            tag: 'midgar-horizon-glb'
          });
        }
      }
    });
    midgarCityModel.position.set(0, 0, 0);
    midgarHorizonGroup.add(midgarCityModel);
    try {
      renderer.compile(midgarCityModel, camera, scene);
    } catch {
      // ignore shader pre-warm notice
    }
    console.log('[NightDrive] Loaded authentic 3D Midgar City & Shinra HQ Tower GLB');
  })
  .catch((err) => {
    console.warn('[NightDrive] Failed to load night-drive-midgar-city.glb:', err);
  });

// Subtle atmospheric searchlight beams (kept low-opacity so the sculpted rooftop spire & red aviation beacon stay crisp)
searchlightMat.opacity = 0.015;
const beamGeo = new THREE.CylinderGeometry(0.4, 6.0, 90, 16, 1, true);
beamGeo.translate(0, 45, 0);

const searchlight1 = new THREE.Mesh(beamGeo, searchlightMat);
searchlight1.position.set(-7.2, 106, 2.0);
searchlight1.rotation.x = 0.25;
searchlight1.rotation.z = -0.28;
midgarHorizonGroup.add(searchlight1);
midgarSearchlights.push({ mesh: searchlight1, baseRotZ: -0.28, phase: 0.0, speed: 0.65 });

const searchlight2 = new THREE.Mesh(beamGeo, searchlightMat);
searchlight2.position.set(7.2, 106, -2.0);
searchlight2.rotation.x = -0.25;
searchlight2.rotation.z = 0.28;
midgarHorizonGroup.add(searchlight2);
midgarSearchlights.push({ mesh: searchlight2, baseRotZ: 0.28, phase: 1.8, speed: 0.55 });

// ----------------------------------------------------------------------------
// D. Midground Discrete Landmarks (Cooling Towers & Cranes)
// ----------------------------------------------------------------------------
function createMidgarCoolingTower(height, rBase, rTop, ringHeights) {
  const g = new THREE.Group();
  // Hyperboloid tapered industrial cooling tower hull
  const hullGeo = new THREE.CylinderGeometry(rTop, rBase, height, 24);
  const hull = new THREE.Mesh(hullGeo, reactorHullMat);
  hull.position.y = height / 2;
  g.add(hull);

  // Flared top rim collar
  const rimGeo = new THREE.CylinderGeometry(rTop + 0.35, rTop, 1.2, 24);
  const rim = new THREE.Mesh(rimGeo, shinraExoMat);
  rim.position.y = height + 0.6;
  g.add(rim);

  // Heavy foundation plinth
  const plinthGeo = new THREE.CylinderGeometry(rBase + 0.8, rBase + 1.2, 2.5, 20);
  const plinth = new THREE.Mesh(plinthGeo, plateMat);
  plinth.position.y = 1.25;
  g.add(plinth);

  // 4 Illuminated Mako containment rings
  ringHeights.forEach((ry) => {
    const ringT = ry / height;
    const rAtY = rBase + (rTop - rBase) * ringT;
    const ringGeo = new THREE.CylinderGeometry(rAtY + 0.16, rAtY + 0.16, 0.55, 24, 1, true);
    const ring = new THREE.Mesh(ringGeo, coolingRingMat);
    ring.position.y = ry;
    g.add(ring);
  });

  // Vertical structural buttresses
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.35, height, 0.45), shinraExoMat);
    const midR = (rBase + rTop) * 0.5 + 0.1;
    buttress.position.set(Math.cos(a) * midR, height / 2, Math.sin(a) * midR);
    buttress.rotation.y = -a;
    g.add(buttress);
  }
  return g;
}

// Hero 4-Ring Cooling Tower (far right flank, keeping central Shinra Tower & Mako Reactors 100% clear)
const heroCoolingTower = createMidgarCoolingTower(26, 4.2, 3.0, [6.5, 12.0, 17.5, 23.0]);
heroCoolingTower.position.set(52.0, 0, -95.0);
midgarCityGroup.add(heroCoolingTower);

// Secondary Cooling Tower (far left flank)
const secondaryCoolingTower = createMidgarCoolingTower(30, 4.6, 3.4, [8.0, 15.0, 22.0, 28.0]);
secondaryCoolingTower.position.set(-54.0, 0, -115.0);
midgarCityGroup.add(secondaryCoolingTower);

// Construction Lattice Tower Cranes with flashing beacons
function createMidgarCrane(mastHeight, jibLength, jibRotY) {
  const g = new THREE.Group();
  const mastGeo = new THREE.BoxGeometry(1.6, mastHeight, 1.6);
  const mastMesh = new THREE.Mesh(mastGeo, craneSteelMat);
  mastMesh.position.y = mastHeight / 2;
  g.add(mastMesh);

  const cabinGeo = new THREE.BoxGeometry(2.4, 2.2, 3.2);
  const cabin = new THREE.Mesh(cabinGeo, craneWarnMat);
  cabin.position.set(0, mastHeight + 1.1, 0);
  cabin.rotation.y = jibRotY;
  g.add(cabin);

  const apexGeo = new THREE.ConeGeometry(0.8, 6.0, 4);
  const apex = new THREE.Mesh(apexGeo, craneSteelMat);
  apex.position.set(0, mastHeight + 5.2, 0);
  g.add(apex);

  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.7), beaconRedMat);
  beacon.position.set(0, mastHeight + 8.6, 0);
  g.add(beacon);

  const jibGeo = new THREE.BoxGeometry(jibLength, 1.2, 1.2);
  jibGeo.translate(jibLength / 2, 0, 0);
  const jib = new THREE.Mesh(jibGeo, craneWarnMat);
  jib.position.set(0, mastHeight + 1.8, 0);
  jib.rotation.y = jibRotY;
  g.add(jib);

  const cJibLen = jibLength * 0.35;
  const cJibGeo = new THREE.BoxGeometry(cJibLen, 1.0, 1.0);
  cJibGeo.translate(-cJibLen / 2, 0, 0);
  const cJib = new THREE.Mesh(cJibGeo, craneSteelMat);
  cJib.position.set(0, mastHeight + 1.8, 0);
  cJib.rotation.y = jibRotY;
  g.add(cJib);

  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.4), plateMat);
  counterweight.position.set(
    -Math.cos(jibRotY) * (cJibLen - 0.8),
    mastHeight + 1.4,
    Math.sin(jibRotY) * (cJibLen - 0.8)
  );
  g.add(counterweight);

  return g;
}

// Crane 1 (Far left outer flank, jib angled outward away from central vista)
const midgarCrane1 = createMidgarCrane(38.0, 18.0, 2.65);
midgarCrane1.position.set(-46.0, 0, -90.0);
midgarCityGroup.add(midgarCrane1);

// Crane 2 (Far right outer flank, jib angled outward away from central vista)
const midgarCrane2 = createMidgarCrane(42.0, 20.0, -0.45);
midgarCrane2.position.set(48.0, 0, -130.0);
midgarCityGroup.add(midgarCrane2);

// Initial visibility synchronized to active road mode
midgarCityGroup.visible = Boolean(ROAD_MODES[currentRoadMode]?.showMidgarCity);

// ============================================================================
// 5C. ROAD 6 MAKO REACTOR 01 (FF7 REMAKE SECTOR 1 REACTOR MEGASTRUCTURE)
// ============================================================================
const makoReactorGroup = new THREE.Group();
scene.add(makoReactorGroup);

const makoReactorHorizonGroup = new THREE.Group();
makoReactorHorizonGroup.position.set(0, -2.5, -190);
makoReactorGroup.add(makoReactorHorizonGroup);

// Dedicated point lights to sculpt the Mako Reactor 01 armor ribs, 壱/01 chest, and crown dome
const reactorPortalLight = new THREE.PointLight(0x44ffcc, 1200, 140, 1.4);
reactorPortalLight.position.set(0, 14, 48);
makoReactorHorizonGroup.add(reactorPortalLight);

const reactorChestLight = new THREE.PointLight(0x88ffdd, 1600, 180, 1.4);
reactorChestLight.position.set(0, 52, 54);
makoReactorHorizonGroup.add(reactorChestLight);

const reactorCrownLight = new THREE.PointLight(0xff4433, 900, 140, 1.4);
reactorCrownLight.position.set(0, 92, 42);
makoReactorHorizonGroup.add(reactorCrownLight);

const gltfMakoReactorLoader = new GLTFLoader();
loadGLBQueued(gltfMakoReactorLoader, 'assets/models/night-drive-mako-reactor.glb', { retries: 5, baseDelayMs: 280 })
  .then((gltf) => {
    const model = gltf.scene;
    model.position.set(0, 0, 0);
    model.scale.set(0.88, 0.88, 0.88);
    model.traverse((child) => {
      if (child.isMesh && child.material) {
        child.material.fog = false;
        child.material.roughness = 0.78;
        child.material.metalness = 0.20;
        if ('emissiveIntensity' in child.material) {
          child.material.emissiveIntensity = 1.28;
        }
        if (child.material.isMeshStandardMaterial) {
          attachWeatheredPBRAndGIShader(child.material, {
            texUniform: nanoBanana.getUniform('steel'),
            giUniforms: null,
            scale: 0.08,
            albedoBlend: 0.38,
            sobelStrength: 0.42,
            grimeStrength: 0.28,
            wetSheen: 0.20,
            giScale: 0.0,
            useLocalTriplanar: true,
            sampleWorldGI: false,
            tag: 'mako-reactor-glb'
          });
        }
        child.material.needsUpdate = true;
      }
    });
    makoReactorHorizonGroup.add(model);
    try {
      renderer.compile(model, camera, scene);
    } catch {
      // ignore shader pre-warm notice
    }
  })
  .catch((err) => {
    console.warn('[NightDrive] Mako Reactor 01 GLB load notice:', err);
  });

// Flanking industrial Sector 1 cranes along the outer causeway flanks
const reactorCrane1 = createMidgarCrane(40.0, 19.0, 2.55);
reactorCrane1.position.set(-44.0, 0, -95.0);
makoReactorGroup.add(reactorCrane1);

const reactorCrane2 = createMidgarCrane(44.0, 21.0, -0.50);
reactorCrane2.position.set(46.0, 0, -135.0);
makoReactorGroup.add(reactorCrane2);

// Initial visibility synchronized to active road mode
makoReactorGroup.visible = Boolean(ROAD_MODES[currentRoadMode]?.showMakoReactor);

// ============================================================================
// 6. HERO CYBERPUNK SPORTS CAR (1985 DELOREAN DMC-12 TIME MACHINE)
// ============================================================================
const carGroup = new THREE.Group();
carGroup.position.set(0, 0.388, 6.5);
scene.add(carGroup);

// Crisp Soft Dark Underbody Contact AO & 4-Tire Grounding Shadow Plane (tracks car X/yaw flush on asphalt)
function createCarContactShadowMesh() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // 1. Broad soft ambient occlusion chassis penumbra
  ctx.save();
  ctx.translate(256, 256);
  ctx.scale(0.84, 1.0);
  const outerGrad = ctx.createRadialGradient(0, 0, 36, 0, 0, 236);
  outerGrad.addColorStop(0.0, 'rgba(2, 2, 5, 0.90)');
  outerGrad.addColorStop(0.55, 'rgba(3, 3, 7, 0.68)');
  outerGrad.addColorStop(0.82, 'rgba(4, 4, 8, 0.24)');
  outerGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 236, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Deep underbody floorpan shadow core (rounded rectangle matching 2.0m x 4.4m DMC-12 body)
  ctx.save();
  ctx.filter = 'blur(16px)';
  ctx.fillStyle = 'rgba(0, 0, 2, 0.94)';
  ctx.beginPath();
  ctx.roundRect(142, 68, 228, 376, 44);
  ctx.fill();
  ctx.restore();

  // 3. Four crisp dark tire contact-patch shadows matching exact Goodyear Eagle GT wheel offsets
  // Plane spans 3.15m in X, 5.55m in Z -> px/m: xScale = 512/3.15 = 162.5, zScale = 512/5.55 = 92.25
  const tirePatches = [
    { x: -0.76, z: -1.24, rx: 32, rz: 44 },
    { x: 0.76,  z: -1.24, rx: 32, rz: 44 },
    { x: -0.75, z: 1.19,  rx: 35, rz: 48 },
    { x: 0.75,  z: 1.19,  rx: 35, rz: 48 }
  ];
  for (const tp of tirePatches) {
    const cx = 256 + tp.x * (512 / 3.15);
    const cy = 256 + tp.z * (512 / 5.55);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(tp.rx / tp.rz, 1.0);
    const tg = ctx.createRadialGradient(0, 0, 4, 0, 0, tp.rz);
    tg.addColorStop(0.0, 'rgba(0, 0, 0, 0.98)');
    tg.addColorStop(0.55, 'rgba(0, 0, 0, 0.78)');
    tg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, tp.rz, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 5.55), mat);
  mesh.name = 'DeLoreanContactShadow';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.022, 6.5);
  mesh.renderOrder = 3;
  return mesh;
}

const carContactShadow = createCarContactShadowMesh();
scene.add(carContactShadow);

const fallbackCarBodyGroup = new THREE.Group();
// Keep low-poly procedural fallback hidden unless the high-res BTTF DeLorean GLB fails to load
fallbackCarBodyGroup.visible = false;
carGroup.add(fallbackCarBodyGroup);

const bodyPaintMat = new THREE.MeshStandardMaterial({
  color: 0x858b99,
  metalness: 0.78,
  roughness: 0.31,
  envMapIntensity: 0.85
});
attachCarGIProbeShader(bodyPaintMat, giSystem.uniforms);

const darkTrimMat = new THREE.MeshStandardMaterial({
  color: 0x14121d,
  metalness: 0.10,
  roughness: 0.85
});

const glassMat = new THREE.MeshStandardMaterial({
  color: 0x051824,
  metalness: 0.92,
  roughness: 0.10,
  emissive: 0x00384d,
  emissiveIntensity: 0.28,
  envMapIntensity: 1.05
});
attachCarGIProbeShader(glassMat, giSystem.uniforms);

// Lower wide aerodynamic wedge chassis
const chassisGeo = new THREE.BoxGeometry(2.25, 0.44, 4.65);
const chassisMesh = new THREE.Mesh(chassisGeo, bodyPaintMat);
chassisMesh.position.y = 0.22;
fallbackCarBodyGroup.add(chassisMesh);

// Sloped front nose hood
const hoodGeo = new THREE.BoxGeometry(2.12, 0.28, 1.55);
const hoodMesh = new THREE.Mesh(hoodGeo, bodyPaintMat);
hoodMesh.position.set(0, 0.34, -1.62);
hoodMesh.rotation.x = 0.14;
fallbackCarBodyGroup.add(hoodMesh);

// Wide rear fenders / haunches
[-0.98, 0.98].forEach((xSide) => {
  const fenderGeo = new THREE.BoxGeometry(0.38, 0.48, 2.1);
  const fender = new THREE.Mesh(fenderGeo, bodyPaintMat);
  fender.position.set(xSide, 0.28, 0.95);
  fallbackCarBodyGroup.add(fender);

  // Glowing cyan side skirt laser strip
  const skirtGlowGeo = new THREE.BoxGeometry(0.05, 0.05, 3.8);
  const skirtGlowMat = new THREE.MeshBasicMaterial({ color: neonColor(0x00f3ff) });
  const skirtGlow = new THREE.Mesh(skirtGlowGeo, skirtGlowMat);
  skirtGlow.position.set(xSide * 1.15, 0.06, 0.0);
  fallbackCarBodyGroup.add(skirtGlow);
});

// Sleek angled cabin canopy
const cabinGeo = new THREE.BoxGeometry(1.72, 0.42, 2.05);
const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
cabinMesh.position.set(0, 0.6, -0.15);
fallbackCarBodyGroup.add(cabinMesh);

// Synthwave rear window louvers
for (let i = 0; i < 5; i++) {
  const louverGeo = new THREE.BoxGeometry(1.48, 0.04, 0.18);
  const louver = new THREE.Mesh(louverGeo, darkTrimMat);
  louver.position.set(0, 0.78 - i * 0.065, 0.62 + i * 0.26);
  louver.rotation.x = -0.25;
  fallbackCarBodyGroup.add(louver);
}

// Aggressive Rear Spoiler Wing with Neon Tips
const spoilerWingGeo = new THREE.BoxGeometry(2.32, 0.06, 0.38);
const spoilerWing = new THREE.Mesh(spoilerWingGeo, bodyPaintMat);
spoilerWing.position.set(0, 0.76, 2.12);
spoilerWing.rotation.x = 0.12;
fallbackCarBodyGroup.add(spoilerWing);

[-0.85, 0.85].forEach((xStrut) => {
  const strutGeo = new THREE.BoxGeometry(0.08, 0.28, 0.3);
  const strut = new THREE.Mesh(strutGeo, darkTrimMat);
  strut.position.set(xStrut, 0.6, 2.08);
  fallbackCarBodyGroup.add(strut);
});

// Iconic Full-Width Glowing Cyberpunk Tail Light Bar
const tailLightBarGeo = new THREE.BoxGeometry(2.14, 0.14, 0.08);
const tailLightMat = new THREE.MeshBasicMaterial({ color: neonColor(0xe82c38, 1.45) });
const tailLightBar = new THREE.Mesh(tailLightBarGeo, tailLightMat);
tailLightBar.position.set(0, 0.36, 2.34);
fallbackCarBodyGroup.add(tailLightBar);

// Secondary lower diffuser light strip
const lowerTailGeo = new THREE.BoxGeometry(1.9, 0.05, 0.08);
const lowerTailMat = new THREE.MeshBasicMaterial({ color: neonColor(0xff7733, 1.15) });
const lowerTail = new THREE.Mesh(lowerTailGeo, lowerTailMat);
lowerTail.position.set(0, 0.18, 2.34);
fallbackCarBodyGroup.add(lowerTail);

// Dual Plasma Afterburner Exhaust Thrusters (tucked subtle warm ruby/amber cruising)
function createHaloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,180,90,0.8)');
  grad.addColorStop(0.6, 'rgba(255,60,20,0.3)');
  grad.addColorStop(1, 'rgba(255,40,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
const thrusterHaloTexture = createHaloTexture();
const exhaustFlames = [];
[-0.55, 0.55].forEach((xEx) => {
  const pipeGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.25, 12);
  pipeGeo.rotateX(Math.PI / 2);
  const pipe = new THREE.Mesh(pipeGeo, darkTrimMat);
  pipe.position.set(xEx, 0.12, 2.32);
  fallbackCarBodyGroup.add(pipe);

  const flameGeo = new THREE.ConeGeometry(0.16, 1.6, 14);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: neonColor(0xff3311, 1.8),
    transparent: true,
    opacity: 0.95
  });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.set(xEx, 0.12, 2.34);
  flame.visible = false;
  carGroup.add(flame);

  // Warm gold / amber core inside the plume
  const coreGeo = new THREE.ConeGeometry(0.07, 1.15, 10);
  coreGeo.rotateX(Math.PI / 2);
  const coreMat = new THREE.MeshBasicMaterial({
    color: neonColor(0xff8833, 3.2),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.set(xEx, 0.12, 2.34);
  core.visible = false;
  carGroup.add(core);

  // Hot glow at the nozzle mouth (tucked)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: thrusterHaloTexture,
    color: neonColor(0xff5522, 1.8),
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  halo.position.set(xEx, 0.12, 2.34);
  halo.scale.set(0.18, 0.18, 1);
  halo.visible = false;
  carGroup.add(halo);

  exhaustFlames.push({ flame, core, halo, phase: Math.random() * Math.PI * 2 });
});

// Plasma light the thrusters throw onto the road behind the car
const thrusterLight = new THREE.PointLight(0xff4411, 0, 8);
thrusterLight.position.set(0, 0.2, 2.8);
carGroup.add(thrusterLight);

// 4 Spinning Wheels with Brushed Silver Rims
const carWheels = [];
const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.34, 20);
wheelGeo.rotateZ(Math.PI / 2);
const tireMat = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.85 });

const rimGeo = new THREE.TorusGeometry(0.24, 0.032, 8, 20);
rimGeo.rotateY(Math.PI / 2);
const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0b4, metalness: 0.75, roughness: 0.28 });

const wheelPositions = [
  { x: -1.12, y: -0.04, z: -1.38 },
  { x: 1.12, y: -0.04, z: -1.38 },
  { x: -1.16, y: -0.02, z: 1.38 },
  { x: 1.16, y: -0.02, z: 1.38 }
];

wheelPositions.forEach((wp) => {
  const wGroup = new THREE.Group();
  wGroup.position.set(wp.x, wp.y, wp.z);
  wGroup.visible = false; // Hidden unless BTTF DeLorean GLB fails to load

  const tire = new THREE.Mesh(wheelGeo, tireMat);
  wGroup.add(tire);

  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.x = wp.x < 0 ? -0.17 : 0.17;
  wGroup.add(rim);

  carGroup.add(wGroup);
  carWheels.push(wGroup);
});

// Car Neon Underglow & Rear Tail Light PointLight
const underglowLight = new THREE.PointLight(0xff0077, 2.5, 9);
underglowLight.position.set(0, -0.1, 0);
carGroup.add(underglowLight);

// Authentic lateral DeLorean taillight clusters + soft rear-overhead rim light
const leftTailLight = new THREE.PointLight(0xe82c38, 0.60, 6);
leftTailLight.position.set(-0.62, 0.40, 2.65);
carGroup.add(leftTailLight);

const rightTailLight = new THREE.PointLight(0xe82c38, 0.60, 6);
rightTailLight.position.set(0.62, 0.40, 2.65);
carGroup.add(rightTailLight);

const rearOverheadLight = new THREE.PointLight(0xd6deef, 2.25, 12);
rearOverheadLight.position.set(0, 2.6, 4.6);
carGroup.add(rearOverheadLight);

// Load Authentic 1985 DeLorean DMC-12 Time Machine (BTTF) GLB with Draco decoder & smooth scene fade-in
let isSceneReady = false;
function markSceneReady() {
  if (isSceneReady) return;
  isSceneReady = true;
  nightDriveLoader.setProgress(0.95, 'Compiling shaders…');
  try {
    renderer.compile(scene, camera);
  } catch {
    // ignore
  }
  if (container) {
    container.classList.add('scene-ready');
  }
  nightDriveLoader.done();
}
// Safety fallback so the scene always fades in cleanly even on slow connections
setTimeout(markSceneReady, 2600);

const dracoCarLoader = new DRACOLoader();
dracoCarLoader.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/gltf/');
const gltfCarLoader = new GLTFLoader();
gltfCarLoader.setDRACOLoader(dracoCarLoader);
loadGLBQueued(gltfCarLoader, 'assets/models/night-drive-car.glb', { retries: 5, baseDelayMs: 250 })
  .then((gltf) => {
    const carModel = gltf.scene;
    carModel.position.set(0, 0, 0);
    // Hide fallback cylinder wheels and replace with the 4 real BTTF Goodyear Eagle GT wheels
    carWheels.forEach((w) => {
      w.visible = false;
    });
    carModel.traverse((child) => {
      if (child.isMesh && child.material) {
        // DeLorean casts a crisp dynamic shadow onto the asphalt AND receives sweeping arch/palm/turbine shadows!
        child.castShadow = true;
        child.receiveShadow = true;
        if ('emissiveIntensity' in child.material && child.material.emissiveIntensity > 0) {
          child.material.emissiveIntensity = Math.max(child.material.emissiveIntensity, 1.45);
        }
        if (child.material.isMeshStandardMaterial) {
          const mName = (child.material.name || '').toLowerCase();
          const isGlass = mName.includes('window') || mName.includes('glas');
          const isTireOrMatte = mName.includes('wheel') || mName.includes('grille') || mName.includes('engine') || mName.includes('calliper');
          if (isGlass) {
            child.material.roughness = THREE.MathUtils.clamp(child.material.roughness ?? 0.10, 0.08, 0.16);
            child.material.envMapIntensity = 0.92;
          } else if (isTireOrMatte || child.material.metalness <= 0.35) {
            child.material.roughness = Math.max(child.material.roughness ?? 0.62, 0.54);
            child.material.envMapIntensity = 0.48;
          } else {
            // Authentic brushed 304 stainless steel DMC-12 bodywork (catches grazing sunset highlights & crisp overhead shadows!)
            child.material.roughness = THREE.MathUtils.clamp(child.material.roughness ?? 0.31, 0.28, 0.34);
            child.material.metalness = THREE.MathUtils.clamp(child.material.metalness ?? 0.80, 0.74, 0.84);
            child.material.envMapIntensity = 0.78;
          }
          attachCarGIProbeShader(child.material, giSystem.uniforms);
        }
        child.material.needsUpdate = true;
      }
      if (child.name && child.name.startsWith('BTTF_Wheel_')) {
        carWheels.push(child);
      }
    });
    if (fallbackCarBodyGroup) fallbackCarBodyGroup.visible = false;
    carGroup.add(carModel);
    markSceneReady();
  })
  .catch((err) => {
    console.warn('[NightDrive] Hero car GLB load notice:', err);
    if (fallbackCarBodyGroup) {
      fallbackCarBodyGroup.visible = true;
      fallbackCarBodyGroup.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
    }
    carWheels.forEach((w) => {
      w.visible = true;
    });
    markSceneReady();
  });

// ============================================================================
// 6B. ROAD MODE SWITCHER ENGINE & RUNTIME EXPORTS
// ============================================================================
const audioEngine = new CyberAudioEngine();
let roadSwitchFadeTimer = null;

function setRoadMode(newIndex) {
  const nextMode = (newIndex % ROAD_MODES.length + ROAD_MODES.length) % ROAD_MODES.length;
  const isChangingRoad = isSceneReady && nextMode !== currentRoadMode;
  currentRoadMode = nextMode;
  if (window.NightDrive) {
    window.NightDrive.roadMode = currentRoadMode;
  }

  if (isChangingRoad && container) {
    container.classList.add('road-switching');
    if (roadSwitchFadeTimer) clearTimeout(roadSwitchFadeTimer);
    roadSwitchFadeTimer = setTimeout(() => {
      container.classList.remove('road-switching');
    }, 95);
  }

  const mode = ROAD_MODES[currentRoadMode];

  // 1. Update UI active pills and aria-selected state (auto-center active pill on scrollable mobile strip)
  document.querySelectorAll('.road-pill').forEach((pill) => {
    const pIdx = parseInt(pill.getAttribute('data-road'), 10);
    const isActive = pIdx === currentRoadMode;
    pill.classList.toggle('active', isActive);
    pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    if (isActive && isChangingRoad && window.innerWidth <= 768) {
      pill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });

  // 2. Update CSS root custom properties
  const root = document.documentElement;
  root.style.setProperty('--neon-cyan', mode.cssCyan);
  root.style.setProperty('--neon-magenta', mode.cssMagenta);
  root.style.setProperty('--bg-deep', mode.cssBgDeep);

  // 3. Update 3D Analytical Sky Dome, Dynamic Procedural PMREM IBL & Exponential Fog
  scene.background = new THREE.Color(mode.skyTopHex);
  if (skyPmrem) {
    skyPmrem.applyRoadMode(currentRoadMode, mode);
  }
  if (wetRoad) {
    wetRoad.applyRoadMode(currentRoadMode);
  }
  if (giSystem) {
    giSystem.applyRoadMode(currentRoadMode);
  }
  if (volumetricShafts) {
    volumetricShafts.applyRoadMode(currentRoadMode);
  }
  if (eyeAdaptPass) {
    eyeAdaptPass.applyRoadMode(currentRoadMode);
  }

  if (scene.fog) {
    scene.fog.color = new THREE.Color(mode.fogHex);
    scene.fog.density = mode.fogDensity;
  }

  // Update per-mode sun texture
  if (sunMat && mode.sunTexIndex !== undefined && sunTextures && sunTextures[mode.sunTexIndex]) {
    sunMat.map = sunTextures[mode.sunTexIndex];
    sunMat.needsUpdate = true;
  }

  // 4. Update Clean Cinematic Lighting Rig (Soft HemisphereLight + Shadow-Casting Grazing Sun Key + Subtle Rim + Sweeping Lamp Pools)
  if (hemiLight) {
    hemiLight.color.set(mode.hemiSkyHex || mode.ambientLightHex || '#7e5596');
    hemiLight.groundColor.set(mode.hemiGroundHex || '#140c1c');
    hemiLight.intensity = mode.hemiIntensity ?? 0.56;
  }
  if (sunKeyLight) {
    sunKeyLight.color.set(mode.sunKeyHex || mode.horizonLightHex || '#ff9a62');
    sunKeyLight.intensity = mode.sunKeyIntensity ?? 2.35;
    const dirArr = mode.sunKeyDir || [-0.62, 0.42, -0.66];
    activeSunDir.set(dirArr[0], dirArr[1], dirArr[2]).normalize();
    updateTexelSnappedShadowLight(carGroup ? carGroup.position.x : 0);
  }
  if (rimFillLight) {
    rimFillLight.color.set(mode.rimHex || mode.cityRimHex || '#60b8f0');
    rimFillLight.intensity = mode.rimIntensity ?? 0.38;
    const rimDir = mode.rimDir || [0.64, 0.34, 0.68];
    rimFillLight.position.set(rimDir[0] * 55, rimDir[1] * 55, rimDir[2] * 55);
  }
  const lpCfg = mode.lampPools || { color: '#ffa462', distance: 26 };
  _lampColorA.set(lpCfg.color || '#ffa462');
  _lampColorB.set(lpCfg.altColor || lpCfg.color || '#ffa462');
  for (let i = 0; i < sweepingLampLights.length; i++) {
    sweepingLampLights[i].distance = lpCfg.distance ?? 26;
    sweepingLampLights[i].color.copy(i % 2 === 0 ? _lampColorA : _lampColorB);
  }

  // 5. Update Road Surface PBR Material (matte-first dielectric asphalt across all 6 worlds)
  if (roadMat) {
    roadMat.color.set(mode.roadColorHex);
    roadMat.roughness = mode.roadRoughness ?? 0.70;
    roadMat.metalness = mode.roadMetalness ?? 0.04;
  }

  // 6. Update Lane Divider Colors & Shoulder Rails (matte shadow-receiving paint on photographic roads, subtle glow on cyber roads)
  const isDryPhotoRoad = currentRoadMode === 3 || currentRoadMode === 4;
  const dashEmissive = isDryPhotoRoad ? 0.08 : 0.42;
  const railEmissive = isDryPhotoRoad ? 0.06 : 0.36;
  if (dashMatCyan && mode.laneDashes[0]) {
    dashMatCyan.color.set(mode.laneDashes[0]);
    dashMatCyan.emissive.set(mode.laneDashes[0]);
    dashMatCyan.emissiveIntensity = dashEmissive;
  }
  if (dashMatPink && mode.laneDashes[1]) {
    dashMatPink.color.set(mode.laneDashes[1]);
    dashMatPink.emissive.set(mode.laneDashes[1]);
    dashMatPink.emissiveIntensity = dashEmissive;
  }
  if (outerRailMat && mode.laneDashes[0]) {
    outerRailMat.color.set(mode.laneDashes[0]);
    outerRailMat.emissive.set(mode.laneDashes[0]);
    outerRailMat.emissiveIntensity = railEmissive;
  }
  if (innerRailMat && mode.laneDashes[1]) {
    innerRailMat.color.set(mode.laneDashes[1]);
    innerRailMat.emissive.set(mode.laneDashes[1]);
    innerRailMat.emissiveIntensity = railEmissive;
  }
  // Keep outer shoulder markings well inside the tunnel's +-8.33 concrete curbs so zero curb overlap ever happens!
  const isTunnelMode = currentRoadMode === 5;
  const railX = isTunnelMode ? 7.82 : 8.50;
  outerRails[0].position.x = -railX;
  outerRails[1].position.x = railX;
  innerRails.forEach((r) => {
    r.visible = !isDryPhotoRoad && !isTunnelMode;
  });

  // 7. Update Car Underglow (restrained on dry photographic roads so grounded contact shadow reads crisply)
  if (underglowLight && mode.underglowHex) {
    underglowLight.color.set(mode.underglowHex);
    underglowLight.intensity = isDryPhotoRoad ? 0.38 : 1.15;
  }

  // 8. Toggle Celestial, Terrain & City Skyline Visibility
  if (sunGroup) sunGroup.visible = Boolean(mode.showSun);
  if (terrainChunks) {
    terrainChunks.forEach((chunk) => {
      chunk.group.visible = Boolean(mode.showTerrain);
      if (chunk.solidMat) {
        chunk.solidMat.color.set(mode.terrainSolidHex || '#060212');
      }
      if (mode.terrainWireHex) {
        chunk.wireMat.color.set(mode.terrainWireHex);
      }
    });
  }
  if (starField) starField.visible = Boolean(mode.showStars);
  if (cityGroup) cityGroup.visible = Boolean(mode.showCity);
  if (midgarCityGroup) midgarCityGroup.visible = Boolean(mode.showMidgarCity);
  if (makoReactorGroup) makoReactorGroup.visible = Boolean(mode.showMakoReactor);
  if (roadWorlds[0]?.group) roadWorlds[0].group.visible = (currentRoadMode === 0);
  if (roadWorlds[3]?.group) roadWorlds[3].group.visible = (currentRoadMode === 3);
  if (roadWorlds[4]?.group) roadWorlds[4].group.visible = (currentRoadMode === 4);
  if (roadWorlds[5]?.group) roadWorlds[5].group.visible = (currentRoadMode === 5);

  // 9. Swap 3D Roadside Environment Props Pool
  spawnEnvPropsForMode(currentRoadMode);

  // 10. Sync Radio Station to match Road Mode (0–3 Outrun/Neon/Sunset/Chrome, 4 SHINRA INC., 5 BOMBING MISSION)
  if (audioEngine) {
    audioEngine.setStation(currentRoadMode);
  }
}

// Camera presets
const CAMERA_MODES = [
  { name: 'CHASE', offset: new THREE.Vector3(0, 2.05, 12.4), lookZ: -48 },
  { name: 'LOW RETRO', offset: new THREE.Vector3(0, 1.38, 11.2), lookZ: -45 },
  { name: 'COCKPIT HOOD', offset: new THREE.Vector3(0, 1.48, 5.2), lookZ: -80 },
  { name: 'HELI WIDE', offset: new THREE.Vector3(0, 4.8, 17.0), lookZ: -38 }
];
let currentCameraIdx = 0; // CHASE by default

// Opt-In "Near-Miss Traffic Combo" Arcade Mode (OFF by default on boot to preserve zen cruise)
const trafficHudEl = document.getElementById('traffic-hud');
const trafficComboEl = document.getElementById('traffic-combo');
const trafficScoreEl = document.getElementById('traffic-score');
const trafficBestEl = document.getElementById('traffic-best');
const trafficComboBarEl = document.getElementById('traffic-combo-bar');
const trafficCalloutEl = document.getElementById('traffic-callout');
const btnTraffic = document.getElementById('btn-traffic');
const trafficLabel = document.getElementById('traffic-label');

function renderTrafficHud(state) {
  if (!trafficHudEl) return;
  trafficHudEl.classList.toggle('hidden', !state.enabled);
  if (trafficComboEl) trafficComboEl.textContent = `×${state.combo}`;
  if (trafficScoreEl) trafficScoreEl.textContent = state.score.toLocaleString();
  if (trafficBestEl) trafficBestEl.textContent = `×${state.bestStreak}`;
  if (trafficComboBarEl) {
    trafficComboBarEl.style.width = `${Math.round(state.comboTimerFrac * 100)}%`;
  }
  if (trafficCalloutEl) {
    if (state.callout) {
      trafficCalloutEl.textContent = state.callout;
      trafficCalloutEl.className = `traffic-callout${state.calloutKind ? ` kind-${state.calloutKind}` : ''}`;
    } else {
      trafficCalloutEl.className = 'traffic-callout hidden';
    }
  }
  if (btnTraffic) btnTraffic.classList.toggle('active', state.enabled);
  if (trafficLabel) trafficLabel.textContent = state.enabled ? 'TRAFFIC: ON' : 'TRAFFIC: OFF';
  if (window.NightDrive) window.NightDrive.trafficEnabled = state.enabled;
}

const trafficArcade = createTrafficArcadeSystem({
  THREE,
  scene,
  neonColor,
  audioEngine,
  onHudUpdate: renderTrafficHud
});

// Global NightDrive API Contract
  window.NightDrive = {
  THREE: THREE,
  renderer: renderer,
  roadMode: 0,
  ROAD_MODES: ROAD_MODES,
  roadWorlds: roadWorlds,
  setRoadMode: setRoadMode,
  audioEngine: audioEngine,
  activeWindmillRotors: activeWindmillRotors,
  midgarCityGroup: midgarCityGroup,
  makoReactorGroup: makoReactorGroup,
  camera: camera,
  carGroup: carGroup,
  hemiLight: hemiLight,
  sunKeyLight: sunKeyLight,
  rimFillLight: rimFillLight,
  sweepingLampLights: sweepingLampLights,
  roadMat: roadMat,
  wetRoad: wetRoad,
  skyPmrem: skyPmrem,
  giSystem: giSystem,
  nanoBanana: nanoBanana,
  v2Assets: v2Assets,
  volumetricShafts: volumetricShafts,
  eyeAdaptPass: eyeAdaptPass,
  trafficArcade: trafficArcade,
  trafficEnabled: false,
  setTrafficMode: (flag) => trafficArcade.setEnabled(flag),
  getTrafficStats: () => trafficArcade.getStats(),
  getGIStats: () => giSystem.getStats(),
  CAMERA_MODES: CAMERA_MODES,
  getCameraPreset: () => CAMERA_MODES[currentCameraIdx],
  getEnvironmentMetrics: () => ({
    modeIndex: currentRoadMode,
    modeName: ROAD_MODES[currentRoadMode].name,
    skyTopHex: ROAD_MODES[currentRoadMode].skyTopHex,
    skyHorizonHex: ROAD_MODES[currentRoadMode].skyHorizonHex,
    fogHex: ROAD_MODES[currentRoadMode].fogHex,
    fogDensity: scene.fog ? scene.fog.density : 0,
    roadRoughness: roadMat ? roadMat.roughness : 0.3,
    roadMetalness: roadMat ? roadMat.metalness : 0.68,
    underglowHex: ROAD_MODES[currentRoadMode].underglowHex,
    sunVisible: sunGroup ? sunGroup.visible : true,
    supported: true
  }),
  getCarMetrics: () => ({
    width: 2.29,
    length: 4.68,
    height: 1.07,
    wheelsCount: carWheels.length,
    underglowHex: ROAD_MODES[currentRoadMode].underglowHex,
    supported: true
  })
};
window.__NIGHT_DRIVE_SCENE__ = scene;

// Initialize Mode 0 (OUTRUN PALMS) & preload all 6 C++ Multi-Bounce GI volumes
setRoadMode(0);
giSystem.preloadAll();

// ============================================================================
// 7. INTERACTIVE CONTROLS (STEERING, OVERDRIVE BOOST, CAMERA MODES)
// ============================================================================
let targetCarX = 0;
const keysPressed = { left: false, right: false, boost: false };
let overdriveLocked = false;

// Start on the chase preset instead of lerping in from the origin: the first frames (and any
// crawler / share-preview capture) show the highway, not the road plane edge-on from ground level.
camera.position.copy(CAMERA_MODES[currentCameraIdx].offset);
camera.lookAt(0, 1.8, CAMERA_MODES[currentCameraIdx].lookZ);

window.addEventListener('mousemove', (e) => {
  if (isCoarsePointer) return;
  const normX = (e.clientX / window.innerWidth) * 2 - 1;
  targetCarX = normX * 5.6;
});

// Intuitive Mobile Touch Driving: smooth relative horizontal drag anywhere on the road canvas steers the DeLorean!
let touchSteerActive = false;
let touchStartX = 0;
let touchSteerOriginCarX = 0;

function isInteractiveUiTarget(target) {
  return Boolean(
    target &&
    target.closest &&
    target.closest('button, a, input, textarea, select, .modal-panel, .top-bar, .bottom-bar, .hero-card')
  );
}

window.addEventListener('touchstart', (e) => {
  if (e.touches.length === 0) return;
  if (isInteractiveUiTarget(e.target)) return;

  // Tapping the road canvas while the mobile bio sheet is expanded collapses it cleanly back to its floating pill
  if (window.innerWidth <= 768 && heroCard && !heroCard.classList.contains('collapsed')) {
    setCardCollapsed(true);
    return;
  }

  touchSteerActive = true;
  touchStartX = e.touches[0].clientX;
  touchSteerOriginCarX = targetCarX;
  document.body.classList.add('is-steering');
}, { passive: true });

window.addEventListener('touchmove', (e) => {
  if (!touchSteerActive || e.touches.length === 0) return;
  const dx = e.touches[0].clientX - touchStartX;
  const laneDelta = (dx / Math.max(window.innerWidth, 240)) * 14.5;
  targetCarX = THREE.MathUtils.clamp(touchSteerOriginCarX + laneDelta, -5.6, 5.6);
}, { passive: true });

function endTouchSteer() {
  if (!touchSteerActive) return;
  touchSteerActive = false;
  document.body.classList.remove('is-steering');
}
window.addEventListener('touchend', endTouchSteer, { passive: true });
window.addEventListener('touchcancel', endTouchSteer, { passive: true });

window.addEventListener('keydown', (e) => {
  if (e.target && e.target.matches && e.target.matches('input, textarea, select, [contenteditable]')) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysPressed.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysPressed.right = true;
  if (e.key === 'Shift') keysPressed.boost = true;

  // Road mode shortcuts 1-6, Key R sequential cycling, Key C camera preset, Key T traffic arcade toggle
  if (e.key === '1') setRoadMode(0);
  else if (e.key === '2') setRoadMode(1);
  else if (e.key === '3') setRoadMode(2);
  else if (e.key === '4') setRoadMode(3);
  else if (e.key === '5') setRoadMode(4);
  else if (e.key === '6') setRoadMode(5);
  else if (e.key === 'r' || e.key === 'R') setRoadMode(currentRoadMode + 1);
  else if (e.key === 'c' || e.key === 'C') {
    currentCameraIdx = (currentCameraIdx + 1) % CAMERA_MODES.length;
    if (cameraLabel) cameraLabel.textContent = `CAM: ${CAMERA_MODES[currentCameraIdx].name}`;
  } else if (e.key === 't' || e.key === 'T') {
    trafficArcade.toggle();
  } else if (e.key === 'h' || e.key === 'H') {
    if (heroWrapper && cinemaLabel) {
      const hidden = heroWrapper.classList.toggle('hud-hidden');
      cinemaLabel.textContent = hidden ? 'SHOW HUD' : 'HIDE HUD';
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysPressed.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysPressed.right = false;
  if (e.key === 'Shift') keysPressed.boost = false;
});

// ============================================================================
// 8. UI WIRING & LYRIA 3.5 AUDIO STUDIO
// ============================================================================
// Road Selector HUD Navigation & Pill Click Wiring
const btnRoadPrev = document.getElementById('btn-road-prev');
const btnRoadNext = document.getElementById('btn-road-next');
if (btnRoadPrev) {
  btnRoadPrev.addEventListener('click', () => {
    setRoadMode(currentRoadMode - 1);
  });
}
if (btnRoadNext) {
  btnRoadNext.addEventListener('click', () => {
    setRoadMode(currentRoadMode + 1);
  });
}

document.querySelectorAll('.road-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    const roadIdx = parseInt(pill.getAttribute('data-road'), 10);
    if (!isNaN(roadIdx)) {
      setRoadMode(roadIdx);
    }
  });
});

const btnAudioToggle = document.getElementById('btn-audio-toggle');
const audioIcon = document.getElementById('audio-icon');
const audioLabel = document.getElementById('audio-label');
const audioSourcePill = document.getElementById('audio-source-pill');
const visCanvas = document.getElementById('audio-visualizer');
const visCtx = visCanvas.getContext('2d');

const btnCinema = document.getElementById('btn-cinema');
const cinemaLabel = document.getElementById('cinema-label');
const heroWrapper = document.getElementById('hero-wrapper');
const heroCard = document.getElementById('hero-card');
const btnCardCollapse = document.getElementById('btn-card-collapse');
const collapseIcon = document.getElementById('collapse-icon');
const heroTitleBar = document.getElementById('hero-title-bar');

const btnTurbo = document.getElementById('btn-turbo');
const btnCamera = document.getElementById('btn-camera');
const cameraLabel = document.getElementById('camera-label');
const speedValueEl = document.getElementById('speed-value');

// Modal elements
const btnLyriaModal = document.getElementById('btn-lyria-modal');
const lyriaModal = document.getElementById('lyria-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnGenerateLyria = document.getElementById('btn-generate-lyria');
const btnDownloadLyria = document.getElementById('btn-download-lyria');
const btnUseSynth = document.getElementById('btn-use-synth');
const lyriaApiKeyInput = document.getElementById('lyria-api-key');
const lyriaModelSelect = document.getElementById('lyria-model-select');
const lyriaPromptInput = document.getElementById('lyria-prompt');
const lyriaStatus = document.getElementById('lyria-status');

// Restore saved API key if present
const savedKey = localStorage.getItem('bevelez_gemini_api_key');
if (savedKey) {
  lyriaApiKeyInput.value = savedKey;
}

audioEngine.onStatusChange = (statusText, isPlaying) => {
  if (audioSourcePill) audioSourcePill.textContent = statusText;
  if (isPlaying) {
    audioIcon.textContent = '⏸';
    audioLabel.textContent = 'PLAYING';
    btnAudioToggle.classList.add('active');
  } else {
    audioIcon.textContent = '▶';
    audioLabel.textContent = 'AUDIO';
    btnAudioToggle.classList.remove('active');
  }
};

btnAudioToggle.addEventListener('click', () => {
  audioEngine.toggle();
});

// Outrun Radio dial: ‹ › change station; the name starts the radio, or skips when already playing
const btnStationPrev = document.getElementById('btn-station-prev');
const btnStationNext = document.getElementById('btn-station-next');
const btnStationName = document.getElementById('btn-station-name');
function renderStation(station) {
  if (btnStationName) btnStationName.textContent = station.name;
}
renderStation(audioEngine.station);
audioEngine.onStationChange = renderStation;
if (btnStationPrev) btnStationPrev.addEventListener('click', () => audioEngine.prevStation());
if (btnStationNext) btnStationNext.addEventListener('click', () => audioEngine.nextStation());
if (btnStationName) {
  btnStationName.addEventListener('click', () => {
    if (audioEngine.isPlaying) audioEngine.nextStation();
    else audioEngine.toggle();
  });
}

function syncCollapseButtonVisual(collapsed) {
  if (!collapseIcon || !btnCardCollapse) return;
  const compactMobile = window.innerWidth <= 768;
  collapseIcon.textContent = collapsed ? (compactMobile ? '▾' : '+') : (compactMobile ? '✕' : '−');
  btnCardCollapse.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  if (heroCard) heroCard.setAttribute('data-collapsed', collapsed ? 'true' : 'false');
}

function setCardCollapsed(collapsed) {
  if (!heroCard) return;
  heroCard.classList.toggle('collapsed', collapsed);
  syncCollapseButtonVisual(collapsed);
}

function toggleCardCollapse() {
  if (!heroCard) return;
  setCardCollapsed(!heroCard.classList.contains('collapsed'));
}

// On mobile viewports (<= 768px), start cleanly collapsed to a sleek floating pill so the DeLorean & highway shine!
if (window.innerWidth <= 768) {
  setCardCollapsed(true);
} else {
  syncCollapseButtonVisual(false);
}

btnCardCollapse.addEventListener('click', toggleCardCollapse);
heroTitleBar.addEventListener('click', toggleCardCollapse);

btnCinema.addEventListener('click', () => {
  const hidden = heroWrapper.classList.toggle('hud-hidden');
  cinemaLabel.textContent = hidden ? 'SHOW HUD' : 'HIDE HUD';
});

btnTurbo.addEventListener('click', () => {
  overdriveLocked = !overdriveLocked;
  btnTurbo.classList.toggle('active', overdriveLocked);
  btnTurbo.querySelector('span').textContent = overdriveLocked
    ? '⚡ BOOST: ON'
    : '⚡ BOOST';
});

if (btnTraffic) {
  btnTraffic.addEventListener('click', () => {
    trafficArcade.toggle();
  });
}

btnCamera.addEventListener('click', () => {
  currentCameraIdx = (currentCameraIdx + 1) % CAMERA_MODES.length;
  cameraLabel.textContent = `CAM: ${CAMERA_MODES[currentCameraIdx].name}`;
});

// Cyber-Cassette Vault & Neon 4 Labs Overdrive Warp Transition
function attachVaultWarpTransition(el, targetHref) {
  if (!el) return;
  el.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    overdriveLocked = true;
    speedValueEl.textContent = '999';
    document.body.classList.add('warping-to-vault');

    // Quick cassette-insert chime
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = audioEngine.ctx || new AudioCtx();
      const now = ctx.currentTime;
      [554.37, 659.25, 830.61, 1108.73].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        gain.gain.setValueAtTime(0.12, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.3);
      });
    } catch {
      // Ignore audio errors if blocked
    }

    setTimeout(() => {
      window.location.href = targetHref;
    }, 340);
  });
}

attachVaultWarpTransition(document.getElementById('btn-secret-vault'), './vault.html');
attachVaultWarpTransition(document.getElementById('btn-neon4-labs'), './vault.html#neon4');
attachVaultWarpTransition(document.getElementById('btn-gi-temple'), './temple-of-time.html');
attachVaultWarpTransition(document.getElementById('btn-gi-komorebi'), './komorebi.html');
attachVaultWarpTransition(document.getElementById('btn-gi-cosmodrome'), './cosmodrome.html');

// Lyria 3.5 Modal Controls
btnLyriaModal.addEventListener('click', () => {
  lyriaModal.classList.remove('hidden');
});

btnCloseModal.addEventListener('click', () => {
  lyriaModal.classList.add('hidden');
});

lyriaModal.addEventListener('click', (e) => {
  if (e.target === lyriaModal) lyriaModal.classList.add('hidden');
});

btnUseSynth.addEventListener('click', () => {
  audioEngine.startSynth();
  lyriaStatus.innerHTML = `Back on the Outrun Radio: <strong>${audioEngine.station.name}</strong> (${audioEngine.station.bpm} BPM).`;
});

btnGenerateLyria.addEventListener('click', async () => {
  const apiKey = lyriaApiKeyInput.value.trim();
  const model = lyriaModelSelect.value;
  const prompt = lyriaPromptInput.value.trim();

  if (!apiKey) {
    lyriaStatus.innerHTML = 'Please enter a valid <code>GEMINI_API_KEY</code> to call Google\'s <code>lyria-3.5</code> API, or click "Switch to WebAudio Synth" for instant procedural synthwave.';
    return;
  }

  localStorage.setItem('bevelez_gemini_api_key', apiKey);
  btnGenerateLyria.disabled = true;
  btnGenerateLyria.querySelector('span').textContent = '⏳ Generating with Lyria 3.5...';
  lyriaStatus.innerHTML = `Contacting Gemini Interactions API (<code>${model}</code>)... Generating 44.1 kHz stereo audio (this takes ~15–30s)...`;

  try {
    const blobUrl = await audioEngine.generateWithLyria({ apiKey, model, prompt });
    btnDownloadLyria.href = blobUrl;
    btnDownloadLyria.classList.remove('hidden');
    lyriaStatus.innerHTML = `✦ <strong>Success!</strong> Streaming newly generated <code>${model}</code> cyberpunk soundtrack. Click <strong>Save MP3 to Disk</strong> to save it as <code>assets/lyria-cyberpunk.mp3</code>.`;
  } catch (err) {
    lyriaStatus.innerHTML = `<span style="color:#ff6b9d">Error calling Lyria API: ${err.message}</span><br/>Falling back to the Outrun Radio.`;
    audioEngine.startSynth();
  } finally {
    btnGenerateLyria.disabled = false;
    btnGenerateLyria.querySelector('span').textContent = '✦ Generate with Lyria 3.5';
  }
});

// Draw Top-Bar Audio Spectrum Visualizer
function renderAudioVisualizer(metrics) {
  visCtx.clearRect(0, 0, visCanvas.width, visCanvas.height);
  const bars = 12;
  const barW = 4;
  const gap = 2;

  for (let i = 0; i < bars; i++) {
    const val = audioEngine.isPlaying
      ? metrics.spectrum[i * 2] / 255
      : 0.12 + Math.sin(performance.now() * 0.004 + i * 0.5) * 0.06;
    const barH = Math.max(3, val * (visCanvas.height - 4));
    const x = i * (barW + gap) + 3;
    const y = visCanvas.height - barH - 2;

    visCtx.fillStyle = i % 2 === 0 ? '#00f3ff' : '#ff007f';
    visCtx.fillRect(x, y, barW, barH);
  }
}

// ============================================================================
// 9. ANIMATION LOOP
// ============================================================================
const clock = new THREE.Clock();
let displayedMph = 142;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.1);
  const elapsed = clock.getElapsedTime();

  const isBoosting = keysPressed.boost || overdriveLocked;
  const baseSpeed = isBoosting ? 92 : 48;

  // Opt-in Near-Miss Traffic Combo Arcade update (zero cost when OFF)
  const trafficState = trafficArcade.update({
    dt,
    elapsed,
    baseSpeed,
    isBoosting,
    carGroup
  });
  if (trafficState.nudgeX !== 0) {
    targetCarX = THREE.MathUtils.clamp(targetCarX + trafficState.nudgeX, -5.8, 5.8);
  }
  const simDt = dt * trafficState.timeScale;

  const targetMph = isBoosting ? 248 : 142;
  displayedMph = THREE.MathUtils.lerp(displayedMph, targetMph + Math.sin(elapsed * 3) * 1.5, dt * 4);
  speedValueEl.textContent = Math.round(displayedMph);

  // Audio Reactivity Metrics
  const metrics = audioEngine.getMetrics();
  renderAudioVisualizer(metrics);

  // Keyboard steering override
  if (keysPressed.left) targetCarX = Math.max(-5.8, targetCarX - 10 * dt);
  if (keysPressed.right) targetCarX = Math.min(5.8, targetCarX + 10 * dt);

  // Smooth Car Lateral Movement, Bank Roll & Suspension Bob
  const prevX = carGroup.position.x;
  carGroup.position.x = THREE.MathUtils.lerp(carGroup.position.x, targetCarX, dt * 6.5);
  const lateralVel = (carGroup.position.x - prevX) / Math.max(dt, 0.001);

  carGroup.rotation.z = THREE.MathUtils.lerp(carGroup.rotation.z, -lateralVel * 0.028, dt * 8);
  carGroup.rotation.y = THREE.MathUtils.lerp(carGroup.rotation.y, -lateralVel * 0.018, dt * 8);
  carGroup.position.y = 0.388 + Math.sin(elapsed * 18) * 0.004 + metrics.bass * 0.012;

  // Keep grounded underbody AO & 4-tire contact shadow flush on the asphalt tracking car X & yaw
  carContactShadow.position.set(carGroup.position.x, 0.022, carGroup.position.z);
  carContactShadow.rotation.y = carGroup.rotation.y;

  // Texel-snap the hero directional shadow frustum around the DeLorean corridor (zero shadow swimming!)
  updateTexelSnappedShadowLight(carGroup.position.x);

  // Spin wheels
  carWheels.forEach((w) => {
    w.rotation.x -= baseSpeed * simDt * 0.45;
  });

  // Thrusters: completely hidden during cruising, only igniting when BOOST (isBoosting) is active
  if (!isBoosting) {
    exhaustFlames.forEach(({ flame, core, halo }) => {
      flame.visible = false;
      core.visible = false;
      halo.visible = false;
    });
    thrusterLight.intensity = 0;
  } else {
    const flameBase = 2.2 + metrics.bass * 0.8;
    let thrusterFlicker = 0;
    exhaustFlames.forEach(({ flame, core, halo, phase }) => {
      flame.visible = true;
      core.visible = true;
      halo.visible = true;
      const flicker = 0.78 + 0.22 * Math.sin(elapsed * 45 + phase) + (Math.random() - 0.5) * 0.18;
      const scaleZ = flameBase * flicker;
      flame.scale.set(
        1 + metrics.bass * 0.3,
        1 + metrics.bass * 0.3,
        scaleZ
      );
      flame.position.z = 2.34 + scaleZ * 0.4;
      flame.material.opacity = 0.8 + 0.2 * flicker;
      core.scale.set(1, 1, scaleZ * 0.9);
      core.position.z = 2.32 + scaleZ * 0.26;
      core.material.opacity = 0.7 + 0.3 * flicker;
      const haloSize = (0.45 + boostBlend * 0.3 + metrics.bass * 0.2) * (0.9 + 0.2 * flicker);
      halo.scale.set(haloSize, haloSize, 1);
      halo.position.z = 2.34;
      halo.material.opacity = 0.45 + 0.3 * flicker;
      thrusterFlicker += flicker;
    });
    thrusterLight.intensity = (2.0 + boostBlend * 1.5 + metrics.bass * 1.0) * (thrusterFlicker / exhaustFlames.length);
    thrusterLight.color.setHex(0xff6622);
  }

  // Authentic lateral taillights & soft overhead rim light without bleaching center license plate
  const tailBase = 0.56 + metrics.bass * 0.10;
  leftTailLight.intensity = tailBase;
  rightTailLight.intensity = tailBase;
  rearOverheadLight.intensity = 1.05 + metrics.bass * 0.08;

  // Post grade: crisp low-aberration optics (widens on boost/near-miss), restrained classy bloom
  boostBlend = THREE.MathUtils.lerp(boostBlend, isBoosting ? 1 : 0, dt * 3);
  gradePass.uniforms.uTime.value = elapsed;
  gradePass.uniforms.uAberration.value =
    0.00035 + metrics.bass * 0.0007 + boostBlend * 0.0020 + (trafficState.aberrationKick || 0);
  bloomPass.strength = 0.14 + metrics.bass * 0.035 + boostBlend * 0.04;
  eyeAdaptPass.setDelta(dt);

  // Scroll Highway Lane Dashes
  const totalDashSpan = numDashesPerLane * dashSpacing;
  for (const dash of dashObjects) {
    dash.position.z += baseSpeed * simDt;
    if (dash.position.z > 24) {
      dash.position.z -= totalDashSpan;
    }
  }

  // Scroll Highway Environment Props
  const envWrapZ = Math.max(24, envPropsSegmentSpacing * 1.5);
  for (const prop of activeEnvPropGroups) {
    prop.position.z += baseSpeed * simDt;
    if (prop.position.z > envWrapZ) {
      prop.position.z -= envPropsTotalSpan;
    }
  }

  // Synchronize the 2-3 dynamic sweeping overhead GI PointLight pools directly to the passing lamp/arch Z-scroll phase!
  {
    const mode = ROAD_MODES[currentRoadMode];
    const lp = mode?.lampPools || { spacing: 16, zPhaseOffset: 0, intensity: 34, y: 6.5, xAlternating: 5.5 };
    const lampSpacing = Math.max(6, lp.spacing || 16);
    const refSegZ = activeEnvPropGroups.length > 0 ? activeEnvPropGroups[0].position.z : 0;
    // Compute exact nearest lamp Z behind/ahead of the car zone (z = 16 .. -24) locked to real 3D lamp fixtures
    const rawPhase = ((refSegZ + (lp.zPhaseOffset || 0)) % lampSpacing + lampSpacing) % lampSpacing;
    const leadZ = 16.0 - ((16.0 - rawPhase) % lampSpacing + lampSpacing) % lampSpacing;
    const baseInt = (lp.intensity || 34) * (1.0 + metrics.bass * 0.12);
    const spanBack = lampSpacing * sweepingLampLights.length;

    for (let i = 0; i < sweepingLampLights.length; i++) {
      const pl = sweepingLampLights[i];
      const zPos = leadZ - i * lampSpacing;
      // Deterministic alternating left/right lamp index stable across wraps
      const lampIdx = Math.round((zPos - (refSegZ + (lp.zPhaseOffset || 0))) / lampSpacing);
      const sideSign = (lampIdx & 1) === 0 ? -1 : 1;
      pl.position.set(sideSign * (lp.xAlternating || 5.5), lp.y || 6.5, zPos);
      if (lp.altColor) {
        pl.color.copy((lampIdx & 1) === 0 ? _lampColorA : _lampColorB);
      }
      // Silky smooth envelope so lights fade in ahead & fade out behind camera with ZERO pop!
      const frontFade = THREE.MathUtils.smoothstep(zPos, 16.0 - spanBack, 16.0 - spanBack + lampSpacing * 0.75);
      const rearFade = 1.0 - THREE.MathUtils.smoothstep(zPos, 9.0, 16.0);
      pl.intensity = baseInt * frontFade * rearFade;
    }
  }

  // Continuous real-time rotation of Windmill Rotor child nodes in Mode 2
  if (activeWindmillRotors.length > 0) {
    const rotorSpeed = (baseSpeed * 0.05 + 1.2) * simDt;
    for (const rotor of activeWindmillRotors) {
      rotor.rotation.z -= rotorSpeed;
    }
  }

  // Scroll Outrun Wireframe Mountain Terrain Chunks
  for (const chunk of terrainChunks) {
    chunk.group.position.z += baseSpeed * simDt;
    if (chunk.group.position.z > 90) {
      chunk.group.position.z -= chunk.length * 2;
    }
    chunk.wireMat.opacity = 0.36 + metrics.bass * 0.35;
  }

  // Scroll Starfield / Neon Rain Particles
  const posAttr = starGeo.attributes.position;
  for (let i = 0; i < starCount; i++) {
    let z = posAttr.getZ(i) + baseSpeed * simDt * 0.85;
    if (z > 25) z -= 340;
    posAttr.setZ(i, z);
  }
  posAttr.needsUpdate = true;

  // Audio-Reactive Megacity Towers & Synthwave Sun Pulse
  const sunScale = 1.0 + metrics.bass * 0.08;
  sunMesh.scale.set(sunScale, sunScale, 1);

  for (const cap of reactiveCityCaps) {
    const bandEnergy = metrics.spectrum[cap.band] / 255;
    cap.mesh.position.y = cap.baseY + bandEnergy * 2.5;
    cap.mesh.scale.y = 1 + bandEnergy * 4.0;
  }

  // Midgar Horizon Searchlight Sweeping & Mako Core Energy Pulse
  if (midgarCityGroup && midgarCityGroup.visible) {
    for (const sl of midgarSearchlights) {
      sl.mesh.rotation.z = sl.baseRotZ + Math.sin(elapsed * sl.speed + sl.phase) * 0.32;
      sl.mesh.rotation.x = Math.cos(elapsed * sl.speed * 0.8 + sl.phase) * 0.18;
    }
    const makoPulse = 0.88 + 0.12 * Math.sin(elapsed * 4.0) + metrics.bass * 0.20;
    makoCoreMat.color.setRGB(0, 0.90 * makoPulse, 0.60 * makoPulse);
    coolingRingMat.color.setRGB(0.78 * makoPulse, 1.0 * makoPulse, 0.91 * makoPulse);
  }

  // Smooth Camera Follow & Adaptive Framing for Folded/Unfolded Screens
  const camPreset = CAMERA_MODES[currentCameraIdx];
  const isNarrowOrSquare = camera.aspect < 1.15;
  const aspectFactor = isNarrowOrSquare ? Math.max(0, (1.15 - camera.aspect) * 14) : 0;
  const targetFov = (isBoosting ? 72 : 60) + aspectFactor;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 5);
    camera.updateProjectionMatrix();
  }

  const desiredCamX = carGroup.position.x * 0.55 + camPreset.offset.x;
  const desiredCamY = camPreset.offset.y + Math.sin(elapsed * 2.2) * 0.06;
  const desiredCamZ = camPreset.offset.z + (isNarrowOrSquare ? (1.15 - camera.aspect) * 2.6 : 0);

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredCamX, dt * 5);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredCamY, dt * 5);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredCamZ, dt * 5);
  camera.lookAt(carGroup.position.x * 0.25, 1.8, camPreset.lookZ);

  // Update 3D Analytical Sky Dome, C++ GI Repeating-Tile Scroll & Shadow-Aware Volumetric Shafts
  skyPmrem.update({ dt: simDt, elapsed, camera, metrics });
  giSystem.update({ dt: simDt, baseSpeed });
  volumetricShafts.update({ dt: simDt, elapsed, baseSpeed, boostBlend, metrics });

  roadWorlds[currentRoadMode]?.update?.({
    dt: simDt,
    elapsed,
    baseSpeed,
    isBoosting,
    boostBlend,
    metrics,
    carGroup,
    camera
  });

  // Render WESTLINE puddle reflections (30Hz cadence, skipped on dry Mojave) & update PBR asphalt shader
  wetRoad.update({
    dt: simDt,
    elapsed,
    baseSpeed,
    boostBlend,
    metrics,
    carGroup,
    excludeMeshes: [carContactShadow, volumetricShafts.group, starField]
  });

  composer.render();
}

animate();

// ============================================================================
// 10. RESPONSIVE RESIZE HANDLER
// ============================================================================
window.addEventListener('resize', () => {
  const { width, height } = viewportSize();
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileViewport() ? 1.25 : 1.5));
  renderer.setSize(width, height);
  composer.setSize(width, height);
  wetRoad.resize();
  if (heroCard) {
    syncCollapseButtonVisual(heroCard.classList.contains('collapsed'));
  }
  gradePass.uniforms.uResolution.value.set(
    width * renderer.getPixelRatio(),
    height * renderer.getPixelRatio()
  );
  clarityPass.uniforms.uResolution.value.set(
    width * renderer.getPixelRatio(),
    height * renderer.getPixelRatio()
  );
});

window.__NIGHT_DRIVE__ = {
  getState: () => ({
    carX: +carGroup.position.x.toFixed(3),
    targetCarX: +targetCarX.toFixed(3),
    speed: Math.round(displayedMph),
    roadMode: currentRoadMode,
    boosting: Boolean(keysPressed.boost || overdriveLocked),
  }),
};
