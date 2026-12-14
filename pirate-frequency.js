// Tape No. 07: Pirate Frequency (107.7 FM) — Nocturnal Coastal Lighthouse Showcase,
// Afterlight HDR Cinema Post-Processing, Real-Time WIRE Sweep & 118 BPM Hoverboard Courier Director.
// Integrates ./pirate-frequency/world.js, ./pirate-frequency/player.js, ./pirate-frequency/audio.js,
// ./engine/afterlight/afterlight-post.js, and ./engine/afterlight/wireframe-sweep.js.

import * as THREE from 'three';

import { createPirateWorld } from './pirate-frequency/world.js';
import { createCourierPlayer } from './pirate-frequency/player.js';
import { createPirateAudio } from './pirate-frequency/audio.js';
import { loadTextureQueued } from './engine/afterlight/net-queue.js';
import { createGracefulLoader } from './engine/afterlight/loader-ui.js';
import { createAfterlightPost } from './engine/afterlight/afterlight-post.js';
import { createWireframeSweep } from './engine/afterlight/wireframe-sweep.js';
import { mountMinimalHUD, getSavedQualityTier, getRecommendedPixelRatio } from './engine/afterlight/minimal-hud.js';

const loader = createGracefulLoader({
  title: 'Pirate Frequency',
  subtitle: '107.7 FM · Coastal Lighthouse & Bayfront Rig',
  accent: '#f4be58',
  bg: '#050914',
  bgMid: '#0e1d36',
  autoTrackNet: false,
  minShowMs: 140,
  maxWaitMs: 2600,
});

const RUN_DURATION_SEC = 180.0;
const ZONE_TRIGGER_RADIUS_M = 14.0;
const COMBO_FUSE_SEC = 5.5;
const AUTO_TOUR_DWELL_SEC = 7.5;

const TIER_LABELS = Object.freeze([
  'DRUMS LIVE',
  'DRUMS + BASS',
  '+ RHODES KEYS',
  'FULL BROADCAST!'
]);

const RANK_TITLES = Object.freeze({
  S: 'PIRATE KING OF THE BAY — ALL 4 STEMS BLAZING FROM THE LIGHTHOUSE!',
  A: 'BAYSHORE SIGNAL LEGEND — SHORELINE HEARD EVERY BAR LOUD & CLEAR!',
  B: 'ROOFTOP FREQUENCY RUNNER — SOLID LATE-NIGHT TAPE DISPATCH!',
  C: 'UNDERGROUND INTERN — KEEP GRINDING RAILS & HITTING THE 118 BPM BEAT!'
});

// 4 Curated Cinema Showcase & Macro Bokeh Auto-Tour Views
const SHOWCASE_VIEWS = Object.freeze([
  {
    id: 'beacon-hero',
    name: 'Lighthouse Beacon Hero',
    shortLabel: 'Beacon',
    pos: [-94.0, 12.2, 519.0],
    lookAt: [-147.0, 22.8, 467.0],
    fov: 43,
    orbitAmp: [4.2, 0.9, 3.4],
    orbitFreq: 0.22,
    dof: { enabled: true, focalLengthMm: 40, aperture: 3.6, focusDist: 75.0, maxCoC: 10.0, bokehHighlight: 0.30 },
  },
  {
    id: 'cabin-macro',
    name: 'Vacuum-Tube Cabin Macro',
    shortLabel: 'Tube Cabin',
    // Dramatic 3/4 cinema studio macro framing glowing vacuum tubes, green/amber CRTs, spinning reels & mic!
    pos: [-131.6, 10.85, 480.6],
    lookAt: [-140.2, 10.45, 474.9],
    fov: 37,
    orbitAmp: [1.2, 0.20, 0.85],
    orbitFreq: 0.26,
    dof: { enabled: true, focalLengthMm: 52, aperture: 1.6, focusDist: 10.2, maxCoC: 24.0, bokehHighlight: 0.46 },
  },
  {
    id: 'seastack-aurora',
    name: 'Moonlit Sea-Stack & Aurora',
    shortLabel: 'Sea-Stack',
    pos: [-194.0, 6.2, 514.5],
    lookAt: [-147.0, 26.5, 462.0],
    fov: 50,
    orbitAmp: [5.5, 0.9, 4.2],
    orbitFreq: 0.20,
    dof: { enabled: true, focalLengthMm: 35, aperture: 4.0, focusDist: 68.0, maxCoC: 10.0, bokehHighlight: 0.28 },
  },
  {
    id: 'neon-promenade',
    name: 'Harbor Quay Promenade',
    shortLabel: 'Promenade',
    // Low-angle lantern-lit wet granite cobblestone & timber harbor quay framing coiled-rope bollards, benches, planters, crates, galleon & lighthouse!
    pos: [-74.5, 2.38, 539.5],
    lookAt: [-122.0, 12.8, 472.0],
    fov: 40,
    orbitAmp: [1.5, 0.24, 0.9],
    orbitFreq: 0.22,
    dof: { enabled: true, focalLengthMm: 45, aperture: 4.5, focusDist: 21.0, maxCoC: 7.5, bokehHighlight: 0.32 },
  },
]);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds - 1e-4 : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function computeComboTier(comboCount) {
  if (comboCount >= 7) return 3;
  if (comboCount >= 4) return 2;
  if (comboCount >= 2) return 1;
  return 0;
}

function computeComboMultiplier(comboCount) {
  return clamp(1 + Math.max(0, Math.floor(comboCount)), 1, 10);
}

// ---------------------------------------------------------------------------
// 1. DOM ELEMENT BINDINGS (1:1 with pirate-frequency.html)
// ---------------------------------------------------------------------------
const doc = typeof document !== 'undefined' ? document : null;
const win = typeof window !== 'undefined' ? window : globalThis;
const getElementById = (id) => (doc && typeof doc.getElementById === 'function' ? doc.getElementById(id) : null);

const ui = {
  stage: getElementById('three-stage'),
  screenFlash: getElementById('screen-flash'),
  linkArchive: getElementById('link-archive'),
  onAirDot: getElementById('station-onair-dot'),
  barReadout: getElementById('station-bar-readout'),
  stemPills: [
    getElementById('stem-pill-drums'),
    getElementById('stem-pill-bass'),
    getElementById('stem-pill-rhodes'),
    getElementById('stem-pill-lead')
  ],
  stemFills: [
    getElementById('stem-fill-drums'),
    getElementById('stem-fill-bass'),
    getElementById('stem-fill-rhodes'),
    getElementById('stem-fill-lead')
  ],
  timerCard: getElementById('timer-card'),
  timerDigits: getElementById('broadcast-timer'),
  popups: getElementById('hud-popups'),
  scoreValue: getElementById('score-value'),
  deliveriesValue: getElementById('deliveries-value'),
  comboBadge: getElementById('combo-badge'),
  comboMultiplier: getElementById('combo-multiplier'),
  comboTierLabel: getElementById('combo-tier-label'),
  comboTimerFill: getElementById('combo-timer-fill'),
  speedValue: getElementById('speed-value'),
  boostBarFill: getElementById('boost-bar-fill'),
  btnBackTour: getElementById('btn-back-tour'),
  btnRespawn: getElementById('btn-respawn'),
  btnAudioToggle: getElementById('btn-audio-toggle'),
  btnShowcaseAudio: getElementById('btn-showcase-audio'),
  btnShowcaseLightning: getElementById('btn-showcase-lightning'),
  btnAutoTour: getElementById('btn-auto-tour'),
  btnViewsMenu: getElementById('btn-views-menu'),
  dockActiveViewLabel: getElementById('dock-active-view-label'),
  viewsPopover: getElementById('views-popover'),
  btnWireframe: getElementById('btn-wireframe'),
  btnHideUi: getElementById('btn-hide-ui'),
  btnRestoreUi: getElementById('btn-restore-ui'),
  trickToast: getElementById('trick-toast'),
  beatSyncWidget: getElementById('beat-sync-widget'),
  beatRingPulse: getElementById('beat-ring-pulse'),
  beatBarLeft: getElementById('beat-bar-left'),
  beatBarRight: getElementById('beat-bar-right'),
  beatHitTag: getElementById('beat-hit-tag'),
  dispatchCard: getElementById('dispatch-card'),
  dispatchBadge: getElementById('dispatch-badge'),
  dispatchText: getElementById('dispatch-text'),
  dispatchSub: getElementById('dispatch-sub'),
  dispatchDistance: getElementById('dispatch-distance'),
  touchControls: getElementById('touch-controls'),
  touchSteerPad: getElementById('touch-steer-pad'),
  touchSteerKnob: getElementById('touch-steer-knob'),
  btnTouchTrick: getElementById('btn-touch-trick'),
  btnTouchJump: getElementById('btn-touch-jump'),
  btnTouchBoost: getElementById('btn-touch-boost'),
  startOverlay: getElementById('start-overlay'),
  bootProgressWrap: getElementById('boot-progress-wrap'),
  bootBarFill: getElementById('boot-bar-fill'),
  bootStatusText: getElementById('boot-status-text'),
  btnStartBroadcast: getElementById('btn-start-broadcast'),
  resultsOverlay: getElementById('results-overlay'),
  resultsRankTitle: getElementById('results-rank-title'),
  resultsRank: getElementById('results-rank'),
  resultsScore: getElementById('results-score'),
  resultsDeliveries: getElementById('results-deliveries'),
  resultsBestCombo: getElementById('results-best-combo'),
  resultsOnBeatPct: getElementById('results-onbeat-pct'),
  btnRideAgain: getElementById('btn-ride-again'),
  btnResultsTour: getElementById('btn-results-tour'),
};

