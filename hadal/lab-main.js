import * as THREE from 'three';
import {
  createSDFCavern,
  createMarineSnow,
  createAbyssalComposer,
  createAbyssalPMREM,
  getLabPathCenter,
  mapSDF,
  calcSDFNormal,
  raycastSDF,
  DEFAULT_SDF_PARAMS,
} from './sdf-cavern.js';
import { createFloodlightCones, createBreadcrumbBuoys } from './cockpit.js';
import { createHadalAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';

const loader = createGracefulLoader({
  title: 'Gyroid Abyss',
  subtitle: 'Zero-Polygon SDF Megacavern · Sonar Lab',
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
// GYROID ABYSS — Neon 4 Pure-Shader Infinite SDF Cavern & Sonar Showcase
// ============================================================================

const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const btnShowHud = document.getElementById('btn-show-hud');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnSonar = document.getElementById('btn-sonar');
const btnSonarMobile = document.getElementById('btn-sonar-mobile');
const btnDrawerToggle = document.getElementById('btn-drawer-toggle');
const controlsDock = document.getElementById('controls-dock');
const btnDrift = document.getElementById('btn-drift');
const btnMute = document.getElementById('btn-mute');

const warpSlider = document.getElementById('warp-slider');
const warpVal = document.getElementById('warp-val');
const floodSlider = document.getElementById('flood-slider');
const floodVal = document.getElementById('flood-val');
const moodButtons = Array.from(document.querySelectorAll('.mood-btn'));

const statFps = document.getElementById('stat-fps');
const statWaves = document.getElementById('stat-waves');

// Renderer with strict DPR cap <= 1.4 and NoToneMapping (single ACES pass in composer)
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
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 420);
scene.add(camera);

const envRT = createAbyssalPMREM(renderer, 0x0f5f76);
scene.environment = envRT.texture;

// Initialize Hybrid gl_FragDepth SDF Megacavern in infinite Lab Mode
const cavern = createSDFCavern(scene, { labMode: true, preset: 'sunlit' });
const snow = createMarineSnow(scene, cavern.uniforms, 6000);
const floodCones = createFloodlightCones(camera, {
  spread: 0.92,
  yOffset: -0.42,
  zOffset: -0.25,
  length: 38.0,
  tipRadius: 5.0,
});

// Ambient floating golden marker buoys anchored along the infinite spline so
// visitors immediately witness exact gl_FragDepth rock occlusion!
const labBuoys = createBreadcrumbBuoys(scene, 10);
const buoyZSlots = [];
for (let i = 0; i < 10; i++) {
  const z = -12 - i * 16.5;
  const c = getLabPathCenter(z, new THREE.Vector3());
  c.x += Math.sin(i * 2.1) * 3.8;
  c.y += Math.cos(i * 1.7) * 2.4;
  labBuoys.drop(c);
  buoyZSlots.push(z);
}

const post = createAbyssalComposer(renderer, scene, camera, {
  bloomStrength: 0.22,
  bloomRadius: 0.34,
  bloomThreshold: 1.15,
  glassDistort: 0.042,
  condensation: 0.24,
});

const audio = createHadalAudio();

// Interactive state
let autoDrift = true;
let floodIntensity = 1.15;
let gyroidMorph = 0.5; // 0..1 drives both warp (0.35 -> 1.55) and organic scale (0.052 -> 0.088)
let travelZ = 0.0;
let hudHidden = false;
let sonarRipple = 0.0;
let autoPulseTimer = 0.55; // First dramatic demo sonar wave fires 0.55s after boot!
let userInteractedAt = -999;

// Smooth pointer-aimed floodlight & drag-look offsets
const pointerNdc = new THREE.Vector2(0, 0);
const smoothAim = new THREE.Vector2(0, 0);
let dragLookYaw = 0;
let dragLookPitch = 0;
let targetLookYaw = 0;
let targetLookPitch = 0;
let isDragging = false;
let dragPointerId = null;
let dragMoved = 0;
let lastPointerX = 0;
let lastPointerY = 0;

// Manual WASD + Mobile Touch navigation drift offset
const keys = new Set();
const touchNav = { forward: false, back: false, left: false, right: false };
const manualOffset = new THREE.Vector3();
let drawerOpen = false;

function applyGyroidMorph(t) {
  gyroidMorph = THREE.MathUtils.clamp(t, 0, 1);
  const scale = THREE.MathUtils.lerp(0.052, 0.088, gyroidMorph);
  const warp = THREE.MathUtils.lerp(0.32, 1.55, gyroidMorph);
  cavern.setGyroidParams(scale, warp);
  if (warpVal) warpVal.textContent = `${Math.round(gyroidMorph * 100)}%`;
}
applyGyroidMorph(0.45);

// Reusable scratch vectors (zero per-frame heap allocations)
const camPos = new THREE.Vector3();
const lookPos = new THREE.Vector3();
const lookDir = new THREE.Vector3();
const lightPosL = new THREE.Vector3();
const lightPosR = new THREE.Vector3();
const lightDirWorld = new THREE.Vector3();
const localAimDir = new THREE.Vector3();
const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpNorm = new THREE.Vector3();
const rayDir = new THREE.Vector3();
const pingOrigin = new THREE.Vector3();
const lookMat = new THREE.Matrix4();
const baseQuat = new THREE.Quaternion();
const offsetEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const offsetQuat = new THREE.Quaternion();
const worldUp = new THREE.Vector3(0, 1, 0);

function fireSonarPulse(originOverride = null, playSound = true) {
  if (originOverride) {
    pingOrigin.copy(originOverride);
  } else {
    camera.getWorldDirection(tmpForward);
    pingOrigin.copy(camera.position).addScaledVector(tmpForward, 1.8);
  }

  cavern.triggerSonar(pingOrigin, 1.08);
  sonarRipple = 1.0;

  if (playSound) {
    camera.getWorldDirection(tmpForward);
    const wallDist = raycastSDF(camera.position, tmpForward, 120.0, cavern.params);
    audio.playSonarPing(wallDist, 0.92);
  }
}

function fireSonarAtPointer(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

  rayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
  const hitDist = raycastSDF(camera.position, rayDir, 85.0, cavern.params);

  if (hitDist < 80.0) {
    pingOrigin.copy(camera.position).addScaledVector(rayDir, Math.max(2.0, hitDist - 0.35));
  } else {
    pingOrigin.copy(camera.position).addScaledVector(rayDir, 6.0);
  }

  fireSonarPulse(pingOrigin, true);
}

// ----------------------------------------------------------------------------
// UI & Pointer Controls
// ----------------------------------------------------------------------------

function toggleHud(force) {
  hudHidden = typeof force === 'boolean' ? force : !hudHidden;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  btnShowHud.classList.toggle('visible', hudHidden);
}

btnHideHud?.addEventListener('click', () => toggleHud(true));
btnShowHud?.addEventListener('click', () => toggleHud(false));

btnSonar?.addEventListener('click', () => {
  audio.unlock();
  userInteractedAt = performance.now() * 0.001;
  fireSonarPulse(null, true);
});

btnSonarMobile?.addEventListener('click', () => {
  audio.unlock();
  userInteractedAt = performance.now() * 0.001;
  fireSonarPulse(null, true);
});

function setDrawerOpen(open) {
  drawerOpen = !!open;
  controlsDock?.classList.toggle('drawer-open', drawerOpen);
  if (btnDrawerToggle) {
    btnDrawerToggle.textContent = drawerOpen ? 'Controls ▾' : 'Controls ▴';
    btnDrawerToggle.setAttribute('aria-expanded', drawerOpen ? 'true' : 'false');
  }
}

btnDrawerToggle?.addEventListener('click', () => setDrawerOpen(!drawerOpen));

// Multi-touch Pointer Events for mobile cavern navigation buttons
document.querySelectorAll('[data-lab-nav]').forEach((btn) => {
  const dir = btn.getAttribute('data-lab-nav');
  const activeIds = new Set();
  const release = (e) => {
    if (e && e.pointerId !== undefined) activeIds.delete(e.pointerId);
    else activeIds.clear();
    if (activeIds.size === 0) {
      touchNav[dir] = false;
      btn.classList.remove('pressed');
    }
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    activeIds.add(e.pointerId);
    touchNav[dir] = true;
    btn.classList.add('pressed');
    try { btn.setPointerCapture(e.pointerId); } catch {}
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
});

window.addEventListener('blur', () => {
  keys.clear();
  for (const k of Object.keys(touchNav)) touchNav[k] = false;
  document.querySelectorAll('[data-lab-nav].pressed').forEach((b) => b.classList.remove('pressed'));
  isDragging = false;
  dragPointerId = null;
});

btnDrift?.addEventListener('click', () => {
  autoDrift = !autoDrift;
  btnDrift.textContent = autoDrift ? 'Drift: Auto' : 'Drift: Paused';
  btnDrift.classList.toggle('active-pill', autoDrift);
});

btnMute?.addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  btnMute.textContent = audio.isMuted() ? 'Audio: Off' : 'Audio: On';
});

warpSlider?.addEventListener('input', (e) => {
  applyGyroidMorph(parseFloat(e.target.value));
});

floodSlider?.addEventListener('input', (e) => {
  floodIntensity = parseFloat(e.target.value);
  if (floodVal) floodVal.textContent = `${Math.round(floodIntensity * 100)}%`;
});

for (const btn of moodButtons) {
  btn.addEventListener('click', () => {
    const key = btn.dataset.mood;
    cavern.setPreset(key, false);
    moodButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (dragPointerId !== null) return;
  dragPointerId = e.pointerId;
  isDragging = true;
  dragMoved = 0;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!isDragging || e.pointerId === dragPointerId) {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    pointerNdc.set(nx, ny);
  }

  if (isDragging && e.pointerId === dragPointerId) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    dragMoved += Math.hypot(dx, dy);
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    targetLookYaw = THREE.MathUtils.clamp(targetLookYaw - dx * 0.0044, -1.25, 1.25);
    targetLookPitch = THREE.MathUtils.clamp(targetLookPitch - dy * 0.0036, -0.82, 0.82);
  }
});

