// Mountain View 3D — a day-and-night map of the city, built from OpenStreetMap.
// Rendering notes: merged extrusions with a custom window/AO surface shader, instanced
// swaying trees, a fresnel water shader, a gradient sky dome, GTAO + bloom + ACES output.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadGLBQueued, loadTextureQueued, fetchJSONQueued, getNetProgress, subscribeNetProgress } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { mountMinimalHUD, getSavedQualityTier, getRecommendedPixelRatio } from './engine/afterlight/minimal-hud.js';

const loader = createGracefulLoader({
  title: 'Mountain View 3D',
  subtitle: 'California Coastal Dusk · OpenStreetMap WebGL2',
  accent: '#e59a3c',
  bg: '#090d18',
  bgMid: '#151c30',
  light: false,
  minDisplayMs: 320,
  maxWaitMs: 4500,
});

function finishLoaderWhenAssetsReady() {
  let done = false;
  let settleTimer = null;
  let unsub = null;
  const finish = () => {
    if (done) return;
    done = true;
    if (settleTimer) clearTimeout(settleTimer);
    if (unsub) { unsub(); unsub = null; }
    loader.done();
  };
  const check = (snap) => {
    if (done) return;
    if (snap.total === 0 || (snap.completed >= snap.total && snap.active === 0 && snap.pending === 0)) {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const cur = getNetProgress();
        if (cur.total === 0 || (cur.completed >= cur.total && cur.active === 0 && cur.pending === 0)) {
          finish();
        }
      }, 140);
    } else if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
  };
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      unsub = subscribeNetProgress(check);
    });
  });
}
import {
  createNishitaSkySystem,
  createGerstnerWaterMaterial,
  applyWetRoadShader,
  createTrafficRibbonSystem,
  createRainCurtainSystem,
  createRideGodRaysShader,
  createSantaCruzMountains,
  createAfterlightClarityShader,
} from './mv-atmosphere.js';
import { createVolumetricShafts } from './engine/afterlight/volumetric-shafts.js';
import { createWireframeSweep } from './engine/afterlight/wireframe-sweep.js';

// ---------------------------------------------------------------- setup
const ORIGIN = { lat: 37.396, lon: -122.079 };
const R_EARTH = 6378137;
const isCoarse = matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const isSmall = innerWidth < 760;
const LOW = isCoarse;          // phones: no GTAO, fewer trees, samples: 2, DPR <= 1.25
let qualityTier = getSavedQualityTier();
let MAX_DPR = getRecommendedPixelRatio(qualityTier);
const DENSE = !(isCoarse || isSmall);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const elMap = document.getElementById('map');
const elLabels = document.getElementById('labels');
const elLoading = document.getElementById('loading');
const elLoadingMsg = document.getElementById('loading-msg');
if (elLoading) elLoading.classList.add('hidden');
const elPhase = document.getElementById('phase');
const elRain = document.getElementById('rain');
const elClock = document.getElementById('clock');
const elChips = document.getElementById('chips');
const elHome = document.getElementById('home');
const elRide = document.getElementById('ride');
const elTour = document.getElementById('tour');
const elMood = document.getElementById('mood');
const elMoodLabel = document.getElementById('mood-label');
const elWire = document.getElementById('wire');
const elHideUi = document.getElementById('hide-ui');
const elRestoreUi = document.getElementById('restore-ui');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_DPR));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
elMap.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer({ element: elLabels });
labelRenderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 12, 40000);
scene.add(camera);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.minDistance = 140;
controls.maxDistance = 9000;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = 1.48;
controls.zoomToCursor = true;
controls.rotateSpeed = 0.6;
controls.addEventListener('start', () => { fly = null; setAutoTour(false); });

// local metres: x east, y up, z south (north is -z)
function toLocal(lon, lat) {
  const x = THREE.MathUtils.degToRad(lon - ORIGIN.lon) * R_EARTH * Math.cos(THREE.MathUtils.degToRad(ORIGIN.lat));
  const y = THREE.MathUtils.degToRad(lat - ORIGIN.lat) * R_EARTH;
  return { x, y };
}

// ---------------------------------------------------------------- palettes
const DAY = {
  land: '#1e402c', park: '#1b4928', wetland: '#214431', waterDeep: '#051226', waterShallow: '#0a2238',
  apron: '#7b7c78', runway: '#2d3138', taxiway: '#3d424b', rail: '#45484e', stream: '#091f34',
  road: {
    re: ['#2b303a', '#444954'], te: ['#262b35', '#404550'], se: ['#222732', '#3d424d'], sel: ['#222732', '#3d424d'],
    pr: ['#1f242f', '#424752'], prl: ['#1f242f', '#424752'], tr: ['#1c212b', '#464b56'], trl: ['#1c212b', '#464b56'],
    mw: ['#191e28', '#4a4f5a'], mwl: ['#1c212b', '#464b56'], pe: ['#464a46', '#383c38'], cy: ['#444844', '#444844'],
  },
  wall: '#a2a7ae', roof: '#505660', googleRoof: '#58606b', hangar1: '#aeb8c6', hangar: '#6d6256', tent: '#e6dfd3', canopy: '#606d7d', glass: '#142a42',
  skyTop: '#07143c', skyHorizon: '#d97a48', fog: '#7c6a74', fogNear: 4600, fogFar: 28000,
  hemiSky: '#7ea4e0', hemiGround: '#20322b', hemi: 0.72, sun: '#ffbe78', sunI: 2.65, exposure: 0.96,
  canopyA: '#1d4a26', canopyB: '#14361a', trunk: '#3d3024', lit: 0.11, bloom: 0.14, stars: 0.0, lamp: 0.22,
};
const NIGHT = {
  land: '#232a3d', park: '#1d322a', wetland: '#1b2630', waterDeep: '#09152c', waterShallow: '#14284a',
  apron: '#252a38', runway: '#2c3140', taxiway: '#292e3d', rail: '#363b4a', stream: '#122240',
  road: {
    re: ['#363d52', '#262b3d'], te: ['#3c4358', '#272c3e'], se: ['#444b60', '#2b3144'], sel: ['#444b60', '#2b3144'],
    pr: ['#4f5268', '#333649'], prl: ['#4f5268', '#333649'], tr: ['#5a5666', '#373444'], trl: ['#5a5666', '#373444'],
    mw: ['#645c6e', '#3e3846'], mwl: ['#5a5666', '#3e3846'], pe: ['#303647', '#232836'], cy: ['#2d3344', '#2d3344'],
  },
  wall: '#323a4d', roof: '#424a5e', googleRoof: '#424a5e', hangar1: '#434b5a', hangar: '#3f3a36', tent: '#d8dfec', canopy: '#2d3545', glass: '#3c506b',
  skyTop: '#070b18', skyHorizon: '#233258', fog: '#121a30', fogNear: 2200, fogFar: 18500,
  hemiSky: '#435b8e', hemiGround: '#1a2030', hemi: 1.75, sun: '#a2baf0', sunI: 0.85, exposure: 1.14,
  canopyA: '#20382a', canopyB: '#162b20', trunk: '#20222a', lit: 0.62, bloom: 0.28, stars: 1.0, lamp: 1.0,
};

// lerpable registry: every colour/uniform that changes between day and night
const lerps = [];
function trackColor(color, dayHex, nightHex) {
  lerps.push({ kind: 'color', target: color, a: new THREE.Color(dayHex), b: new THREE.Color(nightHex) });
  color.copy(lerps[lerps.length - 1].a);
}
function trackNumber(obj, key, a, b) { lerps.push({ kind: 'num', obj, key, a, b }); obj[key] = a; }
function applyPhase(t) {
  for (const l of lerps) {
    if (l.kind === 'color') l.target.copy(l.a).lerp(l.b, t);
    else if (l.kind === 'num') l.obj[l.key] = THREE.MathUtils.lerp(l.a, l.b, t);
  }
}

// ---------------------------------------------------------------- lights, sky, fog
scene.fog = new THREE.Fog(DAY.fog, DAY.fogNear, DAY.fogFar);
trackColor(scene.fog.color, DAY.fog, NIGHT.fog);
trackNumber(scene.fog, 'near', DAY.fogNear, NIGHT.fogNear);
trackNumber(scene.fog, 'far', DAY.fogFar, NIGHT.fogFar);

const hemi = new THREE.HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemi);
trackColor(hemi.color, DAY.hemiSky, NIGHT.hemiSky);
trackColor(hemi.groundColor, DAY.hemiGround, NIGHT.hemiGround);
trackNumber(hemi, 'intensity', DAY.hemi, NIGHT.hemi);
scene.add(hemi);

const sun = new THREE.DirectionalLight(DAY.sun, DAY.sunI);
trackColor(sun.color, DAY.sun, NIGHT.sun);
trackNumber(sun, 'intensity', DAY.sunI, NIGHT.sunI);
sun.castShadow = true;
const initialShadowRes = (!LOW && qualityTier === 'ultra') ? 4096 : 2048;
sun.shadow.mapSize.set(initialShadowRes, initialShadowRes);
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 1.2;
sun.shadow.camera.near = 200;
sun.shadow.camera.far = 9000;
scene.add(sun, sun.target);

trackNumber(renderer, 'toneMappingExposure', DAY.exposure, NIGHT.exposure);

// Analytical NOAA-coupled Nishita Rayleigh+Mie sky + Bay clouds + Santa Cruz Mountains + 3D Sun Shafts
const skySystem = createNishitaSkySystem({ THREE, scene, renderer });
if (skySystem.mesh) skySystem.mesh.userData.skipWireframe = true;
if (skySystem.mistMesh) skySystem.mistMesh.userData.skipWireframe = true;
const santaCruzMountains = createSantaCruzMountains({ THREE, scene });
const rainCurtain = createRainCurtainSystem({ THREE, scene, low: LOW });
if (rainCurtain.lines) rainCurtain.lines.userData.skipWireframe = true;

// Screen-space radial crepuscular god-rays handle Golden-Hour shafts smoothly with ZERO 3D cone silhouette sky seams!
const volumetricSunShafts = {
  group: new THREE.Group(),
  update() {},
  setColor() {},
  setOpacity() {},
};

const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0xffbe5c,
  secondaryHex: 0x6ec2ff,
  backdropHex: 0x060b16,
  maxDist: 6500,
});
const roadWetUniforms = {
  uRain: { value: 0 },
  uNight: { value: 0 },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.35, 0.65, 0.67).normalize() },
};

// Shared 2K WebP PBR texture loaders via global 503-proof max-4 retry queue
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function makeSolid1x1(r, g, b, a = 255) {
  const dt = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  dt.needsUpdate = true;
  return dt;
}
function loadPbrMap(url, { srgb = false, flipY = true, wrap = THREE.RepeatWrapping, repeat = 1, onLoad } = {}) {
  const tex = loadTextureQueued(url, {
    srgb,
    flipY,
    wrapS: wrap,
    wrapT: wrap,
    anisotropy: maxAniso,
    onLoad: (loaded) => {
      if (repeat !== 1) loaded.repeat.set(repeat, repeat);
      loaded.needsUpdate = true;
      if (onLoad) onLoad(loaded);
    },
  });
  if (repeat !== 1) tex.repeat.set(repeat, repeat);
  return tex;
}

let _asphLoadedCount = 0;
const asphaltPBR = {
  albedoUniform: { value: makeSolid1x1(110, 108, 105, 255) },
  normalUniform: { value: makeSolid1x1(128, 128, 255, 255) },
  roughUniform: { value: makeSolid1x1(210, 210, 210, 255) },
  puddleUniform: { value: makeSolid1x1(120, 120, 120, 255) },
  readyUniform: { value: 0.0 },
  albedo: null,
  normal: null,
  rough: null,
  puddle: null,
};
const markAsphPart = () => {
  _asphLoadedCount++;
  if (_asphLoadedCount >= 3) asphaltPBR.readyUniform.value = 1.0;
};
asphaltPBR.albedo = loadPbrMap('./assets/night-drive-v2/tex/la_asphalt_albedo.webp', {
  srgb: true, onLoad: (t) => { asphaltPBR.albedoUniform.value = t; markAsphPart(); },
});
asphaltPBR.normal = loadPbrMap('./assets/night-drive-v2/tex/la_asphalt_albedo-n.webp', {
  srgb: false, onLoad: (t) => { asphaltPBR.normalUniform.value = t; markAsphPart(); },
});
asphaltPBR.rough = loadPbrMap('./assets/night-drive-v2/tex/la_asphalt_albedo-r.webp', {
  srgb: false, onLoad: (t) => { asphaltPBR.roughUniform.value = t; markAsphPart(); },
});
asphaltPBR.puddle = loadPbrMap('./assets/night-drive-v2/tex/la_asphalt_puddle_mask.webp', {
  srgb: false, onLoad: (t) => { asphaltPBR.puddleUniform.value = t; },
});

const metalPBR = {
  normalMap: loadPbrMap('./assets/classics-v2/tex/kronos_brushed_metal-n.webp', { srgb: false, repeat: 6 }),
  roughnessMap: loadPbrMap('./assets/classics-v2/tex/kronos_brushed_metal-r.webp', { srgb: false, repeat: 6 }),
};

// stars: fixed points on the dome, faded in at night
let starMat = null;
{
  const n = 1400, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = Math.random();
    const theta = 2 * Math.PI * u, phi = Math.acos(1 - v) * 0.5; // upper hemisphere, denser near zenith
    const r = 28000;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) + 600;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: 0xdfe6ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  starMat = m;
  trackNumber(m, 'opacity', 0.0, 0.85);
  const stars = new THREE.Points(g, m);
  stars.userData.skipWireframe = true;
  stars.frustumCulled = false;
  scene.add(stars);
}

// ---------------------------------------------------------------- geometry helpers
const layerMats = [];
function flatMat(dayHex, nightHex, order, extra = {}) {
  // slope factor kept subtle so flat roads never pull through the trail at eye level; units do crisp z-layering
  const m = new THREE.MeshStandardMaterial({ color: dayHex, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -order * 0.08, polygonOffsetUnits: -order * 4, ...extra });
  trackColor(m.color, dayHex, nightHex);
  layerMats.push(m);
  return m;
}

// Stochastic world-space California coastal meadow, suburban landcover mosaic & park grass shader (ZERO flat mud!)
function applyMeadowTerrainShader(mat, { strength = 1.0, goldenGrass = 0.42, tag = 'meadow' } = {}) {
  mat.customProgramCacheKey = () => `mv-terrain-${tag}-v2`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = roadWetUniforms.uNight;
    shader.uniforms.uRain = roadWetUniforms.uRain;
    shader.uniforms.uStr = { value: strength };
    shader.uniforms.uGoldGrass = { value: goldenGrass };
    const isCityGround = tag === 'cityground' || tag === 'outer';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTerWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight, uRain, uStr, uGoldGrass;
        varying vec3 vTerWPos;
        float tHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
        float tNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float camD = length(cameraPosition - vTerWPos);
        float closeFade = 1.0 - smoothstep(420.0, 2600.0, camD);
        // Multi-scale coastal meadow & urban landcover variation: macro blocks/groves + mid turf swells + fine blades
        float gMacro = tNoise(vTerWPos.xz * 0.0085);
        float gMid   = tNoise(vTerWPos.xz * 0.045 + vec2(11.3, 4.1));
        float gFine  = tNoise(vTerWPos.xz * 0.38 + vec2(3.7, 19.2));
        float gMicro = tNoise(vTerWPos.xz * 2.2) * closeFade;
        float mowStripe = 0.96 + 0.05 * sin(vTerWPos.x * 0.26 + vTerWPos.z * 0.14);
        float meadow = (gMacro * 0.44 + gMid * 0.36 + gFine * 0.20);
        // Cool-balanced California coastal live-oak emerald & sage turf (stays verdant under golden sun, NEVER khaki mud!)
        vec3 deepTurf = diffuseColor.rgb * vec3(0.54, 0.86, 0.74);
        vec3 lushEmerald = mix(vec3(0.08, 0.24, 0.16), vec3(0.14, 0.30, 0.18), gMid);
        vec3 dryCoastal = vec3(0.22, 0.28, 0.17);
        vec3 grassCol = mix(lushEmerald, dryCoastal, smoothstep(0.66, 0.94, gMacro) * uGoldGrass * (1.0 - uNight));
        vec3 tinted = mix(deepTurf, mix(diffuseColor.rgb * vec3(0.84, 1.06, 0.96), grassCol, 0.56), smoothstep(0.22, 0.78, meadow));
        ${isCityGround ? `
        // Rich Silicon Valley urban parcel, suburban canopy & foothill orchard mosaic (ZERO empty tan outer plain anywhere!)
        vec2 blockId = floor(vTerWPos.xz / 44.0);
        float parcelTone = tHash(blockId);
        float parcelSeam = smoothstep(0.94, 0.99, fract(vTerWPos.x / 44.0)) + smoothstep(0.94, 0.99, fract(vTerWPos.z / 44.0));
        float subBlock = tNoise(vTerWPos.xz * 0.0042 + vec2(3.1, 7.4));
        float orchardGrid = smoothstep(0.88, 0.98, abs(sin(vTerWPos.x * 0.055))) + smoothstep(0.88, 0.98, abs(sin(vTerWPos.z * 0.055)));
        float hoodCanopy = tNoise(vTerWPos.xz * 0.032 + vec2(17.2, 9.8));
        vec3 deepOakValley = vec3(0.08, 0.21, 0.14);
        vec3 suburbanSlate = vec3(0.18, 0.22, 0.23);
        vec3 foothillWood = mix(deepOakValley, vec3(0.13, 0.26, 0.17), hoodCanopy);
        vec3 valleyMosaic = mix(foothillWood, suburbanSlate, smoothstep(0.50, 0.78, subBlock) * 0.44);
        valleyMosaic = mix(valleyMosaic, vec3(0.11, 0.13, 0.16), clamp(orchardGrid, 0.0, 1.0) * 0.22) * (0.84 + 0.28 * parcelTone);
        ${tag === 'outer' ? `
        tinted = valleyMosaic;
        ` : `
        // Blend far outer valley flats seamlessly into lush Silicon Valley suburban/foothill mosaic so ZERO flat tan desert band appears!
        float farSuburbMix = smoothstep(820.0, 2100.0, camD) * (1.0 - uNight * 0.65);
        tinted *= (0.86 + 0.24 * parcelTone) * (1.0 - 0.10 * clamp(parcelSeam, 0.0, 1.0));
        tinted = mix(tinted, valleyMosaic, farSuburbMix * 0.78);
        `}
        ` : ''}
        tinted *= mowStripe * (0.88 + 0.24 * gFine) * (0.94 + 0.14 * gMicro);
        tinted *= mix(1.0, 0.62, uRain * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, tinted, uStr);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.94, 0.34, uRain * 0.75);`);
  };
  return mat;
}

// World-space airfield concrete slab grid, runway markings, touchdown skids & taxiway lines for Moffett Federal Airfield!
function applyAirfieldShader(mat, kind = 'apron') {
  mat.customProgramCacheKey = () => `mv-airfield-${kind}-v1`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = roadWetUniforms.uNight;
    shader.uniforms.uRain = roadWetUniforms.uRain;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAfWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvAfWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight, uRain;
        varying vec3 vAfWPos;
        float afHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Align coordinates with Moffett Field Runway 32R/14L bearing (~337.6 deg, along (-0.376, -0.927) in XZ)
        vec2 rDir = vec2(-0.376, -0.927);
        vec2 rPerp = vec2(0.927, -0.376);
        float along = dot(vAfWPos.xz, rDir);
        float across = dot(vAfWPos.xz, rPerp);
        float grain = 0.91 + 0.18 * afHash(floor(vAfWPos.xz * 0.65));
        ${kind === 'apron' ? `
        // Weathered 12m x 12m concrete apron expansion-joint slabs + subtle tire/oil weathering + yellow taxi lead lines
        vec2 slabId = floor(vec2(along, across) / 12.0);
        vec2 slabUv = fract(vec2(along, across) / 12.0);
        float joint = max(smoothstep(0.94, 0.99, slabUv.x), smoothstep(0.94, 0.99, slabUv.y));
        float slabVar = 0.88 + 0.22 * afHash(slabId);
        float taxiYellow = smoothstep(0.965, 0.995, fract(across / 54.0)) * step(0.1, fract(along / 40.0));
        diffuseColor.rgb = diffuseColor.rgb * slabVar * grain * (1.0 - 0.28 * joint);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.60, 0.14), taxiYellow * 0.68);
        ` : kind === 'runway' ? `
        // Runway 32R/14L & 32L/14R: weathered asphalt, crisp white dashed centerlines, edge lines & rubber touchdown streaks!
        float lane = fract((across + 18.0) / 61.0);
        float centerDist = abs(fract((across - 2398.0) / 215.0) - 0.5);
        float rDash = step(0.42, fract(along / 52.0));
        float rCenter = (1.0 - smoothstep(0.010, 0.022, abs(fract((across + 4.0) / 61.0) - 0.5))) * rDash;
        float rEdge = smoothstep(0.955, 0.985, abs(fract((across + 4.0) / 61.0) * 2.0 - 1.0));
        float rPiano = step(0.18, fract(across / 3.8)) * step(fract(across / 3.8), 0.72) * step(0.92, fract(along / 420.0));
        float rubber = 1.0 - 0.22 * exp(-pow((fract((across + 4.0) / 61.0) - 0.5) * 8.0, 2.0));
        diffuseColor.rgb = diffuseColor.rgb * grain * rubber;
        float whiteMark = clamp(rCenter * 0.85 + rEdge * 0.72 + rPiano * 0.78, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.86, 0.88), whiteMark * mix(0.86, 0.48, uNight));
        ` : `
        // Taxiway tarmac with concrete seams & yellow guidance centerline
        float tJoint = smoothstep(0.95, 0.99, fract(along / 16.0));
        float tLine = (1.0 - smoothstep(0.03, 0.07, abs(fract(across / 23.0) - 0.5))) * 0.65;
        diffuseColor.rgb = diffuseColor.rgb * grain * (1.0 - 0.16 * tJoint);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.64, 0.16), tLine * mix(0.75, 0.45, uNight));
        `}
        diffuseColor.rgb *= mix(1.0, 0.64, uRain * 0.85);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.84, 0.20, uRain * 0.82);`);
  };
  return mat;
}