// ---------------------------------------------------------------------------
// 2. THREE.JS SCENE, RENDERER, AFTERLIGHT HDR POST & REAL-TIME WIRE SWEEP
// ---------------------------------------------------------------------------
const isCoarsePointer = Boolean(
  win.matchMedia?.('(pointer: coarse)')?.matches ||
  /Mobi|Android|iPhone|iPad/i.test(win.navigator?.userAgent || '')
);
let qualityTier = getSavedQualityTier();
const getCappedDpr = () => getRecommendedPixelRatio(qualityTier);
const getViewportSize = () => ({
  w: Math.max(1, Number(win.innerWidth) || 1440),
  h: Math.max(1, Number(win.innerHeight) || 900)
});

const { w: initW, h: initH } = getViewportSize();
const initDpr = getCappedDpr();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, initW / initH, 0.5, 16000);
camera.position.set(...SHOWCASE_VIEWS[0].pos);
camera.lookAt(...SHOWCASE_VIEWS[0].lookAt);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio?.(initDpr);
renderer.setSize?.(initW, initH);
if ('toneMapping' in renderer && THREE.ACESFilmicToneMapping !== undefined) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
}
if ('toneMappingExposure' in renderer) {
  renderer.toneMappingExposure = 1.06;
}
if (ui.stage && renderer.domElement && typeof ui.stage.appendChild === 'function') {
  ui.stage.appendChild(renderer.domElement);
}

// Airtight NaN/Inf-safe HalfFloat HDR Cinema Pipeline (AgX Punchy + 5-mip Bloom + Macro Bokeh DoF + Clarity)
let afterlightPost = null;
try {
  afterlightPost = createAfterlightPost(renderer, scene, camera, {
    preset: 'nocturne',
    isMobile: isCoarsePointer,
    toneMapping: 'agx-punchy',
    exposureEV: 0.16,
    bloomStrength: 0.24,
    bloomThreshold: 1.04,
    bloomKnee: 0.42,
    lensDirtStrength: 0.22,
    splitToneStrength: 0.36,
    gradeSaturation: 1.06,
    gradeWarmth: 0.04,
    shadowLift: 0.008,
    sharpness: isCoarsePointer ? 0.50 : 0.72,
    grainStrength: isCoarsePointer ? 0.008 : 0.013,
    vignetteStrength: 0.32,
    chromaticAberration: 0.0009,
    dofEnabled: true,
    focusDist: SHOWCASE_VIEWS[0].dof.focusDist,
    focalLengthMm: SHOWCASE_VIEWS[0].dof.focalLengthMm,
    aperture: SHOWCASE_VIEWS[0].dof.aperture,
    dofMaxCoC: SHOWCASE_VIEWS[0].dof.maxCoC,
    dofBokehHighlight: SHOWCASE_VIEWS[0].dof.bokehHighlight,
  });
} catch (_) {
  afterlightPost = null;
}

// Zero-Mutation Real-Time Lit <-> Wireframe Inspect Sweep (`X` or `WIRE` button)
let wireframeSweep = null;
try {
  wireframeSweep = createWireframeSweep(renderer, scene, camera, {
    accentHex: 0x00f0ff,
    secondaryHex: 0xf4be58,
    backdropHex: 0x050a14,
    maxDist: 230.0,
  });
} catch (_) {
  wireframeSweep = null;
}

// ---------------------------------------------------------------------------
// 3. SUBSYSTEM INSTANTIATION (AUDIO + PLAYER + WORLD)
// ---------------------------------------------------------------------------
const audio = createPirateAudio();
const player = createCourierPlayer({ THREE, scene, loadTextureQueued });
if (player.group) player.group.visible = false;
let world = null;

// ---------------------------------------------------------------------------
// 4. SHOWCASE CAMERA DIRECTOR, GAME STATE, INPUT & MISSION LOOP STATE
// ---------------------------------------------------------------------------
let isMuted = false;
let uiHidden = false;
let toastHideTimer = 0;
let hitTagResetTimer = 0;
let flashResetTimer = 0;
let previewElapsed = 0;

const showcase = {
  autoTour: true,
  viewIndex: 0,
  tourTimer: 0,
  camPos: new THREE.Vector3(...SHOWCASE_VIEWS[0].pos),
  camLook: new THREE.Vector3(...SHOWCASE_VIEWS[0].lookAt),
  camFov: SHOWCASE_VIEWS[0].fov,
  focusDist: SHOWCASE_VIEWS[0].dof.focusDist,
  aperture: SHOWCASE_VIEWS[0].dof.aperture,
  focalLengthMm: SHOWCASE_VIEWS[0].dof.focalLengthMm,
  maxCoC: SHOWCASE_VIEWS[0].dof.maxCoC,
  bokehHighlight: SHOWCASE_VIEWS[0].dof.bokehHighlight,
  viewsMenuOpen: false,
  dragYawOffset: 0,
  dragPitchOffset: 0,
  dragging: false,
  lastPointerX: 0,
  lastPointerY: 0,
};

const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();

const keysHeld = new Set();
const touchState = {
  active: false,
  pointerId: null,
  steer: 0,
  throttle: 0,
  jump: false,
  trick: false,
  boost: false
};
let externalInputOverride = null;

const game = {
  phase: 'title', // 'title' (live showcase) | 'playing' | 'gameover'
  timeRemaining: RUN_DURATION_SEC,
  runElapsed: 0,
  score: 0,
  deliveries: 0,
  tapesCollected: 0,
  comboCount: 0,
  comboTier: 0,
  comboMultiplier: 1,
  comboTimer: 0,
  bestCombo: 0,
  bestMultiplier: 1,
  totalTricks: 0,
  onBeatTricks: 0,
  perfectTricks: 0,
  wasGrinding: false,
  grindStreakTimer: 0,
  grindScoreCarry: 0,
  lastCountdownTickSec: 11
};

const mission = {
  kind: null, // 'pickup' | 'dropoff' | null
  zone: null,
  dispatchedAt: 0,
  startDistance: 0,
  parSeconds: 20,
  currentDistance: 0,
  recentZoneIds: []
};

function syncBodyModeClass() {
  if (!doc || !doc.body || !doc.body.classList) return;
  const isPlaying = game.phase === 'playing';
  doc.body.classList.toggle('mode-playing', isPlaying);
  doc.body.classList.toggle('mode-showcase', !isPlaying);
  doc.body.classList.toggle('ui-hidden', uiHidden);
}

function setViewsMenuOpen(open) {
  showcase.viewsMenuOpen = Boolean(open);
  ui.viewsPopover?.classList?.toggle?.('is-open', showcase.viewsMenuOpen);
  ui.btnViewsMenu?.setAttribute?.('aria-expanded', String(showcase.viewsMenuOpen));
  ui.btnViewsMenu?.classList?.toggle?.('is-active', showcase.viewsMenuOpen);
}

function syncShowcaseDockUi() {
  const activeView = SHOWCASE_VIEWS[showcase.viewIndex] || SHOWCASE_VIEWS[0];
  if (ui.dockActiveViewLabel) {
    ui.dockActiveViewLabel.textContent = `· ${activeView.shortLabel}`;
  }
  if (ui.btnAutoTour) {
    ui.btnAutoTour.classList?.toggle?.('is-active', showcase.autoTour);
    ui.btnAutoTour.setAttribute?.('aria-pressed', String(showcase.autoTour));
  }
  const opts = ui.viewsPopover?.querySelectorAll?.('[data-view-idx]');
  if (opts) {
    opts.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-view-idx'));
      btn.classList?.toggle?.('is-active', idx === showcase.viewIndex);
    });
  }
}

