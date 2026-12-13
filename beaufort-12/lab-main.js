// GLASS TIDE — Interactive Zero-Blender Ocean & Storm Sky Shader Showcase
// Shared Ocean/Sky/PMREM/Post-FX engine for Cassette No. 10 (BEAUFORT 12: STORMFOIL).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createOcean } from './ocean.js';
import { createStormSky, createRainSystem, createStormComposer } from './sky.js';
import { createBeaufortAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';

const loader = createGracefulLoader({
  title: 'Glass Tide',
  subtitle: 'Ocean & Storm Shader Lab · Pure GLSL',
  accent: '#5ff5d2',
  bg: '#060b12',
  bgMid: '#0d1d29',
  maxWaitMs: 6500,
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

const stageEl = document.getElementById('three-stage');
const hudRoot = document.getElementById('hud-root');
const hudToast = document.getElementById('hud-toast');

// Controls DOM
const sunSlider = document.getElementById('sun-slider');
const sunValEl = document.getElementById('sun-val');
const stormSlider = document.getElementById('storm-slider');
const stormValEl = document.getElementById('storm-val');
const btnLightning = document.getElementById('btn-lightning');
const btnLens = document.getElementById('btn-lens');
const btnWake = document.getElementById('btn-wake');
const btnAudio = document.getElementById('btn-audio');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');
const controlDock = document.getElementById('control-dock');
const btnDockToggle = document.getElementById('btn-dock-toggle');
const fpsBadge = document.getElementById('fps-badge');
const presetBtns = document.querySelectorAll('[data-preset]');

// --- Renderer Setup (Single-pass HalfFloat tone mapping -> NoToneMapping on renderer) ---
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
const isMobileDevice = window.matchMedia?.('(pointer: coarse)')?.matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
let currentDpr = Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.25 : 1.5);
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.4, 2200);
// Dramatic low wave-crest vantage looking diagonally toward molten sunset & backlit swells
camera.position.set(16.5, 6.4, 24.0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 7.5;
controls.maxDistance = 95.0;
controls.minPolarAngle = 0.14;
controls.maxPolarAngle = Math.PI * 0.484; // Keep lens cleanly above ocean surface
controls.target.set(0, 1.8, -6.0);
controls.update();

// --- Core Shared Hyper-Real Modules ---
const sky = createStormSky(renderer, scene, {
  sunElevationDeg: 5.5,
  sunAzimuthRad: -0.34,
  stormIntensity: 0.72,
  cloudCoverage: 0.58,
  rainIntensity: 0.35
});

const ocean = createOcean();
scene.add(ocean.mesh);

const rain = createRainSystem(900);
scene.add(rain.mesh);

const composer = createStormComposer(renderer, scene, camera);

const audio = createBeaufortAudio({ labOnly: true, startMuted: true });

// Couple lightning strikes -> thunder & wiper sweeps -> tactile wiper thump
sky.setOnLightning((dist) => {
  audio.triggerThunder(dist);
});
composer.setOnWiperSweep(() => {
  if (labState.lensRainEnabled) {
    audio.triggerWiperThump();
  }
});

// --- Lab State ---
const labState = {
  sunElevationDeg: 5.5,
  stormIntensity: 0.72,
  lensRainEnabled: false,
  lensRainBlend: 0,
  wakeCarveMode: false,
  hudHidden: false,
  userInteracted: false,
  autoDriftAngle: 0
};

function beaufortLabel(storm) {
  const bf = Math.round(4 + storm * 8);
  return `BF ${bf}`;
}

function syncUI() {
  sunSlider.value = labState.sunElevationDeg.toFixed(1);
  const deg = labState.sunElevationDeg;
  const phase = deg < -1.5 ? 'SQUALL' : deg < 10 ? 'SUNSET' : 'DAY';
  sunValEl.textContent = `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}° · ${phase}`;

  stormSlider.value = Math.round(labState.stormIntensity * 100);
  stormValEl.textContent = `${beaufortLabel(labState.stormIntensity)} · ${Math.round(labState.stormIntensity * 100)}%`;

  btnLens.classList.toggle('active', labState.lensRainEnabled);
  btnLens.setAttribute('aria-pressed', String(labState.lensRainEnabled));

  btnWake.classList.toggle('active', labState.wakeCarveMode);
  btnWake.setAttribute('aria-pressed', String(labState.wakeCarveMode));
  controls.enabled = !labState.wakeCarveMode;
  stageEl.style.cursor = labState.wakeCarveMode ? 'crosshair' : 'grab';

  const audioOn = !audio.isMuted();
  btnAudio.classList.toggle('active', audioOn);
  btnAudio.textContent = audioOn ? 'SOUND ON' : 'SOUND OFF';
}

function showToast(msg) {
  hudToast.textContent = msg;
  hudToast.classList.add('visible');
  clearTimeout(showToast._tid);
  showToast._tid = setTimeout(() => hudToast.classList.remove('visible'), 1800);
}

// --- Presets ---
const PRESETS = {
  sunset: { sun: 4.5, storm: 0.62, lens: false, label: 'Molten Sunset Swell' },
  squall: { sun: -5.2, storm: 0.98, lens: true, lightning: true, label: 'Beaufort 12 Midnight Squall' },
  dawn: { sun: 15.5, storm: 0.44, lens: false, label: 'Emerald Storm Break' }
};

presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = PRESETS[btn.dataset.preset];
    if (!p) return;
    labState.sunElevationDeg = p.sun;
    labState.stormIntensity = p.storm;
    labState.lensRainEnabled = p.lens;
    presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
    syncUI();
    if (p.lightning) {
      sky.triggerLightning(camera.position, camera.getWorldDirection(_camFwd));
    }
    showToast(p.label);
  });
});

