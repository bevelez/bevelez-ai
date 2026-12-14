// BLACK ASPHALT: WRECKAGE — Cassette No. 13 Main Orchestrator
// Upgraded with @engine-afterlight RGBA16F HDR Post-Pipeline (4x MSAA, Airtight NaN/Inf Firewall,
// Circular Bokeh DoF, AgX Punchy, 5-Mip Bloom, Clamped Unsharp Mask & 35mm Grain), Real-Time
// Lit <-> Wireframe CAD Sweep (`Shift+W` / mobile `WIRE`), Curated 4-Angle `Auto tour` Director Cam,
// Live Atmosphere Presets (Golden Dusk / Midnight Storm / Amber Heat), Selectable CC BY 4.0 Hero Fleet
// (Porsche 930 Turbo default, RX-7 FD, Tiara GT '83, '69 Muscle), and 100% Playable Vehicular Combat!

import * as THREE from 'three';

import { createGIRuntime } from './gi-runtime.js';
import { createBlackAsphaltV2Assets } from './v2-assets.js';
import { setVehicleGIRuntime, setVehicleV2Assets, HERO_FLEET } from './vehicles.js';
import { createFloodedAsphalt, ARENA_HALF } from './asphalt.js';
import { createBrutalistArena, ATMOSPHERE_PRESETS } from './arena.js';
import { createCombatSimulation } from './physics.js';
import { createAsphaltAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createAfterlightPost } from '../engine/afterlight/afterlight-post.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';

const asphaltLoader = createGracefulLoader({
  title: 'Black Asphalt',
  subtitle: 'Nocturnal Dusk · Wet Viaduct Showcase',
  accent: '#f59b42',
  bg: '#080a10',
  bgMid: '#221514',
  minShowMs: 120,
  maxWaitMs: 2400
});

// --- DOM Elements ---
const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const debriefOverlay = document.getElementById('debrief-overlay');
const damageVignette = document.getElementById('damage-vignette');

const btnPlay = document.getElementById('btn-play');
const btnRedeploy = document.getElementById('btn-redeploy');
const btnAutoTour = document.getElementById('btn-auto-tour');
const btnView = document.getElementById('btn-view');
const btnAtmo = document.getElementById('btn-atmo');
const btnCar = document.getElementById('btn-car');
const btnWire = document.getElementById('btn-wire');
const btnHideDock = document.getElementById('btn-hide-dock');

const btnAtmoPlay = document.getElementById('btn-atmo-play');
const btnWirePlay = document.getElementById('btn-wire-play');
const btnCam = document.getElementById('btn-cam');
const btnGi = document.getElementById('btn-gi');
const btnMute = document.getElementById('btn-mute');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');

const elDockViewLabel = document.getElementById('dock-view-label');
const elDockAtmoLabel = document.getElementById('dock-atmo-label');
const elDockCarLabel = document.getElementById('dock-car-label');

const elScore = document.getElementById('hud-score');
const elMult = document.getElementById('hud-mult');
const elWave = document.getElementById('hud-wave');
const elWaveName = document.getElementById('hud-wave-name');
const elRivals = document.getElementById('hud-rivals');
const elSpeed = document.getElementById('hud-speed');
const elHullFill = document.getElementById('hull-fill');
const elHullVal = document.getElementById('hull-val');
const elNitroFill = document.getElementById('nitro-fill');
const elHydroBadge = document.getElementById('hydro-badge');
const elCamLabel = document.getElementById('hud-cam-label');
const elFeed = document.getElementById('combat-feed');
const elWaveBanner = document.getElementById('wave-banner');
const elWaveBannerSub = document.getElementById('wave-banner-sub');
const elBossWrap = document.getElementById('boss-bar-wrap');
const elBossFill = document.getElementById('boss-fill');
const elCrosshair = document.getElementById('hood-crosshair');
const radarCanvas = document.getElementById('hud-radar');
const radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;

// Debrief elements
const elDebriefTag = document.getElementById('debrief-tag');
const elDebriefTitle = document.getElementById('debrief-title');
const elDebriefGrade = document.getElementById('debrief-grade');
const elDebriefScore = document.getElementById('debrief-score');
const elDebriefKills = document.getElementById('debrief-kills');
const elDebriefPillars = document.getElementById('debrief-pillars');
const elDebriefMult = document.getElementById('debrief-mult');
const elDebriefTime = document.getElementById('debrief-time');

// --- Renderer (Linear HDR -> Single AgX Punchy Tonemap in Afterlight Post Pipeline) ---
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const dprCap = isCoarsePointer ? 1.25 : 1.5;
let currentDpr = Math.min(window.devicePixelRatio || 1, dprCap);
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// --- Scene & Camera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.25, 380);

// --- Core World, CC BY 4.0 Sketchfab Fleet + Blender 4.5 Assets, C++20 GI & Simulation ---
const giRuntime = createGIRuntime();
let arena = null;
const v2Assets = createBlackAsphaltV2Assets(renderer);
setVehicleGIRuntime(giRuntime);
setVehicleV2Assets(v2Assets);
arena = createBrutalistArena(renderer, scene, giRuntime, v2Assets);
const asphalt = createFloodedAsphalt(renderer, scene, giRuntime, arena.asphaltUv2Rect, v2Assets);
asphalt.syncAtmosphere(arena.getAtmosphere());
const audio = createAsphaltAudio();

// Load Pre-Baked C++20 3-Bounce GI Lightmaps & 3D L1 SH Probes
const giLoadPromise = giRuntime.loadFromAssets('./assets/black-asphalt')
  .then(() => { syncGIButtonUI(); })
  .catch((err) => {
    console.error('[Black Asphalt] C++ GI bake load failed (retaining fallback):', err);
  });

// Dismiss graceful loader as soon as hero Porsche + wet asphalt + viaduct piers arrive (zero ghost curtain at t=2s!)
v2Assets.heroReadyPromise.then(() => {
  asphaltLoader.setProgress(0.98, 'Reflecting golden dusk over wet tarmac…');
  asphaltLoader.done();
});