function setShowcaseView(idx, { stopAutoTour = false, snapImmediate = false } = {}) {
  const clamped = ((Number(idx) | 0) % SHOWCASE_VIEWS.length + SHOWCASE_VIEWS.length) % SHOWCASE_VIEWS.length;
  showcase.viewIndex = clamped;
  showcase.tourTimer = 0;
  showcase.dragYawOffset = 0;
  showcase.dragPitchOffset = 0;
  if (stopAutoTour) {
    showcase.autoTour = false;
  }
  const v = SHOWCASE_VIEWS[clamped];
  if (snapImmediate && v) {
    showcase.camPos.set(...v.pos);
    showcase.camLook.set(...v.lookAt);
    showcase.camFov = v.fov;
    showcase.focusDist = v.dof.focusDist;
    showcase.aperture = v.dof.aperture;
    showcase.focalLengthMm = v.dof.focalLengthMm;
    showcase.maxCoC = v.dof.maxCoC;
    showcase.bokehHighlight = v.dof.bokehHighlight;
    camera.position.copy(showcase.camPos);
    camera.up.set(0, 1, 0);
    camera.fov = showcase.camFov;
    camera.updateProjectionMatrix?.();
    camera.lookAt(showcase.camLook);
    afterlightPost?.setOptions?.({
      dofEnabled: Boolean(v.dof.enabled),
      focusDist: showcase.focusDist,
      aperture: showcase.aperture,
      focalLengthMm: showcase.focalLengthMm,
      dofMaxCoC: showcase.maxCoC,
      dofBokehHighlight: showcase.bokehHighlight,
    });
  }
  syncShowcaseDockUi();
  return v;
}

function setAutoTour(on) {
  showcase.autoTour = Boolean(on);
  if (showcase.autoTour) {
    showcase.tourTimer = 0;
  }
  syncShowcaseDockUi();
  return showcase.autoTour;
}

function toggleHideUi(forceState = null) {
  uiHidden = forceState === null ? !uiHidden : Boolean(forceState);
  if (uiHidden) setViewsMenuOpen(false);
  syncBodyModeClass();
  if (doc?.body) doc.body.classList.toggle('al-clean-canvas', uiHidden);
  return uiHidden;
}

function triggerWireframeSweep() {
  if (!wireframeSweep) return;
  wireframeSweep.triggerSweep();
  if (ui.btnWireframe) {
    ui.btnWireframe.classList?.add?.('is-active');
    ui.btnWireframe.setAttribute?.('aria-pressed', 'true');
    setTimeout(() => {
      ui.btnWireframe?.classList?.remove?.('is-active');
      ui.btnWireframe?.setAttribute?.('aria-pressed', 'false');
    }, 3400);
  }
}

function rememberZone(zoneId) {
  if (!zoneId) return;
  mission.recentZoneIds.push(zoneId);
  if (mission.recentZoneIds.length > 4) {
    mission.recentZoneIds.shift();
  }
}

function scoreCorridorRails(fromPos, zone) {
  if (!world || typeof world.findNearestRail !== 'function') return 0;
  const samples = [0.18, 0.36, 0.54, 0.72, 0.88];
  let railScore = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = samples[i];
    const sx = fromPos.x + (zone.x - fromPos.x) * t;
    const sz = fromPos.z + (zone.z - fromPos.z) * t;
    const hit = world.findNearestRail({ x: sx, y: 2.0, z: sz }, 115);
    if (hit && Number.isFinite(hit.dist) && hit.dist <= 115) {
      railScore += 1.0 - hit.dist / 115;
    }
  }
  return railScore;
}

function pickPickupZone(fromPos, excludeIds = []) {
  if (!world || !Array.isArray(world.zones) || world.zones.length === 0) return null;
  const excluded = new Set(excludeIds.filter(Boolean));
  const candidates = world.zones.filter((z) => !excluded.has(z.id));
  const pool = candidates.length > 0 ? candidates : world.zones;

  const inBand = [];
  for (const z of pool) {
    const d = Math.hypot(z.x - fromPos.x, z.z - fromPos.z);
    if (d >= 180 && d <= 450) {
      inBand.push({ zone: z, dist: d });
    }
  }

  if (inBand.length > 0) {
    let best = inBand[0];
    let bestScore = -Infinity;
    for (const item of inBand) {
      const railBonus = scoreCorridorRails(fromPos, item.zone) * 0.65;
      const varietyPenalty = mission.recentZoneIds.includes(item.zone.id) ? 1.25 : 0;
      const distSweetSpot = 1.0 - Math.abs(item.dist - 285) / 220;
      const total = railBonus + distSweetSpot - varietyPenalty;
      if (total > bestScore) {
        bestScore = total;
        best = item;
      }
    }
    return best.zone;
  }

  let fallback = pool[0];
  let bestErr = Infinity;
  for (const z of pool) {
    const d = Math.hypot(z.x - fromPos.x, z.z - fromPos.z);
    const err = d < 180 ? (180 - d) * 1.6 : d - 450;
    if (err < bestErr) {
      bestErr = err;
      fallback = z;
    }
  }
  return fallback;
}

function pickDropoffZone(fromPos, excludeIds = []) {
  if (!world || !Array.isArray(world.zones) || world.zones.length === 0) return null;
  const excluded = new Set(excludeIds.filter(Boolean));
  const candidates = world.zones.filter((z) => !excluded.has(z.id));
  const pool = candidates.length > 0 ? candidates : world.zones;

  const inBand = [];
  for (const z of pool) {
    const d = Math.hypot(z.x - fromPos.x, z.z - fromPos.z);
    if (d >= 350 && d <= 950) {
      inBand.push({ zone: z, dist: d });
    }
  }

  if (inBand.length > 0) {
    let best = inBand[0];
    let bestScore = -Infinity;
    for (const item of inBand) {
      const railScore = scoreCorridorRails(fromPos, item.zone) * 1.15;
      const dramaBonus = ((item.dist - 350) / 600) * 0.85;
      const varietyPenalty = mission.recentZoneIds.includes(item.zone.id) ? 1.6 : 0;
      const total = railScore + dramaBonus - varietyPenalty;
      if (total > bestScore) {
        bestScore = total;
        best = item;
      }
    }
    return best.zone;
  }

  let fallback = pool[0];
  let bestErr = Infinity;
  for (const z of pool) {
    const d = Math.hypot(z.x - fromPos.x, z.z - fromPos.z);
    const err = d < 350 ? (350 - d) * 1.6 : d - 950;
    if (err < bestErr) {
      bestErr = err;
      fallback = z;
    }
  }
  return fallback;
}

function assignMissionZone(zone, kind, playerPos) {
  if (!zone || !world) {
    mission.kind = null;
    mission.zone = null;
    mission.currentDistance = 0;
    world?.setActiveZone?.(null, null);
    player.setTargetPosition(null);
    return;
  }
  const dist = Math.hypot(zone.x - playerPos.x, zone.z - playerPos.z);
  mission.kind = kind;
  mission.zone = zone;
  mission.dispatchedAt = game.runElapsed;
  mission.startDistance = Math.max(120, dist);
  mission.parSeconds = Math.max(11, dist / 25.5);
  mission.currentDistance = Math.round(dist);
  rememberZone(zone.id);

  world.setActiveZone(zone.id, kind);
  player.setTargetPosition({ x: zone.x, y: zone.y, z: zone.z }, kind);
  updateDispatchHud();
}

// ---------------------------------------------------------------------------
// 5. HUD FEEDBACK HELPERS (POPUPS, TOASTS, FLASH, COMBO & STEMS)
// ---------------------------------------------------------------------------
function triggerScreenFlash(tone = 'cyan') {
  if (!ui.screenFlash) return;
  ui.screenFlash.classList?.remove?.('flash-orange', 'flash-yellow');
  if (tone === 'orange') ui.screenFlash.classList?.add?.('flash-orange');
  if (tone === 'yellow') ui.screenFlash.classList?.add?.('flash-yellow');
  if (ui.screenFlash.style) ui.screenFlash.style.opacity = '1';
  flashResetTimer = 0.22;
}

function spawnHudPopup(text, variant = 'score-bonus') {
  if (!ui.popups || !doc || typeof doc.createElement !== 'function') return;
  const chip = doc.createElement('div');
  chip.className = `hud-popup-chip ${variant}`;
  chip.textContent = text;
  ui.popups.appendChild?.(chip);

  while (ui.popups.children && ui.popups.children.length > 4) {
    ui.popups.removeChild?.(ui.popups.children[0]);
  }
  setTimeout(() => {
    if (chip.parentNode === ui.popups) {
      ui.popups.removeChild?.(chip);
    }
  }, 1800);
}

