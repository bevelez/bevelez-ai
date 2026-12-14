// Cassette No. 12: SOLSTICE VAULT — Flooded Classical Astronomical Observatory & FPV Micro-Drone Time-Trial
// 4x MSAA WebGL2 RGBA16F Optics + Circular Bokeh Macro DoF + Carved Bronze Celestial Armillary Orrery +
// Half-Res Planar Mirror Water + Dancing Water Caustics + Layered Volumetric Oculus Sunbeams +
// Live Gold/Cyan Wireframe Sweep + 60fps Auto-Tour Director Cam + 10-Gate 6-DOF FPV Drone Racing.

import * as THREE from 'three';
import {
  createSanctumTemple,
  createSanctumComposer,
  createCircuitGateMeshes,
  CIRCUIT_GATES
} from './temple.js';
import { createPlanarWater } from './water.js';
import { createCelestialObservatory } from './armillary.js';
import {
  createMicroDroneMesh,
  createDroneController,
  loadBestGhost,
  saveBestGhost,
  sampleGhostPose
} from './drone.js';
import { createSanctumAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import {
  mountMinimalHUD,
  getSavedQualityTier,
  getRecommendedPixelRatio
} from '../engine/afterlight/minimal-hud.js';

const solsticeLoader = createGracefulLoader({
  title: 'Solstice Vault',
  subtitle: 'Flooded Astronomical Observatory · C++ GI',
  accent: '#f6c978',
  bg: '#100e0b',
  bgMid: '#211c15',
  minShowMs: 120,
  maxWaitMs: 1100
});

// --- DOM References ---
const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const finishOverlay = document.getElementById('finish-overlay');
const btnLaunch = document.getElementById('btn-launch');
const btnRestartLap = document.getElementById('btn-restart-lap');
const btnFinishTour = document.getElementById('btn-finish-tour');
const btnBackTour = document.getElementById('btn-back-tour');
const btnTourToggle = document.getElementById('btn-tour');
const btnWireToggle = document.getElementById('btn-wire');
const btnModeToggle = document.getElementById('btn-mode');
const btnCamToggle = document.getElementById('btn-cam');
const btnGiToggle = document.getElementById('btn-gi');
const btnMuteToggle = document.getElementById('btn-mute');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnHideHudTop = document.getElementById('btn-hide-hud-top');
const btnShowHud = document.getElementById('btn-show-hud');
const elGiSplitLabels = document.getElementById('gi-split-labels');
const elTourCaption = document.getElementById('tour-caption');
const stopDotButtons = Array.from(document.querySelectorAll('[data-stop]'));
const moodButtons = Array.from(document.querySelectorAll('[data-mood]'));

const elTimer = document.getElementById('hud-timer');
const elBest = document.getElementById('hud-best');
const elGateCount = document.getElementById('hud-gate-count');
const elGateName = document.getElementById('hud-gate-name');
const elSpeed = document.getElementById('hud-speed');
const elAlt = document.getElementById('hud-alt');
const elSkimFill = document.getElementById('skim-meter-fill');
const elSkimBadge = document.getElementById('skim-badge');
const elModeLabel = document.getElementById('hud-mode-label');
const elCamLabel = document.getElementById('hud-cam-label');
const elGateMarker = document.getElementById('gate-marker');
const elGateMarkerDist = document.getElementById('gate-marker-dist');
const elFpvHorizon = document.getElementById('fpv-horizon');
const elFlashBanner = document.getElementById('split-flash');

// Finish summary elements
const elFinTime = document.getElementById('fin-time');
const elFinBest = document.getElementById('fin-best');
const elFinMedal = document.getElementById('fin-medal');
const elFinMedalTag = document.getElementById('fin-medal-tag');
const elFinTopSpeed = document.getElementById('fin-top-speed');
const elFinSkimSec = document.getElementById('fin-skim-sec');

// --- Renderer (Balanced 60 FPS DPR 1.5 + 2x MSAA default; Ultra DPR 2.0 + 4x MSAA via HUD Drawer) ---
let qualityTier = getSavedQualityTier();
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
renderer.setPixelRatio(qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : Math.min(getRecommendedPixelRatio('balanced'), 1.25));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = qualityTier === 'ultra';
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// --- Scene & Camera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.26, 520);

// --- Temple, Celestial Armillary Observatory, Planar Mirror Water, Circuit Gates & Adaptive MSAA Composer ---
const temple = createSanctumTemple(renderer, scene, {
  initialMood: 'golden',
  causticIntensity: 0.58
});
const observatory = createCelestialObservatory(scene, temple);
const water = createPlanarWater(renderer, scene, temple, { qualityTier });
const circuit = createCircuitGateMeshes(scene, temple);
// Keep museum observatory pure & unobstructed during Auto Tour; ignite all 10 gates instantly on Launch Flight!
circuit.setVisible(false);

const post = createSanctumComposer(renderer, scene, camera, {
  qualityTier,
  bloomStrength: 0.18,
  bloomThreshold: 1.12,
  sharpness: isCoarsePointer ? 0.26 : 0.34,
  barrel: 0.014,
  chroma: 0.0008,
  vignette: 0.26
});

// Live Architectural Wireframe Sweep (Solstice Gold #f6c978 / Celestial Cyan #72f0e4 — X or WIRE button!)
const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0xf6c978,
  secondaryHex: 0x72f0e4,
  backdropHex: 0x070a10,
  maxDist: 165.0
});

// --- Player Micro-Drone (Lit by Live C++ L1 SH Probes), Iridescent Glass Ghost & Audio ---
const drone = createDroneController(temple.colliders);
const playerDroneMesh = createMicroDroneMesh(false, temple);
playerDroneMesh.group.visible = false;
scene.add(playerDroneMesh.group);

const ghostDroneMesh = createMicroDroneMesh(true);
ghostDroneMesh.group.visible = false;
scene.add(ghostDroneMesh.group);

