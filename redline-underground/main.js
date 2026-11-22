// REDLINE UNDERGROUND — Cassette No. 17 Main Orchestrator
// HalfFloat EffectComposer (RenderPass -> Strictly Calibrated Crisp Selective UnrealBloomPass ->
// Merged UndergroundOpticsShaderPass w/ ACESFilmic, N2O Radial Speed-Tunnel Blur + Chromatic
// Split ONLY during Nitrous boost, & Subtle Raindrop Lens Streaks), Dual Tuner Cameras,
// Live Glowing Circuit Minimap, Analog/Digital RPM Tachometer & Full Street-Race HUD.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { createUndergroundRoad } from './road.js';
import { createMidnightCity } from './city.js';
import { createUndergroundAudio } from './audio.js';
import { createStreetRace, TOTAL_LAPS } from './race.js';

// --- DOM References ---
const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const titleOverlay = document.getElementById('title-overlay');
const finishOverlay = document.getElementById('finish-overlay');

const btnStart = document.getElementById('btn-start');
const btnRestartFinish = document.getElementById('btn-restart-finish');
const btnCam = document.getElementById('btn-cam');
const btnGlow = document.getElementById('btn-glow');
const btnMute = document.getElementById('btn-mute');
const btnMusic = document.getElementById('btn-music');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');
const btnRestart = document.getElementById('btn-restart');

const elPosNum = document.getElementById('hud-pos-num');
const elPosOrd = document.getElementById('hud-pos-ord');
const elLap = document.getElementById('hud-lap');
const elTimer = document.getElementById('hud-timer');
const elRep = document.getElementById('hud-rep');
const elMult = document.getElementById('hud-mult');
const elZone = document.getElementById('hud-zone');

const elSpeed = document.getElementById('hud-speed');
const elGear = document.getElementById('hud-gear');
const elNitroFill = document.getElementById('nitro-fill');
const elNitroPct = document.getElementById('nitro-pct');
const elGlowDot = document.getElementById('glow-dot');
const elGlowName = document.getElementById('glow-name');
const elCamLabel = document.getElementById('hud-cam-label');

const elDriftLive = document.getElementById('drift-live');
const elDriftPts = document.getElementById('drift-pts');
const elPopupStack = document.getElementById('style-popups');
const elCenterBanner = document.getElementById('center-banner');
const elCenterBannerMain = document.getElementById('center-banner-main');
const elCenterBannerSub = document.getElementById('center-banner-sub');

const tachCanvas = document.getElementById('tach-canvas');
const tachCtx = tachCanvas ? tachCanvas.getContext('2d') : null;
const mapCanvas = document.getElementById('minimap-canvas');
const mapCtx = mapCanvas ? mapCanvas.getContext('2d') : null;

// Finish overlay elements
const elFinRank = document.getElementById('fin-rank');
const elFinTitle = document.getElementById('fin-title');
const elFinGrade = document.getElementById('fin-grade');
const elFinTime = document.getElementById('fin-time');
const elFinBestLap = document.getElementById('fin-best-lap');
const elFinRep = document.getElementById('fin-rep');
const elFinTopSpeed = document.getElementById('fin-top-speed');
const elFinBestDrift = document.getElementById('fin-best-drift');
const elFinNearMiss = document.getElementById('fin-near-miss');

// --- WebGL2 Renderer (Linear HDR -> Single ACESFilmic Pass in UndergroundOpticsShaderPass) ---
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
let currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, window.innerWidth / Math.max(1, window.innerHeight), 0.16, 1100);

// --- World, City, Audio & Race Simulation ---
const road = createUndergroundRoad(scene);
const city = createMidnightCity(renderer, scene, road.track);
const audio = createUndergroundAudio();

// HUD Feedback Helpers
let bannerTimeout = null;
function showCenterBanner(mainText, subText = '', durationMs = 1700, isGo = false) {
  if (!elCenterBanner) return;
  elCenterBannerMain.textContent = mainText;
  elCenterBannerSub.textContent = subText;
  elCenterBanner.classList.toggle('is-go', isGo);
  elCenterBanner.classList.add('visible');
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => {
    elCenterBanner.classList.remove('visible');
  }, durationMs);
}