function showTrickToast(message, rating = 'FLOW') {
  if (!ui.trickToast) return;
  ui.trickToast.textContent = message;
  ui.trickToast.dataset.rating = rating;
  ui.trickToast.classList?.add?.('visible');
  toastHideTimer = 1.85;
}

function syncComboAndStems() {
  game.comboTier = computeComboTier(game.comboCount);
  game.comboMultiplier = computeComboMultiplier(game.comboCount);
  if (game.comboCount > game.bestCombo) game.bestCombo = game.comboCount;
  if (game.comboMultiplier > game.bestMultiplier) game.bestMultiplier = game.comboMultiplier;

  audio.setComboTier(game.comboTier);

  if (ui.comboBadge) ui.comboBadge.dataset.tier = String(game.comboTier);
  if (ui.comboMultiplier) ui.comboMultiplier.textContent = `x${game.comboMultiplier}`;
  if (ui.comboTierLabel) {
    ui.comboTierLabel.textContent = game.wasGrinding && game.comboCount > 0
      ? 'GRIND LOCK!'
      : TIER_LABELS[game.comboTier];
  }
  for (let i = 0; i < ui.stemPills.length; i++) {
    const pill = ui.stemPills[i];
    if (pill) {
      pill.classList?.toggle?.('active', i <= game.comboTier);
    }
  }
}

function addComboAction(delta = 1) {
  game.comboCount = Math.max(0, game.comboCount + delta);
  game.comboTimer = COMBO_FUSE_SEC;
  syncComboAndStems();
}

function computeRank() {
  if (game.score >= 16500 || (game.deliveries >= 4 && game.score >= 11500)) return 'S';
  if (game.score >= 9000 || game.deliveries >= 3) return 'A';
  if (game.score >= 3800 || game.deliveries >= 1) return 'B';
  return 'C';
}

function updateDispatchHud() {
  if (!mission.zone || !mission.kind) {
    if (ui.dispatchBadge) ui.dispatchBadge.textContent = 'STANDBY';
    if (ui.dispatchText) ui.dispatchText.textContent = '107.7 FM COURIER DISPATCH STANDING BY';
    if (ui.dispatchSub) ui.dispatchSub.textContent = 'PRESS START BROADCAST TO LAUNCH';
    if (ui.dispatchDistance) ui.dispatchDistance.textContent = '--';
    return;
  }
  const distStr = `${Math.max(0, Math.round(mission.currentDistance))}m`;
  const zoneUpper = mission.zone.name.toUpperCase();
  const hoodUpper = (mission.zone.neighborhood || 'MOUNTAIN VIEW').toUpperCase();

  if (ui.dispatchCard) ui.dispatchCard.dataset.kind = mission.kind;
  if (mission.kind === 'pickup') {
    if (ui.dispatchBadge) ui.dispatchBadge.textContent = 'PICKUP';
    if (ui.dispatchText) ui.dispatchText.textContent = `PICK UP BOOTLEG TAPE AT: ${zoneUpper} · ${distStr}`;
    if (ui.dispatchSub) ui.dispatchSub.textContent = `${hoodUpper} · FOLLOW CYAN ARROW TO HOLOGRAPHIC TAPE`;
  } else {
    if (ui.dispatchBadge) ui.dispatchBadge.textContent = 'DELIVER';
    if (ui.dispatchText) ui.dispatchText.textContent = `DELIVER TO: ${zoneUpper} · ${distStr}`;
    if (ui.dispatchSub) ui.dispatchSub.textContent = `${hoodUpper} · GRIND NEON RAILS FOR MAX FARE & TIME BONUS!`;
  }
  if (ui.dispatchDistance) ui.dispatchDistance.textContent = distStr;
}

function updateAudioButtonUi() {
  const live = audio.isPlaying && !isMuted;
  if (ui.onAirDot) ui.onAirDot.classList?.toggle?.('live', live);
  if (ui.btnAudioToggle) {
    ui.btnAudioToggle.textContent = isMuted ? '🔇 MUTED' : (audio.isPlaying ? '🔊 ON AIR' : '▶ AUDIO');
    ui.btnAudioToggle.classList?.toggle?.('muted', isMuted);
  }
  if (ui.btnShowcaseAudio) {
    ui.btnShowcaseAudio.classList?.toggle?.('is-active', live);
  }
}

function updateHudFrame(dt, beatPhase) {
  if (toastHideTimer > 0) {
    toastHideTimer = Math.max(0, toastHideTimer - dt);
    if (toastHideTimer <= 0 && ui.trickToast) {
      ui.trickToast.classList?.remove?.('visible');
    }
  }
  if (hitTagResetTimer > 0) {
    hitTagResetTimer = Math.max(0, hitTagResetTimer - dt);
    if (hitTagResetTimer <= 0 && ui.beatHitTag) {
      ui.beatHitTag.textContent = '118 BPM SYNC';
    }
  }
  if (flashResetTimer > 0) {
    flashResetTimer = Math.max(0, flashResetTimer - dt);
    if (flashResetTimer <= 0 && ui.screenFlash && ui.screenFlash.style) {
      ui.screenFlash.style.opacity = '0';
    }
  }

  if (ui.timerDigits) ui.timerDigits.textContent = formatClock(game.timeRemaining);
  if (ui.timerCard) {
    ui.timerCard.classList?.toggle?.('urgent', game.phase === 'playing' && game.timeRemaining > 0 && game.timeRemaining <= 15);
  }
  if (ui.scoreValue) ui.scoreValue.textContent = Math.round(game.score).toLocaleString();
  if (ui.deliveriesValue) {
    ui.deliveriesValue.textContent = `${game.deliveries} ${game.deliveries === 1 ? 'TAPE' : 'TAPES'}`;
  }

  const fusePct = game.comboCount > 0 ? clamp((game.comboTimer / COMBO_FUSE_SEC) * 100, 0, 100) : 0;
  if (ui.comboTimerFill) {
    if (ui.comboTimerFill.style) ui.comboTimerFill.style.width = `${fusePct.toFixed(1)}%`;
    ui.comboTimerFill.classList?.toggle?.('grind-locked', Boolean(game.wasGrinding && game.comboCount > 0));
  }

  const pState = player.getState();
  if (ui.speedValue) ui.speedValue.textContent = `${pState.speedMph} MPH`;
  if (ui.boostBarFill && ui.boostBarFill.style) {
    ui.boostBarFill.style.width = `${clamp(pState.boostMeter * 100, 0, 100).toFixed(1)}%`;
  }

  const barInfo = audio.getBarAndBeat();
  if (ui.barReadout) {
    if (barInfo.isPlaying) {
      const barNum = String((barInfo.bar % 16) + 1).padStart(2, '0');
      ui.barReadout.textContent = `118 BPM · BAR ${barNum}.${barInfo.beat + 1}`;
    } else {
      ui.barReadout.textContent = '118 BPM · STANDBY';
    }
  }

  const levels = audio.getStemLevels();
  const spec = audio.getSpectrum();
  const pulse = Math.pow(1 - clamp(beatPhase, 0, 1), 2.0);
  const stemEnergies = [
    levels.drums * (0.52 + ((spec[2] || 0) / 255) * 0.48 + pulse * 0.22),
    levels.bass * (0.48 + ((spec[6] || 0) / 255) * 0.52),
    levels.rhodes * (0.45 + ((spec[14] || 0) / 255) * 0.55),
    levels.lead * (0.45 + ((spec[23] || 0) / 255) * 0.55)
  ];
  for (let i = 0; i < ui.stemFills.length; i++) {
    const fill = ui.stemFills[i];
    if (fill && fill.style) {
      const pct = audio.isPlaying ? clamp(stemEnergies[i] * 100, 0, 100) : (i <= game.comboTier ? 28 : 0);
      fill.style.width = `${pct.toFixed(0)}%`;
    }
  }

  const onDownbeat = beatPhase < 0.16 || beatPhase > 0.88;
  if (ui.beatSyncWidget) ui.beatSyncWidget.classList?.toggle?.('downbeat', onDownbeat);
  if (ui.beatRingPulse && ui.beatRingPulse.style) {
    const ringScale = 0.48 + (1 - beatPhase) * 0.62;
    ui.beatRingPulse.style.transform = `scale(${ringScale.toFixed(3)})`;
    ui.beatRingPulse.style.opacity = `${(0.32 + pulse * 0.68).toFixed(2)}`;
  }
  const travelPct = clamp((1 - beatPhase) * 82, 0, 82);
  if (ui.beatBarLeft && ui.beatBarLeft.style) ui.beatBarLeft.style.left = `${travelPct.toFixed(1)}%`;
  if (ui.beatBarRight && ui.beatBarRight.style) ui.beatBarRight.style.right = `${travelPct.toFixed(1)}%`;
}

