// CAUSTIC SANCTUM — Neon 4 Pure-Shader Architectural Showcase
// Flooded Brutalist Concrete Cathedral · Half-Res Planar Mirror Water · Projected Voronoi Caustics ·
// Volumetric Skylight Sunbeams · Analytical Nishita Sky + Dynamic PMREM · Zero Blender.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createSanctumTemple,
  createSanctumComposer,
  LIGHTING_MOODS
} from './temple.js';
import { createPlanarWater } from './water.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';

const sanctumLoader = createGracefulLoader({
  title: 'Caustic Sanctum',
  subtitle: 'Flooded Classical Sanctum · C++ GI',
  accent: '#f4d28b',
  bg: '#100e0b',
  bgMid: '#211c15',
  maxWaitMs: 6500
});

const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const sunSlider = document.getElementById('sun-slider');
const sunValEl = document.getElementById('sun-val');
const causticSlider = document.getElementById('caustic-slider');
const causticValEl = document.getElementById('caustic-val');
const moodButtons = Array.from(document.querySelectorAll('[data-mood]'));
const btnHideHud = document.getElementById('btn-hide-hud');
const btnGiToggle = document.getElementById('btn-gi');
const btnRipple = document.getElementById('btn-ripple');
const btnShowHudPill = document.getElementById('btn-show-hud');
const controlsDock = document.getElementById('controls-dock');
const btnDockToggle = document.getElementById('btn-dock-toggle');
const elGiSplitLabels = document.getElementById('gi-split-labels');
const statFpsEl = document.getElementById('stat-fps');
const statDrawsEl = document.getElementById('stat-draws');

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;
container.appendChild(renderer.domElement);

// --- Scene & Camera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.28, 520);
// Monumental architectural low-angle composition down the flooded nave toward the Split Monolith & Oculus
camera.position.set(-6.4, 3.65, 29.8);

// --- OrbitControls ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.4, 5.2, -6.5);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.68;
controls.zoomSpeed = 0.85;
controls.panSpeed = 0.65;
controls.minDistance = 6.0;
controls.maxDistance = 66.0;
controls.minPolarAngle = 0.24;
controls.maxPolarAngle = Math.PI * 0.488; // Never dip below water surface y = 0
controls.update();

// --- Shared Sanctum Temple, Planar Mirror Water & HalfFloat Composer ---
const temple = createSanctumTemple(renderer, scene, {
  initialMood: 'golden',
  causticIntensity: 0.25
});
const water = createPlanarWater(renderer, scene, temple);
const post = createSanctumComposer(renderer, scene, camera, {
  bloomStrength: 0.15,
  bloomRadius: 0.34,
  bloomThreshold: 1.18,
  sharpness: 0.86,
  barrel: 0.020,
  chroma: 0.0009,
  vignette: 0.24
});

// --- Pointer Raycasting onto Mirror Water Plane (y = 0) ---
const raycaster = new THREE.Raycaster();
const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointerNdc = new THREE.Vector2();
const hitPoint = new THREE.Vector3();

function spawnRippleAtClient(clientX, clientY, strength = 1.15) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  if (raycaster.ray.intersectPlane(waterPlane, hitPoint)) {
    // Clamp absurdly distant horizon hits
    if (hitPoint.lengthSq() < 160 * 160) {
      water.addRipple(hitPoint.x, hitPoint.z, strength);
      return true;
    }
  }
  return false;
}

let pointerDownPos = null;
let isPaintingRipples = false;
let lastPaintTime = 0;
let userInteracted = false;

renderer.domElement.addEventListener('pointerdown', (e) => {
  userInteracted = true;
  pointerDownPos = { x: e.clientX, y: e.clientY };

  // Shift+drag (or right-click drag) paints continuous mirror-water wake ripples!
  if (e.shiftKey || e.button === 2) {
    isPaintingRipples = true;
    controls.enabled = false;
    spawnRippleAtClient(e.clientX, e.clientY, 1.05);
    lastPaintTime = performance.now();
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!isPaintingRipples) return;
  const now = performance.now();
  if (now - lastPaintTime > 70) {
    spawnRippleAtClient(e.clientX, e.clientY, 0.85);
    lastPaintTime = now;
  }
});

