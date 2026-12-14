import * as THREE from 'three';
import {
  SPAWN_POS,
  EXTRACTION_BELL_POS,
  BEACON_SPECS,
  mapSDF,
  calcSDFNormal,
  raycastSDF,
  getDepthMeters,
  createSDFCavern,
  createMarineSnow,
  createAbyssalComposer,
  createAbyssalPMREM,
} from './sdf-cavern.js';
import {
  createFloodlightCones,
  createCockpitRig,
  createExternalProbe,
  createSalvageBeacons,
  createExtractionBell,
  createBreadcrumbBuoys,
  createLeviathans,
} from './cockpit.js';
import { createHadalAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';

const loader = createGracefulLoader({
  title: 'Hadal',
  subtitle: 'Deep-Sea SDF Sonar Survival · Bathyscaphe',
  accent: '#2df2ff',
  bg: '#02080d',
  bgMid: '#071b26',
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

// ============================================================================
// HADAL (Cassette No. 14) — First-Person Deep-Sea SDF Sonar Survival Loop
// ============================================================================

const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const launchBanner = document.getElementById('launch-banner');
const btnDive = document.getElementById('btn-dive');
const btnShowHud = document.getElementById('btn-show-hud');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnCam = document.getElementById('btn-cam');
const btnLights = document.getElementById('btn-lights');
const btnMute = document.getElementById('btn-mute');
const btnRestartTop = document.getElementById('btn-restart-top');

const hudDepth = document.getElementById('hud-depth');
const hudTimer = document.getElementById('hud-timer');
const hudBeacons = document.getElementById('hud-beacons');
const hudObjective = document.getElementById('hud-objective');
const hudBatteryFill = document.getElementById('hud-battery-fill');
const hudBatteryVal = document.getElementById('hud-battery-val');
const hudHullFill = document.getElementById('hud-hull-fill');
const hudHullVal = document.getElementById('hud-hull-val');
const hudLightState = document.getElementById('hud-light-state');
const hudBuoys = document.getElementById('hud-buoys');
const hudSonarStatus = document.getElementById('hud-sonar-status');
const hudThreatBanner = document.getElementById('hud-threat-banner');
const toastEl = document.getElementById('hud-toast');
const reticleEl = document.getElementById('viewport-reticle');
const lockRingEl = document.getElementById('lock-progress-ring');
const markerLayer = document.getElementById('marker-layer');

const finishOverlay = document.getElementById('finish-overlay');
const finTitle = document.getElementById('fin-title');
const finSubtitle = document.getElementById('fin-subtitle');
const finRank = document.getElementById('fin-rank');
const finTime = document.getElementById('fin-time');
const finBeacons = document.getElementById('fin-beacons');
const finDepth = document.getElementById('fin-depth');
const finHull = document.getElementById('fin-hull');
const btnRetry = document.getElementById('btn-retry');

// ----------------------------------------------------------------------------
// Renderer, Scene, Camera & Dynamic Procedural PMREM IBL
// ----------------------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
});
const isMobileDevice = window.matchMedia?.('(pointer: coarse)')?.matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const maxDpr = isMobileDevice ? 1.25 : 1.4;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 420);
scene.add(camera);

const envRT = createAbyssalPMREM(renderer, 0x0e5c72);
scene.environment = envRT.texture;

// Balanced cool-daylight skylight + abyssal hemisphere fill so yellow-ochre hull, titanium & beacons gleam cleanly
const sunLight = new THREE.DirectionalLight(0xc2eff6, 1.85);
sunLight.position.set(14, 58, 18);
scene.add(sunLight);
const hemiLight = new THREE.HemisphereLight(0x429eb8, 0x05101e, 0.85);
scene.add(hemiLight);

// World Subsystems
const cavern = createSDFCavern(scene, { labMode: false, preset: 'sunlit' });
const snow = createMarineSnow(scene, cavern.uniforms, 6000);
const cockpit = createCockpitRig(camera);
const probe = createExternalProbe(scene);

// Submersible anchor group for twin volumetric floodlight cones (stays attached to the sub
// in BOTH Cockpit View and External Probe Chase Cam!)
const subLightRig = new THREE.Group();
scene.add(subLightRig);
const floodCones = createFloodlightCones(subLightRig, {
  spread: 0.92,
  yOffset: -0.34,
  zOffset: -0.52,
  length: 38.0,
  tipRadius: 4.8,
});

const beacons = createSalvageBeacons(scene);
const extractionBell = createExtractionBell(scene);
const buoys = createBreadcrumbBuoys(scene, 24);
const leviathans = createLeviathans(scene);

const post = createAbyssalComposer(renderer, scene, camera, {
  bloomStrength: 0.30,
  bloomRadius: 0.42,
  bloomThreshold: 1.02,
  glassDistort: 0.085,
  condensation: 0.50,
});

const audio = createHadalAudio();

// ----------------------------------------------------------------------------
// 3D-Projected Sonar Echo & Extraction Marker Elements
// ----------------------------------------------------------------------------

const beaconMarkers = BEACON_SPECS.map((spec) => {
  const el = document.createElement('div');
  el.className = 'sonar-marker';
  el.innerHTML = `<div class="marker-diamond"></div><span class="marker-tag">${spec.code}</span><span class="marker-dist">0M</span>`;
  markerLayer.appendChild(el);
  return {
    el,
    distEl: el.querySelector('.marker-dist'),
    echoTimer: 0,
  };
});