// --- UI Event Listeners ---
sunSlider.addEventListener('input', () => {
  labState.sunElevationDeg = parseFloat(sunSlider.value);
  presetBtns.forEach((b) => b.classList.remove('active'));
  syncUI();
});

stormSlider.addEventListener('input', () => {
  labState.stormIntensity = parseFloat(stormSlider.value) / 100;
  presetBtns.forEach((b) => b.classList.remove('active'));
  syncUI();
});

btnLightning.addEventListener('click', () => {
  sky.triggerLightning(camera.position, camera.getWorldDirection(_camFwd));
});

btnLens.addEventListener('click', () => {
  labState.lensRainEnabled = !labState.lensRainEnabled;
  syncUI();
  showToast(labState.lensRainEnabled ? 'Action-Cam Rain & Wiper Active' : 'Clean Optical Lens');
});

btnWake.addEventListener('click', () => {
  labState.wakeCarveMode = !labState.wakeCarveMode;
  syncUI();
  showToast(labState.wakeCarveMode ? 'Drag Water to Carve Wake Ripples' : 'Orbit Camera Mode');
});

btnAudio.addEventListener('click', () => {
  audio.toggleMute();
  syncUI();
});

function toggleHud(forceState) {
  labState.hudHidden = typeof forceState === 'boolean' ? forceState : !labState.hudHidden;
  hudRoot.classList.toggle('hud-hidden', labState.hudHidden);
  if (btnShowHud) btnShowHud.classList.toggle('visible', labState.hudHidden);
  if (labState.hudHidden) {
    showToast(isMobileDevice || window.innerWidth <= 768 ? 'HUD Hidden — Tap Show HUD' : 'HUD Hidden — Press H to Restore');
  }
}

btnHideHud.addEventListener('click', () => toggleHud(true));
if (btnShowHud) btnShowHud.addEventListener('click', () => toggleHud(false));