const GHOST_TRAIL_PTS = 28;
const ghostTrailPositions = new Float32Array(GHOST_TRAIL_PTS * 3);
const ghostTrailGeo = new THREE.BufferGeometry();
ghostTrailGeo.setAttribute('position', new THREE.BufferAttribute(ghostTrailPositions, 3));
const ghostTrailMat = new THREE.LineBasicMaterial({
  color: 0x7ef2ff,
  transparent: true,
  opacity: 0.55,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const ghostTrailLine = new THREE.Line(ghostTrailGeo, ghostTrailMat);
ghostTrailLine.frustumCulled = false;
ghostTrailLine.visible = false;
ghostTrailLine.userData.skipWireframe = true;
scene.add(ghostTrailLine);

const audio = createSanctumAudio();

// ============================================================================
// Curated 60fps Auto-Tour Director Cam Choreography (5 Museum-Grade Stops!)
// ============================================================================
const TOUR_STOPS = [
  {
    id: 'nave',
    label: '01 / 05 · MONUMENTAL NAVE & CELESTIAL ARMILLARY',
    duration: 9.0,
    fov: 60,
    barrel: 0.014,
    dof: null,
    posA: new THREE.Vector3(2.3, 2.38, 25.4),
    posB: new THREE.Vector3(-1.9, 2.26, 22.0),
    lookA: new THREE.Vector3(0.0, 5.45, -13.0),
    lookB: new THREE.Vector3(0.0, 5.15, -15.0)
  },
  {
    id: 'armillary-macro',
    label: '02 / 05 · MACRO BRONZE ARMILLARY & BOKEH CAUSTICS',
    duration: 8.5,
    fov: 42,
    barrel: 0.008,
    dof: { enabled: true, aperture: 2.0, focalLengthMm: 50.0, maxCoC: isCoarsePointer ? 12.0 : 18.0, bokehHighlight: 0.36 },
    posA: new THREE.Vector3(4.95, 5.18, -10.1),
    posB: new THREE.Vector3(-4.25, 4.78, -10.4),
    lookA: new THREE.Vector3(0.0, 4.72, -16.0),
    lookB: new THREE.Vector3(0.0, 4.66, -16.0)
  },
  {
    id: 'oculus-mirror',
    label: '03 / 05 · OCULUS SHAFTS & PLANAR MIRROR WATER',
    duration: 8.5,
    fov: 58,
    barrel: 0.014,
    dof: null,
    posA: new THREE.Vector3(-7.6, 1.38, -4.5),
    posB: new THREE.Vector3(-5.4, 1.58, -24.0),
    lookA: new THREE.Vector3(0.4, 4.35, -15.0),
    lookB: new THREE.Vector3(0.2, 4.85, -6.0)
  },
  {
    id: 'colonnade',
    label: '04 / 05 · CORINTHIAN COLONNADE & WATER CAUSTICS',
    duration: 8.5,
    fov: 52,
    barrel: 0.012,
    dof: null,
    posA: new THREE.Vector3(7.4, 2.65, 23.5),
    posB: new THREE.Vector3(5.6, 2.35, 4.2),
    lookA: new THREE.Vector3(-1.8, 3.8, -10.0),
    lookB: new THREE.Vector3(-0.4, 4.2, -16.0)
  },
  {
    id: 'panorama',
    label: '05 / 05 · HIGH OBSERVATORY GALLERY PANORAMA',
    duration: 9.0,
    fov: 55,
    barrel: 0.012,
    dof: null,
    posA: new THREE.Vector3(-5.2, 8.2, 21.8),
    posB: new THREE.Vector3(5.2, 7.8, 19.2),
    lookA: new THREE.Vector3(0.0, 4.1, -12.0),
    lookB: new THREE.Vector3(0.0, 3.9, -14.0)
  }
];

// --- Game & Tour State ---
let phase = 'tour'; // 'tour' | 'racing' | 'finished'
let camMode = 'fpv'; // 'fpv' | 'chase'
let hudHidden = false;

let tourAutoPlay = true;
let tourStopIndex = 0;
let tourStopTime = 0;
let tourUserYaw = 0;
let tourUserPitch = 0;
const tourCamPos = TOUR_STOPS[0].posA.clone();
const tourCamLook = TOUR_STOPS[0].lookA.clone();
let tourSnapNext = true;

let lapTime = 0;
let activeGateIndex = 0;
let bestGhost = loadBestGhost();
let recordedFrames = [];
let recordAccum = 0;
let topSpeedKmh = 0;
let skimTimeSec = 0;

let downwashTimer = 0;
let ambientRippleTimer = 0;
let dropletIntensity = 0;
let cameraShake = 0;
let splitFlashTimer = 0;

const chaseCamPos = new THREE.Vector3(0, 1.3, 52.2);
const chaseCamLook = new THREE.Vector3(0, 0.8, 42.0);
const prevDronePos = drone.position.clone();
const ghostPos = new THREE.Vector3();
const ghostQuat = new THREE.Quaternion();

// Pre-allocated scratch vectors
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _gateVec = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

// --- Formatting & Medals ---
function formatTime(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function getMedal(sec) {
  if (sec <= 32.0) return { rank: 'S', label: 'SOLSTICE', color: '#78f5eb' };
  if (sec <= 38.0) return { rank: 'GOLD', label: 'GOLD MEDAL', color: '#ffd36b' };
  if (sec <= 46.0) return { rank: 'SILVER', label: 'SILVER MEDAL', color: '#d8e3ed' };
  if (sec <= 58.0) return { rank: 'BRONZE', label: 'BRONZE MEDAL', color: '#e29e68' };
  return { rank: 'CLEAR', label: 'LAP COMPLETE', color: '#b4afa4' };
}

function showSplitFlash(text, isGold = true) {
  if (!elFlashBanner) return;
  elFlashBanner.textContent = text;
  elFlashBanner.style.color = isGold ? '#ffe3a3' : '#7ef5e8';
  elFlashBanner.classList.add('active');
  splitFlashTimer = 1.35;
}

function resetGhostTrailTo(pos) {
  for (let i = 0; i < GHOST_TRAIL_PTS; i++) {
    ghostTrailPositions[i * 3 + 0] = pos.x;
    ghostTrailPositions[i * 3 + 1] = pos.y;
    ghostTrailPositions[i * 3 + 2] = pos.z;
  }
  ghostTrailGeo.attributes.position.needsUpdate = true;
}

function updateBestDisplay() {
  if (!elBest) return;
  if (bestGhost && bestGhost.time) {
    const tag = bestGhost.isPacer ? 'PACER' : 'BEST';
    elBest.textContent = `${tag} ${formatTime(bestGhost.time)}`;
  } else {
    elBest.textContent = 'BEST --:--.--';
  }
}

function syncTourUI() {
  if (btnTourToggle) {
    btnTourToggle.classList.toggle('active', tourAutoPlay);
    btnTourToggle.textContent = tourAutoPlay ? 'Auto Tour' : 'Tour Paused';
  }
  const stop = TOUR_STOPS[tourStopIndex] || TOUR_STOPS[0];
  if (elTourCaption) {
    elTourCaption.textContent = stop.label;
  }
  for (const btn of stopDotButtons) {
    btn.classList.toggle('active', Number(btn.dataset.stop) === tourStopIndex);
  }
}

function syncMoodUI(moodKey) {
  for (const btn of moodButtons) {
    btn.classList.toggle('active', btn.dataset.mood === moodKey);
  }
}

function setMoodWithUI(moodKey, flash = true) {
  temple.setMood(moodKey, false);
  renderer.shadowMap.needsUpdate = true;
  syncMoodUI(moodKey);
  water.addRipple(0, -16.0, 1.15);
  water.addRipple(0, 2.0, 0.90);
  if (flash) {
    const label = moodKey === 'golden' ? 'GOLDEN HOUR' : moodKey === 'storm' ? 'STORM RAIN' : 'MIDNIGHT MOON';
    showSplitFlash(label, moodKey === 'golden');
  }
}

function setTourStop(idx, snap = false) {
  tourStopIndex = ((idx % TOUR_STOPS.length) + TOUR_STOPS.length) % TOUR_STOPS.length;
  tourStopTime = 0;
  tourUserYaw = 0;
  tourUserPitch = 0;
  if (snap) {
    tourSnapNext = true;
  }
  syncTourUI();
}

function enterTourMode(snap = false) {
  phase = 'tour';
  document.body.classList.remove('sv-racing');
  hudRoot.classList.remove('is-racing');
  container.classList.remove('racing-cursor');
  clearTouchFlightInputs();
  if (finishOverlay) finishOverlay.classList.remove('visible');
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }
  circuit.setVisible(false);
  playerDroneMesh.group.visible = false;
  ghostDroneMesh.group.visible = false;
  ghostTrailLine.visible = false;
  tourAutoPlay = true;
  if (snap) tourSnapNext = true;
  updateModeCameraUI();
  syncTourUI();
}

function updateModeCameraUI() {
  const m = drone.getMode();
  if (elModeLabel) elModeLabel.textContent = m === 'arcade' ? 'ARCADE AUTO-LEVEL' : 'PRO ACRO 6-DOF';
  if (btnModeToggle) {
    btnModeToggle.innerHTML = m === 'arcade'
      ? 'MODE: ARCADE<span class="kb-hint"> [M]</span>'
      : 'MODE: ACRO<span class="kb-hint"> [M]</span>';
  }
  if (elCamLabel) elCamLabel.textContent = camMode === 'fpv' ? 'FPV ACTION LENS' : 'MICRO-DRONE CHASE';
  if (btnCamToggle) {
    btnCamToggle.innerHTML = camMode === 'fpv'
      ? 'CAM: FPV<span class="kb-hint"> [C]</span>'
      : 'CAM: CHASE<span class="kb-hint"> [C]</span>';
  }
  if (elFpvHorizon) {
    elFpvHorizon.style.opacity = phase === 'racing' && camMode === 'fpv' && !hudHidden ? '0.68' : '0';
  }
  if (phase === 'racing') {
    post.opticsPass.uniforms.uBarrel.value = camMode === 'fpv' ? 0.072 : 0.030;
  }
}

function safeRequestPointerLock() {
  if (document.pointerLockElement === renderer.domElement) return;
  try {
    const res = renderer.domElement.requestPointerLock?.();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // pointer lock is optional; drag & arrows always work
  }
}

function startRun(requestLock = false) {
  audio.init();
  drone.reset();
  prevDronePos.copy(drone.position);
  lapTime = 0;
  activeGateIndex = 0;
  recordedFrames = [];
  recordAccum = 0;
  topSpeedKmh = 0;
  skimTimeSec = 0;
  dropletIntensity = 0;
  phase = 'racing';
  document.body.classList.add('sv-racing');
  hudRoot.classList.add('is-racing');
  container.classList.add('racing-cursor');
  clearTouchFlightInputs();
  post.setDof({ enabled: false });
  circuit.setVisible(true);

  if (finishOverlay) finishOverlay.classList.remove('visible');

  if (sampleGhostPose(bestGhost, 0, ghostPos, ghostQuat)) {
    resetGhostTrailTo(ghostPos);
  }
  if (ghostDroneMesh.ghostMat) {
    ghostDroneMesh.ghostMat.uniforms.uOpacity.value = 0.0;
  }
  ghostTrailMat.opacity = 0.0;
  ghostDroneMesh.group.visible = false;
  ghostTrailLine.visible = false;

  water.addRipple(drone.position.x, drone.position.z, 1.35);

  chaseCamPos.set(0, 1.35, 45.3);
  chaseCamLook.set(0, 0.9, 34.0);
  updateModeCameraUI();

  if (requestLock && !isCoarsePointer) {
    safeRequestPointerLock();
  }
  showSplitFlash('LAUNCH — GATE 01 AHEAD', true);
}

function completeLap() {
  phase = 'finished';
  document.body.classList.remove('sv-racing');
  hudRoot.classList.remove('is-racing');
  container.classList.remove('racing-cursor');
  clearTouchFlightInputs();
  const finalTime = lapTime;
  const isNewBest = !bestGhost || bestGhost.isPacer || finalTime < bestGhost.time;

  if (isNewBest && recordedFrames.length > 10) {
    bestGhost = saveBestGhost(finalTime, recordedFrames);
    updateBestDisplay();
  }

  audio.playLapFinish(isNewBest);
  const medal = getMedal(finalTime);

  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }

  if (elFinTime) elFinTime.textContent = formatTime(finalTime);
  if (elFinBest) elFinBest.textContent = formatTime(bestGhost.time);
  if (elFinMedal) {
    elFinMedal.textContent = medal.rank;
    elFinMedal.style.color = medal.color;
  }
  if (elFinMedalTag) {
    elFinMedalTag.textContent = isNewBest ? `${medal.label} · NEW PERSONAL BEST` : medal.label;
  }
  if (elFinTopSpeed) elFinTopSpeed.textContent = `${Math.round(topSpeedKmh)} KM/H`;
  if (elFinSkimSec) elFinSkimSec.textContent = `${skimTimeSec.toFixed(1)}s`;

  if (finishOverlay) finishOverlay.classList.add('visible');
}

function syncGiUI() {
  const mode = temple.getGiMode();
  post.setGiSplitX(mode.splitX);
  if (btnGiToggle) {
    const shortLabel = mode.id === 'full' ? 'GI: 3-BOUNCE' : mode.id === 'split' ? 'GI: SPLIT' : 'GI: DIRECT';
    btnGiToggle.innerHTML = `${shortLabel}<span class="kb-hint"> [G]</span>`;
  }
  if (elGiSplitLabels) {
    elGiSplitLabels.classList.toggle('visible', mode.id === 'split' && !hudHidden);
  }
}

function toggleHud(forceState) {
  hudHidden = typeof forceState === 'boolean' ? forceState : !hudHidden;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  if (btnShowHud) btnShowHud.classList.toggle('visible', hudHidden && phase === 'racing');
  if (minimalHud) minimalHud.toggleCleanCanvas(hudHidden);
  updateModeCameraUI();
  syncGiUI();
}

function triggerWireframeInspect() {
  if (wireSweep.active) {
    wireSweep.setProgress(0.0);
    if (btnWireToggle) btnWireToggle.classList.remove('wire-active');
    showSplitFlash('LIT OBSERVATORY VIEW', true);
  } else {
    wireSweep.triggerSweep();
    if (btnWireToggle) btnWireToggle.classList.add('wire-active');
    showSplitFlash('ARCHITECTURAL WIREFRAME SWEEP', false);
  }
}

// --- Input Wiring (Keyboard + Mouse Pointer-Lock + Tour Drag Look + Multi-Touch Virtual Stick) ---
const physicalKeys = new Set();
const touchStickKeys = new Set();
const touchButtonPointers = new Map();

function syncDroneKeys() {
  drone.keys.clear();
  for (const c of physicalKeys) drone.keys.add(c);
  for (const c of touchStickKeys) drone.keys.add(c);
  for (const entry of touchButtonPointers.values()) drone.keys.add(entry.code);
}

const elSvStick = document.getElementById('sv-stick');
const elSvKnob = document.getElementById('sv-knob');
let stickPointerId = null;
let lookPointerId = null;
let lastLookX = 0;
let lastLookY = 0;

function clearTouchFlightInputs() {
  stickPointerId = null;
  lookPointerId = null;
  touchStickKeys.clear();
  for (const entry of touchButtonPointers.values()) {
    entry.btn.classList.remove('pressed');
  }
  touchButtonPointers.clear();
  if (elSvStick) elSvStick.classList.remove('active');
  if (elSvKnob) elSvKnob.style.transform = 'translate3d(0px, 0px, 0)';
  syncDroneKeys();
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  const key = e.key.toLowerCase();

  // X -> Live Architectural Wireframe Sweep (checked FIRST so it never launches flight!)
  if (!e.ctrlKey && !e.metaKey && !e.altKey && code === 'KeyX') {
    if (e.repeat) return;
    e.preventDefault();
    triggerWireframeInspect();
    return;
  }

  if (code === 'Space' || code.startsWith('Arrow')) {
    e.preventDefault();
  }

  physicalKeys.add(code);
  syncDroneKeys();

  // Instant launch from Auto Tour on pressing W / Space / Enter (without Shift)
  if (phase === 'tour' && !e.shiftKey && !e.metaKey && !e.ctrlKey && (code === 'KeyW' || code === 'Space' || code === 'Enter')) {
    startRun(false);
    return;
  }

  if (e.repeat) return;

  if (key === 'r' && phase !== 'tour') {
    startRun(false);
  } else if (key === 't') {
    if (phase !== 'tour') {
      enterTourMode(false);
      showSplitFlash('AUTO TOUR DIRECTOR CAM', true);
    } else {
      tourAutoPlay = !tourAutoPlay;
      syncTourUI();
      showSplitFlash(tourAutoPlay ? 'AUTO TOUR RESUMED' : 'AUTO TOUR PAUSED', true);
    }
  } else if (key === 'm' && phase === 'racing') {
    drone.toggleMode();
    updateModeCameraUI();
    showSplitFlash(drone.getMode() === 'arcade' ? 'ARCADE AUTO-LEVEL' : 'PRO ACRO 6-DOF', false);
  } else if (key === 'm' && phase !== 'racing') {
    audio.toggleMute();
  } else if (key === 'c' && phase === 'racing') {
    camMode = camMode === 'fpv' ? 'chase' : 'fpv';
    updateModeCameraUI();
    showSplitFlash(camMode === 'fpv' ? 'FPV ACTION LENS' : 'EXTERNAL CHASE CAM', true);
  } else if (key === 'g') {
    const nextGi = temple.cycleGiMode();
    syncGiUI();
    showSplitFlash(nextGi.short, nextGi.id !== 'direct');
  } else if (key === 'h') {
    toggleHud();
  } else if (key === 'n') {
    const m = audio.toggleMute();
    if (btnMuteToggle) {
      btnMuteToggle.innerHTML = m
        ? 'AUDIO: OFF<span class="kb-hint"> [N]</span>'
        : 'AUDIO: ON<span class="kb-hint"> [N]</span>';
    }
  } else if (key === '1') {
    setMoodWithUI('golden', true);
  } else if (key === '2') {
    setMoodWithUI('storm', true);
  } else if (key === '3') {
    setMoodWithUI('midnight', true);
  }
});

