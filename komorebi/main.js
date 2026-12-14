// KOMOREBI v2 — Afterlight WebGL2 + Blender 4.5 + 5-Bounce C++ GI v2 Master Orchestrator
// Kyoto Onsen Bathhouse Pavilion & Rain-Cleared Autumn Shinto Courtyard

import * as THREE from 'three';
import { applyRoundEdgeMargins } from '../engine/afterlight/round-edge.js';
import { createAfterlightPost } from '../engine/afterlight/afterlight-post.js';
import { createUniversalCameraUI } from '../engine/afterlight/universal-camera.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import { fetchJSONQueued } from '../engine/afterlight/net-queue.js';
import { loadGIBakeV2 } from '../tools/gi-baker/gi_loader_v2.js';

import {
  LAYOUT,
  DECK_WET_PATCHES,
  VIEWPOINTS,
  AUTO_TOUR_STOPS,
  ATMOSPHERE_PRESETS,
} from './config.js';
import { buildKomorebiArchitecture } from './architecture.js';
import { createKomorebiMaterials } from './materials.js';
import { buildKomorebiProps } from './props.js';
import { createKomorebiWater } from './water.js';
import { createKomorebiAtmosphere } from './atmosphere.js';
import { createKomorebiAudio } from './audio.js';

const container = document.getElementById('canvas-container');
const loader = createGracefulLoader({
  title: 'Komorebi',
  subtitle: 'Kyoto Onsen · 5-Bounce C++ GI',
  accent: '#e86842',
  bg: '#0d0908',
  bgMid: '#1d1411',
});
loader.setStatus('Building Kyoto onsen architecture…');

const isMobile = typeof window !== 'undefined' && (
  window.matchMedia?.('(pointer: coarse)')?.matches ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
);
const defaultSharpness = isMobile ? 0.45 : 0.72;

const renderer = new THREE.WebGLRenderer({
  antialias: false, // MSAA handled inside RGBA16F HDR target in afterlight-post.js on desktop
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2.0));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping; // Handled in ACES Filmic HDR post pipeline
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.18, 200);

// Initialize camera cleanly at Viewpoint 0 (Onsen Hall)
camera.position.set(...VIEWPOINTS[0].position);
camera.lookAt(...VIEWPOINTS[0].lookAt);

// Unified live streaming progress tracker synced with Graceful Loading Curtain
let giDone = 0, giTotal = 6;
let glbDone = 0, glbTotal = 11;
let texDone = 0, texTotal = 0;
let manifestDone = 0;
function updateLoadingStatus() {
  const done = giDone + glbDone + texDone + manifestDone;
  const total = Math.max(1, giTotal + glbTotal + texTotal + 1);
  const ratio = 0.12 + (Math.min(done, total) / total) * 0.84;
  loader.setProgress(ratio, `Streaming Kyoto onsen (${Math.min(done, total)}/${total})…`);
}

// 1. Build Materials, Architecture (+ analytic roundEdge bevels!), Water, Atmosphere & Audio
const materials = createKomorebiMaterials(renderer, {
  onTexProgress: (d, t) => {
    texDone = d;
    texTotal = t;
    updateLoadingStatus();
  },
});
texTotal = materials.texCount;
updateLoadingStatus();
const archData = buildKomorebiArchitecture();

function plainMeshToThree(m) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
  if (m.uv2s) {
    // Exact attribute name 'uv2' expected by engine/afterlight/afterlight-material.js!
    geo.setAttribute('uv2', new THREE.BufferAttribute(m.uv2s, 2));
  }
  if (m.indices) {
    geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
  }
  // Attach analytic beveled-edge margins (aMargins) for realistic specular edge highlights!
  applyRoundEdgeMargins(geo);
  geo.computeBoundingSphere();

  const mat = materials.arch[m.materialKey];
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = m.name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const archGroup = new THREE.Group();
archGroup.name = 'KomorebiArchitecture';
for (const m of archData.lightmapMeshes) {
  archGroup.add(plainMeshToThree(m));
}
const volumeArchMeshes = [];
for (const m of archData.volumeStaticMeshes) {
  const mesh = plainMeshToThree(m);
  archGroup.add(mesh);
  volumeArchMeshes.push(mesh);
}
scene.add(archGroup);