// ---------------------------------------------------------------------------
// 6. PLAYER CALLBACKS (BEAT-QUANTIZED TRICKS & MINI-TAPE PICKUPS)
// ---------------------------------------------------------------------------
player.onTrick = ({ trickName, rating, basePoints, points, isGrinding }) => {
  if (game.phase !== 'playing') return;

  game.totalTricks += 1;
  if (rating === 'PERFECT' || rating === 'GOOD') {
    game.onBeatTricks += 1;
  }
  if (rating === 'PERFECT') {
    game.perfectTricks += 1;
  }

  addComboAction(1);

  const rawPts = Number.isFinite(points) ? points : (basePoints || 300);
  const grindBonus = isGrinding ? 1.15 : 1.0;
  const awarded = Math.round(rawPts * grindBonus * game.comboMultiplier);
  game.score += awarded;

  const prefix = rating === 'PERFECT'
    ? '⚡ PERFECT BEAT!'
    : rating === 'GOOD'
      ? '🔥 ON BEAT!'
      : '🛹 FLOW TRICK!';
  showTrickToast(`${prefix} ${trickName} +${awarded.toLocaleString()}`, rating);

  if (ui.beatHitTag) {
    ui.beatHitTag.textContent = rating === 'PERFECT' ? '⚡ PERFECT x2.0' : rating === 'GOOD' ? '🔥 GOOD x1.4' : 'FLOW x1.0';
    hitTagResetTimer = 1.1;
  }
  if (rating === 'PERFECT') {
    triggerScreenFlash('yellow');
  }
};

player.onPickupCollected = (count) => {
  if (game.phase !== 'playing' || !Number.isFinite(count) || count <= 0) return;
  game.tapesCollected += count;
  addComboAction(count);
  const pts = Math.round(150 * count * game.comboMultiplier);
  game.score += pts;
  showTrickToast(`📼 MINI-TAPE BOOST x${count} +${pts.toLocaleString()}`, 'GOOD');
};

// ---------------------------------------------------------------------------
// 7. RUN LIFECYCLE: SHOWCASE AUTO-TOUR <-> PLAYABLE BROADCAST RUN
// ---------------------------------------------------------------------------
function enterShowcase() {
  setViewsMenuOpen(false);
  ui.resultsOverlay?.classList?.add?.('hidden');
  game.phase = 'title';
  audio.setGrinding(false, 0);
  world?.setShowcaseMode?.(true);
  if (player.group) player.group.visible = false;
  player.setTargetPosition(null);
  if (world) {
    player.reset(world.spawnPoint);
    player.update({ dt: 0, elapsed: previewElapsed, input: null, world, audio, beatPhase: 0 });
  }
  syncBodyModeClass();
  setShowcaseView(showcase.viewIndex, { stopAutoTour: false, snapImmediate: false });
  return getState();
}

function startRun() {
  setViewsMenuOpen(false);
  uiHidden = false;
  ui.resultsOverlay?.classList?.add?.('hidden');

  game.phase = 'playing';
  game.timeRemaining = RUN_DURATION_SEC;
  game.runElapsed = 0;
  game.score = 0;
  game.deliveries = 0;
  game.tapesCollected = 0;
  game.comboCount = 0;
  game.comboTier = 0;
  game.comboMultiplier = 1;
  game.comboTimer = 0;
  game.bestCombo = 0;
  game.bestMultiplier = 1;
  game.totalTricks = 0;
  game.onBeatTricks = 0;
  game.perfectTricks = 0;
  game.wasGrinding = false;
  game.grindStreakTimer = 0;
  game.grindScoreCarry = 0;
  game.lastCountdownTickSec = 11;
  mission.recentZoneIds.length = 0;

  syncBodyModeClass();
  world?.setShowcaseMode?.(false);
  if (player.group) player.group.visible = true;

  // Razor-sharp 60 FPS carving during active gameplay (zero DoF motion distraction)
  afterlightPost?.setOptions?.({
    dofEnabled: false,
    bloomStrength: 0.25,
    exposureEV: 0.16,
  });

  if (!isMuted) {
    audio.start();
  }
  audio.setGrinding(false, 0);
  syncComboAndStems();
  updateAudioButtonUi();

  if (world) {
    world.resetPickups?.();
    player.reset(world.spawnPoint);
  } else {
    player.reset({ x: -75, y: 0, z: 535, yaw: 0 });
  }

  const beatPhase = audio.getBeatPhase();
  player.update({ dt: 0, elapsed: 0, input: null, world, audio, beatPhase });
  player.updateCamera(camera, 1 / 60);

  if (world) {
    const startPos = player.getState().position;
    const firstPickup = pickPickupZone(startPos, []);
    assignMissionZone(firstPickup, 'pickup', startPos);
  }

  showTrickToast('📡 107.7 FM LIVE — GRAB THE TAPE!', 'PERFECT');
  updateHudFrame(0, beatPhase);
  return getState();
}

function finishBroadcast() {
  if (game.phase === 'gameover') return;
  game.phase = 'gameover';
  game.timeRemaining = 0;

  audio.setGrinding(false, 0);
  audio.setComboTier(0);
  if (!isMuted) {
    audio.playCountdownTick(true);
  }

  world?.setActiveZone?.(null, null);
  world?.setShowcaseMode?.(true);
  if (player.group) player.group.visible = false;
  player.setTargetPosition(null);

  const rank = computeRank();
  const onBeatPct = game.totalTricks > 0
    ? Math.round((game.onBeatTricks / game.totalTricks) * 100)
    : 0;

  if (ui.resultsRank) ui.resultsRank.textContent = rank;
  if (ui.resultsRankTitle) ui.resultsRankTitle.textContent = RANK_TITLES[rank] || RANK_TITLES.B;
  if (ui.resultsScore) ui.resultsScore.textContent = Math.round(game.score).toLocaleString();
  if (ui.resultsDeliveries) ui.resultsDeliveries.textContent = String(game.deliveries);
  if (ui.resultsBestCombo) ui.resultsBestCombo.textContent = `x${game.bestMultiplier} · ${game.bestCombo}`;
  if (ui.resultsOnBeatPct) ui.resultsOnBeatPct.textContent = `${onBeatPct}%`;

  ui.resultsOverlay?.classList?.remove?.('hidden');
  syncBodyModeClass();
  updateHudFrame(0, audio.getBeatPhase());
}

function respawnCourier() {
  if (game.phase !== 'playing' || !world) return;
  player.reset(world.spawnPoint);
  if (mission.zone && mission.kind) {
    player.setTargetPosition({ x: mission.zone.x, y: mission.zone.y, z: mission.zone.z }, mission.kind);
  }
  player.updateCamera(camera, 1 / 60);
  showTrickToast('↻ BACK AT BAYFRONT PROMENADE', 'FLOW');
}

function evaluateMissionProgress(pState) {
  if (!world || !mission.zone || !mission.kind) return;
  const pos = pState.position;
  const horizDist = Math.hypot(pos.x - mission.zone.x, pos.z - mission.zone.z);
  mission.currentDistance = horizDist;
  updateDispatchHud();

  if (horizDist <= ZONE_TRIGGER_RADIUS_M && pos.y <= (mission.zone.y || 0) + 28.0) {
    if (mission.kind === 'pickup') {
      const pickedZone = mission.zone;
      audio.playPickupSfx();
      addComboAction(1);

      const pickupPts = Math.round((400 + Math.min(220, pState.speed * 4.0)) * game.comboMultiplier);
      game.score += pickupPts;

      spawnHudPopup(`+${pickupPts.toLocaleString()} PTS · TAPE PICKUP!`, 'score-bonus');
      showTrickToast('📼 BOOTLEG TAPE SECURED! RACE TO TRANSMITTER!', 'GOOD');
      triggerScreenFlash('cyan');

      const dropZone = pickDropoffZone(pos, [pickedZone.id]);
      assignMissionZone(dropZone, 'dropoff', pos);
    } else if (mission.kind === 'dropoff') {
      const deliveredZone = mission.zone;
      const legTime = Math.max(0.5, game.runElapsed - mission.dispatchedAt);
      const speedRatio = clamp(mission.parSeconds / legTime, 0.4, 2.0);
      const legRank = speedRatio >= 1.2 ? 'S' : speedRatio >= 0.92 ? 'A' : speedRatio >= 0.68 ? 'B' : 'C';

      game.deliveries += 1;
      addComboAction(2);
      audio.playDeliverySfx(legRank);

      const baseFare = 1400 + Math.round(mission.startDistance * 1.45);
      const speedBonus = Math.round(650 * speedRatio);
      const deliveryPts = Math.round((baseFare + speedBonus) * game.comboMultiplier);
      game.score += deliveryPts;

      const timeBonus = Math.round(clamp(12 + (speedRatio - 0.4) * 5.5, 12, 20));
      game.timeRemaining += timeBonus;
      if (game.timeRemaining > 10) {
        game.lastCountdownTickSec = 11;
      }

      spawnHudPopup(`+${timeBonus}s TIME BONUS!`, 'time-bonus');
      spawnHudPopup(`+${deliveryPts.toLocaleString()} PTS`, 'score-bonus');
      showTrickToast(`📡 DELIVERY #${game.deliveries} COMPLETE! +${deliveryPts.toLocaleString()}`, 'PERFECT');
      triggerScreenFlash('orange');

      const nextPickup = pickPickupZone(pos, [deliveredZone.id]);
      assignMissionZone(nextPickup, 'pickup', pos);
    }
  }
}