function shapeFromFlat(p) {
  const s = new THREE.Shape();
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i] / 10, y = p[i + 1] / 10;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function polygonsGeometry(polys) {
  const geos = [];
  for (const poly of polys) {
    if (poly.p.length < 6) continue;
    try {
      const g = new THREE.ShapeGeometry(shapeFromFlat(poly.p));
      g.rotateX(-Math.PI / 2);
      geos.push(g);
    } catch (e) { /* skip degenerate */ }
  }
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  geos.forEach(g => g.dispose());
  return merged;
}

// polyline -> flat ribbon of given width (metres), lying on the ground with exact width/length UVs for curbs, centerlines & crosswalks!
function ribbonGeometry(lines, width, y) {
  const positions = [], uvs = [], indices = [];
  const half = width / 2;
  let lineIdx = 0;
  for (const line of lines) {
    const ly = y + (lineIdx++ % 7) * 0.0022;
    const pts = [];
    for (let i = 0; i < line.p.length; i += 2) pts.push(new THREE.Vector2(line.p[i] / 10, -line.p[i + 1] / 10));
    if (pts.length < 2) continue;
    const w = line.w ? line.w / 2 : half;
    const base = positions.length / 3;
    let runDist = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) runDist += pts[i].distanceTo(pts[i - 1]);
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      const d1 = i === 0 ? next.clone().sub(prev) : pts[i].clone().sub(prev);
      const d2 = i === pts.length - 1 ? next.clone().sub(prev) : next.clone().sub(pts[i]);
      d1.normalize(); d2.normalize();
      const n1 = new THREE.Vector2(-d1.y, d1.x), n2 = new THREE.Vector2(-d2.y, d2.x);
      const n = n1.clone().add(n2);
      if (n.lengthSq() < 1e-6) n.copy(n1); else n.normalize();
      const miter = Math.min(2.2, 1 / Math.max(0.45, n.dot(n1)));
      const o = n.multiplyScalar(w * miter);
      positions.push(pts[i].x + o.x, ly, pts[i].y + o.y, pts[i].x - o.x, ly, pts[i].y - o.y);
      uvs.push(0.0, runDist, 1.0, runDist);
      if (i > 0) {
        const a = base + (i - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// principal axis of a footprint: centre, angle, length, width
function fitBox(p) {
  const pts = [];
  for (let i = 0; i < p.length; i += 2) pts.push([p[i] / 10, p[i + 1] / 10]);
  const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) { const dx = x - cx, dy = y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, y] of pts) {
    const u = (x - cx) * ca + (y - cy) * sa, v = -(x - cx) * sa + (y - cy) * ca;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  return { cx, cy, ang, len: maxU - minU, wid: maxV - minV, u0: (minU + maxU) / 2, v0: (minV + maxV) / 2 };
}

// place an object built along +x (length) / z (width) at a fitted box
function placeOnBox(obj, box, yUp = 0) {
  const ca = Math.cos(box.ang), sa = Math.sin(box.ang);
  const cx = box.cx + box.u0 * ca - box.v0 * sa, cy = box.cy + box.u0 * sa + box.v0 * ca;
  obj.position.set(cx, yUp, -cy);
  obj.rotation.y = box.ang; // local +x -> world (cos, -sin) in xz, i.e. map east/north
  return obj;
}

// ---------------------------------------------------------------- buildings shader
const buildingUniforms = {
  uLit: { value: 0 }, uTime: { value: 0 }, uNightTint: { value: 0 }, uRain: { value: 0 },
  uNightWall: { value: new THREE.Color(NIGHT.wall) }, uNightRoof: { value: new THREE.Color(NIGHT.roof) },
};
trackNumber(buildingUniforms.uLit, 'value', DAY.lit, NIGHT.lit);
trackNumber(buildingUniforms.uNightTint, 'value', 0, 1);

function buildingSurface(mat, { windows = true } = {}) {
  mat.envMapIntensity = 0.85;
  mat.customProgramCacheKey = () => (windows ? 'mv-bldg-win' : 'mv-bldg-plain');
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, buildingUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float seed; attribute float bh; varying float vSeed; varying float vBh; varying vec3 vWPos; varying float vUpness; varying vec2 vUvB;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vSeed = seed; vBh = bh; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vUvB = uv;
        vUpness = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uLit, uTime, uNightTint, uRain; uniform vec3 uNightWall, uNightRoof; varying float vSeed; varying float vBh; varying vec3 vWPos; varying float vUpness; varying vec2 vUvB;
        float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wall = 1.0 - smoothstep(0.35, 0.65, abs(vUpness));
        float bGlassMask = 0.0;
        float bMullion = 0.0;
        float isRes = 1.0 - step(6.8, vBh);
        float isTall = step(13.5, vBh);
        float winStyle = fract(vSeed * 7.13);
        ${windows ? `
        if (wall > 0.5 && vBh > 3.2) {
          if (isRes > 0.5) {
            // California Craftsman / residential punched windows (ZERO office barcode stripes on houses!)
            vec2 fr = vec2(fract(vUvB.x / 4.4), fract(vWPos.y / 3.2));
            float winPane = step(0.28, fr.x) * step(fr.x, 0.66) * step(0.34, fr.y) * step(fr.y, 0.78) * step(1.0, vWPos.y) * step(vWPos.y, vBh - 0.85);
            bGlassMask = winPane;
            bMullion = (step(0.24, fr.x) * step(fr.x, 0.70) * step(0.30, fr.y) * step(fr.y, 0.82) - winPane) * step(1.0, vWPos.y) * step(vWPos.y, vBh - 0.85);
          } else if (isTall < 0.5 && winStyle < 0.65) {
            // Castro Street / Downtown mid-rise punched vertical storefront & upper bay windows (warm brick/stucco masonry!)
            vec2 fm = vec2(fract(vUvB.x / 3.4), fract(vWPos.y / 3.7));
            float bayWin = step(0.20, fm.x) * step(fm.x, 0.78) * step(0.26, fm.y) * step(fm.y, 0.80) * step(0.7, vWPos.y) * step(vWPos.y, vBh - 0.90);
            float groundShop = step(vWPos.y, 3.6) * step(0.45, vWPos.y) * step(0.10, fm.x) * step(fm.x, 0.90);
            bGlassMask = clamp(bayWin + groundShop, 0.0, 1.0);
            bMullion = step(0.84, fm.x) * step(0.5, vWPos.y) * step(vWPos.y, vBh - 0.85) * 0.65;
          } else {
            // Sleek Silicon Valley tech campus curtain-wall glazing with refined dark anodized mullions
            vec2 fd = vec2(fract(vUvB.x / 3.2), fract(vWPos.y / 3.8));
            float ribbonBand = step(0.26, fd.y) * step(fd.y, 0.78) * step(0.9, vWPos.y) * step(vWPos.y, vBh - 0.90);
            bMullion = step(0.87, fd.x) * ribbonBand;
            bGlassMask = ribbonBand * (1.0 - bMullion);
          }
        }` : ''}
        // Rich California building typologies: terracotta stucco, Castro St brick, redwood cedar, travertine, charcoal glass!
        float facStyle = fract(vSeed * 11.73);
        vec3 resPal = mix(vec3(0.74, 0.56, 0.42), vec3(0.78, 0.69, 0.55), step(0.25, facStyle));
        resPal = mix(resPal, vec3(0.52, 0.37, 0.29), step(0.50, facStyle) * (1.0 - step(0.72, facStyle)));
        resPal = mix(resPal, vec3(0.47, 0.54, 0.48), step(0.72, facStyle));
        vec3 midPal = mix(vec3(0.58, 0.32, 0.26), vec3(0.76, 0.67, 0.56), step(0.26, facStyle));
        midPal = mix(midPal, vec3(0.68, 0.50, 0.38), step(0.52, facStyle) * (1.0 - step(0.74, facStyle)));
        midPal = mix(midPal, vec3(0.32, 0.36, 0.42), step(0.74, facStyle));
        vec3 tallPal = mix(vec3(0.36, 0.42, 0.49), vec3(0.60, 0.58, 0.54), step(0.45, facStyle));
        vec3 facCol = mix(mix(midPal, tallPal, isTall), resPal, isRes);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.22 + facCol * 0.78, uNightWall, uNightTint), wall);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, uNightRoof, uNightTint), diffuseColor.rgb, wall);
        // subtle rain darkening on roofs & upper masonry
        diffuseColor.rgb *= mix(1.0, mix(0.74, 0.88, wall), uRain);
        // Architectural cornice eaves, grounded contact AO & pitched/varied California roofs (ZERO repetitive checkerboard grids!)
        float base = mix(0.44, 1.0, smoothstep(0.0, 5.2, vWPos.y));
        float parapetBand = smoothstep(vBh - 0.95, vBh - 0.18, vWPos.y);
        float roofStyle = fract(vSeed * 19.37);
        // Simulated pitched residential ridge slope lighting vs clean commercial membrane/gravel roofs with sparse HVAC penthouses
        float pitchHalf = step(0.5, fract((vWPos.x * 0.065 + vWPos.z * 0.045) + vSeed * 5.0));
        float tileGrain = 0.90 + 0.14 * hash12(floor(vWPos.xz * 0.55) + vSeed * 7.0);
        vec3 resRoof = mix(vec3(0.62, 0.34, 0.24), vec3(0.28, 0.31, 0.36), step(0.38, roofStyle));
        resRoof = mix(resRoof, vec3(0.44, 0.34, 0.27), step(0.70, roofStyle));
        resRoof *= mix(0.76, 1.12, pitchHalf) * tileGrain;
        // Commercial roofs: clean matte gravel/TPO membrane + sparse realistic HVAC units (NEVER full-roof checkerboard!)
        float hvacUnit = step(0.90, hash12(floor(vWPos.xz / 14.0) + vSeed * 7.1)) * step(0.28, fract(vWPos.x / 14.0)) * step(fract(vWPos.x / 14.0), 0.72) * step(0.28, fract(vWPos.z / 14.0)) * step(fract(vWPos.z / 14.0), 0.72);
        float roofNoise = 0.86 + 0.22 * hash12(floor(vWPos.xz / 18.0) + vSeed * 13.0);
        vec3 comRoof = mix(vec3(0.46, 0.49, 0.54), vec3(0.58, 0.55, 0.51), step(0.42, roofStyle));
        comRoof = mix(comRoof, vec3(0.35, 0.39, 0.45), step(0.76, roofStyle));
        comRoof = mix(comRoof * roofNoise, vec3(0.66, 0.68, 0.71), hvacUnit * 0.55);
        vec3 finalRoofCol = mix(comRoof, resRoof, isRes);
        float solarPanel = 0.0;
        float wallGrain = 0.91 + 0.12 * hash12(floor(vWPos.xz * 0.42 + vWPos.y * 0.35));
        diffuseColor.rgb = mix(mix(finalRoofCol, uNightRoof, uNightTint), diffuseColor.rgb * base * (1.0 - 0.24 * parapetBand) * wallGrain, wall);
        // Architectural dark anodized mullions & cool sky-reflective recessed glazing
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.13, 0.16), bMullion * 0.84);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.17, 0.25), bGlassMask * (1.0 - uNightTint) * 0.84);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // glass windows & rain-slicked rooftops catch live Nishita sunset reflections
        float roofWet = (1.0 - wall) * uRain;
        roughnessFactor = mix(roughnessFactor, 0.18, clamp(bGlassMask * 0.94 + roofWet * 0.50, 0.0, 1.0));`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.58, clamp(bGlassMask * 0.84 + bMullion * 0.50, 0.0, 1.0));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${windows ? `
        if (wall > 0.5 && uLit > 0.001) {
          // Warm inviting Castro St ground-floor storefronts & sparse Golden Hour interior glow; full jewel-box skyline at Night!
          vec2 cell = vec2(floor(vUvB.x / 3.4), floor(vWPos.y / 3.7));
          vec2 f = vec2(fract(vUvB.x / 3.4), fract(vWPos.y / 3.7));
          float inWin = bGlassMask;
          float r = hash12(cell + vSeed * 17.0);
          float slow = hash12(cell * 1.7 + floor(uTime / 23.0 + vSeed));
          float isGroundShop = step(6.8, vBh) * step(vWPos.y, 3.6) * step(0.5, vWPos.y);
          float litProb = mix(uLit * 0.85 + isGroundShop * 0.34, uLit * 0.94, uNightTint);
          float lit = step(1.0 - litProb, r) * step(0.14, slow) * inWin;
          vec3 warm = vec3(1.0, 0.68, 0.30), cool = vec3(0.68, 0.82, 1.0);
          vec3 wc = mix(warm, cool, step(0.84, hash12(cell * 3.1 + vSeed)) * uNightTint);
          float glowGain = mix(0.22 + isGroundShop * 0.24, 1.24 + 0.30 * uRain, uNightTint);
          totalEmissiveRadiance += wc * lit * glowGain;
        }` : ''}`);
  };
  return mat;
}

// ---------------------------------------------------------------- scene build
const group = new THREE.Group();
scene.add(group);
let bundle = null;
let bounds = null;
const labelObjects = [];
const trees = { wind: null, count: 0 };
const lamps = { mesh: null };
const occupancy = { free: () => true };

async function nextFrame(msg) {
  if (msg) {
    if (elLoadingMsg) elLoadingMsg.textContent = msg;
    loader.setStatus(msg);
  }
  // setTimeout, not requestAnimationFrame: a background tab must still finish building
  await new Promise(r => setTimeout(r, 0));
}