// --- Upgraded Afterlight Cinema Post-Processing (4x MSAA, NaN Firewall, Bokeh DoF, AgX Punchy) ---
const post = createAfterlightPost(renderer, scene, camera, {
  preset: 'velocity',
  toneMapping: 'agx-punchy',
  exposureEV: arena.getAtmosphere().postExposureEV,
  autoExposure: true,
  autoExposureKey: 0.20,
  autoExposureSpeed: 0.85,
  bloomStrength: 0.22,
  bloomThreshold: 1.08,
  bloomKnee: 0.45,
  lensDirtStrength: 0.20,
  splitToneStrength: 0.34,
  gradeSaturation: 1.06,
  gradeWarmth: arena.getAtmosphere().postWarmth,
  shadowLift: 0.008,
  sharpness: isCoarsePointer ? 0.46 : 0.64,
  grainStrength: isCoarsePointer ? 0.008 : 0.012,
  vignetteStrength: 0.34,
  chromaticAberration: 0.0008,
  dofEnabled: true,
  focusDist: 5.5,
  aperture: 2.8,
  focalLengthMm: 42,
  dofMaxCoC: isCoarsePointer ? 12 : 16,
  dofBokehHighlight: 0.32,
  msaaSamples: 4
});

// --- Real-Time Lit <-> Wireframe CAD Inspection Sweep (`Shift+W` / mobile `WIRE`) ---
const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: arena.getAtmosphere().wireAccent,
  secondaryHex: arena.getAtmosphere().wireSecondary,
  backdropHex: 0x070a12,
  maxDist: 145
});

// --- Curated 4-Angle Auto Tour Director Views ---
const TOUR_VIEWS = [
  {
    id: 'hero-34',
    label: 'Hero 3/4',
    dofEnabled: true,
    aperture: 2.8,
    focalLengthMm: 42,
    maxCoC: isCoarsePointer ? 10 : 14,
    bokehHighlight: 0.32
  },
  {
    id: 'macro-wheel',
    label: 'Macro Wheel',
    dofEnabled: true,
    aperture: 2.8,
    focalLengthMm: 50,
    maxCoC: isCoarsePointer ? 10 : 14,
    bokehHighlight: 0.38
  },
  {
    id: 'viaduct-wide',
    label: 'Viaduct Wide',
    dofEnabled: false,
    aperture: 5.6,
    focalLengthMm: 28,
    maxCoC: 8,
    bokehHighlight: 0.20
  },
  {
    id: 'tail-chase',
    label: 'Tail Chase',
    dofEnabled: true,
    aperture: 2.6,
    focalLengthMm: 40,
    maxCoC: isCoarsePointer ? 10 : 14,
    bokehHighlight: 0.34
  }
];

let autoTourEnabled = true;
let activeViewIdx = 0;
let tourSegmentTime = 0;
const TOUR_SEGMENT_SEC = 6.5;

let activeCarIdx = 0;
let camMode = 'chase'; // 'chase' | 'hood'
let hudHidden = false;
let camShake = 0;
let impactChroma = 0;
let damageFlash = 0;
let waveBannerTimer = 0;

function syncDockUI() {
  if (btnAutoTour) btnAutoTour.classList.toggle('active', autoTourEnabled);
  if (elDockViewLabel) elDockViewLabel.textContent = TOUR_VIEWS[activeViewIdx].label;
  if (elDockAtmoLabel) elDockAtmoLabel.textContent = arena.getAtmosphere().label;
  if (elDockCarLabel) elDockCarLabel.textContent = HERO_FLEET[activeCarIdx].label;
  if (btnAtmoPlay) btnAtmoPlay.textContent = arena.getAtmosphere().label.split(' ')[0].toUpperCase();
}

function setTourView(idx, snapCamera = false) {
  activeViewIdx = ((idx % TOUR_VIEWS.length) + TOUR_VIEWS.length) % TOUR_VIEWS.length;
  tourSegmentTime = 0;
  if (snapCamera) camNeedsSnap = true;
  syncDockUI();
}

function cycleAtmosphere(targetIdx = null) {
  const nextIdx = targetIdx === null
    ? (arena.getAtmosphereIndex() + 1) % ATMOSPHERE_PRESETS.length
    : targetIdx;
  const preset = arena.setAtmosphere(nextIdx);
  asphalt.syncAtmosphere(preset);
  post.setOptions({
    exposureEV: preset.postExposureEV,
    gradeWarmth: preset.postWarmth
  });
  wireSweep.setPalette(preset.wireAccent, preset.wireSecondary, 0x070a12);
  syncDockUI();
  return preset;
}

function cycleHeroCar(targetIdx = null) {
  activeCarIdx = targetIdx === null
    ? (activeCarIdx + 1) % HERO_FLEET.length
    : ((targetIdx % HERO_FLEET.length) + HERO_FLEET.length) % HERO_FLEET.length;
  const fleetItem = HERO_FLEET[activeCarIdx];
  sim.setPlayerModelKey(fleetItem.key);
  syncDockUI();
  return fleetItem;
}

function triggerWireSweepAction() {
  if (wireSweep.active) {
    wireSweep.setProgress(0.0);
  } else {
    wireSweep.triggerSweep();
  }
}

function pushCallout(label, points = 0) {
  if (!elFeed) return;
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.innerHTML = points > 0
    ? `<span class="feed-tag">${label}</span><span class="feed-pts">+${points}</span>`
    : `<span class="feed-tag">${label}</span>`;
  elFeed.prepend(item);
  while (elFeed.children.length > 4) {
    elFeed.removeChild(elFeed.lastChild);
  }
  setTimeout(() => {
    item.classList.add('fade-out');
    setTimeout(() => item.remove(), 350);
  }, 2400);
}

function showWaveBanner(title, subtitle) {
  if (!elWaveBanner) return;
  elWaveBanner.textContent = title;
  if (elWaveBannerSub) elWaveBannerSub.textContent = subtitle;
  elWaveBanner.parentElement.classList.add('visible');
  waveBannerTimer = 2.8;
}