// ---------------------------------------------------------------------------
// 8. DETERMINISTIC SIMULATION STEP & RENDER LOOP
// ---------------------------------------------------------------------------
function buildMergedInput() {
  if (externalInputOverride) {
    return externalInputOverride;
  }
  const hasTouch = touchState.active || touchState.jump || touchState.trick || touchState.boost;
  if (!hasTouch) {
    return { keys: keysHeld };
  }
  return {
    keys: keysHeld,
    throttle: touchState.active ? touchState.throttle : undefined,
    steer: touchState.active ? touchState.steer : undefined,
    jump: touchState.jump,
    trick: touchState.trick,
    boost: touchState.boost
  };
}

function updateShowcaseCamera(dt) {
  if (showcase.autoTour && game.phase === 'title') {
    showcase.tourTimer += dt;
    if (showcase.tourTimer >= AUTO_TOUR_DWELL_SEC) {
      showcase.tourTimer = 0;
      showcase.viewIndex = (showcase.viewIndex + 1) % SHOWCASE_VIEWS.length;
      syncShowcaseDockUi();
    }
  }

  const v = SHOWCASE_VIEWS[showcase.viewIndex] || SHOWCASE_VIEWS[0];
  const t = previewElapsed * v.orbitFreq;
  const ox = Math.sin(t) * v.orbitAmp[0];
  const oy = Math.sin(t * 0.8 + 0.7) * v.orbitAmp[1];
  const oz = Math.cos(t * 0.9) * v.orbitAmp[2];

  // Apply gentle user drag orbit offset in Showcase mode
  const baseDx = v.pos[0] + ox - v.lookAt[0];
  const baseDz = v.pos[2] + oz - v.lookAt[2];
  const cosD = Math.cos(showcase.dragYawOffset);
  const sinD = Math.sin(showcase.dragYawOffset);
  const rotDx = baseDx * cosD - baseDz * sinD;
  const rotDz = baseDx * sinD + baseDz * cosD;

  _targetCamPos.set(
    v.lookAt[0] + rotDx,
    Math.max(1.8, v.pos[1] + oy + showcase.dragPitchOffset),
    v.lookAt[2] + rotDz
  );
  _targetCamLook.set(v.lookAt[0], v.lookAt[1], v.lookAt[2]);

  const alpha = 1.0 - Math.exp(-3.4 * Math.max(dt, 1 / 120));
  const portraitFovBoost = typeof camera.aspect === 'number' && camera.aspect < 0.85 ? 7.5 : 0.0;
  showcase.camPos.lerp(_targetCamPos, alpha);
  showcase.camLook.lerp(_targetCamLook, alpha);
  showcase.camFov = lerp(showcase.camFov, v.fov + portraitFovBoost, alpha);

  camera.position.copy(showcase.camPos);
  camera.up.set(0, 1, 0);
  if (Math.abs(camera.fov - showcase.camFov) > 0.01) {
    camera.fov = showcase.camFov;
    camera.updateProjectionMatrix?.();
  }
  camera.lookAt(showcase.camLook);

  // Smooth Bokeh DoF focus pull & aperture glide per view
  if (afterlightPost && v.dof) {
    const dofAlpha = 1.0 - Math.exp(-4.2 * Math.max(dt, 1 / 120));
    showcase.focusDist = lerp(showcase.focusDist, v.dof.focusDist, dofAlpha);
    showcase.aperture = lerp(showcase.aperture, v.dof.aperture, dofAlpha);
    showcase.focalLengthMm = lerp(showcase.focalLengthMm, v.dof.focalLengthMm, dofAlpha);
    showcase.maxCoC = lerp(showcase.maxCoC, v.dof.maxCoC, dofAlpha);
    showcase.bokehHighlight = lerp(showcase.bokehHighlight, v.dof.bokehHighlight, dofAlpha);
    afterlightPost.setOptions({
      dofEnabled: Boolean(v.dof.enabled),
      focusDist: showcase.focusDist,
      aperture: showcase.aperture,
      focalLengthMm: showcase.focalLengthMm,
      dofMaxCoC: showcase.maxCoC,
      dofBokehHighlight: showcase.bokehHighlight,
    });
  }
}

function step(dt = 1 / 60, customInput = null) {
  const safeDt = Number.isFinite(dt) ? clamp(dt, 0.0, 0.1) : 1 / 60;
  previewElapsed += safeDt;
  const beatPhase = audio.isPlaying
    ? audio.getBeatPhase()
    : ((previewElapsed * (118 / 60)) % 1);

  if (game.phase === 'playing') {
    game.runElapsed += safeDt;

    const activeInput = customInput !== null ? customInput : buildMergedInput();
    player.update({
      dt: safeDt,
      elapsed: game.runElapsed,
      input: activeInput,
      world,
      audio,
      beatPhase
    });
    player.updateCamera(camera, safeDt);

    const pState = player.getState();

    // Subtle dynamic bloom surge on boost/grind/high-combo
    if (afterlightPost) {
      const surge = (pState.isBoosting ? 0.07 : 0) + (pState.isGrinding ? 0.05 : 0) + game.comboTier * 0.015;
      afterlightPost.setOptions({ bloomStrength: 0.24 + surge });
    }

    if (pState.isGrinding) {
      if (!game.wasGrinding) {
        addComboAction(1);
        const lockPts = Math.round(150 * game.comboMultiplier);
        game.score += lockPts;
        game.grindStreakTimer = 0;
      }
      if (game.comboCount > 0) {
        game.comboTimer = COMBO_FUSE_SEC;
      }
      game.grindStreakTimer += safeDt;
      if (game.grindStreakTimer >= 1.5) {
        game.grindStreakTimer -= 1.5;
        addComboAction(1);
      }
      game.grindScoreCarry += 180 * safeDt * game.comboMultiplier;
      if (game.grindScoreCarry >= 1) {
        const whole = Math.floor(game.grindScoreCarry);
        game.score += whole;
        game.grindScoreCarry -= whole;
      }
      if (ui.comboTierLabel) ui.comboTierLabel.textContent = 'GRIND LOCK!';
    } else {
      if (game.wasGrinding && ui.comboTierLabel) {
        ui.comboTierLabel.textContent = TIER_LABELS[game.comboTier];
      }
      game.grindStreakTimer = 0;

      if (game.comboCount > 0 && safeDt > 0) {
        game.comboTimer -= safeDt;
        if (game.comboTimer <= 0) {
          if (game.comboTier === 3) {
            game.comboCount = 5;
            game.comboTimer = 2.4;
          } else if (game.comboTier === 2) {
            game.comboCount = 2;
            game.comboTimer = 2.2;
          } else {
            game.comboCount = 0;
            game.comboTimer = 0;
          }
          syncComboAndStems();
        }
      }
    }
    game.wasGrinding = pState.isGrinding;

    evaluateMissionProgress(pState);

    if (safeDt > 0) {
      game.timeRemaining = Math.max(0, game.timeRemaining - safeDt);
      const wholeSec = Math.ceil(game.timeRemaining);
      if (wholeSec >= 1 && wholeSec <= 10 && wholeSec < game.lastCountdownTickSec) {
        game.lastCountdownTickSec = wholeSec;
        if (!isMuted) audio.playCountdownTick(false);
      }
      if (game.timeRemaining <= 0) {
        world?.update?.({
          dt: safeDt,
          elapsed: game.runElapsed,
          beatPhase,
          comboTier: game.comboTier,
          playerPos: pState.position
        });
        finishBroadcast();
        return getState();
      }
    }

    world?.update?.({
      dt: safeDt,
      elapsed: game.runElapsed,
      beatPhase,
      comboTier: game.comboTier,
      playerPos: pState.position
    });
  } else {
    // Live unobstructed Showcase / Auto-Tour gliding around the Coastal Lighthouse & Bayfront Rig!
    updateShowcaseCamera(safeDt);

    // Keep idle courier hovering gracefully on the Bayfront Promenade for View 4!
    player.update({
      dt: safeDt,
      elapsed: previewElapsed,
      input: null,
      world,
      audio,
      beatPhase
    });

    world?.update?.({
      dt: safeDt,
      elapsed: previewElapsed,
      beatPhase,
      comboTier: game.phase === 'title' ? 2 : 0,
      playerPos: camera.position
    });
  }

  wireframeSweep?.update?.(safeDt, previewElapsed);
  updateHudFrame(safeDt, beatPhase);
  return getState();
}