window.addEventListener('keyup', (e) => {
  physicalKeys.delete(e.code);
  syncDroneKeys();
});

window.addEventListener('blur', () => {
  physicalKeys.clear();
  clearTouchFlightInputs();
});

// Left-thumb virtual joystick -> WASD thrust & strafe
function updateStickPointer(e) {
  if (!elSvStick) return;
  const rect = elSvStick.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = Math.max(20, rect.width * 0.36);
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > maxR) {
    dx = (dx / len) * maxR;
    dy = (dy / len) * maxR;
  }
  const nx = dx / maxR;
  const ny = -dy / maxR;
  if (elSvKnob) {
    elSvKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  }
  touchStickKeys.clear();
  if (ny > 0.22) touchStickKeys.add('KeyW');
  else if (ny < -0.22) touchStickKeys.add('KeyS');
  if (nx > 0.22) touchStickKeys.add('KeyD');
  else if (nx < -0.22) touchStickKeys.add('KeyA');
  syncDroneKeys();
}

function releaseStickPointer(pointerId) {
  if (stickPointerId !== pointerId) return;
  stickPointerId = null;
  touchStickKeys.clear();
  if (elSvStick) elSvStick.classList.remove('active');
  if (elSvKnob) elSvKnob.style.transform = 'translate3d(0px, 0px, 0)';
  syncDroneKeys();
}