function showDebrief(summary) {
  if (!debriefOverlay) return;
  hudRoot.classList.remove('is-playing');
  clearTouchControls();
  const isWin = summary.mode === 'victory';
  elDebriefTag.textContent = isWin ? 'VIADUCT CLEARED // ALL HOSTILES WRECKED' : 'INTERCEPTOR CRITICAL // CHASSIS DESTROYED';
  elDebriefTitle.textContent = isWin ? 'ARENA CONQUERED' : 'TOTAL WRECKAGE';
  elDebriefTitle.className = isWin ? 'debrief-title win' : 'debrief-title loss';
  elDebriefGrade.textContent = summary.grade;
  elDebriefScore.textContent = summary.score.toLocaleString();
  elDebriefKills.textContent = String(summary.kills);
  elDebriefPillars.textContent = String(summary.pillarsShattered);
  elDebriefMult.textContent = `${summary.maxCarnage.toFixed(1)}×`;
  const mins = Math.floor(summary.timeSec / 60);
  const secs = Math.floor(summary.timeSec % 60);
  elDebriefTime.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  debriefOverlay.classList.add('visible');
}

// --- Initialize Combat Simulation with Event Bridge & Live C++ 3D SH Probes ---
const sim = createCombatSimulation(scene, arena, asphalt, {
  giRuntime,
  onEvent(type, data) {
    if (type === 'flak_fire') {
      audio.playFlak(data.barrel);
      camShake = Math.max(camShake, 0.045);
    } else if (type === 'crash') {
      audio.playCrash(data.intensity);
      if (data.isPlayer) {
        camShake = Math.max(camShake, data.intensity * 0.48);
        impactChroma = Math.max(impactChroma, data.intensity * 0.0028);
      }
    } else if (type === 'pillar_shatter') {
      audio.playPillarShatter();
      camShake = Math.max(camShake, 0.78);
      impactChroma = Math.max(impactChroma, 0.0036);
    } else if (type === 'barrier_shatter') {
      audio.playCrash(0.45);
      camShake = Math.max(camShake, 0.25);
    } else if (type === 'rival_wrecked') {
      audio.playWreckExplosion(data.type === 'juggernaut');
      camShake = Math.max(camShake, data.type === 'juggernaut' ? 1.15 : 0.72);
      impactChroma = Math.max(impactChroma, data.type === 'juggernaut' ? 0.0042 : 0.0032);
    } else if (type === 'overcharge') {
      audio.playOvercharge();
    } else if (type === 'player_hit') {
      damageFlash = Math.min(1.0, damageFlash + data.amount * 0.045);
      camShake = Math.max(camShake, 0.45);
    } else if (type === 'callout') {
      pushCallout(data.label, data.points);
    } else if (type === 'wave') {
      if (data.isPlaying) {
        if (data.wave > 1) audio.playThunder();
        const sub = data.isBoss
          ? 'TORRENTIAL DOWNPOUR // TWIN-PLOW BOSS INBOUND'
          : (data.wave === 2 ? 'HYDROPLANE ZONES EXPANDING // 4 HOSTILES' : 'RAM RIVALS THROUGH CONCRETE PILLARS');
        showWaveBanner(data.title, sub);
      }
    } else if (type === 'victory' || type === 'wrecked') {
      audio.playWreckExplosion(true);
      showDebrief(data);
    }
  }
});

// --- Input Handling (Keyboard + Mouse Flak Firing + Multi-Touch Controls) ---
const keys = Object.create(null);
let mouseFiring = false;
const touchState = {
  left: false,
  right: false,
  gas: false,
  brake: false,
  drift: false,
  nitro: false,
  fire: false
};
const activeTouchPointers = new Map();

function syncTouchState() {
  touchState.left = false;
  touchState.right = false;
  touchState.gas = false;
  touchState.brake = false;
  touchState.drift = false;
  touchState.nitro = false;
  touchState.fire = false;
  for (const entry of activeTouchPointers.values()) {
    if (entry.action in touchState) {
      touchState[entry.action] = true;
    }
  }
}

function clearTouchControls() {
  for (const entry of activeTouchPointers.values()) {
    entry.btn.classList.remove('pressed');
  }
  activeTouchPointers.clear();
  syncTouchState();
}

const DRIVE_TRIGGER_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyF'
]);

function launchCombat(keepRolling = true, trustedGesture = true) {
  if (trustedGesture) audio.init();
  debriefOverlay.classList.remove('visible');
  hudRoot.classList.add('is-playing');
  clearTouchControls();
  sim.startPlay(keepRolling);
}

function toggleCameraMode() {
  camMode = camMode === 'chase' ? 'hood' : 'chase';
  if (elCamLabel) elCamLabel.textContent = camMode === 'hood' ? 'HOOD' : 'CHASE';
  if (elCrosshair) elCrosshair.classList.toggle('visible', camMode === 'hood');
}

function syncGIButtonUI() {
  if (!btnGi) return;
  const on = giRuntime.isEnabled();
  btnGi.innerHTML = on
    ? 'GI: ON<span class="kb-hint"> [G]</span>'
    : 'GI: OFF<span class="kb-hint"> [G]</span>';
  btnGi.classList.toggle('gi-active', on);
}

function toggleGI() {
  const on = giRuntime.toggle();
  syncGIButtonUI();
  pushCallout(on ? 'C++ 3-BOUNCE GI // ON' : 'GI COMPARISON // DIRECT-ONLY', 0);
}

function setHudHidden(flag) {
  hudHidden = !!flag;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  btnShowHud.classList.toggle('visible', hudHidden);
}