function renderScene(dt = 1 / 60) {
  if (afterlightPost && typeof afterlightPost.render === 'function') {
    afterlightPost.render(dt, scene, camera);
  } else {
    renderer.render?.(scene, camera);
  }
  wireframeSweep?.render?.();
}

let lastRafMs = null;
let docHidden = false;

function animate(rafTimestamp) {
  if (typeof win.requestAnimationFrame === 'function') {
    win.requestAnimationFrame(animate);
  }
  if (docHidden) {
    lastRafMs = typeof rafTimestamp === 'number' ? rafTimestamp : null;
    return;
  }

  let dt = 1 / 60;
  if (typeof rafTimestamp === 'number' && Number.isFinite(rafTimestamp)) {
    if (lastRafMs !== null && rafTimestamp > lastRafMs) {
      dt = clamp((rafTimestamp - lastRafMs) / 1000, 0.001, 0.1);
    }
    lastRafMs = rafTimestamp;
  }

  step(dt);
  renderScene(dt);
}

// ---------------------------------------------------------------------------
// 9. KEYBOARD, SHOWCASE DOCK, POINTER DRAG & COARSE-POINTER TOUCH CONTROLS
// ---------------------------------------------------------------------------
function toggleAudioMute() {
  if (!audio.isPlaying) {
    isMuted = false;
    audio.start();
    audio.setComboTier(game.phase === 'playing' ? game.comboTier : 2);
  } else {
    isMuted = true;
    audio.stop();
  }
  updateAudioButtonUi();
  if (typeof win.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    win.dispatchEvent(new CustomEvent('bevelez:lyria-audio', { detail: { playing: audio.isPlaying && !isMuted } }));
  }
}

// Mount Afterlight Minimal HUD bottom-right drawer (Quality, Sound, Viewpoints, Wireframe & Clean Canvas H)
let minimalHud = null;
if (doc?.body) {
  minimalHud = mountMinimalHUD({
    renderBack: false,
    renderTitle: false,
    bindCleanCanvasKey: false,
    viewpoints: SHOWCASE_VIEWS.map((v, idx) => ({
      label: v.shortLabel || v.name,
      onSelect: () => {
        if (game.phase !== 'title') enterShowcase();
        setShowcaseView(idx, { stopAutoTour: true, snapImmediate: false });
      },
    })),
    onQualityChange: (tier, dpr) => {
      qualityTier = tier;
      const { w, h } = getViewportSize();
      renderer.setPixelRatio?.(dpr);
      renderer.setSize?.(w, h);
      afterlightPost?.setSize?.(w, h);
    },
    onSoundToggle: () => toggleAudioMute(),
    onWireframeToggle: () => triggerWireframeSweep(),
    extraActions: [
      { label: 'Trigger Storm', badge: 'Flash', onClick: () => world?.triggerLightning?.(1.15) },
      { label: 'Auto Tour', badge: 'Orbit', onClick: () => setAutoTour(!showcase.autoTour) },
    ],
  });
  minimalHud.drawer.querySelectorAll('.al-mhud-btn').forEach((btn) => {
    if (btn.textContent.includes('Clean Canvas')) {
      btn.addEventListener('click', () => {
        toggleHideUi(doc.body.classList.contains('al-clean-canvas'));
      });
    }
  });
}

win.addEventListener?.('keydown', (e) => {
  if (!e) return;
  const code = e.code || '';
  const key = e.key || '';

  // Global shortcuts (work cleanly in BOTH Showcase & Gameplay!)
  if (!e.ctrlKey && !e.metaKey && !e.altKey && code === 'KeyX') {
    e.preventDefault?.();
    triggerWireframeSweep();
    return;
  }
  if ((code === 'KeyH' || key === 'h' || key === 'H') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (!e.repeat) toggleHideUi();
    return;
  }
  if ((code === 'KeyL' || key === 'l' || key === 'L') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (!e.repeat) world?.triggerLightning?.(1.1);
    return;
  }
  if (code === 'Escape') {
    if (uiHidden) {
      toggleHideUi(false);
    } else if (showcase.viewsMenuOpen) {
      setViewsMenuOpen(false);
    } else if (game.phase === 'playing') {
      enterShowcase();
    }
    return;
  }

  if (e.repeat) {
    if (code) keysHeld.add(code);
    return;
  }

  if (
    code === 'Space' ||
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight'
  ) {
    e.preventDefault?.();
  }

  // Seamless gameplay launch from Showcase on WASD / Arrows / Space / Enter!
  if (game.phase !== 'playing') {
    if (code === 'KeyM' || key === 'm' || key === 'M') {
      toggleAudioMute();
      return;
    }
    const isPlayTrigger =
      code === 'Space' || code === 'Enter' ||
      code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
      code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' ||
      (game.phase === 'gameover' && code === 'KeyR');
    if (isPlayTrigger && world) {
      startRun();
      if (code && code !== 'Space' && code !== 'Enter') {
        keysHeld.add(code);
        if (key) keysHeld.add(key);
      }
    }
    return;
  }

  if (code) keysHeld.add(code);
  if (key) keysHeld.add(key);

  if (code === 'KeyM' || key === 'm' || key === 'M') {
    toggleAudioMute();
  } else if (code === 'KeyR' || key === 'r' || key === 'R') {
    respawnCourier();
  }
});

win.addEventListener?.('keyup', (e) => {
  if (!e) return;
  if (e.code) keysHeld.delete(e.code);
  if (e.key) keysHeld.delete(e.key);
});

win.addEventListener?.('blur', () => {
  keysHeld.clear();
  touchState.active = false;
  touchState.steer = 0;
  touchState.jump = false;
  touchState.trick = false;
  touchState.boost = false;
  showcase.dragging = false;
});

doc?.addEventListener?.('visibilitychange', () => {
  docHidden = Boolean(doc.hidden);
});

win.addEventListener?.('resize', () => {
  const { w, h } = getViewportSize();
  const dpr = getCappedDpr();
  camera.aspect = w / h;
  camera.updateProjectionMatrix?.();
  renderer.setPixelRatio?.(dpr);
  renderer.setSize?.(w, h);
  afterlightPost?.setSize?.(w, h);
});

// Subtle drag parallax orbit on canvas in Showcase mode
if (ui.stage) {
  ui.stage.addEventListener?.('pointerdown', (e) => {
    if (game.phase !== 'title') return;
    if (showcase.viewsMenuOpen) setViewsMenuOpen(false);
    showcase.dragging = true;
    showcase.lastPointerX = e.clientX;
    showcase.lastPointerY = e.clientY;
  });
  win.addEventListener?.('pointermove', (e) => {
    if (!showcase.dragging || game.phase !== 'title') return;
    const dx = e.clientX - showcase.lastPointerX;
    const dy = e.clientY - showcase.lastPointerY;
    showcase.lastPointerX = e.clientX;
    showcase.lastPointerY = e.clientY;
    if (showcase.autoTour && (Math.abs(dx) + Math.abs(dy)) > 3) {
      setAutoTour(false);
    }
    showcase.dragYawOffset = clamp(showcase.dragYawOffset - dx * 0.004, -0.75, 0.75);
    showcase.dragPitchOffset = clamp(showcase.dragPitchOffset + dy * 0.025, -4.0, 9.0);
  });
  win.addEventListener?.('pointerup', () => { showcase.dragging = false; });
}

// Button wiring (Showcase Dock + Gameplay HUD + Results Modal)
ui.btnStartBroadcast?.addEventListener?.('click', () => startRun());
ui.btnRideAgain?.addEventListener?.('click', () => startRun());
ui.btnResultsTour?.addEventListener?.('click', () => enterShowcase());
ui.btnBackTour?.addEventListener?.('click', () => enterShowcase());
ui.btnAudioToggle?.addEventListener?.('click', () => toggleAudioMute());
ui.btnShowcaseAudio?.addEventListener?.('click', () => toggleAudioMute());
ui.btnShowcaseLightning?.addEventListener?.('click', () => world?.triggerLightning?.(1.15));
ui.btnRespawn?.addEventListener?.('click', () => respawnCourier());
ui.btnAutoTour?.addEventListener?.('click', () => setAutoTour(!showcase.autoTour));
ui.btnWireframe?.addEventListener?.('click', () => triggerWireframeSweep());
ui.btnHideUi?.addEventListener?.('click', () => toggleHideUi(true));
ui.btnRestoreUi?.addEventListener?.('click', () => toggleHideUi(false));