window.addEventListener('pointerup', (e) => {
  if (!isDragging || e.pointerId !== dragPointerId) return;
  isDragging = false;
  dragPointerId = null;
  // Clean click (not drag-orbit) fires an expanding sonar contour wave from the clicked rock!
  if (dragMoved < 9 && e.target === renderer.domElement) {
    userInteractedAt = performance.now() * 0.001;
    fireSonarAtPointer(e.clientX, e.clientY);
  }
});

window.addEventListener('pointercancel', (e) => {
  if (e.pointerId === dragPointerId) {
    isDragging = false;
    dragPointerId = null;
  }
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const code = e.code;
  keys.add(code);

  if (code === 'Space') {
    e.preventDefault();
    audio.unlock();
    userInteractedAt = performance.now() * 0.001;
    fireSonarPulse(null, true);
  } else if (code === 'KeyH') {
    toggleHud();
  } else if (code === 'KeyM') {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    if (btnMute) btnMute.textContent = audio.isMuted() ? 'Audio: Off' : 'Audio: On';
  } else if (code === 'Digit1') {
    moodButtons[0]?.click();
  } else if (code === 'Digit2') {
    moodButtons[1]?.click();
  } else if (code === 'Digit3') {
    moodButtons[2]?.click();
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
});

// ----------------------------------------------------------------------------
// Main 60fps Infinite SDF Drift & Interactive Floodlight Loop
// ----------------------------------------------------------------------------

let lastTime = performance.now();
let elapsed = 0;
let fpsFrames = 0;
let fpsAccum = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
  lastTime = now;
  elapsed += dt;

  // Periodic automatic demo sonar contour wave (first wave at 0.55s, then every 6.8s if idle)
  autoPulseTimer -= dt;
  if (autoPulseTimer <= 0) {
    const idleTime = now * 0.001 - userInteractedAt;
    if (idleTime > 5.2) {
      fireSonarPulse(null, false);
    }
    autoPulseTimer = 6.8;
  }

  // Advance infinite autopilot spline cruise along -Z (or allow manual WASD + touch nav override)
  const forwardSpeed = autoDrift ? 6.8 : 0.0;
  let manualForward = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp') || touchNav.forward) manualForward += 11.5;
  if (keys.has('KeyS') || keys.has('ArrowDown') || touchNav.back) manualForward -= 9.0;
  travelZ -= (forwardSpeed + manualForward) * dt;

  const strafeInput =
    (keys.has('KeyD') || keys.has('ArrowRight') || touchNav.right ? 1 : 0) -
    (keys.has('KeyA') || keys.has('ArrowLeft') || touchNav.left ? 1 : 0);
  const vertInput = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
  manualOffset.x = THREE.MathUtils.clamp(manualOffset.x + strafeInput * dt * 8.0, -4.5, 4.5);
  manualOffset.y = THREE.MathUtils.clamp(manualOffset.y + vertInput * dt * 7.0, -3.8, 3.8);
  if (strafeInput === 0) manualOffset.x *= Math.exp(-dt * 1.4);
  if (vertInput === 0) manualOffset.y *= Math.exp(-dt * 1.4);

  // Position camera safely inside the carved sinuous organic SDF channel
  getLabPathCenter(travelZ, camPos);
  camPos.x += manualOffset.x + Math.sin(elapsed * 0.42) * 1.15;
  camPos.y += manualOffset.y + Math.cos(elapsed * 0.35) * 0.85;

  // Safety analytic SDF pushout so extreme morph sliders never clip camera into rock
  const dCam = mapSDF(camPos.x, camPos.y, camPos.z, cavern.params);
  if (dCam < 1.8) {
    calcSDFNormal(camPos.x, camPos.y, camPos.z, tmpNorm, cavern.params);
    camPos.addScaledVector(tmpNorm, 1.8 - dCam);
  }

  getLabPathCenter(travelZ - 14.0, lookPos);
  lookPos.y += Math.sin(elapsed * 0.28) * 1.2;

  camera.position.copy(camPos);
  lookMat.lookAt(camPos, lookPos, worldUp);
  baseQuat.setFromRotationMatrix(lookMat);

  // Gently recenter drag-look when not dragging
  if (!isDragging) {
    targetLookYaw *= Math.exp(-dt * 0.35);
    targetLookPitch *= Math.exp(-dt * 0.35);
  }
  const lookBlend = 1.0 - Math.exp(-dt * 7.5);
  dragLookYaw += (targetLookYaw - dragLookYaw) * lookBlend;
  dragLookPitch += (targetLookPitch - dragLookPitch) * lookBlend;

  // Gentle banking roll following the winding gyroid canyon curvature
  const bankRoll = (camPos.x - lookPos.x) * 0.018;
  offsetEuler.set(dragLookPitch, dragLookYaw, bankRoll, 'YXZ');
  offsetQuat.setFromEuler(offsetEuler);
  camera.quaternion.copy(baseQuat).multiply(offsetQuat);
  camera.updateMatrixWorld();

  // Recycle golden breadcrumb buoys seamlessly ahead along the infinite drift path
  let minZ = Infinity;
  for (let i = 0; i < buoyZSlots.length; i++) {
    if (buoyZSlots[i] < minZ) minZ = buoyZSlots[i];
  }
  for (let i = 0; i < buoyZSlots.length; i++) {
    if (buoyZSlots[i] > travelZ + 12.0) {
      const nextZ = minZ - 16.5;
      minZ = nextZ;
      buoyZSlots[i] = nextZ;
      const c = getLabPathCenter(nextZ, new THREE.Vector3());
      c.x += Math.sin(nextZ * 0.17) * 3.6;
      c.y += Math.cos(nextZ * 0.13) * 2.2;
      labBuoys.drop(c);
    }
  }
  labBuoys.update(elapsed);

  // Smooth mouse-aimed twin volumetric floodlights!
  const aimBlend = 1.0 - Math.exp(-dt * 9.0);
  smoothAim.lerp(pointerNdc, aimBlend);
  localAimDir.set(smoothAim.x * 0.42, smoothAim.y * 0.30, -1.0).normalize();

  floodCones.setLocalAim(localAimDir);
  floodCones.setIntensity(floodIntensity);
  floodCones.update(elapsed);

  // Compute world-space twin bow floodlight emitter positions & aimed direction
  tmpRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
  tmpUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
  camera.getWorldDirection(tmpForward);

  lightPosL.copy(camera.position).addScaledVector(tmpRight, -0.92).addScaledVector(tmpUp, -0.42).addScaledVector(tmpForward, 0.25);
  lightPosR.copy(camera.position).addScaledVector(tmpRight, 0.92).addScaledVector(tmpUp, -0.42).addScaledVector(tmpForward, 0.25);
  lightDirWorld.copy(localAimDir).applyQuaternion(camera.quaternion).normalize();

  // Update SDF cavern, 6,000 marine snow particles, audio, and post-FX
  cavern.update(dt, elapsed, camera, lightPosL, lightPosR, lightDirWorld, floodIntensity);
  snow.update(camera);

  sonarRipple = Math.max(0, sonarRipple - dt * 1.25);
  post.opticsPass.uniforms.uTime.value = elapsed;
  post.opticsPass.uniforms.uSonarRipple.value = sonarRipple;

  audio.update(dt, elapsed, {
    speedNorm: autoDrift ? 0.28 : 0.08,
    depth: 220,
    threatLevel: 0,
  });

  post.composer.render();

  // Telemetry FPS & active wave counter (updated at 2Hz)
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsFrames / fpsAccum);
    if (statFps) statFps.textContent = `${fps} FPS`;
    if (statWaves) {
      const wCount = cavern.getActiveWaveCount();
      statWaves.textContent = wCount > 0 ? `${wCount} SONAR WAVE${wCount > 1 ? 'S' : ''}` : '52 RAY STEPS';
    }
    fpsFrames = 0;
    fpsAccum = 0;
  }
}

// Lightweight read-only QA inspection handle
window.__GYROID_LAB__ = {
  getState: () => ({
    travelZ: +travelZ.toFixed(3),
    manualOffset: { x: +manualOffset.x.toFixed(3), y: +manualOffset.y.toFixed(3) },
    targetLookYaw: +targetLookYaw.toFixed(4),
    targetLookPitch: +targetLookPitch.toFixed(4),
    dragLookYaw: +dragLookYaw.toFixed(4),
    autoDrift,
    activeWaves: cavern.getActiveWaveCount(),
    drawerOpen,
    hudHidden,
  }),
};

requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
