// PACIFIC COAST VIADUCT · US 1 SUNSET DRIVE — Main Orchestrator
// Golden-Hour LA Concrete Viaduct meets US 1 Pacific Coast Highway Sunset Drive:
// - Brand-free sculpted Solis GT coupe (3 sunset clearcoat finishes)
// - Pure coastal time-attack & controlled powerslide drifting
// - Balanced 60 FPS (1.5x DPR, 2x MSAA, 0.4x 2nd-frame planar reflections) / Ultra 4x MSAA Quality toggle
// - Radical Minimalist Afterlight HUD + Google Flow Music Lyria soundtrack

import * as THREE from 'three';
import { createCoastalViaductAssets } from './v2-assets.js';
import { createCoastalTrack } from './viaduct-geo.js';
import { createGrandTourerCoupe, GT_FINISHES } from './vehicles.js';
import { createCoastalAsphalt } from './asphalt.js';
import { createCoastalViaductWorld, ATMOSPHERE_PRESETS } from './arena.js';
import { createCoastalDriveSimulation } from './physics.js';
import { createCoastalDriveAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createAfterlightPost } from '../engine/afterlight/afterlight-post.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import {
  mountMinimalHUD,
  getSavedQualityTier,
  getRecommendedPixelRatio
} from '../engine/afterlight/minimal-hud.js';

const loader = createGracefulLoader({
  title: 'Pacific Coast Viaduct',
  subtitle: 'US 1 · Sunset Coastal Drive',
  accent: '#f5a146',
  bg: '#14111c',
  bgMid: '#2c1e26',
  minShowMs: 110,
  maxWaitMs: 1400
});

// --- DOM Elements ---
const container = document.getElementById('canvas-container');
const driveHud = document.getElementById('drive-hud');
const lapOverlay = document.getElementById('lap-overlay');
const splitToast = document.getElementById('split-toast');

const elSpeed = document.getElementById('hud-speed');
const elGear = document.getElementById('hud-gear');
const elTimer = document.getElementById('hud-timer');
const elGate = document.getElementById('hud-gate');
const elGateName = document.getElementById('hud-gate-name');
const elFlow = document.getElementById('hud-flow');
const elBoostFill = document.getElementById('boost-fill');
const btnExitDrive = document.getElementById('btn-exit-drive');
const btnDriveAgain = document.getElementById('btn-drive-again');
const btnBackShowcase = document.getElementById('btn-back-showcase');

const elLapTime = document.getElementById('lap-time');
const elLapBest = document.getElementById('lap-best');
const elLapScore = document.getElementById('lap-score');
const elLapTopSpeed = document.getElementById('lap-top-speed');
const elLapBadge = document.getElementById('lap-badge');

// --- Renderer (Balanced 60 FPS Default: 1.5x DPR + 2x MSAA; Ultra: 2.0x DPR + 4x MSAA) ---
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
let qualityTier = getSavedQualityTier();
let currentDpr = getRecommendedPixelRatio(qualityTier);

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = qualityTier === 'ultra';
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.25, 650);

// --- Build Coastal Track, Viaduct World, Damp US 1 Asphalt, Brand-Free Solis GT & Audio ---
const v2Assets = createCoastalViaductAssets(renderer);
const track = createCoastalTrack();
const world = createCoastalViaductWorld(renderer, scene, track, v2Assets);
const asphalt = createCoastalAsphalt(renderer, scene, track, v2Assets, { qualityTier });
asphalt.syncAtmosphere(world.getAtmosphere());

let finishIdx = 0;
const coupe = createGrandTourerCoupe(GT_FINISHES[finishIdx].key);
scene.add(coupe.root);
scene.add(coupe.ribbonGroup);

const audio = createCoastalDriveAudio();

v2Assets.heroReadyPromise.then(() => {
  loader.setProgress(0.98, 'Entering US 1 Coastal Viaduct…');
  loader.done();
});
setTimeout(() => loader.done(), 950);

