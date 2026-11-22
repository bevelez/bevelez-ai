// BLACK ASPHALT: WRECKAGE — Cassette No. 13 Main Orchestrator
// HalfFloat EffectComposer (RenderPass -> Selective UnrealBloomPass -> Merged ACESFilmic +
// Rain-Spattered Lens Refraction + Impact Chromatic Shock + Grit Vignette ShaderPass),
// 70 MPH Live Rolling Attract Cam, Chase <-> Rain-Streaked Hood Cam, Tactical Radar & Audio.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { createFloodedAsphalt, ARENA_HALF } from './asphalt.js';
import { createBrutalistArena } from './arena.js';
import { createCombatSimulation } from './physics.js';
import { createAsphaltAudio } from './audio.js';

// --- DOM Elements ---
const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const titleOverlay = document.getElementById('title-overlay');
const debriefOverlay = document.getElementById('debrief-overlay');
const btnPlay = document.getElementById('btn-play');
const btnRedeploy = document.getElementById('btn-redeploy');
const btnCam = document.getElementById('btn-cam');
const btnMute = document.getElementById('btn-mute');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');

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

// --- Renderer (Linear HDR -> Single ACESFilmic Pass in Merged Final ShaderPass) ---
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false
});
let currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// --- Scene & Camera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.18, 420);

// --- Core World & Simulation Modules ---
const asphalt = createFloodedAsphalt(renderer, scene);
const arena = createBrutalistArena(renderer, scene);
const audio = createAsphaltAudio();

// --- Post-Processing: HalfFloat EffectComposer ---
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

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.24, // calibrated selective HDR bloom strength (razor-sharp reflections & silhouette)
  0.28, // tight cinematic bloom halo without hazy glare bleed
  1.24  // strict HDR threshold: only crisp highlights, LEDs, sparks & fire bloom
);
composer.addPass(bloomPass);

