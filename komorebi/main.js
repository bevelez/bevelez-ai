// KOMOREBI v2 — Afterlight WebGL2 + Blender 4.5 + 5-Bounce C++ GI v2 Master Orchestrator
// Kyoto Onsen Bathhouse Pavilion & Rain-Cleared Autumn Shinto Courtyard

import * as THREE from 'three';
import { applyRoundEdgeMargins } from '../engine/afterlight/round-edge.js';
import { createAfterlightPost } from '../engine/afterlight/afterlight-post.js';
import { createUniversalCameraUI } from '../engine/afterlight/universal-camera.js';
import { fetchJSONQueued } from '../engine/afterlight/net-queue.js';
import { loadGIBakeV2 } from '../tools/gi-baker/gi_loader_v2.js';

import { LAYOUT, VIEWPOINTS } from './config.js';
import { buildKomorebiArchitecture } from './architecture.js';
import { createKomorebiMaterials } from './materials.js';
import { buildKomorebiProps } from './props.js';
import { createKomorebiWater } from './water.js';
import { createKomorebiAtmosphere } from './atmosphere.js';
import { createKomorebiAudio } from './audio.js';

const container = document.getElementById('canvas-container');
const loadingPill = document.getElementById('loading-pill');
const loadingStatus = document.getElementById('loading-status');

const isMobile = typeof window !== 'undefined' && (
  window.matchMedia?.('(pointer: coarse)')?.matches ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
);
const defaultSharpness = isMobile ? 0.45 : 0.72;

const renderer = new THREE.WebGLRenderer({
  antialias: false, // MSAA handled inside RGBA16F HDR target in afterlight-post.js on desktop
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2.0));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping; // Handled in ACES Filmic HDR post pipeline
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.18, 200);

// Initialize camera cleanly at Viewpoint 0 (Onsen Hall)
camera.position.set(...VIEWPOINTS[0].position);
camera.lookAt(...VIEWPOINTS[0].lookAt);

// Unified live streaming progress tracker
let giDone = 0, giTotal = 6;
let glbDone = 0, glbTotal = 11;
let texDone = 0, texTotal = 0;
let manifestDone = 0;
function updateLoadingStatus() {
  if (!loadingStatus) return;
  const done = giDone + glbDone + texDone + manifestDone;
  const total = giTotal + glbTotal + texTotal + 1;
  loadingStatus.textContent = `Loading assets ${Math.min(done, total)}/${total}…`;
}

// 1. Build Materials, Architecture (+ analytic roundEdge bevels!), Water, Atmosphere & Audio
const materials = createKomorebiMaterials(renderer, {
  onTexProgress: (d, t) => {
    texDone = d;
    texTotal = t;
    updateLoadingStatus();
  },
});
texTotal = materials.texCount;
updateLoadingStatus();
const archData = buildKomorebiArchitecture();

function plainMeshToThree(m) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
  if (m.uv2s) {
    // Exact attribute name 'uv2' expected by engine/afterlight/afterlight-material.js!
    geo.setAttribute('uv2', new THREE.BufferAttribute(m.uv2s, 2));
  }
  if (m.indices) {
    geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
  }
  // Attach analytic beveled-edge margins (aMargins) for realistic specular edge highlights!
  applyRoundEdgeMargins(geo);
  geo.computeBoundingSphere();

  const mat = materials.arch[m.materialKey];
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = m.name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const archGroup = new THREE.Group();
archGroup.name = 'KomorebiArchitecture';
for (const m of archData.lightmapMeshes) {
  archGroup.add(plainMeshToThree(m));
}
const volumeArchMeshes = [];
for (const m of archData.volumeStaticMeshes) {
  const mesh = plainMeshToThree(m);
  archGroup.add(mesh);
  volumeArchMeshes.push(mesh);
}
scene.add(archGroup);

const water = createKomorebiWater(renderer, scene, materials, { isMobile });
const atmosphere = createKomorebiAtmosphere(renderer, scene, materials, archData, { isMobile });
const audio = createKomorebiAudio();
audio.setMuted(true);

