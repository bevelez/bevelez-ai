// caldera-1200/lab-main.js
// MAGMA FRACTURE — Interactive Living-Crust Basalt Magma <-> Refractive Glacier Shader Lab
// Zero-Blender, pure Three.js 0.170.0 + GLSL Voronoi POM + 1200°C Blackbody Radiation

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VolcanicTerrainSystem } from './terrain.js';
import { VolcanicAudio } from './audio.js';
import { loadTextureQueued, getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';

const loader = createGracefulLoader({
  title: 'Magma Fracture',
  subtitle: 'Voronoi Basalt & Glacier Shader Lab',
  accent: '#ff7722',
  bg: '#0b0709',
  bgMid: '#201010',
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

const stage = document.getElementById('three-stage');
const hudRoot = document.getElementById('hud-root');
const toastEl = document.getElementById('hud-toast');
const fpsBadge = document.getElementById('fps-badge');
const btnAudio = document.getElementById('btn-audio');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');
const controlDock = document.getElementById('control-dock');
const btnDrawerToggle = document.getElementById('btn-drawer-toggle');
const btnEruptMobile = document.getElementById('btn-erupt-mobile');
const quickToolBtns = Array.from(document.querySelectorAll('[data-quick-tool]'));
const btnModeMagma = document.getElementById('btn-mode-magma');
const btnModeGlacier = document.getElementById('btn-mode-glacier');
const tempSlider = document.getElementById('temp-slider');
const tempVal = document.getElementById('temp-val');
const scaleSlider = document.getElementById('scale-slider');
const scaleVal = document.getElementById('scale-val');
const btnErupt = document.getElementById('btn-erupt');
const btnToolMelt = document.getElementById('btn-tool-melt');
const btnToolCryo = document.getElementById('btn-tool-cryo');
const btnToolOrbit = document.getElementById('btn-tool-orbit');

// Renderer & Scene
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.35, 760);
camera.position.set(14.5, 8.6, 17.6);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minPolarAngle = 0.22;
controls.minDistance = 8.5;
controls.maxDistance = 38.0;
controls.target.set(0, 0.65, 0);
controls.enablePan = false;
controls.update();

// Core Living Volcanic Terrain Engine (Lab mode)
const terrain = new VolcanicTerrainSystem(renderer, scene, camera, {
  isLab: true,
  fractureScale: 0.30,
  ambientHeat: 0.36,
});

// Add sculpted hexagonal basalt perimeter monoliths around the outer lava moat (1 merged draw call!)
// They catch the dusk sky top-light AND molten-orange PMREM underside glow for dramatic depth!
function buildHexBasaltPerimeter() {
  const parts = [];
  const hexShape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a);
    const y = Math.sin(a);
    if (i === 0) hexShape.moveTo(x, y);
    else hexShape.lineTo(x, y);
  }
  hexShape.closePath();

  const colCount = 26;
  for (let i = 0; i < colCount; i++) {
    const a = (i / colCount) * Math.PI * 2 + 0.14;
    const dist = 21.5 + ((i * 7) % 5) * 1.45;
    const radius = 1.15 + ((i * 13) % 7) * 0.22;
    const height = 2.6 + ((i * 17) % 11) * 0.65;

    const geo = new THREE.ExtrudeGeometry(hexShape, {
      depth: height,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.08,
      bevelThickness: 0.12,
    });
    geo.rotateX(-Math.PI * 0.5);
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4();
    const tiltX = (((i * 19) % 9) - 4) * 0.04;
    const tiltZ = (((i * 23) % 9) - 4) * 0.04;
    m.compose(
      new THREE.Vector3(Math.cos(a) * dist, -1.8, Math.sin(a) * dist),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, a, tiltZ)),
      new THREE.Vector3(radius, 1.0, radius)
    );
    g.applyMatrix4(m);
    const uvAttr = g.attributes.uv;
    if (uvAttr) {
      for (let u = 0; u < uvAttr.count; u++) {
        uvAttr.setXY(u, uvAttr.getX(u) * 0.35, uvAttr.getY(u) * 0.35);
      }
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    parts.push(g);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();

  const loadColTex = (url, isColor = false) => {
    return loadTextureQueued(url, {
      srgb: isColor,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 8,
    });
  };
  const colNormal = loadColTex('./assets/night-drive-v2/tex/desert_sandstone-n.webp', false);
  const colRough = loadColTex('./assets/night-drive-v2/tex/desert_sandstone-r.webp', false);

  const mat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    normalMap: colNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: colRough,
    metalness: 0.42,
    roughness: 0.74,
    envMapIntensity: 0.85,
  });
  const mesh = new THREE.Mesh(merged, mat);
  scene.add(mesh);
  return mat;
}
const perimeterMat = buildHexBasaltPerimeter();

