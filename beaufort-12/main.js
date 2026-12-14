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
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import { mountMinimalHUD, getRecommendedPixelRatio, getSavedQualityTier } from '../engine/afterlight/minimal-hud.js';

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
const btnAutoTour = document.getElementById('btn-autotour');
const btnView = document.getElementById('btn-view');
const btnSky = document.getElementById('btn-sky');
const btnBolt = document.getElementById('btn-bolt');
const btnWire = document.getElementById('btn-wire');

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
let qualityTier = getSavedQualityTier();
let currentDpr = qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : Math.min(getRecommendedPixelRatio('balanced'), 1.15);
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
const SKY_PRESETS = [
  { name: 'Storm Break', sunElev: 2.2, storm: 0.80, cloud: 0.72, rain: 0.46 },
  { name: 'Emerald Squall', sunElev: 0.8, storm: 0.92, cloud: 0.82, rain: 0.68 },
  { name: 'Golden Gale', sunElev: 5.4, storm: 0.60, cloud: 0.60, rain: 0.28 },
  { name: 'Midnight Surge', sunElev: -4.2, storm: 0.94, cloud: 0.80, rain: 0.74 }
];
const CINEMA_VIEWS = [
  { id: 'hero34', label: 'Storm 3/4', dist: 17.8, side: 9.8, height: 4.5, lookFwd: 4.6, lookSide: -0.7, lookH: 4.3, fov: 56, dof: 0.0 },
  { id: 'macroFoil', label: 'Macro Foil', dist: 11.4, side: 10.6, height: 2.75, lookFwd: 1.6, lookSide: 0.1, lookH: 3.9, fov: 52, dof: 0.24 },
  { id: 'bowSpray', label: 'Bow Spray', dist: -18.4, side: 10.4, height: 3.6, lookFwd: -0.6, lookSide: 0.2, lookH: 4.3, fov: 55, dof: 0.0 },
  { id: 'horizon', label: 'High Squall', dist: 24.8, side: -11.5, height: 9.6, lookFwd: 7.4, lookSide: 0.0, lookH: 3.6, fov: 58, dof: 0.0 }
];

const sky = createStormSky(renderer, scene, {
  sunElevationDeg: SKY_PRESETS[0].sunElev,
  sunAzimuthRad: -0.44,
  stormIntensity: SKY_PRESETS[0].storm,
  cloudCoverage: SKY_PRESETS[0].cloud,
  rainIntensity: SKY_PRESETS[0].rain,
  enableShadows: true
});

const ocean = createOcean();
scene.add(ocean.mesh);

const rain = createRainSystem(2600);
scene.add(rain.mesh);

const boat = createHydrofoil();
scene.add(boat.root);

const spray = createSpraySystem(680);
scene.add(spray.mesh);

const flareBuoy = createFlareBuoy();
scene.add(flareBuoy.root);

const composer = createStormComposer(renderer, scene, camera);
const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0x3be8c4,
  secondaryHex: 0xffb84d,
  backdropHex: 0x050c14,
  skipObjects: [sky.skyMesh, rain.mesh, spray.mesh],
  maxDist: 165.0
});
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
  peakStorm: SKY_PRESETS[0].storm,
  stormIntensity: SKY_PRESETS[0].storm,
  targetStorm: SKY_PRESETS[0].storm,
  sunElevationDeg: SKY_PRESETS[0].sunElev,
  targetSunElev: SKY_PRESETS[0].sunElev,
  skyPresetIdx: 0,
  autoTour: true,
  viewIdx: 0,
  viewCycleTimer: 0,
  dofAmount: 0.16,
  focusDist: 17.5,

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
  if (btnCam) {
    btnCam.classList.toggle('active', game.isCockpit);
    btnCam.innerHTML = game.isCockpit
      ? 'CAM: COCKPIT<span class="kb-hint"> [C]</span>'
      : 'CAM: CHASE<span class="kb-hint"> [C]</span>';
  }
}

function syncMuteBtn(muted) {
  if (btnMute) {
    btnMute.innerHTML = muted
      ? 'AUDIO: OFF<span class="kb-hint"> [M]</span>'
      : 'AUDIO: ON<span class="kb-hint"> [M]</span>';
    btnMute.classList.toggle('active', !muted);
  }
  if (minimalHud) minimalHud.syncSoundUI();
}