const bellMarker = document.createElement('div');
bellMarker.className = 'sonar-marker bell-marker';
bellMarker.innerHTML = `<div class="marker-diamond"></div><span class="marker-tag">EXTRACT</span><span class="marker-dist">0M</span>`;
markerLayer.appendChild(bellMarker);
const bellMarkerDist = bellMarker.querySelector('.marker-dist');

// ----------------------------------------------------------------------------
// Core Playable Game State
// ----------------------------------------------------------------------------

const SUB_RADIUS = 1.65;
const FLOOD_LEVELS = [
  { label: 'SILENT', intensity: 0.04, drain: 0.0022 },
  { label: 'DIM', intensity: 0.36, drain: 0.0046 },
  { label: 'HIGH', intensity: 1.08, drain: 0.0085 },
];

let gameState = 'attract'; // 'attract' | 'playing' | 'victory' | 'failed'
let cameraMode = 'cockpit'; // 'cockpit' | 'probe'
let hudHidden = false;

const subPos = SPAWN_POS.clone();
const subVel = new THREE.Vector3();
let subYaw = 0.0;
let subPitch = -0.34;
let yawVel = 0.0;
let pitchVel = 0.0;
const subQuat = new THREE.Quaternion();
const subEuler = new THREE.Euler(0, 0, 0, 'YXZ');

let floodLevelIdx = 2; // Start on HIGH
let floodIntensitySmooth = FLOOD_LEVELS[2].intensity;
let battery = 1.0;
let hull = 1.0;
let collectedCount = 0;
let diveTime = 0.0;
let maxDepthReached = 24;
let sonarCooldown = 0.0;
let sonarFlash = 0.0;
let sonarRipple = 0.0;
let damageFlash = 0.0;
let screenShake = 0.0;
let totalPings = 0;
let hitsTaken = 0;
let attractSonarTimer = 0.15;
let scrapeCooldown = 0.0;

let toastTimeout = null;
function showToast(msg, tone = 'cyan', duration = 2600) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.dataset.tone = tone;
  toastEl.classList.add('active');
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toastEl.classList.remove('active');
  }, duration);
}

// Always guard requestPointerLock cleanly against Promise rejections & sandboxes
function safeRequestPointerLock(el) {
  try {
    if (!el || typeof el.requestPointerLock !== 'function') return;
    Promise.resolve(el.requestPointerLock()).catch(() => {});
  } catch {
    // Graceful fallback to drag/keyboard look
  }
}

function safeExitPointerLock() {
  try {
    if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
      Promise.resolve(document.exitPointerLock()).catch(() => {});
    }
  } catch {
    // Ignore
  }
}

function isCompactHud() {
  return window.innerWidth <= 480;
}

function syncToolbarLabels() {
  const compact = isCompactHud();
  const isCockpit = cameraMode === 'cockpit';
  const cfg = FLOOD_LEVELS[floodLevelIdx];
  if (btnCam) {
    btnCam.textContent = compact
      ? (isCockpit ? 'CAM: COCKPIT' : 'CAM: PROBE')
      : (isCockpit ? 'CAM: COCKPIT [C]' : 'CAM: PROBE [C]');
  }
  if (btnLights) {
    btnLights.textContent = compact ? `LAMP: ${cfg.label}` : `LIGHTS: ${cfg.label} [L]`;
  }
  const touchLightsLbl = document.getElementById('touch-lights-lbl');
  if (touchLightsLbl) touchLightsLbl.textContent = cfg.label;
  if (btnMute) {
    btnMute.textContent = compact
      ? (audio.isMuted() ? 'SFX: OFF' : 'SFX: ON')
      : (audio.isMuted() ? 'AUDIO: OFF [M]' : 'AUDIO: ON [M]');
  }
  if (btnRestartTop) btnRestartTop.textContent = compact ? '↺' : '↺ [R]';
  if (btnHideHud) btnHideHud.textContent = compact ? 'HUD' : 'HUD [H]';
}

function setCameraMode(mode) {
  cameraMode = mode;
  const isCockpit = mode === 'cockpit';
  cockpit.setVisible(isCockpit);
  probe.setVisible(!isCockpit);
  // Align volumetric LED floodlight beams directly to the Blender bathyscaphe's bow lightbar in probe cam,
  // or outside the pressurized cockpit frame in first-person cockpit cam!
  if (isCockpit) {
    floodCones.setEmitterOffsets(0.92, -0.34, -0.52);
  } else {
    floodCones.setEmitterOffsets(0.54, 0.56, -1.32);
  }
  post.opticsPass.uniforms.uGlassDistort.value = isCockpit ? 0.085 : 0.0;
  post.opticsPass.uniforms.uCondensation.value = isCockpit ? 0.50 : 0.0;
  if (reticleEl) reticleEl.style.opacity = isCockpit ? '1' : '0.45';
  syncToolbarLabels();
}

function setFloodLevel(idx, playSound = true) {
  floodLevelIdx = ((idx % FLOOD_LEVELS.length) + FLOOD_LEVELS.length) % FLOOD_LEVELS.length;
  const cfg = FLOOD_LEVELS[floodLevelIdx];
  if (hudLightState) hudLightState.textContent = cfg.label;
  syncToolbarLabels();
  if (playSound) {
    audio.playLampToggle(floodLevelIdx);
    showToast(
      floodLevelIdx === 0
        ? 'FLOODLIGHTS SILENT — LOW THERMAL SIGNATURE'
        : floodLevelIdx === 1
          ? 'FLOODLIGHTS DIMMED — STEALTH CRUISE'
          : 'FLOODLIGHTS HIGH POWER — 34M BEAM',
      floodLevelIdx === 0 ? 'cyan' : 'amber',
      1700
    );
  }
}