// Procedural Audio (off until toggled or clicked)
const audio = new VolcanicAudio({ isLab: true });

// UI & Interaction State
let isGlacier = false;
let activeTool = 'melt'; // 'melt' | 'cryo' | 'orbit'
let isPainting = false;
let paintKind = 'melt'; // 'melt' | 'cryo'
let paintPointerId = null;
const activePointers = new Set();
let drawerOpen = false;
let hudHidden = false;
let toastTimer = null;
let camShake = 0;
let idleAngle = 0;
let userInteracted = false;

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
const hitPoint = new THREE.Vector3();
const lastPaintPt = new THREE.Vector3();
let hasLastPaint = false;

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 1750);
}

function setMode(glacier) {
  isGlacier = Boolean(glacier);
  terrain.setGlacierMode(isGlacier);
  btnModeMagma.classList.toggle('active', !isGlacier);
  btnModeGlacier.classList.toggle('active', isGlacier);
  document.documentElement.classList.toggle('glacier-theme', isGlacier);
  btnToolMelt.textContent = isGlacier ? 'Crack / Melt' : 'Melt / Fracture';
  btnToolCryo.textContent = isGlacier ? 'Hoarfrost Seal' : 'Cryo-Foam';
  btnErupt.textContent = isGlacier ? '✦ Glacial Fracture Pulse [Space]' : '▲ Eruption Pulse [Space]';
  updateTempReadout();
  showToast(isGlacier ? 'REFRACTIVE GLACIER MODE · ICE PARALLAX' : 'BASALT MAGMA MODE · 1200°C BLACKBODY');
}

function setTool(tool) {
  activeTool = tool;
  btnToolMelt.classList.toggle('active', tool === 'melt');
  btnToolCryo.classList.toggle('active', tool === 'cryo');
  btnToolOrbit.classList.toggle('active', tool === 'orbit');
  for (const q of quickToolBtns) {
    q.classList.toggle('active', q.dataset.quickTool === tool);
  }
  controls.enabled = tool === 'orbit';
  stage.style.cursor = tool === 'orbit' ? 'grab' : 'crosshair';
  if (tool === 'orbit') {
    terrain.terrainUniforms.uBrushMode.value = 0.0;
  }
}

function setDrawerOpen(open) {
  drawerOpen = !!open;
  controlDock?.classList.toggle('drawer-open', drawerOpen);
  if (btnDrawerToggle) {
    btnDrawerToggle.textContent = drawerOpen ? 'Controls ▾' : 'Controls ▴';
    btnDrawerToggle.setAttribute('aria-expanded', drawerOpen ? 'true' : 'false');
  }
}

function updateTempReadout() {
  const t = parseFloat(tempSlider.value);
  if (isGlacier) {
    const c = Math.round(-42 + t * 44);
    tempVal.textContent = `${c}°C · ${t > 0.65 ? 'SUB-MELT' : t > 0.3 ? 'DEEP BLUE' : 'HARD ICE'}`;
  } else {
    const c = Math.round(320 + t * 930);
    tempVal.textContent = `${c}°C · ${c > 1050 ? 'WHITE-HOT' : c > 750 ? 'MOLTEN' : 'CHARRED'}`;
  }
}