if (elSvStick) {
  elSvStick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.init();
    stickPointerId = e.pointerId;
    elSvStick.classList.add('active');
    try { elSvStick.setPointerCapture(e.pointerId); } catch {}
    updateStickPointer(e);
  });
  elSvStick.addEventListener('pointermove', (e) => {
    if (stickPointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStickPointer(e);
  });
  elSvStick.addEventListener('pointerup', (e) => releaseStickPointer(e.pointerId));
  elSvStick.addEventListener('pointercancel', (e) => releaseStickPointer(e.pointerId));
  elSvStick.addEventListener('lostpointercapture', (e) => releaseStickPointer(e.pointerId));
  elSvStick.addEventListener('contextmenu', (e) => e.preventDefault());
}

const svActionBtns = document.querySelectorAll('#touch-controls [data-sv-key]');
svActionBtns.forEach((btn) => {
  const code = btn.dataset.svKey;
  const releaseBtn = (pid) => {
    const entry = touchButtonPointers.get(pid);
    if (!entry) return;
    entry.btn.classList.remove('pressed');
    touchButtonPointers.delete(pid);
    syncDroneKeys();
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.init();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    touchButtonPointers.set(e.pointerId, { code, btn });
    btn.classList.add('pressed');
    syncDroneKeys();
  });
  btn.addEventListener('pointerup', (e) => {
    e.preventDefault();
    releaseBtn(e.pointerId);
  });
  btn.addEventListener('pointercancel', (e) => releaseBtn(e.pointerId));
  btn.addEventListener('lostpointercapture', (e) => releaseBtn(e.pointerId));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

// Canvas pointer interaction: gentle lookaround + water ripple in Auto Tour; FPV steer in Racing!
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.init();
  if (phase === 'tour') {
    lookPointerId = e.pointerId;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    water.addRipple((Math.random() - 0.5) * 8.0, -8.0 + (Math.random() - 0.5) * 14.0, 1.05);
    return;
  }
  if (phase === 'racing') {
    if (e.pointerType === 'mouse' && document.pointerLockElement !== renderer.domElement) {
      lookPointerId = e.pointerId;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      safeRequestPointerLock();
    } else if (lookPointerId === null) {
      lookPointerId = e.pointerId;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
    }
  }
});