const water = createKomorebiWater(renderer, scene, materials, { isMobile });
const atmosphere = createKomorebiAtmosphere(renderer, scene, materials, archData, { isMobile });
const audio = createKomorebiAudio();
audio.setMuted(true);

// 2. HalfFloat (RGBA16F) HDR Post-Processing Pipeline (AgX / ACES Filmic, Macro Bokeh DoF, Anti-Flicker Exposure)
const post = createAfterlightPost(renderer, scene, camera, {
  isMobile,
  exposureEV: 0.14,
  autoExposure: false,
  bloomStrength: 0.17,
  bloomThreshold: 1.22,
  bloomKnee: 0.44,
  lensDirtStrength: 0.16,
  splitToneStrength: 0.30,
  toneMapping: 'agx-punchy',
  gradeWarmth: 0.06,
  gradeSaturation: 1.06,
  chromaticAberration: 0.0007,
  sharpness: defaultSharpness,
  grainStrength: isMobile ? 0.009 : 0.013,
  vignetteStrength: 0.28,
  focusDist: VIEWPOINTS[0].focusDist,
  aperture: 2.8,
  focalLengthMm: 35,
  dofEnabled: false,
  dofMaxCoC: isMobile ? 9.5 : 13.5,
  dofBokehHighlight: 0.58,
  msaaSamples: isMobile ? 2 : 4,
});

// 2b. Zero-Mutation Real-Time Architectural Wireframe Sweep (Shift+W + 1-tap WIRE button!)
const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0xf28852,    // Vermilion-gold Kyoto Torii wireframe accent
  secondaryHex: 0xffe098, // Warm backlit washi gold highlight
  backdropHex: 0x0b0807,
  maxDist: 56.0,
  skipObjects: [
    atmosphere.skyDome,
    atmosphere.shaftsGroup,
    atmosphere.steamMesh,
    atmosphere.dustMotes,
    atmosphere.driftInst,
  ],
});

// Runtime state shared with Universal Camera UI & Editorial Companion Dock
let giIntensity = 1.0;
let giEnabledFlag = true;
let activePresetId = 'dusk';
let splitX = 0.0;
let propsSystem = null;
let isReady = false;
let lastFootstepSurface = 'wet_stone';
let hudHidden = false;
const drawBufSize = new THREE.Vector2();

// Auto Tour director state (smooth macro Bokeh DoF gliding across curated Kyoto stops!)
let autoTourActive = false;
let tourStopIdx = 0;
let tourStopElapsed = 0.0;
const tourFromPos = new THREE.Vector3();
const tourToPos = new THREE.Vector3();
const tourFromLook = new THREE.Vector3();
const tourToLook = new THREE.Vector3();
const tourCurPos = new THREE.Vector3();
const tourCurLook = new THREE.Vector3();

function isInsideDeckWetPatch(x, z) {
  for (let i = 0; i < DECK_WET_PATCHES.length; i++) {
    const [cx, cz, rx, rz] = DECK_WET_PATCHES[i];
    const nx = (x - cx) / rx;
    const nz = (z - cz) / rz;
    if (nx * nx + nz * nz <= 1.0) return true;
  }
  return false;
}