function pushStylePopup(title, value, accent = 'cyan', mult = 1) {
  if (!elPopupStack) return;
  const item = document.createElement('div');
  item.className = `style-popup accent-${accent}`;
  item.innerHTML = `<span class="sp-label">${title}</span><span class="sp-val">${value}</span>${mult > 1 ? `<span class="sp-mult">x${mult}</span>` : ''}`;
  elPopupStack.prepend(item);
  while (elPopupStack.children.length > 4) {
    elPopupStack.lastChild.remove();
  }
  setTimeout(() => {
    item.classList.add('fade-out');
    setTimeout(() => item.remove(), 350);
  }, 1900);
}

function showFinishScreen(summary) {
  if (!finishOverlay) return;
  const ordinals = ['1ST PLACE', '2ND PLACE', '3RD PLACE', '4TH PLACE'];
  const titles = [
    'KING OF THE UNDERGROUND',
    'PODIUM STREET RUNNER',
    'MIDNIGHT CONTENDER',
    'BACK TO THE GARAGE'
  ];
  const rIdx = Math.max(0, Math.min(3, summary.rank - 1));
  let grade = 'B';
  if (summary.rank === 1 && summary.rep >= 6500) grade = 'S+';
  else if (summary.rank === 1) grade = 'S';
  else if (summary.rank === 2) grade = 'A';
  else if (summary.rank === 3) grade = 'B+';

  elFinRank.textContent = ordinals[rIdx];
  elFinTitle.textContent = titles[rIdx];
  elFinGrade.textContent = grade;
  elFinTime.textContent = race.formatTime(summary.totalTime);
  elFinBestLap.textContent = race.formatTime(summary.bestLap);
  elFinRep.textContent = summary.rep.toLocaleString();
  elFinTopSpeed.textContent = `${summary.topSpeedMph} MPH`;
  elFinBestDrift.textContent = `${summary.bestDrift.toLocaleString()} PTS`;
  elFinNearMiss.textContent = String(summary.nearMisses);

  finishOverlay.classList.add('visible');
}

const race = createStreetRace(scene, road, audio, {
  onStylePopup: pushStylePopup,
  onBanner: (main, sub) => showCenterBanner(main, sub, 1900, false),
  onCountdown: (step) => {
    if (step === 'go') {
      showCenterBanner('REDLINE!', '3 LAPS // MIDNIGHT CIRCUIT', 1100, true);
    } else {
      showCenterBanner(step, 'REV ENGINE ON THE GRID', 760, false);
    }
  },
  onFinish: showFinishScreen
});

// --- Post-Processing: HalfFloat EffectComposer + Strictly Calibrated Selective Bloom ---
function createHalfFloatRT() {
  const w = Math.max(1, Math.floor(window.innerWidth * currentDpr));
  const h = Math.max(1, Math.floor(window.innerHeight * currentDpr));
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat
  });
}

let composerRT = createHalfFloatRT();
const composer = new EffectComposer(renderer, composerRT);
composer.setPixelRatio(currentDpr);
composer.setSize(window.innerWidth, window.innerHeight);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

// Strictly Calibrated Crisp Selective Bloom (ZERO Washout!)
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.28, // strictly inside 0.24-0.32 range
  0.30, // tight crisp neon halo
  1.12  // strictly inside 1.05-1.15 range: blooms only neon trims, taillights, N2O plasma & sparks
);
composer.addPass(bloomPass);