function setDockCollapsed(collapsed) {
  if (!controlDock) return;
  controlDock.classList.toggle('collapsed', collapsed);
  if (btnDockToggle) {
    btnDockToggle.setAttribute('aria-expanded', String(!collapsed));
    btnDockToggle.textContent = collapsed ? 'Controls ▴' : 'Controls ▾';
  }
}

if (btnDockToggle && controlDock) {
  btnDockToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setDockCollapsed(!controlDock.classList.contains('collapsed'));
  });
  controlDock.addEventListener('pointerdown', (e) => e.stopPropagation());
  setDockCollapsed(window.innerWidth <= 768 || isMobileDevice);
}

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === 'h') {
    toggleHud();
  } else if (k === 'l') {
    labState.lensRainEnabled = !labState.lensRainEnabled;
    syncUI();
  } else if (k === ' ') {
    e.preventDefault();
    sky.triggerLightning(camera.position, camera.getWorldDirection(_camFwd));
  } else if (k === 'm') {
    audio.toggleMute();
    syncUI();
  }
});

// --- Pointer Raycast -> Ocean Surface Wake Ripples ---
const raycaster = new THREE.Raycaster();
const oceanPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointerNdc = new THREE.Vector2();
const hitPt = new THREE.Vector3();
const lastRipplePt = new THREE.Vector3(9999, 0, 9999);

let pointerDown = false;
let pointerDownPos = { x: 0, y: 0 };
let pointerMoved = false;
let lastRippleTime = -1;
let simTime = 0;

function raycastWater(clientX, clientY) {
  pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  const ok = raycaster.ray.intersectPlane(oceanPlane, hitPt);
  if (!ok) return false;
  // Limit wake impulses to visible range (< 180m from camera)
  if (hitPt.distanceTo(camera.position) > 180) return false;
  return true;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  labState.userInteracted = true;
  pointerDown = true;
  pointerMoved = false;
  pointerDownPos.x = e.clientX;
  pointerDownPos.y = e.clientY;

  const isCarve = labState.wakeCarveMode || e.shiftKey || e.button === 2;
  if (isCarve) {
    controls.enabled = false;
    if (raycastWater(e.clientX, e.clientY)) {
      ocean.addRipple(hitPt.x, hitPt.z, simTime, 1.35);
      lastRipplePt.copy(hitPt);
      lastRippleTime = simTime;
      audio.triggerRipplePlink();
    }
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!pointerDown) return;
  const dx = e.clientX - pointerDownPos.x;
  const dy = e.clientY - pointerDownPos.y;
  if (dx * dx + dy * dy > 36) pointerMoved = true;

  const isCarve = labState.wakeCarveMode || e.shiftKey || (e.buttons & 2);
  if (isCarve && simTime - lastRippleTime > 0.085) {
    if (raycastWater(e.clientX, e.clientY) && hitPt.distanceTo(lastRipplePt) > 2.2) {
      ocean.addRipple(hitPt.x, hitPt.z, simTime, 1.12);
      lastRipplePt.copy(hitPt);
      lastRippleTime = simTime;
    }
  }
});

window.addEventListener('pointerup', (e) => {
  if (pointerDown && !pointerMoved && e.target === renderer.domElement) {
    // Crisp tap/click on water drops an expanding splash ring even in Orbit mode!
    if (raycastWater(e.clientX, e.clientY)) {
      ocean.addRipple(hitPt.x, hitPt.z, simTime, 1.45);
      audio.triggerRipplePlink();
    }
  }
  pointerDown = false;
  controls.enabled = !labState.wakeCarveMode;
});

window.addEventListener('pointercancel', () => {
  pointerDown = false;
  controls.enabled = !labState.wakeCarveMode;
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

// --- Resize Handling ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.resize(w, h);
});

// Initial UI sync & subtle opening wake ripple for instant life
syncUI();
ocean.addRipple(2.5, -5.0, 0.2, 1.15);