// Accurate ground elevation covering bath deck, cedar veranda step, raised tatami engawa,
// soaking pool / koi pond stepping stones, and Torii shrine terrace steps!
function getKomorebiGroundHeight(x, z) {
  const { deckY, engawaY, courtyardY, sanctuaryY, pool } = LAYOUT;

  if (z <= 2.2) {
    // Raised East Tatami Engawa veranda
    if (x >= 4.42 && z >= -8.85) return engawaY + 0.026;
    // Intermediate hinoki cedar step up to engawa
    if (x >= 4.06 && x < 4.42 && z >= -5.6 && z <= 1.4) return deckY + 0.16;
    // Sunken interior onsen soaking pool (knee-deep wading floor; <= 0.45m step back onto deck!)
    if (x > pool.minX && x < pool.maxX && z > pool.minZ && z < pool.maxZ) return -0.16;
    return deckY;
  }
  // Wide beveled granite entry step from bathhouse deck to courtyard
  if (z <= 2.66 && Math.abs(x) <= 3.6) return deckY - 0.01;
  if (z <= 3.68) return courtyardY;
  // Elevated inner sanctuary platform beneath Torii 3 + intermediate step
  if (z >= 13.75 && Math.abs(x) <= 3.6) return 0.46;
  if (z >= 13.32 && z < 13.75 && Math.abs(x) <= 2.2) return 0.40;
  // Wide stone steps from pond stepping stones up onto Shrine Terrace
  if (z >= 10.82 && z < 11.22 && Math.abs(x) <= 1.65) return sanctuaryY;
  if (z >= 10.35 && z < 10.82 && Math.abs(x) <= 1.65) return 0.24;
  if (z >= 10.6) return sanctuaryY;

  // Stepping stones across courtyard mirror koi pond
  for (let i = 0; i < archData.steppingStones.length; i++) {
    const [sx, sz, rx, rz, , topY] = archData.steppingStones[i];
    const dx = (x - sx) / (rx + 0.16);
    const dz = (z - sz) / (rz + 0.16);
    if (dx * dx + dz * dz <= 1.0) return topY;
  }
  const rawY = archData.sampleFloorY(x, z);
  return rawY < 0.0 ? -0.14 : rawY;
}

function classifySurface(x, z) {
  // Tatami mats on the raised East engawa veranda
  if (x >= 4.72 && x <= 8.04 && z >= -7.95 && z <= 1.55) return 'tatami';
  // Aged cedar engawa framing & intermediate wooden step
  if (z <= 2.2 && x >= 4.06) return 'wood';
  const gy = getKomorebiGroundHeight(x, z);
  if (gy < 0.0) return 'water';
  if (z <= 2.2 || isInsideDeckWetPatch(x, z)) return 'wet_stone';
  if (z > 2.2 && (Math.abs(x) > 3.2 && (z < 5.4 || z > 10.6))) return 'gravel';
  return 'stone';
}

function pushOutCircle(pos, cx, cz, minR) {
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const dist = Math.hypot(dx, dz);
  if (dist < minR && dist > 1e-4) {
    pos.x = cx + (dx / dist) * minR;
    pos.z = cz + (dz / dist) * minR;
  }
}

function constrainPlayerPosition(pos) {
  // Push smoothly out of solid perimeter walls
  for (let i = 0; i < archData.colliders.length; i++) {
    const [minX, maxX, minZ, maxZ] = archData.colliders[i];
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const dxL = pos.x - minX;
      const dxR = maxX - pos.x;
      const dzF = pos.z - minZ;
      const dzB = maxZ - pos.z;
      const m = Math.min(dxL, dxR, dzF, dzB);
      if (m === dxL) pos.x = minX;
      else if (m === dxR) pos.x = maxX;
      else if (m === dzF) pos.z = minZ;
      else pos.z = maxZ;
    }
  }
  // Gentle push-out around tsukubai stone water basins & Kasuga stone lanterns
  pushOutCircle(pos, -4.05,  2.75, 0.82);
  pushOutCircle(pos, -3.65, -5.45, 0.72);
  pushOutCircle(pos, -2.85, 11.45, 0.62);
  pushOutCircle(pos,  2.85, 11.45, 0.62);
}

const hideForReflection = [
  atmosphere.steamMesh,
  atmosphere.dustMotes,
  atmosphere.driftInst,
];

// 3. Zero-Chrome Full-Bleed Universal Camera UI (Entry bar + Explore + P 35mm Camera + Esc Drawer)
let ui = null;
let dockEl = null;
let tourCaptionEl = null;
let restoreHudBtn = null;