ui.btnViewsMenu?.addEventListener?.('click', (e) => {
  e.stopPropagation?.();
  setViewsMenuOpen(!showcase.viewsMenuOpen);
});
ui.viewsPopover?.querySelectorAll?.('[data-view-idx]')?.forEach?.((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.getAttribute('data-view-idx'));
    setShowcaseView(idx, { stopAutoTour: true, snapImmediate: false });
    setViewsMenuOpen(false);
  });
});

// Virtual Steer Pad (coarse pointer touch controls)
if (ui.touchSteerPad) {
  const updateSteerFromEvent = (e) => {
    const rect = ui.touchSteerPad.getBoundingClientRect?.();
    if (!rect || rect.width <= 0) return;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clamp((e.clientX - cx) / (rect.width * 0.42), -1, 1);
    const dy = clamp((e.clientY - cy) / (rect.height * 0.42), -1, 1);
    touchState.steer = Math.abs(dx) < 0.08 ? 0 : dx;
    touchState.throttle = dy > 0.65 ? 0 : (dy < -0.15 ? 1 : 0.85);
    if (ui.touchSteerKnob && ui.touchSteerKnob.style) {
      ui.touchSteerKnob.style.transform = `translate(${(dx * 28).toFixed(1)}px, ${(dy * 24).toFixed(1)}px)`;
    }
  };

  const releaseSteer = () => {
    touchState.active = false;
    touchState.pointerId = null;
    touchState.steer = 0;
    touchState.throttle = 0;
    if (ui.touchSteerKnob && ui.touchSteerKnob.style) {
      ui.touchSteerKnob.style.transform = 'translate(0px, 0px)';
    }
  };

  ui.touchSteerPad.addEventListener?.('pointerdown', (e) => {
    e.preventDefault?.();
    touchState.active = true;
    touchState.pointerId = e.pointerId;
    ui.touchSteerPad.setPointerCapture?.(e.pointerId);
    updateSteerFromEvent(e);
  });
  ui.touchSteerPad.addEventListener?.('pointermove', (e) => {
    if (!touchState.active || (touchState.pointerId !== null && e.pointerId !== touchState.pointerId)) return;
    updateSteerFromEvent(e);
  });
  ui.touchSteerPad.addEventListener?.('pointerup', releaseSteer);
  ui.touchSteerPad.addEventListener?.('pointercancel', releaseSteer);
}

function bindTouchActionButton(btn, prop, directTrigger) {
  if (!btn) return;
  btn.addEventListener?.('pointerdown', (e) => {
    e.preventDefault?.();
    touchState[prop] = true;
    if (game.phase === 'playing' && typeof directTrigger === 'function') {
      directTrigger();
    }
  });
  const clear = () => { touchState[prop] = false; };
  btn.addEventListener?.('pointerup', clear);
  btn.addEventListener?.('pointercancel', clear);
  btn.addEventListener?.('pointerleave', clear);
}

bindTouchActionButton(ui.btnTouchJump, 'jump', () => player.triggerJump());
bindTouchActionButton(ui.btnTouchTrick, 'trick', () => player.triggerTrick());
bindTouchActionButton(ui.btnTouchBoost, 'boost', () => player.triggerBoost());

// ---------------------------------------------------------------------------
// 10. PUBLIC QA & INSPECTION INTERFACE (`window.PirateFrequency`)
// ---------------------------------------------------------------------------
function getState() {
  return {
    phase: game.phase,
    isRunning: game.phase === 'playing',
    isGameOver: game.phase === 'gameover',
    autoTour: showcase.autoTour,
    viewIndex: showcase.viewIndex,
    viewId: SHOWCASE_VIEWS[showcase.viewIndex]?.id || null,
    uiHidden,
    timeRemaining: game.timeRemaining,
    elapsed: game.runElapsed,
    score: game.score,
    deliveries: game.deliveries,
    deliveriesCompleted: game.deliveries,
    tapesCollected: game.tapesCollected,
    comboCount: game.comboCount,
    comboTier: game.comboTier,
    comboMultiplier: game.comboMultiplier,
    comboTimer: game.comboTimer,
    bestCombo: game.bestCombo,
    bestMultiplier: game.bestMultiplier,
    totalTricks: game.totalTricks,
    onBeatTricks: game.onBeatTricks,
    perfectTricks: game.perfectTricks,
    onBeatPercent: game.totalTricks > 0 ? Math.round((game.onBeatTricks / game.totalTricks) * 100) : 0,
    rank: computeRank(),
    mission: {
      kind: mission.kind,
      zoneId: mission.zone ? mission.zone.id : null,
      zoneName: mission.zone ? mission.zone.name : null,
      neighborhood: mission.zone ? mission.zone.neighborhood : null,
      target: mission.zone ? { x: mission.zone.x, y: mission.zone.y, z: mission.zone.z } : null,
      distance: mission.currentDistance
    },
    player: player.getState(),
    audioPlaying: audio.isPlaying,
    muted: isMuted
  };
}

function setInputOverride(inputObjOrNull) {
  externalInputOverride = inputObjOrNull;
}

const pirateFrequencyApi = {
  startRun,
  resetRun: startRun,
  endRun: finishBroadcast,
  enterShowcase,
  setShowcaseView: (idx, snap = true) => setShowcaseView(idx, { stopAutoTour: true, snapImmediate: snap }),
  setAutoTour,
  toggleHideUi,
  triggerWireframeSweep,
  setWireframeSweep: (progress) => {
    if (!wireframeSweep) return 0;
    const p = wireframeSweep.setProgress(progress);
    renderScene(0.001);
    return p;
  },
  triggerLightning: (strength = 1.1) => world?.triggerLightning?.(strength),
  loadHeroLighthouseGLB: (url = './assets/craft-v3/pirate_radio_lighthouse_v3.glb') => world?.swapHeroLighthouseGLB?.(url),
  step,
  setInputOverride,
  getState,
  showcaseViews: SHOWCASE_VIEWS,
  world: null,
  player,
  audio,
  scene,
  camera,
  renderer,
  afterlightPost,
  wireframeSweep,
  ready: null
};

win.PirateFrequency = pirateFrequencyApi;

// ---------------------------------------------------------------------------
// 11. FAST GRACEFUL BOOT & IMMEDIATE LIVE SHOWCASE LOOP
// ---------------------------------------------------------------------------
async function bootPirateFrequency() {
  try {
    world = await createPirateWorld({
      THREE,
      scene,
      renderer,
      onProgress(pct, label) {
        const clampedPct = clamp(Math.round((Number(pct) || 0) * 100), 5, 100);
        loader.setProgress(0.12 + (Number(pct) || 0) * 0.85, label);
        if (ui.bootBarFill && ui.bootBarFill.style) {
          ui.bootBarFill.style.width = `${clampedPct}%`;
        }
        if (ui.bootStatusText && label) {
          ui.bootStatusText.textContent = label;
        }
      }
    });

    pirateFrequencyApi.world = world;
    world.setShowcaseMode?.(true);

    player.reset(world.spawnPoint);
    player.update({ dt: 0, elapsed: 0, input: null, world, audio, beatPhase: 0 });

    // Prepare initial mission dispatch cleanly (hidden until Start Broadcast)
    const previewPickup = pickPickupZone(world.spawnPoint, []);
    if (previewPickup) {
      mission.kind = 'pickup';
      mission.zone = previewPickup;
      mission.currentDistance = Math.round(
        Math.hypot(previewPickup.x - world.spawnPoint.x, previewPickup.z - world.spawnPoint.z)
      );
      world.setActiveZone(previewPickup.id, 'pickup');
      updateDispatchHud();
    }

    syncBodyModeClass();
    setShowcaseView(0, { stopAutoTour: false, snapImmediate: true });

    if (ui.bootBarFill && ui.bootBarFill.style) ui.bootBarFill.style.width = '100%';
    if (ui.btnStartBroadcast) {
      ui.btnStartBroadcast.disabled = false;
    }
  } catch (err) {
    loader.setError(err && err.message ? err.message : String(err));
  }
  return pirateFrequencyApi;
}

pirateFrequencyApi.ready = bootPirateFrequency();
await pirateFrequencyApi.ready;

// Prime initial frame immediately before revealing the curtain!
step(1 / 60);
renderScene(1 / 60);

if (typeof win.requestAnimationFrame === 'function') {
  win.requestAnimationFrame(animate);
}
loader.done();