let routeData = null;
async function build() {
  bundle = await fetchJSONQueued('./assets/mountain-view-map.json?v=3');
  try { routeData = await fetchJSONQueued('./assets/mountain-view-ride.json?v=2'); } catch (e) { routeData = null; }
  bounds = bundle.bounds.map(v => v / 10);

  await nextFrame('Laying the ground…');
  // ground: big plane with textured California coastal meadow/valley micro-variation
  const outerGroundMat = applyMeadowTerrainShader(flatMat(DAY.land, NIGHT.land, 0), { strength: 0.85, goldenGrass: 0.16, tag: 'outer' });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), outerGroundMat);
  ground.rotation.x = -Math.PI / 2;
  // well below the textured ground so the two planes never fight at distance
  ground.position.set((bounds[0] + bounds[2]) / 2, -0.6, -(bounds[1] + bounds[3]) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  const addPolys = (polys, mat, y) => {
    const g = polygonsGeometry(polys);
    if (!g) return null;
    const m = new THREE.Mesh(g, mat);
    m.position.y = y;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  addPolys(bundle.wetland, applyMeadowTerrainShader(flatMat(DAY.wetland, NIGHT.wetland, 1), { strength: 0.92, goldenGrass: 0.32, tag: 'wetland' }), 0.02);
  addPolys(bundle.parks, applyMeadowTerrainShader(flatMat(DAY.park, NIGHT.park, 2), { strength: 1.0, goldenGrass: 0.16, tag: 'park' }), 0.05);
  addPolys(bundle.aero.aprons, applyAirfieldShader(flatMat(DAY.apron, NIGHT.apron, 4), 'apron'), 0.10);

  await nextFrame('Filling the bay…');
  buildWater();

  await nextFrame('Paving the streets…');
  const ROAD_W = { mw: 13, mwl: 8, tr: 12, trl: 7, pr: 13, prl: 7, se: 10.5, sel: 6, te: 8.5, tel: 6, re: 6.5, pe: 3.5, cy: 2.2 };
  const ROAD_ORDER = ['cy', 'pe', 're', 'tel', 'te', 'sel', 'se', 'prl', 'pr', 'trl', 'tr', 'mwl', 'mw'];
  const byClass = {};
  for (const r of bundle.roads) (byClass[r.c] ||= []).push(r);
  ROAD_ORDER.forEach((c, i) => {
    const lines = byClass[c];
    if (!lines) return;
    const key = DAY.road[c] ? c : c.replace(/l$/, '');
    const [fillD, caseD] = DAY.road[key], [fillN, caseN] = NIGHT.road[key];
    const w = ROAD_W[c];
    const y = 0.15 + i * 0.042;
    if (c !== 'cy') {
      const casing = new THREE.Mesh(ribbonGeometry(lines, w + 1.6, y), flatMat(caseD, caseN, 8 + i * 2));
      casing.receiveShadow = true;
      group.add(casing);
    }
    const fillMat = flatMat(fillD, fillN, 9 + i * 2);
    if (c !== 'cy' && c !== 'pe') {
      applyWetRoadShader(fillMat, roadWetUniforms, { tier: c, asphaltPBR });
    }
    const fill = new THREE.Mesh(ribbonGeometry(lines, w, y + 0.022), fillMat);
    fill.receiveShadow = true;
    group.add(fill);
  });
  trafficSystem = createTrafficRibbonSystem({ THREE, group, roads: bundle.roads, low: LOW });
  // streams use optical reflective waterMat (ZERO flat bright cyan ribbons!); rail, runways, taxiways stay cleanly layered
  group.add(Object.assign(new THREE.Mesh(ribbonGeometry(bundle.streams, 3.2, 0.09), waterMat || flatMat(DAY.stream, NIGHT.stream, 3)), { receiveShadow: true }));
  group.add(Object.assign(new THREE.Mesh(ribbonGeometry(bundle.rail, 3.4, 0.82), flatMat(DAY.rail, NIGHT.rail, 38)), { receiveShadow: true }));
  group.add(Object.assign(new THREE.Mesh(ribbonGeometry(bundle.aero.taxiways, 23, 0.12), applyAirfieldShader(flatMat(DAY.taxiway, NIGHT.taxiway, 5), 'taxiway')), { receiveShadow: true }));
  // True 61m Moffett Federal Airfield Runways 32R/14L & 32L/14R (fixed accidental 610m width bug!) with centerline & threshold markings!
  group.add(Object.assign(new THREE.Mesh(ribbonGeometry(bundle.aero.runways, 61, 0.14), applyAirfieldShader(flatMat(DAY.runway, NIGHT.runway, 6), 'runway')), { receiveShadow: true }));

  await nextFrame('Raising 8,010 buildings…');
  buildBuildings();

  await nextFrame('Planting trees…');
  await buildTrees();

  await nextFrame('Hanging the street lights…');
  buildLamps();

  await nextFrame('Naming places…');
  buildLabels();
  buildChips();
}

// ---------------------------------------------------------------- water
let waterMat = null;
let trafficSystem = null;
// Chaikin 2-pass shoreline smoothing + tiny courtyard micro-pool filter (eliminates angular jagged OSM ponds & stray white L-shaped micro-cutouts!)
function smoothWaterPolys(polys) {
  const out = [];
  for (const poly of polys) {
    const p = poly.p;
    if (!p || p.length < 6) continue;
    let pts = [];
    for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
    // Compute signed polygon area in square metres (coords are decimetres -> /100)
    let area2 = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    const areaM2 = Math.abs(area2) * 0.005;
    // Skip tiny < 950 m^2 OSM courtyard retention basins/micro-pools that read as flat polygon cutouts from aerial views
    if (areaM2 < 950) continue;
    // Apply 2 passes of Chaikin corner-rounding on small/medium ponds & lagoons (<= 160 verts) for organic coastal banks!
    if (pts.length >= 4 && pts.length <= 160) {
      for (let pass = 0; pass < 2; pass++) {
        const next = [];
        const n = pts.length;
        for (let i = 0; i < n; i++) {
          const a = pts[i], b = pts[(i + 1) % n];
          next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
          next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
        }
        pts = next;
      }
    }
    const flat = new Array(pts.length * 2);
    for (let i = 0; i < pts.length; i++) { flat[i * 2] = pts[i][0]; flat[i * 2 + 1] = pts[i][1]; }
    out.push({ ...poly, p: flat });
  }
  return out;
}

function buildWater() {
  const cleanWater = smoothWaterPolys(bundle.water);
  const g = polygonsGeometry(cleanWater);
  if (!g) return;
  const mat = createGerstnerWaterMaterial({
    THREE,
    bounds,
    waterPolys: cleanWater,
    dayDeep: DAY.waterDeep,
    dayShallow: DAY.waterShallow,
    nightDeep: NIGHT.waterDeep,
    nightShallow: NIGHT.waterShallow,
  });
  trackColor(mat.uniforms.uDeep.value, DAY.waterDeep, NIGHT.waterDeep);
  trackColor(mat.uniforms.uShallow.value, DAY.waterShallow, NIGHT.waterShallow);
  const m = new THREE.Mesh(g, mat);
  m.position.y = 0.11;
  m.userData.water = true;
  group.add(m);
  waterMat = mat;

  // Sculpted 3D recessed shoreline stone-loam embankment berms + coastal wetland sedge/reed tufts around every park pond & lagoon!
  const bankPos = [];
  const bankCol = [];
  const bankIdx = [];
  const reedSpots = [];
  const boulderSpots = [];
  const cWetStone = new THREE.Color('#252a22');
  const cMossCrest = new THREE.Color('#1f3b21');
  const cLawnEdge = new THREE.Color('#1e4425');
  const rndShore = mulberry32(4219);

  for (const poly of cleanWater) {
    const p = poly.p;
    if (!p || p.length < 16 || p.length > 900) continue; // park ponds & lagoons (not huge bay ocean outline)
    const n = p.length / 2;
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const x0 = p[i * 2] / 10, y0 = p[i * 2 + 1] / 10;
      const x1 = p[((i + 1) % n) * 2] / 10, y1 = p[((i + 1) % n) * 2 + 1] / 10;
      area2 += x0 * y1 - x1 * y0;
    }
    const areaM2 = Math.abs(area2) * 0.5;
    if (areaM2 > 420000) continue;
    const sign = area2 >= 0 ? 1 : -1; // outward normal orientation in (x, y)

    const baseV = bankPos.length / 3;
    for (let i = 0; i < n; i++) {
      const px = p[i * 2] / 10, py = p[i * 2 + 1] / 10;
      const prevI = (i - 1 + n) % n, nextI = (i + 1) % n;
      const tx = p[nextI * 2] / 10 - p[prevI * 2] / 10;
      const ty = p[nextI * 2 + 1] / 10 - p[prevI * 2 + 1] / 10;
      const tl = Math.hypot(tx, ty) || 1;
      // Outward 2D normal in map (x, y) space
      const nx = (ty / tl) * sign;
      const ny = (-tx / tl) * sign;

      const jitter = 0.85 + 0.30 * Math.sin(i * 1.9 + px * 0.12);
      // 3-ring cross-section: inner submerged wet-stone toe -> damp pebble/earth crest -> sloped outer grass berm
      const r0x = px - nx * 0.9, r0z = -(py - ny * 0.9);
      const r1x = px + nx * (1.6 * jitter), r1z = -(py + ny * (1.6 * jitter));
      const r2x = px + nx * (4.6 * jitter), r2z = -(py + ny * (4.6 * jitter));

      bankPos.push(r0x, 0.04, r0z, r1x, 0.44 * jitter, r1z, r2x, 0.02, r2z);
      bankCol.push(
        cWetStone.r, cWetStone.g, cWetStone.b,
        cMossCrest.r, cMossCrest.g, cMossCrest.b,
        cLawnEdge.r, cLawnEdge.g, cLawnEdge.b
      );

      // Scatter natural shoreline sedge/reed clusters & dark river stones organically around the bank!
      const segLen = Math.hypot(p[nextI * 2] / 10 - px, p[nextI * 2 + 1] / 10 - py);
      if (segLen > 1.2 && rndShore() < 0.72) {
        reedSpots.push({ x: r1x + (rndShore() - 0.5) * 1.4, z: r1z + (rndShore() - 0.5) * 1.4, s: 0.75 + rndShore() * 0.95, rot: rndShore() * 6.283 });
      }
      if (segLen > 1.2 && rndShore() < 0.44) {
        boulderSpots.push({ x: px + nx * (0.4 + rndShore() * 1.4), z: -(py + ny * (0.4 + rndShore() * 1.4)), s: 0.65 + rndShore() * 0.85, rot: rndShore() * 6.283 });
      }
    }
    for (let i = 0; i < n; i++) {
      const a = baseV + i * 3;
      const b = baseV + ((i + 1) % n) * 3;
      bankIdx.push(a, a + 1, b, b, a + 1, b + 1);
      bankIdx.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
    }
  }
  if (bankPos.length > 0) {
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankPos, 3));
    bGeo.setAttribute('color', new THREE.Float32BufferAttribute(bankCol, 3));
    bGeo.setIndex(bankIdx);
    bGeo.computeVertexNormals();
    const bMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
    const bMesh = new THREE.Mesh(bGeo, bMat);
    bMesh.receiveShadow = true;
    group.add(bMesh);
  }
  if (reedSpots.length > 0) {
    const blades = [];
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + k * 0.3;
      const b = new THREE.ConeGeometry(0.14, 1.65 + (k % 3) * 0.35, 4);
      b.translate(Math.cos(ang) * 0.28, 0.82, Math.sin(ang) * 0.28);
      b.rotateZ((k % 2 ? 1 : -1) * 0.16);
      blades.push(b.toNonIndexed());
    }
    const reedGeo = mergeGeometries(blades, false);
    blades.forEach(g2 => g2.dispose());
    const reedMat = new THREE.MeshStandardMaterial({ color: '#2b5228', roughness: 0.85, metalness: 0.0 });
    trackColor(reedMat.color, '#2b5228', '#15281c');
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedSpots.length);
    const rm = new THREE.Matrix4(), rq = new THREE.Quaternion(), rs = new THREE.Vector3(), rp = new THREE.Vector3(), ry = new THREE.Vector3(0, 1, 0);
    reedSpots.forEach((r, i) => {
      rp.set(r.x, 0.16, r.z);
      rq.setFromAxisAngle(ry, r.rot);
      rs.set(r.s * 1.15, r.s, r.s * 1.15);
      rm.compose(rp, rq, rs);
      reedInst.setMatrixAt(i, rm);
    });
    reedInst.receiveShadow = true;
    group.add(reedInst);
  }
  if (boulderSpots.length > 0) {
    const stoneGeo = new THREE.DodecahedronGeometry(0.95, 1);
    stoneGeo.scale(1.35, 0.52, 1.05);
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#3b3e3a', roughness: 0.86, metalness: 0.04 });
    trackColor(stoneMat.color, '#3b3e3a', '#1b2028');
    const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, boulderSpots.length);
    const sm = new THREE.Matrix4(), sq = new THREE.Quaternion(), ss = new THREE.Vector3(), sp = new THREE.Vector3(), sy = new THREE.Vector3(0, 1, 0);
    boulderSpots.forEach((r, i) => {
      sp.set(r.x, 0.18, r.z);
      sq.setFromAxisAngle(sy, r.rot);
      ss.set(r.s, r.s * 0.85, r.s * 0.9);
      sm.compose(sp, sq, ss);
      stoneInst.setMatrixAt(i, sm);
    });
    stoneInst.castShadow = false;
    stoneInst.receiveShadow = true;
    group.add(stoneInst);
  }
}

// ---------------------------------------------------------------- buildings
const iconGroup = new THREE.Group();
function buildBuildings() {
  const geos = [];
  const wall = buildingSurface(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0, vertexColors: true }));
  const roofDay = new THREE.Color(DAY.roof);
  // modern Silicon Valley architectural warm limestone, weathered slate concrete & tinted glass-wall neutrals (ZERO bland cream boxes!)
  const TINTS = ['#9fa6ae', '#8d96a2', '#a6a098', '#828b96', '#96938c', '#7c8898', '#90949c'].map(c => new THREE.Color(c));
  const rnd = mulberry32(7);

  for (const b of bundle.buildings) {
    const k = b.k || '';
    if (k === 'hangar1' || k === 'hangar' || k === 'amphitheatre' || k === 'canopy') { buildIcon(b); continue; }
    if (b.p.length < 6) continue;
    let g;
    try {
      g = new THREE.ExtrudeGeometry(shapeFromFlat(b.p), { depth: b.h, bevelEnabled: false, curveSegments: 1 });
    } catch (e) { continue; }
    g.rotateX(-Math.PI / 2);
    const n = g.attributes.position.count;
    g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(n).fill(rnd()), 1));
    g.setAttribute('bh', new THREE.BufferAttribute(new Float32Array(n).fill(b.h), 1));
    // vertex colours carry the daytime tint: roofs soft white, walls a pastel picked per building
    const col = new Float32Array(n * 3);
    const nor = g.attributes.normal;
    const tint = TINTS[Math.floor(rnd() * TINTS.length)];
    for (let i = 0; i < n; i++) {
      const c = nor.getY(i) > 0.5 ? roofDay : tint;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach(g => g.dispose());
  const mesh = new THREE.Mesh(merged, wall);
  mesh.position.y = -0.06;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  group.add(iconGroup);
}