window.addEventListener('keydown', (e) => {
  // Priority: Shift+W triggers real-time Lit <-> Wireframe CAD Sweep without entering combat!
  if (e.shiftKey && e.code === 'KeyW') {
    e.preventDefault();
    if (!e.repeat) triggerWireSweepAction();
    return;
  }

  if (e.repeat && (e.code === 'KeyC' || e.code === 'KeyG' || e.code === 'KeyH' || e.code === 'KeyR' || e.code === 'KeyM')) return;
  keys[e.code] = true;

  if (DRIVE_TRIGGER_CODES.has(e.code) && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (sim.getHudState().mode === 'attract') {
      launchCombat(true, e.isTrusted);
    }
  }

  if (e.code === 'KeyC') {
    if (sim.getHudState().mode === 'attract') {
      setTourView(activeViewIdx + 1, false);
    } else {
      toggleCameraMode();
    }
  } else if (e.code === 'KeyG') {
    toggleGI();
  } else if (e.code === 'KeyH') {
    setHudHidden(!hudHidden);
  } else if (e.code === 'KeyM') {
    if (e.isTrusted) {
      const m = audio.toggleMute();
      if (btnMute) {
        btnMute.innerHTML = m
          ? 'MUTED<span class="kb-hint"> [M]</span>'
          : 'AUDIO<span class="kb-hint"> [M]</span>';
      }
    }
  } else if (e.code === 'KeyR') {
    launchCombat(false, e.isTrusted);
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  mouseFiring = false;
  clearTouchControls();
});

// Multi-touch Pointer Events on dedicated mobile vehicular combat deck
const baTouchBtns = document.querySelectorAll('#touch-controls [data-ba]');
baTouchBtns.forEach((btn) => {
  const action = btn.dataset.ba;
  const release = (pid) => {
    const entry = activeTouchPointers.get(pid);
    if (!entry) return;
    entry.btn.classList.remove('pressed');
    activeTouchPointers.delete(pid);
    syncTouchState();
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.isTrusted) audio.init();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    activeTouchPointers.set(e.pointerId, { action, btn });
    btn.classList.add('pressed');
    syncTouchState();
  });
  btn.addEventListener('pointerup', (e) => {
    e.preventDefault();
    release(e.pointerId);
  });
  btn.addEventListener('pointercancel', (e) => release(e.pointerId));
  btn.addEventListener('lostpointercapture', (e) => release(e.pointerId));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

window.addEventListener('pointerup', (e) => {
  const entry = activeTouchPointers.get(e.pointerId);
  if (entry) {
    entry.btn.classList.remove('pressed');
    activeTouchPointers.delete(e.pointerId);
    syncTouchState();
  }
});
window.addEventListener('pointercancel', (e) => {
  const entry = activeTouchPointers.get(e.pointerId);
  if (entry) {
    entry.btn.classList.remove('pressed');
    activeTouchPointers.delete(e.pointerId);
    syncTouchState();
  }
});

// Canvas click in playing mode fires dual flak autocannons (in showcase, dock buttons control everything cleanly!)
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    if (e.isTrusted) audio.init();
    if (sim.getHudState().mode === 'playing') {
      mouseFiring = true;
    }
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseFiring = false;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

// Editorial Dock & Combat Button Wiring
if (btnPlay) btnPlay.addEventListener('click', (e) => launchCombat(true, e.isTrusted));
if (btnRedeploy) btnRedeploy.addEventListener('click', (e) => launchCombat(false, e.isTrusted));
if (btnAutoTour) {
  btnAutoTour.addEventListener('click', () => {
    autoTourEnabled = !autoTourEnabled;
    if (autoTourEnabled) tourSegmentTime = 0;
    syncDockUI();
  });
}
if (btnView) {
  btnView.addEventListener('click', () => {
    autoTourEnabled = false;
    setTourView(activeViewIdx + 1, false);
  });
}
if (btnAtmo) btnAtmo.addEventListener('click', () => cycleAtmosphere());
if (btnAtmoPlay) btnAtmoPlay.addEventListener('click', () => cycleAtmosphere());
if (btnCar) btnCar.addEventListener('click', () => cycleHeroCar());
if (btnWire) btnWire.addEventListener('click', triggerWireSweepAction);
if (btnWirePlay) btnWirePlay.addEventListener('click', triggerWireSweepAction);
if (btnHideDock) btnHideDock.addEventListener('click', () => setHudHidden(true));
if (btnCam) btnCam.addEventListener('click', toggleCameraMode);
if (btnGi) btnGi.addEventListener('click', toggleGI);
syncGIButtonUI();
syncDockUI();

if (btnMute) {
  btnMute.addEventListener('click', () => {
    const m = audio.toggleMute();
    btnMute.innerHTML = m
      ? 'MUTED<span class="kb-hint"> [M]</span>'
      : 'AUDIO<span class="kb-hint"> [M]</span>';
  });
}
if (btnHideHud) btnHideHud.addEventListener('click', () => setHudHidden(true));
if (btnShowHud) btnShowHud.addEventListener('click', () => setHudHidden(false));

function readPlayerInput() {
  const fwd = (keys.KeyW || keys.ArrowUp || touchState.gas ? 1 : 0) - (keys.KeyS || keys.ArrowDown || touchState.brake ? 1 : 0);
  const steer = (keys.KeyA || keys.ArrowLeft || touchState.left ? 1 : 0) - (keys.KeyD || keys.ArrowRight || touchState.right ? 1 : 0);
  return {
    throttle: fwd,
    steer,
    handbrake: !!(keys.Space || touchState.drift),
    nitro: !!(keys.ShiftLeft || keys.ShiftRight || touchState.nitro),
    fire: !!(mouseFiring || keys.KeyF || touchState.fire)
  };
}

// --- Obstacle-Free Camera Rig (Car-Local Polar Auto Tour / Tight Chase Cam / Hood Cam) ---
const camSmoothPos = new THREE.Vector3();
const camSmoothLook = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _localHoodPos = new THREE.Vector3();
const _localHoodLook = new THREE.Vector3();
let camNeedsSnap = true;
let customCamOverride = null;

// Car-relative polar rig for Auto Tour: zero world-space drift velocity lag and zero chord-through-cabin cuts!
const camPolar = {
  azim: Math.PI - 0.58,
  radius: 5.45,
  height: 1.18,
  lookFwd: 1.35,
  lookLeft: 0.0,
  lookY: 0.72,
  trackYaw: 0.0
};

function shortestAngleDelta(target, current) {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Strict exterior vehicle OBB / super-ellipsoid guard: makes cabin/fender clipping mathematically impossible!
function enforceVehicleStandoff(pos, vehicle) {
  const fx = Math.sin(vehicle.yaw);
  const fz = Math.cos(vehicle.yaw);
  const lx = Math.cos(vehicle.yaw);
  const lz = -Math.sin(vehicle.yaw);
  const dx = pos.x - vehicle.x;
  const dz = pos.z - vehicle.z;

  const locX = dx * lx + dz * lz;
  const locZ = dx * fx + dz * fz;

  // Generous clearance envelope beyond widest hero bodywork (930 Turbo rear flares + whale-tail) & near-plane
  const halfW = 1.72;
  const halfL = 2.95;
  const nx = locX / halfW;
  const nz = locZ / halfL;
  const e2 = nx * nx + nz * nz;

  if (e2 < 1.0) {
    let outX = locX;
    let outZ = locZ;
    if (e2 < 0.0001) {
      outX = halfW * 1.12;
      outZ = 0.0;
    } else {
      const scale = 1.08 / Math.sqrt(e2);
      outX *= scale;
      outZ *= scale;
    }
    pos.x = vehicle.x + lx * outX + fx * outZ;
    pos.z = vehicle.z + lz * outX + fz * outZ;
  }
}

// Guarantees camera NEVER clips inside or peeks behind an intact concrete viaduct pillar or arena wall!
function resolveCameraClearance(pos, look) {
  const wallMax = ARENA_HALF - 5.2;
  pos.x = Math.max(-wallMax, Math.min(wallMax, pos.x));
  pos.z = Math.max(-wallMax, Math.min(wallMax, pos.z));

  const segX = pos.x - look.x;
  const segZ = pos.z - look.z;
  const segLenSq = Math.max(0.001, segX * segX + segZ * segZ);

  for (let i = 0; i < sim.pillars.length; i++) {
    const pil = sim.pillars[i];
    if (!pil.intact) continue;

    // 1. Direct proximity push-out around pillar shaft
    const dx = pos.x - pil.x;
    const dz = pos.z - pil.z;
    const d2 = dx * dx + dz * dz;
    const minRad = 3.85;
    if (d2 < minRad * minRad && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      const push = minRad - d;
      pos.x += (dx / d) * push;
      pos.z += (dz / d) * push;
    }

    // 2. Line-of-sight obstruction check (if pillar sits between hero car and camera, slide camera clear!)
    const t = Math.max(0.08, Math.min(0.95, ((pil.x - look.x) * segX + (pil.z - look.z) * segZ) / segLenSq));
    const cx = look.x + segX * t;
    const cz = look.z + segZ * t;
    const ox = cx - pil.x;
    const oz = cz - pil.z;
    const od = Math.hypot(ox, oz);
    if (od < 2.65) {
      // Shift camera sideways perpendicular to sightline so car remains 100% unobstructed
      const segLen = Math.sqrt(segLenSq);
      const perpX = -segZ / segLen;
      const perpZ = segX / segLen;
      const sideSign = (ox * perpX + oz * perpZ) >= 0 ? 1 : -1;
      const nudge = (2.85 - od) * 1.45;
      pos.x += perpX * sideSign * nudge;
      pos.z += perpZ * sideSign * nudge;
    }
  }
}

function updateCamera(dt, elapsed) {
  if (customCamOverride) {
    camera.position.set(customCamOverride.px, customCamOverride.py, customCamOverride.pz);
    camera.lookAt(customCamOverride.lx, customCamOverride.ly, customCamOverride.lz);
    camera.fov = customCamOverride.fov || 46;
    camera.updateProjectionMatrix();
    return;
  }

  const p = sim.player;
  const st = sim.getHudState();
  const fx = Math.sin(p.yaw);
  const fz = Math.cos(p.yaw);
  const lx = Math.cos(p.yaw);
  const lz = -Math.sin(p.yaw);
  const isPortrait = camera.aspect < 0.78;

  camShake = Math.max(0, camShake - dt * 2.9);
  const shakeAmt = camShake * camShake * 0.52;
  const sx = (Math.random() - 0.5) * shakeAmt;
  const sy = (Math.random() - 0.5) * shakeAmt;
  const sz = (Math.random() - 0.5) * shakeAmt;

  if (st.mode === 'attract') {
    if (autoTourEnabled) {
      tourSegmentTime += dt;
      if (tourSegmentTime >= TOUR_SEGMENT_SEC) {
        tourSegmentTime = 0;
        activeViewIdx = (activeViewIdx + 1) % TOUR_VIEWS.length;
        syncDockUI();
      }
    }

    const view = TOUR_VIEWS[activeViewIdx];
    let tAzim = Math.PI - 0.58;
    let tRadius = 5.45;
    let tHeight = 1.18;
    let tLookFwd = 1.35;
    let tLookLeft = 0.0;
    let tLookY = 0.72;
    let targetFov = isPortrait ? 52 : 45;

    if (view.id === 'hero-34') {
      // Sweeping low 3/4 rear-left flank framing gleaming Porsche 930 Turbo + golden sunset horizon + puddle mirrors!
      const sweep = isPortrait
        ? (-0.42 + Math.sin(elapsed * 0.32) * 0.16)
        : (-0.58 + Math.sin(elapsed * 0.36) * 0.22);
      tAzim = Math.PI + sweep;
      tRadius = (isPortrait ? 7.85 : 5.45) + Math.cos(elapsed * 0.28) * 0.40;
      tHeight = (isPortrait ? 1.48 : 1.18) + Math.sin(elapsed * 0.44) * 0.12;
      tLookFwd = isPortrait ? 0.15 : 1.35;
      tLookLeft = 0.0;
      tLookY = isPortrait ? 0.74 : 0.72;
      targetFov = isPortrait ? 56 : 44;
    } else if (view.id === 'macro-wheel') {
      // Intimate Macro Close-Up orbiting strictly OUTSIDE the front-left Fuchs wheel, glowing red brake disc & xenon beam!
      tAzim = (isPortrait ? 0.96 : 1.04) + Math.sin(elapsed * 0.55) * 0.08;
      tRadius = (isPortrait ? 4.95 : 3.55) + Math.cos(elapsed * 0.65) * 0.12;
      tHeight = (isPortrait ? 0.82 : 0.72) + Math.sin(elapsed * 0.55) * 0.06;
      tLookFwd = isPortrait ? 0.82 : 0.64;
      tLookLeft = 0.22;
      tLookY = 0.54;
      targetFov = isPortrait ? 46 : 38;
    } else if (view.id === 'viaduct-wide') {
      // Monumental architectural wide shot capturing soaring piers, sunset sky-breaks, diagonal shafts & puddle reflections!
      tAzim = Math.PI - 0.68 + Math.sin(elapsed * 0.22) * 0.24;
      tRadius = isPortrait ? 13.6 : 10.6;
      tHeight = isPortrait ? 2.45 : 2.15;
      tLookFwd = isPortrait ? 1.2 : 3.4;
      tLookLeft = 0.0;
      tLookY = 1.35;
      targetFov = isPortrait ? 58 : 52;
    } else {
      // Tail-Light Streak Chase right behind glowing 930 Turbo crimson lightbar & ribbon trails!
      tAzim = Math.PI + Math.sin(elapsed * 0.48) * (isPortrait ? 0.20 : 0.32);
      tRadius = isPortrait ? 6.8 : 4.75;
      tHeight = isPortrait ? 1.26 : 1.06;
      tLookFwd = isPortrait ? 1.4 : 4.0;
      tLookLeft = 0.0;
      tLookY = 0.78;
      targetFov = isPortrait ? 56 : 48;
    }

    if (camNeedsSnap) {
      camPolar.azim = tAzim;
      camPolar.radius = tRadius;
      camPolar.height = tHeight;
      camPolar.lookFwd = tLookFwd;
      camPolar.lookLeft = tLookLeft;
      camPolar.lookY = tLookY;
      camPolar.trackYaw = p.yaw;
      camera.fov = targetFov;
      camNeedsSnap = false;
    } else {
      const kOrbit = 1.0 - Math.exp(-dt * 4.8);
      const kYaw = 1.0 - Math.exp(-dt * 18.0);
      camPolar.azim += shortestAngleDelta(tAzim, camPolar.azim) * kOrbit;
      camPolar.radius += (tRadius - camPolar.radius) * kOrbit;
      camPolar.height += (tHeight - camPolar.height) * kOrbit;
      camPolar.lookFwd += (tLookFwd - camPolar.lookFwd) * kOrbit;
      camPolar.lookLeft += (tLookLeft - camPolar.lookLeft) * kOrbit;
      camPolar.lookY += (tLookY - camPolar.lookY) * kOrbit;
      camPolar.trackYaw += shortestAngleDelta(p.yaw, camPolar.trackYaw) * kYaw;
      camera.fov += (targetFov - camera.fov) * (1.0 - Math.exp(-dt * 4.5));
    }

    // Never allow orbital radius to dip inside safe exterior standoff during view transitions
    const safeRadius = Math.max(isPortrait ? 4.10 : 3.35, camPolar.radius);
    const ty = camPolar.trackYaw;
    const tfx = Math.sin(ty);
    const tfz = Math.cos(ty);
    const tlx = Math.cos(ty);
    const tlz = -Math.sin(ty);

    const localCamX = Math.sin(camPolar.azim) * safeRadius;
    const localCamZ = Math.cos(camPolar.azim) * safeRadius;
    _desiredCamPos.set(
      p.x + tlx * localCamX + tfx * localCamZ,
      Math.max(0.54, camPolar.height),
      p.z + tlz * localCamX + tfz * localCamZ
    );
    _desiredLook.set(
      p.x + tfx * camPolar.lookFwd + tlx * camPolar.lookLeft,
      camPolar.lookY,
      p.z + tfz * camPolar.lookFwd + tlz * camPolar.lookLeft
    );

    resolveCameraClearance(_desiredCamPos, _desiredLook);
    enforceVehicleStandoff(_desiredCamPos, p);

    camSmoothPos.copy(_desiredCamPos);
    camSmoothLook.copy(_desiredLook);
    camera.position.set(camSmoothPos.x + sx, Math.max(0.54, camSmoothPos.y + sy), camSmoothPos.z + sz);
    camera.lookAt(camSmoothLook);
    camera.updateProjectionMatrix();

    // Update Circular Bokeh Depth-of-Field cleanly focused onto the Hero Car (and front-left Fuchs wheel in Macro)!
    const focusX = view.id === 'macro-wheel' ? (p.x + fx * 1.15 + lx * 0.90) : p.x;
    const focusY = view.id === 'macro-wheel' ? 0.44 : 0.72;
    const focusZ = view.id === 'macro-wheel' ? (p.z + fz * 1.15 + lz * 0.90) : p.z;
    const distToCar = Math.hypot(camera.position.x - focusX, camera.position.y - focusY, camera.position.z - focusZ);
    post.setOptions({
      dofEnabled: view.dofEnabled,
      aperture: view.aperture,
      focalLengthMm: view.focalLengthMm,
      dofMaxCoC: view.maxCoC,
      dofBokehHighlight: view.bokehHighlight
    });
    post.setFocusTarget(Math.max(1.6, distToCar), dt, 11.0);
    return;
  }

  // Active Combat Mode: razor-sharp zero-DoF visibility with full 4x MSAA on desktop!
  if (post.params.dofEnabled) {
    post.setOptions({ dofEnabled: false });
  }

  if (camMode === 'hood' && !p.wrecked) {
    p.meshRig.root.updateMatrixWorld(true);
    _localHoodPos.set(0, 1.14, 0.16).applyMatrix4(p.meshRig.chassisRig.matrixWorld);
    _localHoodLook.set(0, 0.88, 22.0).applyMatrix4(p.meshRig.chassisRig.matrixWorld);
    camera.position.set(_localHoodPos.x + sx * 0.4, Math.max(0.7, _localHoodPos.y + sy * 0.35), _localHoodPos.z + sz * 0.4);
    camera.lookAt(_localHoodLook);
    const targetFov = 72 + (p.nitroActive ? 12 : Math.min(8, p.speed * 0.22));
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7.5);
    camera.updateProjectionMatrix();
    return;
  }

  // Tight Gritty Action Chase Cam (tracks velocity slip slightly so drifts look cinematic!)
  const vSpd = Math.hypot(p.vx, p.vz);
  const velDirX = vSpd > 6 ? p.vx / vSpd : fx;
  const velDirZ = vSpd > 6 ? p.vz / vSpd : fz;
  const blendX = fx * 0.62 + velDirX * 0.38;
  const blendZ = fz * 0.62 + velDirZ * 0.38;
  const bLen = Math.max(0.001, Math.hypot(blendX, blendZ));
  const bx = blendX / bLen;
  const bz = blendZ / bLen;

  const backDist = p.wrecked ? 9.5 : ((isPortrait ? 7.2 : 6.1) + (p.nitroActive ? 0.65 : 0.0));
  const camHeight = p.wrecked ? 3.4 : (isPortrait ? 2.25 : 2.02);
  const driftSideOffset = Math.max(-1.35, Math.min(1.35, (p.vx * lx + p.vz * lz) * 0.065));

  _desiredCamPos.set(
    p.x - bx * backDist + lx * driftSideOffset,
    camHeight,
    p.z - bz * backDist + lz * driftSideOffset
  );
  _desiredLook.set(p.x + fx * 8.5, 1.02, p.z + fz * 8.5);
  resolveCameraClearance(_desiredCamPos, _desiredLook);

  camSmoothPos.lerp(_desiredCamPos, Math.min(1, dt * 9.5));
  enforceVehicleStandoff(camSmoothPos, p);
  camSmoothLook.lerp(_desiredLook, Math.min(1, dt * 13.0));
  camera.position.set(camSmoothPos.x + sx, Math.max(0.65, camSmoothPos.y + sy), camSmoothPos.z + sz);
  camera.lookAt(camSmoothLook);

  const targetFov = (isPortrait ? 68 : 60) + (p.nitroActive ? 14.5 : Math.min(9, p.speed * 0.25));
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6.5);
  camera.updateProjectionMatrix();
}