ui = createUniversalCameraUI({
  title: 'KOMOREBI',
  subtitle: 'Kyoto Onsen & Autumn Courtyard',
  canvas: renderer.domElement,
  renderer,
  scene,
  camera,
  post,
  viewpoints: VIEWPOINTS,
  exploreFov: 48,
  moveSpeed: 3.4,
  eyeHeight: 1.56,
  crouchEyeHeight: 1.04,
  flyMode: false,
  bounds: LAYOUT.bounds,
  exposureEV: post.params.exposureEV,
  sharpness: post.params.sharpness,
  giEnabled: true,
  splitX: 0.0,
  lightShafts: true,
  reflections: true,
  audioEnabled: false,
  archiveHref: './index.html',
  getGroundHeight: getKomorebiGroundHeight,
  constrainPosition: constrainPlayerPosition,
  onFootstep(pos, info) {
    const surf = classifySurface(pos.x, pos.z);
    lastFootstepSurface = surf;
    const intensity = (info.land ? 1.24 : 1.0) * (info.sprint ? 1.15 : info.crouch ? 0.50 : 0.88);
    audio.playFootstep(surf, intensity);
    if (surf === 'water') {
      water.addRipple(pos.x, pos.z, info.land ? 1.05 : 0.72);
    }
  },
  onGiToggle(enabled) {
    giEnabledFlag = Boolean(enabled);
    const p = ATMOSPHERE_PRESETS[activePresetId] || ATMOSPHERE_PRESETS.dusk;
    giIntensity = giEnabledFlag ? (p.giScale ?? 1.0) : 0.0;
  },
  onGiWipeChange(val) {
    splitX = val;
  },
  onLightShaftsToggle(enabled) {
    atmosphere.setLightShafts(enabled);
  },
  onReflectionsToggle(enabled) {
    water.setEnabled(enabled);
  },
  onAudioToggle(enabled) {
    if (enabled) {
      audio.unlock();
      audio.setMuted(false);
    } else {
      audio.setMuted(true);
    }
  },
  onModeChange(mode) {
    if (mode !== 'entry' && autoTourActive) {
      setAutoTour(false);
    }
    if (ui && dockEl) updateCompanionDockVisibility();
  },
  onViewpointChange(idx, vp) {
    if (autoTourActive) setAutoTour(false);
    if (vp?.focusDist) {
      if (ui) ui.state.focusDist = vp.focusDist;
      post.setOptions({ focusDist: vp.focusDist, dofEnabled: ui ? ui.getMode() === 'camera' : false });
    }
  },
  onCapture(filename) {
    water.renderReflection(camera, hideForReflection);
    return post.capturePNG(filename);
  },
});

// =========================================================================
// 3b. Quiet Luxury Editorial Companion Dock (Auto Tour · Atmosphere · WIRE · H)
// =========================================================================
dockEl = document.createElement('div');
dockEl.className = 'km-dock';
dockEl.setAttribute('role', 'toolbar');
dockEl.setAttribute('aria-label', 'Komorebi Showcase Controls');
dockEl.innerHTML = `
  <button type="button" class="km-btn" data-km="tour" title="Cinematic Auto Tour with Macro Bokeh DoF">
    <span class="km-dot" aria-hidden="true"></span><span>Auto tour</span>
  </button>
  <span class="km-div" aria-hidden="true"></span>
  <div class="km-seg" role="group" aria-label="Atmosphere Preset">
    <button type="button" class="km-btn active" data-preset="dusk">Dusk</button>
    <button type="button" class="km-btn" data-preset="dawn">Dawn</button>
    <button type="button" class="km-btn" data-preset="moonlit">Moonlit</button>
  </div>
  <span class="km-div" aria-hidden="true"></span>
  <button type="button" class="km-btn km-wire" data-km="wire" title="Live Wireframe Sweep (Shift+W)">WIRE</button>
  <button type="button" class="km-btn" data-km="hide" title="Hide UI (H)">H</button>
`;
document.body.appendChild(dockEl);

tourCaptionEl = document.createElement('div');
tourCaptionEl.className = 'km-tour-caption';
document.body.appendChild(tourCaptionEl);

restoreHudBtn = document.createElement('button');
restoreHudBtn.type = 'button';
restoreHudBtn.className = 'km-restore-hud';
restoreHudBtn.textContent = 'UI [H]';
document.body.appendChild(restoreHudBtn);

const tourBtn = dockEl.querySelector('[data-km="tour"]');
const wireBtn = dockEl.querySelector('[data-km="wire"]');
const hideBtn = dockEl.querySelector('[data-km="hide"]');
const presetBtns = Array.from(dockEl.querySelectorAll('[data-preset]'));