function toggleHud(force) {
  hudHidden = typeof force === 'boolean' ? force : !hudHidden;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  btnShowHud.classList.toggle('visible', hudHidden);
}

function triggerActiveSonar(playSound = true, freePulse = false) {
  if (!freePulse && sonarCooldown > 0) return;

  sonarCooldown = freePulse ? 0.0 : 1.35;
  sonarFlash = 1.0;
  sonarRipple = 1.0;

  if (!freePulse) {
    battery = Math.max(0, battery - 0.032);
    totalPings++;
  }

  cavern.triggerSonar(subPos, 1.12);

  if (playSound) {
    tmpForward.set(0, 0, -1).applyQuaternion(subQuat);
    const wallDist = raycastSDF(subPos, tmpForward, 130.0, cavern.params);
    audio.playSonarPing(wallDist, 1.0);
  }

  if (gameState === 'playing' && !freePulse) {
    const alerted = leviathans.notifySonarPing(subPos);
    if (alerted) {
      let minD = 999;
      for (const e of leviathans.entities) {
        minD = Math.min(minD, e.pos.distanceTo(subPos));
      }
      audio.playLeviathanRoar(minD);
      showToast('HYDROPHONE ALERT — LEVIATHAN CONVERGING ON PING! DIM LIGHTS [L]', 'danger', 3200);
    }
  }
}

function dropBreadcrumbBuoy() {
  if (gameState !== 'playing') return;
  tmpForward.set(0, 0, -1).applyQuaternion(subQuat);
  tmpRight.set(1, 0, 0).applyQuaternion(subQuat);
  tmpUp.set(0, 1, 0).applyQuaternion(subQuat);
  const dropPos = subPos
    .clone()
    .addScaledVector(tmpForward, -1.6)
    .addScaledVector(tmpRight, -1.4)
    .addScaledVector(tmpUp, -1.1);
  const count = buoys.drop(dropPos);
  if (hudBuoys) hudBuoys.textContent = `${count} / 24`;
  audio.playBuoyDeploy();
  showToast(`TETHER BUOY #${count} DEPLOYED`, 'amber', 1350);
}

function startDive(requestLock = true) {
  audio.unlock();
  if (gameState === 'playing') return;

  if (gameState === 'victory' || gameState === 'failed') {
    resetRun(true);
    return;
  }

  gameState = 'playing';
  hudRoot?.classList.add('active-dive');
  launchBanner?.classList.add('hidden');
  finishOverlay?.classList.remove('visible');
  if (requestLock && !isMobileDevice) safeRequestPointerLock(renderer.domElement);

  // Immediately fire a crisp initial orientation sonar wave as player takes command!
  triggerActiveSonar(true, true);
  showToast('DIVE ACTIVE — LOCATE 4 BLACK-BOX BEACONS IN THE ABYSS', 'cyan', 2900);
}

function resetRun(autoStart = true) {
  audio.unlock();
  subPos.copy(SPAWN_POS);
  subVel.set(0, 0, 0);
  subYaw = 0.0;
  subPitch = -0.34;
  yawVel = 0.0;
  pitchVel = 0.0;

  battery = 1.0;
  hull = 1.0;
  collectedCount = 0;
  diveTime = 0.0;
  maxDepthReached = getDepthMeters(subPos.y);
  sonarCooldown = 0.0;
  sonarFlash = 0.0;
  sonarRipple = 0.0;
  damageFlash = 0.0;
  screenShake = 0.0;
  totalPings = 0;
  hitsTaken = 0;

  setFloodLevel(2, false);
  beacons.reset();
  buoys.reset();
  leviathans.reset();
  for (const m of beaconMarkers) {
    m.echoTimer = 0;
    m.el.style.opacity = '0';
  }
  if (hudBuoys) hudBuoys.textContent = '0 / 24';
  if (hudBeacons) hudBeacons.textContent = '0 / 4';
  if (hudObjective) hudObjective.textContent = 'RECOVER 4 SALVAGE BEACONS';

  finishOverlay?.classList.remove('visible');

  if (autoStart) {
    gameState = 'playing';
    hudRoot?.classList.add('active-dive');
    launchBanner?.classList.add('hidden');
    if (!isMobileDevice) safeRequestPointerLock(renderer.domElement);
    triggerActiveSonar(true, true);
    showToast('NEW DIVE INITIATED — DESCEND INTO THE TRENCH', 'cyan', 2400);
  } else {
    gameState = 'attract';
    hudRoot?.classList.remove('active-dive');
    launchBanner?.classList.remove('hidden');
  }
}