// --- Tactical Mini-Radar (30Hz Lightweight 2D Canvas, Active Combat Only) ---
let radarTimer = 0;
function drawRadar() {
  if (!radarCtx || hudHidden || sim.getHudState().mode !== 'playing') return;
  const w = radarCanvas.width;
  const h = radarCanvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = cx - 4;
  const scale = r / ARENA_HALF;

  radarCtx.clearRect(0, 0, w, h);
  radarCtx.fillStyle = 'rgba(8, 11, 16, 0.72)';
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
  radarCtx.fill();

  radarCtx.strokeStyle = 'rgba(245, 155, 66, 0.16)';
  radarCtx.lineWidth = 1;
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  radarCtx.stroke();
  radarCtx.strokeStyle = 'rgba(245, 155, 66, 0.34)';
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
  radarCtx.stroke();

  const p = sim.player;
  const fx = Math.sin(p.yaw);
  const fz = Math.cos(p.yaw);
  const rxVec = -Math.cos(p.yaw);
  const rzVec = Math.sin(p.yaw);

  function projectToRadar(wx, wz) {
    const dx = wx - p.x;
    const dz = wz - p.z;
    const fwdDist = dx * fx + dz * fz;
    const rightDist = dx * rxVec + dz * rzVec;
    return { x: cx + rightDist * scale, y: cy - fwdDist * scale };
  }

  radarCtx.fillStyle = 'rgba(245, 155, 66, 0.65)';
  for (const pil of sim.pillars) {
    if (!pil.intact) continue;
    const pt = projectToRadar(pil.x, pil.z);
    if ((pt.x - cx) ** 2 + (pt.y - cy) ** 2 < (r - 3) ** 2) {
      radarCtx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
  }

  radarCtx.fillStyle = '#ffd54a';
  for (const c of sim.cores) {
    if (!c.active) continue;
    const pt = projectToRadar(c.x, c.z);
    if ((pt.x - cx) ** 2 + (pt.y - cy) ** 2 < (r - 3) ** 2) {
      radarCtx.beginPath();
      radarCtx.arc(pt.x, pt.y, 2.7, 0, Math.PI * 2);
      radarCtx.fill();
    }
  }

  for (const rv of sim.rivals) {
    if (!rv.active || rv.wrecked) continue;
    const pt = projectToRadar(rv.x, rv.z);
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const d = Math.hypot(dx, dy);
    const clampedD = Math.min(r - 5, d);
    const px = d > 0.1 ? cx + (dx / d) * clampedD : cx;
    const py = d > 0.1 ? cy + (dy / d) * clampedD : cy;

    const isBoss = rv.type === 'juggernaut';
    radarCtx.fillStyle = isBoss ? '#ff8b1f' : '#ff3224';
    radarCtx.beginPath();
    radarCtx.arc(px, py, isBoss ? 5.2 : 3.4, 0, Math.PI * 2);
    radarCtx.fill();
  }

  radarCtx.fillStyle = '#e8f4ff';
  radarCtx.beginPath();
  radarCtx.moveTo(cx, cy - 5.5);
  radarCtx.lineTo(cx - 4, cy + 4);
  radarCtx.lineTo(cx + 4, cy + 4);
  radarCtx.closePath();
  radarCtx.fill();
}

// --- HUD Sync ---
function updateHud(st, dt) {
  if (waveBannerTimer > 0) {
    waveBannerTimer -= dt;
    if (waveBannerTimer <= 0 && elWaveBanner) {
      elWaveBanner.parentElement.classList.remove('visible');
    }
  }

  if (hudHidden || st.mode !== 'playing') return;

  if (elScore) elScore.textContent = st.score.toLocaleString();
  if (elMult) {
    elMult.textContent = `${st.carnageMult.toFixed(1)}×`;
    elMult.classList.toggle('hot', st.carnageMult >= 3.0);
  }
  if (elWave) elWave.textContent = `0${st.wave}/03`;
  if (elWaveName) elWaveName.textContent = st.waveTitle.replace(/^WAVE 0\d \/\/ /, '');
  if (elRivals) elRivals.textContent = `${st.aliveRivals}/${st.totalRivalsInWave}`;
  if (elSpeed) elSpeed.textContent = String(Math.round(st.speedMph)).padStart(2, '0');

  const hullPct = Math.max(0, Math.min(100, (st.hp / st.maxHp) * 100));
  if (elHullFill) {
    elHullFill.style.width = `${hullPct}%`;
    elHullFill.classList.toggle('danger', hullPct < 32);
  }
  if (elHullVal) elHullVal.textContent = `${Math.ceil(hullPct)}%`;

  if (elNitroFill) {
    elNitroFill.style.width = `${Math.round(st.nitro * 100)}%`;
    elNitroFill.classList.toggle('active', st.nitroActive);
  }

  const hydroAlert = st.puddle > 0.38 && st.speedMph > 25;
  if (elHydroBadge) elHydroBadge.classList.toggle('active', hydroAlert);

  if (elBossWrap) {
    if (st.boss) {
      elBossWrap.classList.add('visible');
      if (elBossFill) elBossFill.style.width = `${Math.max(0, (st.boss.hp / st.boss.maxHp) * 100)}%`;
    } else {
      elBossWrap.classList.remove('visible');
    }
  }
}

// --- Resize & Dynamic FPS Watchdog ---
function applyResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  asphalt.resize();
}