function updateCompanionDockVisibility() {
  const mode = ui.getMode();
  const hideForMode = mode === 'camera' || hudHidden;
  dockEl.classList.toggle('km-hidden', hideForMode);
  tourCaptionEl.classList.toggle('visible', autoTourActive && !hideForMode);
  restoreHudBtn.classList.toggle('visible', hudHidden);
  ui.root.classList.toggle('al-capture-hide', hudHidden);
}

function setHudHidden(hidden) {
  hudHidden = Boolean(hidden);
  updateCompanionDockVisibility();
}

function applyAtmosphere(presetId) {
  const p = ATMOSPHERE_PRESETS[presetId] || ATMOSPHERE_PRESETS.dusk;
  activePresetId = p.id;
  atmosphere.applyAtmospherePreset(p);
  water.setSunTint(p.waterSunTint);
  giIntensity = giEnabledFlag ? (p.giScale ?? 1.0) : 0.0;
  post.setOptions({
    exposureEV: p.exposureEV,
    gradeWarmth: p.gradeWarmth,
    gradeSaturation: p.gradeSaturation,
    shadowLift: p.shadowLift,
    bloomStrength: p.bloomStrength,
  });
  ui.state.exposureEV = p.exposureEV;
  for (const b of presetBtns) {
    b.classList.toggle('active', b.dataset.preset === activePresetId);
  }
}

function setAutoTour(active, stopIndex = null) {
  autoTourActive = Boolean(active);
  if (stopIndex !== null && Number.isFinite(stopIndex)) {
    tourStopIdx = ((stopIndex | 0) % AUTO_TOUR_STOPS.length + AUTO_TOUR_STOPS.length) % AUTO_TOUR_STOPS.length;
    tourStopElapsed = 0.0;
  }
  tourBtn.classList.toggle('active', autoTourActive);
  if (autoTourActive) {
    if (ui.getMode() !== 'entry') ui.setMode('entry', false);
    const stop = AUTO_TOUR_STOPS[tourStopIdx];
    tourCaptionEl.textContent = stop.label;
    post.setOptions({
      dofEnabled: Boolean(stop.dofEnabled),
      focusDist: stop.focusDist,
      aperture: stop.aperture,
      focalLengthMm: stop.focalLengthMm,
    });
  } else {
    post.setOptions({
      dofEnabled: ui.getMode() === 'camera',
      aperture: ui.state.aperture ?? 2.8,
      focalLengthMm: ui.state.focalLengthMm ?? 35,
    });
    if (camera.fov !== 48 && ui.getMode() !== 'camera') {
      camera.fov = 48;
      camera.updateProjectionMatrix();
    }
  }
  updateCompanionDockVisibility();
}

function updateAutoTour(dt) {
  if (!autoTourActive || manualCamOverride) return;
  const stop = AUTO_TOUR_STOPS[tourStopIdx];
  tourStopElapsed += dt;
  if (tourStopElapsed >= stop.duration) {
    tourStopElapsed -= stop.duration;
    tourStopIdx = (tourStopIdx + 1) % AUTO_TOUR_STOPS.length;
    const nextStop = AUTO_TOUR_STOPS[tourStopIdx];
    tourCaptionEl.textContent = nextStop.label;
    post.setOptions({
      dofEnabled: Boolean(nextStop.dofEnabled),
      aperture: nextStop.aperture,
      focalLengthMm: nextStop.focalLengthMm,
    });
  }
  const cur = AUTO_TOUR_STOPS[tourStopIdx];
  const rawT = Math.max(0, Math.min(1, tourStopElapsed / cur.duration));
  // Silky smooth cubic ease-in-out glide
  const t = rawT * rawT * (3.0 - 2.0 * rawT);

  tourFromPos.set(cur.fromPos[0], cur.fromPos[1], cur.fromPos[2]);
  tourToPos.set(cur.toPos[0], cur.toPos[1], cur.toPos[2]);
  tourFromLook.set(cur.fromLook[0], cur.fromLook[1], cur.fromLook[2]);
  tourToLook.set(cur.toLook[0], cur.toLook[1], cur.toLook[2]);

  tourCurPos.lerpVectors(tourFromPos, tourToPos, t);
  tourCurLook.lerpVectors(tourFromLook, tourToLook, t);
  // Subtle organic floating cinema breath
  tourCurPos.y += Math.sin(elapsed * 0.72) * 0.018;

  if (Math.abs(camera.fov - cur.fov) > 0.05) {
    camera.fov += (cur.fov - camera.fov) * Math.min(1, dt * 4.5);
    camera.updateProjectionMatrix();
  }
  camera.position.copy(tourCurPos);
  camera.lookAt(tourCurLook);
  camera.updateMatrixWorld(true);
  post.setFocusTarget(cur.focusDist, dt, 5.0);
}