window.addEventListener('pointerup', (e) => {
  if (isPaintingRipples) {
    isPaintingRipples = false;
    controls.enabled = true;
  } else if (pointerDownPos) {
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    if (dx * dx + dy * dy < 64 && e.target === renderer.domElement) {
      spawnRippleAtClient(e.clientX, e.clientY, 1.22);
    }
  }
  pointerDownPos = null;
});

window.addEventListener('pointercancel', () => {
  if (isPaintingRipples) {
    isPaintingRipples = false;
    controls.enabled = true;
  }
  pointerDownPos = null;
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

// --- HUD Controls Wiring ---
function syncMoodUI(moodKey, elevDeg) {
  for (const btn of moodButtons) {
    btn.classList.toggle('active', btn.dataset.mood === moodKey);
  }
  if (sunSlider) {
    sunSlider.value = String(Math.round(elevDeg));
  }
  if (sunValEl) {
    sunValEl.textContent = `${Math.round(elevDeg)}°`;
  }
}

for (const btn of moodButtons) {
  btn.addEventListener('click', () => {
    const moodKey = btn.dataset.mood;
    const { sunElevationDeg } = temple.setMood(moodKey, false);
    syncMoodUI(moodKey, sunElevationDeg);
    // Drop a subtle celebratory ripple in the central sanctuary when switching moods
    water.addRipple(0, 8.5, 0.95);
  });
}

if (sunSlider) {
  sunSlider.addEventListener('input', () => {
    const deg = parseFloat(sunSlider.value);
    temple.setSunElevation(deg);
    if (sunValEl) sunValEl.textContent = `${Math.round(deg)}°`;
  });
}

if (causticSlider) {
  causticSlider.addEventListener('input', () => {
    const val = parseFloat(causticSlider.value);
    temple.setCausticIntensity(val);
    if (causticValEl) causticValEl.textContent = `${Math.round(val * 100)}%`;
  });
}

if (btnRipple) {
  btnRipple.addEventListener('click', () => {
    const rx = (Math.random() - 0.5) * 14;
    const rz = -6 + Math.random() * 26;
    water.addRipple(rx, rz, 1.35);
  });
}

let hudHidden = false;
function syncGiUI() {
  const mode = temple.getGiMode();
  post.setGiSplitX(mode.splitX);
  if (btnGiToggle) {
    const cleanLabel = mode.label.replace(/\s*\[G\]\s*$/, '');
    btnGiToggle.innerHTML = `${cleanLabel}<span class="kb-hint"> [G]</span>`;
  }
  if (elGiSplitLabels) {
    elGiSplitLabels.classList.toggle('visible', mode.id === 'split' && !hudHidden);
  }
}

function setDockCollapsed(collapsed) {
  if (!controlsDock) return;
  controlsDock.classList.toggle('collapsed', collapsed);
  if (btnDockToggle) {
    btnDockToggle.setAttribute('aria-expanded', String(!collapsed));
    btnDockToggle.textContent = collapsed ? 'Controls ▴' : 'Controls ▾';
  }
}

if (btnDockToggle && controlsDock) {
  btnDockToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setDockCollapsed(!controlsDock.classList.contains('collapsed'));
  });
  controlsDock.addEventListener('pointerdown', (e) => e.stopPropagation());
  setDockCollapsed(window.innerWidth <= 768 || isCoarsePointer);
}

function toggleHud(forceState) {
  hudHidden = typeof forceState === 'boolean' ? forceState : !hudHidden;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  if (btnShowHudPill) {
    btnShowHudPill.classList.toggle('visible', hudHidden);
  }
  syncGiUI();
}

if (btnHideHud) btnHideHud.addEventListener('click', () => toggleHud(true));
if (btnShowHudPill) btnShowHudPill.addEventListener('click', () => toggleHud(false));
if (btnGiToggle) {
  btnGiToggle.addEventListener('click', () => {
    temple.cycleGiMode();
    syncGiUI();
  });
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'h') {
    toggleHud();
  } else if (k === 'g') {
    temple.cycleGiMode();
    syncGiUI();
  } else if (k === '1') {
    const res = temple.setMood('golden', false);
    syncMoodUI('golden', res.sunElevationDeg);
  } else if (k === '2') {
    const res = temple.setMood('storm', false);
    syncMoodUI('storm', res.sunElevationDeg);
  } else if (k === '3') {
    const res = temple.setMood('midnight', false);
    syncMoodUI('midnight', res.sunElevationDeg);
  } else if (k === ' ') {
    e.preventDefault();
    water.addRipple((Math.random() - 0.5) * 12, 10 + (Math.random() - 0.5) * 14, 1.35);
  }
});