// Custom Merged Final Pass: Rain-Spattered Lens Refraction + Impact Chromatic Shock +
// ACESFilmic Tone Mapping + Nocturnal Grit Vignette + Linear->sRGB Output
const FinalPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
    uRainLens: { value: 0.22 },
    uChroma: { value: 0.0014 },
    uSpeedWarp: { value: 0.0 },
    uDamagePulse: { value: 0.0 },
    uExposure: { value: 1.06 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAspect;
    uniform float uRainLens;
    uniform float uChroma;
    uniform float uSpeedWarp;
    uniform float uDamagePulse;
    uniform float uExposure;
    varying vec2 vUv;

    float pHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    // Procedural sliding raindrop beads & refractive trails on action-cam lens
    vec2 evalLensRain(vec2 uv, float t, float speedPush) {
      vec2 offset = vec2(0.0);
      vec2 aspectUv = vec2(uv.x * uAspect, uv.y);

      for (int layer = 0; layer < 2; layer++) {
        float scale = layer == 0 ? 7.5 : 13.5;
        vec2 st = aspectUv * vec2(scale, scale * 0.42);
        float colId = floor(st.x);
        float colRnd = pHash(vec2(colId, float(layer) * 19.7));
        // Drops slide downward & streak upward/outward with high speed
        st.y += t * (0.48 + colRnd * 0.55 + speedPush * 0.45) + colRnd * 14.0;
        vec2 cell = floor(st);
        vec2 f = fract(st) - 0.5;
        float rnd = pHash(cell + float(layer) * 43.1);

        // Wiggle trail X
        float wiggle = sin(st.y * 2.8 + rnd * 6.28) * 0.14;
        vec2 dropPos = vec2(wiggle, sin(t * 1.4 + rnd * 6.28) * 0.18);
        vec2 d = f - dropPos;
        d.y *= 1.65;
        float dist = length(d);
        float dropMask = smoothstep(0.26, 0.05, dist) * step(0.42, rnd);

        // Residual wet bead trail above drop
        float trailDist = abs(f.x - wiggle);
        float trailMask = smoothstep(0.08, 0.01, trailDist) * smoothstep(dropPos.y, dropPos.y + 0.45, f.y) * step(0.55, rnd) * 0.35;

        offset += d * (dropMask * 0.16 + trailMask * 0.05);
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
      float edgeMask = smoothstep(0.06, 0.52, r2);

      // Subtle action-cam radial speed warp + raindrop lens refraction
      vec2 warpUv = vUv - centered * (uSpeedWarp * 0.055 * r2);
      float lensEdge = mix(0.28, 1.0, edgeMask);
      vec2 rainOff = evalLensRain(warpUv, uTime, uSpeedWarp) * uRainLens * lensEdge;
      vec2 sampleUv = clamp(warpUv + rainOff, vec2(0.002), vec2(0.998));

      // Impact chromatic aberration shock + subtle edge optics dispersion
      float caAmt = uChroma * (0.45 + 1.85 * edgeMask) + length(rainOff) * 0.12;
      vec2 caDir = centered * caAmt;
      float r = texture2D(tDiffuse, clamp(sampleUv + caDir, vec2(0.001), vec2(0.999))).r;
      float g = texture2D(tDiffuse, sampleUv).g;
      float b = texture2D(tDiffuse, clamp(sampleUv - caDir, vec2(0.001), vec2(0.999))).b;
      vec3 hdr = vec3(r, g, b);

      // Subtle glossy highlight glint along lens water beads
      float beadGlint = clamp(length(rainOff) * 18.0, 0.0, 1.0) * uRainLens * 0.12;
      hdr += vec3(0.55, 0.65, 0.80) * beadGlint;

      // Single ACESFilmic tone mapping pass
      vec3 col = acesFilmic(hdr * uExposure);

      // Nocturnal brutalist contrast & subtle cool-shadow / warm-sodium split grade
      col = pow(col, vec3(1.03, 1.02, 1.0));
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * vec3(0.92, 0.98, 1.08), (1.0 - smoothstep(0.0, 0.32, luma)) * 0.25);

      // Industrial edge vignette + low-hull crimson danger pulse
      float vig = 1.0 - smoothstep(0.20, 0.92, r2 * 1.48) * 0.44;
      col *= vig;
      col = mix(col, vec3(0.75, 0.06, 0.04), clamp(uDamagePulse * edgeMask * 0.52, 0.0, 0.48));

      // Exact Linear -> sRGB encoding, followed by ultra-fine post-gamma film grit & dither
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      float grain = (pHash(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.011;
      col = clamp(col + grain, 0.0, 1.0);
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

const finalPass = new ShaderPass(FinalPostShader);
composer.addPass(finalPass);

// --- Visual FX / Camera Shake / Callout State ---
let camMode = 'chase'; // 'chase' | 'hood'
let hudHidden = false;
let camShake = 0;
let impactChroma = 0;
let damageFlash = 0;
let waveBannerTimer = 0;
let feedCounter = 0;

function pushCallout(label, points = 0) {
  if (!elFeed) return;
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.innerHTML = points > 0
    ? `<span class="feed-tag">${label}</span><span class="feed-pts">+${points}</span>`
    : `<span class="feed-tag">${label}</span>`;
  elFeed.prepend(item);
  feedCounter++;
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

// --- Initialize Combat Simulation with Event Bridge ---
const sim = createCombatSimulation(scene, arena, asphalt, {
  onEvent(type, data) {
    if (type === 'flak_fire') {
      audio.playFlak(data.barrel);
      camShake = Math.max(camShake, 0.045);
    } else if (type === 'crash') {
      audio.playCrash(data.intensity);
      if (data.isPlayer) {
        camShake = Math.max(camShake, data.intensity * 0.55);
        impactChroma = Math.max(impactChroma, data.intensity * 0.012);
      }
    } else if (type === 'pillar_shatter') {
      audio.playPillarShatter();
      camShake = Math.max(camShake, 0.85);
      impactChroma = Math.max(impactChroma, 0.018);
    } else if (type === 'barrier_shatter') {
      audio.playCrash(0.45);
      camShake = Math.max(camShake, 0.25);
    } else if (type === 'rival_wrecked') {
      audio.playWreckExplosion(data.type === 'juggernaut');
      camShake = Math.max(camShake, data.type === 'juggernaut' ? 1.25 : 0.78);
      impactChroma = Math.max(impactChroma, data.type === 'juggernaut' ? 0.025 : 0.016);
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

// --- Input Handling (Instant Zero-Friction Keyboard + Mouse Flak Firing) ---
const keys = Object.create(null);
let mouseFiring = false;

const DRIVE_TRIGGER_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyF'
]);

function launchCombat(keepRolling = true, trustedGesture = true) {
  if (trustedGesture) audio.init();
  titleOverlay.classList.add('hidden');
  debriefOverlay.classList.remove('visible');
  sim.startPlay(keepRolling);
}

function toggleCameraMode() {
  camMode = camMode === 'chase' ? 'hood' : 'chase';
  if (elCamLabel) elCamLabel.textContent = camMode === 'hood' ? 'HOOD CAM' : 'CHASE CAM';
  if (elCrosshair) elCrosshair.classList.toggle('visible', camMode === 'hood');
}

function setHudHidden(flag) {
  hudHidden = !!flag;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  btnShowHud.classList.toggle('visible', hudHidden);
}

window.addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'KeyC' || e.code === 'KeyH' || e.code === 'KeyR' || e.code === 'KeyM')) return;
  keys[e.code] = true;

  if (DRIVE_TRIGGER_CODES.has(e.code)) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (sim.getHudState().mode === 'attract') {
      launchCombat(true, e.isTrusted);
    }
  }

  if (e.code === 'KeyC') {
    toggleCameraMode();
  } else if (e.code === 'KeyH') {
    setHudHidden(!hudHidden);
  } else if (e.code === 'KeyM') {
    if (e.isTrusted) {
      const m = audio.toggleMute();
      if (btnMute) btnMute.textContent = m ? 'AUDIO OFF [M]' : 'AUDIO ON [M]';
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
});

// LMB directly fires dual hood flak autocannons (zero pointer-lock issues!)
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    if (e.isTrusted) audio.init();
    if (sim.getHudState().mode === 'attract') {
      launchCombat(true, e.isTrusted);
    }
    mouseFiring = true;
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseFiring = false;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

if (btnPlay) btnPlay.addEventListener('click', (e) => launchCombat(true, e.isTrusted));
if (btnRedeploy) btnRedeploy.addEventListener('click', (e) => launchCombat(false, e.isTrusted));
if (btnCam) btnCam.addEventListener('click', toggleCameraMode);
if (btnMute) {
  btnMute.addEventListener('click', () => {
    const m = audio.toggleMute();
    btnMute.textContent = m ? 'AUDIO OFF [M]' : 'AUDIO ON [M]';
  });
}
if (btnHideHud) btnHideHud.addEventListener('click', () => setHudHidden(true));
if (btnShowHud) btnShowHud.addEventListener('click', () => setHudHidden(false));

function readPlayerInput() {
  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  return {
    throttle: fwd,
    steer,
    handbrake: !!keys.Space,
    nitro: !!(keys.ShiftLeft || keys.ShiftRight),
    fire: !!(mouseFiring || keys.KeyF)
  };
}

// --- Camera Rig (Attract Sweep / Gritty Tight Chase Cam / Rain-Streaked Hood Cam) ---
const camSmoothPos = new THREE.Vector3(0, 2.5, 36);
const camSmoothLook = new THREE.Vector3(0, 1.0, 20);
const _desiredCamPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _localHoodPos = new THREE.Vector3();
const _localHoodLook = new THREE.Vector3();

function updateCamera(dt, elapsed) {
  const p = sim.player;
  const st = sim.getHudState();
  const fx = Math.sin(p.yaw);
  const fz = Math.cos(p.yaw);
  const lx = Math.cos(p.yaw);
  const lz = -Math.sin(p.yaw);

  camShake = Math.max(0, camShake - dt * 2.9);
  const shakeAmt = camShake * camShake * 0.55;
  const sx = (Math.random() - 0.5) * shakeAmt;
  const sy = (Math.random() - 0.5) * shakeAmt;
  const sz = (Math.random() - 0.5) * shakeAmt;

  if (st.mode === 'attract') {
    // Hero low-three-quarter tracking cam framing the armored interceptor & puddle mirror cleanly above the title card
    const sweep = 0.42 + Math.sin(elapsed * 0.34) * 0.34;
    const camAng = p.yaw + Math.PI + sweep;
    const dist = 7.4 + Math.cos(elapsed * 0.25) * 0.9;
    _desiredCamPos.set(
      p.x + Math.sin(camAng) * dist,
      1.92 + Math.sin(elapsed * 0.42) * 0.24,
      p.z + Math.cos(camAng) * dist
    );
    _desiredLook.set(p.x + fx * 3.8, 0.38, p.z + fz * 3.8);
    camSmoothPos.lerp(_desiredCamPos, Math.min(1, dt * 7.5));
    camSmoothLook.lerp(_desiredLook, Math.min(1, dt * 9.0));
    camera.position.set(camSmoothPos.x + sx, Math.max(0.65, camSmoothPos.y + sy), camSmoothPos.z + sz);
    camera.lookAt(camSmoothLook);
    camera.fov += (64 - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    return;
  }

  if (camMode === 'hood' && !p.wrecked) {
    // Rain-Streaked Hood/Bumper Cam: right above the sculpted wet hood between twin flak barrels!
    p.meshRig.root.updateMatrixWorld(true);
    _localHoodPos.set(0, 1.26, 0.28).applyMatrix4(p.meshRig.chassisRig.matrixWorld);
    _localHoodLook.set(0, 1.02, 22.0).applyMatrix4(p.meshRig.chassisRig.matrixWorld);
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

  const backDist = p.wrecked ? 9.5 : (6.35 + (p.nitroActive ? 0.65 : 0.0));
  const camHeight = p.wrecked ? 3.4 : 2.08;
  const driftSideOffset = Math.max(-1.35, Math.min(1.35, (p.vx * lx + p.vz * lz) * 0.065));

  _desiredCamPos.set(
    p.x - bx * backDist + lx * driftSideOffset,
    camHeight,
    p.z - bz * backDist + lz * driftSideOffset
  );
  _desiredLook.set(p.x + fx * 8.5, 1.05, p.z + fz * 8.5);

  camSmoothPos.lerp(_desiredCamPos, Math.min(1, dt * 9.5));
  camSmoothLook.lerp(_desiredLook, Math.min(1, dt * 13.0));
  camera.position.set(camSmoothPos.x + sx, Math.max(0.65, camSmoothPos.y + sy), camSmoothPos.z + sz);
  camera.lookAt(camSmoothLook);

  const targetFov = 62 + (p.nitroActive ? 15.5 : Math.min(9, p.speed * 0.25));
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6.5);
  camera.updateProjectionMatrix();
}

// --- Tactical Brutalist Mini-Radar (30Hz Lightweight 2D Canvas) ---
let radarTimer = 0;
function drawRadar() {
  if (!radarCtx || hudHidden) return;
  const w = radarCanvas.width;
  const h = radarCanvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = cx - 4;
  const scale = r / ARENA_HALF;

  radarCtx.clearRect(0, 0, w, h);

  // Dark translucent radar dial
  radarCtx.fillStyle = 'rgba(8, 11, 16, 0.72)';
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
  radarCtx.fill();

  // Concentric range rings
  radarCtx.strokeStyle = 'rgba(255, 166, 68, 0.16)';
  radarCtx.lineWidth = 1;
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  radarCtx.stroke();
  radarCtx.strokeStyle = 'rgba(255, 166, 68, 0.34)';
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
  radarCtx.stroke();

  // Project world points onto player heading frame so UP is always straight ahead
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

  // Intact destructible pillars (amber tactical squares!)
  radarCtx.fillStyle = 'rgba(240, 162, 54, 0.65)';
  for (const pil of sim.pillars) {
    if (!pil.intact) continue;
    const pt = projectToRadar(pil.x, pil.z);
    if ((pt.x - cx) ** 2 + (pt.y - cy) ** 2 < (r - 3) ** 2) {
      radarCtx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
  }

  // Glowing Overcharge Scrap Cores (bright gold pulses)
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

  // Active hostile rivals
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

  // Player chevron at center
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

  if (hudHidden) return;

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
  if (elHydroBadge) {
    elHydroBadge.classList.toggle('active', hydroAlert);
  }

  if (elBossWrap) {
    if (st.boss && st.mode === 'playing') {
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
  composer.setPixelRatio(currentDpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  finalPass.uniforms.uAspect.value = w / Math.max(1, h);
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

  // Dynamic DPR fallback if integrated GPU drops below 48 FPS
  fpsAccum += rawDt;
  fpsFrames++;
  if (fpsAccum >= 1.2) {
    const avgFps = fpsFrames / fpsAccum;
    fpsAccum = 0;
    fpsFrames = 0;
    if (avgFps < 47 && currentDpr > 1.05) {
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

  // 2. Update Camera, Sky, Rain Streaks, Lighting & Audio
  updateCamera(rawDt, simTime);
  _camPosScratch.copy(camera.position);

  arena.update(rawDt, simTime, st.wetness, _camPosScratch, sim.player.meshRig.root.position);
  asphalt.update(simTime, st.wetness, arena.getLightning());
  audio.update(rawDt, st);

  // 3. Render Half-Res Planar Mirror Reflections (Hide high-frequency rain streaks for clean mirror!)
  asphalt.renderReflection(camera, [arena.rainMesh]);

  // 4. Update Merged Final ShaderPass Optics (Rain-Spattered Lens + Impact Chromatic Shock)
  impactChroma = Math.max(0, impactChroma - rawDt * 0.036);
  damageFlash = Math.max(0, damageFlash - rawDt * 1.9);

  const lowHullDanger = st.mode === 'playing' && st.hp < st.maxHp * 0.34
    ? (0.45 + 0.35 * Math.sin(simTime * 7.5)) * (1.0 - st.hp / (st.maxHp * 0.34))
    : 0.0;

  const rainLensTarget = isHoodCam
    ? (0.62 + st.wetness * 0.45 + (st.puddle > 0.4 ? 0.35 : 0.0))
    : (0.14 + st.wetness * 0.16 + (st.puddle > 0.45 ? 0.14 : 0.0));

  finalPass.uniforms.uTime.value = simTime;
  finalPass.uniforms.uRainLens.value += (rainLensTarget - finalPass.uniforms.uRainLens.value) * Math.min(1, rawDt * 5.0);
  finalPass.uniforms.uChroma.value = 0.0012 + impactChroma + (st.nitroActive ? 0.0038 : 0.0);
  finalPass.uniforms.uSpeedWarp.value += ((st.nitroActive ? 1.0 : Math.max(0, (st.speedMph - 62) / 55)) - finalPass.uniforms.uSpeedWarp.value) * Math.min(1, rawDt * 6.0);
  finalPass.uniforms.uDamagePulse.value = Math.min(1.0, damageFlash + lowHullDanger);

  // 5. Render Main Scene + Selective HDR Bloom + Merged ACESFilmic Pass
  composer.render();

  // 6. Update Tactical HUD & 30Hz Mini-Radar
  updateHud(st, rawDt);
  radarTimer += rawDt;
  if (radarTimer >= 0.033) {
    radarTimer = 0;
    drawRadar();
  }
}

requestAnimationFrame(animate);