// --- Main 60fps Loop with Adaptive DPR Guardrail ---
const _camFwd = new THREE.Vector3();
const _anchor = new THREE.Vector3();
let lastFrameMs = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let lowFpsStrikes = 0;

function animate(nowMs) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
  lastFrameMs = nowMs;
  simTime += dt;

  // Rolling FPS telemetry + automatic DPR step-down guardrail if FPS < 48
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsFrames / fpsAccum);
    fpsBadge.textContent = `${fps} FPS · ${beaufortLabel(labState.stormIntensity)}`;
    if (fps < 48 && currentDpr > 1.05) {
      lowFpsStrikes++;
      if (lowFpsStrikes >= 3) {
        currentDpr = 1.0;
        renderer.setPixelRatio(currentDpr);
        composer.resize(window.innerWidth, window.innerHeight);
      }
    } else {
      lowFpsStrikes = 0;
    }
    fpsAccum = 0;
    fpsFrames = 0;
  }

  // Gentle cinematic camera breathing until user manually orbits
  if (!labState.userInteracted) {
    labState.autoDriftAngle += dt * 0.095;
    camera.position.x = Math.sin(labState.autoDriftAngle + 0.55) * 28.0;
    camera.position.z = Math.cos(labState.autoDriftAngle + 0.55) * 28.0;
    camera.position.y = 6.2 + Math.sin(simTime * 0.42) * 1.15;
    controls.target.set(0, 1.7 + Math.sin(simTime * 0.35) * 0.4, -4.0);
  }
  controls.update();

  // Smooth lens rain transition
  const targetRainLens = labState.lensRainEnabled ? Math.max(0.55, labState.stormIntensity) : 0;
  labState.lensRainBlend += (targetRainLens - labState.lensRainBlend) * Math.min(1, dt * 4.5);

  camera.getWorldDirection(_camFwd);
  _anchor.set(camera.position.x, 0, camera.position.z);

  const effectiveRain = Math.max(
    labState.stormIntensity * 0.72,
    labState.lensRainEnabled ? 0.78 : 0
  );

  // Update sky, volumetric clouds, lightning & throttled PMREM
  const skyState = sky.update(dt, simTime, _anchor, {
    sunElevationDeg: labState.sunElevationDeg,
    stormIntensity: labState.stormIntensity,
    cloudCoverage: 0.40 + labState.stormIntensity * 0.44,
    rainIntensity: effectiveRain,
    autoLightning: labState.stormIntensity > 0.62,
    forwardDir: _camFwd
  });

  // Update 8-octave ocean shader
  ocean.update(simTime, _anchor, skyState);

  // Update 3D storm rain streaks
  rain.update(simTime, camera.position, skyState, labState.lensRainEnabled ? 0.32 : -0.15);

  // Update Action-Cam HalfFloat Post-Processing (Crepuscular God-Rays, GPU Eye-Adaptation AgX, Rain & Wiper!)
  const exposure = THREE.MathUtils.lerp(1.34, 1.02, THREE.MathUtils.smoothstep(labState.sunElevationDeg, -6, 14));
  composer.update(dt, simTime, {
    exposure,
    barrelAmount: labState.lensRainEnabled ? 0.085 : 0.032,
    chromatic: labState.lensRainEnabled ? 0.0022 : 0.0010,
    lensRain: labState.lensRainBlend,
    wiperActive: labState.lensRainBlend > 0.08,
    wiperRate: 1.55 + labState.stormIntensity * 0.55,
    lightningFlash: skyState.lightningFlash,
    skyState
  });

  // Update ambient ocean/rain Web Audio if unmuted
  audio.update(dt, {
    stormIntensity: labState.stormIntensity,
    isCockpit: labState.lensRainEnabled,
    lensRain: labState.lensRainBlend
  });

  composer.render();
}

window.__glassTide = {
  camera,
  controls,
  labState,
  ocean,
  sky,
  setDockCollapsed
};

requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