function buildIcon(b) {
  const box = fitBox(b.p);
  if (b.k === 'hangar1' || b.k === 'hangar') {
    // Hangar One: iconic 345 m long, 94 m wide, 61 m tall parabolic airship vault with external steel ribs,
    // 2-tier horizontal clerestory skylights, curved orange-peel clamshell blimp doors & ridge catwalk!
    // Hangars 2 and 3: historic WWII wooden blimp hangars with external timber-truss arches & clerestory strips.
    const silver = b.k === 'hangar1';
    const W = box.wid, H = b.h, L = box.len;
    const archY = (u) => H * Math.pow(Math.max(0, 1 - u * u), silver ? 0.62 : 0.52);
    const s = new THREE.Shape();
    const N = 48;
    for (let i = 0; i <= N; i++) {
      const u = -1 + 2 * i / N;
      const y = archY(u);
      if (i === 0) s.moveTo(u * W / 2, 0); else s.lineTo(u * W / 2, y);
    }
    s.lineTo(W / 2, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 1 });
    g.rotateY(Math.PI / 2); // extrude along +x (length)
    g.translate(-L / 2, 0, 0);
    // Weathered matte galvanized corrugated steel cladding (ZERO glossy mirror-blue plastic!)
    const mat = silver
      ? new THREE.MeshStandardMaterial({
          color: 0xaab0b6,
          roughness: 0.62,
          metalness: 0.36,
          normalMap: metalPBR.normalMap,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: metalPBR.roughnessMap,
          envMapIntensity: 0.62,
        })
      : new THREE.MeshStandardMaterial({ color: DAY.hangar, roughness: 0.88, metalness: 0.04, envMapIntensity: 0.65 });
    mat.customProgramCacheKey = () => (silver ? 'mv-hangar1-skin-v2' : 'mv-hangar23-skin-v2');
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = roadWetUniforms.uNight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHgPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHgPos = transformed;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec3 vHgPos;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Corrugated metal/timber panel bays + iconic twin horizontal clerestory skylight bands along the arched flanks!
          float baySeam = smoothstep(0.92, 0.99, fract((vHgPos.x + ${L * 0.5}) / 22.0));
          float horizSheet = 0.94 + 0.08 * sin(vHgPos.y * 2.2);
          float clere1 = step(14.0, vHgPos.y) * step(vHgPos.y, 19.5) * step(abs(vHgPos.x), ${L * 0.46});
          float clere2 = step(32.0, vHgPos.y) * step(vHgPos.y, 36.5) * step(abs(vHgPos.x), ${L * 0.44});
          float clere = clamp(clere1 + clere2, 0.0, 1.0);
          float mullions = step(0.84, fract(vHgPos.x / 4.0));
          diffuseColor.rgb *= horizSheet * (1.0 - 0.18 * baySeam);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.13, 0.20), clere * (1.0 - mullions * 0.5) * 0.85);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float clere1E = step(14.0, vHgPos.y) * step(vHgPos.y, 19.5) * step(abs(vHgPos.x), ${L * 0.46});
          float clere2E = step(32.0, vHgPos.y) * step(vHgPos.y, 36.5) * step(abs(vHgPos.x), ${L * 0.44});
          float paneE = clamp(clere1E + clere2E, 0.0, 1.0) * (1.0 - step(0.84, fract(vHgPos.x / 4.0)));
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * paneE * mix(0.18, 0.95, uNight);`);
    };
    trackColor(mat.color, silver ? '#aeb4ba' : DAY.hangar, silver ? NIGHT.hangar1 : NIGHT.hangar);
    const m = placeOnBox(new THREE.Mesh(g, mat), box);
    m.castShadow = m.receiveShadow = true;
    iconGroup.add(m);

    // Sculpted external parabolic structural steel / timber vault ribs wrapping the entire airship shell!
    const ribMat = new THREE.MeshStandardMaterial({
      color: silver ? 0x3b424c : 0x4e433a,
      roughness: silver ? 0.56 : 0.86,
      metalness: silver ? 0.52 : 0.08,
      envMapIntensity: 0.85,
    });
    const ribPts = [];
    for (let i = 0; i <= 32; i++) {
      const u = -1 + 2 * i / 32;
      ribPts.push(new THREE.Vector3(0, archY(u) + 0.55, u * (W * 0.5 + 0.55)));
    }
    const ribCurve = new THREE.CatmullRomCurve3(ribPts);
    const ribGeo = new THREE.TubeGeometry(ribCurve, 32, silver ? 0.85 : 0.72, 6, false);
    const ribCount = silver ? 15 : 11;
    for (let r = 0; r < ribCount; r++) {
      const rx = -L * 0.48 + (r / (ribCount - 1)) * (L * 0.96);
      const rib = new THREE.Mesh(ribGeo, ribMat);
      rib.position.x = rx;
      rib.castShadow = true;
      m.add(rib);
    }

    // Iconic curved clamshell "orange-peel" blimp hangar doors & recessed illuminated portal arches at both ends!
    const doorMat = new THREE.MeshStandardMaterial({
      color: silver ? 0x49525f : 0x4b423a,
      roughness: silver ? 0.40 : 0.84,
      metalness: silver ? 0.70 : 0.10,
      envMapIntensity: 1.4,
    });
    const innerPortalMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      roughness: 0.88,
      metalness: 0.25,
      emissive: new THREE.Color(0x3a4a64),
      emissiveIntensity: 0.04,
    });
    trackNumber(innerPortalMat, 'emissiveIntensity', 0.04, 0.32);
    const portalShape = new THREE.Shape();
    for (let i = 0; i <= 24; i++) {
      const u = -1 + 2 * i / 24;
      const y = archY(u) * 0.88;
      if (i === 0) portalShape.moveTo(u * W * 0.44, 0); else portalShape.lineTo(u * W * 0.44, y);
    }
    portalShape.lineTo(W * 0.44, 0); portalShape.closePath();
    const portalGeo = new THREE.ExtrudeGeometry(portalShape, { depth: 3.6, bevelEnabled: false });
    portalGeo.rotateY(Math.PI / 2);
    portalGeo.translate(-1.8, 0, 0);

    // Solid weathered concrete hangar floor slab extending cleanly through & out both doorway aprons (ZERO bare grass inside doors!)
    if (silver) {
      const floorSlabMat = new THREE.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.86, metalness: 0.06, envMapIntensity: 0.45 });
      trackColor(floorSlabMat.color, '#666b72', '#262b38');
      const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(L + 36, 0.36, W * 0.96), floorSlabMat);
      floorSlab.position.set(0, 0.14, 0);
      floorSlab.receiveShadow = true;
      m.add(floorSlab);
    }

    const doorGeo = new THREE.SphereGeometry(W * 0.47, 20, 14, -Math.PI * 0.48, Math.PI * 0.96, 0, Math.PI * 0.5);
    doorGeo.scale(0.32, (H * 0.96) / (W * 0.47), 1.0);
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.65, metalness: 0.60 });
    for (const sgn of [-1, 1]) {
      const portal = new THREE.Mesh(portalGeo, innerPortalMat);
      portal.position.set(sgn * (L / 2 - 4.5), 0, 0);
      m.add(portal);
      if (silver) {
        // Interior dark steel hangar-bay framing trusses & horizontal wind-girts right inside the curved blimp mouth!
        for (const hFrac of [0.22, 0.44, 0.66]) {
          const halfSpan = W * 0.43 * Math.sqrt(Math.max(0.08, 1 - Math.pow(hFrac, 1.5)));
          const girt = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, halfSpan * 2), trussMat);
          girt.position.set(sgn * (L / 2 - 1.2), H * hFrac, 0);
          m.add(girt);
        }
        for (const colFrac of [-0.24, 0, 0.24]) {
          const colH = archY(colFrac * 2) * 0.86;
          const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, colH, 1.2), trussMat);
          post.position.set(sgn * (L / 2 - 1.2), colH * 0.5, colFrac * W);
          m.add(post);
        }
        // Twin curved clamshell blimp door leaves framing the deep shadowed parabolic hangar mouth!
        for (const side of [-1, 1]) {
          const leaf = new THREE.Mesh(doorGeo, doorMat);
          leaf.position.set(sgn * (L / 2 + 1.0), 0, side * W * 0.02);
          leaf.rotation.y = (sgn > 0 ? 0 : Math.PI) + side * 0.22;
          leaf.castShadow = true;
          m.add(leaf);
        }
      }
    }
    // Roof crest steel catwalk spine & aviation red obstruction warning lights along Hangar One's 61m apex!
    if (silver) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(L * 0.94, 1.4, 5.2), ribMat);
      crest.position.set(0, H + 0.5, 0);
      m.add(crest);
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b2c });
      for (const bx of [-L * 0.42, 0, L * 0.42]) {
        const bcn = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 8), beaconMat);
        bcn.position.set(bx, H + 2.4, 0);
        m.add(bcn);
      }
    }
    return;
  }
  if (b.k === 'amphitheatre') {
    // Shoreline Amphitheatre: iconic ribbed twin-mast white tensile membrane with cable stays & warm lit concert bowl
    const a = box.len / 2, c = box.wid / 2, H = b.h;
    const nr = 32, nt = 96;
    const pos = [], idx = [];
    const peak = (u, v, px) => Math.exp(-((u - px) * (u - px) + v * v) / 0.075);
    for (let i = 0; i <= nr; i++) {
      const r = i / nr;
      for (let j = 0; j <= nt; j++) {
        const th = 2 * Math.PI * j / nt;
        const u = r * Math.cos(th), v = r * Math.sin(th);
        const edge = Math.pow(Math.max(0, 1 - r * r), 0.45);
        // Sculpted radial scalloped tension ribs across the iconic white canvas canopy
        const rib = 0.65 * Math.abs(Math.sin(th * 12.0)) * r * (1.0 - r * 0.45);
        const h = 5.5 + (H - 5.5) * Math.max(peak(u, v, -0.42), peak(u, v, 0.42)) * (0.35 + 0.65 * edge) + 4.0 * edge + rib;
        pos.push(u * a, h, v * c);
      }
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < nt; j++) {
      const q = i * (nt + 1) + j;
      idx.push(q, q + nt + 1, q + 1, q + 1, q + nt + 1, q + nt + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({
      color: DAY.tent,
      roughness: 0.48,
      metalness: 0.05,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffdfa8),
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0xffa94a),
      emissiveIntensity: 0.16,
    });
    trackColor(mat.color, DAY.tent, NIGHT.tent);
    trackNumber(mat, 'emissiveIntensity', 0.16, 0.52);
    const m = placeOnBox(new THREE.Mesh(g, mat), box);
    m.castShadow = m.receiveShadow = true;
    iconGroup.add(m);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 0.34, metalness: 0.78, envMapIntensity: 1.8 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x5c6472, roughness: 0.45, metalness: 0.85 });
    for (const px of [-0.42, 0.42]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.88, H + 11, 14), mastMat);
      mast.position.set(px * a, (H + 11) / 2, 0);
      mast.castShadow = true;
      m.add(mast);
      // Tension guy-wire stays anchoring each twin spire to the rim
      for (const ang of [0.3, 1.9, 3.5, 5.1]) {
        const anchor = new THREE.Vector3(px * a + Math.cos(ang) * a * 0.48, 5.0, Math.sin(ang) * c * 0.82);
        const top = new THREE.Vector3(px * a, H + 9.5, 0);
        const dir = anchor.clone().sub(top);
        const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, dir.length(), 6), cableMat);
        stay.position.copy(top).add(anchor).multiplyScalar(0.5);
        stay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        m.add(stay);
      }
    }
    // Sculpted bronze-ribbed acoustic stage shell + stepped cornice & curved wing walls (zero bare grey box!)
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0x3b404c,
      roughness: 0.42,
      metalness: 0.62,
      normalMap: metalPBR.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      envMapIntensity: 1.55,
    });
    const stageTrimMat = new THREE.MeshStandardMaterial({ color: 0x8e7c66, roughness: 0.36, metalness: 0.72 });
    const stage = new THREE.Mesh(new THREE.BoxGeometry(a * 0.84, 12.2, 18), stageMat);
    stage.position.set(0, 6.1, -c - 9); stage.castShadow = stage.receiveShadow = true; m.add(stage);
    const stageCap = new THREE.Mesh(new THREE.BoxGeometry(a * 0.88, 1.4, 19.6), stageTrimMat);
    stageCap.position.set(0, 12.6, -c - 9); m.add(stageCap);
    for (let rb = -3; rb <= 3; rb++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.4, 19.2), stageTrimMat);
      rib.position.set(rb * (a * 0.12), 6.2, -c - 9);
      m.add(rib);
    }
    const stageGlow = new THREE.Mesh(
      new THREE.BoxGeometry(a * 0.74, 4.4, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xffb35c })
    );
    stageGlow.position.set(0, 4.2, -c + 0.8);
    m.add(stageGlow);
    return;
  }
  if (b.k === 'canopy') {
    // Google Bay View: Bjarke Ingels / Heatherwick architectural low-iron reflective glass pavilion +
    // seamless cantilevered titanium perimeter fascia + OBB-aligned undulating dragonscale solar canopy (ZERO eaves sawtooth!)
    const base = new THREE.ExtrudeGeometry(shapeFromFlat(b.p), { depth: 9.75, bevelEnabled: false, curveSegments: 1 });
    base.rotateX(-Math.PI / 2);
    const glass = new THREE.MeshStandardMaterial({
      color: DAY.glass,
      roughness: 0.10,
      metalness: 0.48,
      normalMap: metalPBR.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      envMapIntensity: 2.35,
    });
    glass.customProgramCacheKey = () => 'mv-bayview-pavilion-glass-v3';
    glass.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = roadWetUniforms.uNight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBvWPos;\nvarying float vBvUp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBvUp = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uNight;
          varying vec3 vBvWPos;
          varying float vBvUp;
          float bvHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float isRoof = smoothstep(0.45, 0.75, abs(vBvUp));
          // Dark architectural titanium-slate skylight deck under the dragonscale vaults
          float deckGrid = 0.86 + 0.14 * step(0.12, fract(vBvWPos.x / 6.0)) * step(0.12, fract(vBvWPos.z / 6.0));
          vec3 roofCol = vec3(0.055, 0.072, 0.105) * deckGrid;
          // Sleek BIG + Heatherwick low-iron architectural curtain wall: deep sky-reflecting steel-blue glass + slender mullions!
          float wallCoord = (vBvWPos.x + vBvWPos.z) / 3.8;
          float mullion = smoothstep(0.91, 0.96, fract(wallCoord));
          float slab = smoothstep(0.86, 0.92, fract(vBvWPos.y / 4.6));
          float topFrieze = smoothstep(8.7, 9.5, vBvWPos.y);
          float basePlinth = 1.0 - smoothstep(0.0, 0.85, vBvWPos.y);
          // Subtle vertical reflection gradient inside glass (cool sky zenith top -> deeper foliage reflection bottom)
          float glassGrad = clamp(vBvWPos.y / 9.6, 0.0, 1.0);
          vec3 glassCol = mix(vec3(0.05, 0.10, 0.16), vec3(0.14, 0.23, 0.34), glassGrad);
          vec3 mullionCol = vec3(0.12, 0.14, 0.18);
          vec3 glassWall = mix(glassCol, mullionCol, clamp(mullion * 0.88 + slab * 0.92 + topFrieze * 0.95 + basePlinth * 0.9, 0.0, 1.0));
          diffuseColor.rgb = mix(glassWall, roofCol, isRoof);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float isRoofR = smoothstep(0.45, 0.75, abs(vBvUp));
          float mR = smoothstep(0.91, 0.96, fract((vBvWPos.x + vBvWPos.z) / 3.8)) + smoothstep(0.86, 0.92, fract(vBvWPos.y / 4.6));
          roughnessFactor = mix(mix(0.09, 0.44, clamp(mR, 0.0, 1.0)), 0.78, isRoofR);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          float isRoofM = smoothstep(0.45, 0.75, abs(vBvUp));
          metalnessFactor = mix(metalnessFactor, 0.12, isRoofM);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Tasteful subtle recessed warm timber-ceiling office depth in select bays (ZERO flat glowing yellow wallpaper!)
          float isWall = 1.0 - smoothstep(0.45, 0.75, abs(vBvUp));
          float mullionE = smoothstep(0.91, 0.96, fract((vBvWPos.x + vBvWPos.z) / 3.8));
          float slabE = smoothstep(0.86, 0.92, fract(vBvWPos.y / 4.6));
          float topMask = 1.0 - smoothstep(8.6, 9.4, vBvWPos.y);
          float bayId = floor((vBvWPos.x + vBvWPos.z) / 11.4);
          float floorId = floor(vBvWPos.y / 4.6);
          float occ = 0.25 + 0.75 * step(0.46, bvHash(vec2(bayId, floorId * 7.3)));
          float ceilingDepth = smoothstep(0.15, 0.85, fract(vBvWPos.y / 4.6));
          float pane = (1.0 - clamp(mullionE + slabE, 0.0, 1.0)) * isWall * smoothstep(0.8, 1.8, vBvWPos.y) * topMask;
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * pane * occ * (0.45 + 0.55 * ceilingDepth) * mix(0.10, 0.72, uNight);`);
    };
    trackColor(glass.color, DAY.glass, NIGHT.glass);
    const bm = new THREE.Mesh(base, glass);
    bm.position.y = -0.06;
    bm.castShadow = bm.receiveShadow = true;
    iconGroup.add(bm);

    // Continuous cantilevered anodized-titanium perimeter eave fascia beam cleanly sealing the canopy-to-facade junction (ZERO gaps!)
    const pts = [];
    for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i] / 10, b.p[i + 1] / 10]);
    const polyCx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const polyCy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const expandPoly = (arr, margin) => arr.map(([px, py]) => {
      const dx = px - polyCx, dy = py - polyCy;
      const d = Math.hypot(dx, dy) || 1;
      return [px + (dx / d) * margin, py + (dy / d) * margin];
    });
    const eavePts = expandPoly(pts, 1.55);
    const eaveShape = new THREE.Shape();
    eavePts.forEach(([ex, ey], idx) => { if (idx === 0) eaveShape.moveTo(ex, ey); else eaveShape.lineTo(ex, ey); });
    eaveShape.closePath();
    const fasciaGeo = new THREE.ExtrudeGeometry(eaveShape, { depth: 0.78, bevelEnabled: false, curveSegments: 1 });
    fasciaGeo.rotateX(-Math.PI / 2);
    const fasciaMat = new THREE.MeshStandardMaterial({
      color: 0x3b4452,
      roughness: 0.34,
      metalness: 0.74,
      envMapIntensity: 1.75,
    });
    trackColor(fasciaMat.color, '#475262', '#1c2331');
    const fasciaMesh = new THREE.Mesh(fasciaGeo, fasciaMat);
    fasciaMesh.position.y = 9.52;
    fasciaMesh.castShadow = fasciaMesh.receiveShadow = true;
    iconGroup.add(fasciaMesh);

    // Continuous Sweeping Bjarke Ingels / Heatherwick Undulating Dragonscale Solar Canopy
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: DAY.canopy,
      roughness: 0.28,
      metalness: 0.74,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
      normalMap: metalPBR.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: metalPBR.roughnessMap,
      side: THREE.DoubleSide,
      envMapIntensity: 2.0,
    });
    canopyMat.customProgramCacheKey = () => 'mv-bayview-dragonscale-v4';
    canopyMat.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = roadWetUniforms.uNight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDsWPos;\nvarying float vDsRidge;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vDsWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vDsRidge = clamp((transformed.y - 10.15) / 7.6, 0.0, 1.0);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec3 vDsWPos;\nvarying float vDsRidge;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Overlapping 45-degree tilted silver-titanium photovoltaic dragonscale shingles!
          vec2 dRot = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vDsWPos.xz;
          vec2 scUv = fract(dRot / 3.4);
          float scaleBevel = smoothstep(0.0, 0.14, scUv.x) * smoothstep(0.0, 0.14, scUv.y);
          float scaleTilt = 0.82 + 0.30 * scUv.y;
          float seamRib = smoothstep(0.93, 0.99, fract(vDsWPos.x / 38.0)) + smoothstep(0.93, 0.99, fract(vDsWPos.z / 38.0));
          vec3 titaniumScale = mix(vec3(0.22, 0.28, 0.37), vec3(0.48, 0.54, 0.62), scaleTilt * scaleBevel);
          titaniumScale = mix(titaniumScale, vec3(0.14, 0.18, 0.24), clamp(seamRib, 0.0, 1.0) * 0.28);
          diffuseColor.rgb = titaniumScale * mix(0.88, 1.16, vDsRidge);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Recessed glowing clerestory skylight bands curving gracefully along the valley ridges!
          float clerestory = smoothstep(0.26, 0.04, vDsRidge) * smoothstep(0.01, 0.06, vDsRidge);
          float mullionS = 1.0 - step(0.84, fract((vDsWPos.x + vDsWPos.z) / 2.8));
          totalEmissiveRadiance += vec3(1.0, 0.74, 0.38) * clerestory * mullionS * mix(0.26, 1.15, uNight);`);
    };
    trackColor(canopyMat.color, DAY.canopy, NIGHT.canopy);

    // Build OBB-aligned catenary tent-vault mesh snapped smoothly onto the expanded eave polygon (ZERO diagonal stair-step sawtooth!)
    const insideEave = (x, y) => {
      let c = false;
      for (let i = 0, j = eavePts.length - 1; i < eavePts.length; j = i++) {
        const [xi, yi] = eavePts[i], [xj, yj] = eavePts[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const nearestOnEave = (x, y) => {
      let bestD = Infinity, bestX = x, bestY = y;
      for (let i = 0, j = eavePts.length - 1; i < eavePts.length; j = i++) {
        const [ax, ay] = eavePts[j], [bx, by] = eavePts[i];
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
        const px = ax + t * dx, py = ay + t * dy;
        const d = Math.hypot(x - px, y - py);
        if (d < bestD) { bestD = d; bestX = px; bestY = py; }
      }
      return { d: bestD, x: bestX, y: bestY };
    };

    const ca = Math.cos(box.ang), sa = Math.sin(box.ang);
    const pad = 2.0;
    const uMin = box.u0 - box.len / 2 - pad, uMax = box.u0 + box.len / 2 + pad;
    const vMin = box.v0 - box.wid / 2 - pad, vMax = box.v0 + box.wid / 2 + pad;
    const step = 3.0;
    const cols = Math.max(4, Math.ceil((uMax - uMin) / step));
    const rows = Math.max(4, Math.ceil((vMax - vMin) / step));
    const cPos = [], cIdx = [];
    const gridIdx = new Int32Array((cols + 1) * (rows + 1)).fill(-1);

    const bayWaveH = (x, y, edgeD) => {
      // Smoothly seat outer canopy rim right onto the top of the continuous cantilevered titanium fascia beam (y = 10.22m)!
      const edgeEnv = Math.min(1.0, Math.pow(Math.max(0, edgeD) / 14.0, 0.85));
      const bayX = Math.abs(Math.sin(x * Math.PI / 42.0));
      const bayY = Math.abs(Math.sin(y * Math.PI / 40.0 + 0.45));
      const sail = Math.pow(bayX * bayY, 0.58) * 6.8 + 1.05 * Math.pow(Math.max(bayX, bayY), 1.4);
      return 10.22 + sail * edgeEnv;
    };

    for (let r = 0; r <= rows; r++) {
      const lv = vMin + (r / rows) * (vMax - vMin);
      for (let c = 0; c <= cols; c++) {
        const lu = uMin + (c / cols) * (uMax - uMin);
        let wx = box.cx + lu * ca - lv * sa;
        let wy = box.cy + lu * sa + lv * ca;
        const isIn = insideEave(wx, wy);
        const near = nearestOnEave(wx, wy);
        if (!isIn && near.d > step * 1.15) continue;
        // Project boundary vertices right onto the crisp straight eave fascia perimeter (ZERO jagged sawtooth overhangs!)
        let edgeD = near.d;
        if (!isIn) {
          wx = near.x;
          wy = near.y;
          edgeD = 0.0;
        }
        gridIdx[r * (cols + 1) + c] = cPos.length / 3;
        cPos.push(wx, bayWaveH(wx, wy, edgeD), -wy);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = gridIdx[r * (cols + 1) + c];
        const b1 = gridIdx[r * (cols + 1) + c + 1];
        const d = gridIdx[(r + 1) * (cols + 1) + c];
        const e = gridIdx[(r + 1) * (cols + 1) + c + 1];
        if (a >= 0 && b1 >= 0 && d >= 0 && e >= 0) {
          cIdx.push(a, d, b1, b1, d, e);
        }
      }
    }
    if (cIdx.length > 0) {
      const canopyGeo = new THREE.BufferGeometry();
      canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
      canopyGeo.setIndex(cIdx);
      canopyGeo.computeVertexNormals();
      const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
      canopyMesh.castShadow = canopyMesh.receiveShadow = true;
      iconGroup.add(canopyMesh);
    }
    return;
  }
}

// ---------------------------------------------------------------- trees
// Seven species, each an instanced crown + trunk. Placement comes from an occupancy raster
// (buildings, roads, water block trees) and a "near buildings" mask that marks back yards.
const SPECIES = {
  oak:         { crown: 'round', r: 3.6, h: 6.8, trunkH: 3.0, trunkR: 0.40, colors: ['#527e46', '#46703d', '#5d894d', '#4c7542'] },
  liquidambar: { crown: 'round', r: 2.7, h: 7.4, trunkH: 3.6, trunkR: 0.30, colors: ['#a66b3c', '#b58044', '#8f5238', '#ba8d48', '#986939'] },
  redwood:     { crown: 'cone',  r: 2.7, h: 17,  trunkH: 2.6, trunkR: 0.55, colors: ['#305338', '#385d3f', '#2b4b34'] },
  cypress:     { crown: 'cone',  r: 0.95, h: 9,  trunkH: 1.0, trunkR: 0.22, colors: ['#35573a', '#2e4e34'] },
  eucalyptus:  { crown: 'tall',  r: 3.3, h: 11,  trunkH: 6.0, trunkR: 0.42, colors: ['#6c8267', '#778d72', '#60785d'] },
  palm:        { crown: 'palm',  r: 2.8, h: 2.0, trunkH: 9.5, trunkR: 0.30, colors: ['#4a7a42', '#55844a', '#42703b'] },
  small:       { crown: 'round', r: 1.9, h: 3.6, trunkH: 1.7, trunkR: 0.18, colors: ['#6f9259', '#7d9e64', '#c9a6b1', '#d1b3be', '#76975e'] },
};
const NIGHT_TREE = new THREE.Color(0.30, 0.36, 0.46); // crowns settle to a moonlit blue-green
const treeMeshes = [];

function crownGeometry(sp) {
  let g;
  const detail = 1;
  if (sp.crown === 'cone') {
    // a softly bulging conifer: lathe of a curved profile, smooth-shaded
    const prof = [];
    for (let i = 0; i <= 7; i++) { const t = i / 7; prof.push(new THREE.Vector2(sp.r * Math.pow(1 - t, 0.75) * (1 + 0.12 * Math.sin(t * 9)), sp.h * t)); }
    prof.push(new THREE.Vector2(0, sp.h));
    g = new THREE.LatheGeometry(prof, 8);
    g.translate(0, sp.trunkH, 0);
  } else if (sp.crown === 'palm') {
    // Graceful arching segmented palm fronds (fallback for far-edge suburban palms beyond hero Blender palms)
    const parts = [];
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + (i % 2) * 0.14;
      const frond = new THREE.PlaneGeometry(0.95, sp.r * 1.9, 1, 3);
      const pos = frond.attributes.position;
      for (let vi = 0; vi < pos.count; vi++) {
        const px = pos.getX(vi);
        const py = pos.getY(vi) + sp.r * 0.95; // 0..len
        const u = py / (sp.r * 1.9);
        const taper = Math.sin(Math.min(1, u) * Math.PI * 0.92);
        const droop = -u * u * 1.25 + u * 0.55;
        pos.setXYZ(vi, px * taper, droop, py);
      }
      frond.computeVertexNormals();
      frond.rotateX(-0.18 + (i % 2) * 0.16);
      frond.rotateY(ang);
      parts.push(frond.toNonIndexed());
    }
    g = mergeGeometries(parts, false);
    g.translate(0, sp.trunkH + 0.2, 0);
  } else {
    // a puffy crown: one main sphere and three lobes, merged
    const parts = [];
    const main = new THREE.IcosahedronGeometry(sp.r, detail);
    main.scale(1, sp.h / (2 * sp.r), 1);
    parts.push(main);
    const lobes = sp.crown === 'tall' ? [[0.35, 0.25, 0.3], [-0.4, -0.05, -0.25], [0.1, -0.3, 0.45]] : [[0.5, 0.15, 0.2], [-0.45, 0.05, -0.35], [0.05, -0.2, 0.55]];
    for (const [lx, ly, lz] of lobes) {
      const lobe = new THREE.IcosahedronGeometry(sp.r * 0.62, 0);
      lobe.scale(1, sp.h / (2 * sp.r) * 0.9, 1);
      lobe.translate(lx * sp.r, ly * sp.h, lz * sp.r);
      parts.push(lobe);
    }
    g = mergeGeometries(parts, false);
    // random bumps, keyed to position so shared edges stay sealed
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      const hsh = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
      const k = 1 + ((hsh - Math.floor(hsh)) - 0.5) * 0.16;
      pos.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    g.computeVertexNormals();
    g.translate(0, sp.trunkH + sp.h / 2 - 0.2, 0);
  }
  return g;
}

function pickSpecies(mix, rnd) {
  let r = rnd(), acc = 0;
  for (const [name, w] of mix) { acc += w; if (r < acc) return name; }
  return mix[mix.length - 1][0];
}

async function buildTrees() {
  const px = 3;
  const W = Math.ceil((bounds[2] - bounds[0]) / px), H = Math.ceil((bounds[3] - bounds[1]) / px);
  const X = x => (x - bounds[0]) / px, Y = y => (bounds[3] - y) / px;
  const makeCanvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const pathPoly = (cx, p) => { cx.beginPath(); for (let i = 0; i < p.length; i += 2) { const x = X(p[i] / 10), y = Y(p[i + 1] / 10); i ? cx.lineTo(x, y) : cx.moveTo(x, y); } cx.closePath(); };
  const pathLine = (cx, p) => { cx.beginPath(); for (let i = 0; i < p.length; i += 2) { const x = X(p[i] / 10), y = Y(p[i + 1] / 10); i ? cx.lineTo(x, y) : cx.moveTo(x, y); } };

  // occupancy: white = free land
  const occ = makeCanvas(); const oc = occ.getContext('2d');
  oc.fillStyle = '#fff'; oc.fillRect(0, 0, W, H);
  oc.fillStyle = '#000'; oc.strokeStyle = '#000'; oc.lineCap = 'round'; oc.lineJoin = 'round';
  for (const b of bundle.buildings) {
    pathPoly(oc, b.p);
    oc.fill();
    if (b.k === 'hangar1' || b.k === 'hangar') {
      // Wide safety apron buffer around Hangar One & Hangars 2/3 so ZERO trees grow inside airfield tarmac!
      oc.lineWidth = 64 / px;
      oc.stroke();
    }
  }
  for (const w of bundle.water) { pathPoly(oc, w.p); oc.fill(); }
  for (const w of bundle.wetland) { pathPoly(oc, w.p); oc.fill(); }
  for (const a of bundle.aero.aprons) {
    pathPoly(oc, a.p);
    oc.fill();
    oc.lineWidth = 54 / px;
    oc.stroke();
  }
  const RW = { mw: 32, mwl: 18, tr: 24, trl: 14, pr: 22, prl: 14, se: 18, sel: 12, te: 15, tel: 11, re: 12, pe: 7, cy: 10 };
  for (const r of bundle.roads) { oc.lineWidth = Math.max(1, (RW[r.c] || 8) / px); pathLine(oc, r.p); oc.stroke(); }
  // the bike route (ramps, footways and lot aisles the map does not draw) stays clear of trees
  if (routeData) for (const v of Object.values(routeData.variants)) {
    oc.lineWidth = 13 / px; oc.beginPath();
    for (let i = 0; i < v.points.length; i += 2) { const x = X(v.points[i]), y = Y(v.points[i + 1]); i ? oc.lineTo(x, y) : oc.moveTo(x, y); }
    oc.stroke();
  }
  for (const r of bundle.rail) { oc.lineWidth = 10 / px; pathLine(oc, r.p); oc.stroke(); }
  for (const r of bundle.aero.runways) { oc.lineWidth = 90 / px; pathLine(oc, r.p); oc.stroke(); }
  for (const r of bundle.aero.taxiways) { oc.lineWidth = 36 / px; pathLine(oc, r.p); oc.stroke(); }
  const occImg = oc.getImageData(0, 0, W, H).data;
  // yards: land within ~22 m of a building
  const near = makeCanvas(); const nc = near.getContext('2d');
  nc.fillStyle = '#000'; nc.fillRect(0, 0, W, H);
  nc.strokeStyle = '#fff'; nc.fillStyle = '#fff'; nc.lineJoin = 'round'; nc.lineWidth = 44 / px;
  for (const b of bundle.buildings) { pathPoly(nc, b.p); nc.stroke(); }
  const nearImg = nc.getImageData(0, 0, W, H).data;
  const sample = (img, x, y) => {
    const i = Math.floor(X(x)), j = Math.floor(Y(y));
    if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) return false;
    return img[(j * W + i) * 4] > 128;
  };
  const free = (x, y) => sample(occImg, x, y) && sample(occImg, x + px, y) && sample(occImg, x, y - px);
  const inYard = (x, y) => sample(nearImg, x, y);
  occupancy.free = free;
  await nextFrame();

  const rnd = mulberry32(1337);
  const budget = DENSE ? 52000 : 17000;
  const spots = []; // {x, y, sp, s, rot, c, prio}
  const HERO_ANCHORS = [
    toLocal(-122.0808, 37.4268), // Shoreline Amphitheatre (hero opening waterfront!)
    toLocal(-122.0905, 37.4332), // Shoreline Lake (hero opening mirror water!)
    toLocal(-122.0655, 37.4214), // Bay View dragonscale canopies
    toLocal(-122.0841, 37.4221), // Googleplex
    toLocal(-122.0819, 37.3895), // Downtown Castro
    toLocal(-122.0540, 37.4130), // Hangar One
    toLocal(-122.0957, 37.4028), // Rengstorff Park
    toLocal(-122.0670, 37.3722), // Cuesta Park
  ];
  const rideAnchors = [];
  if (routeData) {
    for (const v of Object.values(routeData.variants)) {
      for (let i = 0; i < v.points.length; i += 12) {
        rideAnchors.push({ x: v.points[i], y: v.points[i + 1] });
      }
    }
  }
  const heroBonus = (x, y) => {
    let best = 0;
    for (let i = 0; i < HERO_ANCHORS.length; i++) {
      const a = HERO_ANCHORS[i];
      const d = Math.hypot(x - a.x, y - a.y);
      const rad = i < 4 ? 820 : 580;
      if (d < rad) best = Math.max(best, (1 - d / rad) * (i === 0 ? 11.0 : 8.5));
    }
    for (let i = 0; i < rideAnchors.length; i++) {
      const a = rideAnchors[i];
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < 110) best = Math.max(best, 7.2 - d * 0.04);
    }
    return best;
  };
  const put = (x, y, sp, basePrio = 0) => {
    // Wide natural scale diversity (young saplings 0.62x -> mature heritage oaks & redwoods 1.58x — ZERO uniform lollipops!)
    spots.push({ x, y, sp, s: 0.62 + Math.pow(rnd(), 1.15) * 0.96, rot: rnd() * 6.283, c: rnd(), prio: basePrio + heroBonus(x, y) });
  };

  // streets: species depend on the kind of street
  const BLVD = [['palm', 0.28], ['oak', 0.38], ['liquidambar', 0.18], ['small', 0.16]];
  const STREET = [['oak', 0.40], ['liquidambar', 0.24], ['small', 0.18], ['redwood', 0.08], ['cypress', 0.05], ['palm', 0.05]];
  const TRAIL = [['oak', 0.45], ['eucalyptus', 0.25], ['redwood', 0.15], ['small', 0.15]];
  const STREET_CFG = { pr: [11.5, 22, BLVD], se: [9.5, 20, BLVD], te: [9.5, 19, STREET], re: [7.5, 17, STREET], pe: [4.5, 16, [['small', 0.5], ['oak', 0.5]]], cy: [6.5, 14, TRAIL] };
  for (const r of bundle.roads) {
    const cfg = STREET_CFG[r.c]; if (!cfg) continue;
    const [off, gapBase, mix] = cfg; const gap = DENSE ? gapBase : gapBase * 1.5;
    const stPrio = (r.c === 'pr' || r.c === 'se' || r.c === 'cy') ? 2.6 : (r.c === 'pe' ? 2.2 : 1.0);
    const pts = []; for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i] / 10, r.p[i + 1] / 10]);
    let carry = rnd() * gap;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 1) continue;
      const nx = -dy / len, ny = dx / len;
      for (let d = carry; d < len; d += gap) {
        const t = d / len, x = x0 + dx * t, y = y0 + dy * t;
        for (const sgn of [-1, 1]) {
          if (rnd() > 0.66) continue;
          const tx = x + nx * off * sgn + (rnd() - 0.5) * 2, ty = y + ny * off * sgn + (rnd() - 0.5) * 2;
          if (free(tx, ty)) put(tx, ty, pickSpecies(mix, rnd), stPrio);
        }
      }
      carry = ((carry - len) % gap + gap) % gap;
    }
  }
  // Add organic clustered live-oak & Monterey cypress groves around Bay View parklands, Shorebird corridor & Downtown Castro St!
  const bvCenter = toLocal(-122.0655, 37.4214);
  for (let g = 0; g < (DENSE ? 54 : 22); g++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 115 + rnd() * 580;
    const gx = bvCenter.x + Math.cos(ang) * rad;
    const gy = bvCenter.y + Math.sin(ang) * rad;
    const clusterSp = rnd() < 0.38 ? 'cypress' : (rnd() < 0.14 ? 'palm' : 'oak');
    const nInGrove = 6 + Math.floor(rnd() * 8);
    for (let k = 0; k < nInGrove; k++) {
      const ca = rnd() * Math.PI * 2;
      const cr = rnd() * 28;
      const tx = gx + Math.cos(ca) * cr, ty = gy + Math.sin(ca) * cr;
      if (free(tx, ty)) put(tx, ty, rnd() < 0.72 ? clusterSp : 'oak', 12.5);
    }
  }
  // Lush pedestrian street trees lining Downtown Mountain View (Castro Street, Pioneer Park & Villa St avenues)
  const castroStart = toLocal(-122.0830, 37.3868), castroEnd = toLocal(-122.0784, 37.3948);
  for (let i = 0; i <= 42; i++) {
    const t = i / 42;
    const cx = castroStart.x + (castroEnd.x - castroStart.x) * t;
    const cy = castroStart.y + (castroEnd.y - castroStart.y) * t;
    for (const sgn of [-1, 1]) {
      const tx = cx + sgn * (9.5 + rnd() * 3.5), ty = cy + (rnd() - 0.5) * 4.0;
      if (free(tx, ty)) put(tx, ty, rnd() < 0.25 ? 'liquidambar' : 'oak', 12.0);
    }
  }
  const dtCenter = toLocal(-122.0815, 37.3905);
  for (let g = 0; g < (DENSE ? 22 : 10); g++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 40 + rnd() * 340;
    const gx = dtCenter.x + Math.cos(ang) * rad, gy = dtCenter.y + Math.sin(ang) * rad;
    const nIn = 4 + Math.floor(rnd() * 5);
    for (let k = 0; k < nIn; k++) {
      const tx = gx + (rnd() - 0.5) * 32, ty = gy + (rnd() - 0.5) * 32;
      if (free(tx, ty)) put(tx, ty, rnd() < 0.24 ? 'cypress' : (rnd() < 0.16 ? 'liquidambar' : 'oak'), 11.8);
    }
  }
  const streetCount = spots.length;

  // parks: organic multi-species woodland copses separated by open California coastal meadow clearings (ZERO uniform grid scatter!)
  const PARK = [['oak', 0.36], ['redwood', 0.24], ['cypress', 0.18], ['eucalyptus', 0.12], ['liquidambar', 0.10]];
  for (const park of bundle.parks) {
    const pts = []; for (let i = 0; i < park.p.length; i += 2) pts.push([park.p[i] / 10, park.p[i + 1] / 10]);
    const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
    const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
    const area = (maxX - minX) * (maxY - minY);
    const step = (area > 1.2e6 ? 26 : 15) * (DENSE ? 1 : 1.5);
    for (let y = minY; y < maxY; y += step) for (let x = minX; x < maxX; x += step) {
      // Smooth spatial grove-cluster density field creates natural copses & open sunny meadow clearings!
      const groveField = 0.5 + 0.5 * Math.sin(x * 0.017 + Math.cos(y * 0.013) * 1.8) * Math.cos(y * 0.015 - Math.sin(x * 0.011) * 1.4);
      const keep = area > 1.2e6 ? (groveField > 0.52 ? 0.82 : 0.12) : (groveField > 0.42 ? 0.86 : 0.28);
      const jx = x + (rnd() - 0.5) * step * 1.15, jy = y + (rnd() - 0.5) * step * 1.15;
      if (rnd() > keep || !pointInPoly(jx, jy, pts) || !free(jx, jy)) continue;
      put(jx, jy, pickSpecies(PARK, rnd), 2.1 + groveField * 1.5);
    }
  }

  // creeks: riparian corridors
  const CREEK = [['oak', 0.45], ['eucalyptus', 0.30], ['redwood', 0.15], ['small', 0.10]];
  for (const st of bundle.streams) {
    const pts = []; for (let i = 0; i < st.p.length; i += 2) pts.push([st.p[i] / 10, st.p[i + 1] / 10]);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 1) continue;
      const nx = -dy / len, ny = dx / len;
      for (let d = rnd() * 10; d < len; d += DENSE ? 11 : 18) {
        const t = d / len, x = x0 + dx * t, y = y0 + dy * t;
        for (const sgn of [-1, 1]) {
          if (rnd() > 0.7) continue;
          const off = 4 + rnd() * 7;
          const tx = x + nx * off * sgn, ty = y + ny * off * sgn;
          if (free(tx, ty)) put(tx, ty, pickSpecies(CREEK, rnd), 2.4);
        }
      }
    }
  }

  // yards: the leafy residential canopy between the houses
  const YARD = [['oak', 0.34], ['small', 0.24], ['liquidambar', 0.14], ['redwood', 0.10], ['palm', 0.07], ['cypress', 0.06], ['eucalyptus', 0.05]];
  const yardStep = DENSE ? 15 : 24, yardKeep = DENSE ? 0.42 : 0.3;
  const remaining = budget - spots.length;
  const yardCandidates = [];
  for (let y = bounds[1]; y < bounds[3]; y += yardStep) for (let x = bounds[0]; x < bounds[2]; x += yardStep) {
    if (rnd() > yardKeep) continue;
    const jx = x + (rnd() - 0.5) * yardStep, jy = y + (rnd() - 0.5) * yardStep;
    if (!inYard(jx, jy) || !free(jx, jy)) continue;
    yardCandidates.push(jx, jy);
  }
  const yardN = Math.min(remaining, yardCandidates.length / 2);
  for (let i = 0; i < yardN; i++) put(yardCandidates[i * 2], yardCandidates[i * 2 + 1], pickSpecies(YARD, rnd), 0.2);
  await nextFrame();

  // Helper: 2x2 sprite-sheet UV remapper for courtyard_tree.glb foliage cards (flipY = false)
  function remapFoliageCardUVs(geometry, cols, rows, seed = 919) {
    const posAttr = geometry.attributes.position;
    const uvAttr = geometry.attributes.uv;
    if (!posAttr || !uvAttr) return;
    const vertCount = posAttr.count;
    const idx = geometry.index ? geometry.index.array : null;
    const triCount = Math.floor((idx ? idx.length : vertCount) / 3);
    const parent = new Int32Array(vertCount);
    for (let i = 0; i < vertCount; i++) parent[i] = i;
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const unite = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx[t * 3] : t * 3;
      const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
      const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
      unite(i0, i1); unite(i1, i2);
    }
    const rngUv = mulberry32(seed);
    const compCell = new Map();
    const totalCells = cols * rows;
    const newUv = new Float32Array(vertCount * 2);
    const srcUv = uvAttr.array;
    for (let i = 0; i < vertCount; i++) {
      const root = find(i);
      let cell = compCell.get(root);
      if (cell === undefined) { cell = Math.floor(rngUv() * totalCells); compCell.set(root, cell); }
      const c = cell % cols, r = Math.floor(cell / cols);
      const u = Math.min(0.985, Math.max(0.015, srcUv[i * 2]));
      const v = Math.min(0.985, Math.max(0.015, 1.0 - srcUv[i * 2 + 1]));
      newUv[i * 2] = (c + u) / cols;
      newUv[i * 2 + 1] = (r + v) / rows;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
  }

  // Helper: 6 curved 2x2 RGBA cutout crown fan cards for la_palm_tree.glb
  function buildPalmCrownFanGeo() {
    const geos = [];
    const crownCenter = new THREE.Vector3(1.06, 13.78, 0.18);
    const numCards = 6;
    for (let i = 0; i < numCards; i++) {
      const ang = (i / numCards) * Math.PI * 2 + 0.35;
      const col = i % 2, row = Math.floor(i / 2) % 2;
      const u0 = col * 0.5 + 0.015, u1 = (col + 1) * 0.5 - 0.015;
      const v0 = row * 0.5 + 0.015, v1 = (row + 1) * 0.5 - 0.015;
      const card = new THREE.PlaneGeometry(2.45, 2.45, 2, 2);
      const posA = card.attributes.position;
      for (let vi = 0; vi < posA.count; vi++) {
        const pxA = posA.getX(vi), pyA = posA.getY(vi);
        posA.setZ(vi, -(pxA * pxA + pyA * pyA) * 0.12);
      }
      card.computeVertexNormals();
      const uvA = card.attributes.uv;
      for (let vi = 0; vi < uvA.count; vi++) {
        uvA.setXY(vi, u0 + uvA.getX(vi) * (u1 - u0), v0 + (1.0 - uvA.getY(vi)) * (v1 - v0));
      }
      const mC = new THREE.Matrix4();
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.68 - (i % 2) * 0.24);
      const radial = new THREE.Vector3(Math.sin(ang) * 1.35, -0.05 + (i % 2) * 0.42, Math.cos(ang) * 1.35);
      mC.compose(crownCenter.clone().add(radial), qYaw.multiply(qPitch), new THREE.Vector3(1, 1, 1));
      card.applyMatrix4(mC);
      geos.push(card.toNonIndexed());
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return merged;
  }

  // Load verified Blender 4.5 sculpted tree models (courtyard_tree.glb + la_palm_tree.glb + mv_coastal_cypress.glb!)
  const windUniform = { value: 0 };
  const gltfLoader = new GLTFLoader();
  let courtyardParts = null;
  let palmParts = null;
  let cypressParts = null;
  try {
    const [ctGltf, palmGltf, cypGltf] = await Promise.all([
      loadGLBQueued(gltfLoader, './assets/temple-v2/models/courtyard_tree.glb'),
      loadGLBQueued(gltfLoader, './assets/night-drive-v2/models/la_palm_tree.glb'),
      loadGLBQueued(gltfLoader, './assets/craft-v3/mv_coastal_cypress.glb'),
    ]);
    const ct = {};
    ctGltf.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const mn = (obj.material?.name || '').toLowerCase();
      const geo = obj.geometry.clone();
      if (mn === 'foliage_tree_cards') {
        remapFoliageCardUVs(geo, 2, 2, 919);
        ct.foliage = geo;
      } else if (mn === 'tree_bark') {
        ct.bark = geo;
      }
    });
    if (ct.bark && ct.foliage) courtyardParts = ct;

    const pm = {};
    palmGltf.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const mn = (obj.material?.name || '').toLowerCase();
      if (mn === 'palm_trunk') pm.trunk = obj.geometry.clone();
      else if (mn === 'palm_skirt') pm.skirt = obj.geometry.clone();
      else if (mn === 'palm_fronds') pm.fronds = obj.geometry.clone();
    });
    if (pm.trunk && pm.fronds) {
      pm.fanCards = buildPalmCrownFanGeo();
      palmParts = pm;
    }

    const cy = [];
    cypGltf.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const mn = (obj.material?.name || '').toLowerCase();
      cy.push({
        geo: obj.geometry.clone(),
        mat: obj.material ? obj.material.clone() : new THREE.MeshStandardMaterial({ color: 0x3b6334, roughness: 0.72 }),
        isFoliage: mn.includes('foliage') || mn.includes('leaf') || mn.includes('canopy'),
      });
    });
    if (cy.length > 0) cypressParts = cy;
  } catch (err) {
    console.warn('Blender tree GLB fallback:', err);
  }

  // Partition hero Silicon Valley trees (Blender GLB instanced) vs distant suburban fill
  const heroPalmSpots = [];
  const heroBroadleafSpots = [];
  const heroCypressSpots = [];
  const bySpecies = {};

  if (palmParts || courtyardParts || cypressParts) {
    const palmCandidates = [];
    const broadleafCandidates = [];
    const cypressCandidates = [];
    const BROADLEAF_SET = new Set(['oak', 'liquidambar', 'eucalyptus', 'small']);
    const CONIFER_SET = new Set(['cypress', 'redwood', 'pine', 'conifer']);
    for (const sp of spots) {
      if (palmParts && sp.sp === 'palm') palmCandidates.push(sp);
      else if (cypressParts && CONIFER_SET.has(sp.sp)) cypressCandidates.push(sp);
      else if (courtyardParts && BROADLEAF_SET.has(sp.sp)) broadleafCandidates.push(sp);
      else (bySpecies[sp.sp] ||= []).push(sp);
    }
    // Spatial Hero-vs-Horizon LOD Budget (60 FPS Metal WebGL2):
    // Concentrated sculpted Blender 4.5 hero trees around Bay View, Shoreline, Googleplex, Castro St & Bike Trail,
    // seamlessly transitioning to lightweight smooth-shaded instanced canopies across outer neighborhoods!
    const maxHeroPalms = DENSE ? 140 : 65;
    const maxHeroBroad = DENSE ? 155 : 65;
    const maxHeroCypress = DENSE ? 210 : 95;
    const maxDistBroad = DENSE ? 5200 : 2200;
    const maxDistCypress = DENSE ? 1500 : 650;
    const maxDistPalms = DENSE ? 420 : 180;

    const pushDistStrided = (arr, startIdx, maxKeep) => {
      const avail = arr.length - startIdx;
      if (avail <= 0) return;
      const step = Math.max(1, avail / maxKeep);
      for (let f = 0; f < avail && (f / step) < maxKeep; f += step) {
        const item = arr[startIdx + Math.floor(f)];
        (bySpecies[item.sp] ||= []).push(item);
      }
    };

    palmCandidates.sort((a, b) => b.prio - a.prio);
    const nHeroPalms = Math.min(palmCandidates.length, maxHeroPalms);
    for (let i = 0; i < nHeroPalms; i++) heroPalmSpots.push(palmCandidates[i]);
    pushDistStrided(palmCandidates, nHeroPalms, maxDistPalms);

    cypressCandidates.sort((a, b) => b.prio - a.prio);
    const nHeroCypress = Math.min(cypressCandidates.length, maxHeroCypress);
    for (let i = 0; i < nHeroCypress; i++) heroCypressSpots.push(cypressCandidates[i]);
    pushDistStrided(cypressCandidates, nHeroCypress, maxDistCypress);

    broadleafCandidates.sort((a, b) => b.prio - a.prio);
    const nHeroBroad = Math.min(broadleafCandidates.length, maxHeroBroad);
    for (let i = 0; i < nHeroBroad; i++) heroBroadleafSpots.push(broadleafCandidates[i]);
    pushDistStrided(broadleafCandidates, nHeroBroad, maxDistBroad);
  } else {
    for (const sp of spots) (bySpecies[sp.sp] ||= []).push(sp);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  // 1. Instanced Blender 4.5 Courtyard Broadleaf Trees (2x2 RGBA cutout foliage + sculpted oak bark)
  if (courtyardParts && heroBroadleafSpots.length > 0) {
    const barkAlbedo = loadPbrMap('./assets/temple-v2/tex/carved_oak_dark.webp', { srgb: true, flipY: false });
    const barkNormal = loadPbrMap('./assets/temple-v2/tex/carved_oak_dark-n.webp', { srgb: false, flipY: false });
    const barkRough = loadPbrMap('./assets/temple-v2/tex/carved_oak_dark-r.webp', { srgb: false, flipY: false });
    const leafAlbedo = loadPbrMap('./assets/temple-v2/tex/courtyard_tree_foliage.webp', { srgb: true, flipY: false, wrap: THREE.ClampToEdgeWrapping });
    const leafNormal = loadPbrMap('./assets/temple-v2/tex/courtyard_tree_foliage-n.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });
    const leafRough = loadPbrMap('./assets/temple-v2/tex/courtyard_tree_foliage-r.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });

    const ctBarkMat = new THREE.MeshStandardMaterial({
      map: barkAlbedo,
      normalMap: barkNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: barkRough,
      color: 0x8b7762,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    trackColor(ctBarkMat.color, '#8b7762', '#2b2d36');

    const ctLeafMat = new THREE.MeshStandardMaterial({
      map: leafAlbedo,
      normalMap: leafNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: leafRough,
      color: 0x4c9458, // cool-balanced coastal emerald neutralizing warm olive texture into deep California live-oak green!
      roughness: 0.78,
      metalness: 0.0,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
      envMapIntensity: 0.32,
    });
    ctLeafMat.customProgramCacheKey = () => 'mv-blender-courtyard-leaf-v3';
    ctLeafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = windUniform;
      shader.uniforms.uSunDir = roadWetUniforms.uSunDir;
      shader.uniforms.uNight = roadWetUniforms.uNight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying vec3 vLeafWPos;\nvarying float vLeafLocalY;\nvarying float vLeafRad;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = instanceMatrix[3].xyz;
          float sway = sin(uWind * 1.15 + ip.x * 0.031 + ip.z * 0.027) * 0.16 + sin(uWind * 2.4 + ip.z * 0.06) * 0.06;
          float lift = clamp((transformed.y - 2.2) / 6.0, 0.0, 1.0);
          vLeafLocalY = clamp((transformed.y - 1.8) / 5.4, 0.0, 1.0);
          vLeafRad = clamp(length(transformed.xz) / 3.4, 0.0, 1.0);
          transformed.x += sway * lift;
          transformed.z += sway * 0.55 * lift;`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vLeafWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform float uNight;\nvarying vec3 vLeafWPos;\nvarying float vLeafLocalY;\nvarying float vLeafRad;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Rich bottom-up canopy AO & inner-crown core self-shadowing (lush deep emerald, ZERO crushed black or yellow wash!)
          float canopyAO = mix(0.48, 1.08, smoothstep(0.05, 0.90, vLeafLocalY) * (0.55 + 0.45 * vLeafRad));
          vec3 coolPineShadow = vec3(0.09, 0.22, 0.14);
          diffuseColor.rgb = mix(coolPineShadow, diffuseColor.rgb * canopyAO, smoothstep(0.0, 0.55, canopyAO));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Delicate sun-grazing translucency strictly on UPPER outer leaf tips (NEVER floods whole crown yellow!)
          vec3 lv = normalize(cameraPosition - vLeafWPos);
          float backLit = pow(clamp(dot(lv, -normalize(uSunDir)), 0.0, 1.0), 4.0);
          float golden = smoothstep(0.46, 0.05, uSunDir.y) * (1.0 - uNight);
          float tipMask = smoothstep(0.64, 0.98, vLeafLocalY) * smoothstep(0.40, 0.94, vLeafRad);
          totalEmissiveRadiance += vec3(0.42, 0.46, 0.18) * backLit * tipMask * (0.03 + 0.08 * golden) * (1.0 - uNight);`);
    };

    const ctBarkMesh = new THREE.InstancedMesh(courtyardParts.bark, ctBarkMat, heroBroadleafSpots.length);
    const ctLeafMesh = new THREE.InstancedMesh(courtyardParts.foliage, ctLeafMat, heroBroadleafSpots.length);
    const ctDayCols = new Float32Array(heroBroadleafSpots.length * 3);
    const BLENDER_TINTS = {
      oak: ['#285e31', '#20502a', '#326a38', '#1c4624'],
      liquidambar: ['#6b3e24', '#7a4828', '#5c341f', '#804e2a'],
      eucalyptus: ['#306448', '#27563d', '#3a7052'],
      small: ['#306234', '#694652', '#29562e', '#386a3a'],
    };
    const BLENDER_SCALE = { oak: 1.34, liquidambar: 1.18, eucalyptus: 1.48, small: 0.84 };
    const tmp = new THREE.Color();

    heroBroadleafSpots.forEach((t, i) => {
      const spScale = BLENDER_SCALE[t.sp] || 1.05;
      const wobble = 0.88 + t.c * 0.26;
      pos.set(t.x, 0, -t.y);
      sc.set(t.s * spScale * wobble, t.s * spScale, t.s * spScale * (1.12 - t.c * 0.24));
      q.setFromAxisAngle(up, t.rot);
      m.compose(pos, q, sc);
      ctBarkMesh.setMatrixAt(i, m);
      ctLeafMesh.setMatrixAt(i, m);
      const pal = BLENDER_TINTS[t.sp] || BLENDER_TINTS.oak;
      tmp.set(pal[Math.floor(t.c * pal.length) % pal.length]);
      tmp.offsetHSL(0, 0, (t.s - 1.0) * 0.05);
      ctLeafMesh.setColorAt(i, tmp);
      ctDayCols[i * 3] = tmp.r; ctDayCols[i * 3 + 1] = tmp.g; ctDayCols[i * 3 + 2] = tmp.b;
    });
    // Ground AO is already baked into the 4096px terrain texture — never cast shadow maps from massive instanced forests!
    ctBarkMesh.castShadow = false;
    ctBarkMesh.receiveShadow = true;
    ctLeafMesh.castShadow = false;
    ctLeafMesh.receiveShadow = true;
    group.add(ctBarkMesh, ctLeafMesh);
    treeMeshes.push({ crown: ctLeafMesh, trunk: ctBarkMesh, dayCols: ctDayCols });
  }

  // 1B. Instanced Blender 4.5 California Monterey Cypress & Coast Redwoods (mv_coastal_cypress.glb — ZERO cone primitives!)
  if (cypressParts && heroCypressSpots.length > 0) {
    const cCount = heroCypressSpots.length;
    const cMeshes = cypressParts.map((part, pIdx) => {
      const cMat = part.mat;
      cMat.side = part.isFoliage ? THREE.DoubleSide : THREE.FrontSide;
      if (part.isFoliage) {
        cMat.roughness = 0.68;
        cMat.metalness = 0.0;
        cMat.envMapIntensity = 0.55;
        cMat.customProgramCacheKey = () => `mv-blender-cypress-leaf-v2-${pIdx}`;
        cMat.onBeforeCompile = (shader) => {
          shader.uniforms.uWind = windUniform;
          shader.uniforms.uSunDir = roadWetUniforms.uSunDir;
          shader.uniforms.uNight = roadWetUniforms.uNight;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying vec3 vCypWPos;\nvarying float vCypLocalY;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              vec3 ip = instanceMatrix[3].xyz;
              float sway = sin(uWind * 1.05 + ip.x * 0.025 + ip.z * 0.029) * 0.18;
              float lift = clamp(transformed.y / 9.0, 0.0, 1.0);
              vCypLocalY = clamp((transformed.y - 1.4) / 7.5, 0.0, 1.0);
              transformed.x += sway * lift;
              transformed.z += sway * 0.5 * lift;`)
            .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
              vCypWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform float uNight;\nvarying vec3 vCypWPos;\nvarying float vCypLocalY;')
            .replace('#include <color_fragment>', `#include <color_fragment>
              float cypAO = mix(0.36, 1.05, smoothstep(0.05, 0.90, vCypLocalY));
              diffuseColor.rgb *= cypAO;`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              vec3 lv = normalize(cameraPosition - vCypWPos);
              float backLit = pow(clamp(dot(lv, -normalize(uSunDir)), 0.0, 1.0), 4.0);
              float golden = smoothstep(0.46, 0.05, uSunDir.y) * (1.0 - uNight);
              totalEmissiveRadiance += vec3(0.48, 0.46, 0.16) * backLit * smoothstep(0.65, 1.0, vCypLocalY) * (0.04 + 0.09 * golden) * (1.0 - uNight);`);
        };
      } else {
        trackColor(cMat.color, '#725c48', '#22242d');
      }
      const inst = new THREE.InstancedMesh(part.geo, cMat, cCount);
      inst.castShadow = false;
      inst.receiveShadow = true;
      return { inst, isFoliage: part.isFoliage };
    });

    const cDayCols = new Float32Array(cCount * 3);
    const CYPRESS_TINTS = ['#224d28', '#1a3f22', '#2c5830', '#16381d', '#244c2b'];
    const tmpC = new THREE.Color();

    heroCypressSpots.forEach((t, i) => {
      const hScale = (t.sp === 'redwood' ? 1.55 : t.sp === 'pine' ? 1.12 : 1.02) * t.s;
      const wScale = (t.sp === 'redwood' ? 0.92 : 0.86) * t.s * (0.88 + t.c * 0.24);
      pos.set(t.x, 0, -t.y);
      sc.set(wScale, hScale, wScale);
      q.setFromAxisAngle(up, t.rot);
      m.compose(pos, q, sc);
      tmpC.set(CYPRESS_TINTS[Math.floor(t.c * CYPRESS_TINTS.length) % CYPRESS_TINTS.length]);
      tmpC.offsetHSL(0, 0, (t.s - 1.0) * 0.04);
      cDayCols[i * 3] = tmpC.r; cDayCols[i * 3 + 1] = tmpC.g; cDayCols[i * 3 + 2] = tmpC.b;
      for (const cm of cMeshes) {
        cm.inst.setMatrixAt(i, m);
        if (cm.isFoliage) cm.inst.setColorAt(i, tmpC);
      }
    });

    for (const cm of cMeshes) {
      cm.inst.instanceMatrix.needsUpdate = true;
      if (cm.inst.instanceColor) cm.inst.instanceColor.needsUpdate = true;
      group.add(cm.inst);
      if (cm.isFoliage) {
        treeMeshes.push({ crown: cm.inst, trunk: null, dayCols: cDayCols });
      }
    }
  }

  // 2. Instanced Blender 4.5 California Street Palms (la_palm_tree.glb + 2x2 RGBA palm_frond_atlas.webp)
  if (palmParts && heroPalmSpots.length > 0) {
    const sandNorm = loadPbrMap('./assets/night-drive-v2/tex/desert_sandstone-n.webp', { srgb: false, flipY: false });
    const sandRough = loadPbrMap('./assets/night-drive-v2/tex/desert_sandstone-r.webp', { srgb: false, flipY: false });
    const palmAtlas = loadPbrMap('./assets/night-drive-v2/tex/palm_frond_atlas.webp', { srgb: true, flipY: false, wrap: THREE.ClampToEdgeWrapping });
    const palmAtlasN = loadPbrMap('./assets/night-drive-v2/tex/palm_frond_atlas-n.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });
    const palmAtlasR = loadPbrMap('./assets/night-drive-v2/tex/palm_frond_atlas-r.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping });

    const applyPalmWind = (mat, key) => {
      mat.customProgramCacheKey = () => key;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWind = windUniform;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWind;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec3 ip = instanceMatrix[3].xyz;
            float sway = sin(uWind * 1.15 + ip.x * 0.031 + ip.z * 0.027) * 0.28 + sin(uWind * 2.2 + ip.z * 0.05) * 0.10;
            float lift = clamp((transformed.y - 3.5) / 11.5, 0.0, 1.0);
            transformed.x += sway * lift * lift;
            transformed.z += sway * 0.55 * lift * lift;`);
      };
      return mat;
    };

    const palmTrunkMat = applyPalmWind(new THREE.MeshStandardMaterial({
      color: 0x7b6550,
      normalMap: sandNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: sandRough,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.35,
    }), 'mv-palm-trunk');
    trackColor(palmTrunkMat.color, '#7b6550', '#2a2b34');

    const palmSkirtMat = applyPalmWind(new THREE.MeshStandardMaterial({
      color: 0x86653e,
      normalMap: sandNorm,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.25,
    }), 'mv-palm-skirt');
    trackColor(palmSkirtMat.color, '#86653e', '#2c2930');

    const palmFrondsMat = applyPalmWind(new THREE.MeshStandardMaterial({
      color: 0x4d823b,
      emissive: new THREE.Color(0x182e12),
      emissiveIntensity: 0.25,
      roughness: 0.58,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.52,
    }), 'mv-palm-fronds');
    trackColor(palmFrondsMat.color, '#4d823b', '#203628');
    trackNumber(palmFrondsMat, 'emissiveIntensity', 0.25, 0.04);

    const palmFanMat = applyPalmWind(new THREE.MeshStandardMaterial({
      map: palmAtlas,
      normalMap: palmAtlasN,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: palmAtlasR,
      color: 0xd8e8c0,
      emissive: new THREE.Color(0x1b3014),
      emissiveIntensity: 0.24,
      roughness: 0.62,
      metalness: 0.0,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      envMapIntensity: 0.48,
    }), 'mv-palm-fans');
    trackColor(palmFanMat.color, '#d8e8c0', '#3d524c');
    trackNumber(palmFanMat, 'emissiveIntensity', 0.24, 0.04);

    const pCount = heroPalmSpots.length;
    const pTrunk = new THREE.InstancedMesh(palmParts.trunk, palmTrunkMat, pCount);
    const pSkirt = palmParts.skirt ? new THREE.InstancedMesh(palmParts.skirt, palmSkirtMat, pCount) : null;
    const pFronds = new THREE.InstancedMesh(palmParts.fronds, palmFrondsMat, pCount);
    const pFans = new THREE.InstancedMesh(palmParts.fanCards, palmFanMat, pCount);

    heroPalmSpots.forEach((t, i) => {
      const ps = t.s * 0.86;
      pos.set(t.x, 0, -t.y);
      sc.set(ps, ps * (0.92 + t.c * 0.22), ps);
      q.setFromAxisAngle(up, t.rot);
      m.compose(pos, q, sc);
      pTrunk.setMatrixAt(i, m);
      if (pSkirt) pSkirt.setMatrixAt(i, m);
      pFronds.setMatrixAt(i, m);
      pFans.setMatrixAt(i, m);
    });
    pTrunk.castShadow = false; pTrunk.receiveShadow = true;
    pFronds.castShadow = false; pFronds.receiveShadow = true;
    pFans.castShadow = false; pFans.receiveShadow = true;
    group.add(pTrunk, pFronds, pFans);
    if (pSkirt) group.add(pSkirt);
  }

  // 3. Remaining distant suburban & coastal conifer canopy (instanced, seamless LOD match)
  for (const [name, list] of Object.entries(bySpecies)) {
    const sp = SPECIES[name];
    const crownGeo = crownGeometry(sp);
    const trunkGeo = new THREE.CylinderGeometry(sp.trunkR * 0.75, sp.trunkR, sp.trunkH + 0.4, 6);
    trunkGeo.translate(0, (sp.trunkH + 0.4) / 2, 0);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      envMapIntensity: 0.42,
      flatShading: false,
      side: sp.crown === 'palm' ? THREE.DoubleSide : THREE.FrontSide,
    });
    const crownY = sp.trunkH + sp.h / 2, crownBottom = sp.trunkH, crownTop = sp.trunkH + sp.h;
    crownMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = windUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind; varying float vCrownT;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          // soften: pull normals toward a sphere around the crown so facets read as one round mass
          ${sp.crown === 'palm' ? '' : `objectNormal = normalize(mix(objectNormal, normalize(position - vec3(0.0, ${crownY.toFixed(2)}, 0.0)), 0.8));`}
          vCrownT = clamp((position.y - ${crownBottom.toFixed(2)}) / ${(crownTop - crownBottom).toFixed(2)}, 0.0, 1.0);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = instanceMatrix[3].xyz;
          float sway = sin(uWind * 1.1 + ip.x * 0.031 + ip.z * 0.027) * 0.22 + sin(uWind * 2.3 + ip.z * 0.05) * 0.08;
          float lift = max(0.0, transformed.y - ${(sp.trunkH * 0.6).toFixed(2)}) / ${(sp.trunkH + sp.h).toFixed(2)};
          transformed.x += sway * lift * ${sp.crown === 'palm' ? '1.6' : '1.0'};
          transformed.z += sway * 0.5 * lift;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCrownT;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          // lighter crown top, shaded underside
          diffuseColor.rgb *= mix(0.70, 1.10, smoothstep(0.0, 1.0, vCrownT));`);
    };
    const trunkMat = new THREE.MeshStandardMaterial({ color: name === 'eucalyptus' ? 0xbfb2a0 : (name === 'palm' ? 0x9c8a70 : 0x7d6850), roughness: 1 });
    trackColor(trunkMat.color, trunkMat.color.getHexString() ? '#' + trunkMat.color.getHexString() : DAY.trunk, NIGHT.trunk);
    const crown = new THREE.InstancedMesh(crownGeo, crownMat, list.length);
    const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const dayCols = new Float32Array(list.length * 3);
    const palette = sp.colors.map(c => new THREE.Color(c));
    const tmp = new THREE.Color();
    list.forEach((t, i) => {
      pos.set(t.x, 0, -t.y);
      const wobble = 0.85 + t.c * 0.3;
      sc.set(t.s * wobble, t.s, t.s * (1.15 - t.c * 0.3));
      q.setFromAxisAngle(up, t.rot);
      m.compose(pos, q, sc);
      crown.setMatrixAt(i, m); trunk.setMatrixAt(i, m);
      tmp.copy(palette[Math.floor(t.c * palette.length) % palette.length]);
      tmp.offsetHSL(0, 0, (t.s - 1.0) * 0.08);
      crown.setColorAt(i, tmp);
      dayCols[i * 3] = tmp.r; dayCols[i * 3 + 1] = tmp.g; dayCols[i * 3 + 2] = tmp.b;
    });
    crown.castShadow = false; crown.receiveShadow = true;
    trunk.castShadow = false; trunk.receiveShadow = false;
    group.add(crown, trunk);
    treeMeshes.push({ crown, trunk, dayCols });
  }
  lerps.push({
    kind: 'fn', apply: (t) => {
      const tmp = new THREE.Color();
      const kr = 1 - t + t * NIGHT_TREE.r, kg = 1 - t + t * NIGHT_TREE.g, kb = 1 - t + t * NIGHT_TREE.b;
      for (const tm of treeMeshes) {
        const d = tm.dayCols, n = tm.crown.count;
        for (let i = 0; i < n; i++) {
          tmp.setRGB(d[i * 3] * kr, d[i * 3 + 1] * kg, d[i * 3 + 2] * kb);
          tm.crown.setColorAt(i, tmp);
        }
        tm.crown.instanceColor.needsUpdate = true;
      }
    }
  });
  trees.wind = windUniform;
  trees.count = spots.length;
  trees.streetCount = streetCount;

  // ground greening: a soft green wash under every canopy so leafy neighbourhoods read from above
  paintGround(spots);
}

function paintGround(spots) {
  const size = DENSE ? 4096 : 2048;
  const margin = 300;
  const gx0 = bounds[0] - margin, gy0 = bounds[1] - margin, gx1 = bounds[2] + margin, gy1 = bounds[3] + margin;
  const gw = gx1 - gx0, gh = gy1 - gy0;
  const c = document.createElement('canvas'); c.width = size; c.height = Math.round(size * gh / gw);
  const x = c.getContext('2d');
  x.fillStyle = DAY.land; x.fillRect(0, 0, c.width, c.height);
  const sx = c.width / gw, sy = c.height / gh;

  // 1. Urban commercial plazas, paved Castro St blocks, concrete sidewalks & parking lots around buildings (ZERO bare blurry green blocks!)
  x.lineJoin = 'round';
  for (let bi = 0; bi < bundle.buildings.length; bi++) {
    const b = bundle.buildings[bi];
    if (!b.p || b.p.length < 6) continue;
    const isCampus = b.h >= 6.8 || b.k === 'google' || b.k === 'canopy' || b.k === 'chm';
    x.beginPath();
    for (let i = 0; i < b.p.length; i += 2) {
      const px = (b.p[i] / 10 - gx0) * sx, py = (gy1 - b.p[i + 1] / 10) * sy;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath();
    x.strokeStyle = isCampus ? 'rgba(84, 88, 94, 0.86)' : 'rgba(66, 70, 74, 0.56)';
    x.lineWidth = (isCampus ? 56 : 22) * sx;
    x.stroke();
    x.fillStyle = isCampus ? 'rgba(68, 72, 78, 0.90)' : 'rgba(56, 62, 66, 0.62)';
    x.fill();
  }

  // 2. Lush deep coastal-emerald canopy bed + grounded dark contact-shadow AO directly under every tree!
  const sp = document.createElement('canvas'); sp.width = sp.height = 64;
  const sx2 = sp.getContext('2d');
  const grd = sx2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(12, 38, 22, 0.56)');
  grd.addColorStop(0.28, 'rgba(20, 64, 34, 0.36)');
  grd.addColorStop(0.62, 'rgba(28, 76, 40, 0.16)');
  grd.addColorStop(1, 'rgba(28, 76, 40, 0)');
  sx2.fillStyle = grd; sx2.fillRect(0, 0, 64, 64);
  const R = 32; // metres
  for (const t of spots) {
    const px = (t.x - gx0) * sx, py = (gy1 - t.y) * sy;
    const r = R * (0.72 + t.s * 0.42);
    x.drawImage(sp, px - r * sx, py - r * sy, 2 * r * sx, 2 * r * sy);
  }
  // 3. Fine organic turf & concrete micro-grain
  const grain = document.createElement('canvas'); grain.width = grain.height = 256;
  const gx = grain.getContext('2d'); const gi = gx.createImageData(256, 256);
  for (let i = 0; i < gi.data.length; i += 4) { const v = 114 + Math.random() * 44; gi.data[i] = v; gi.data[i + 1] = v + 6; gi.data[i + 2] = v - 4; gi.data[i + 3] = 24; }
  gx.putImageData(gi, 0, 0);
  x.fillStyle = x.createPattern(grain, 'repeat'); x.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = applyMeadowTerrainShader(
    new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.96, envMapIntensity: 0.24 }),
    { strength: 0.62, goldenGrass: 0.06, tag: 'cityground' }
  );
  const day = new THREE.Color(DAY.land), night = new THREE.Color(NIGHT.land);
  const mult = new THREE.Color(night.r / day.r, night.g / day.g, night.b / day.b);
  trackColor(mat.color, '#ffffff', '#' + mult.getHexString());
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((gx0 + gx1) / 2, 0.0, -(gy0 + gy1) / 2);
  mesh.receiveShadow = true;
  group.add(mesh);
}

function pointInPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- street lights (warm amber optical bokeh)
function lampSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,248,224,1)');
  g.addColorStop(0.14, 'rgba(255,216,144,0.88)');
  g.addColorStop(0.36, 'rgba(255,162,64,0.28)');
  g.addColorStop(0.68, 'rgba(255,138,44,0.06)');
  g.addColorStop(1, 'rgba(255,130,36,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildLamps() {
  // every street gets lamps on alternating sides; arterials are brighter and more frequent
  const spots = [], sizes = [];
  const CLASSES = { mw: [19, 40, 1.35], mwl: [12, 50, 1.1], tr: [14, 42, 1.3], trl: [9, 50, 1.0], pr: [13, 42, 1.25], prl: [8, 50, 1.0],
                    se: [11, 44, 1.15], sel: [7, 50, 1.0], te: [9.5, 46, 1.05], tel: [7, 50, 1.0], re: [7.5, 52, 0.9], pe: [4.5, 60, 0.7] };
  const rnd = mulberry32(99);
  for (const r of bundle.roads) {
    const cfg = CLASSES[r.c]; if (!cfg) continue;
    const [off, gap, size] = cfg;
    const pts = []; for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i] / 10, r.p[i + 1] / 10]);
    let d = 8 + rnd() * gap * 0.6, k = Math.floor(rnd() * 2);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 0.5) continue;
      const nx = -dy / len, ny = dx / len;
      for (; d < len; d += gap, k++) {
        const t = d / len, sgn = (k % 2) ? 1 : -1;
        const mx = x0 + dx * t + nx * off * sgn, my = y0 + dy * t + ny * off * sgn;
        if (!occupancy.free(mx, my)) continue;   // would stand on the other carriageway
        spots.push(mx, 7.5, -my);
        sizes.push(size * (0.9 + rnd() * 0.2));
      }
      d -= len;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  const mat = new THREE.PointsMaterial({ map: lampSprite(), color: 0xffc46c, size: 5.4, sizeAttenuation: true, transparent: true, opacity: DAY.lamp, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSize;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;')
      .replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, 11.5);\n#include <logdepthbuf_vertex>');
  };
  trackNumber(mat, 'opacity', DAY.lamp, NIGHT.lamp);
  const mesh = new THREE.Points(geo, mat);
  mesh.userData.skipWireframe = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  lamps.mesh = mesh;
  lamps.count = sizes.length;

  // physical posts under the arterial lamps: pole, arm and head, visible by day
  const poleGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.08, 0.11, 7.2, 6).translate(0, 3.6, 0).toNonIndexed(),
    new THREE.BoxGeometry(1.6, 0.08, 0.08).translate(0.8, 7.2, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.5, 0.14, 0.22).translate(1.55, 7.2, 0).toNonIndexed(),
  ], false);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x8e9299, roughness: 0.7, metalness: 0.3 });
  const posts = [];
  for (const r of bundle.roads) {
    if (!['mw', 'tr', 'pr', 'se', 'te'].includes(r.c)) continue;
    const [off, gap] = CLASSES[r.c];
    const pts = []; for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i] / 10, r.p[i + 1] / 10]);
    let d = 8 + rnd() * gap * 0.6, k = Math.floor(rnd() * 2);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 0.5) continue;
      const nx = -dy / len, ny = dx / len;
      for (; d < len; d += gap, k++) {
        const t = d / len, sgn = (k % 2) ? 1 : -1;
        const mx = x0 + dx * t + nx * (off + 0.3) * sgn, my = y0 + dy * t + ny * (off + 0.3) * sgn;
        if (!occupancy.free(mx, my)) continue;
        posts.push(mx, -my, Math.atan2(-nx * sgn, -ny * sgn));
      }
      d -= len;
    }
  }
  const postCount = Math.min(DENSE ? 7000 : 2500, posts.length / 3);
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, postCount);
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), py = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  for (let i = 0; i < postCount; i++) {
    pv.set(posts[i * 3], 0, posts[i * 3 + 1]);
    // arm points toward the road
    pq.setFromAxisAngle(py, posts[i * 3 + 2] + Math.PI / 2);
    pm.compose(pv, pq, one); poles.setMatrixAt(i, pm);
  }
  poles.castShadow = false;
  group.add(poles);

  // dashed centre lines on arterials
  const dashGeo = new THREE.BoxGeometry(2.6, 0.03, 0.14);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 1 });
  trackColor(dashMat.color, '#f3efe2', '#7d7f8a');
  const dashes = [];
  const ROAD_Y = { te: 0.14 + 4 * 0.045 + 0.02, se: 0.14 + 6 * 0.045 + 0.02, pr: 0.14 + 8 * 0.045 + 0.02, tr: 0.14 + 10 * 0.045 + 0.02, mw: 0.14 + 12 * 0.045 + 0.02 };
  for (const r of bundle.roads) {
    const y = ROAD_Y[r.c]; if (y === undefined) continue;
    const pts = []; for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i] / 10, r.p[i + 1] / 10]);
    let d = 3;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 0.5) continue;
      for (; d < len; d += 7.5) { const t = d / len; dashes.push(x0 + dx * t, y + 0.03, -(y0 + dy * t), Math.atan2(-dy, dx)); }
      d -= len;
    }
  }
  const dashCount = Math.min(DENSE ? 9000 : 4000, dashes.length / 4);
  const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  for (let i = 0; i < dashCount; i++) {
    pv.set(dashes[i * 4], dashes[i * 4 + 1], dashes[i * 4 + 2]);
    pq.setFromAxisAngle(py, dashes[i * 4 + 3]);
    pm.compose(pv, pq, one); dashMesh.setMatrixAt(i, pm);
  }
  group.add(dashMesh);
}

// ---------------------------------------------------------------- labels and views
const LANDMARKS = [
  { name: 'Googleplex', lat: 37.4221, lon: -122.0841 },
  { name: 'Google Bay View', lat: 37.4214, lon: -122.0655 },
  { name: 'Shoreline Amphitheatre', lat: 37.4268, lon: -122.0808 },
  { name: 'Shoreline Lake', lat: 37.4332, lon: -122.0905, minor: true },
  { name: 'Hangar One', lat: 37.4130, lon: -122.0540 },
  { name: 'Moffett Federal Airfield', lat: 37.4175, lon: -122.0480, minor: true },
  { name: 'Computer History Museum', lat: 37.4144, lon: -122.0774, minor: true },
  { name: 'Downtown · Castro Street', lat: 37.3895, lon: -122.0819 },
  { name: 'Caltrain · Transit Center', lat: 37.3943, lon: -122.0760, minor: true },
  { name: 'Rengstorff Park', lat: 37.4028, lon: -122.0957, minor: true },
  { name: 'Cuesta Park', lat: 37.3722, lon: -122.0670, minor: true },
  { name: 'San Antonio', lat: 37.4074, lon: -122.1072, minor: true },
  { name: 'LinkedIn', lat: 37.3925, lon: -122.0470, minor: true },
  { name: 'Intuit', lat: 37.4300, lon: -122.0975, minor: true },
  { name: 'Stevens Creek', lat: 37.3760, lon: -122.0640, minor: true },
];
function buildLabels() {
  for (const l of LANDMARKS) {
    const { x, y } = toLocal(l.lon, l.lat);
    const div = document.createElement('div');
    div.className = 'label' + (l.minor ? ' minor' : '');
    div.textContent = l.name;
    const obj = new CSS2DObject(div);
    obj.position.set(x, l.minor ? 14 : 28, -y);
    obj.userData.minor = !!l.minor;
    scene.add(obj);
    labelObjects.push(obj);
  }
}

// Heroic Low-Altitude Golden-Hour Perspectives: opens on Google Bay View's sweeping dragonscale canopies, landscaped lagoon & craggy Santa Cruz Mountains!
const VIEWS = {
  bayview:    { label: 'Bay View',      lat: 37.4230, lon: -122.0672, dist: 465,  bearing: 232, pitch: 10.0 },
  shoreline:  { label: 'Shoreline',     lat: 37.4278, lon: -122.0830, dist: 640,  bearing: 224, pitch: 9.2 },
  googleplex: { label: 'Googleplex',    lat: 37.4222, lon: -122.0845, dist: 620,  bearing: 238, pitch: 11.0 },
  downtown:   { label: 'Downtown',      lat: 37.3905, lon: -122.0815, dist: 450,  bearing: 224, pitch: 13.0 },
  moffett:    { label: 'Moffett Field', lat: 37.4136, lon: -122.0528, dist: 580,  bearing: 204, pitch: 13.5 },
  overview:   { label: 'Overview',      lat: 37.4220, lon: -122.0780, dist: 1460, bearing: 234, pitch: 11.5 },
};
const TOUR_KEYS = Object.keys(VIEWS);
let autoTour = false;
let autoTourTime = 0;

function setAutoTour(on) {
  autoTour = Boolean(on);
  if (elTour) elTour.setAttribute('aria-pressed', String(autoTour));
  if (autoTour) {
    fly = null;
  }
}

const MOOD_PRESETS = [
  { id: 'golden', label: 'Golden Hour',  clock: '6:52 PM',  night: false, az: 244, el: 10.2, sunCol: '#ffbe78', sunI: 2.65, hemiSky: '#7ea4e0', hemiI: 0.72, exposure: 0.96, shaftColorA: 0xffb85c, shaftColorB: 0xffe4aa, shaftOp: 0.095 },
  { id: 'dawn',   label: 'Coastal Dawn', clock: '7:14 AM',  night: false, az: 112, el: 18.5, sunCol: '#ffead0', sunI: 3.25, hemiSky: '#a2ccf8', hemiI: 1.18, exposure: 1.08, shaftColorA: 0xffc6a8, shaftColorB: 0xffe8da, shaftOp: 0.085 },
  { id: 'night',  label: 'Blue Night',   clock: '10:18 PM', night: true,  az: 244, el: 10.2, sunCol: '#a2baf0', sunI: 0.85, hemiSky: '#435b8e', hemiI: 1.75, exposure: 1.14, shaftColorA: 0x6ea4ff, shaftColorB: 0xb6d8ff, shaftOp: 0.05 },
];
let currentMoodIdx = 0;

function applyMood(idxOrId, immediate = false) {
  let idx = typeof idxOrId === 'number'
    ? ((idxOrId % MOOD_PRESETS.length) + MOOD_PRESETS.length) % MOOD_PRESETS.length
    : MOOD_PRESETS.findIndex((m) => m.id === idxOrId);
  if (idx < 0) idx = 0;
  currentMoodIdx = idx;
  const m = MOOD_PRESETS[idx];
  if (elMoodLabel) elMoodLabel.textContent = m.label;
  updateClock();
  noaaSunOverride = { az: m.az, el: m.el };
  updateSunDirDay();
  volumetricSunShafts.setColor(m.shaftColorA, m.shaftColorB);
  volumetricSunShafts.setOpacity(m.shaftOp);
  setPhase(m.night, immediate);
  applyAll(Math.max(0, phaseNow < 0 ? phaseTarget : phaseNow), rainNow);
}

function setHudHidden(hidden) {
  if (hidden) document.documentElement.dataset.hud = 'hidden';
  else delete document.documentElement.dataset.hud;
  document.body.classList.toggle('al-clean-canvas', Boolean(hidden));
}
function viewPose(v) {
  const { x, y } = toLocal(v.lon, v.lat);
  const target = new THREE.Vector3(x, 0, -y);
  const b = THREE.MathUtils.degToRad(v.bearing), p = THREE.MathUtils.degToRad(v.pitch);
  const off = new THREE.Vector3(-Math.sin(b) * Math.cos(p), Math.sin(p), Math.cos(b) * Math.cos(p)).multiplyScalar(v.dist);
  return { target, position: target.clone().add(off) };
}
let fly = null;
function flyTo(key) {
  const v = VIEWS[key]; if (!v) return;
  setAutoTour(false);
  const to = viewPose(v);
  if (reduceMotion) { camera.position.copy(to.position); controls.target.copy(to.target); controls.update(); return; }
  fly = { from: { position: camera.position.clone(), target: controls.target.clone() }, to, t0: performance.now(), dur: 1500 };
  for (const el of elChips.children) el.classList.toggle('active', el.dataset.view === key);
}
function buildChips() {
  for (const [key, v] of Object.entries(VIEWS)) {
    const b = document.createElement('button');
    b.className = 'pill'; b.type = 'button'; b.textContent = v.label; b.dataset.view = key;
    b.addEventListener('click', () => flyTo(key));
    elChips.appendChild(b);
  }
}

// ---------------------------------------------------------------- sun position (NOAA approximation)
function sunPosition(date, lat, lon) {
  const rad = Math.PI / 180;
  const d = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const RA = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const GMST = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const H = (GMST * 15 + lon) * rad - RA;
  const el = Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat * rad) - Math.sin(lat * rad) * Math.cos(H));
  return { elevation: el / rad, azimuth: ((az / rad) + 360) % 360 };
}
function dirFromSky(azDeg, elDeg, clampMin = 8) {
  const az = THREE.MathUtils.degToRad(azDeg), el = THREE.MathUtils.degToRad(Math.max(elDeg, clampMin));
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}
const sunDirDay = new THREE.Vector3();
const skySunDirDay = new THREE.Vector3();
const sunDirNight = dirFromSky(120, 42);
const sunDir = new THREE.Vector3();
const skySunDir = new THREE.Vector3();
const rideGoldenSunDir = dirFromSky(312, 16, -20);
let noaaSunOverride = null;

function updateSunDirDay() {
  if (noaaSunOverride) {
    sunDirDay.copy(dirFromSky(noaaSunOverride.az, noaaSunOverride.el, 10));
    skySunDirDay.copy(dirFromSky(noaaSunOverride.az, noaaSunOverride.el, -12));
    return;
  }
  const s = sunPosition(new Date(), ORIGIN.lat, ORIGIN.lon);
  if (s.elevation > 4) {
    // Coupled directly to real-time NOAA sun azimuth & elevation for Mountain View
    sunDirDay.copy(dirFromSky(s.azimuth, s.elevation, 12));
    skySunDirDay.copy(dirFromSky(s.azimuth, s.elevation, 4));
  } else {
    // When toggling Day mode during California night, use a crisp late-afternoon coastal golden sun
    sunDirDay.copy(dirFromSky(242, 26, 12));
    skySunDirDay.copy(dirFromSky(242, 22, 4));
  }
}
updateSunDirDay();
setInterval(updateSunDirDay, 60000);

// ---------------------------------------------------------------- phase (day / night) & rain
let phaseTarget = 0, phaseNow = -1, phaseFrom = 0, phaseT0 = 0;
let rainTarget = 0, rainNow = 0, rainFrom = 0, rainT0 = 0;
let rideMix = 0;
const PHASE_DUR = 1700;
const RAIN_DUR = 1200;

function isNightNow() {
  const s = sunPosition(new Date(), ORIGIN.lat, ORIGIN.lon);
  return s.elevation < -2;
}
function setPhase(night, immediate = false) {
  phaseTarget = night ? 1 : 0;
  document.documentElement.dataset.phase = night ? 'night' : 'day';
  elPhase.setAttribute('aria-pressed', String(night));
  document.querySelector('meta[name=theme-color]').content = night ? '#0b0e16' : '#dfe8f3';
  if (immediate || reduceMotion) { phaseNow = phaseTarget; applyAll(phaseNow, rainNow); return; }
  phaseFrom = phaseNow < 0 ? phaseTarget : phaseNow;
  phaseT0 = performance.now();
}
function setRain(on, immediate = false) {
  rainTarget = on ? 1 : 0;
  document.documentElement.dataset.rain = on ? 'on' : 'off';
  if (elRain) elRain.setAttribute('aria-pressed', String(on));
  if (immediate || reduceMotion) { rainNow = rainTarget; applyAll(phaseNow < 0 ? phaseTarget : phaseNow, rainNow); return; }
  rainFrom = rainNow;
  rainT0 = performance.now();
}

const _warmSun = new THREE.Color('#ffbd7a');
const _overcastSun = new THREE.Color('#b6c5d8');
function applyAll(t, r = rainNow) {
  applyPhase(t);
  for (const l of lerps) if (l.kind === 'fn') l.apply(t);
  sunDir.copy(sunDirDay).lerp(sunDirNight, t).normalize();

  // Smooth twilight sunset arc for sky dome during Day <-> Night transition
  skySunDir.copy(skySunDirDay);
  if (t > 0.001) {
    skySunDir.y = THREE.MathUtils.lerp(skySunDirDay.y, -0.18, Math.pow(t, 0.75));
    skySunDir.normalize();
  }

  // Mood-calibrated directional sun, airy coastal dawn fill & warm golden-hour tint (Coastal Dawn stays crisp & bright!)
  const activeMood = MOOD_PRESETS[currentMoodIdx] || MOOD_PRESETS[0];
  if (t < 0.99 && activeMood && !activeMood.night) {
    const dayWeight = 1.0 - t;
    sun.color.lerp(new THREE.Color(activeMood.sunCol), dayWeight * 0.9);
    sun.intensity = THREE.MathUtils.lerp(activeMood.sunI, NIGHT.sunI, t);
    hemi.color.lerp(new THREE.Color(activeMood.hemiSky), dayWeight * 0.9);
    hemi.intensity = THREE.MathUtils.lerp(activeMood.hemiI, NIGHT.hemi, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(activeMood.exposure, NIGHT.exposure, t);
  }
  const goldenFactor = THREE.MathUtils.smoothstep(0.32 - skySunDir.y, 0.0, 0.24) * (1 - t) * (activeMood.id === 'dawn' ? 0.22 : 1.0);
  if (goldenFactor > 0.01) {
    sun.color.lerp(_warmSun, goldenFactor * 0.36);
  }
  if (r > 0.01) {
    sun.color.lerp(_overcastSun, r * (1 - t) * 0.55);
    sun.intensity *= THREE.MathUtils.lerp(1.0, 0.48, r * (1 - t));
    hemi.intensity *= THREE.MathUtils.lerp(1.0, 0.85, r * (1 - t));
    if (starMat) starMat.opacity *= (1 - r * 0.72);
  }

  roadWetUniforms.uNight.value = t;
  roadWetUniforms.uRain.value = r;
  buildingUniforms.uRain.value = r;

  if (bloomPass) {
    // Calibrated HDR bloom: subtle warm golden solar sheen by day, rich amber/cyan reflections at night & rain
    const nightBloom = THREE.MathUtils.lerp(NIGHT.bloom, 0.32, r);
    const dayBloom = THREE.MathUtils.lerp(DAY.bloom, 0.08, r);
    bloomPass.strength = THREE.MathUtils.lerp(dayBloom, nightBloom, t);
    bloomPass.enabled = bloomPass.strength > 0.02;
  }
}
elPhase.addEventListener('click', () => {
  const toNight = phaseTarget < 0.5;
  applyMood(toNight ? 'night' : (currentMoodIdx === 1 ? 'dawn' : 'golden'));
});
if (elRain) elRain.addEventListener('click', () => setRain(rainTarget < 0.5));
if (elTour) elTour.addEventListener('click', () => setAutoTour(!autoTour));
if (elMood) elMood.addEventListener('click', () => applyMood(currentMoodIdx + 1));
if (elWire) elWire.addEventListener('click', () => wireSweep.triggerSweep());
if (elHideUi) elHideUi.addEventListener('click', () => setHudHidden(true));
if (elRestoreUi) elRestoreUi.addEventListener('click', () => setHudHidden(false));

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyX' || e.key === 'x' || e.key === 'X')) {
    e.preventDefault();
    wireSweep.triggerSweep();
  } else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'h' || e.key === 'H')) {
    if (!(ride && ride.active)) {
      setHudHidden(document.documentElement.dataset.hud !== 'hidden');
    }
  }
});

function updateClock() {
  const m = MOOD_PRESETS[currentMoodIdx] || MOOD_PRESETS[0];
  elClock.innerHTML = `<b>${m.clock}</b>&nbsp;in Mountain View`;
}
updateClock();

// ---------------------------------------------------------------- post-processing & quality tier
let composer = null, gtaoPass = null, bloomPass = null, godRaysPass = null, clarityPass = null;
function setupPost() {
  const isUltra = !LOW && qualityTier === 'ultra';
  const dpr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(innerWidth * dpr)),
    Math.max(1, Math.floor(innerHeight * dpr)),
    { samples: isUltra ? 4 : 2, type: THREE.HalfFloatType }
  );
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  if (!LOW) {
    gtaoPass = new GTAOPass(scene, camera, innerWidth, innerHeight);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.updateGtaoMaterial({ radius: 9, distanceExponent: 1.2, thickness: 3, scale: 1.1, samples: 10, distanceFallOff: 1, screenSpaceRadius: false });
    gtaoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 6 });
    gtaoPass.blendIntensity = 0.68;
    // Enable GTAO only on Ultra tier so Balanced stays locked at 55-60 FPS without double-rendering the city geometry!
    gtaoPass.enabled = isUltra;
    composer.addPass(gtaoPass);
  }
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(innerWidth * 0.5)), Math.max(1, Math.floor(innerHeight * 0.5))),
    0.0,
    0.28,
    1.24
  );
  bloomPass.enabled = false;
  composer.addPass(bloomPass);

  godRaysPass = new ShaderPass(createRideGodRaysShader(THREE));
  godRaysPass.enabled = false;
  composer.addPass(godRaysPass);

  composer.addPass(new OutputPass());

  clarityPass = new ShaderPass(createAfterlightClarityShader(THREE));
  clarityPass.uniforms.uResolution.value.set(innerWidth * dpr, innerHeight * dpr);
  composer.addPass(clarityPass);
}

function applyQualityTier(tier) {
  qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
  MAX_DPR = getRecommendedPixelRatio(qualityTier);
  const isUltra = !LOW && qualityTier === 'ultra';
  const targetShadow = isUltra ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== targetShadow) {
    sun.shadow.mapSize.set(targetShadow, targetShadow);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    sun.shadow.needsUpdate = true;
  }
  if (composer) {
    composer.dispose();
    composer = null;
    gtaoPass = null;
    bloomPass = null;
    godRaysPass = null;
    clarityPass = null;
  }
  renderer.setPixelRatio(MAX_DPR);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.needsUpdate = true;
  setupPost();
  applyAll(Math.max(0, phaseNow < 0 ? phaseTarget : phaseNow), rainNow);
}

const minimalHud = mountMinimalHUD({
  renderBack: false,
  renderTitle: false,
  bindCleanCanvasKey: false,
  onQualityChange: (tier) => applyQualityTier(tier),
  onWireframeToggle: () => wireSweep.triggerSweep(),
  extraActions: [
    { label: 'Atmosphere Mood', badge: 'Cycle', onClick: () => applyMood(currentMoodIdx + 1) },
    { label: 'Auto Tour', badge: 'Orbit', onClick: () => setAutoTour(!autoTour) },
    { label: 'Rain & Wet Roads', badge: 'Toggle', onClick: () => setRain(rainTarget < 0.5) },
    { label: 'Bike to Work', badge: 'Ride', onClick: () => startRide() },
  ],
});
// Keep Clean Canvas button inside Minimal HUD synced with Mountain View's native HUD hide
minimalHud.drawer.querySelectorAll('.al-mhud-btn').forEach((btn) => {
  if (btn.textContent.includes('Clean Canvas')) {
    btn.addEventListener('click', () => {
      const nextHidden = document.body.classList.contains('al-clean-canvas');
      if (nextHidden) document.documentElement.dataset.hud = 'hidden';
      else delete document.documentElement.dataset.hud;
    });
  }
});

// ---------------------------------------------------------------- ride (opt-in first-person commute)
let ride = null, rideLoading = false;
async function startRide() {
  if (rideLoading) return;
  if (!ride) {
    rideLoading = true;
    elRide.disabled = true;
    try {
      const mod = await import('./mv-ride.js?v=3');
      ride = mod.createRide({
        scene,
        camera,
        controls,
        renderer,
        group,
        reduceMotion,
        asphaltPBR,
        isNight: () => phaseTarget > 0.5,
        phase: () => Math.max(0, phaseNow),
        rain: () => rainNow,
        sunDir: () => activeRideSunDir,
        onExit: () => { fly = null; flyTo('googleplex'); },
      });
    } finally { rideLoading = false; elRide.disabled = false; }
  }
  fly = null;
  await ride.start();
}
elRide.addEventListener('click', startRide);

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let hidden = false;
document.addEventListener('visibilitychange', () => { hidden = document.hidden; });

const _camFwd = new THREE.Vector3();
const _sunProj = new THREE.Vector3();
const activeRideSunDir = new THREE.Vector3(0.35, 0.55, 0.72).normalize();
const _lastShadowTarget = new THREE.Vector3(1e9, 1e9, 1e9);
const _lastShadowDir = new THREE.Vector3(1e9, 1e9, 1e9);
let _lastShadowSpan = -1;

function animate() {
  requestAnimationFrame(animate);
  if (hidden || !bundle) return;
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;

  if (fly) {
    const k = Math.min(1, (performance.now() - fly.t0) / fly.dur);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(fly.from.position, fly.to.position, e);
    controls.target.lerpVectors(fly.from.target, fly.to.target, e);
    if (k >= 1) fly = null;
  }
  if (ride && ride.active) {
    ride.update(dt, t);
  } else {
    if (autoTour && !fly) {
      autoTourTime += dt;
      const segDur = 8.0;
      const n = TOUR_KEYS.length;
      const idxA = Math.floor(autoTourTime / segDur) % n;
      const idxB = (idxA + 1) % n;
      const localT = (autoTourTime % segDur) / segDur;
      const glide = localT > 0.58 ? (localT - 0.58) / 0.42 : 0.0;
      const ease = glide * glide * (3.0 - 2.0 * glide);
      const pA = viewPose(VIEWS[TOUR_KEYS[idxA]]);
      const pB = viewPose(VIEWS[TOUR_KEYS[idxB]]);
      const driftX = Math.sin(t * 0.22) * 85;
      const driftY = Math.cos(t * 0.18) * 18;
      camera.position.lerpVectors(pA.position, pB.position, ease);
      camera.position.x += driftX;
      camera.position.y += driftY;
      controls.target.lerpVectors(pA.target, pB.target, ease);
      for (const el of elChips.children) el.classList.toggle('active', el.dataset.view === TOUR_KEYS[idxA]);
    }
    controls.update();
  }

  let stateDirty = false;
  if (phaseNow !== phaseTarget) {
    const k = Math.min(1, (performance.now() - phaseT0) / PHASE_DUR);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    phaseNow = k >= 1 ? phaseTarget : THREE.MathUtils.lerp(phaseFrom, phaseTarget, e);
    stateDirty = true;
  }
  if (rainNow !== rainTarget) {
    const k = Math.min(1, (performance.now() - rainT0) / RAIN_DUR);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    rainNow = k >= 1 ? rainTarget : THREE.MathUtils.lerp(rainFrom, rainTarget, e);
    stateDirty = true;
  }
  if (stateDirty) {
    applyAll(phaseNow, rainNow);
  }

  // Smoothly blend Bike to Work golden-hour angle along Stevens Creek Trail
  const riding = Boolean(ride && ride.active);
  const rideGoal = riding ? 1 : 0;
  rideMix += (rideGoal - rideMix) * Math.min(1, dt * 3.5);
  if (Math.abs(rideMix - rideGoal) < 0.002) rideMix = rideGoal;

  activeRideSunDir.copy(skySunDir);
  if (rideMix > 0.001 && phaseNow < 0.95) {
    // Place golden-hour sun gracefully in the northern-west golden sky ahead of Stevens Creek Trail
    camera.getWorldDirection(_camFwd);
    const trailAz = Math.atan2(_camFwd.x, -_camFwd.z) - 0.24;
    const goldenEl = THREE.MathUtils.degToRad(13.5);
    rideGoldenSunDir.set(
      Math.sin(trailAz) * Math.cos(goldenEl),
      Math.sin(goldenEl),
      -Math.cos(trailAz) * Math.cos(goldenEl)
    );
    activeRideSunDir.lerp(rideGoldenSunDir, rideMix * (1 - phaseNow) * 0.92).normalize();
  }

  // sun follows the orbit target so the shadow map stays sharp where you look (re-rendered only when camera/sun shifts!)
  const tgt = riding ? camera.position : controls.target;
  const span = riding ? 420 : THREE.MathUtils.clamp(camera.position.distanceTo(tgt) * 1.6, 700, 6500);
  const shadowDir = riding && phaseNow < 0.5 ? activeRideSunDir : sunDir;
  const shadowMoved =
    _lastShadowTarget.distanceToSquared(tgt) > (riding ? 16 : 196) ||
    _lastShadowDir.distanceToSquared(shadowDir) > 0.00025 ||
    Math.abs(_lastShadowSpan - span) > 45;
  if (shadowMoved) {
    sun.position.copy(tgt).addScaledVector(shadowDir, 4000);
    sun.target.position.copy(tgt);
    sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera;
    if (Math.abs(sc.right - span) > 50) {
      sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span;
      sc.updateProjectionMatrix();
    }
    _lastShadowTarget.copy(tgt);
    _lastShadowDir.copy(shadowDir);
    _lastShadowSpan = span;
    renderer.shadowMap.needsUpdate = true;
  }

  // Update NOAA-coupled Nishita sky dome, Bay coastal clouds/mist, Santa Cruz Mountains & 3D sun shafts
  const fogCol = skySystem.update({
    camera,
    sunDir: activeRideSunDir,
    moonDir: sunDirNight,
    nightMix: Math.max(0, phaseNow),
    rainMix: rainNow,
    elapsed: t,
  });
  santaCruzMountains.update(activeRideSunDir, Math.max(0, phaseNow), rainNow, fogCol, t);
  volumetricSunShafts.update(dt, t);
  volumetricSunShafts.group.visible = rainNow < 0.72;
  scene.fog.color.copy(fogCol);
  scene.fog.near = THREE.MathUtils.lerp(THREE.MathUtils.lerp(DAY.fogNear, NIGHT.fogNear, Math.max(0, phaseNow)), 1800, rainNow * 0.60);
  scene.fog.far = THREE.MathUtils.lerp(THREE.MathUtils.lerp(DAY.fogFar, NIGHT.fogFar, Math.max(0, phaseNow)), 13500, rainNow * 0.48);

  if (waterMat) {
    waterMat.uniforms.uTime.value = t;
    waterMat.uniforms.uSunDir.value.copy(activeRideSunDir);
    waterMat.uniforms.uMoonDir.value.copy(sunDirNight);
    waterMat.uniforms.uNight.value = Math.max(0, phaseNow);
    waterMat.uniforms.uRain.value = rainNow;
  }
  roadWetUniforms.uTime.value = t;
  roadWetUniforms.uSunDir.value.copy(activeRideSunDir);
  buildingUniforms.uTime.value = t;
  if (trees.wind) trees.wind.value = reduceMotion ? 0 : t;

  if (trafficSystem) {
    trafficSystem.update(dt, t, Math.max(0, phaseNow), rainNow, reduceMotion);
  }
  rainCurtain.update(camera, t, rainNow, Math.max(0, phaseNow), riding);

  // Bike-to-Work screen-space crepuscular god-rays pass (active strictly during eye-level tree-canopy ride; keeps aerial orbit 100% stipple-free!)
  if (godRaysPass) {
    const goldenSkyFactor = THREE.MathUtils.smoothstep(0.42 - activeRideSunDir.y, 0.0, 0.34) * (1.0 - Math.max(0, phaseNow));
    const effectiveRayMix = rideMix * 0.44;
    godRaysPass.enabled = effectiveRayMix > 0.02;
    if (godRaysPass.enabled) {
      camera.getWorldDirection(_camFwd);
      _sunProj.copy(camera.position).addScaledVector(activeRideSunDir, 10000).project(camera);
      const sunDot = _camFwd.dot(activeRideSunDir);
      const sunVis = THREE.MathUtils.smoothstep(sunDot, -0.15, 0.42);
      const u = godRaysPass.uniforms;
      u.uSunScreen.value.set(
        THREE.MathUtils.clamp(_sunProj.x * 0.5 + 0.5, -0.25, 1.25),
        THREE.MathUtils.clamp(_sunProj.y * 0.5 + 0.5, -0.2, 1.25)
      );
      u.uSunVisible.value = sunVis;
      u.uRideMix.value = effectiveRayMix;
      u.uNight.value = Math.max(0, phaseNow);
      u.uRain.value = rainNow;
      u.uGolden.value = goldenSkyFactor;
      u.uTime.value = t;
    }
  }
  if (clarityPass && clarityPass.uniforms.uTime) {
    clarityPass.uniforms.uTime.value = t;
    clarityPass.uniforms.uWarmth.value = THREE.MathUtils.lerp(0.22, -0.10, Math.max(0, phaseNow));
  }

  // labels: minor ones hide on narrow mobile/Fold-8 screens (zero edge clipping!) and fade cleanly with distance
  const compactLabels = innerWidth < 560;
  for (const l of labelObjects) {
    const d = camera.position.distanceTo(l.position);
    const show = riding
      ? (!l.userData.minor && d < 900 && d > 60)
      : (compactLabels ? (!l.userData.minor && d < 2600 && d > 260) : (l.userData.minor ? d < 2400 : d < 6500));
    l.element.style.opacity = show ? '1' : '0';
  }
  if (lamps.mesh) lamps.mesh.visible = true;

  // On Balanced daytime aerial orbit, bypass HalfFloat MSAA post-blit for rock-solid 60 FPS hardware MSAA;
  // seamlessly engage EffectComposer on Ultra tier, Night/Rain HDR bloom, or Bike-to-Work God-Rays!
  const useComposer = Boolean(
    composer && (
      qualityTier === 'ultra' ||
      phaseNow > 0.08 ||
      rainNow > 0.05 ||
      (godRaysPass && godRaysPass.enabled)
    )
  );
  if (useComposer) composer.render(); else renderer.render(scene, camera);
  wireSweep.update(dt, t);
  wireSweep.render();
  labelRenderer.render(scene, camera);
}

function onResize() {
  const dpr = getRecommendedPixelRatio(qualityTier);
  MAX_DPR = dpr;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
  if (composer) {
    composer.setPixelRatio(dpr);
    composer.setSize(innerWidth, innerHeight);
  }
  if (gtaoPass) gtaoPass.setSize(innerWidth, innerHeight);
  if (clarityPass) clarityPass.uniforms.uResolution.value.set(innerWidth * dpr, innerHeight * dpr);
}
addEventListener('resize', onResize);
elHome.addEventListener('click', () => flyTo('bayview'));

// ---------------------------------------------------------------- go
(async () => {
  try {
    await build();
    setupPost();
    const start = viewPose(VIEWS.bayview);
    camera.position.copy(start.position);
    controls.target.copy(start.target);
    controls.update();
    // Default boot into breathtaking California Golden Hour framing Bay View's dragonscale canopies, lagoons & Santa Cruz Mountains!
    applyMood('golden', true);
    phaseNow = phaseTarget;
    skySystem.update({
      camera,
      sunDir: skySunDir,
      moonDir: sunDirNight,
      nightMix: Math.max(0, phaseNow),
      rainMix: rainNow,
      elapsed: 0,
      forceBake: true,
    });
    animate();
    await nextFrame();
    if (elLoading) elLoading.classList.add('hidden');
    loader.done();
    // Gentle heroic low-altitude arrival glide toward Bay View's dragonscale canopies & golden Santa Cruz Mountains
    if (!reduceMotion) {
      const from = viewPose({ ...VIEWS.bayview, dist: 820, pitch: 14.5 });
      camera.position.copy(from.position);
      fly = { from: { position: from.position, target: start.target.clone() }, to: start, t0: performance.now(), dur: 1900 };
    }
    for (const el of elChips.children) el.classList.toggle('active', el.dataset.view === 'bayview');
  } catch (err) {
    console.error(err);
    const errText = 'Could not load the map. ' + (err && err.message ? err.message : '');
    if (elLoadingMsg) elLoadingMsg.textContent = errText;
    loader.setError(errText);
  }
})();
window.__mv3d = {
  scene,
  camera,
  renderer,
  controls,
  setPhase,
  setRain,
  applyMood,
  setAutoTour,
  triggerWire: () => wireSweep.triggerSweep(),
  setWireProgress: (p) => wireSweep.setProgress(p),
  setHudHidden,
  setSunAngle(azDeg, elDeg) {
    noaaSunOverride = azDeg == null ? null : { az: azDeg, el: elDeg };
    updateSunDirDay();
    applyAll(Math.max(0, phaseNow), rainNow);
  },
  flyTo,
  sun,
  startRide,
  skySystem,
  get rain() { return rainNow; },
  get traffic() { return trafficSystem; },
  get godRays() { return godRaysPass; },
  get ride() { return ride; },
  get bundle() { return bundle; },
  get composer() { return composer; },
  get gtao() { return gtaoPass; },
  get bloom() { return bloomPass; },
};