function updateScaleReadout() {
  const s = parseFloat(scaleSlider.value);
  const platesLabel = s < 0.22 ? 'MEGA SLABS' : s > 0.42 ? 'FINE COLUMNS' : 'TECTONIC';
  scaleVal.textContent = `${s.toFixed(2)}× · ${platesLabel}`;
}

// Raycast pointer onto the 3D basalt slab
function raycastSlab(clientX, clientY, outPt) {
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.ray.intersectPlane(hitPlane, outPt);
  if (!hit) return false;
  // Inside main interactive slab area?
  return Math.abs(outPt.x) <= 17.8 && Math.abs(outPt.z) <= 17.8;
}

function applyBrushAt(x, z, kind, dtScale = 1.0) {
  const radius = kind === 'cryo' ? 3.9 : 3.4;
  const y = terrain.sampleTerrain(x, z).height + 0.18;

  if (kind === 'cryo') {
    terrain.stampCryo(x, z, radius, 0.95 * dtScale);
    terrain.terrainUniforms.uCryoImpactPos.value.set(x, y, z);
    terrain.terrainUniforms.uCryoImpactStrength.value = 0.85;
    for (let i = 0; i < 3; i++) {
      terrain.spawnSpark(
        x + (Math.random() - 0.5) * 2.2,
        y + 0.2,
        z + (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 2.8,
        1.6 + Math.random() * 2.4,
        (Math.random() - 0.5) * 2.8,
        true
      );
    }
    if (Math.random() < 0.35) audio.playGlassQuench();
  } else {
    terrain.stampHeat(x, z, radius, 0.42 * dtScale, 0.18 * dtScale);
    for (let i = 0; i < 3; i++) {
      terrain.spawnSpark(
        x + (Math.random() - 0.5) * 2.0,
        y + 0.15,
        z + (Math.random() - 0.5) * 2.0,
        (Math.random() - 0.5) * 2.2,
        2.4 + Math.random() * 4.2,
        (Math.random() - 0.5) * 2.2,
        false
      );
    }
    if (Math.random() < 0.18) audio.playBasaltCrack(0.55);
  }
}

// Pointer Events: Drag directly on 3D slab to melt/crack, Shift/Right-click to Cryo-Foam quench, Alt/outside to orbit!
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('pointerdown', (e) => {
  userInteracted = true;
  activePointers.add(e.pointerId);

  // Two-finger pinch/orbit on mobile always yields smoothly to OrbitControls!
  if (activePointers.size >= 2) {
    isPainting = false;
    paintPointerId = null;
    hasLastPaint = false;
    controls.enabled = true;
    return;
  }

  if (activeTool === 'orbit' || e.altKey || e.button === 1) {
    controls.enabled = true;
    isPainting = false;
    return;
  }

  const onSlab = raycastSlab(e.clientX, e.clientY, hitPoint);
  if (!onSlab) {
    // Dragging sky/moat smoothly orbits!
    controls.enabled = true;
    isPainting = false;
    return;
  }

  controls.enabled = false;
  isPainting = true;
  paintPointerId = e.pointerId;
  paintKind = e.button === 2 || e.shiftKey || activeTool === 'cryo' ? 'cryo' : 'melt';
  hasLastPaint = true;
  lastPaintPt.copy(hitPoint);
  applyBrushAt(hitPoint.x, hitPoint.z, paintKind, 1.35);
  terrain.terrainUniforms.uBrushPos.value.copy(hitPoint);
  terrain.terrainUniforms.uBrushRadius.value = paintKind === 'cryo' ? 3.8 : 3.3;
  terrain.terrainUniforms.uBrushMode.value = paintKind === 'cryo' ? 2.0 : 1.0;
});

window.addEventListener('pointermove', (e) => {
  if (activeTool === 'orbit' && !isPainting) return;
  if (isPainting && e.pointerId !== paintPointerId) return;
  const onSlab = raycastSlab(e.clientX, e.clientY, hitPoint);
  if (onSlab) {
    const previewCryo = (isPainting ? paintKind === 'cryo' : e.shiftKey || activeTool === 'cryo');
    terrain.terrainUniforms.uBrushPos.value.copy(hitPoint);
    terrain.terrainUniforms.uBrushRadius.value = previewCryo ? 3.8 : 3.3;
    terrain.terrainUniforms.uBrushMode.value = previewCryo ? 2.0 : 1.0;
  } else if (!isPainting) {
    terrain.terrainUniforms.uBrushMode.value = 0.0;
  }

  if (isPainting && onSlab) {
    // Interpolate along fast mouse/touch strokes so lava fractures carve silky-smooth continuous fissures!
    const dist = hasLastPaint ? lastPaintPt.distanceTo(hitPoint) : 0;
    const steps = Math.max(1, Math.min(8, Math.ceil(dist / 0.85)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sx = hasLastPaint ? lastPaintPt.x + (hitPoint.x - lastPaintPt.x) * t : hitPoint.x;
      const sz = hasLastPaint ? lastPaintPt.z + (hitPoint.z - lastPaintPt.z) * t : hitPoint.z;
      applyBrushAt(sx, sz, paintKind, 0.85 / Math.sqrt(steps));
    }
    lastPaintPt.copy(hitPoint);
    hasLastPaint = true;
  }
});

function handlePointerEnd(e) {
  activePointers.delete(e.pointerId);
  if (isPainting && e.pointerId === paintPointerId) {
    isPainting = false;
    paintPointerId = null;
    hasLastPaint = false;
    controls.enabled = activeTool === 'orbit';
  }
  if (activePointers.size === 0 && !isPainting) {
    controls.enabled = activeTool === 'orbit';
  }
}
window.addEventListener('pointerup', handlePointerEnd);
window.addEventListener('pointercancel', handlePointerEnd);

// Always allow smooth mouse-wheel zoom regardless of brush tool!
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    userInteracted = true;
    const prev = controls.enabled;
    controls.enabled = true;
    // Let OrbitControls process zoom, then restore drag lock next frame if painting tool active
    requestAnimationFrame(() => {
      if (!isPainting) controls.enabled = prev;
    });
  },
  { passive: true }
);