function endRun(victory, reason = '') {
  if (gameState !== 'playing') return;
  gameState = victory ? 'victory' : 'failed';
  hudRoot?.classList.remove('active-dive');
  clearTouchControls();
  safeExitPointerLock();

  if (victory) {
    audio.playExtractionVictory();
    const rank =
      hitsTaken === 0 && diveTime < 145 ? 'S' :
      hitsTaken <= 1 && diveTime < 210 ? 'A' :
      hull > 0.45 ? 'B' : 'C';
    if (finTitle) finTitle.textContent = 'EXTRACTION COMPLETE';
    if (finSubtitle) finSubtitle.textContent = 'All 4 Hadal black-box flight recorders secured aboard the recovery bell.';
    if (finRank) {
      finRank.textContent = rank;
      finRank.style.color = rank === 'S' ? '#5af8ff' : rank === 'A' ? '#62f5a8' : '#ffae3c';
    }
  } else {
    audio.playHullImpact(1.0);
    if (finTitle) finTitle.textContent = reason === 'battery' ? 'POWER DEPLETED' : 'HULL IMPLOSION';
    if (finSubtitle) {
      finSubtitle.textContent =
        reason === 'battery'
          ? 'Auxiliary reserves exhausted in the abyssal trench. Conserve floodlight draw with [L].'
          : 'Pressure sphere compromised. Dim floodlights [L] and slip past stalking leviathans.';
    }
    if (finRank) {
      finRank.textContent = 'LOST';
      finRank.style.color = '#ff4d42';
    }
  }

  if (finTime) finTime.textContent = formatTime(diveTime);
  if (finBeacons) finBeacons.textContent = `${collectedCount} / 4`;
  if (finDepth) finDepth.textContent = `${maxDepthReached}M`;
  if (finHull) finHull.textContent = `${Math.round(hull * 100)}%`;

  finishOverlay?.classList.add('visible');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

// ----------------------------------------------------------------------------
// Input Listeners (6-DOF WASD + Q/E + Pointer Lock / Drag / Arrow Look)
// ----------------------------------------------------------------------------

const keys = new Set();
const touchControls = {
  forward: false,
  back: false,
  left: false,
  right: false,
  ascend: false,
  dive: false,
};
let lookPointerId = null;
let lastMouseX = 0;
let lastMouseY = 0;

function clearTouchControls() {
  for (const k of Object.keys(touchControls)) touchControls[k] = false;
  document.querySelectorAll('#touch-controls .touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
  lookPointerId = null;
}

btnDive?.addEventListener('click', () => startDive(true));
btnRetry?.addEventListener('click', () => resetRun(true));
btnRestartTop?.addEventListener('click', () => resetRun(true));
btnHideHud?.addEventListener('click', () => toggleHud(true));
btnShowHud?.addEventListener('click', () => toggleHud(false));
btnCam?.addEventListener('click', () => setCameraMode(cameraMode === 'cockpit' ? 'probe' : 'cockpit'));
btnLights?.addEventListener('click', () => setFloodLevel(floodLevelIdx - 1, true));
btnMute?.addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  syncToolbarLabels();
});

// Multi-touch Pointer Events for D-Pad & Ascend/Dive hold buttons
document.querySelectorAll('[data-hadal-hold]').forEach((btn) => {
  const action = btn.getAttribute('data-hadal-hold');
  const activeIds = new Set();
  const release = (e) => {
    if (e && e.pointerId !== undefined) activeIds.delete(e.pointerId);
    else activeIds.clear();
    if (activeIds.size === 0) {
      touchControls[action] = false;
      btn.classList.remove('pressed');
    }
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    if (gameState !== 'playing') return;
    activeIds.add(e.pointerId);
    touchControls[action] = true;
    btn.classList.add('pressed');
    try { btn.setPointerCapture(e.pointerId); } catch {}
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
});

// Tap buttons for Sonar Ping & Floodlight Dimmer
document.querySelectorAll('[data-hadal-tap]').forEach((btn) => {
  const action = btn.getAttribute('data-hadal-tap');
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    if (gameState !== 'playing') return;
    btn.classList.add('pressed');
    if (action === 'sonar') {
      triggerActiveSonar(true, false);
    } else if (action === 'lights') {
      setFloodLevel(floodLevelIdx - 1, true);
    }
  });
  const unpress = () => btn.classList.remove('pressed');
  btn.addEventListener('pointerup', unpress);
  btn.addEventListener('pointercancel', unpress);
  btn.addEventListener('pointerleave', unpress);
});

window.addEventListener('blur', () => {
  keys.clear();
  clearTouchControls();
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (gameState === 'attract') {
    startDive(e.pointerType === 'mouse');
    return;
  }
  if (gameState === 'playing') {
    if (e.pointerType === 'mouse' && document.pointerLockElement !== renderer.domElement) {
      safeRequestPointerLock(renderer.domElement);
    }
    if (lookPointerId === null) {
      lookPointerId = e.pointerId;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  }
});

window.addEventListener('pointerup', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
});
window.addEventListener('pointercancel', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
});

window.addEventListener('mousemove', (e) => {
  if (gameState !== 'playing') return;
  if (document.pointerLockElement === renderer.domElement) {
    const dx = THREE.MathUtils.clamp(e.movementX || 0, -90, 90);
    const dy = THREE.MathUtils.clamp(e.movementY || 0, -90, 90);
    subYaw -= dx * 0.0024;
    subPitch = THREE.MathUtils.clamp(subPitch - dy * 0.0022, -1.32, 1.32);
    yawVel = -dx * 0.08;
    pitchVel = -dy * 0.08;
  }
});

window.addEventListener('pointermove', (e) => {
  if (gameState !== 'playing') return;
  if (document.pointerLockElement === renderer.domElement) return;
  if (lookPointerId !== null && e.pointerId === lookPointerId) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    subYaw -= dx * 0.0046;
    subPitch = THREE.MathUtils.clamp(subPitch - dy * 0.0040, -1.32, 1.32);
    yawVel = -dx * 0.1;
    pitchVel = -dy * 0.1;
  }
});

const START_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space']);