// Merged UndergroundOpticsShaderPass:
// ACESFilmic Tone Mapping + N2O Radial Speed-Tunnel Blur & Chromatic Split (ONLY on Nitrous!) +
// Subtle Raindrop Lens Streaks + Clean Cinematic Nocturnal Contrast + Linear->sRGB Output
const UndergroundOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
    uNitroBoost: { value: 0.0 },
    uRainLens: { value: 0.16 },
    uSpeedNorm: { value: 0.0 },
    uExposure: { value: 1.08 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAspect;
    uniform float uNitroBoost;
    uniform float uRainLens;
    uniform float uSpeedNorm;
    uniform float uExposure;
    varying vec2 vUv;

    float pHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    // Subtle wet raindrop beads & trails on outer camera lens
    vec2 evalLensRain(vec2 uv, float t, float speedPush) {
      vec2 offset = vec2(0.0);
      vec2 aspectUv = vec2(uv.x * uAspect, uv.y);

      for (int layer = 0; layer < 2; layer++) {
        float scale = layer == 0 ? 8.5 : 14.5;
        vec2 st = aspectUv * vec2(scale, scale * 0.44);
        float colId = floor(st.x);
        float colRnd = pHash(vec2(colId, float(layer) * 23.1));
        st.y += t * (0.45 + colRnd * 0.55 + speedPush * 0.50) + colRnd * 12.0;
        vec2 cell = floor(st);
        vec2 f = fract(st) - 0.5;
        float rnd = pHash(cell + float(layer) * 37.9);

        float wiggle = sin(st.y * 2.6 + rnd * 6.283) * 0.12;
        vec2 dropPos = vec2(wiggle, sin(t * 1.3 + rnd * 6.283) * 0.16);
        vec2 d = f - dropPos;
        d.y *= 1.75;
        float dist = length(d);
        float dropMask = smoothstep(0.24, 0.04, dist) * step(0.48, rnd);
        float trailDist = abs(f.x - wiggle);
        float trailMask = smoothstep(0.07, 0.01, trailDist)
          * smoothstep(dropPos.y, dropPos.y + 0.42, f.y)
          * step(0.60, rnd) * 0.30;

        offset += d * (dropMask * 0.12 + trailMask * 0.04);
      }
      return offset;
    }

    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      float edgeMask = smoothstep(0.05, 0.52, r2);

      // Subtle lens raindrop streaks concentrated toward outer edges
      vec2 rainOff = vec2(0.0);
      if (uRainLens > 0.005) {
        rainOff = evalLensRain(vUv, uTime, uSpeedNorm + uNitroBoost * 0.6) * uRainLens * mix(0.22, 1.0, edgeMask);
      }

      vec2 baseUv = clamp(vUv + rainOff, vec2(0.002), vec2(0.998));
      vec3 col;

      // N2O Radial Speed-Tunnel Blur + Crisp Subtle Chromatic Split ONLY during active Nitrous boost!
      if (uNitroBoost > 0.015) {
        float tunnelAmt = uNitroBoost * edgeMask;
        vec2 radialDir = centered * (0.022 * tunnelAmt);
        vec2 chromaShift = centered * (0.0065 * tunnelAmt);

        // 5-tap radial speed-tunnel blur with crisp subtle outer RGB split
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 5; i++) {
          float fi = float(i) * 0.25;
          vec2 sUv = clamp(baseUv - radialDir * fi, vec2(0.002), vec2(0.998));
          float rCh = texture2D(tDiffuse, clamp(sUv + chromaShift, vec2(0.002), vec2(0.998))).r;
          float gCh = texture2D(tDiffuse, sUv).g;
          float bCh = texture2D(tDiffuse, clamp(sUv - chromaShift, vec2(0.002), vec2(0.998))).b;
          acc += vec3(rCh, gCh, bCh);
        }
        col = acc * 0.20;
        // Crisp cyan-blue peripheral adrenaline edge tint during N2O
        col += vec3(0.01, 0.045, 0.095) * tunnelAmt * 0.45;
      } else {
        // Zero chromatic split & razor-sharp optics outside N2O!
        col = texture2D(tDiffuse, baseUv).rgb;
      }

      // Single ACESFilmic Tone Mapping Pass + Clean Cinematic Contrast
      col *= uExposure;
      col = acesFilmic(col);
      // Subtle punchy midnight contrast curve without crushing shadows
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);

      // Clean subtle cinematic vignette
      float vig = 1.0 - edgeMask * (0.28 + uNitroBoost * 0.14);
      col *= vig;

      // Linear -> sRGB encoding
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

const opticsPass = new ShaderPass(UndergroundOpticsShader);
composer.addPass(opticsPass);

// --- Controls & Input State ---
const keys = new Set();
const touchState = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
let cameraMode = 0; // 0 = Low Tuner Chase, 1 = Rain-Streaked Hood/Bumper
let hudHidden = false;