// Wire HUD Controls
btnModeMagma.addEventListener('click', () => setMode(false));
btnModeGlacier.addEventListener('click', () => setMode(true));

tempSlider.addEventListener('input', () => {
  terrain.setAmbientHeat(parseFloat(tempSlider.value));
  updateTempReadout();
});

scaleSlider.addEventListener('input', () => {
  terrain.setFractureScale(parseFloat(scaleSlider.value));
  updateScaleReadout();
});

btnToolMelt.addEventListener('click', () => setTool('melt'));
btnToolCryo.addEventListener('click', () => setTool('cryo'));
btnToolOrbit.addEventListener('click', () => setTool('orbit'));
for (const q of quickToolBtns) {
  q.addEventListener('click', () => setTool(q.dataset.quickTool));
}
btnDrawerToggle?.addEventListener('click', () => setDrawerOpen(!drawerOpen));

function doEruptionPulse() {
  terrain.triggerEruptionPulse(0, 0);
  camShake = 0.45;
  audio.playEruptionPulse();
  showToast(isGlacier ? 'GLACIAL SEISMIC FRACTURE WAVE' : '1200°C MAGMA ERUPTION PULSE');
}
btnErupt.addEventListener('click', doEruptionPulse);
btnEruptMobile?.addEventListener('click', doEruptionPulse);

btnAudio.addEventListener('click', () => {
  const on = audio.toggle();
  btnAudio.textContent = on ? 'SOUND ON' : 'SOUND OFF';
  btnAudio.classList.toggle('active', on);
  showToast(on ? 'VOLCANIC AUDIO ACTIVE' : 'AUDIO MUTED');
});