window.addEventListener('pointermove', (e) => {
  if (stickPointerId === e.pointerId) {
    updateStickPointer(e);
    return;
  }
  if (phase === 'tour' && lookPointerId === e.pointerId) {
    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    if (tourAutoPlay && (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5)) {
      tourAutoPlay = false;
      syncTourUI();
    }
    tourUserYaw = THREE.MathUtils.clamp(tourUserYaw - dx * 0.0045, -0.85, 0.85);
    tourUserPitch = THREE.MathUtils.clamp(tourUserPitch - dy * 0.0032, -0.32, 0.42);
    return;
  }
  if (phase !== 'racing') return;
  if (e.pointerType === 'mouse' && document.pointerLockElement === renderer.domElement) {
    drone.addMouseDelta(e.movementX, e.movementY);
  } else if (lookPointerId === e.pointerId) {
    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    const sens = e.pointerType === 'touch' ? 1.9 : 1.45;
    drone.addMouseDelta(dx * sens, dy * sens);
  }
});

window.addEventListener('pointerup', (e) => {
  if (lookPointerId === e.pointerId) lookPointerId = null;
  releaseStickPointer(e.pointerId);
  const entry = touchButtonPointers.get(e.pointerId);
  if (entry) {
    entry.btn.classList.remove('pressed');
    touchButtonPointers.delete(e.pointerId);
    syncDroneKeys();
  }
});

window.addEventListener('pointercancel', (e) => {
  if (lookPointerId === e.pointerId) lookPointerId = null;
  releaseStickPointer(e.pointerId);
  const entry = touchButtonPointers.get(e.pointerId);
  if (entry) {
    entry.btn.classList.remove('pressed');
    touchButtonPointers.delete(e.pointerId);
    syncDroneKeys();
  }
});

// --- Editorial Dock & HUD Button Listeners ---
if (btnLaunch) btnLaunch.addEventListener('click', () => startRun(!isCoarsePointer));
if (btnRestartLap) btnRestartLap.addEventListener('click', () => startRun(!isCoarsePointer));
if (btnFinishTour) btnFinishTour.addEventListener('click', () => enterTourMode(true));
if (btnBackTour) btnBackTour.addEventListener('click', () => enterTourMode(false));

if (btnTourToggle) {
  btnTourToggle.addEventListener('click', () => {
    tourAutoPlay = !tourAutoPlay;
    syncTourUI();
  });
}

for (const btn of stopDotButtons) {
  btn.addEventListener('click', () => {
    tourAutoPlay = false;
    setTourStop(Number(btn.dataset.stop), false);
    syncTourUI();
  });
}

for (const btn of moodButtons) {
  btn.addEventListener('click', () => {
    setMoodWithUI(btn.dataset.mood, true);
  });
}

if (btnWireToggle) {
  btnWireToggle.addEventListener('click', () => triggerWireframeInspect());
}

if (btnModeToggle) {
  btnModeToggle.addEventListener('click', () => {
    drone.toggleMode();
    updateModeCameraUI();
  });
}
if (btnCamToggle) {
  btnCamToggle.addEventListener('click', () => {
    camMode = camMode === 'fpv' ? 'chase' : 'fpv';
    updateModeCameraUI();
  });
}
if (btnGiToggle) {
  btnGiToggle.addEventListener('click', () => {
    const nextGi = temple.cycleGiMode();
    syncGiUI();
    showSplitFlash(nextGi.short, nextGi.id !== 'direct');
  });
}
if (btnMuteToggle) {
  btnMuteToggle.addEventListener('click', () => {
    const m = audio.toggleMute();
    btnMuteToggle.innerHTML = m
      ? 'AUDIO: OFF<span class="kb-hint"> [N]</span>'
      : 'AUDIO: ON<span class="kb-hint"> [N]</span>';
  });
}
if (btnHideHud) btnHideHud.addEventListener('click', () => toggleHud(true));
if (btnHideHudTop) btnHideHudTop.addEventListener('click', () => toggleHud(true));
if (btnShowHud) btnShowHud.addEventListener('click', () => toggleHud(false));

// --- Gate Crossing Check (Swept segment distance so high-speed flight never misses) ---
function checkGateCrossing(prevPos, currPos) {
  const gate = CIRCUIT_GATES[activeGateIndex];
  if (!gate) return;
  _gateVec.set(gate.pos[0], gate.pos[1], gate.pos[2]);

  const abX = currPos.x - prevPos.x;
  const abY = currPos.y - prevPos.y;
  const abZ = currPos.z - prevPos.z;
  const abLenSq = abX * abX + abY * abY + abZ * abZ;
  let t = 0;
  if (abLenSq > 1e-6) {
    t = ((_gateVec.x - prevPos.x) * abX + (_gateVec.y - prevPos.y) * abY + (_gateVec.z - prevPos.z) * abZ) / abLenSq;
    t = Math.max(0, Math.min(1, t));
  }
  const cx = prevPos.x + abX * t;
  const cy = prevPos.y + abY * t;
  const cz = prevPos.z + abZ * t;
  const dist = Math.hypot(cx - _gateVec.x, cy - _gateVec.y, cz - _gateVec.z);

  if (dist <= gate.radius + 1.25) {
    audio.playGateChime(activeGateIndex);
    activeGateIndex++;

    if (activeGateIndex >= CIRCUIT_GATES.length) {
      completeLap();
    } else {
      const nextG = CIRCUIT_GATES[activeGateIndex];
      showSplitFlash(`GATE ${String(activeGateIndex).padStart(2, '0')} CLEAR · ${nextG.name}`, true);
    }
  }
}