// --- Afterlight HDR Post-Processing (AgX Punchy + Balanced 2x / Ultra 4x MSAA) ---
const post = createAfterlightPost(renderer, scene, camera, {
  preset: 'goldenHour',
  toneMapping: 'agx-punchy',
  exposureEV: world.getAtmosphere().postExposureEV,
  autoExposure: false,
  bloomStrength: 0.22,
  bloomThreshold: 1.05,
  bloomKnee: 0.42,
  lensDirtStrength: 0.18,
  splitToneStrength: 0.34,
  gradeSaturation: 1.08,
  gradeWarmth: world.getAtmosphere().postWarmth,
  shadowLift: 0.006,
  sharpness: isCoarsePointer ? 0.38 : 0.48,
  grainStrength: 0.009,
  vignetteStrength: 0.30,
  chromaticAberration: 0.0007,
  dofEnabled: false,
  msaaSamples: qualityTier === 'ultra' ? (isCoarsePointer ? 2 : 4) : 2
});

const wireSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: world.getAtmosphere().wireAccent,
  secondaryHex: world.getAtmosphere().wireSecondary,
  backdropHex: 0x090d16,
  maxDist: 210
});

// --- Format Helpers & Toast ---
function formatTime(sec) {
  const s = Math.max(0, sec || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const whole = Math.floor(rem);
  const cs = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

let toastTimer = 0;
function showToast(text) {
  if (!splitToast) return;
  splitToast.textContent = text;
  splitToast.classList.add('active');
  toastTimer = 1.65;
}

// --- Simulation & Event Bridge ---
let camShake = 0;
const sim = createCoastalDriveSimulation(track, coupe, world, asphalt, {
  onEvent(type, data) {
    if (type === 'drive_start') {
      showToast(`US 1 TIME ATTACK · ${data.gateName}`);
    } else if (type === 'gate_clear') {
      audio.playGateSplit(data.gateNum);
      showToast(`GATE ${String(data.gateNum).padStart(2, '0')}/${data.totalGates} · +${data.bonus} FLOW`);
    } else if (type === 'guardrail_brush') {
      audio.playGuardrailBrush(data.intensity);
      camShake = Math.max(camShake, data.intensity * 0.28);
    } else if (type === 'lap_complete') {
      audio.playGateSplit(5);
      document.body.classList.remove('pcv-driving');
      if (driveHud) driveHud.classList.remove('active');
      if (elLapTime) elLapTime.textContent = formatTime(data.lapTime);
      if (elLapBest) elLapBest.textContent = formatTime(data.bestLap);
      if (elLapScore) elLapScore.textContent = data.driftScore.toLocaleString();
      if (elLapTopSpeed) elLapTopSpeed.textContent = `${data.topSpeedMph} MPH`;
      if (elLapBadge) elLapBadge.textContent = data.isBest ? 'NEW PERSONAL BEST' : 'COASTAL LAP COMPLETE';
      if (lapOverlay) lapOverlay.classList.add('visible');
    }
  }
});

// --- Curated 4-Angle Auto-Tour Viewpoints & Camera Modes ---
const TOUR_VIEWS = [
  { id: 'sunset-34', label: 'Pacific 3/4' },
  { id: 'macro-wheel', label: 'Macro Alloy' },
  { id: 'viaduct-wide', label: 'Viaduct Arches' },
  { id: 'ocean-chase', label: 'Ocean Chase' }
];
let autoTour = true;
let activeViewIdx = 0;
let tourSegTimer = 0;
let camMode = 'chase'; // 'chase' | 'hood'
let camNeedsSnap = true;

function enterDriveMode(resetGrid = false) {
  audio.init();
  if (lapOverlay) lapOverlay.classList.remove('visible');
  document.body.classList.add('pcv-driving');
  if (driveHud) driveHud.classList.add('active');
  sim.startDrive(resetGrid);
  camNeedsSnap = false;
}

function exitDriveMode() {
  if (lapOverlay) lapOverlay.classList.remove('visible');
  document.body.classList.remove('pcv-driving');
  if (driveHud) driveHud.classList.remove('active');
  sim.enterTourMode();
  autoTour = true;
  camNeedsSnap = false;
}

function applyQualityTier(nextTier, dpr) {
  qualityTier = nextTier === 'ultra' ? 'ultra' : 'balanced';
  currentDpr = typeof dpr === 'number' ? dpr : getRecommendedPixelRatio(qualityTier);
  renderer.shadowMap.autoUpdate = qualityTier === 'ultra';
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  post.setQuality(qualityTier);
  post.setMsaaSamples(qualityTier === 'ultra' ? (isCoarsePointer ? 2 : 4) : 2);
  post.setSize(window.innerWidth, window.innerHeight);
  asphalt.setQuality(qualityTier);
}

// --- Radical Minimalist Afterlight HUD ---
const minimalHud = mountMinimalHUD({
  title: 'Pacific Coast Viaduct',
  eyebrow: 'US 1 · SUNSET COASTAL DRIVE',
  backHref: './vault.html',
  backLabel: 'Archive',
  renderBack: true,
  renderTitle: true,
  ctaLabel: 'Take The Wheel',
  onCta: () => enterDriveMode(false),
  hints: 'WASD Drive · Space Drift · Shift Boost · C Cam · M Sound · H Hide',
  viewpoints: TOUR_VIEWS.map((v, idx) => ({
    label: v.label,
    onSelect: () => {
      if (sim.getState().mode === 'driving') exitDriveMode();
      autoTour = false;
      activeViewIdx = idx;
      tourSegTimer = 0;
    }
  })),
  onQualityChange: (tier, dpr) => applyQualityTier(tier, dpr),
  onSoundToggle: () => audio.toggleMute(),
  onWireframeToggle: () => wireSweep.triggerSweep(),
  extraActions: [
    {
      label: 'Atmosphere',
      badge: ATMOSPHERE_PRESETS[0].label.split(' ')[0],
      onClick: (btn) => {
        const nextIdx = (world.getAtmosphereIndex() + 1) % ATMOSPHERE_PRESETS.length;
        const p = world.setAtmosphere(nextIdx);
        asphalt.syncAtmosphere(p);
        post.setOptions({ exposureEV: p.postExposureEV, gradeWarmth: p.postWarmth });
        wireSweep.setPalette(p.wireAccent, p.wireSecondary, 0x090d16);
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = p.label.split(' ')[0];
        showToast(p.label.toUpperCase());
      }
    },
    {
      label: 'Coupe Finish',
      badge: GT_FINISHES[0].label,
      onClick: (btn) => {
        finishIdx = (finishIdx + 1) % GT_FINISHES.length;
        const f = coupe.setFinish(GT_FINISHES[finishIdx].key);
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = f.label;
        showToast(`FINISH · ${f.label.toUpperCase()}`);
      }
    },
    {
      label: 'Camera',
      badge: 'Chase',
      onClick: (btn) => {
        camMode = camMode === 'chase' ? 'hood' : 'chase';
        const badge = btn.querySelector('span:last-child');
        if (badge) badge.textContent = camMode === 'chase' ? 'Chase' : 'Hood';
      }
    }
  ],
  bindCleanCanvasKey: true
});

if (btnExitDrive) btnExitDrive.addEventListener('click', () => exitDriveMode());
if (btnDriveAgain) btnDriveAgain.addEventListener('click', () => enterDriveMode(true));
if (btnBackShowcase) btnBackShowcase.addEventListener('click', () => exitDriveMode());

// --- Keyboard & Multi-Touch Driving Input ---
const keys = Object.create(null);
const touchInput = { left: false, right: false, throttle: false, brake: false, drift: false, boost: false };

const DRIVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
window.addEventListener('keydown', (e) => {
  if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
    e.preventDefault();
    if (!e.repeat) wireSweep.triggerSweep();
    return;
  }
  keys[e.code] = true;
  if (DRIVE_KEYS.has(e.code) && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (sim.getState().mode === 'tour') {
      enterDriveMode(false);
    }
  }
  if (e.repeat) return;
  if (e.code === 'KeyC') {
    camMode = camMode === 'chase' ? 'hood' : 'chase';
    showToast(camMode === 'chase' ? 'SPRING CHASE CAM' : 'HOOD CAM');
  } else if (e.code === 'KeyR' && sim.getState().mode !== 'tour') {
    enterDriveMode(true);
  } else if (e.code === 'Escape' && sim.getState().mode !== 'tour') {
    exitDriveMode();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

document.querySelectorAll('[data-touch-act]').forEach((btn) => {
  const act = btn.getAttribute('data-touch-act');
  const setFlag = (on) => {
    if (act in touchInput) touchInput[act] = on;
    btn.classList.toggle('pressed', on);
  };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); setFlag(true); });
  btn.addEventListener('pointerup', () => setFlag(false));
  btn.addEventListener('pointercancel', () => setFlag(false));
  btn.addEventListener('pointerleave', () => setFlag(false));
});

// --- Damped Spring Chase Camera & Showcase Director Rig ---
const camPos = new THREE.Vector3();
const camVel = new THREE.Vector3();
const camLook = new THREE.Vector3();
const _desPos = new THREE.Vector3();
const _desLook = new THREE.Vector3();

function updateCamera(dt, elapsed, st) {
  const fx = Math.sin(st.yaw);
  const fz = Math.cos(st.yaw);
  const rx = -fz;
  const rz = fx;
  const spNorm = THREE.MathUtils.clamp(st.speedMph / 145, 0, 1);

  let targetFov = 48;

  if (st.mode === 'driving') {
    if (camMode === 'hood') {
      _desPos.set(st.x + fx * 0.45, 1.34, st.z + fz * 0.45);
      _desLook.set(st.x + fx * 28.0, 1.05, st.z + fz * 28.0);
      targetFov = 58 + spNorm * 10 + (st.boosting ? 5 : 0);
      camPos.copy(_desPos);
      camLook.lerp(_desLook, Math.min(1, dt * 16));
      camVel.set(0, 0, 0);
    } else {
      // Silky second-order spring chase cam swinging subtly outboard during coastal drifts!
      const driftSwing = THREE.MathUtils.clamp(st.slipAngle * 4.2, -1.8, 1.8);
      const backDist = 6.25 + spNorm * 0.95 + (st.boosting ? 0.65 : 0);
      const height = 2.08 + spNorm * 0.16;
      _desPos.set(
        st.x - fx * backDist - rx * driftSwing,
        height,
        st.z - fz * backDist - rz * driftSwing
      );
      _desLook.set(
        st.x + fx * 11.5 + rx * (driftSwing * 0.45),
        1.05,
        st.z + fz * 11.5 + rz * (driftSwing * 0.45)
      );
      targetFov = 49 + spNorm * 11 + (st.boosting ? 6 : 0);

      if (camNeedsSnap) {
        camPos.copy(_desPos);
        camLook.copy(_desLook);
        camVel.set(0, 0, 0);
        camNeedsSnap = false;
      } else {
        // Critically damped spring chase position
        const k = 36.0;
        const d = 11.5;
        camVel.x += ((_desPos.x - camPos.x) * k - camVel.x * d) * dt;
        camVel.y += ((_desPos.y - camPos.y) * k - camVel.y * d) * dt;
        camVel.z += ((_desPos.z - camPos.z) * k - camVel.z * d) * dt;
        camPos.addScaledVector(camVel, dt);
        camLook.lerp(_desLook, 1 - Math.exp(-dt * 11.5));
      }
    }
  } else {
    // 4 Curated Golden-Hour Showcase Angles framing the Solis GT, LA Viaduct Arches & Sunset Pacific Ocean!
    if (autoTour) {
      tourSegTimer += dt;
      if (tourSegTimer >= 7.0) {
        tourSegTimer = 0;
        activeViewIdx = (activeViewIdx + 1) % TOUR_VIEWS.length;
      }
    }
    const v = TOUR_VIEWS[activeViewIdx].id;
    const sweep = Math.sin(elapsed * 0.35) * 0.85;
    if (v === 'sunset-34') {
      // Sweeping low 3/4 rear-inland angle framing glossy Solis GT + soaring arches + blazing Pacific sunset ocean!
      _desPos.set(
        st.x - fx * 5.2 + rx * (3.05 + sweep * 0.4),
        1.82 + Math.sin(elapsed * 0.5) * 0.08,
        st.z - fz * 5.2 + rz * (3.05 + sweep * 0.4)
      );
      _desLook.set(st.x + fx * 2.6 - rx * 1.4, 0.96, st.z + fz * 2.6 - rz * 1.4);
      targetFov = 45;
    } else if (v === 'macro-wheel') {
      _desPos.set(st.x - fx * 2.2 + rx * 2.65, 0.68, st.z - fz * 2.2 + rz * 2.65);
      _desLook.set(st.x + fx * 0.3, 0.56, st.z + fz * 0.3);
      targetFov = 36;
    } else if (v === 'viaduct-wide') {
      _desPos.set(st.x - fx * 11.5 + rx * 5.2, 4.4, st.z - fz * 11.5 + rz * 5.2);
      _desLook.set(st.x + fx * 10.0, 1.8, st.z + fz * 10.0);
      targetFov = 52;
    } else {
      _desPos.set(st.x - fx * 6.8 - rx * 1.4, 2.05, st.z - fz * 6.8 - rz * 1.4);
      _desLook.set(st.x + fx * 12.0, 1.05, st.z + fz * 12.0);
      targetFov = 48;
    }
    if (camNeedsSnap) {
      camPos.copy(_desPos);
      camLook.copy(_desLook);
      camNeedsSnap = false;
    } else {
      const a = 1 - Math.exp(-dt * 4.8);
      camPos.lerp(_desPos, a);
      camLook.lerp(_desLook, a);
    }
    camVel.set(0, 0, 0);
  }

  if (camPos.y < 0.35) camPos.y = 0.35;
  camera.position.copy(camPos);
  if (camShake > 0.005) {
    camera.position.x += (Math.random() - 0.5) * camShake * 0.22;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.14;
    camShake = Math.max(0, camShake - dt * 2.4);
  }
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 6.5));
  camera.updateProjectionMatrix();
  camera.lookAt(camLook);
}