function toggleHud() {
  hudHidden = !hudHidden;
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  btnShowHud?.classList.toggle('visible', hudHidden);
  showToast(hudHidden ? 'HUD HIDDEN · TAP SHOW HUD TO RESTORE' : 'HUD RESTORED');
}
btnHideHud.addEventListener('click', toggleHud);
btnShowHud?.addEventListener('click', toggleHud);

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === 'h') {
    toggleHud();
  } else if (k === ' ') {
    e.preventDefault();
    doEruptionPulse();
  } else if (k === 'g') {
    setMode(!isGlacier);
  } else if (k === '1') {
    setTool('melt');
  } else if (k === '2') {
    setTool('cryo');
  } else if (k === '3') {
    setTool('orbit');
  } else if (k === 'm') {
    const on = audio.toggle();
    btnAudio.textContent = on ? 'SOUND ON' : 'SOUND OFF';
    btnAudio.classList.toggle('active', on);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  terrain.resize(window.innerWidth, window.innerHeight);
});

// Initialize UI state
setTool('melt');
updateTempReadout();
updateScaleReadout();

// Main 60fps Loop
let lastTime = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;

  // Subtle living cinema drift before the user orbits manually (shows off 10-step POM parallax + dusk sky!)
  if (!userInteracted) {
    idleAngle += dt * 0.12;
    camera.position.x = Math.sin(0.68 + Math.sin(idleAngle) * 0.16) * 22.4;
    camera.position.z = Math.cos(0.68 + Math.sin(idleAngle) * 0.16) * 22.4;
    camera.position.y = 8.6 + Math.sin(idleAngle * 0.7) * 0.55;
    camera.lookAt(0, 0.65, 0);
  } else {
    controls.update();
  }

  // Smooth decay of cryo flash highlight & eruption micro-shake
  terrain.terrainUniforms.uCryoImpactStrength.value = Math.max(
    0,
    terrain.terrainUniforms.uCryoImpactStrength.value - dt * 2.8
  );

  if (camShake > 0.002) {
    camera.position.x += (Math.random() - 0.5) * camShake * 0.25;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.22;
    camShake = Math.max(0, camShake - dt * 1.4);
  }

  // Tint perimeter basalt monoliths dark obsidian charcoal in Magma Mode -> frost-obsidian in Glacier Mode
  perimeterMat.color.setRGB(
    0.034 + terrain.glacierMode * 0.16,
    0.038 + terrain.glacierMode * 0.34,
    0.048 + terrain.glacierMode * 0.48
  );
  perimeterMat.roughness = 0.78 - terrain.glacierMode * 0.42;

  terrain.postPass.uniforms.uCryoTint.value = isPainting && paintKind === 'cryo' ? 0.65 : 0.0;
  terrain.update(dt, controls.target);
  audio.updateLabAudio(terrain.glacierMode, isPainting, paintKind === 'cryo', terrain.ambientHeat);
  terrain.render();

  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.45) {
    const fps = Math.round(fpsFrames / fpsAccum);
    const displayTemp = isGlacier
      ? `${Math.round(-42 + terrain.ambientHeat * 44)}°C ICE`
      : `${Math.round(450 + terrain.ambientHeat * 750 + terrain.eruptionPulse * 120)}°C`;
    fpsBadge.textContent = `${fps} FPS · ${displayTemp}`;
    fpsAccum = 0;
    fpsFrames = 0;
  }
}

// Lightweight read-only QA inspection handle
window.__MAGMA_LAB__ = {
  getState: () => ({
    activeTool,
    isGlacier,
    isPainting,
    drawerOpen,
    hudHidden,
    ambientHeat: +terrain.ambientHeat.toFixed(3),
    fractureScale: +terrain.fractureScale.toFixed(3),
    eruptionPulse: +terrain.eruptionPulse.toFixed(3),
    camPos: { x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3) },
  }),
};

requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