// Sync initial slider & GI values
syncMoodUI('golden', LIGHTING_MOODS.golden.defaultElevation);
syncGiUI();
if (causticSlider) causticSlider.value = '0.25';
if (causticValEl) causticValEl.textContent = '25%';

// Expose clean runtime handle for automated verification & inspection
window.__sanctum = {
  temple,
  water,
  camera,
  controls,
  post,
  setDockCollapsed,
  setUserInteracted(val) {
    userInteracted = Boolean(val);
  },
  readyPromise: temple.assetsReadyPromise
};

Promise.resolve(temple.assetsReadyPromise).finally(() => {
  sanctumLoader.setProgress(0.96, 'Aligning skylight caustics…');
  sanctumLoader.done();
});

// --- Resize Handling ---
const _drawSize = new THREE.Vector2();
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  post.resize(w, h);
  water.resize();
  renderer.getDrawingBufferSize(_drawSize);
  temple.syncViewportWidth(_drawSize.x);
}
window.addEventListener('resize', handleResize);

// --- Animation Loop ---
let prevTime = performance.now();
let elapsed = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let welcomeRipplesDone = 0;
let dropletLerp = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
  prevTime = now;
  elapsed += dt;

  // Trigger two graceful opening ripples so Frame 0-3 immediately showcase live mirror acoustics
  if (welcomeRipplesDone === 0 && elapsed > 0.35) {
    water.addRipple(-1.5, 11.0, 1.15);
    welcomeRipplesDone = 1;
  } else if (welcomeRipplesDone === 1 && elapsed > 1.85) {
    water.addRipple(2.4, 3.5, 0.95);
    welcomeRipplesDone = 2;
  }

  // Gentle cinematic camera breathing drift until user orbits
  if (!userInteracted) {
    const driftAngle = Math.sin(elapsed * 0.14) * 0.14;
    camera.position.x = -6.4 + Math.sin(driftAngle) * 3.4;
    camera.position.z = 29.8 - (1.0 - Math.cos(driftAngle)) * 3.2;
    camera.position.y = 3.65 + Math.sin(elapsed * 0.24) * 0.24;
  }

  controls.update();
  // Ensure camera never dips into the water plane
  if (camera.position.y < 0.45) camera.position.y = 0.45;

  temple.update(elapsed);

  // Subtle lens raindrop beads when Storm Rain mood is active
  const targetDrop = temple.getMood().rainAmount > 0.5 ? 0.58 : 0.0;
  dropletLerp += (targetDrop - dropletLerp) * Math.min(1.0, dt * 2.5);
  post.opticsPass.uniforms.uTime.value = elapsed;
  post.opticsPass.uniforms.uDroplets.value = dropletLerp;

  // Dynamic eye-adaptation exposure matching architectural shadow/sun contrast
  const localLight = temple.sampleLocalLightFactor(camera.position);
  post.updateExposure(dt, localLight, temple.getMood().exposureBias);

  renderer.info.reset();

  // 1. Half-res planar mirror reflection pass
  water.renderReflection(camera);

  // 2. Main HalfFloat HDR + Bloom + Action-Cam ACESFilmic pass
  post.render();

  const totalCalls = renderer.info.render.calls;

  // Telemetry readout (immediate on frame 1, then updated twice per second)
  fpsFrames++;
  fpsTimer += dt;
  if (fpsFrames === 1 && statDrawsEl) {
    statDrawsEl.textContent = `${totalCalls} DRAWS`;
  }
  if (fpsTimer >= 0.5) {
    const fps = Math.round(fpsFrames / fpsTimer);
    if (statFpsEl) statFpsEl.textContent = `${fps} FPS`;
    if (statDrawsEl) statDrawsEl.textContent = `${totalCalls} DRAWS`;
    fpsFrames = 0;
    fpsTimer = 0;
  }
}

requestAnimationFrame(animate);
