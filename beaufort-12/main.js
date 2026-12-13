// BEAUFORT 12: STORMFOIL — Cassette No. 10 Game Director
// 4-Point Gerstner Hydrofoil Physics, Crest-Launch Slope Multiplier, SOS Flare Rescue Loop,
// Drifting Shipping Container Hazards, Chase <-> Rain-Wiper Cockpit Cam & Procedural Web Audio.

import * as THREE from 'three';
import { createOcean, sampleOcean } from './ocean.js';
import { createStormSky, createRainSystem, createStormComposer } from './sky.js';
import { createHydrofoil, createSpraySystem, createFlareBuoy, createShippingContainer } from './boat.js';
import { createBeaufortAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';

const loader = createGracefulLoader({
  title: 'Beaufort 12',
  subtitle: 'Stormfoil Rescue · GLSL Ocean & Blender 4.5',
  accent: '#5ff5d2',
  bg: '#050a10',
  bgMid: '#0c1c28',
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

// --- DOM Elements ---
const stageEl = document.getElementById('three-stage');
const hudRoot = document.getElementById('hud-root');
const titleOverlay = document.getElementById('title-overlay');
const debriefOverlay = document.getElementById('debrief-overlay');
const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');
const btnCam = document.getElementById('btn-cam');
const btnMute = document.getElementById('btn-mute');
const btnHud = document.getElementById('btn-hud');

// Live Telemetry DOM
const elTimer = document.getElementById('hud-timer');
const elScore = document.getElementById('hud-score');
const elRescues = document.getElementById('hud-rescues');
const elMult = document.getElementById('hud-mult');
const elSpeed = document.getElementById('hud-speed');
const elBeaufort = document.getElementById('hud-beaufort');
const elFoilStatus = document.getElementById('hud-foil');
const elBoostFill = document.getElementById('boost-fill');
const elCompassMarker = document.getElementById('compass-sos');
const elCompassDist = document.getElementById('compass-dist');
const elCompassHdg = document.getElementById('compass-hdg');
const elWinchWrap = document.getElementById('winch-wrap');
const elWinchFill = document.getElementById('winch-fill');
const elCallout = document.getElementById('callout-banner');

// Debrief DOM
const elDebriefScore = document.getElementById('db-score');
const elDebriefRescues = document.getElementById('db-rescues');
const elDebriefSpeed = document.getElementById('db-speed');
const elDebriefAir = document.getElementById('db-air');
const elDebriefForce = document.getElementById('db-force');
const elDebriefRank = document.getElementById('db-rank');

// --- Renderer Setup (Strict Single-Pass ACESFilmic in HalfFloat Composer) ---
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.45, 2200);

// --- Shared World Systems ---
const sky = createStormSky(renderer, scene, {
  sunElevationDeg: 0.6,
  sunAzimuthRad: -0.48,
  stormIntensity: 0.76,
  cloudCoverage: 0.68,
  rainIntensity: 0.64,
  enableShadows: true
});

const ocean = createOcean();
scene.add(ocean.mesh);

const rain = createRainSystem(1050);
scene.add(rain.mesh);

const boat = createHydrofoil();
scene.add(boat.root);

const spray = createSpraySystem(540);
scene.add(spray.mesh);

const flareBuoy = createFlareBuoy();
scene.add(flareBuoy.root);

const composer = createStormComposer(renderer, scene, camera);
const audio = createBeaufortAudio({ labOnly: false, startMuted: false });

sky.setOnLightning((dist) => {
  audio.triggerThunder(dist);
});
composer.setOnWiperSweep(() => {
  if (game.isCockpit) {
    audio.triggerWiperThump();
  }
});

// --- Drifting Shipping Container Hazard Pool (12 Corrugated Steel Containers) ---
const CONTAINER_COUNT = 12;
const containers = [];
for (let i = 0; i < CONTAINER_COUNT; i++) {
  const mesh = createShippingContainer(i);
  scene.add(mesh);
  containers.push({
    mesh,
    x: 0,
    z: 0,
    yaw: Math.random() * Math.PI * 2,
    driftSpeed: 1.4 + Math.random() * 1.4,
    grazeAwarded: false
  });
}

// --- Game & Hydrofoil Physics State ---
const MAX_CLOCK_SEC = 60.0;
const WINCH_RADIUS = 19.5;
const WINCH_LOCK_SEC = 1.05;

const game = {
  mode: 'attract', // 'attract' | 'playing' | 'debrief'
  hudHidden: false,
  isCockpit: false,
  timeLeft: MAX_CLOCK_SEC,
  score: 0,
  rescues: 0,
  multiplier: 1.0,
  maxSpeedKts: 0,
  longestAirSec: 0,
  peakStorm: 0.76,
  stormIntensity: 0.76,
  targetStorm: 0.76,
  sunElevationDeg: 0.6,
  targetSunElev: 0.6,

  // Active SOS flare world XZ & winch state
  flareX: 0,
  flareZ: -320,
  winchProgress: 0,

  // Cinematic FX
  camShake: 0,
  splashWetness: 0,
  collisionCooldown: 0,
  debriefOrbitAngle: 0
};

const craft = {
  x: 0,
  y: 1.5,
  z: 0,
  vx: 0,
  vy: 0,
  vz: -24,
  yaw: 0,         // 0 = heading -Z
  yawVel: 0,
  pitch: 0,
  roll: 0,
  speed: 24,      // m/s (~46 kts)
  speedKts: 46,
  foilTrim: 0.2,  // [-1..1] bow pitch / foil height trim
  boostEnergy: 1.0,
  boostActive: 0,
  inWater: true,
  airtime: 0,
  wakeAccum: 0
};

// Input map (keyboard + multi-touch pointer controls)
const keys = {
  up: false,
  down: false,
  left: false,
  right: false,
  boost: false
};
const touchKeys = {
  up: false,
  down: false,
  left: false,
  right: false,
  boost: false
};
const activeTouchPointers = new Map(); // pointerId -> { action, btn }

function clearTouchInputs() {
  for (const entry of activeTouchPointers.values()) {
    entry.btn.classList.remove('pressed');
  }
  activeTouchPointers.clear();
  touchKeys.up = false;
  touchKeys.down = false;
  touchKeys.left = false;
  touchKeys.right = false;
  touchKeys.boost = false;
}

function syncTouchKeyStates() {
  touchKeys.up = false;
  touchKeys.down = false;
  touchKeys.left = false;
  touchKeys.right = false;
  touchKeys.boost = false;
  for (const entry of activeTouchPointers.values()) {
    if (entry.action in touchKeys) {
      touchKeys[entry.action] = true;
    }
  }
}

// Pre-allocated scratch vectors & Gerstner sample structs (ZERO per-frame GC!)
const _sBow = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sStern = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sPort = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sStbd = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sCenter = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sBuoy = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sCont = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
const _sCam = { height: 0, normal: new THREE.Vector3(), steepness: 0 };

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _boatUp = new THREE.Vector3();
const _bowPos = new THREE.Vector3();
const _sternPos = new THREE.Vector3();
const _boatPos = new THREE.Vector3();
const _flarePos = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camCurPos = new THREE.Vector3(0, 7, 16);
const _camCurLook = new THREE.Vector3(0, 2, -20);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _quatBuoy = new THREE.Quaternion();
const _quatCont = new THREE.Quaternion();
const _contacts = [];

let simTime = 0;

// --- Callout Toast Helper ---
let calloutTimer = 0;
function triggerCallout(title, sub = '', accent = 'emerald') {
  elCallout.innerHTML = `<span class="co-main">${title}</span>${sub ? `<span class="co-sub">${sub}</span>` : ''}`;
  elCallout.dataset.accent = accent;
  elCallout.classList.add('visible');
  calloutTimer = 2.15;
}

// --- Spawn SOS Rescue Flare & Corridor Shipping Containers ---
function spawnNextFlare(initial = false) {
  const dist = initial ? 310 : (275 + Math.random() * 135);
  // Pick a dramatic bearing within +/- 58 degrees of current heading so player reads swells ahead
  const spread = initial ? 0.14 : ((Math.random() - 0.5) * 1.9);
  const bearing = craft.yaw + spread;
  game.flareX = craft.x - Math.sin(bearing) * dist;
  game.flareZ = craft.z - Math.cos(bearing) * dist;
  game.winchProgress = 0;

  // Populate drifting shipping container hazards along the storm corridor
  reseedContainers();
}

function reseedContainers() {
  const dx = game.flareX - craft.x;
  const dz = game.flareZ - craft.z;
  const dist = Math.hypot(dx, dz) || 1;
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const perpX = -dirZ;
  const perpZ = dirX;

  for (let i = 0; i < containers.length; i++) {
    const c = containers[i];
    let placed = false;
    for (let attempt = 0; attempt < 12; attempt++) {
      const along = 58 + Math.random() * Math.max(240, dist - 20);
      const side = (Math.random() - 0.5) * 185;
      const cx = craft.x + dirX * along + perpX * side;
      const cz = craft.z + dirZ * along + perpZ * side;

      const dBoat = Math.hypot(cx - craft.x, cz - craft.z);
      const dFlare = Math.hypot(cx - game.flareX, cz - game.flareZ);
      if (dBoat > 52 && dFlare > 48) {
        c.x = cx;
        c.z = cz;
        c.yaw = Math.random() * Math.PI * 2;
        c.grazeAwarded = false;
        placed = true;
        break;
      }
    }
    if (!placed) {
      c.x = craft.x + perpX * (90 + i * 18);
      c.z = craft.z + perpZ * (90 + i * 18);
    }
  }
}

// --- Start / Reset Game Sortie ---
function startSortie() {
  audio.unlock();
  game.mode = 'playing';
  game.timeLeft = MAX_CLOCK_SEC;
  game.score = 0;
  game.rescues = 0;
  game.multiplier = 1.0;
  game.maxSpeedKts = 0;
  game.longestAirSec = 0;
  game.stormIntensity = 0.76;
  game.targetStorm = 0.76;
  game.peakStorm = 0.76;
  game.sunElevationDeg = 0.6;
  game.targetSunElev = 0.6;
  game.winchProgress = 0;
  game.camShake = 0;
  game.collisionCooldown = 0;

  // Keep seamless world position if transitioning straight from live attract cam!
  craft.speed = Math.max(22, craft.speed);
  craft.boostEnergy = 1.0;
  craft.airtime = 0;

  titleOverlay.classList.add('hidden');
  debriefOverlay.classList.add('hidden');
  hudRoot.classList.add('is-playing');
  clearTouchInputs();

  spawnNextFlare(true);
  const hintSub = isMobileDevice || window.innerWidth <= 900
    ? 'PORT/STBD & SURGE · WINCH SURVIVORS'
    : 'HOLD FOIL SPEED · WINCH SURVIVORS ABOARD';
  triggerCallout('SOS FLARE SPOTTED', hintSub, 'crimson');
}

function restartSortie() {
  craft.x = 0;
  craft.z = 0;
  craft.yaw = 0;
  craft.yawVel = 0;
  craft.pitch = 0;
  craft.roll = 0;
  craft.speed = 25;
  craft.vx = 0;
  craft.vz = -25;
  craft.vy = 0;
  const s0 = sampleOcean(0, 0, simTime, 0.74, _sCenter);
  craft.y = s0.height + 1.4;
  startSortie();
}

function finishSortie() {
  game.mode = 'debrief';
  hudRoot.classList.remove('is-playing');
  clearTouchInputs();
  game.debriefOrbitAngle = craft.yaw + 0.6;
  if (game.isCockpit) {
    setCameraMode(false);
  }

  const finalScore = Math.round(game.score);
  const rank =
    finalScore >= 9500 || game.rescues >= 5 ? 'S' :
    finalScore >= 5500 || game.rescues >= 3 ? 'A' :
    finalScore >= 2500 || game.rescues >= 1 ? 'B' : 'C';

  const peakBf = Math.min(12, Math.round(4 + game.peakStorm * 8));
  elDebriefScore.textContent = finalScore.toLocaleString();
  elDebriefRescues.textContent = String(game.rescues);
  elDebriefSpeed.textContent = `${Math.round(game.maxSpeedKts)} KTS`;
  elDebriefAir.textContent = `${game.longestAirSec.toFixed(2)}s`;
  elDebriefForce.textContent = `BEAUFORT ${peakBf}`;
  elDebriefRank.textContent = rank;

  debriefOverlay.classList.remove('hidden');
}

function setCameraMode(cockpit) {
  game.isCockpit = Boolean(cockpit);
  boat.setCockpitMode(game.isCockpit);
  btnCam.classList.toggle('active', game.isCockpit);
  btnCam.innerHTML = game.isCockpit
    ? 'CAM: COCKPIT<span class="kb-hint"> [C]</span>'
    : 'CAM: CHASE<span class="kb-hint"> [C]</span>';
}

function syncMuteBtn(muted) {
  btnMute.innerHTML = muted
    ? 'AUDIO: OFF<span class="kb-hint"> [M]</span>'
    : 'AUDIO: ON<span class="kb-hint"> [M]</span>';
  btnMute.classList.toggle('active', !muted);
}

function toggleHud() {
  game.hudHidden = !game.hudHidden;
  hudRoot.classList.toggle('hud-hidden', game.hudHidden);
}

// --- Controls & UI Bindings ---
btnStart.addEventListener('click', startSortie);
btnRestart.addEventListener('click', restartSortie);
btnCam.addEventListener('click', () => {
  audio.unlock();
  setCameraMode(!game.isCockpit);
});
btnMute.addEventListener('click', () => {
  const m = audio.toggleMute();
  syncMuteBtn(m);
});
btnHud.addEventListener('click', toggleHud);

function handleKey(e, down) {
  const k = e.key.toLowerCase();
  const isMove =
    k === 'w' || k === 'arrowup' ||
    k === 's' || k === 'arrowdown' ||
    k === 'a' || k === 'arrowleft' ||
    k === 'd' || k === 'arrowright' ||
    k === 'shift' || k === ' ';

  if (down && isMove && game.mode === 'attract') {
    startSortie();
  }

  if (k === 'w' || k === 'arrowup') keys.up = down;
  if (k === 's' || k === 'arrowdown') keys.down = down;
  if (k === 'a' || k === 'arrowleft') keys.left = down;
  if (k === 'd' || k === 'arrowright') keys.right = down;
  if (k === 'shift' || k === ' ') {
    if (k === ' ') e.preventDefault();
    keys.boost = down;
  }

  if (!down) return;
  if (k === 'c') {
    audio.unlock();
    setCameraMode(!game.isCockpit);
  } else if (k === 'h') {
    toggleHud();
  } else if (k === 'r') {
    restartSortie();
  } else if (k === 'm') {
    const m = audio.toggleMute();
    syncMuteBtn(m);
  }
}

window.addEventListener('keydown', (e) => handleKey(e, true));
window.addEventListener('keyup', (e) => handleKey(e, false));
window.addEventListener('blur', () => {
  keys.up = keys.down = keys.left = keys.right = keys.boost = false;
  clearTouchInputs();
});

// Multi-touch Pointer Events on dedicated mobile hydrofoil controls
const touchControlBtns = document.querySelectorAll('#touch-controls [data-tc]');
touchControlBtns.forEach((btn) => {
  const action = btn.dataset.tc;
  const releasePointer = (pointerId) => {
    const entry = activeTouchPointers.get(pointerId);
    if (!entry) return;
    entry.btn.classList.remove('pressed');
    activeTouchPointers.delete(pointerId);
    syncTouchKeyStates();
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    activeTouchPointers.set(e.pointerId, { action, btn });
    btn.classList.add('pressed');
    syncTouchKeyStates();
  });
  btn.addEventListener('pointerup', (e) => {
    e.preventDefault();
    releasePointer(e.pointerId);
  });
  btn.addEventListener('pointercancel', (e) => {
    releasePointer(e.pointerId);
  });
  btn.addEventListener('lostpointercapture', (e) => {
    releasePointer(e.pointerId);
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

window.addEventListener('pointerup', (e) => {
  if (activeTouchPointers.has(e.pointerId)) {
    const entry = activeTouchPointers.get(e.pointerId);
    entry.btn.classList.remove('pressed');
    activeTouchPointers.delete(e.pointerId);
    syncTouchKeyStates();
  }
});
window.addEventListener('pointercancel', (e) => {
  if (activeTouchPointers.has(e.pointerId)) {
    const entry = activeTouchPointers.get(e.pointerId);
    entry.btn.classList.remove('pressed');
    activeTouchPointers.delete(e.pointerId);
    syncTouchKeyStates();
  }
});

// Stage tap in attract mode launches sortie cleanly
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (game.mode === 'attract' && e.target === renderer.domElement) {
    startSortie();
  }
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.resize(w, h);
});

// Initialize initial attract-mode ocean placement & SOS flare
spawnNextFlare(true);
{
  const s0 = sampleOcean(0, 0, 0, game.stormIntensity, _sCenter);
  craft.y = s0.height + 1.5;
  _camCurPos.set(9.4, craft.y + 4.4, 15.8);
  _camCurLook.set(-2.4, craft.y + 3.2, -5.2);
}

// --- Physics Step (4-Point Hydrofoil Buoyancy Coupled to Exact sampleOcean()) ---
function stepCraftPhysics(dt) {
  const storm = game.stormIntensity;

  // Determine active control inputs (autopilot during attract/debrief, manual during playing)
  let throttle = 0;
  let steer = 0;
  let boostReq = false;

  if (game.mode === 'playing') {
    throttle = ((keys.up || touchKeys.up) ? 1 : 0) - ((keys.down || touchKeys.down) ? 1 : 0);
    steer = ((keys.left || touchKeys.left) ? 1 : 0) - ((keys.right || touchKeys.right) ? 1 : 0);
    boostReq = keys.boost || touchKeys.boost;
  } else if (game.mode === 'attract') {
    // Cinematic autopilot surfing swells toward SOS flare
    const toX = game.flareX - craft.x;
    const toZ = game.flareZ - craft.z;
    const distF = Math.hypot(toX, toZ);
    if (distF < 60) {
      spawnNextFlare(false);
    }
    const desiredYaw = Math.atan2(-toX, -toZ);
    let diff = desiredYaw - craft.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    steer = THREE.MathUtils.clamp(diff * 1.8 + Math.sin(simTime * 0.55) * 0.22, -1, 1);
    throttle = 0.72;
    boostReq = Math.sin(simTime * 0.35) > 0.72;
  } else {
    // Debrief: coast gently on idle displacement
    throttle = -0.5;
    steer = 0;
    boostReq = false;
  }

  // Surge boost capacitor management
  const canBoost = boostReq && craft.boostEnergy > 0.04;
  if (canBoost) {
    craft.boostActive = Math.min(1, craft.boostActive + dt * 5.0);
    craft.boostEnergy = Math.max(0, craft.boostEnergy - dt * 0.34);
  } else {
    craft.boostActive = Math.max(0, craft.boostActive - dt * 4.2);
    craft.boostEnergy = Math.min(1, craft.boostEnergy + dt * 0.14);
  }

  // Forward & Right basis from yaw (local -Z is bow forward)
  const sinY = Math.sin(craft.yaw);
  const cosY = Math.cos(craft.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  // Steering angular rate (responsive hydrofoil bank carving)
  const steerAuthority = craft.inWater ? 1.55 : 0.48;
  const targetYawVel = steer * steerAuthority * (0.65 + 0.35 * Math.min(1, craft.speed / 24));
  craft.yawVel += (targetYawVel - craft.yawVel) * Math.min(1, dt * 5.5);
  craft.yaw += craft.yawVel * dt;

  // Longitudinal speed dynamics (kts = m/s * 1.94384)
  const cruiseSpeed = game.mode === 'debrief' ? 6.5 : 22.0;
  const maxSpeed = 35.5 + craft.boostActive * 9.5; // ~69 kts full foil, ~87 kts surge boost!
  const minSpeed = game.mode === 'debrief' ? 4.0 : 9.0;

  let targetSpeed = cruiseSpeed + throttle * 13.5 + craft.boostActive * 11.5;
  targetSpeed = THREE.MathUtils.clamp(targetSpeed, minSpeed, maxSpeed);

  const accelRate = craft.inWater ? (craft.boostActive > 0.1 ? 3.2 : 1.65) : 0.25;
  craft.speed += (targetSpeed - craft.speed) * Math.min(1, dt * accelRate);

  // Subtle lateral drift blending so sharp hydrofoil turns feel fluid and weighty
  const desiredVx = fwdX * craft.speed;
  const desiredVz = fwdZ * craft.speed;
  const grip = craft.inWater ? 4.6 : 0.65;
  craft.vx += (desiredVx - craft.vx) * Math.min(1, dt * grip);
  craft.vz += (desiredVz - craft.vz) * Math.min(1, dt * grip);

  craft.x += craft.vx * dt;
  craft.z += craft.vz * dt;

  // Trim foil ride height with W/S
  const targetTrim = throttle * 0.85 + craft.boostActive * 0.35;
  craft.foilTrim += (targetTrim - craft.foilTrim) * Math.min(1, dt * 4.0);

  // --- Exact 4-Point Gerstner Ocean Sampling ---
  sampleOcean(craft.x + fwdX * 4.2, craft.z + fwdZ * 4.2, simTime, storm, _sBow);
  sampleOcean(craft.x - fwdX * 4.0, craft.z - fwdZ * 4.0, simTime, storm, _sStern);
  sampleOcean(craft.x - rightX * 1.6, craft.z - rightZ * 1.6, simTime, storm, _sPort);
  sampleOcean(craft.x + rightX * 1.6, craft.z + rightZ * 1.6, simTime, storm, _sStbd);
  sampleOcean(craft.x, craft.z, simTime, storm, _sCenter);

  const avgH = (_sBow.height + _sStern.height + _sPort.height + _sStbd.height) * 0.25;
  const wavePitch = Math.atan2(_sBow.height - _sStern.height, 8.2);
  const waveRoll = Math.atan2(_sPort.height - _sStbd.height, 3.2);

  // Hydrofoil lift height above water when foiling (> 22 kts) — struts stay slicing the surface until crest launch!
  const foilFactor = THREE.MathUtils.smoothstep(craft.speed, 10, 26);
  const targetSurfaceY = avgH + 0.12 + foilFactor * (0.92 + craft.foilTrim * 0.36);

  // Check hydrofoil contact vs airborne crest launch
  const wasInWater = craft.inWater;
  const foilClearance = craft.y - (avgH + 1.85);
  craft.inWater = foilClearance <= 0.18;

  if (craft.inWater) {
    // Hydrodynamic spring-damper buoyancy + crest-ramp launch lift!
    const depthErr = targetSurfaceY - craft.y;
    const springF = depthErr * 28.0 - craft.vy * 6.8;

    // Ascending wave slope projects high-speed forward momentum upward -> crisp crest launches!
    const slopeRamp = Math.max(0, (_sBow.height - _sStern.height) / 8.2);
    const crestLift = slopeRamp * craft.speed * (0.55 + craft.boostActive * 0.55 + Math.max(0, craft.foilTrim) * 0.45);

    craft.vy += (springF + crestLift) * dt;
    craft.y += craft.vy * dt;

    // Clamp hull bottom safely above deep wave trough collapse
    if (craft.y < avgH - 0.55) {
      craft.y = avgH - 0.55;
      craft.vy = Math.max(0, craft.vy);
    }

    // Touchdown evaluation after significant crest launch airtime!
    if (!wasInWater && craft.airtime > 0.42) {
      if (craft.airtime > game.longestAirSec && game.mode === 'playing') {
        game.longestAirSec = craft.airtime;
      }

      // Compute landing alignment between hull up vector and wave surface normal
      _boatUp.set(0, 1, 0).applyEuler(boat.root.rotation).normalize();
      const alignment = _boatUp.dot(_sCenter.normal);
      const isCleanSlope = alignment > 0.78 && craft.pitch < 0.34;
      const impact = Math.min(1.2, Math.abs(craft.vy) / 14 + craft.airtime * 0.38);

      _boatPos.set(craft.x, avgH + 0.2, craft.z);
      spray.emitLandingBurst(_boatPos, impact);
      ocean.addRipple(craft.x, craft.z, simTime, Math.min(1.6, 0.9 + impact * 0.7));
      game.splashWetness = Math.min(1.0, game.splashWetness + 0.55 + impact * 0.45);
      audio.triggerSplash(impact, isCleanSlope);

      if (game.mode === 'playing') {
        if (isCleanSlope) {
          game.multiplier = Math.min(6.0, +(game.multiplier + 0.5).toFixed(1));
          const bonus = Math.round(350 * game.multiplier);
          game.score += bonus;
          craft.boostEnergy = Math.min(1.0, craft.boostEnergy + 0.32);
          craft.speed = Math.min(maxSpeed + 4, craft.speed + 6.5);
          triggerCallout(
            `SLOPE LANDING · ${craft.airtime.toFixed(1)}s AIR`,
            `+${bonus.toLocaleString()} PTS · ${game.multiplier.toFixed(1)}× MULTIPLIER · BOOST SURGE`,
            'emerald'
          );
        } else {
          game.camShake = Math.max(game.camShake, 0.42 * impact);
          craft.speed *= 0.86;
          triggerCallout(
            `CREST SLAM · ${craft.airtime.toFixed(1)}s AIR`,
            (isMobileDevice || window.innerWidth <= 900)
              ? 'HOLD ▼ TUCK TO MATCH DOWN-SLOPE'
              : 'TUCK BOW WITH [S] TO MATCH DOWN-SLOPE',
            'amber'
          );
        }
      }
    }
    craft.airtime = 0;

    // Smoothly align pitch to wave slope + throttle trim, roll into turns + cross-swell
    const targetPitch = wavePitch * (0.72 - foilFactor * 0.22) + craft.foilTrim * 0.14 + craft.boostActive * 0.08;
    const bankRoll = steer * 0.36 * Math.min(1, craft.speed / 22);
    const targetRoll = waveRoll * 0.55 + bankRoll;

    craft.pitch += (targetPitch - craft.pitch) * Math.min(1, dt * 6.2);
    craft.roll += (targetRoll - craft.roll) * Math.min(1, dt * 6.5);
  } else {
    // Ballistic airborne flight off a massive crest!
    craft.airtime += dt;
    craft.vy -= 18.8 * dt;
    craft.y += craft.vy * dt;

    // Air pitch trim lets skilled pilots match landing slope with W / S!
    const airPitchTarget = THREE.MathUtils.clamp(craft.vy * 0.032 + throttle * 0.28, -0.45, 0.48);
    craft.pitch += (airPitchTarget - craft.pitch) * Math.min(1, dt * 3.4);
    craft.roll += (steer * 0.26 - craft.roll) * Math.min(1, dt * 2.5);
  }

  // Track speed in knots
  craft.speedKts = Math.hypot(craft.vx, craft.vz) * 1.94384;
  if (game.mode === 'playing') {
    if (craft.speedKts > game.maxSpeedKts) game.maxSpeedKts = craft.speedKts;
    // Continuous wave-surfing speed points while foiling > 40 kts
    if (craft.speedKts > 40) {
      game.score += (craft.speedKts - 36) * 0.75 * game.multiplier * dt;
    }
  }

  // Apply transform to procedural SAR-12 hydrofoil mesh
  boat.root.position.set(craft.x, craft.y, craft.z);
  boat.root.rotation.order = 'YXZ';
  boat.root.rotation.set(craft.pitch, craft.yaw, craft.roll);
  boat.updateVisuals(dt, simTime, craft.boostActive, storm);

  // Emit continuous GPU-instanced spray & ocean wake trail when in water
  _fwd.set(fwdX, 0, fwdZ);
  _right.set(rightX, 0, rightZ);
  _bowPos.set(craft.x + fwdX * 4.8, avgH + 0.15, craft.z + fwdZ * 4.8);
  _sternPos.set(craft.x - fwdX * 4.8, craft.y + 0.1, craft.z - fwdZ * 4.8);

  if (craft.inWater) {
    const spdNorm = Math.min(1.2, craft.speed / 34);
    if (craft.speed > 10) {
      spray.emitRoosterTail(_sternPos, _fwd, _right, spdNorm, craft.boostActive);
    }
    if (_sBow.steepness > 0.22 || craft.speed > 20) {
      spray.emitBowSpray(_bowPos, _fwd, _right, spdNorm, 0.4 + _sBow.steepness * 1.1);
    }
    // Feed stern wake foam ribbon points into ocean shader
    craft.wakeAccum += dt;
    if (craft.wakeAccum > 0.11) {
      craft.wakeAccum = 0;
      ocean.pushWake(_sternPos.x, _sternPos.z, simTime, 0.55 + spdNorm * 0.55 + craft.boostActive * 0.45);
    }
  }
}

// --- Update Rescue Buoy, Drifting Containers & Winch Logic ---
function stepWorldEntities(dt) {
  const storm = game.stormIntensity;

  // 1. Update SOS Flare Buoy bobbing cleanly on ocean swells
  sampleOcean(game.flareX, game.flareZ, simTime, storm, _sBuoy);
  flareBuoy.root.position.set(game.flareX, _sBuoy.height + 0.05, game.flareZ);
  _quatBuoy.setFromUnitVectors(_upAxis, _sBuoy.normal);
  flareBuoy.root.quaternion.slerp(_quatBuoy, Math.min(1, dt * 6.5));

  const dFlare = Math.hypot(craft.x - game.flareX, craft.z - game.flareZ);
  if (game.mode === 'playing') {
    if (dFlare <= WINCH_RADIUS) {
      game.winchProgress = Math.min(1, game.winchProgress + dt / WINCH_LOCK_SEC);
      if (game.winchProgress >= 1) {
        // RESCUE COMPLETE!
        game.rescues += 1;
        game.multiplier = Math.min(6.0, +(game.multiplier + 0.5).toFixed(1));
        const pts = Math.round(1000 * game.multiplier);
        game.score += pts;
        game.timeLeft = Math.min(MAX_CLOCK_SEC, game.timeLeft + 8.5);
        craft.boostEnergy = 1.0;

        // Escalate storm force: Beaufort 10 -> 11 -> 12 Hurricane Squall!
        game.targetStorm = Math.min(1.0, 0.74 + game.rescues * 0.085);
        game.peakStorm = Math.max(game.peakStorm, game.targetStorm);
        game.targetSunElev = Math.max(-5.8, 2.2 - game.rescues * 2.1);

        audio.triggerRescueComplete(game.rescues);
        sky.triggerLightning(_boatPos.set(craft.x, 0, craft.z), _fwd);
        triggerCallout(
          `RESCUE #${game.rescues} COMPLETE · +${pts.toLocaleString()}`,
          `+8.5s CLOCK · ${game.multiplier.toFixed(1)}× CHAIN · SQUALL ESCALATING`,
          'emerald'
        );
        spawnNextFlare(false);
      }
    } else {
      game.winchProgress = Math.max(0, game.winchProgress - dt * 0.75);
    }
  }
  flareBuoy.update(simTime, game.winchProgress, storm);

  // 2. Update Drifting Shipping Container Hazards + Near-Miss / Collision
  if (game.collisionCooldown > 0) game.collisionCooldown -= dt;

  _contacts.length = 0;
  // Register hydrofoil hull bow/stern contact foam
  if (craft.inWater) {
    _contacts.push({ x: _bowPos.x, z: _bowPos.z, radius: 2.3, strength: 0.95 });
    _contacts.push({ x: _sternPos.x, z: _sternPos.z, radius: 2.6, strength: 1.05 });
  }
  // Register active flare buoy foam ring
  _contacts.push({ x: game.flareX, z: game.flareZ, radius: 2.4, strength: 0.95 });

  for (let i = 0; i < containers.length; i++) {
    const c = containers[i];
    // Slow storm-driven wave drift
    c.x += 0.85 * c.driftSpeed * storm * dt;
    c.z += 0.52 * c.driftSpeed * storm * dt;
    c.yaw += Math.sin(simTime * 0.4 + i) * 0.08 * dt;

    sampleOcean(c.x, c.z, simTime, storm, _sCont);
    c.mesh.position.set(c.x, _sCont.height - 0.18, c.z);
    _quatCont.setFromUnitVectors(_upAxis, _sCont.normal);
    c.mesh.quaternion.slerp(_quatCont, Math.min(1, dt * 4.0));
    c.mesh.rotateY(c.yaw * 0.01);

    const dx = craft.x - c.x;
    const dz = craft.z - c.z;
    const distC = Math.hypot(dx, dz);

    // Add container contact foam ring when within visual focus
    if (distC < 140 && _contacts.length < 12) {
      _contacts.push({ x: c.x, z: c.z, radius: 4.8, strength: 0.78 });
    }

    if (game.mode === 'playing') {
      // Collision check (generous vertical clearance if player launches CLEAN OVER a container!)
      const verticalClear = craft.y > _sCont.height + 2.35;
      if (!verticalClear && distC < 6.4 && game.collisionCooldown <= 0) {
        game.collisionCooldown = 1.25;
        const nx = dx / Math.max(distC, 0.1);
        const nz = dz / Math.max(distC, 0.1);
        craft.x += nx * (6.8 - distC);
        craft.z += nz * (6.8 - distC);
        craft.vx = craft.vx * 0.45 + nx * 12;
        craft.vz = craft.vz * 0.45 + nz * 12;
        craft.speed = Math.max(10, craft.speed * 0.62);
        game.multiplier = Math.max(1.0, +(game.multiplier - 0.5).toFixed(1));
        game.camShake = 0.85;
        game.splashWetness = 1.0;

        spray.emitLandingBurst(c.mesh.position, 1.15);
        ocean.addRipple(c.x, c.z, simTime, 1.5);
        audio.triggerCollision();
        triggerCallout('CONTAINER IMPACT', 'HULL DEFLECTED · MULTIPLIER REDUCED', 'crimson');
      } else if (!c.grazeAwarded && distC < 15.5 && distC >= 6.4 && craft.speedKts > 38) {
        c.grazeAwarded = true;
        const bonus = Math.round(250 * game.multiplier);
        game.score += bonus;
        craft.boostEnergy = Math.min(1, craft.boostEnergy + 0.18);
        triggerCallout(`CLOSE CALL · +${bonus}`, 'CARGO CONTAINER GRAZED AT HIGH SPEED', 'amber');
      }
    }
  }

  ocean.setContacts(_contacts);
  return dFlare;
}

// --- Camera Rig (Wake-Skimming Chase Cam <-> Rain-Lashed Cockpit Wiper Cam <-> Debrief Heli Cam) ---
function stepCamera(dt) {
  const sinY = Math.sin(craft.yaw);
  const cosY = Math.cos(craft.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;

  // Decay shake & lens splash wetness
  game.camShake = Math.max(0, game.camShake - dt * 2.4);
  game.splashWetness = Math.max(0, game.splashWetness - dt * 0.55);

  const shakeX = (Math.random() - 0.5) * game.camShake * 0.65;
  const shakeY = (Math.random() - 0.5) * game.camShake * 0.55;

  if (game.mode === 'debrief') {
    game.debriefOrbitAngle += dt * 0.34;
    const rad = 22.5;
    _camGoal.set(
      craft.x + Math.sin(game.debriefOrbitAngle) * rad,
      craft.y + 7.2 + Math.sin(simTime * 0.6) * 0.9,
      craft.z + Math.cos(game.debriefOrbitAngle) * rad
    );
    _camCurPos.lerp(_camGoal, Math.min(1, dt * 3.0));
    _camLook.set(craft.x, craft.y + 3.0, craft.z);
    _camCurLook.lerp(_camLook, Math.min(1, dt * 5.0));
    camera.position.copy(_camCurPos);
    camera.lookAt(_camCurLook);
    camera.fov += (56 - camera.fov) * Math.min(1, dt * 4.0);
    camera.updateProjectionMatrix();
    return;
  }

  if (game.isCockpit) {
    // Rigidly coupled inside hydrofoil cockpit behind A-pillars & rain-lashed glass!
    boat.root.updateMatrixWorld(true);
    _camGoal.set(shakeX * 0.18, 1.68 + shakeY * 0.14, -0.28).applyMatrix4(boat.root.matrixWorld);
    _camLook.set(0, 1.48, -32.0).applyMatrix4(boat.root.matrixWorld);

    camera.position.copy(_camGoal);
    camera.up.set(0, 1, 0).applyQuaternion(boat.root.quaternion).lerp(_upAxis, 0.32).normalize();
    camera.lookAt(_camLook);

    const targetFov = 72 + craft.boostActive * 11;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6.0);
    if (camera.near !== 0.3) camera.near = 0.3;
    camera.updateProjectionMatrix();
  } else {
    // Low wake-skimming action chase cam framing the full hydrofoil trimaran & wing sail cleanly!
    camera.up.set(0, 1, 0);
    const isAttract = game.mode === 'attract';
    const chaseDist = isAttract ? 15.8 : (16.8 + craft.boostActive * 2.4);
    // In attract mode, shoot from heroic starboard-aft three-quarter angle framing trimaran right-of-center
    const sideOffset = isAttract ? (9.4 + Math.sin(simTime * 0.28) * 2.4) : 0;

    _camGoal.set(
      craft.x - fwdX * chaseDist + cosY * sideOffset,
      craft.y + (isAttract ? 4.4 : 4.6) + Math.max(0, craft.airtime * 0.55),
      craft.z - fwdZ * chaseDist - sinY * sideOffset
    );

    // Prevent chase lens from ever submerging inside a towering 6m oncoming wave face
    sampleOcean(_camGoal.x, _camGoal.z, simTime, game.stormIntensity, _sCam);
    if (_camGoal.y < _sCam.height + 2.05) {
      _camGoal.y = _sCam.height + 2.05;
    }

    _camCurPos.lerp(_camGoal, Math.min(1, dt * 6.8));
    // Aim slightly port-side in attract mode so the full trimaran + wing sail sits prominently in right-center!
    const lookSide = isAttract ? -2.4 : 0;
    _camLook.set(
      craft.x + fwdX * (isAttract ? 5.2 : 17.5) + cosY * lookSide,
      craft.y + (isAttract ? 3.2 : 3.1) + craft.pitch * 3.0,
      craft.z + fwdZ * (isAttract ? 5.2 : 17.5) - sinY * lookSide
    );
    _camCurLook.lerp(_camLook, Math.min(1, dt * 9.5));

    camera.position.set(_camCurPos.x + shakeX, _camCurPos.y + shakeY, _camCurPos.z);
    camera.lookAt(_camCurLook);

    const targetFov = 58 + Math.min(8, craft.speed * 0.18) + craft.boostActive * 12;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5.5);
    if (camera.near !== 0.45) camera.near = 0.45;
    camera.updateProjectionMatrix();
  }
}

// --- HUD Telemetry Update ---
function updateHUD(dt, flareDist) {
  if (calloutTimer > 0) {
    calloutTimer -= dt;
    if (calloutTimer <= 0) {
      elCallout.classList.remove('visible');
    }
  }

  // Storm clock
  const secs = Math.max(0, game.timeLeft);
  elTimer.textContent = secs.toFixed(1).padStart(4, '0');
  elTimer.classList.toggle('urgent', game.mode === 'playing' && secs <= 12);

  elScore.textContent = Math.round(game.score).toLocaleString();
  elRescues.textContent = String(game.rescues);
  elMult.textContent = `${game.multiplier.toFixed(1)}×`;
  elSpeed.textContent = String(Math.round(craft.speedKts)).padStart(2, '0');

  const bf = Math.min(12, Math.round(4 + game.stormIntensity * 8));
  elBeaufort.textContent = `BEAUFORT ${bf}`;

  if (!craft.inWater && craft.airtime > 0.15) {
    elFoilStatus.textContent = `AIRBORNE ${craft.airtime.toFixed(1)}s`;
    elFoilStatus.dataset.state = 'air';
  } else if (craft.speedKts > 26) {
    elFoilStatus.textContent = craft.boostActive > 0.2 ? 'SURGE FOIL' : 'FOILBORN';
    elFoilStatus.dataset.state = 'foil';
  } else {
    elFoilStatus.textContent = 'HULL PLANING';
    elFoilStatus.dataset.state = 'hull';
  }

  elBoostFill.style.transform = `scaleX(${craft.boostEnergy.toFixed(3)})`;

  // Marine Compass Bearing to Active SOS Flare
  const toX = game.flareX - craft.x;
  const toZ = game.flareZ - craft.z;
  const targetYaw = Math.atan2(-toX, -toZ);
  let rel = targetYaw - craft.yaw;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;

  // Map relative angle [-PI/2 .. +PI/2] onto compass strip [5% .. 95%]
  const normPos = THREE.MathUtils.clamp(0.5 - (rel / (Math.PI * 0.72)) * 0.46, 0.04, 0.96);
  elCompassMarker.style.left = `${(normPos * 100).toFixed(1)}%`;
  elCompassDist.textContent = `${Math.round(flareDist)}m`;

  const hdgDeg = ((Math.round((-craft.yaw * 180) / Math.PI) % 360) + 360) % 360;
  elCompassHdg.textContent = `${String(hdgDeg).padStart(3, '0')}°`;

  // Winch-lock bar when inside rescue perimeter
  const locking = game.mode === 'playing' && game.winchProgress > 0.01;
  elWinchWrap.classList.toggle('active', locking);
  if (locking) {
    elWinchFill.style.transform = `scaleX(${game.winchProgress.toFixed(3)})`;
  }
}

// --- Main 60fps Game Loop with Adaptive DPR Guardrail ---
let lastMs = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let lowFpsStrikes = 0;
const _anchor = new THREE.Vector3();

function animate(nowMs) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
  lastMs = nowMs;
  simTime += dt;

  // Adaptive DPR guardrail for locked 60fps on integrated laptop GPUs
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.6) {
    const fps = fpsFrames / fpsAccum;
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

  // Smooth storm escalation
  game.stormIntensity += (game.targetStorm - game.stormIntensity) * Math.min(1, dt * 0.35);
  game.sunElevationDeg += (game.targetSunElev - game.sunElevationDeg) * Math.min(1, dt * 0.30);

  // Countdown storm-surge rescue clock during active sortie
  if (game.mode === 'playing') {
    game.timeLeft -= dt;
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      finishSortie();
    }
  }

  // 1. Step 4-point hydrofoil physics
  stepCraftPhysics(dt);

  // 2. Step SOS rescue buoy, winch lock & drifting containers
  const flareDist = stepWorldEntities(dt);

  // 3. Step camera rig
  stepCamera(dt);

  // 4. Update sky, volumetric thunderheads, lightning & dynamic PMREM
  _anchor.set(craft.x, 0, craft.z);
  const skyState = sky.update(dt, simTime, _anchor, {
    sunElevationDeg: game.sunElevationDeg,
    stormIntensity: game.stormIntensity,
    cloudCoverage: 0.62 + game.stormIntensity * 0.28,
    rainIntensity: 0.55 + game.stormIntensity * 0.45,
    autoLightning: true,
    forwardDir: _fwd
  });

  // 5. Update 8-octave ocean shader & local lights (searchlight + SOS crimson flare!)
  _boatPos.set(craft.x, craft.y, craft.z);
  _flarePos.set(game.flareX, _sBuoy.height + 2.6, game.flareZ);
  ocean.setDynamicLights({
    boatPos: _boatPos,
    boatForward: _fwd,
    searchlightIntensity: 0.95 + game.stormIntensity * 0.55,
    flarePos: _flarePos,
    flareIntensity: flareBuoy.getFlareIntensity(simTime) * 1.45
  });
  ocean.update(simTime, _anchor, skyState);

  // 6. Update instanced sea-spray & 3D falling storm rain
  spray.update(dt, skyState);
  rain.update(simTime, camera.position, skyState, game.isCockpit ? 0.25 : 0.1);

  // 7. Update HalfFloat Action-Cam Post-Processing (Crepuscular God-Rays, GPU Eye-Adaptation AgX, Rain & Wiper!)
  const baseLensRain = game.isCockpit ? (0.68 + game.stormIntensity * 0.30) : (game.stormIntensity * 0.14);
  const exposure = THREE.MathUtils.lerp(1.38, 1.06, THREE.MathUtils.smoothstep(game.sunElevationDeg, -6, 10));
  composer.update(dt, simTime, {
    exposure,
    barrelAmount: game.isCockpit ? 0.088 : 0.044,
    chromatic: game.isCockpit ? 0.0022 : 0.0014,
    lensRain: baseLensRain,
    wiperActive: game.isCockpit,
    wiperRate: 1.85 + game.stormIntensity * 0.55,
    lightningFlash: skyState.lightningFlash,
    boostFactor: craft.boostActive,
    splashWetness: game.splashWetness,
    skyState
  });

  // 8. Update Procedural Web Audio
  audio.update(dt, {
    stormIntensity: game.stormIntensity,
    speedKts: craft.speedKts,
    boostFactor: craft.boostActive,
    inWater: craft.inWater ? 1 : 0,
    isCockpit: game.isCockpit,
    lensRain: baseLensRain + game.splashWetness * 0.4,
    activeGame: game.mode === 'playing',
    flareDist
  });

  // 9. Update HUD & Render Frame
  updateHUD(dt, flareDist);
  composer.render();
}

window.__beaufort = {
  game,
  craft,
  keys,
  touchKeys,
  startSortie,
  restartSortie
};

requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
