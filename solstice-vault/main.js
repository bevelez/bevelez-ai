// Cassette No. 12: SOLSTICE VAULT — Flooded-Brutalist FPV Micro-Drone Time-Trial
// Shared Zero-Blender Temple + Half-Res Planar Mirror Water + Projected Voronoi Caustics +
// 6-DOF Drone Physics (Arcade Auto-Level <-> Pro Acro) + Best-Lap Iridescent Glass Ghost +
// Cathedral Reverb Web Audio + HalfFloat Action-Cam Post-Processing.

import * as THREE from 'three';
import {
  createSanctumTemple,
  createSanctumComposer,
  createCircuitGateMeshes,
  CIRCUIT_GATES
} from './temple.js';
import { createPlanarWater } from './water.js';
import {
  createMicroDroneMesh,
  createDroneController,
  loadBestGhost,
  saveBestGhost,
  sampleGhostPose
} from './drone.js';
import { createSanctumAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';

const solsticeLoader = createGracefulLoader({
  title: 'Solstice Vault',
  subtitle: 'Flooded Classical Sanctum · C++ GI',
  accent: '#f4d28b',
  bg: '#100e0b',
  bgMid: '#211c15',
  maxWaitMs: 6500
});

// --- DOM References ---
const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const launchBanner = document.getElementById('launch-banner');
const finishOverlay = document.getElementById('finish-overlay');
const btnLaunch = document.getElementById('btn-launch');
const btnRestartLap = document.getElementById('btn-restart-lap');
const btnModeToggle = document.getElementById('btn-mode');
const btnCamToggle = document.getElementById('btn-cam');
const btnGiToggle = document.getElementById('btn-gi');
const btnMuteToggle = document.getElementById('btn-mute');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');
const elGiSplitLabels = document.getElementById('gi-split-labels');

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
container.appendChild(renderer.domElement);

// --- Scene & Camera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.26, 520);

// --- Temple, Planar Mirror Water, Gates & HalfFloat Action-Cam Composer ---
const temple = createSanctumTemple(renderer, scene, {
  initialMood: 'golden',
  causticIntensity: 0.25
});
const water = createPlanarWater(renderer, scene, temple);
const circuit = createCircuitGateMeshes(scene, temple);
const post = createSanctumComposer(renderer, scene, camera, {
  bloomStrength: 0.16,
  bloomRadius: 0.34,
  bloomThreshold: 1.18,
  sharpness: 0.84,
  barrel: 0.088,
  chroma: 0.0016,
  vignette: 0.30
});

// --- Player Micro-Drone (Lit by Live C++ L1 SH Probes), Iridescent Glass Ghost & Audio ---
const drone = createDroneController(temple.colliders);
const playerDroneMesh = createMicroDroneMesh(false, temple);
scene.add(playerDroneMesh.group);

const ghostDroneMesh = createMicroDroneMesh(true);
scene.add(ghostDroneMesh.group);

// Translucent iridescent wake ribbon trailing behind the Best-Lap Ghost Drone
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
scene.add(ghostTrailLine);

const audio = createSanctumAudio();

// --- Game State ---
let phase = 'hover'; // 'hover' | 'racing' | 'finished'
let camMode = 'fpv'; // 'fpv' | 'chase'
let hudHidden = false;

let lapTime = 0;
let activeGateIndex = 0;
let bestGhost = loadBestGhost();
let recordedFrames = [];
let recordAccum = 0;
let topSpeedKmh = 0;
let skimTimeSec = 0;

let downwashTimer = 0;
let dropletIntensity = 0;
let cameraShake = 0;
let splitFlashTimer = 0;

// Smooth chase camera state
const chaseCamPos = new THREE.Vector3(0, 1.3, 52.2);
const chaseCamLook = new THREE.Vector3(0, 0.8, 42.0);
const prevDronePos = drone.position.clone();
const ghostPos = new THREE.Vector3();
const ghostQuat = new THREE.Quaternion();

// Pre-allocated scratch vectors
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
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
  splitFlashTimer = 1.25;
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
    elFpvHorizon.style.opacity = camMode === 'fpv' && !hudHidden ? '0.68' : '0';
  }
  post.opticsPass.uniforms.uBarrel.value = camMode === 'fpv' ? 0.088 : 0.036;
}