function triggerWireInspect() {
  if (wireSweep.active) {
    wireSweep.setProgress(0.0);
  } else {
    wireSweep.triggerSweep();
  }
  wireBtn.classList.toggle('active', wireSweep.active);
}

tourBtn.addEventListener('click', () => setAutoTour(!autoTourActive));
wireBtn.addEventListener('click', () => triggerWireInspect());
hideBtn.addEventListener('click', () => setHudHidden(!hudHidden));
restoreHudBtn.addEventListener('click', () => setHudHidden(false));
for (const b of presetBtns) {
  b.addEventListener('click', () => applyAtmosphere(b.dataset.preset));
}

// Cancel Auto Tour gracefully if user grabs the canvas directly
renderer.domElement.addEventListener('pointerdown', () => {
  if (autoTourActive) setAutoTour(false);
});

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.shiftKey && (e.key === 'W' || e.key === 'w')) {
    e.preventDefault();
    triggerWireInspect();
    return;
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      setHudHidden(!hudHidden);
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      const ids = ['dusk', 'dawn', 'moonlit'];
      const next = ids[(ids.indexOf(activePresetId) + 1) % ids.length];
      applyAtmosphere(next);
    } else if (autoTourActive && ['w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'p', 'P'].includes(e.key)) {
      setAutoTour(false);
    }
  }
});

// Initialize default Golden Dusk atmosphere cleanly
applyAtmosphere('dusk');

// Handle viewport resize seamlessly
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  post.setSize(w, h);
  renderer.getDrawingBufferSize(drawBufSize);
  water.setSize(drawBufSize.x, drawBufSize.y);
}
window.addEventListener('resize', handleResize);
handleResize();

// 4. Queued 503-Proof Stream: 2K 5-Bounce C++ GI v2 Assets + 11 Sculpted Blender 4.5 .glb Hero Props!
async function loadAssets() {
  try {
    updateLoadingStatus();

    const [giBake, contactManifest, props] = await Promise.all([
      loadGIBakeV2('./assets/komorebi-v2/gi', {
        onProgress: (d, t) => {
          giDone = d;
          giTotal = t;
          updateLoadingStatus();
        },
      }),
      fetchJSONQueued('./assets/komorebi-v2/gi/contact_manifest.json')
        .catch(() => null)
        .then((m) => {
          manifestDone = 1;
          updateLoadingStatus();
          return m;
        }),
      buildKomorebiProps(scene, materials, archData, {
        onProgress: (d, t) => {
          glbDone = d;
          glbTotal = t;
          updateLoadingStatus();
        },
      }),
    ]);
    await materials.texturesReady;

    propsSystem = props;
    materials.bindGIBake(giBake);
    water.bindGIBake(giBake);
    const boundAO = props.applyContactAO(giBake.contactAO, contactManifest, volumeArchMeshes);
    atmosphere.attachLanternLights(props.lanternLights);

    isReady = true;
    renderOneFrame(0.016);
    loader.done();

    if (window.__KOMOREBI__) {
      window.__KOMOREBI__.ready = true;
      window.__KOMOREBI__.stats = {
        giMeta: giBake.meta,
        contactMeshesBound: boundAO,
        atlasStats: archData.atlasStats,
      };
    }
  } catch (err) {
    console.error('[KOMOREBI v2] Asset streaming failed:', err);
    loader.setError(`Asset load warning: ${err?.message ?? err}`);
  }
}

loadAssets();