function toggleHud() {
  game.hudHidden = !game.hudHidden;
  hudRoot.classList.toggle('hud-hidden', game.hudHidden);
  if (minimalHud) minimalHud.toggleCleanCanvas(game.hudHidden);
}

function applySkyPreset(idx) {
  game.skyPresetIdx = ((idx % SKY_PRESETS.length) + SKY_PRESETS.length) % SKY_PRESETS.length;
  const p = SKY_PRESETS[game.skyPresetIdx];
  game.targetStorm = p.storm;
  game.targetSunElev = p.sunElev;
  if (btnSky) btnSky.innerHTML = `<span class="dock-prefix">Sky: </span>${p.name}`;
  return p.name;
}

function setCinemaView(idx, disableTour = false) {
  game.viewIdx = ((idx % CINEMA_VIEWS.length) + CINEMA_VIEWS.length) % CINEMA_VIEWS.length;
  if (disableTour) {
    game.autoTour = false;
    if (btnAutoTour) btnAutoTour.classList.remove('active');
  }
  game.viewCycleTimer = 0;
  if (game.isCockpit) setCameraMode(false);
  if (btnView) btnView.innerHTML = `<span class="dock-prefix">View: </span>${CINEMA_VIEWS[game.viewIdx].label}`;
}

function toggleAutoTour() {
  game.autoTour = !game.autoTour;
  game.viewCycleTimer = 0;
  if (btnAutoTour) btnAutoTour.classList.toggle('active', game.autoTour);
  return game.autoTour;
}

function triggerBoltStrike() {
  audio.unlock();
  sky.triggerLightning(_boatPos.set(craft.x, 0, craft.z), _fwd);
}

// --- Radical Minimalist Afterlight HUD Drawer (Balanced/Ultra DPR, Lyria Sound, Views, Sky, Bolt, Wireframe, Clean Canvas) ---
const minimalHud = mountMinimalHUD({
  renderBack: false,
  renderTitle: false,
  bindCleanCanvasKey: true,
  viewpoints: [
    ...CINEMA_VIEWS.map((v, idx) => ({
      label: v.label,
      onSelect: () => setCinemaView(idx, true),
    })),
    {
      label: 'Cockpit',
      onSelect: () => {
        audio.unlock();
        setCameraMode(true);
      },
    },
  ],
  onQualityChange: (tier, dpr) => {
    qualityTier = tier;
    currentDpr = tier === 'ultra' ? dpr : Math.min(dpr, 1.15);
    renderer.setPixelRatio(currentDpr);
    composer.resize(window.innerWidth, window.innerHeight);
  },
  onSoundToggle: () => {
    const m = audio.toggleMute();
    syncMuteBtn(m);
  },
  onWireframeToggle: () => {
    wireSweep.triggerSweep();
  },
  extraActions: [
    {
      label: 'Auto Tour',
      badge: 'On',
      onClick: (btn) => {
        const on = toggleAutoTour();
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = on ? 'On' : 'Off';
      },
    },
    {
      label: 'Storm Sky',
      badge: SKY_PRESETS[0].name,
      onClick: (btn) => {
        const name = applySkyPreset(game.skyPresetIdx + 1);
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = name;
      },
    },
    {
      label: 'Lightning Bolt',
      badge: 'L',
      onClick: () => triggerBoltStrike(),
    },
    {
      label: 'Glass Tide Lab',
      badge: '↗',
      onClick: () => { window.location.href = './lab-glass-tide.html'; },
    },
  ],
});