// 2. HalfFloat (RGBA16F) HDR Post-Processing Pipeline (ACES Filmic, Anti-Flicker Exposure, Clamped Unsharp)
const post = createAfterlightPost(renderer, scene, camera, {
  isMobile,
  exposureEV: 0.12,
  autoExposure: false,
  bloomStrength: 0.16,
  bloomThreshold: 1.25,
  bloomKnee: 0.45,
  lensDirtStrength: 0.18,
  splitToneStrength: 0.30,
  sharpness: defaultSharpness,
  grainStrength: isMobile ? 0.010 : 0.014,
  vignetteStrength: 0.30,
  focusDist: VIEWPOINTS[0].focusDist,
  aperture: 2.8,
  focalLengthMm: 35,
  msaaSamples: isMobile ? 0 : 4,
});

// Runtime state shared with Universal Camera UI
let giIntensity = 1.0;
let splitX = 0.0;
let propsSystem = null;
let isReady = false;
let stepDistAccum = 0;
const prevCamPos = camera.position.clone();
const drawBufSize = new THREE.Vector2();

function classifySurface(x, z) {
  if (z <= 2.2 && x >= 4.35) return 'wood';
  const fy = archData.sampleFloorY(x, z);
  if (fy < 0.0) return 'water';
  if (z > 2.2 && (Math.abs(x) > 3.2 && (z < 5.4 || z > 10.6))) return 'gravel';
  return 'stone';
}

function constrainPlayerPosition(pos) {
  // Push smoothly out of solid perimeter walls
  for (let i = 0; i < archData.colliders.length; i++) {
    const [minX, maxX, minZ, maxZ] = archData.colliders[i];
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const dxL = pos.x - minX;
      const dxR = maxX - pos.x;
      const dzF = pos.z - minZ;
      const dzB = maxZ - pos.z;
      const m = Math.min(dxL, dxR, dzF, dzB);
      if (m === dxL) pos.x = minX;
      else if (m === dxR) pos.x = maxX;
      else if (m === dzF) pos.z = minZ;
      else pos.z = maxZ;
    }
  }

  // Smooth eye height above bath deck / tatami engawa / stepping stones / shrine terrace
  const fy = archData.sampleFloorY(pos.x, pos.z);
  const eyeTarget = Math.max(0.0, fy) + 1.48;
  pos.y += (eyeTarget - pos.y) * 0.22;

  // Footsteps + water wading ripples
  const moved = Math.hypot(pos.x - prevCamPos.x, pos.z - prevCamPos.z);
  if (moved > 0.001 && moved < 2.0) {
    stepDistAccum += moved;
    if (stepDistAccum >= 0.72) {
      stepDistAccum = 0;
      const surf = classifySurface(pos.x, pos.z);
      audio.playFootstep(surf, 0.85);
      if (surf === 'water') {
        water.addRipple(pos.x, pos.z, 0.72);
      }
    }
  }
  prevCamPos.copy(pos);
}

const hideForReflection = [
  atmosphere.steamMesh,
  atmosphere.dustMotes,
  atmosphere.driftInst,
];

// 3. Zero-Chrome Full-Bleed Universal Camera UI (Entry bar + Explore + P 35mm Camera + Esc Drawer)
const ui = createUniversalCameraUI({
  title: 'KOMOREBI',
  subtitle: 'Kyoto Onsen & Autumn Courtyard',
  canvas: renderer.domElement,
  renderer,
  scene,
  camera,
  post,
  viewpoints: VIEWPOINTS,
  exploreFov: 48,
  moveSpeed: 3.8,
  bounds: LAYOUT.bounds,
  exposureEV: post.params.exposureEV,
  sharpness: post.params.sharpness,
  giEnabled: true,
  splitX: 0.0,
  lightShafts: true,
  reflections: true,
  audioEnabled: false,
  archiveHref: './index.html',
  constrainPosition: constrainPlayerPosition,
  onGiToggle(enabled) {
    giIntensity = enabled ? 1.0 : 0.0;
  },
  onGiWipeChange(val) {
    splitX = val;
  },
  onLightShaftsToggle(enabled) {
    atmosphere.setLightShafts(enabled);
  },
  onReflectionsToggle(enabled) {
    water.setEnabled(enabled);
  },
  onAudioToggle(enabled) {
    if (enabled) {
      audio.unlock();
      audio.setMuted(false);
    } else {
      audio.setMuted(true);
    }
  },
  onViewpointChange(idx, vp) {
    if (vp?.focusDist) {
      ui.state.focusDist = vp.focusDist;
      post.setOptions({ focusDist: vp.focusDist });
    }
    prevCamPos.copy(camera.position);
  },
  onCapture(filename) {
    water.renderReflection(camera, hideForReflection);
    return post.capturePNG(filename);
  },
});