window.addEventListener('keydown', (e) => {
  const code = e.code;
  keys.add(code);

  if (gameState === 'attract' && START_KEYS.has(code)) {
    e.preventDefault();
    startDive(false);
    return;
  }

  if (code === 'Space') {
    e.preventDefault();
    if (gameState === 'playing') triggerActiveSonar(true, false);
  } else if (code === 'KeyL') {
    setFloodLevel(floodLevelIdx - 1, true);
  } else if (code === 'KeyF') {
    dropBreadcrumbBuoy();
  } else if (code === 'KeyC') {
    setCameraMode(cameraMode === 'cockpit' ? 'probe' : 'cockpit');
  } else if (code === 'KeyH') {
    toggleHud();
  } else if (code === 'KeyM') {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    syncToolbarLabels();
  } else if (code === 'KeyR') {
    resetRun(true);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(w, h);
  post.setSize(w, h);
  syncToolbarLabels();
});

// ----------------------------------------------------------------------------
// Reusable Scratch Vectors & Projection Helpers
// ----------------------------------------------------------------------------

const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpAccel = new THREE.Vector3();
const tmpNorm = new THREE.Vector3();
const tmpChasePos = new THREE.Vector3();
const tmpProj = new THREE.Vector3();
const lightPosL = new THREE.Vector3();
const lightPosR = new THREE.Vector3();
const lightDirWorld = new THREE.Vector3();
const chaseLookTarget = new THREE.Vector3();

function projectMarker(worldPos, el, distEl, distMeters, opacity) {
  if (opacity <= 0.02) {
    el.style.opacity = '0';
    return;
  }
  tmpProj.copy(worldPos).project(camera);
  const inFront = tmpProj.z < 1.0;
  let sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
  let sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;

  if (!inFront) {
    sx = window.innerWidth - sx;
    sy = window.innerHeight - (window.innerWidth <= 860 ? 220 : 44);
  }
  const topPad = window.innerWidth <= 860 ? 132 : 72;
  const botPad = window.innerWidth <= 860 ? 220 : 84;
  sx = THREE.MathUtils.clamp(sx, 36, window.innerWidth - 36);
  sy = THREE.MathUtils.clamp(sy, topPad, Math.max(topPad + 20, window.innerHeight - botPad));

  el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
  el.style.opacity = opacity.toFixed(2);
  if (distEl) distEl.textContent = `${Math.round(distMeters)}M`;
}

// ----------------------------------------------------------------------------
// Main 60fps Deep-Sea SDF Survival Loop
// ----------------------------------------------------------------------------

let lastTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
  lastTime = now;
  elapsed += dt;

  yawVel *= Math.exp(-dt * 10.0);
  pitchVel *= Math.exp(-dt * 10.0);
  sonarCooldown = Math.max(0, sonarCooldown - dt);
  sonarFlash = Math.max(0, sonarFlash - dt * 1.9);
  sonarRipple = Math.max(0, sonarRipple - dt * 1.35);
  damageFlash = Math.max(0, damageFlash - dt * 1.65);
  screenShake = Math.max(0, screenShake - dt * 2.8);
  scrapeCooldown = Math.max(0, scrapeCooldown - dt);

  let strafeVelLocal = 0;
  let vertVelLocal = 0;
  let threatLevel = 0;

  if (gameState === 'attract') {
    // Live Frame-0 cinematic hover inside the open sunlit cathedral chasm looking deep into the sculpted gyroid abyss!
    subPos.set(
      -1.5 + Math.sin(elapsed * 0.19) * 1.1,
      10.1 - Math.sin(elapsed * 0.15) * 1.35,
      4.1 - Math.cos(elapsed * 0.17) * 1.05
    );
    subYaw = -0.10 + Math.sin(elapsed * 0.16) * 0.13;
    subPitch = -0.25 + Math.cos(elapsed * 0.14) * 0.045;
    subEuler.set(subPitch, subYaw, Math.sin(elapsed * 0.20) * 0.028, 'YXZ');
    subQuat.setFromEuler(subEuler);

    // Periodic active sonar contour waves illuminating the cathedral arches & fluted monoliths continuously
    attractSonarTimer -= dt;
    if (attractSonarTimer <= 0) {
      triggerActiveSonar(false, true);
      attractSonarTimer = 4.6;
    }
  } else if (gameState === 'playing') {
    diveTime += dt;

    // Keyboard arrow look fallback (in addition to pointer lock & mouse drag)
    const keyYaw = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    const keyPitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    if (keyYaw !== 0) {
      subYaw += keyYaw * dt * 1.85;
      yawVel = keyYaw * 1.4;
    }
    if (keyPitch !== 0) {
      subPitch = THREE.MathUtils.clamp(subPitch + keyPitch * dt * 1.45, -1.32, 1.32);
      pitchVel = keyPitch * 1.2;
    }

    subEuler.set(subPitch, subYaw, 0, 'YXZ');
    subQuat.setFromEuler(subEuler);

    tmpForward.set(0, 0, -1).applyQuaternion(subQuat);
    tmpRight.set(1, 0, 0).applyQuaternion(subQuat);
    tmpUp.set(0, 1, 0);

    const fIn = (keys.has('KeyW') || touchControls.forward ? 1 : 0) - (keys.has('KeyS') || touchControls.back ? 1 : 0);
    const rIn = (keys.has('KeyD') || touchControls.right ? 1 : 0) - (keys.has('KeyA') || touchControls.left ? 1 : 0);
    const uIn = (keys.has('KeyQ') || touchControls.ascend ? 1 : 0) - (keys.has('KeyE') || touchControls.dive ? 1 : 0);
    const boosting = keys.has('ShiftLeft') || keys.has('ShiftRight');

    const thrustMul = boosting ? 30.0 : 21.5;
    tmpAccel.set(0, 0, 0);
    if (fIn !== 0) tmpAccel.addScaledVector(tmpForward, fIn * thrustMul);
    if (rIn !== 0) tmpAccel.addScaledVector(tmpRight, rIn * 17.5);
    if (uIn !== 0) tmpAccel.addScaledVector(tmpUp, uIn * 17.5);

    subVel.addScaledVector(tmpAccel, dt);
    // Hydrodynamic drag & speed ceiling
    const drag = Math.exp(-dt * 2.25);
    subVel.multiplyScalar(drag);
    const maxSpd = boosting ? 15.8 : 11.4;
    const spd = subVel.length();
    if (spd > maxSpd) subVel.multiplyScalar(maxSpd / spd);

    subPos.addScaledVector(subVel, dt);
    // Soft ocean surface ceiling above sunlit blue-hole entrance
    if (subPos.y > 24.5) {
      subPos.y = 24.5;
      if (subVel.y > 0) subVel.y = 0;
    }

    // Silky 6-DOF Analytic SDF Sliding Wall Collision (3 pushout iterations, < 0.05 ms CPU)
    for (let iter = 0; iter < 3; iter++) {
      const d = mapSDF(subPos.x, subPos.y, subPos.z, cavern.params);
      if (d < SUB_RADIUS) {
        calcSDFNormal(subPos.x, subPos.y, subPos.z, tmpNorm, cavern.params);
        subPos.addScaledVector(tmpNorm, SUB_RADIUS - d + 0.004);
        const vn = subVel.dot(tmpNorm);
        if (vn < 0) {
          // Glancing impact feedback
          if (-vn > 5.8 && scrapeCooldown <= 0) {
            scrapeCooldown = 0.65;
            const sev = THREE.MathUtils.clamp((-vn - 5.0) / 10.0, 0.2, 0.85);
            audio.playHullImpact(sev);
            screenShake = Math.max(screenShake, sev * 0.8);
            if (-vn > 9.5) {
              hull = Math.max(0, hull - 0.04);
              damageFlash = Math.max(damageFlash, 0.35);
            }
          }
          // Strip inward velocity component cleanly for frictionless wall sliding
          subVel.addScaledVector(tmpNorm, -vn * 1.12);
        }
      } else {
        break;
      }
    }

    strafeVelLocal = subVel.dot(tmpRight);
    vertVelLocal = subVel.y;

    // Resource drain (floodlights + active boost)
    const lampCfg = FLOOD_LEVELS[floodLevelIdx];
    const boostDrain = boosting && tmpAccel.lengthSq() > 1 ? 0.005 : 0;
    battery = Math.max(0, battery - (lampCfg.drain + boostDrain) * dt);

    // Track deepest point reached
    const curDepth = getDepthMeters(subPos.y);
    if (curDepth > maxDepthReached) maxDepthReached = curDepth;

    // Stalking Abyssal Leviathans update & collision
    const levStatus = leviathans.update(dt, elapsed, subPos, floodIntensitySmooth, cavern.params);
    threatLevel = levStatus.threatLevel;

    if (levStatus.hitDamage > 0) {
      hull = Math.max(0, hull - levStatus.hitDamage);
      hitsTaken++;
      subVel.add(levStatus.hitImpulse);
      damageFlash = 1.0;
      screenShake = 1.25;
      audio.playHullImpact(1.0);
      showToast('HULL BREACH IMPACT — EVADE & CUT FLOODLIGHTS [L]!', 'danger', 2400);
    }

    // Salvage Beacons: sonar-wave echo excitation + proximity salvage tether lock
    let activeLockProgress = 0;
    for (let i = 0; i < beacons.items.length; i++) {
      const b = beacons.items[i];
      if (b.collected) {
        beaconMarkers[i].el.style.opacity = '0';
        continue;
      }

      const distB = subPos.distanceTo(b.spec.pos);

      // Check if any expanding sonar wave just swept across this beacon!
      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const w = cavern.sonarWaves[wIdx];
        if (!w.active) continue;
        const dWave = w.origin.distanceTo(b.spec.pos);
        if (Math.abs(w.radius - dWave) < 3.4) {
          beacons.triggerEcho(i);
          beaconMarkers[i].echoTimer = 7.5;
        }
      }

      beaconMarkers[i].echoTimer = Math.max(0, beaconMarkers[i].echoTimer - dt);

      // Auto-proximity salvage lock within 7.8m
      if (distB < 7.8) {
        b.lockProgress = Math.min(1.0, b.lockProgress + dt / 1.45);
        activeLockProgress = Math.max(activeLockProgress, b.lockProgress);
        audio.playBeaconLockTick(b.lockProgress);

        if (b.lockProgress >= 1.0) {
          beacons.markCollected(i);
          collectedCount++;
          battery = Math.min(1.0, battery + 0.18);
          audio.playBeaconRecovered();
          if (hudBeacons) hudBeacons.textContent = `${collectedCount} / 4`;
          if (collectedCount >= 4) {
            if (hudObjective) hudObjective.textContent = 'ASCEND TO EXTRACTION BELL';
            showToast('ALL 4 BLACK BOXES RECOVERED — ASCEND TO EXTRACTION BELL!', 'success', 4000);
          } else {
            showToast(`${b.spec.code} ${b.spec.name} SECURED (+18% AUX BATTERY)`, 'success', 2800);
          }
        }
      } else {
        b.lockProgress = Math.max(0, b.lockProgress - dt * 0.9);
      }
    }

    if (lockRingEl) {
      lockRingEl.style.opacity = activeLockProgress > 0.02 ? '1' : '0';
      lockRingEl.style.transform = `translate(-50%, -50%) scale(${(1.5 - activeLockProgress * 0.65).toFixed(3)})`;
    }

    // Extraction Bell docking victory check once all 4 beacons recovered
    if (collectedCount >= 4) {
      const distBell = subPos.distanceTo(EXTRACTION_BELL_POS);
      if (distBell < 8.6) {
        endRun(true);
      }
    }

    // Failure checks
    if (hull <= 0) endRun(false, 'hull');
    else if (battery <= 0) endRun(false, 'battery');
  } else {
    // Victory / Failed gentle hover
    subEuler.set(subPitch, subYaw, 0, 'YXZ');
    subQuat.setFromEuler(subEuler);
    leviathans.update(dt, elapsed, subPos, 0.2, cavern.params);
  }

  // Smooth floodlight dimmer transition
  const targetFlood = FLOOD_LEVELS[floodLevelIdx].intensity;
  floodIntensitySmooth += (targetFlood - floodIntensitySmooth) * (1.0 - Math.exp(-dt * 11.0));

  // Position submersible light rig & external probe mesh
  subLightRig.position.copy(subPos);
  subLightRig.quaternion.copy(subQuat);
  floodCones.setIntensity(floodIntensitySmooth);
  floodCones.update(elapsed);

  const speedNorm = gameState === 'attract' ? 0.36 : THREE.MathUtils.clamp(subVel.length() / 12.0, 0, 1);
  probe.update(dt, subPos, subQuat, speedNorm, floodIntensitySmooth);

  // Camera placement: Cockpit View vs External Probe Chase Cam (with SDF wall clearance!)
  tmpForward.set(0, 0, -1).applyQuaternion(subQuat);
  tmpRight.set(1, 0, 0).applyQuaternion(subQuat);
  tmpUp.set(0, 1, 0).applyQuaternion(subQuat);

  if (cameraMode === 'cockpit') {
    camera.position.copy(subPos);
    camera.quaternion.copy(subQuat);
  } else {
    // External chase cam: heroic 3/4 side-bow framing during Frame-0 attract looking straight down the open
    // deep-sea gyroid megacavern (showcasing acrylic dome, yellow titanium hull, manipulator arms & forward
    // volumetric LED floodlights cutting across the abyss, cleanly ABOVE the lower launch banner!)
    const isAttractProbe = gameState === 'attract';
    if (isAttractProbe) {
      // Heroic 3/4 starboard-bow cinema framing: full tail fin + cavitation wake bubbles + brushed ochre hull +
      // glowing warm amber front acrylic dome cleanly inside left-third, twin volumetric searchlights slicing
      // diagonally across the deep abyssal chasm & fluted monoliths!
      tmpChasePos
        .copy(subPos)
        .addScaledVector(tmpForward, 0.95)
        .addScaledVector(tmpRight, 5.55)
        .addScaledVector(tmpUp, 0.82);
    } else {
      tmpChasePos
        .copy(subPos)
        .addScaledVector(tmpForward, -6.5)
        .addScaledVector(tmpUp, 1.55);
    }

    // Pull chase camera closer if rock is directly behind the camera
    const dChase = mapSDF(tmpChasePos.x, tmpChasePos.y, tmpChasePos.z, cavern.params);
    if (dChase < 1.1) {
      calcSDFNormal(tmpChasePos.x, tmpChasePos.y, tmpChasePos.z, tmpNorm, cavern.params);
      tmpChasePos.addScaledVector(tmpNorm, 1.1 - dChase);
    }

    camera.position.lerp(tmpChasePos, 1.0 - Math.exp(-dt * 10.0));
    if (isAttractProbe) {
      chaseLookTarget
        .copy(subPos)
        .addScaledVector(tmpForward, 2.35)
        .addScaledVector(tmpUp, -0.52);
    } else {
      chaseLookTarget.copy(subPos).addScaledVector(tmpForward, 8.0);
    }
    camera.lookAt(chaseLookTarget);
  }
  camera.updateMatrixWorld();

  // Dynamic Depth-Coupled Abyssal Fog Transition (Sunlit Caustic Upper Fissure -> Pitch-Black Hadal Abyss)
  // smoothstep(y, -48, 10): 1.0 at sunlit upper fissure (y >= 10), 0.0 in crushing abyss (y <= -48)
  const depthMix = THREE.MathUtils.smoothstep(subPos.y, -48.0, 10.0);
  cavern.setDepthOptics(depthMix);

  // World-space bow floodlight emitters matching the bathyscaphe LED lightbar (probe) or cockpit housings
  const emitterSpread = cameraMode === 'cockpit' ? 0.92 : 0.54;
  const emitterUp = cameraMode === 'cockpit' ? -0.34 : 0.56;
  const emitterFwd = cameraMode === 'cockpit' ? 0.52 : 1.32;
  lightPosL.copy(subPos).addScaledVector(tmpRight, -emitterSpread).addScaledVector(tmpUp, emitterUp).addScaledVector(tmpForward, emitterFwd);
  lightPosR.copy(subPos).addScaledVector(tmpRight, emitterSpread).addScaledVector(tmpUp, emitterUp).addScaledVector(tmpForward, emitterFwd);
  lightDirWorld.copy(tmpForward).normalize();

  // Update SDF cavern, 6,000 marine snow bokeh particles, beacons, extraction bell, buoys & cockpit
  cavern.update(dt, elapsed, camera, lightPosL, lightPosR, lightDirWorld, floodIntensitySmooth);
  snow.update(camera);
  beacons.update(dt, elapsed);
  extractionBell.update(elapsed, collectedCount >= 4);
  buoys.update(elapsed);

  const depthMeters = getDepthMeters(subPos.y);
  cockpit.update(dt, elapsed, {
    yawVel,
    pitchVel,
    strafeVel: strafeVelLocal,
    vertVel: vertVelLocal,
    shake: screenShake,
    depth: depthMeters,
    battery,
    hull,
    sonarCharge: 1.0 - Math.min(1, sonarCooldown / 1.35),
    sonarFlash,
    floodLevel: floodLevelIdx,
    floodIntensity: floodIntensitySmooth,
    threatLevel,
  });

  // Project 3D Sonar Echo Markers for beacons & Extraction Bell
  for (let i = 0; i < beacons.items.length; i++) {
    const b = beacons.items[i];
    if (b.collected) continue;
    const distB = subPos.distanceTo(b.spec.pos);
    const passiveAlpha = distB < 26.0 ? THREE.MathUtils.clamp((26.0 - distB) / 14.0, 0, 0.85) : 0;
    const echoAlpha = Math.min(1.0, beaconMarkers[i].echoTimer / 2.2);
    const vis = gameState === 'playing' ? Math.max(passiveAlpha, echoAlpha) : (i === 0 ? 0.55 : 0);
    projectMarker(b.group.position, beaconMarkers[i].el, beaconMarkers[i].distEl, distB, vis);
  }

  const distBell = subPos.distanceTo(EXTRACTION_BELL_POS);
  const bellAlpha =
    collectedCount >= 4 ? 0.96 :
    (gameState === 'playing' && distBell < 32.0 ? 0.42 : 0.0);
  projectMarker(extractionBell.group.position, bellMarker, bellMarkerDist, distBell, bellAlpha);

  // Update Post-Processing Optics
  post.opticsPass.uniforms.uTime.value = elapsed;
  post.opticsPass.uniforms.uSonarRipple.value = sonarRipple;
  post.opticsPass.uniforms.uDamageFlash.value = Math.max(damageFlash, threatLevel > 0.65 ? (threatLevel - 0.65) * 0.7 * (0.5 + 0.5 * Math.sin(elapsed * 9.0)) : 0);

  // Update Procedural Hydrophone Web Audio
  audio.update(dt, elapsed, {
    speedNorm: gameState === 'playing' ? speedNorm : 0.12,
    depth: depthMeters,
    threatLevel,
  });

  // Update Glass Telemetry HUD
  if (hudDepth) hudDepth.textContent = `${depthMeters}M`;
  if (hudTimer) hudTimer.textContent = formatTime(diveTime);
  if (hudBatteryFill) {
    hudBatteryFill.style.width = `${Math.round(battery * 100)}%`;
    hudBatteryFill.dataset.low = battery < 0.22 ? 'true' : 'false';
  }
  if (hudBatteryVal) hudBatteryVal.textContent = `${Math.round(battery * 100)}%`;
  if (hudHullFill) {
    hudHullFill.style.width = `${Math.round(hull * 100)}%`;
    hudHullFill.dataset.low = hull < 0.35 ? 'true' : 'false';
  }
  if (hudHullVal) hudHullVal.textContent = `${Math.round(hull * 100)}%`;
  if (hudSonarStatus) {
    hudSonarStatus.textContent = sonarCooldown > 0.05
      ? (isCompactHud() ? 'COOL' : 'RECHARGING')
      : (isCompactHud() ? 'READY' : 'READY [SPACE]');
    hudSonarStatus.classList.toggle('ready', sonarCooldown <= 0.05);
  }
  if (hudThreatBanner) {
    hudThreatBanner.textContent = isCompactHud()
      ? '⚠ ABYSSAL CONTACT — DIM LAMPS'
      : '⚠ ABYSSAL CONTACT DETECTED — DIM LIGHTS [L]';
    hudThreatBanner.classList.toggle('visible', threatLevel > 0.32 && gameState === 'playing');
  }

  post.composer.render();
}