function getPlayerInput() {
  const throttle = (keys.has('KeyW') || keys.has('ArrowUp') || touchState.gas) ? 1.0 : 0.0;
  const brake = (keys.has('KeyS') || keys.has('ArrowDown') || touchState.brake) ? 1.0 : 0.0;
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight') || touchState.right) steer += 1;
  const handbrake = keys.has('Space') || touchState.drift;
  const nitro = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.nitro;
  return { throttle, brake, steer, handbrake, nitro };
}

function syncUnderglowBadge(preset) {
  if (!preset) return;
  if (elGlowDot) {
    elGlowDot.style.background = preset.hex;
    elGlowDot.style.boxShadow = preset.intensity > 0 ? `0 0 10px ${preset.hex}` : 'none';
  }
  if (elGlowName) elGlowName.textContent = preset.name;
}

function launchNewRace() {
  if (titleOverlay) titleOverlay.classList.add('hidden');
  if (finishOverlay) finishOverlay.classList.remove('visible');
  if (hudRoot) hudRoot.classList.add('active-race');
  race.startRace();
}

function toggleCamera() {
  cameraMode = (cameraMode + 1) % 2;
  if (elCamLabel) elCamLabel.textContent = cameraMode === 0 ? 'CHASE' : 'HOOD';
  showCenterBanner(cameraMode === 0 ? 'LOW TUNER CHASE' : 'HOOD / BUMPER CAM', 'PRESS C TO SWITCH', 900, false);
}

function toggleHudVisibility() {
  hudHidden = !hudHidden;
  if (hudRoot) hudRoot.classList.toggle('hud-hidden', hudHidden);
  if (btnShowHud) btnShowHud.classList.toggle('visible', hudHidden);
}