// Handle viewport resize seamlessly
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  post.setSize(w, h);
  renderer.getDrawingBufferSize(drawBufSize);
  water.setSize(drawBufSize.x, drawBufSize.y);
}
window.addEventListener('resize', handleResize);
handleResize();

// 4. Queued 503-Proof Stream: 2K 5-Bounce C++ GI v2 Assets + 11 Sculpted Blender 4.5 .glb Hero Props!
async function loadAssets() {
  try {
    updateLoadingStatus();

    const [giBake, contactManifest, props] = await Promise.all([
      loadGIBakeV2('./assets/komorebi-v2/gi', {
        onProgress: (d, t) => {
          giDone = d;
          giTotal = t;
          updateLoadingStatus();
        },
      }),
      fetchJSONQueued('./assets/komorebi-v2/gi/contact_manifest.json')
        .catch(() => null)
        .then((m) => {
          manifestDone = 1;
          updateLoadingStatus();
          return m;
        }),
      buildKomorebiProps(scene, materials, archData, {
        onProgress: (d, t) => {
          glbDone = d;
          glbTotal = t;
          updateLoadingStatus();
        },
      }),
    ]);
    await materials.texturesReady;

    propsSystem = props;
    materials.bindGIBake(giBake);
    water.bindGIBake(giBake);
    const boundAO = props.applyContactAO(giBake.contactAO, contactManifest, volumeArchMeshes);
    atmosphere.attachLanternLights(props.lanternLights);

    isReady = true;
    if (loadingPill) {
      loadingPill.classList.add('done');
      setTimeout(() => loadingPill.remove(), 650);
    }

    if (window.__KOMOREBI__) {
      window.__KOMOREBI__.ready = true;
      window.__KOMOREBI__.stats = {
        giMeta: giBake.meta,
        contactMeshesBound: boundAO,
        atlasStats: archData.atlasStats,
      };
    }
  } catch (err) {
    console.error('[KOMOREBI v2] Asset streaming failed:', err);
    if (loadingStatus) loadingStatus.textContent = 'Asset load warning — check console';
  }
}

loadAssets();

// 5. Main 60 FPS HDR Render Loop
let elapsed = 0;
let lastNow = performance.now();

function renderOneFrame(dt) {
  elapsed += dt;
  ui.update(dt);

  renderer.getDrawingBufferSize(drawBufSize);
  const frameState = {
    time: elapsed,
    giIntensity,
    splitX,
    width: drawBufSize.x,
    height: drawBufSize.y,
  };

  materials.update(frameState);
  water.update(elapsed, frameState);
  atmosphere.update(elapsed);
  if (propsSystem) {
    propsSystem.update(elapsed, camera.position, water.addRipple);
  }
  audio.update(elapsed, camera.position);

  // Render coplanar oblique-clipped planar mirror reflections before HDR main pass
  water.renderReflection(camera, hideForReflection);
  post.render(dt);
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
  lastNow = now;
  renderOneFrame(dt);
}
requestAnimationFrame(animate);

// Verification & photography automation hook
window.__KOMOREBI__ = {
  get ready() { return isReady; },
  set ready(v) { isReady = Boolean(v); },
  stats: null,
  ui,
  post,
  camera,
  scene,
  setViewpoint(idx) {
    ui.setViewpoint(idx);
    renderOneFrame(0.016);
  },
  setMode(mode) {
    ui.setMode(mode, false);
    renderOneFrame(0.016);
  },
  setSplitX(val) {
    ui.setSplitX(val);
    renderOneFrame(0.016);
  },
  setCamera(pos, lookAt) {
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    renderOneFrame(0.016);
  },
  setChromeVisible(vis) {
    ui.root.classList.toggle('al-capture-hide', !vis);
  },
  renderNow() {
    renderOneFrame(0.016);
  },
};