// 5. Main 60 FPS HDR Render Loop
let elapsed = 0;
let lastNow = performance.now();
let manualCamOverride = false;

function renderOneFrame(dt) {
  elapsed += dt;
  if (!manualCamOverride) {
    if (autoTourActive) {
      updateAutoTour(dt);
    } else {
      ui.update(dt);
    }
  }

  wireSweep.update(dt, elapsed);
  wireBtn.classList.toggle('active', wireSweep.active);

  renderer.getDrawingBufferSize(drawBufSize);
  const frameState = {
    time: elapsed,
    giIntensity,
    splitX,
    width: drawBufSize.x,
    height: drawBufSize.y,
  };

  materials.update(frameState);
  water.update(elapsed, frameState);
  atmosphere.update(elapsed);
  if (propsSystem) {
    propsSystem.update(elapsed, camera.position, water.addRipple);
  }
  audio.update(elapsed, camera.position);

  // Render coplanar oblique-clipped planar mirror reflections before HDR main pass
  water.renderReflection(camera, hideForReflection);
  post.render(dt);
  // Zero-mutation diagonal wireframe CAD sweep overlay (zero GPU cost when idle!)
  wireSweep.render();
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
  lastNow = now;
  renderOneFrame(dt);
}
requestAnimationFrame(animate);

// Verification & photography automation hook
window.__KOMOREBI__ = {
  get ready() { return isReady; },
  set ready(v) { isReady = Boolean(v); },
  stats: null,
  ui,
  post,
  wireSweep,
  camera,
  scene,
  getGroundHeight: getKomorebiGroundHeight,
  getLastFootstepSurface: () => lastFootstepSurface,
  setAtmosphere(id) {
    applyAtmosphere(id);
    renderOneFrame(0.016);
  },
  setAutoTour(active, stopIdx = null, progress = 0.0) {
    manualCamOverride = false;
    setAutoTour(active, stopIdx);
    if (active && Number.isFinite(progress)) {
      const stop = AUTO_TOUR_STOPS[tourStopIdx];
      tourStopElapsed = Math.max(0, Math.min(0.99, progress)) * stop.duration;
    }
    renderOneFrame(0.016);
  },
  setWireProgress(p) {
    wireSweep.setProgress(p);
    wireBtn.classList.toggle('active', wireSweep.active);
    renderOneFrame(0.016);
  },
  triggerWireSweep() {
    wireSweep.triggerSweep();
    wireBtn.classList.toggle('active', wireSweep.active);
    renderOneFrame(0.016);
  },
  setViewpoint(idx) {
    manualCamOverride = false;
    setAutoTour(false);
    ui.setViewpoint(idx);
    renderOneFrame(0.016);
  },
  setMode(mode) {
    if (mode !== 'entry') setAutoTour(false);
    ui.setMode(mode, false);
    renderOneFrame(0.016);
  },
  setSplitX(val) {
    ui.setSplitX(val);
    renderOneFrame(0.016);
  },
  setCamera(pos, lookAt, fov = 48) {
    manualCamOverride = true;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    camera.updateMatrixWorld(true);
    renderOneFrame(0.016);
  },
  releaseCamera() {
    manualCamOverride = false;
  },
  setChromeVisible(vis) {
    setHudHidden(!vis);
  },
  renderNow() {
    renderOneFrame(0.016);
  },
};

// Standard Afterlight v3 Director QA hook for automated multi-angle / wire / atmosphere audits
window.__AFTERLIGHT_DIRECTOR__ = {
  goToView: (idx) => {
    if (idx < VIEWPOINTS.length) {
      window.__KOMOREBI__.setViewpoint(idx);
    } else {
      window.__KOMOREBI__.setAutoTour(true, idx - VIEWPOINTS.length, 0.45);
    }
  },
  setAutoTour: (on, stopIdx = null) => window.__KOMOREBI__.setAutoTour(on, stopIdx),
  setAtmosphere: (id) => window.__KOMOREBI__.setAtmosphere(id),
  setWireProgress: (p) => window.__KOMOREBI__.setWireProgress(p),
  setHudVisible: (vis) => window.__KOMOREBI__.setChromeVisible(vis),
};