function safeRequestPointerLock() {
  if (document.pointerLockElement === renderer.domElement) return;
  try {
    const res = renderer.domElement.requestPointerLock?.();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // pointer lock is optional; mouse-drag & arrows always work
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
  hudRoot.classList.add('is-racing');
  clearTouchFlightInputs();

  if (launchBanner) launchBanner.classList.add('hidden');
  if (finishOverlay) finishOverlay.classList.remove('visible');

  // Seed ghost trail at start (kept faded out during initial 0.45s launch separation!)
  if (sampleGhostPose(bestGhost, 0, ghostPos, ghostQuat)) {
    resetGhostTrailTo(ghostPos);
  }
  if (ghostDroneMesh.ghostMat) {
    ghostDroneMesh.ghostMat.uniforms.uOpacity.value = 0.0;
  }
  ghostTrailMat.opacity = 0.0;
  ghostDroneMesh.group.visible = false;
  ghostTrailLine.visible = false;

  // Immediate water launch downwash wake
  water.addRipple(drone.position.x, drone.position.z, 1.3);

  // Sync Chase Cam cleanly behind start position
  chaseCamPos.set(0, 1.35, 45.3);
  chaseCamLook.set(0, 0.9, 34.0);

  if (requestLock && !isCoarsePointer) {
    safeRequestPointerLock();
  }
  showSplitFlash('LAUNCH — GATE 01 AHEAD', true);
}

function completeLap() {
  phase = 'finished';
  hudRoot.classList.remove('is-racing');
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
    const cleanLabel = mode.label.replace(/\s*\[G\]\s*$/, '');
    btnGiToggle.innerHTML = `${cleanLabel}<span class="kb-hint"> [G]</span>`;
  }
  if (elGiSplitLabels) {
    elGiSplitLabels.classList.toggle('visible', mode.id === 'split' && !hudHidden);
  }
}

function toggleHud(forceState) {
  hudHidden = typeof forceState === 'boolean' ? forceState : !hudHidden;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  if (btnShowHud) btnShowHud.classList.toggle('visible', hudHidden);
  updateModeCameraUI();
  syncGiUI();
}