function syncAudioButtons() {
  if (btnMute) btnMute.classList.toggle('is-off', audio.isMuted());
  if (btnMusic) btnMusic.classList.toggle('is-off', !audio.isMusicEnabled() || audio.isMuted());
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();

  // Launch straight into race from title screen on any primary key!
  if (race.getMode() === 'attract' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (['Enter', 'Space', 'KeyW', 'ArrowUp', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      launchNewRace();
      keys.add(e.code);
      return;
    }
  }

  if (!e.repeat) {
    if (e.code === 'KeyU') {
      const preset = race.cycleUnderglow();
      syncUnderglowBadge(preset);
      showCenterBanner(`UNDERGLOW: ${preset.name}`, 'PRESS U TO CYCLE', 850, false);
    } else if (e.code === 'KeyC') {
      toggleCamera();
    } else if (e.code === 'KeyH') {
      toggleHudVisibility();
    } else if (e.code === 'KeyM') {
      audio.toggleMute();
      syncAudioButtons();
    } else if (e.code === 'KeyB') {
      audio.toggleMusic();
      syncAudioButtons();
    } else if (e.code === 'KeyR') {
      launchNewRace();
    }
  }
  keys.add(e.code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
});

// Button click handlers
if (btnStart) btnStart.addEventListener('click', launchNewRace);
if (btnRestartFinish) btnRestartFinish.addEventListener('click', launchNewRace);
if (btnRestart) btnRestart.addEventListener('click', launchNewRace);
if (btnCam) btnCam.addEventListener('click', () => { audio.unlock(); toggleCamera(); });
if (btnGlow) btnGlow.addEventListener('click', () => {
  audio.unlock();
  const preset = race.cycleUnderglow();
  syncUnderglowBadge(preset);
});
if (btnMute) btnMute.addEventListener('click', () => { audio.toggleMute(); syncAudioButtons(); });
if (btnMusic) btnMusic.addEventListener('click', () => { audio.toggleMusic(); syncAudioButtons(); });
if (btnHideHud) btnHideHud.addEventListener('click', toggleHudVisibility);
if (btnShowHud) btnShowHud.addEventListener('click', toggleHudVisibility);

// Mobile / Touch Controls Binding
document.querySelectorAll('[data-touch]').forEach((btn) => {
  const key = btn.getAttribute('data-touch');
  const setVal = (v) => (ev) => {
    ev.preventDefault();
    audio.unlock();
    touchState[key] = v;
    btn.classList.toggle('pressed', v);
  };
  btn.addEventListener('pointerdown', setVal(true));
  btn.addEventListener('pointerup', setVal(false));
  btn.addEventListener('pointercancel', setVal(false));
  btn.addEventListener('pointerleave', setVal(false));
});

// --- Dynamic Camera Rig (Attract Cam, Low Tuner Chase Cam, Rain-Streaked Hood Cam) ---
const camPosCur = new THREE.Vector3();
const camLookCur = new THREE.Vector3();
const camTargetPos = new THREE.Vector3();
const camTargetLook = new THREE.Vector3();
let camInit = false;
let currentFov = 66;
let lensRainSmooth = 0.16;

function updateCamera(dt, time, state) {
  const p = state.player;
  const s = p.sample;
  const spdRatio = THREE.MathUtils.clamp(Math.abs(p.speed) / 88, 0, 1);

  if (state.mode === 'attract' || state.mode === 'finished') {
    // Exhilarating Frame-0 low rolling street-race attract cam:
    // Frames our widebody tuner + rival pack heroically in the upper-mid frame above the sleek title card!
    const sweep = 2.6 + Math.sin(time * 0.42) * 1.65;
    const heightBob = 2.08 + Math.sin(time * 0.62) * 0.22;
    const backDist = 6.2 + Math.cos(time * 0.45) * 0.65;

    camTargetPos.copy(p.worldPos)
      .addScaledVector(s.tangent, -backDist)
      .addScaledVector(s.right, sweep)
      .addScaledVector(s.up, heightBob);

    // Look slightly ahead & low so the hero car sits cleanly in the upper-center clear zone
    camTargetLook.copy(p.worldPos)
      .addScaledVector(s.tangent, 10.5)
      .addScaledVector(s.up, 0.35);

    const targetFov = 64 + spdRatio * 8 + p.nitroActive * 10;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, Math.min(1, dt * 6));
  } else if (cameraMode === 0) {
    // Low Tuner Chase Cam (authentic NFS Underground aggressive low-wide rear chase!)
    // Blends between road tangent & car nose so drifts swing the widebody rear across frame!
    const chaseDir = new THREE.Vector3()
      .copy(s.tangent)
      .lerp(p.worldForward, 0.42)
      .normalize();

    const backDist = 5.15 + spdRatio * 0.55 + p.nitroActive * 0.72;
    const camHeight = 1.66 + p.nitroActive * 0.08;

    camTargetPos.copy(p.worldPos)
      .addScaledVector(chaseDir, -backDist)
      .addScaledVector(s.up, camHeight);

    camTargetLook.copy(p.worldPos)
      .addScaledVector(chaseDir, 15.0)
      .addScaledVector(s.up, 0.92);

    const targetFov = 65 + spdRatio * 8.5 + p.nitroActive * 13.5;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, Math.min(1, dt * 7.5));
  } else {
    // Rain-Streaked Hood / Bumper Cam (skimming crisply over the vented carbon hood!)
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, 0.78)
      .addScaledVector(p.worldUp, 1.06);

    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, 28.0)
      .addScaledVector(p.worldUp, 0.92);

    const targetFov = 74 + spdRatio * 7.0 + p.nitroActive * 12.0;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, Math.min(1, dt * 8));
  }

  // Subtle high-speed tarmac vibration micro-shake
  const shakeAmt = (spdRatio * 0.018 + p.nitroActive * 0.036) * (state.mode === 'racing' ? 1 : 0.4);
  if (shakeAmt > 0.001) {
    camTargetPos.x += Math.sin(time * 57.3) * shakeAmt;
    camTargetPos.y += Math.cos(time * 73.1) * shakeAmt;
  }

  if (!camInit || cameraMode === 1) {
    camPosCur.copy(camTargetPos);
    camLookCur.copy(camTargetLook);
    camInit = true;
  } else {
    const smoothPos = Math.min(1, dt * 11.5);
    const smoothLook = Math.min(1, dt * 14.5);
    camPosCur.lerp(camTargetPos, smoothPos);
    camLookCur.lerp(camTargetLook, smoothLook);
  }

  camera.position.copy(camPosCur);
  camera.lookAt(camLookCur);

  if (Math.abs(camera.fov - currentFov) > 0.02) {
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  // Raindrop lens intensity (stronger in Hood cam, cleanly cleared inside covered Tunnel!)
  const targetRainLens = p.inTunnel ? 0.0 : (cameraMode === 1 ? 0.28 : 0.14);
  lensRainSmooth = THREE.MathUtils.lerp(lensRainSmooth, targetRainLens, Math.min(1, dt * 4.5));
}