// --- Resize Handling ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  currentDpr = getRecommendedPixelRatio(qualityTier);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  asphalt.resize();
});

// Expose clean verification handle
window.__coastalViaduct = {
  sim,
  world,
  coupe,
  asphalt,
  post,
  wireSweep,
  startDrive: (reset = false) => enterDriveMode(reset),
  exitDrive: () => exitDriveMode(),
  setView: (idx) => {
    autoTour = false;
    activeViewIdx = ((idx % TOUR_VIEWS.length) + TOUR_VIEWS.length) % TOUR_VIEWS.length;
    camNeedsSnap = true;
  },
  setAtmosphere: (idx) => {
    const p = world.setAtmosphere(idx);
    asphalt.syncAtmosphere(p);
    post.setOptions({ exposureEV: p.postExposureEV, gradeWarmth: p.postWarmth });
    return p.label;
  },
  setFinish: (key) => coupe.setFinish(key),
  getState: () => sim.getState()
};

// --- Main 60 FPS Animation Loop ---
let prevNow = performance.now();
let elapsed = 0;
let frameNum = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) * 0.001));
  prevNow = now;
  elapsed += dt;
  frameNum++;

  if (qualityTier !== 'ultra' && (frameNum <= 3 || frameNum % 6 === 0)) {
    renderer.shadowMap.needsUpdate = true;
  }

  const input = {
    throttle: Boolean(keys.KeyW || keys.ArrowUp || touchInput.throttle),
    brake: Boolean(keys.KeyS || keys.ArrowDown || touchInput.brake),
    left: Boolean(keys.KeyA || keys.ArrowLeft || touchInput.left),
    right: Boolean(keys.KeyD || keys.ArrowRight || touchInput.right),
    drift: Boolean(keys.Space || touchInput.drift),
    boost: Boolean(keys.ShiftLeft || keys.ShiftRight || touchInput.boost)
  };

  const st = sim.step(dt, input);
  world.update(elapsed, st.activeGateIdx, st.mode === 'driving');
  audio.update(st);
  updateCamera(dt, elapsed, st);

  // Render planar damp-asphalt reflections (throttled every 2nd frame at 0.4x in Balanced mode!)
  asphalt.renderReflection(camera, elapsed, [coupe.ribbonGroup]);
  post.render(dt);
  wireSweep.update(dt, elapsed);
  wireSweep.render();

  // Minimalist Driving Telemetry Update
  if (st.mode === 'driving') {
    if (elSpeed) elSpeed.textContent = String(Math.round(st.speedMph)).padStart(3, '0');
    if (elGear) elGear.textContent = `G${st.gear}`;
    if (elTimer) elTimer.textContent = formatTime(st.lapTime);
    if (elGate) elGate.textContent = `${String(Math.min(st.gatesCleared + 1, st.totalGates)).padStart(2, '0')} / ${st.totalGates}`;
    if (elGateName) elGateName.textContent = st.nextGateName;
    if (elFlow) elFlow.textContent = `${st.driftScore.toLocaleString()} · ${st.flowMult.toFixed(1)}×`;
    if (elBoostFill) elBoostFill.style.width = `${Math.round(st.boostEnergy * 100)}%`;
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0 && splitToast) {
      splitToast.classList.remove('active');
    }
  }
}

requestAnimationFrame(animate);