// --- Input Wiring (Keyboard + Mouse Pointer-Lock + Multi-Touch Virtual Stick & Drag Aim) ---
const physicalKeys = new Set();
const touchStickKeys = new Set();
const touchButtonPointers = new Map(); // pointerId -> { code, btn }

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

  if (code === 'Space' || code.startsWith('Arrow')) {
    e.preventDefault();
  }

  physicalKeys.add(code);
  syncDroneKeys();

  // Instant launch on pressing any flight key from hover
  if (phase === 'hover' && (code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' || code === 'Space' || code === 'Enter')) {
    startRun(false);
    return;
  }

  if (e.repeat) return;

  if (key === 'r') {
    startRun(false);
  } else if (key === 'm') {
    drone.toggleMode();
    updateModeCameraUI();
    showSplitFlash(drone.getMode() === 'arcade' ? 'ARCADE AUTO-LEVEL' : 'PRO ACRO 6-DOF', false);
  } else if (key === 'c') {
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
    temple.setMood('golden', false);
    showSplitFlash('GOLDEN HOUR', true);
  } else if (key === '2') {
    temple.setMood('storm', false);
    showSplitFlash('STORM RAIN', false);
  } else if (key === '3') {
    temple.setMood('midnight', false);
    showSplitFlash('MIDNIGHT MOON', false);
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
  const ny = -dy / maxR; // up is positive forward thrust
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

// Right-thumb flight action buttons (Ascend / Descend-Skim / Surface-Skim Boost)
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

// Smooth pointer-lock (desktop) OR direct multi-touch/mouse drag-steer aiming on viewport
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.init();
  if (phase === 'hover') {
    startRun(e.pointerType === 'mouse');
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

// HUD button clicks
if (btnLaunch) btnLaunch.addEventListener('click', () => startRun(!isCoarsePointer));
if (btnRestartLap) btnRestartLap.addEventListener('click', () => startRun(!isCoarsePointer));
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
if (btnShowHud) btnShowHud.addEventListener('click', () => toggleHud(false));

// --- Gate Crossing Check (Swept segment distance to gate center so high-speed flight never misses) ---
function checkGateCrossing(prevPos, currPos) {
  const gate = CIRCUIT_GATES[activeGateIndex];
  if (!gate) return;
  _gateVec.set(gate.pos[0], gate.pos[1], gate.pos[2]);

  // Closest point on segment [prevPos, currPos] to gate center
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

// --- Screen-Space 3D Next-Gate Diamond Marker ---
function updateNextGateMarker() {
  if (!elGateMarker) return;
  if (hudHidden || phase === 'finished') {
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

  // Handle behind-camera gates cleanly by pushing marker to screen perimeter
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

// Init UI state
updateBestDisplay();
updateModeCameraUI();
syncGiUI();
ghostDroneMesh.group.visible = false;
ghostTrailLine.visible = false;

// Expose clean runtime handle for automated verification & inspection
window.__solstice = {
  temple,
  water,
  drone,
  camera,
  playerDroneMesh,
  post,
  startRun,
  getPhase: () => phase,
  setCamMode(next) {
    camMode = next === 'chase' ? 'chase' : 'fpv';
    updateModeCameraUI();
  },
  readyPromise: Promise.all([
    temple.assetsReadyPromise,
    playerDroneMesh.readyPromise,
    ghostDroneMesh.readyPromise
  ])
};

Promise.allSettled([
  temple.assetsReadyPromise,
  playerDroneMesh.readyPromise,
  ghostDroneMesh.readyPromise
]).then(() => {
  solsticeLoader.setProgress(0.96, 'Calibrating sanctum caustics…');
  solsticeLoader.done();
});

// --- Main Animation Loop ---
let prevTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
  prevTime = now;
  elapsed += dt;

  // 1. Step 6-DOF Drone Physics
  prevDronePos.copy(drone.position);
  const isFlying = phase === 'racing';
  const { impact, speed } = drone.step(dt, isFlying, elapsed);

  if (impact > 0.14 && isFlying) {
    cameraShake = Math.min(1.0, cameraShake + impact * 0.75);
    audio.playImpact(impact);
  }
  cameraShake = Math.max(0, cameraShake - dt * 3.4);

  // Sync player micro-drone 3D mesh
  playerDroneMesh.group.position.copy(drone.position);
  playerDroneMesh.group.quaternion.copy(drone.quaternion);
  playerDroneMesh.updateVisuals(dt, drone.getThrottle(), elapsed, drone.isSkimming(), speed);

  // 2. Lap Timing, Gate Crossing, Ghost Recording & Ghost Playback
  if (phase === 'racing') {
    lapTime += dt;
    const speedKmh = speed * 3.6;
    if (speedKmh > topSpeedKmh) topSpeedKmh = speedKmh;
    if (drone.isSkimming()) skimTimeSec += dt;

    // Sample ghost frame every 50ms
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

    // Update iridescent translucent Best-Lap Ghost Drone (ramped in smoothly & proximity-faded so FPV launch stays crisp)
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

      // Shift glowing trail positions backward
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
  } else if (phase === 'hover') {
    // Gently preview the ghost pacer cruising past in the distance during attract hover? Keep focus crisp on mirror nave!
    ghostDroneMesh.group.visible = false;
    ghostTrailLine.visible = false;
  }

  // 3. Rotor Downwash Ripples on Mirror Water + Water-Skim Lens Spray Droplets
  const alt = drone.position.y;
  downwashTimer += dt;
  const rippleInterval = phase === 'hover' ? 0.55 : 0.115;
  if (alt < 1.55 && downwashTimer >= rippleInterval) {
    downwashTimer = 0;
    const altStrength = THREE.MathUtils.clamp((1.55 - alt) / 1.15, 0.2, 1.0);
    const velBoost = phase === 'hover' ? 0.75 : THREE.MathUtils.clamp(0.6 + speed / 22.0, 0.6, 1.45);
    water.addRipple(drone.position.x, drone.position.z, altStrength * velBoost);
  }

  const moodRain = temple.getMood().rainAmount > 0.5 ? 0.45 : 0.0;
  const targetDrop = Math.max(moodRain, drone.getSkimFactor() * (phase === 'racing' ? 0.92 : 0.18));
  const dropRate = targetDrop > dropletIntensity ? 6.5 : 1.15;
  dropletIntensity += (targetDrop - dropletIntensity) * Math.min(1, dt * dropRate);

  // 4. Camera Rig (FPV Action Lens <-> External Micro-Drone Chase Cam)
  const targetFov = camMode === 'fpv'
    ? THREE.MathUtils.clamp(76 + (speed / 36) * 16 + (drone.isBoosting() ? 7 : 0), 76, 98)
    : THREE.MathUtils.clamp(66 + (speed / 36) * 12 + (drone.isBoosting() ? 5 : 0), 66, 84);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7.5);
  camera.updateProjectionMatrix();

  if (camMode === 'fpv') {
    playerDroneMesh.group.visible = false;
    camera.position.copy(drone.position);
    camera.position.y += 0.07;

    // Subtle high-frequency brushless prop vibration + impact jolt
    if (cameraShake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * cameraShake * 0.12;
      camera.position.y += (Math.random() - 0.5) * cameraShake * 0.12;
    }
    camera.quaternion.copy(drone.quaternion);
    // In Pro Acro mode apply authentic +18° GoPro camera uptilt relative to chassis
    if (drone.getMode() === 'acro') {
      camera.rotateX(THREE.MathUtils.degToRad(18));
    }
  } else {
    playerDroneMesh.group.visible = true;
    _fwd.set(0, 0, -1).applyQuaternion(drone.quaternion).normalize();
    _up.set(0, 1, 0);

    if (phase === 'hover') {
      // Dramatic low hero framing over the glassy mirror water just behind the hovering micro-drone
      _targetPos.set(drone.position.x - 0.45, 0.72, drone.position.z + 2.35);
      chaseCamPos.lerp(_targetPos, Math.min(1, dt * 5.0));
      chaseCamLook.set(0, 1.2, 16.0);
    } else {
      _targetPos.copy(drone.position).addScaledVector(_fwd, -2.32).addScaledVector(_up, 0.72);
      if (_targetPos.y < 0.36) _targetPos.y = 0.36;
      chaseCamPos.lerp(_targetPos, Math.min(1, dt * 11.5));
      _targetPos.copy(drone.position).addScaledVector(_fwd, 5.5);
      chaseCamLook.lerp(_targetPos, Math.min(1, dt * 14.0));
    }

    camera.position.copy(chaseCamPos);
    if (cameraShake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * cameraShake * 0.15;
      camera.position.y += (Math.random() - 0.5) * cameraShake * 0.15;
    }
    camera.lookAt(chaseCamLook);
  }

  // Clamp camera strictly above mirror water surface
  if (camera.position.y < 0.26) camera.position.y = 0.26;

  // 5. Update Temple, Gates, Audio & Post-FX Uniforms
  temple.update(elapsed);
  circuit.updateGateVisuals(Math.min(activeGateIndex, CIRCUIT_GATES.length - 1), elapsed);

  audio.update({
    throttle: drone.getThrottle(),
    speed,
    skimFactor: drone.getSkimFactor(),
    angularStress: drone.getAngularStress(),
    isBoosting: drone.isBoosting(),
    active: phase === 'racing'
  });

  // Dynamic eye-adaptation exposure (dark crypt tunnels <-> blazing golden central courtyard!)
  const localLight = temple.sampleLocalLightFactor(camera.position);
  post.updateExposure(dt, localLight, temple.getMood().exposureBias);

  post.opticsPass.uniforms.uTime.value = elapsed;
  post.opticsPass.uniforms.uDroplets.value = dropletIntensity;
  post.opticsPass.uniforms.uSpeedBoost.value =
    THREE.MathUtils.clamp((speed - 18) / 22, 0, 1) * 0.65 + (drone.isBoosting() ? 0.55 : 0);

  // 6. Render Half-Res Planar Mirror Reflection + Main HalfFloat HDR Action-Cam Pass
  // Hide ghost trail line in reflection for ultra-clean mirror performance
  water.renderReflection(camera, [ghostTrailLine]);
  post.render();

  // 7. Update HUD Telemetry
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
    elSkimBadge.classList.toggle('active', phase === 'racing' && (drone.isSkimming() || drone.isBoosting()));
    elSkimBadge.textContent = drone.isBoosting()
      ? 'AFTERBURNER SURGE'
      : drone.isSkimming()
        ? 'SURFACE-SKIM BOOST +'
        : 'SKIM < 1.4M TO CHARGE';
  }

  // Subtle FPV artificial horizon rotation matching camera roll
  if (elFpvHorizon && camMode === 'fpv') {
    _euler.setFromQuaternion(camera.quaternion, 'YXZ');
    const rollDeg = THREE.MathUtils.radToDeg(-_euler.z);
    const pitchPx = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(_euler.x) * 1.4, -42, 42);
    elFpvHorizon.style.transform = `translate(-50%, -50%) translateY(${pitchPx.toFixed(1)}px) rotate(${rollDeg.toFixed(1)}deg)`;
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