// --- Precompute Glowing Circuit Minimap Coordinates ---
const minimapData = (() => {
  const samples = road.track.samples;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i].pos;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const pad = 16;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  return { minX, maxX, minZ, maxZ, spanX, spanZ, pad };
})();

function drawMinimap(state) {
  if (!mapCtx || !mapCanvas) return;
  const w = mapCanvas.width;
  const h = mapCanvas.height;
  const { minX, minZ, spanX, spanZ, pad } = minimapData;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = (w - spanX * scale) * 0.5;
  const oy = (h - spanZ * scale) * 0.5;

  const toX = (wx) => ox + (wx - minX) * scale;
  const toY = (wz) => oy + (wz - minZ) * scale;

  mapCtx.clearRect(0, 0, w, h);

  // Subtle radar grid crosshairs
  mapCtx.strokeStyle = 'rgba(0, 229, 255, 0.08)';
  mapCtx.lineWidth = 1;
  mapCtx.beginPath();
  mapCtx.moveTo(w * 0.5, 8);
  mapCtx.lineTo(w * 0.5, h - 8);
  mapCtx.moveTo(8, h * 0.5);
  mapCtx.lineTo(w - 8, h * 0.5);
  mapCtx.stroke();

  // Circuit outline (outer soft glow + crisp inner line)
  const samples = road.track.samples;
  mapCtx.lineJoin = 'round';
  mapCtx.lineCap = 'round';
  mapCtx.beginPath();
  for (let i = 0; i < samples.length; i += 4) {
    const p = samples[i].pos;
    const x = toX(p.x);
    const y = toY(p.z);
    if (i === 0) mapCtx.moveTo(x, y);
    else mapCtx.lineTo(x, y);
  }
  mapCtx.closePath();
  mapCtx.strokeStyle = 'rgba(0, 229, 255, 0.18)';
  mapCtx.lineWidth = 7;
  mapCtx.stroke();

  mapCtx.strokeStyle = 'rgba(180, 226, 255, 0.72)';
  mapCtx.lineWidth = 2.4;
  mapCtx.stroke();

  // Highlight Sub-Harbor Tunnel segment in electric amber
  mapCtx.beginPath();
  let startedT = false;
  for (let i = 0; i < samples.length; i += 3) {
    if (!samples[i].isTunnel) continue;
    const x = toX(samples[i].pos.x);
    const y = toY(samples[i].pos.z);
    if (!startedT) { mapCtx.moveTo(x, y); startedT = true; }
    else mapCtx.lineTo(x, y);
  }
  mapCtx.strokeStyle = 'rgba(255, 160, 48, 0.85)';
  mapCtx.lineWidth = 2.6;
  mapCtx.stroke();

  // Start / Finish line marker tick
  const sf = road.track.sampleAtDist(road.track.startDist);
  const sfx = toX(sf.pos.x);
  const sfy = toY(sf.pos.z);
  mapCtx.fillStyle = '#ffffff';
  mapCtx.fillRect(sfx - 4, sfy - 1.5, 8, 3);

  // Civilian traffic faint amber dots
  mapCtx.fillStyle = 'rgba(255, 198, 120, 0.55)';
  for (let i = 0; i < state.traffic.length; i++) {
    const tc = state.traffic[i];
    mapCtx.beginPath();
    mapCtx.arc(toX(tc.worldPos.x), toY(tc.worldPos.z), 2.1, 0, Math.PI * 2);
    mapCtx.fill();
  }

  // 3 AI Rivals color-coded dots
  const rivalHex = ['#38d0ff', '#1aff8c', '#ff3b6b'];
  for (let i = 1; i < state.racers.length; i++) {
    const r = state.racers[i];
    mapCtx.fillStyle = rivalHex[i - 1] || '#ff4da6';
    mapCtx.beginPath();
    mapCtx.arc(toX(r.worldPos.x), toY(r.worldPos.z), 3.8, 0, Math.PI * 2);
    mapCtx.fill();
  }

  // Player glowing directional chevron blip
  const p = state.player;
  const px = toX(p.worldPos.x);
  const py = toY(p.worldPos.z);
  const heading = Math.atan2(p.worldForward.z, p.worldForward.x);
  mapCtx.save();
  mapCtx.translate(px, py);
  mapCtx.rotate(heading);
  mapCtx.fillStyle = '#ffffff';
  mapCtx.strokeStyle = state.underglowPreset.intensity > 0 ? state.underglowPreset.hex : '#00eaff';
  mapCtx.lineWidth = 2;
  mapCtx.beginPath();
  mapCtx.moveTo(7.5, 0);
  mapCtx.lineTo(-5.0, -4.6);
  mapCtx.lineTo(-2.4, 0);
  mapCtx.lineTo(-5.0, 4.6);
  mapCtx.closePath();
  mapCtx.fill();
  mapCtx.stroke();
  mapCtx.restore();
}