// --- Controls & UI Bindings ---
if (btnStart) btnStart.addEventListener('click', startSortie);
if (btnRestart) btnRestart.addEventListener('click', restartSortie);
if (btnCam) btnCam.addEventListener('click', () => {
  audio.unlock();
  setCameraMode(!game.isCockpit);
});
if (btnMute) btnMute.addEventListener('click', () => {
  const m = audio.toggleMute();
  syncMuteBtn(m);
});
if (btnHud) btnHud.addEventListener('click', toggleHud);
if (btnAutoTour) btnAutoTour.addEventListener('click', toggleAutoTour);
if (btnView) btnView.addEventListener('click', () => setCinemaView(game.viewIdx + 1, true));
if (btnSky) btnSky.addEventListener('click', () => applySkyPreset(game.skyPresetIdx + 1));
if (btnBolt) btnBolt.addEventListener('click', triggerBoltStrike);
if (btnWire) {
  btnWire.addEventListener('click', () => {
    wireSweep.triggerSweep();
    btnWire.classList.toggle('active', wireSweep.active);
  });
}

function handleKey(e, down) {
  const k = e.key.toLowerCase();
  // Wireframe sweep shortcut works cleanly without exiting attract mode!
  if (down && !e.ctrlKey && !e.metaKey && !e.altKey && k === 'x') {
    wireSweep.triggerSweep();
    if (btnWire) btnWire.classList.toggle('active', wireSweep.active);
    return;
  }
  const isMove =
    k === 'w' || k === 'arrowup' ||
    k === 's' || k === 'arrowdown' ||
    k === 'a' || k === 'arrowleft' ||
    k === 'd' || k === 'arrowright' ||
    k === ' ';

  if (down && isMove && game.mode === 'attract' && !e.shiftKey) {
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
  } else if (k === 'l') {
    triggerBoltStrike();
  } else if (k === 'r') {
    restartSortie();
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

// Stage tap in attract mode does NOT accidentally launch if tapping UI dock; double-click launches or use Take Command!
renderer.domElement.addEventListener('dblclick', (e) => {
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
  const v0 = CINEMA_VIEWS[0];
  _camCurPos.set(v0.side, craft.y + v0.height, v0.dist);
  _camCurLook.set(v0.lookSide, craft.y + v0.lookH, -v0.lookFwd);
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

  // --- Exact 5-Point Gerstner Ocean Sampling (matching exact AC75 trimaran ama beam +/-3.5m!) ---
  sampleOcean(craft.x + fwdX * 4.8, craft.z + fwdZ * 4.8, simTime, storm, _sBow);
  sampleOcean(craft.x - fwdX * 4.4, craft.z - fwdZ * 4.4, simTime, storm, _sStern);
  sampleOcean(craft.x - rightX * 3.5, craft.z - rightZ * 3.5, simTime, storm, _sPort);
  sampleOcean(craft.x + rightX * 3.5, craft.z + rightZ * 3.5, simTime, storm, _sStbd);
  sampleOcean(craft.x, craft.z, simTime, storm, _sCenter);

  const avgH = (_sBow.height + _sStern.height + _sPort.height + _sStbd.height) * 0.25;
  // Local wave crest envelope prevents steep swells from ever slicing silently through carbon hulls or mast base!
  const crestEnvelopeH = Math.max(
    avgH,
    _sCenter.height * 0.94 + avgH * 0.06,
    Math.max(_sPort.height, _sStbd.height) * 0.80 + avgH * 0.20,
    _sBow.height * 0.76 + avgH * 0.24
  );
  const wavePitch = Math.atan2(_sBow.height - _sStern.height, 9.2);
  const waveRoll = Math.atan2(_sPort.height - _sStbd.height, 7.0);

  // True AC75 hydrofoil ride height: carbon hulls & arched crossbeams fly cleanly above swells while T-foil struts slice water!
  const foilFactor = THREE.MathUtils.smoothstep(craft.speed, 10, 24);
  const targetSurfaceY = crestEnvelopeH + 0.36 + foilFactor * (0.94 + craft.foilTrim * 0.26);

  // Check hydrofoil contact vs airborne crest launch
  const wasInWater = craft.inWater;
  const foilClearance = craft.y - (crestEnvelopeH + 2.15);
  craft.inWater = foilClearance <= 0.18;

  if (craft.inWater) {
    // Hydrodynamic spring-damper buoyancy + crest-ramp launch lift!
    const depthErr = targetSurfaceY - craft.y;
    const springF = depthErr * 32.0 - craft.vy * 7.2;

    // Ascending wave slope projects high-speed forward momentum upward -> crisp crest launches!
    const slopeRamp = Math.max(0, (_sBow.height - _sStern.height) / 9.2);
    const crestLift = slopeRamp * craft.speed * (0.52 + craft.boostActive * 0.55 + Math.max(0, craft.foilTrim) * 0.42);

    craft.vy += (springF + crestLift) * dt;
    craft.y += craft.vy * dt;

    // Hard hull-bottom wave clearance floor so a steep swell NEVER slices straight through cockpit or mast base!
    if (craft.y < crestEnvelopeH + 0.34) {
      craft.y = crestEnvelopeH + 0.34;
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
  const spdNormVis = Math.min(1.2, craft.speed / 30);
  boat.updateVisuals(dt, simTime, craft.boostActive, storm, craft.inWater, spdNormVis);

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
  flareBuoy.update(simTime, game.winchProgress, storm, dFlare);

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

  const _sCF = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
  const _sCB = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
  const _sCL = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
  const _sCR = { height: 0, normal: new THREE.Vector3(), steepness: 0 };
  const _contEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _contTargetQ = new THREE.Quaternion();

  for (let i = 0; i < containers.length; i++) {
    const c = containers[i];
    // Slow storm-driven wave drift
    c.x += 0.85 * c.driftSpeed * storm * dt;
    c.z += 0.52 * c.driftSpeed * storm * dt;
    c.yaw += Math.sin(simTime * 0.4 + i) * 0.08 * dt;

    // Exact 4-point Gerstner buoyancy matching GLSL ocean 1:1 — heavy containers sit 65% waterlogged so zero end EVER floats!
    const isRaft = Boolean(c.mesh.userData.isLifeRaft);
    const halfL = isRaft ? 1.55 : 3.9;
    const halfW = isRaft ? 1.55 : 1.15;
    const sy = Math.sin(c.yaw);
    const cy = Math.cos(c.yaw);
    sampleOcean(c.x - sy * halfL, c.z - cy * halfL, simTime, storm, _sCF);
    sampleOcean(c.x + sy * halfL, c.z + cy * halfL, simTime, storm, _sCB);
    sampleOcean(c.x - cy * halfW, c.z + sy * halfW, simTime, storm, _sCL);
    sampleOcean(c.x + cy * halfW, c.z - sy * halfW, simTime, storm, _sCR);
    sampleOcean(c.x, c.z, simTime, storm, _sCont);

    const minEndH = Math.min(_sCF.height, _sCB.height, _sCL.height, _sCR.height);
    const avgH = (_sCF.height + _sCB.height + _sCL.height + _sCR.height + _sCont.height) * 0.2;
    // Containers list dramatically at ~24 deg roll with full corrugated sidewalls visible during active slalom gameplay;
    // keep attract-mode Auto Tour ocean vista 100% pure (zero half-sunk dark hull/plank slivers near the hydrofoil!)
    const waterloggedH = isRaft ? (avgH - 0.24) : (Math.min(avgH, minEndH + 0.45) - 0.48);
    c.mesh.position.set(c.x, waterloggedH, c.z);

    const pitch = Math.atan2(_sCF.height - _sCB.height, halfL * 2);
    const roll = Math.atan2(_sCL.height - _sCR.height, halfW * 2);
    if (c.mesh.userData.isBeacon) {
      // Gently bob & tilt sculpted maritime lattice spar beacon with wave normal + pendulum heave
      const heave = Math.sin(simTime * 1.45 + i * 1.7) * 0.14;
      c.mesh.position.y = avgH + 0.08 + heave;
      _contTargetQ.setFromUnitVectors(_upAxis, _sCont.normal);
      c.mesh.quaternion.slerp(_contTargetQ, Math.min(1, dt * 4.2));
      // Pulsing amber/red nautical strobe beacon cadence
      if (c.mesh.userData.strobeHaloMat) {
        const ph = (simTime + c.mesh.userData.strobePhase) % 2.1;
        const p = (ph < 0.14 || (ph > 0.30 && ph < 0.42)) ? 1.0 : 0.10;
        c.mesh.userData.strobeHaloMat.uniforms.uPulse.value = p;
        if (c.mesh.userData.isRedStrobe) {
          c.mesh.userData.strobeMat.color.setRGB(4.8 * p, 0.72 * p, 0.34 * p);
        } else {
          c.mesh.userData.strobeMat.color.setRGB(5.0 * p, 2.75 * p, 0.42 * p);
        }
      }
    } else {
      const listBias = (i % 2 === 0 ? 1 : -1) * 0.42;
      _contEuler.set(pitch * 0.85, c.yaw, roll * 0.85 + listBias, 'YXZ');
      _contTargetQ.setFromEuler(_contEuler);
      c.mesh.quaternion.slerp(_contTargetQ, Math.min(1, dt * 6.5));
    }

    const dx = craft.x - c.x;
    const dz = craft.z - c.z;
    const distC = Math.hypot(dx, dz);

    // Near-camera clearance cull + pure attract-mode sea (shipping containers spawn cleanly in TAKE COMMAND gameplay!)
    const camDistC = camera.position.distanceTo(c.mesh.position);
    const attractSafe = (game.mode === 'attract' && !isRaft) ? false : true;
    c.mesh.visible = camDistC > (isRaft ? 7.8 : 15.5) && attractSafe;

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
    // Low wake-skimming action chase cam OR Auto-Tour Curated Cinema Views!
    camera.up.set(0, 1, 0);
    const isAttract = game.mode === 'attract';
    const isPortrait = window.innerHeight > window.innerWidth;

    if (isAttract) {
      if (game.autoTour) {
        game.viewCycleTimer += dt;
        if (game.viewCycleTimer >= 9.5) {
          game.viewCycleTimer = 0;
          game.viewIdx = (game.viewIdx + 1) % CINEMA_VIEWS.length;
          if (btnView) btnView.innerHTML = `<span class="dock-prefix">View: </span>${CINEMA_VIEWS[game.viewIdx].label}`;
        }
      }
      const v = CINEMA_VIEWS[game.viewIdx];
      const portraitPull = isPortrait ? 1.38 : 1.0;
      const sway = Math.sin(simTime * 0.32) * 1.45;
      const chaseDist = v.dist * portraitPull;
      const sideOffset = (v.side + sway) * (isPortrait ? 0.92 : 1.0);

      _camGoal.set(
        craft.x - fwdX * chaseDist + cosY * sideOffset,
        craft.y + v.height + Math.max(0, craft.airtime * 0.45),
        craft.z - fwdZ * chaseDist - sinY * sideOffset
      );

      sampleOcean(_camGoal.x, _camGoal.z, simTime, game.stormIntensity, _sCam);
      if (_camGoal.y < _sCam.height + 2.0) {
        _camGoal.y = _sCam.height + 2.0;
      }

      _camCurPos.lerp(_camGoal, Math.min(1, dt * 3.2));
      const lookSide = isPortrait ? 0 : v.lookSide;
      _camLook.set(
        craft.x + fwdX * v.lookFwd + cosY * lookSide,
        craft.y + v.lookH + craft.pitch * 2.2,
        craft.z + fwdZ * v.lookFwd - sinY * lookSide
      );
      _camCurLook.lerp(_camLook, Math.min(1, dt * 4.8));

      camera.position.set(_camCurPos.x + shakeX, _camCurPos.y + shakeY, _camCurPos.z);
      camera.lookAt(_camCurLook);

      const targetFov = (isPortrait ? v.fov + 8 : v.fov) + craft.boostActive * 6;
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3.5);
      if (camera.near !== 0.45) camera.near = 0.45;
      camera.updateProjectionMatrix();

      // Track smooth Bokeh DoF focal distance directly onto the carbon-fiber hydrofoil!
      const distToBoat = camera.position.distanceTo(_boatPos.set(craft.x, craft.y + 1.8, craft.z));
      game.focusDist += (distToBoat - game.focusDist) * Math.min(1, dt * 6.0);
      game.dofAmount += (v.dof - game.dofAmount) * Math.min(1, dt * 3.2);
    } else {
      const chaseDist = (isPortrait ? 20.5 : 16.8) + craft.boostActive * 2.4;
      _camGoal.set(
        craft.x - fwdX * chaseDist,
        craft.y + 4.6 + Math.max(0, craft.airtime * 0.55),
        craft.z - fwdZ * chaseDist
      );

      sampleOcean(_camGoal.x, _camGoal.z, simTime, game.stormIntensity, _sCam);
      if (_camGoal.y < _sCam.height + 2.05) {
        _camGoal.y = _sCam.height + 2.05;
      }

      _camCurPos.lerp(_camGoal, Math.min(1, dt * 6.8));
      _camLook.set(
        craft.x + fwdX * 17.5,
        craft.y + 3.1 + craft.pitch * 3.0,
        craft.z + fwdZ * 17.5
      );
      _camCurLook.lerp(_camLook, Math.min(1, dt * 9.5));

      camera.position.set(_camCurPos.x + shakeX, _camCurPos.y + shakeY, _camCurPos.z);
      camera.lookAt(_camCurLook);

      const targetFov = (isPortrait ? 66 : 58) + Math.min(8, craft.speed * 0.18) + craft.boostActive * 12;
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5.5);
      if (camera.near !== 0.45) camera.near = 0.45;
      camera.updateProjectionMatrix();
      game.dofAmount += (0.0 - game.dofAmount) * Math.min(1, dt * 5.0);
    }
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

  // Adaptive DPR guardrail for locked 60fps in Balanced mode
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.6) {
    const fps = fpsFrames / fpsAccum;
    if (qualityTier === 'balanced' && fps < 48 && currentDpr > 1.05) {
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

  // 5. Update 8-octave ocean shader & local lights (searchlight + hydrofoil foil-strut wakes + SOS flare + hull bounce!)
  _boatPos.set(craft.x, craft.y, craft.z);
  _flarePos.set(game.flareX, _sBuoy.height + 2.6, game.flareZ);
  boat.updateFlareBounce(_flarePos, flareDist, simTime, game.stormIntensity);
  ocean.setDynamicLights({
    boatPos: _boatPos,
    boatForward: _fwd,
    boatRight: _right,
    boatSpeed: craft.speed,
    searchlightIntensity: 0.95 + game.stormIntensity * 0.55,
    flarePos: _flarePos,
    flareIntensity: flareBuoy.getFlareIntensity(simTime) * 1.45
  });
  ocean.update(simTime, _anchor, skyState);

  // 6. Update instanced sea-spray & 3D falling storm rain
  spray.update(dt, skyState);
  rain.update(simTime, camera.position, skyState, game.isCockpit ? 0.25 : 0.1);

  // 7. Update HalfFloat Action-Cam Post-Processing (Crepuscular God-Rays, GPU Eye-Adaptation AgX, FXAA, Bokeh DoF, Rain & Wiper!)
  const baseLensRain = game.isCockpit ? (0.68 + game.stormIntensity * 0.30) : 0.0;
  const exposure = THREE.MathUtils.lerp(1.34, 1.08, THREE.MathUtils.smoothstep(game.sunElevationDeg, -6, 10));
  composer.update(dt, simTime, {
    exposure,
    barrelAmount: game.isCockpit ? 0.088 : 0.016,
    chromatic: game.isCockpit ? 0.0008 : 0.00018,
    lensRain: baseLensRain,
    wiperActive: game.isCockpit,
    wiperRate: 1.85 + game.stormIntensity * 0.55,
    lightningFlash: skyState.lightningFlash,
    boostFactor: craft.boostActive,
    splashWetness: game.splashWetness,
    dofAmount: game.isCockpit ? 0.0 : game.dofAmount,
    focusDist: game.focusDist,
    skyState
  });
  wireSweep.update(dt, simTime);
  if (btnWire) btnWire.classList.toggle('active', wireSweep.active);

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

  // 9. Update HUD & Render Frame (+ Real-Time Wireframe Sweep Overlay)
  updateHUD(dt, flareDist);
  composer.render();
  wireSweep.render();
}

window.__beaufort = {
  game,
  craft,
  keys,
  touchKeys,
  boat,
  wireSweep,
  startSortie,
  restartSortie,
  setCinemaView,
  applySkyPreset,
  triggerBoltStrike
};

requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