// --- Screen-Space 3D Next-Gate Diamond Marker (Strictly Racing Mode Only!) ---
function updateNextGateMarker() {
  if (!elGateMarker) return;
  if (hudHidden || phase !== 'racing') {
    elGateMarker.style.opacity = '0';
    return;
  }

  const gate = CIRCUIT_GATES[Math.min(activeGateIndex, CIRCUIT_GATES.length - 1)];
  _projVec.set(gate.pos[0], gate.pos[1], gate.pos[2]);
  const distM = _projVec.distanceTo(drone.position);
  _projVec.project(camera);

  const w = window.innerWidth;
  const h = window.innerHeight;
  let sx = (_projVec.x * 0.5 + 0.5) * w;
  let sy = (-_projVec.y * 0.5 + 0.5) * h;

  const behind = _projVec.z > 1.0;
  if (behind) {
    sx = w - sx;
    sy = h - 38;
  }
  const margin = 46;
  const clampedX = Math.max(margin, Math.min(w - margin, sx));
  const clampedY = Math.max(margin + 24, Math.min(h - margin, sy));

  elGateMarker.style.opacity = '1';
  elGateMarker.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
  if (elGateMarkerDist) {
    elGateMarkerDist.textContent = `${Math.round(distM)}M`;
  }
}

// --- Resize & Quality Tier Handling ---
const _drawSize = new THREE.Vector2();
function applyQualityTier(nextTier, dpr) {
  qualityTier = nextTier === 'ultra' ? 'ultra' : 'balanced';
  const targetDpr = qualityTier === 'ultra'
    ? (dpr ?? getRecommendedPixelRatio('ultra'))
    : Math.min(dpr ?? getRecommendedPixelRatio('balanced'), 1.25);
  renderer.shadowMap.autoUpdate = qualityTier === 'ultra';
  renderer.shadowMap.needsUpdate = true;
  post.setQuality(qualityTier, targetDpr);
  water.setQuality(qualityTier);
  renderer.getDrawingBufferSize(_drawSize);
  temple.syncViewportWidth(_drawSize.x);
}

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const targetDpr = qualityTier === 'ultra'
    ? getRecommendedPixelRatio('ultra')
    : Math.min(getRecommendedPixelRatio('balanced'), 1.25);
  post.resize(w, h, targetDpr);
  water.resize();
  renderer.getDrawingBufferSize(_drawSize);
  temple.syncViewportWidth(_drawSize.x);
}
window.addEventListener('resize', handleResize);

// Mount Radical Minimalist Afterlight HUD (95-100% pure canvas in Tour mode + Quality/Sound/Viewpoints Drawer)
const MOOD_CYCLE = ['golden', 'storm', 'midnight'];
const minimalHud = mountMinimalHUD({
  title: 'Solstice Vault',
  eyebrow: 'NO. XII · ASTRONOMICAL OBSERVATORY',
  backHref: './vault.html',
  backLabel: 'Archive',
  renderBack: true,
  renderTitle: true,
  ctaLabel: 'Launch Flight',
  onCta: () => startRun(false),
  hints: 'W Launch · 1–3 Light · G GI · X Wire · M Sound · H Hide',
  viewpoints: [
    { label: 'Nave', onSelect: () => { tourAutoPlay = false; setTourStop(0, false); } },
    { label: 'Armillary', onSelect: () => { tourAutoPlay = false; setTourStop(1, false); } },
    { label: 'Oculus', onSelect: () => { tourAutoPlay = false; setTourStop(2, false); } },
    { label: 'Colonnade', onSelect: () => { tourAutoPlay = false; setTourStop(3, false); } },
    { label: 'Gallery', onSelect: () => { tourAutoPlay = false; setTourStop(4, false); } }
  ],
  onQualityChange: (tier, dpr) => applyQualityTier(tier, dpr),
  onSoundToggle: () => audio.toggleMute(),
  onWireframeToggle: () => triggerWireframeInspect(),
  extraActions: [
    {
      label: 'Atmosphere',
      badge: 'Golden',
      onClick: (btn) => {
        const curIdx = MOOD_CYCLE.indexOf(temple.getMood().id);
        const nextId = MOOD_CYCLE[(curIdx + 1) % MOOD_CYCLE.length];
        setMoodWithUI(nextId, true);
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = nextId.charAt(0).toUpperCase() + nextId.slice(1);
      }
    },
    {
      label: 'GI Mode',
      badge: '3-Bounce',
      onClick: (btn) => {
        const nextGi = temple.cycleGiMode();
        syncGiUI();
        showSplitFlash(nextGi.short, nextGi.id !== 'direct');
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = nextGi.id === 'full' ? '3-Bounce' : nextGi.id === 'split' ? 'Split' : 'Direct';
      }
    },
    {
      label: 'Auto Tour',
      badge: 'On',
      onClick: (btn) => {
        tourAutoPlay = !tourAutoPlay;
        syncTourUI();
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = tourAutoPlay ? 'On' : 'Paused';
      }
    }
  ],
  bindCleanCanvasKey: false
});

// Init UI state
updateBestDisplay();
updateModeCameraUI();
syncGiUI();
syncTourUI();
syncMoodUI('golden');

// Seed graceful opening concentric water ripples around the Celestial Armillary & Central Rotunda
water.addRipple(0.0, -16.0, 1.05);
water.addRipple(0.0, 4.0, 0.88);

// Expose clean runtime handle for automated verification & inspection
window.__solstice = {
  temple,
  observatory,
  water,
  drone,
  camera,
  playerDroneMesh,
  post,
  wireSweep,
  startRun,
  enterTourMode,
  setTourStop: (idx, snap = true) => {
    enterTourMode(false);
    tourAutoPlay = false;
    setTourStop(idx, snap);
  },
  isAutoTourActive: () => tourAutoPlay,
  setMood: (id) => setMoodWithUI(id, false),
  setWireProgress: (p) => {
    wireSweep.setProgress(p);
    if (btnWireToggle) btnWireToggle.classList.toggle('wire-active', wireSweep.active);
  },
  triggerWireSweep: triggerWireframeInspect,
  getPhase: () => phase,
  setCamMode(next) {
    camMode = next === 'chase' ? 'chase' : 'fpv';
    updateModeCameraUI();
  },
  readyPromise: Promise.all([
    temple.assetsReadyPromise,
    observatory.readyPromise,
    playerDroneMesh.readyPromise,
    ghostDroneMesh.readyPromise
  ])
};

// Fast, resilient preloader dismiss (< 0.8s): never block first paint on background drone/secondary GLBs!
const fastRevealTimer = setTimeout(() => {
  solsticeLoader.setProgress(0.96, 'Entering Solstice Vault…');
  solsticeLoader.done();
}, 750);

Promise.allSettled([
  temple.giReadyPromise,
  observatory.armillaryReadyPromise
]).then(() => {
  clearTimeout(fastRevealTimer);
  solsticeLoader.setProgress(0.98, 'Aligning celestial armillary & caustics…');
  solsticeLoader.done();
});