// --- Glowing NFS Underground Radial RPM Tachometer Canvas ---
function drawTachometer(rpm, nitroActive, underglowHex) {
  if (!tachCtx || !tachCanvas) return;
  const w = tachCanvas.width;
  const h = tachCanvas.height;
  const cx = w * 0.5;
  const cy = h * 0.52;
  const r = w * 0.40;

  tachCtx.clearRect(0, 0, w, h);

  const startAng = Math.PI * 0.78;
  const endAng = Math.PI * 2.22;
  const sweep = endAng - startAng;
  const rpmFrac = THREE.MathUtils.clamp(rpm / 8500, 0, 1);

  // Dark dial track
  tachCtx.beginPath();
  tachCtx.arc(cx, cy, r, startAng, endAng);
  tachCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  tachCtx.lineWidth = 12;
  tachCtx.lineCap = 'butt';
  tachCtx.stroke();

  // Redline warning zone (7000..8500 RPM)
  const redStart = startAng + sweep * (7000 / 8500);
  tachCtx.beginPath();
  tachCtx.arc(cx, cy, r, redStart, endAng);
  tachCtx.strokeStyle = 'rgba(255, 34, 96, 0.36)';
  tachCtx.lineWidth = 12;
  tachCtx.stroke();

  // Active RPM glowing sweep arc
  const curEnd = startAng + sweep * rpmFrac;
  const grad = tachCtx.createLinearGradient(0, h, w, 0);
  grad.addColorStop(0, nitroActive > 0.2 ? '#4df4ff' : (underglowHex || '#00e5ff'));
  grad.addColorStop(0.75, '#4da6ff');
  grad.addColorStop(1, '#ff2474');

  tachCtx.beginPath();
  tachCtx.arc(cx, cy, r, startAng, curEnd);
  tachCtx.strokeStyle = grad;
  tachCtx.lineWidth = 12;
  tachCtx.stroke();

  // Crisp RPM graduation ticks (1..8)
  tachCtx.font = '700 11px "JetBrains Mono", monospace';
  tachCtx.textAlign = 'center';
  tachCtx.textBaseline = 'middle';
  for (let i = 0; i <= 8; i++) {
    const a = startAng + (i / 8.5) * sweep;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const isRed = i >= 7;
    tachCtx.strokeStyle = isRed ? '#ff3377' : 'rgba(220, 238, 255, 0.65)';
    tachCtx.lineWidth = 2;
    tachCtx.beginPath();
    tachCtx.moveTo(cx + cos * (r - 10), cy + sin * (r - 10));
    tachCtx.lineTo(cx + cos * (r + 4), cy + sin * (r + 4));
    tachCtx.stroke();

    tachCtx.fillStyle = isRed ? '#ff4488' : 'rgba(220, 238, 255, 0.72)';
    tachCtx.fillText(String(i), cx + cos * (r - 21), cy + sin * (r - 21));
  }

  // Shift flash ring near redline (> 7650 RPM)
  if (rpm > 7650) {
    tachCtx.beginPath();
    tachCtx.arc(cx, cy, r + 9, startAng, endAng);
    tachCtx.strokeStyle = 'rgba(255, 36, 108, 0.68)';
    tachCtx.lineWidth = 2.5;
    tachCtx.stroke();
  }
}