window.addEventListener('resize', applyResize);

// --- Main Animation Loop ---
let prevTime = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let lowFpsStrikes = 0;
const _camPosScratch = new THREE.Vector3();

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
  prevTime = now;

  fpsAccum += rawDt;
  fpsFrames++;
  if (fpsAccum >= 1.2) {
    const avgFps = fpsFrames / fpsAccum;
    fpsAccum = 0;
    fpsFrames = 0;
    if (avgFps < 46 && currentDpr > 1.05) {
      lowFpsStrikes++;
      if (lowFpsStrikes >= 2) {
        currentDpr = 1.0;
        applyResize();
      }
    } else {
      lowFpsStrikes = 0;
    }
  }

  // 1. Step Fixed-60Hz Combat & Drift Physics
  const input = readPlayerInput();
  const isHoodCam = camMode === 'hood' && sim.getHudState().mode === 'playing';
  sim.update(rawDt, input, camera.quaternion, isHoodCam);

  const st = sim.getHudState();
  const simTime = st.simTime;

  // 2. Update Obstacle-Free Camera, Atmosphere Sky, Volumetric Shafts, Rain & Audio
  updateCamera(rawDt, simTime);
  _camPosScratch.copy(camera.position);

  arena.update(rawDt, simTime, st.wetness, _camPosScratch, sim.player.meshRig.root.position);
  asphalt.update(simTime, st.wetness, arena.getLightning());
  audio.update(rawDt, st);

  // 3. Render Half-Res Planar Mirror Reflections (Hide high-frequency rain streaks & foreground bokeh!)
  asphalt.renderReflection(camera, [arena.rainMesh, arena.bokehMotes]);

  // 4. Dynamic Post-Processing Feedback (Impact CA, Nitro Speed CA & Low-Hull Crimson Vignette)
  impactChroma = Math.max(0, impactChroma - rawDt * 0.036);
  damageFlash = Math.max(0, damageFlash - rawDt * 1.9);

  const lowHullDanger = st.mode === 'playing' && st.hp < st.maxHp * 0.34
    ? (0.45 + 0.35 * Math.sin(simTime * 7.5)) * (1.0 - st.hp / (st.maxHp * 0.34))
    : 0.0;
  if (damageVignette) {
    damageVignette.style.opacity = String(Math.min(0.82, damageFlash * 0.85 + lowHullDanger * 0.72));
  }

  post.setOptions({
    chromaticAberration: 0.0008 + impactChroma + (st.nitroActive ? 0.0018 : 0.0)
  });

  // 5. Render Main Scene via Afterlight RGBA16F HDR Pipeline (4x MSAA + Bokeh DoF + NaN Firewall + AgX Punchy)
  post.render(rawDt);

  // 6. Real-Time Lit <-> Wireframe Architectural CAD Sweep Overlay
  wireSweep.update(rawDt, simTime);
  wireSweep.render();

  // 7. Update Tactical HUD & 30Hz Mini-Radar
  updateHud(st, rawDt);
  radarTimer += rawDt;
  if (radarTimer >= 0.033) {
    radarTimer = 0;
    drawRadar();
  }
}

// Diagnostic & Verification Handle
window.__asphaltV2 = {
  sim,
  scene,
  camera,
  arena,
  asphalt,
  v2Assets,
  post,
  wireSweep,
  launchCombat,
  setHudHidden,
  setTourView,
  setAutoTour(flag) {
    autoTourEnabled = !!flag;
    syncDockUI();
  },
  setAtmosphere: cycleAtmosphere,
  setHeroCar: cycleHeroCar,
  setWireProgress(p) {
    return wireSweep.setProgress(p);
  },
  setCameraOverride(cfg) {
    customCamOverride = cfg || null;
  },
  isReady: () => v2Assets.isReady()
};

requestAnimationFrame(animate);