// --- Main Animation Loop ---
let prevTime = performance.now();
let elapsed = 0;
let shadowTick = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
  prevTime = now;
  elapsed += dt;
  shadowTick++;
  if (qualityTier !== 'ultra' && (shadowTick % 4 === 0 || shadowTick <= 3)) {
    renderer.shadowMap.needsUpdate = true;
  }

  // 1. Step 6-DOF Drone Physics
  prevDronePos.copy(drone.position);
  const isFlying = phase === 'racing';
  const { impact, speed } = drone.step(dt, isFlying, elapsed);

  if (impact > 0.14 && isFlying) {
    cameraShake = Math.min(1.0, cameraShake + impact * 0.75);
    audio.playImpact(impact);
  }
  cameraShake = Math.max(0, cameraShake - dt * 3.4);

  playerDroneMesh.group.position.copy(drone.position);
  playerDroneMesh.group.quaternion.copy(drone.quaternion);
  playerDroneMesh.updateVisuals(dt, drone.getThrottle(), elapsed, drone.isSkimming(), speed);

  // 2. Lap Timing, Gate Crossing, Ghost Recording & Ghost Playback (Racing Mode)
  if (phase === 'racing') {
    lapTime += dt;
    const speedKmh = speed * 3.6;
    if (speedKmh > topSpeedKmh) topSpeedKmh = speedKmh;
    if (drone.isSkimming()) skimTimeSec += dt;

    recordAccum += dt;
    if (recordAccum >= 0.05) {
      recordAccum -= 0.05;
      recordedFrames.push([
        Number(lapTime.toFixed(3)),
        Number(drone.position.x.toFixed(3)),
        Number(drone.position.y.toFixed(3)),
        Number(drone.position.z.toFixed(3)),
        Number(drone.quaternion.x.toFixed(4)),
        Number(drone.quaternion.y.toFixed(4)),
        Number(drone.quaternion.z.toFixed(4)),
        Number(drone.quaternion.w.toFixed(4))
      ]);
    }

    checkGateCrossing(prevDronePos, drone.position);

    if (bestGhost && sampleGhostPose(bestGhost, lapTime, ghostPos, ghostQuat)) {
      const launchRamp = THREE.MathUtils.clamp((lapTime - 0.45) / 0.75, 0.0, 1.0);
      const camGap = ghostPos.distanceTo(camera.position);
      const proximityFade = THREE.MathUtils.smoothstep(camGap, 2.2, 5.2);
      const ghostVis = launchRamp * proximityFade;

      if (ghostDroneMesh.ghostMat) {
        ghostDroneMesh.ghostMat.uniforms.uOpacity.value = launchRamp;
      }
      ghostTrailMat.opacity = 0.52 * ghostVis;
      const showGhost = ghostVis > 0.015;
      ghostDroneMesh.group.visible = showGhost;
      ghostTrailLine.visible = showGhost;

      ghostDroneMesh.group.position.copy(ghostPos);
      ghostDroneMesh.group.quaternion.copy(ghostQuat);
      ghostDroneMesh.updateVisuals(dt, 0.75, elapsed, true);

      for (let i = GHOST_TRAIL_PTS - 1; i > 0; i--) {
        ghostTrailPositions[i * 3 + 0] = ghostTrailPositions[(i - 1) * 3 + 0];
        ghostTrailPositions[i * 3 + 1] = ghostTrailPositions[(i - 1) * 3 + 1];
        ghostTrailPositions[i * 3 + 2] = ghostTrailPositions[(i - 1) * 3 + 2];
      }
      ghostTrailPositions[0] = ghostPos.x;
      ghostTrailPositions[1] = ghostPos.y;
      ghostTrailPositions[2] = ghostPos.z;
      ghostTrailGeo.attributes.position.needsUpdate = true;
    }
  } else {
    ghostDroneMesh.group.visible = false;
    ghostTrailLine.visible = false;
  }

  // 3. Water Ripples (Ambient Sanctuary Heartbeat in Tour + Rotor Downwash in Racing)
  const alt = drone.position.y;
  if (phase === 'racing') {
    downwashTimer += dt;
    if (alt < 1.55 && downwashTimer >= 0.115) {
      downwashTimer = 0;
      const altStrength = THREE.MathUtils.clamp((1.55 - alt) / 1.15, 0.2, 1.0);
      const velBoost = THREE.MathUtils.clamp(0.6 + speed / 22.0, 0.6, 1.45);
      water.addRipple(drone.position.x, drone.position.z, altStrength * velBoost);
    }
  } else {
    ambientRippleTimer += dt;
    if (ambientRippleTimer >= 2.25) {
      ambientRippleTimer = 0;
      const a = elapsed * 0.7;
      water.addRipple(Math.cos(a) * 4.2, -16.0 + Math.sin(a) * 4.2, 0.72);
    }
  }

  const moodRain = temple.getMood().rainAmount > 0.5 ? 0.42 : 0.0;
  const targetDrop = phase === 'racing' ? Math.max(moodRain, drone.getSkimFactor() * 0.92) : moodRain * 0.65;
  const dropRate = targetDrop > dropletIntensity ? 6.5 : 1.4;
  dropletIntensity += (targetDrop - dropletIntensity) * Math.min(1, dt * dropRate);

  // 4. Camera Rig (60fps Auto-Tour Director Cam <-> FPV / Chase Racing Rig)
  if (phase === 'tour') {
    playerDroneMesh.group.visible = false;
    const stop = TOUR_STOPS[tourStopIndex] || TOUR_STOPS[0];
    if (tourAutoPlay) {
      tourStopTime += dt;
      if (tourStopTime >= stop.duration) {
        tourStopTime = 0;
        tourStopIndex = (tourStopIndex + 1) % TOUR_STOPS.length;
        syncTourUI();
      }
    }

    const activeStop = TOUR_STOPS[tourStopIndex];
    const uRaw = THREE.MathUtils.clamp(tourStopTime / activeStop.duration, 0, 1);
    const uSmooth = uRaw * uRaw * (3 - 2 * uRaw);

    _targetPos.lerpVectors(activeStop.posA, activeStop.posB, uSmooth);
    _targetLook.lerpVectors(activeStop.lookA, activeStop.lookB, uSmooth);

    // Subtle organic handheld/dolly breath + gentle user drag look offset
    _targetPos.y += Math.sin(elapsed * 0.55) * 0.08;
    if (Math.abs(tourUserYaw) > 0.001 || Math.abs(tourUserPitch) > 0.001) {
      const lookVec = _fwd.copy(_targetLook).sub(_targetPos);
      lookVec.applyAxisAngle(_up.set(0, 1, 0), tourUserYaw);
      lookVec.y += tourUserPitch * lookVec.length() * 0.55;
      _targetLook.copy(_targetPos).add(lookVec);
      if (lookPointerId === null && tourAutoPlay) {
        tourUserYaw *= Math.exp(-dt * 1.4);
        tourUserPitch *= Math.exp(-dt * 1.4);
      }
    }

    if (tourSnapNext) {
      tourCamPos.copy(_targetPos);
      tourCamLook.copy(_targetLook);
      camera.fov = activeStop.fov;
      tourSnapNext = false;
    } else {
      const camLerp = 1.0 - Math.exp(-dt * 2.4);
      tourCamPos.lerp(_targetPos, camLerp);
      tourCamLook.lerp(_targetLook, camLerp);
      camera.fov += (activeStop.fov - camera.fov) * (1.0 - Math.exp(-dt * 3.0));
    }

    camera.position.copy(tourCamPos);
    camera.lookAt(tourCamLook);
    camera.updateProjectionMatrix();

    post.opticsPass.uniforms.uBarrel.value = activeStop.barrel;
    if (activeStop.dof && activeStop.dof.enabled) {
      const focusD = camera.position.distanceTo(observatory.heroCenter);
      post.setDof({
        enabled: true,
        focusDist: focusD,
        aperture: activeStop.dof.aperture,
        focalLengthMm: activeStop.dof.focalLengthMm,
        maxCoC: activeStop.dof.maxCoC,
        bokehHighlight: activeStop.dof.bokehHighlight
      });
    } else {
      post.setDof({ enabled: false });
    }
  } else {
    post.setDof({ enabled: false });
    const targetFov = camMode === 'fpv'
      ? THREE.MathUtils.clamp(76 + (speed / 36) * 16 + (drone.isBoosting() ? 7 : 0), 76, 98)
      : THREE.MathUtils.clamp(66 + (speed / 36) * 12 + (drone.isBoosting() ? 5 : 0), 66, 84);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7.5);
    camera.updateProjectionMatrix();

    if (camMode === 'fpv') {
      playerDroneMesh.group.visible = false;
      camera.position.copy(drone.position);
      camera.position.y += 0.07;

      if (cameraShake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * cameraShake * 0.12;
        camera.position.y += (Math.random() - 0.5) * cameraShake * 0.12;
      }
      camera.quaternion.copy(drone.quaternion);
      if (drone.getMode() === 'acro') {
        camera.rotateX(THREE.MathUtils.degToRad(18));
      }
    } else {
      playerDroneMesh.group.visible = true;
      _fwd.set(0, 0, -1).applyQuaternion(drone.quaternion).normalize();
      _up.set(0, 1, 0);

      _targetPos.copy(drone.position).addScaledVector(_fwd, -2.32).addScaledVector(_up, 0.72);
      if (_targetPos.y < 0.36) _targetPos.y = 0.36;
      chaseCamPos.lerp(_targetPos, Math.min(1, dt * 11.5));
      _targetPos.copy(drone.position).addScaledVector(_fwd, 5.5);
      chaseCamLook.lerp(_targetPos, Math.min(1, dt * 14.0));

      camera.position.copy(chaseCamPos);
      if (cameraShake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * cameraShake * 0.15;
        camera.position.y += (Math.random() - 0.5) * cameraShake * 0.15;
      }
      camera.lookAt(chaseCamLook);
    }
  }

  if (camera.position.y < 0.26) camera.position.y = 0.26;

  // 5. Update Temple, Celestial Observatory, Gates, Wireframe Sweep, Audio & Post-FX
  temple.update(elapsed);
  observatory.update(elapsed, temple.getMood().id);
  if (phase === 'racing') {
    circuit.updateGateVisuals(Math.min(activeGateIndex, CIRCUIT_GATES.length - 1), elapsed);
  }
  wireSweep.update(dt, elapsed);
  if (btnWireToggle && !wireSweep.active && btnWireToggle.classList.contains('wire-active')) {
    btnWireToggle.classList.remove('wire-active');
  }

  audio.update({
    throttle: drone.getThrottle(),
    speed,
    skimFactor: drone.getSkimFactor(),
    angularStress: drone.getAngularStress(),
    isBoosting: drone.isBoosting(),
    active: phase === 'racing'
  });

  const localLight = temple.sampleLocalLightFactor(camera.position);
  post.updateExposure(dt, localLight, temple.getMood().exposureBias);

  post.opticsPass.uniforms.uTime.value = elapsed;
  post.opticsPass.uniforms.uDroplets.value = dropletIntensity;
  post.opticsPass.uniforms.uSpeedBoost.value = phase === 'racing'
    ? THREE.MathUtils.clamp((speed - 18) / 22, 0, 1) * 0.65 + (drone.isBoosting() ? 0.55 : 0)
    : 0.0;

  // 6. Render Planar Mirror Reflection + 4x MSAA / DoF HDR Optics + Live Wireframe Sweep
  water.renderReflection(camera, [ghostTrailLine]);
  post.render();
  wireSweep.render();

  // 7. Update Racing Telemetry HUD
  if (phase === 'racing') {
    if (elTimer) elTimer.textContent = formatTime(lapTime);
    if (elGateCount) {
      const shownGate = Math.min(activeGateIndex + 1, CIRCUIT_GATES.length);
      elGateCount.textContent = `${String(shownGate).padStart(2, '0')} / ${CIRCUIT_GATES.length}`;
    }
    if (elGateName) {
      const g = CIRCUIT_GATES[Math.min(activeGateIndex, CIRCUIT_GATES.length - 1)];
      elGateName.textContent = g ? g.name : 'COMPLETE';
    }
    if (elSpeed) elSpeed.textContent = `${String(Math.round(speed * 3.6)).padStart(3, '0')}`;
    if (elAlt) elAlt.textContent = `${alt.toFixed(1)}M`;
    if (elSkimFill) elSkimFill.style.width = `${Math.round(drone.getSkimBoostEnergy() * 100)}%`;
    if (elSkimBadge) {
      elSkimBadge.classList.toggle('active', drone.isSkimming() || drone.isBoosting());
      elSkimBadge.textContent = drone.isBoosting()
        ? 'AFTERBURNER SURGE'
        : drone.isSkimming()
          ? 'SURFACE-SKIM BOOST +'
          : 'SKIM < 1.4M TO CHARGE';
    }

    if (elFpvHorizon && camMode === 'fpv') {
      _euler.setFromQuaternion(camera.quaternion, 'YXZ');
      const rollDeg = THREE.MathUtils.radToDeg(-_euler.z);
      const pitchPx = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(_euler.x) * 1.4, -42, 42);
      elFpvHorizon.style.transform = `translate(-50%, -50%) translateY(${pitchPx.toFixed(1)}px) rotate(${rollDeg.toFixed(1)}deg)`;
    }
  }

  if (splitFlashTimer > 0) {
    splitFlashTimer -= dt;
    if (splitFlashTimer <= 0 && elFlashBanner) {
      elFlashBanner.classList.remove('active');
    }
  }

  updateNextGateMarker();
}

requestAnimationFrame(animate);