// --- HUD Sync ---
const ZONE_LABELS = {
  downtown: 'DOWNTOWN BLVD',
  chinatown: 'CHINATOWN SWEEP',
  overpass: 'SKYWAY OVERPASS',
  hairpin: 'DOCKSIDE HAIRPIN',
  tunnel: 'SUB-HARBOR TUNNEL'
};
const ORDINALS = ['ST', 'ND', 'RD', 'TH'];

function updateHud(state) {
  if (elPosNum) elPosNum.textContent = String(state.rank);
  if (elPosOrd) elPosOrd.textContent = ORDINALS[Math.max(0, Math.min(3, state.rank - 1))];
  if (elLap) elLap.textContent = `${state.lap} / ${TOTAL_LAPS}`;
  if (elTimer) elTimer.textContent = race.formatTime(state.raceTime);
  if (elRep) elRep.textContent = state.rep.toLocaleString();
  if (elMult) {
    elMult.textContent = `x${state.comboMult}`;
    elMult.classList.toggle('hot', state.comboMult > 1);
  }
  if (elZone) elZone.textContent = ZONE_LABELS[state.player.sample.zone] || 'MIDNIGHT CIRCUIT';

  if (elSpeed) elSpeed.textContent = String(state.speedMph).padStart(3, '0');
  if (elGear) elGear.textContent = String(state.gear);

  const nitroPct = Math.round(state.nitro);
  if (elNitroFill) {
    elNitroFill.style.width = `${nitroPct}%`;
    elNitroFill.classList.toggle('boosting', state.nitroActive > 0.15);
  }
  if (elNitroPct) elNitroPct.textContent = `${nitroPct}%`;

  if (elDriftLive) {
    const showDrift = state.mode === 'racing' && state.activeDriftScore >= 60;
    elDriftLive.classList.toggle('visible', showDrift);
    if (showDrift && elDriftPts) {
      elDriftPts.textContent = `+${state.activeDriftScore.toLocaleString()}`;
    }
  }

  drawTachometer(
    state.rpm,
    state.nitroActive,
    state.underglowPreset.intensity > 0 ? state.underglowPreset.hex : '#00e5ff'
  );
  drawMinimap(state);
}

// Initialize badge
syncUnderglowBadge(race.player.visual.getUnderglowData().preset);
syncAudioButtons();

// --- Resize Handler ---
function handleResize() {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight);
  currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  composer.setPixelRatio(currentDpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  opticsPass.uniforms.uAspect.value = w / h;
}
window.addEventListener('resize', handleResize);

// --- Main 60fps Animation Loop ---
let lastNow = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastNow) * 0.001, 0.05);
  lastNow = now;
  elapsed += dt;

  const input = getPlayerInput();
  const state = race.update(dt, elapsed, input);

  updateCamera(dt, elapsed, state);

  // Update Wet Asphalt Shader (underglow pools, dual headlights, rain ripples)
  road.update(elapsed, state.nitroActive, state.underglows, state.headlight);

  // Update Midnight Cityscape (sky dome clouds, blinking tower beacons, monorail, GPU rain streaks)
  city.update(elapsed, camera.position, state.player.worldVel, state.player.inTunnel);

  // Update Merged UndergroundOpticsShaderPass
  opticsPass.uniforms.uTime.value = elapsed;
  opticsPass.uniforms.uNitroBoost.value = state.nitroActive;
  opticsPass.uniforms.uRainLens.value = lensRainSmooth;
  opticsPass.uniforms.uSpeedNorm.value = THREE.MathUtils.clamp(state.speedMph / 200, 0, 1);

  updateHud(state);

  composer.render();
}

requestAnimationFrame(animate);