// Lightweight read-only QA inspection handle
window.__HADAL__ = {
  getState: () => ({
    gameState,
    cameraMode,
    pos: { x: +subPos.x.toFixed(3), y: +subPos.y.toFixed(3), z: +subPos.z.toFixed(3) },
    vel: { x: +subVel.x.toFixed(3), y: +subVel.y.toFixed(3), z: +subVel.z.toFixed(3) },
    speed: +subVel.length().toFixed(3),
    yaw: +subYaw.toFixed(4),
    pitch: +subPitch.toFixed(4),
    depth: getDepthMeters(subPos.y),
    battery: +battery.toFixed(3),
    hull: +hull.toFixed(3),
    totalPings,
    activeWaves: cavern.getActiveWaveCount(),
    floodLevel: FLOOD_LEVELS[floodLevelIdx].label,
    hudHidden,
  }),
};

// Start in external bathyscaphe Probe view (toggles cleanly with [C] into pressurized Cockpit view!)
setCameraMode('probe');
setFloodLevel(2, false);
syncToolbarLabels();
// Initialize camera cleanly on Frame 0 at the 3/4 starboard-bow abyssal cinema pose
camera.position.set(4.1, 10.7, 2.8);
camera.lookAt(-1.2, 9.0, 0.8);
requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
