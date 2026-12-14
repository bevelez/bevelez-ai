// caldera-1200/main.js
// Cassette No. 15: CALDERA 1200 — 60-Second Living-Volcanic-Terrain 6x6 Extraction Game
// Zero-Blender, pure Three.js 0.170.0 + GLSL Voronoi POM + 1200°C Blackbody Magma

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VolcanicTerrainSystem, CALDERA_SITES, CALDERA_WORLD_SIZE } from './terrain.js';
import { ExpeditionCrawler } from './crawler.js';
import { VolcanicAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';
import { mountMinimalHUD } from '../engine/afterlight/minimal-hud.js';

const loader = createGracefulLoader({
  title: 'Caldera 1200',
  subtitle: 'Volcanic Extraction · 6×6 Living Crust',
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

// -----------------------------------------------------------------------------
// DOM References
// -----------------------------------------------------------------------------
const stage = document.getElementById('three-stage');
const hudRoot = document.getElementById('hud-root');
const titleOverlay = document.getElementById('title-overlay');
const debriefOverlay = document.getElementById('debrief-overlay');
const btnLaunch = document.getElementById('btn-launch');
const btnRestart = document.getElementById('btn-restart');
const btnDebriefRetry = document.getElementById('btn-debrief-retry');
const btnCam = document.getElementById('btn-cam');
const btnAudio = document.getElementById('btn-audio');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');
const btnAutoTour = document.getElementById('btn-auto-tour');
const btnViewPreset = document.getElementById('btn-view-preset');
const btnAtmosPreset = document.getElementById('btn-atmos-preset');
const btnWireSweep = document.getElementById('btn-wire-sweep');
const elViewLabel = document.getElementById('dock-view-label');
const elAtmosLabel = document.getElementById('dock-atmos-label');
const cryoLabel = document.getElementById('cryo-label');
const toastEl = document.getElementById('hud-toast');

// Telemetry HUD elements
const clockVal = document.getElementById('clock-val');
const missionObjective = document.getElementById('mission-objective');
const compassHdg = document.getElementById('compass-hdg');
const compassMarker = document.getElementById('compass-target');
const speedVal = document.getElementById('speed-val');
const diffBadge = document.getElementById('diff-badge');
const cryoBarFill = document.getElementById('cryo-bar-fill');
const cryoPct = document.getElementById('cryo-pct');
const crustTempVal = document.getElementById('crust-temp-val');
const crustAlert = document.getElementById('crust-alert');
const hullBarFill = document.getElementById('hull-bar-fill');
const hullPct = document.getElementById('hull-pct');
const coreSlots = [
  document.getElementById('core-slot-0'),
  document.getElementById('core-slot-1'),
  document.getElementById('core-slot-2'),
];
const radarCanvas = document.getElementById('caldera-radar');
const radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;

// Debrief elements
const dbKicker = document.getElementById('db-kicker');
const dbTitle = document.getElementById('db-title');
const dbRank = document.getElementById('db-rank');
const dbTime = document.getElementById('db-time');
const dbCores = document.getElementById('db-cores');
const dbQuench = document.getElementById('db-quench');
const dbTemp = document.getElementById('db-temp');

// -----------------------------------------------------------------------------
// Renderer, Scene, Camera & Core Modules
// -----------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.35, 800);

const terrain = new VolcanicTerrainSystem(renderer, scene, camera, {
  isLab: false,
  fractureScale: 0.165,
  ambientHeat: 0.34,
});

const crawler = new ExpeditionCrawler(scene);
const audio = new VolcanicAudio({ isLab: false });

// --- Live Real-Time Lit <-> Wireframe Sweep (`X` / mobile `WIRE`) ---
const wireframeSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0xff8832,
  secondaryHex: 0x42e2ff,
  backdropHex: 0x0b0709,
  maxDist: 210.0,
  skipObjects: [terrain.skyMesh]
});

const CALDERA_VIEWS = [
  { id: 'hero',   label: 'HERO 3/4',    bokeh: 0.0  },
  { id: 'macro',  label: 'MACRO WHEEL', bokeh: 0.48 },
  { id: 'ridge',  label: 'BASALT RIM',  bokeh: 0.0  },
  { id: 'chase',  label: 'CRYO CHASE',  bokeh: 0.0  },
];
const CALDERA_ATMOS = [
  { name: 'VOLCANIC DUSK',  glacier: false, heat: 0.36, erupt: 0.05 },
  { name: 'ERUPTION SURGE', glacier: false, heat: 0.64, erupt: 0.55 },
  { name: 'GLACIER RIFT',   glacier: true,  heat: 0.28, erupt: 0.0  },
];
let directorViewIdx = 0;
let autoTourActive = false;
let autoTourTimer = 0;
let atmosIdx = 0;
let bokehSmooth = 0.0;
const _focusProj = new THREE.Vector3();

function syncDirectorDock() {
  if (btnAutoTour) btnAutoTour.classList.toggle('is-active', autoTourActive);
  if (elViewLabel) elViewLabel.textContent = CALDERA_VIEWS[directorViewIdx]?.label || 'HERO 3/4';
  if (elAtmosLabel) elAtmosLabel.textContent = CALDERA_ATMOS[atmosIdx]?.name || 'VOLCANIC DUSK';
  if (btnWireSweep) btnWireSweep.classList.toggle('is-active', wireframeSweep.active);
  if (minimalHud) {
    minimalHud.setActiveViewpoint?.(CALDERA_VIEWS[directorViewIdx]?.id || 'hero');
    minimalHud.setWireframeActive?.(wireframeSweep.active);
  }
}

let minimalHud = null;

function toggleAutoTour() {
  autoTourActive = !autoTourActive;
  autoTourTimer = 0;
  if (autoTourActive && directorViewIdx === 0) directorViewIdx = 1; // immediately showcase Macro Wheel-Over-Lava!
  syncDirectorDock();
}

function cycleDirectorView() {
  autoTourActive = false;
  directorViewIdx = (directorViewIdx + 1) % CALDERA_VIEWS.length;
  syncDirectorDock();
}

function cycleAtmosphere() {
  atmosIdx = (atmosIdx + 1) % CALDERA_ATMOS.length;
  const p = CALDERA_ATMOS[atmosIdx];
  terrain.setGlacierMode(p.glacier);
  terrain.setAmbientHeat(p.heat);
  if (p.erupt > 0.2) terrain.triggerEruptionPulse(crawler.position.x, crawler.position.z - 14);
  syncDirectorDock();
  showToast(`ATMOSPHERE · ${p.name}`);
}

function triggerWireSweep() {
  if (wireframeSweep.active) wireframeSweep.setProgress(0);
  else wireframeSweep.triggerSweep();
  syncDirectorDock();
}

// -----------------------------------------------------------------------------
// Procedural Mission World Props: 3 Seismic Cores, Extraction Rim Gate & Pyroclastic Wall
// -----------------------------------------------------------------------------
const LASER_PLUME_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const LASER_PLUME_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
uniform float uTime;
uniform vec3 uColor;
uniform float uActive;

void main() {
  float edge = pow(max(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0001), 2.55);
  float pulse = 0.68 + 0.32 * sin(vUv.y * 22.0 - uTime * 5.2);
  float fade = smoothstep(0.0, 0.08, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 2.1);
  float alpha = edge * pulse * fade * uActive * 0.24;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(uColor * (0.75 + pulse * 0.35), alpha);
}
`;

const PYRO_WALL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
uniform float uTime;
void main() {
  vUv = uv;
  vec3 pos = position;
  pos.z += sin(uv.x * 16.0 + uTime * 1.6) * 3.8 * uv.y;
  pos.y += cos(uv.x * 22.0 - uTime * 2.1) * 1.4 * uv.y;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PYRO_WALL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldPos;
uniform float uTime;
uniform float uIntensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  float billow = fbm(vec2(uv.x * 7.5 + uTime * 0.14, uv.y * 3.6 - uTime * 0.42));
  float detail = fbm(vec2(uv.x * 16.0 - uTime * 0.2, uv.y * 8.0 - uTime * 0.7));
  float topEdge = smoothstep(0.98, 0.35 + billow * 0.45, uv.y);
  float sideEdge = smoothstep(0.0, 0.12, uv.x) * smoothstep(1.0, 0.88, uv.x);
  float density = topEdge * sideEdge * (0.45 + 0.55 * billow);

  // Dark choking volcanic ash billow lit fiercely from below by 1200°C magma surge!
  vec3 ashDark = vec3(0.04, 0.032, 0.038);
  vec3 magmaGlow = vec3(4.2, 0.85, 0.10) * pow(1.0 - uv.y, 1.8) * (0.45 + 0.85 * detail);
  vec3 sparks = vec3(6.5, 2.8, 0.45) * smoothstep(0.74, 0.92, detail) * (1.0 - uv.y * 0.5);
  vec3 col = mix(ashDark, magmaGlow, smoothstep(0.65, 0.0, uv.y)) + sparks;

  gl_FragColor = vec4(col, clamp(density * uIntensity * 0.92, 0.0, 0.92));
}
`;

// Build 3 Industrial Geothermal Seismic Core Drilling-Rig Beacon Towers (ZERO toy cyan ball or floating yellow ring!)
const coreObjects = [];
function buildSeismicCores() {
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    metalness: 0.84,
    roughness: 0.34,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xb85e1a,
    metalness: 0.42,
    roughness: 0.52,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x485260,
    metalness: 0.88,
    roughness: 0.26,
  });

  const basePlinthGeo = new THREE.CylinderGeometry(1.15, 1.48, 1.1, 6);
  const legGeo = new THREE.CylinderGeometry(0.08, 0.13, 2.35, 8);
  const housingGeo = new THREE.CylinderGeometry(0.46, 0.54, 2.35, 12);
  const finRingGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.08, 12);
  const coreTubeGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.35, 14);
  const guardBarGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.55, 6);
  const mastGeo = new THREE.CylinderGeometry(0.04, 0.09, 2.8, 8);
  const capRingGeo = new THREE.TorusGeometry(0.56, 0.055, 8, 24);
  capRingGeo.rotateX(Math.PI * 0.5);
  const beamGeo = new THREE.CylinderGeometry(0.05, 0.22, 42, 16, 1, true);
  beamGeo.translate(0, 21, 0);

  for (const site of CALDERA_SITES.cores) {
    const groundY = terrain.sampleTerrain(site.x, site.z).height;
    const group = new THREE.Group();
    group.position.set(site.x, groundY, site.z);
    scene.add(group);

    // Deep bedrock-anchored hexagonal steel base plinth
    const plinth = new THREE.Mesh(basePlinthGeo, darkSteelMat);
    plinth.position.y = -0.15;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    // 3 angled structural steel tripod anchor legs planted deep into basalt
    for (let l = 0; l < 3; l++) {
      const a = (l / 3) * Math.PI * 2 + 0.4;
      const leg = new THREE.Mesh(legGeo, darkSteelMat);
      leg.position.set(Math.cos(a) * 0.95, 0.72, Math.sin(a) * 0.95);
      leg.rotation.set(Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42);
      group.add(leg);
    }

    // Lower armored instrumentation housing + 4 brushed cooling-fin collars
    const lowerHull = new THREE.Mesh(housingGeo, darkSteelMat);
    lowerHull.position.y = 1.25;
    lowerHull.castShadow = true;
    group.add(lowerHull);

    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(finRingGeo, f === 1 ? hazardMat : finMat);
      fin.position.y = 0.68 + f * 0.44;
      group.add(fin);
    }

    // Recessed glowing teal-cyan geothermal core tube protected by 4 steel cage bars
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x20e6d2,
      emissive: new THREE.Color(0.22, 2.0, 1.75),
      emissiveIntensity: 1.05,
      metalness: 0.15,
      roughness: 0.14,
    });
    const crystal = new THREE.Mesh(coreTubeGeo, coreMat);
    crystal.position.y = 2.65;
    group.add(crystal);

    for (let b = 0; b < 4; b++) {
      const ba = (b / 4) * Math.PI * 2;
      const bar = new THREE.Mesh(guardBarGeo, finMat);
      bar.position.set(Math.cos(ba) * 0.42, 2.65, Math.sin(ba) * 0.42);
      group.add(bar);
    }

    // Rotating machined sensor collar + slender telemetry mast
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xd48a2a,
      emissive: new THREE.Color(1.4, 0.55, 0.08),
      emissiveIntensity: 0.55,
      metalness: 0.78,
      roughness: 0.28,
    });
    const ring = new THREE.Mesh(capRingGeo, ringMat);
    ring.position.y = 3.45;
    group.add(ring);

    const mast = new THREE.Mesh(mastGeo, finMat);
    mast.position.y = 4.85;
    group.add(mast);

    const beamUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0.14, 1.45, 1.25) },
      uActive: { value: 1.0 },
    };
    const beamMat = new THREE.ShaderMaterial({
      uniforms: beamUniforms,
      vertexShader: LASER_PLUME_VERT,
      fragmentShader: LASER_PLUME_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 3.4;
    beam.userData.skipWireframe = true;
    group.add(beam);

    coreObjects.push({
      site,
      group,
      crystal,
      ring,
      beam,
      beamUniforms,
      collected: false,
    });
  }
}

// Build Caldera Rim Extraction Gate + Ramp Guide Beacons (merged for minimal draw calls!)
let extractRing = null;
let extractBeamUniforms = null;
let extractRingMat = null;

function buildExtractionGate() {
  const ex = CALDERA_SITES.extraction;
  const baseY = terrain.sampleTerrain(ex.x, ex.z).height;
  const gateGroup = new THREE.Group();
  gateGroup.position.set(ex.x, baseY, ex.z);
  scene.add(gateGroup);

  // 4 Sculpted dark anodized steel tapered extraction telemetry towers (ZERO bare brown flat box slabs!)
  const pylonParts = [];
  const offsets = [
    [-9.4, -5.8, 0.35],
    [9.4, -5.8, -0.35],
    [-9.4, 5.8, -0.35],
    [9.4, 5.8, 0.35],
  ];
  const addMerged = (g, pos, ry = 0) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const m = new THREE.Matrix4().compose(
      pos,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    ng.applyMatrix4(m);
    for (const k of Object.keys(ng.attributes)) {
      if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
    }
    pylonParts.push(ng);
  };
  for (const [px, pz, ry] of offsets) {
    // Tapered hexagonal basalt-anchored plinth + slender ribbed steel mast + sensor crown
    addMerged(new THREE.CylinderGeometry(0.55, 0.88, 1.6, 6), new THREE.Vector3(px, 0.4, pz), ry);
    addMerged(new THREE.CylinderGeometry(0.22, 0.42, 7.2, 8), new THREE.Vector3(px, 4.6, pz), ry);
    addMerged(new THREE.CylinderGeometry(0.46, 0.32, 0.65, 8), new THREE.Vector3(px, 8.3, pz), ry);
  }

  // Low beveled metallic causeway guide bollards flanking the Northern Extraction Ramp (z = -66..-94)
  for (const rz of [-66, -80, -94]) {
    for (const side of [-12.0, 12.0]) {
      const postY = terrain.sampleTerrain(side, rz).height - baseY;
      addMerged(new THREE.CylinderGeometry(0.14, 0.24, 1.9, 8), new THREE.Vector3(side, postY + 0.75, rz - ex.z), 0);
    }
  }

  const mergedPylons = mergeGeometries(pylonParts, false);
  for (const p of pylonParts) p.dispose();
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x1e242e,
    metalness: 0.84,
    roughness: 0.36,
    envMapIntensity: 1.25,
  });
  gateGroup.add(new THREE.Mesh(mergedPylons, pylonMat));

  // Glowing rotating extraction ring on the rim landing pad
  const padRingGeo = new THREE.TorusGeometry(9.6, 0.24, 12, 48);
  padRingGeo.rotateX(Math.PI * 0.5);
  extractRingMat = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: new THREE.Color(2.2, 1.08, 0.18),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  extractRing = new THREE.Mesh(padRingGeo, extractRingMat);
  extractRing.position.y = 0.65;
  gateGroup.add(extractRing);

  // Refined translucent atmospheric extraction sky shimmer (zero solid neon cylinder!)
  extractBeamUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(1.45, 0.82, 0.18) },
    uActive: { value: 0.36 },
  };
  const exBeamGeo = new THREE.CylinderGeometry(0.55, 2.2, 58, 18, 1, true);
  exBeamGeo.translate(0, 29, 0);
  const exBeamMat = new THREE.ShaderMaterial({
    uniforms: extractBeamUniforms,
    vertexShader: LASER_PLUME_VERT,
    fragmentShader: LASER_PLUME_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const exBeam = new THREE.Mesh(exBeamGeo, exBeamMat);
  exBeam.userData.skipWireframe = true;
  gateGroup.add(exBeam);
}

// Advancing Pyroclastic Eruption Front Wall
let pyroWallMesh = null;
let pyroWallUniforms = null;
function buildPyroclasticWall() {
  const geo = new THREE.PlaneGeometry(240, 48, 36, 14);
  geo.translate(0, 20, 0);
  // Subtle concave volcanic wave curvature wrapping around the basin
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, -(x * x) * 0.0014);
  }
  geo.computeVertexNormals();

  pyroWallUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.88 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: pyroWallUniforms,
    vertexShader: PYRO_WALL_VERT,
    fragmentShader: PYRO_WALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  pyroWallMesh = new THREE.Mesh(geo, mat);
  pyroWallMesh.position.set(0, 0, 142);
  pyroWallMesh.userData.skipWireframe = true;
  scene.add(pyroWallMesh);
}

buildSeismicCores();
buildExtractionGate();
buildPyroclasticWall();

// -----------------------------------------------------------------------------
// Game State, Input & Mission Loop
// -----------------------------------------------------------------------------
const RUN_DURATION = 60.0;
let gameState = 'attract'; // 'attract' | 'playing' | 'won' | 'lost'
let timeRemaining = RUN_DURATION;
let runElapsed = 0.0;
let coresCollected = 0;
let cabCam = false;
let hudHidden = false;
let toastTimer = null;
let attractTime = 0.0;

// Camera spring-damped follow state
const camPos = new THREE.Vector3(7.5, 4.4, 75.5);
const camPosVel = new THREE.Vector3();
const camLook = new THREE.Vector3(0, 1.5, 65.0);
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();
const rigFwdScratch = new THREE.Vector3();
const rigRightScratch = new THREE.Vector3();
let camRollSmooth = 0.0;

// Input flags
const keys = {
  up: false,
  down: false,
  left: false,
  right: false,
  shift: false,
  space: false,
  lmb: false,
};
const touchState = {
  up: false,
  down: false,
  left: false,
  right: false,
  cryo: false,
};

function clearTouchState() {
  for (const k of Object.keys(touchState)) touchState[k] = false;
  document.querySelectorAll('#touch-controls .touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
}

function isCompactHud() {
  return window.innerWidth <= 480;
}

function syncToolbarLabels() {
  const compact = isCompactHud();
  if (btnCam) btnCam.textContent = compact ? (cabCam ? 'CAM: CAB' : 'CAM: 3/4') : (cabCam ? 'CAM: CAB [C]' : 'CAM: 3/4 [C]');
  if (btnAudio) btnAudio.textContent = compact ? (audio.enabled ? 'SFX ON' : 'SFX OFF') : (audio.enabled ? 'AUDIO ON [M]' : 'AUDIO OFF [M]');
  if (btnHideHud) btnHideHud.textContent = compact ? 'HUD' : 'HUD [H]';
  if (btnRestart) btnRestart.textContent = compact ? '↺' : 'RESTART [R]';
  if (cryoLabel) cryoLabel.textContent = compact ? 'Cryo-Foam' : 'Cryo-Foam [Space]';
}

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2100);
}

function updateCoreSlotsUI() {
  for (let i = 0; i < 3; i++) {
    if (!coreSlots[i]) continue;
    coreSlots[i].classList.toggle('collected', i < coresCollected);
  }
}

function resetMission(startPlaying = true) {
  terrain.seedInitialHotspots();
  terrain.pyroFrontZ = 142.0;
  pyroWallMesh.position.z = 142.0;
  crawler.reset(CALDERA_SITES.spawn.x, CALDERA_SITES.spawn.z, Math.PI, terrain);

  coresCollected = 0;
  timeRemaining = RUN_DURATION;
  runElapsed = 0.0;
  updateCoreSlotsUI();

  for (const c of coreObjects) {
    c.collected = false;
    c.crystal.visible = true;
    c.ring.visible = true;
    c.beam.visible = true;
    c.beamUniforms.uActive.value = 1.0;
  }

  extractRingMat.color.setHex(0xffb347);
  extractRingMat.emissive.setRGB(2.6, 1.35, 0.25);
  extractBeamUniforms.uColor.value.setRGB(2.8, 1.6, 0.35);
  extractBeamUniforms.uActive.value = 0.45;

  // Snap camera cleanly at heroic low 3/4 front-right framing so rover sits in open right 62% of Frame 0!
  camPosVel.set(0, 0, 0);
  camRollSmooth = 0;
  if (startPlaying) {
    camPos.set(crawler.position.x + 5.8, crawler.position.y + 3.6, crawler.position.z + 8.6);
    camLook.set(crawler.position.x, crawler.position.y + 1.4, crawler.position.z - 5.0);
  } else {
    camPos.set(crawler.position.x + 9.4, crawler.position.y + 3.4, crawler.position.z - 10.2);
    camLook.set(crawler.position.x + 2.6, crawler.position.y + 1.45, crawler.position.z + 1.2);
  }

  if (startPlaying) {
    gameState = 'playing';
    hudRoot.classList.remove('attract-mode');
    hudRoot.classList.add('active-play');
    titleOverlay.classList.add('hidden');
    debriefOverlay.classList.add('hidden');
    clearTouchState();
    showToast('EXTRACT 3 SEISMIC CORES · FIRE CRYO-FOAM ON LAVA');
  } else {
    gameState = 'attract';
    hudRoot.classList.add('attract-mode');
    hudRoot.classList.remove('active-play');
    titleOverlay.classList.remove('hidden');
    debriefOverlay.classList.add('hidden');
    clearTouchState();
  }
}

function startRunFromAttract() {
  if (gameState !== 'attract') return;
  if (!audio.enabled) {
    const on = audio.setEnabled(true);
    btnAudio?.classList.toggle('active', on);
    minimalHud?.setSoundActive(on);
    syncToolbarLabels();
  }
  resetMission(true);
}

function finishMission(won, reason) {
  if (gameState !== 'playing') return;
  gameState = won ? 'won' : 'lost';
  hudRoot.classList.remove('active-play');
  keys.lmb = false;
  keys.space = false;
  clearTouchState();

  if (won) {
    audio.playCoreChime(3);
  } else {
    audio.playEruptionPulse();
  }

  let rank = 'C';
  if (won) {
    if (timeRemaining >= 16) rank = 'S';
    else if (timeRemaining >= 8) rank = 'A';
    else rank = 'B';
  } else if (coresCollected >= 2) {
    rank = 'B';
  }

  dbKicker.textContent = won ? 'CALDERA RIM EXTRACTION COMPLETE' : `MISSION TERMINATED · ${reason}`;
  dbTitle.textContent = won ? 'CORES SECURED' : 'CALDERA OVERRUN';
  dbRank.textContent = rank;
  dbRank.classList.toggle('fail', !won);
  dbTime.textContent = `${runElapsed.toFixed(1)}s`;
  dbCores.textContent = `${coresCollected} / 3`;
  dbQuench.textContent = `${Math.round(crawler.lavaQuenchedArea)} m²`;
  dbTemp.textContent = `${Math.round(crawler.peakTempC)}°C`;

  debriefOverlay.classList.remove('hidden');
}

function toggleCamera() {
  cabCam = !cabCam;
  crawler.setCabView(cabCam);
  btnCam.classList.toggle('active', cabCam);
  syncToolbarLabels();
  showToast(cabCam ? 'DRIVER CAB CAMERA' : 'LOW 3/4 TRACKING CAMERA');
}

function toggleHud() {
  hudHidden = !hudHidden;
  document.body.classList.toggle('hud-hidden', hudHidden);
  document.body.classList.toggle('al-clean-canvas', hudHidden);
  hudRoot.classList.toggle('hud-hidden', hudHidden);
  btnShowHud?.classList.toggle('visible', hudHidden);
}

// Safe helper guarding pointer lock if browser policies ever reject
function safeRequestPointerLock(el) {
  if (el && typeof el.requestPointerLock === 'function') {
    Promise.resolve(el.requestPointerLock()).catch(() => {});
  }
}

// -----------------------------------------------------------------------------
// Input Event Listeners
// -----------------------------------------------------------------------------
btnLaunch.addEventListener('click', () => startRunFromAttract());
btnRestart.addEventListener('click', () => resetMission(true));
btnDebriefRetry.addEventListener('click', () => resetMission(true));
btnCam.addEventListener('click', () => toggleCamera());
btnHideHud.addEventListener('click', () => toggleHud());
btnShowHud?.addEventListener('click', () => toggleHud());
btnAutoTour?.addEventListener('click', () => toggleAutoTour());
btnViewPreset?.addEventListener('click', () => cycleDirectorView());
btnAtmosPreset?.addEventListener('click', () => cycleAtmosphere());
btnWireSweep?.addEventListener('click', () => triggerWireSweep());

btnAudio?.addEventListener('click', () => {
  const on = audio.toggle();
  btnAudio.classList.toggle('active', on);
  minimalHud?.setSoundActive(on);
  syncToolbarLabels();
});

// Mount Afterlight Minimalist HUD bottom-right glass drawer (Balanced/Ultra DPR, Sound, Viewpoints, Wireframe, H Clean Canvas)
minimalHud = mountMinimalHUD({
  renderBack: false,
  renderTitle: false,
  bindCleanCanvasKey: true,
  viewpoints: CALDERA_VIEWS.map((v) => ({
    id: v.id,
    label: v.label,
    onSelect: () => {
      autoTourActive = false;
      const idx = CALDERA_VIEWS.findIndex((x) => x.id === v.id);
      if (idx >= 0) directorViewIdx = idx;
      if (gameState !== 'attract') resetMission(false);
      syncDirectorDock();
    },
  })),
  onQualityChange: (tier) => {
    terrain.setQualityTier(tier);
  },
  onSoundToggle: (enabled) => {
    const on = audio.setEnabled(enabled);
    btnAudio?.classList.toggle('active', on);
    syncToolbarLabels();
  },
  onWireframeToggle: (active) => {
    const next = typeof active === 'boolean' ? active : !wireframeSweep.active;
    if (next && !wireframeSweep.active) wireframeSweep.triggerSweep();
    else if (!next && wireframeSweep.active) wireframeSweep.setProgress(0);
    syncDirectorDock();
  },
  extraActions: [
    {
      label: 'Auto Tour',
      onClick: () => toggleAutoTour(),
    },
    {
      label: 'Cycle Atmosphere',
      onClick: () => cycleAtmosphere(),
    },
    {
      label: 'Cam 3/4 · Cab [C]',
      onClick: () => toggleCamera(),
    },
    {
      label: 'Restart Run [R]',
      onClick: () => resetMission(true),
    },
    {
      label: 'Magma Lab ↗',
      onClick: () => { window.location.href = './lab-magma-fracture.html'; },
    },
  ],
});

// Multi-touch Pointer Events for 6x6 Steering, Gas, Reverse & Cryo-Foam
document.querySelectorAll('[data-caldera-hold]').forEach((btn) => {
  const action = btn.getAttribute('data-caldera-hold');
  const activeIds = new Set();
  const release = (e) => {
    if (e && e.pointerId !== undefined) activeIds.delete(e.pointerId);
    else activeIds.clear();
    if (activeIds.size === 0) {
      touchState[action] = false;
      btn.classList.remove('pressed');
    }
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (gameState !== 'playing') return;
    activeIds.add(e.pointerId);
    touchState[action] = true;
    btn.classList.add('pressed');
    try { btn.setPointerCapture(e.pointerId); } catch {}
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
});

window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  clearTouchState();
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (gameState === 'playing') {
    keys.lmb = true;
    // Never force pointer lock on simple Cryo-Foam click; safe guard exposed only if needed
    void safeRequestPointerLock;
  }
});
window.addEventListener('pointerup', () => {
  keys.lmb = false;
});

window.addEventListener('keydown', (e) => {
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
    e.preventDefault();
    triggerWireSweep();
    return;
  }
  const k = e.key.toLowerCase();
  if ((k === 'w' && !e.shiftKey) || e.key === 'ArrowUp') {
    keys.up = true;
    if (gameState === 'attract') startRunFromAttract();
  } else if (k === 's' || e.key === 'ArrowDown') {
    keys.down = true;
    if (gameState === 'attract') startRunFromAttract();
  } else if (k === 'a' || e.key === 'ArrowLeft') {
    keys.left = true;
    if (gameState === 'attract') startRunFromAttract();
  } else if (k === 'd' || e.key === 'ArrowRight') {
    keys.right = true;
    if (gameState === 'attract') startRunFromAttract();
  } else if (e.key === 'Shift') {
    keys.shift = true;
  } else if (k === ' ') {
    e.preventDefault();
    keys.space = true;
    if (gameState === 'attract') startRunFromAttract();
  } else if (k === 'c') {
    toggleCamera();
  } else if (k === 'r') {
    resetMission(true);
  } else if (k === 'm') {
    const on = audio.toggle();
    btnAudio?.classList.toggle('active', on);
    minimalHud?.setSoundActive(on);
    syncToolbarLabels();
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
  else if (k === 's' || e.key === 'ArrowDown') keys.down = false;
  else if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
  else if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
  else if (e.key === 'Shift') keys.shift = false;
  else if (k === ' ') keys.space = false;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  terrain.resize(window.innerWidth, window.innerHeight);
  syncToolbarLabels();
});

// -----------------------------------------------------------------------------
// Mini-Radar Drawing (Basin, Lava Channels, Frozen Obsidian, Cores, Pyro Front)
// -----------------------------------------------------------------------------
function drawRadar() {
  if (!radarCtx) return;
  const W = radarCanvas.width;
  const H = radarCanvas.height;
  const ctx = radarCtx;

  ctx.clearRect(0, 0, W, H);

  // Subtle radar grid rings
  ctx.strokeStyle = 'rgba(255, 178, 128, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, W * 0.44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, W * 0.24, 0, Math.PI * 2);
  ctx.stroke();

  const toRadar = (wx, wz) => [
    W * 0.5 + (wx / (CALDERA_WORLD_SIZE * 0.5)) * (W * 0.46),
    H * 0.5 + (wz / (CALDERA_WORLD_SIZE * 0.5)) * (H * 0.46),
  ];

  // Advancing Pyroclastic Front zone (bottom sweeping up!)
  const [, pyroY] = toRadar(0, terrain.pyroFrontZ);
  if (pyroY < H) {
    const grad = ctx.createLinearGradient(0, pyroY - 12, 0, H);
    grad.addColorStop(0, 'rgba(255, 76, 20, 0.0)');
    grad.addColorStop(0.45, 'rgba(255, 62, 16, 0.34)');
    grad.addColorStop(1, 'rgba(255, 32, 8, 0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, Math.max(0, pyroY - 12), W, H);
    ctx.strokeStyle = 'rgba(255, 118, 42, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, pyroY);
    ctx.lineTo(W - 6, pyroY);
    ctx.stroke();
  }

  // Extraction Pad blip
  const [exX, exY] = toRadar(CALDERA_SITES.extraction.x, CALDERA_SITES.extraction.z);
  ctx.fillStyle = coresCollected === 3 ? '#3be8c4' : '#ffb84d';
  ctx.beginPath();
  ctx.arc(exX, exY, coresCollected === 3 ? 5.2 : 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Seismic Core blips
  for (const c of coreObjects) {
    if (c.collected) continue;
    const [cx, cy] = toRadar(c.site.x, c.site.z);
    ctx.fillStyle = '#38f5d6';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player 6x6 directional chevron
  const [px, py] = toRadar(crawler.position.x, crawler.position.z);
  ctx.save();
  ctx.translate(px, py);
  // In radar coords +X is right, +Z is down; forward = (sin(h), cos(h))
  ctx.rotate(Math.atan2(Math.sin(crawler.heading), -Math.cos(crawler.heading)));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.lineTo(4.0, 4.5);
  ctx.lineTo(0, 2.2);
  ctx.lineTo(-4.0, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// -----------------------------------------------------------------------------
// Active Objective Compass Computation
// -----------------------------------------------------------------------------
function getNearestObjective() {
  if (coresCollected < 3) {
    let best = null;
    let bestD = Infinity;
    for (const c of coreObjects) {
      if (c.collected) continue;
      const dx = c.site.x - crawler.position.x;
      const dz = c.site.z - crawler.position.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < bestD) {
        bestD = d;
        best = { label: c.site.name, x: c.site.x, z: c.site.z, dist: d, isRim: false };
      }
    }
    if (best) return best;
  }
  const ex = CALDERA_SITES.extraction;
  const dx = ex.x - crawler.position.x;
  const dz = ex.z - crawler.position.z;
  return {
    label: 'EXTRACTION RIM',
    x: ex.x,
    z: ex.z,
    dist: Math.sqrt(dx * dx + dz * dz),
    isRim: true,
  };
}

// -----------------------------------------------------------------------------
// Main Fixed-Timestep Simulation & Render Loop
// -----------------------------------------------------------------------------
resetMission(false);

const FIXED_DT = 1 / 60;
let accum = 0;
let lastNow = performance.now();
let uiAccum = 0;

function stepPhysics(dt) {
  if (gameState === 'attract') {
    attractTime += dt;
    // Controlled heavy expedition crawl (~5.2 m/s) along a wide scenic oval strictly inside open central basin (r <= 62m, ZERO crag/rim collisions!)
    const ang = attractTime * 0.16;
    const targetX = -Math.sin(ang) * 24.0;
    const targetZ = 44.0 + Math.cos(ang) * 18.0;
    const desiredHdg = Math.atan2(targetX - crawler.position.x, targetZ - crawler.position.z);
    let hdgErr = desiredHdg - crawler.heading;
    while (hdgErr > Math.PI) hdgErr -= Math.PI * 2;
    while (hdgErr < -Math.PI) hdgErr += Math.PI * 2;
    const steerWave = clamp(hdgErr * 1.1, -0.46, 0.46);
    const targetCruise = 5.2;
    const throttleCmd = crawler.speed < targetCruise ? 0.26 : 0.0;
    const loopT = attractTime % 14.0;
    crawler.update(
      dt,
      {
        throttle: throttleCmd,
        steer: steerWave,
        diffLock: false,
        fireCryo: directorViewIdx === 3 && loopT > 4.0 && loopT < 9.0,
      },
      terrain,
      null,
      true
    );
    return;
  }

  if (gameState !== 'playing') return;

  runElapsed += dt;
  timeRemaining = Math.max(0, RUN_DURATION - runElapsed);

  // Advance Pyroclastic Eruption Front steadily northward (+142 -> -102 over 60s)
  const progress = clamp(runElapsed / RUN_DURATION, 0, 1);
  terrain.pyroFrontZ = 142.0 - progress * 244.0;
  pyroWallMesh.position.z = terrain.pyroFrontZ;

  // Periodic seismic volcanic tremors intensify as eruption closes in
  if (progress > 0.35 && Math.random() < dt * (0.14 + progress * 0.22)) {
    terrain.eruptionPulse = Math.max(terrain.eruptionPulse, 0.45 + progress * 0.45);
    crawler.shakeImpulse = Math.max(crawler.shakeImpulse, 0.22 + progress * 0.22);
    audio.playBasaltCrack(0.55);
  }

  // Player 6x6 input (keyboard + multi-touch controls)
  const throttle = (keys.up || touchState.up ? 1 : 0) - (keys.down || touchState.down ? 1 : 0);
  const steer = (keys.left || touchState.left ? 1 : 0) - (keys.right || touchState.right ? 1 : 0);
  crawler.update(
    dt,
    {
      throttle,
      steer,
      diffLock: keys.shift,
      fireCryo: keys.space || keys.lmb || touchState.cryo,
    },
    terrain,
    audio,
    false
  );

  // Pyroclastic wave thermal engulfment check
  const distBehindPyro = crawler.position.z - terrain.pyroFrontZ;
  const pyroProximity = clamp((distBehindPyro + 26.0) / 30.0, 0, 1);
  if (distBehindPyro > -4.0) {
    crawler.hullHeat = clamp(crawler.hullHeat + 26.0 * dt, 0, 100);
    crawler.shakeImpulse = Math.max(crawler.shakeImpulse, 0.45);
  }
  audio.updateRigAudio(
    Math.abs(crawler.speed),
    Math.abs(throttle),
    crawler.diffLock,
    crawler.cryoFiring,
    crawler.plateDanger,
    pyroProximity
  );

  // Check Seismic Research Core Collection (within 8.5m radius)
  for (const c of coreObjects) {
    if (c.collected) continue;
    const dx = crawler.position.x - c.site.x;
    const dz = crawler.position.z - c.site.z;
    if (dx * dx + dz * dz < 8.5 * 8.5) {
      c.collected = true;
      c.crystal.visible = false;
      c.ring.visible = false;
      c.beam.visible = false;
      coresCollected++;
      crawler.setCoresLoaded(coresCollected);
      // Thermal core dump cools chassis integrity slightly as a tactile reward!
      crawler.hullHeat = Math.max(0, crawler.hullHeat - 22);
      updateCoreSlotsUI();
      audio.playCoreChime(coresCollected - 1);

      // Burst of glowing cyan extraction sparks
      const gy = c.group.position.y + 1.8;
      for (let p = 0; p < 28; p++) {
        terrain.spawnSpark(
          c.site.x + (Math.random() - 0.5) * 2.2,
          gy,
          c.site.z + (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 7.5,
          3.5 + Math.random() * 6.5,
          (Math.random() - 0.5) * 7.5,
          true
        );
      }

      if (coresCollected === 3) {
        extractRingMat.color.setHex(0x3be8c4);
        extractRingMat.emissive.setRGB(0.45, 3.8, 2.9);
        extractBeamUniforms.uColor.value.setRGB(0.42, 3.8, 2.9);
        extractBeamUniforms.uActive.value = 1.0;
        showToast('ALL 3 CORES SECURED · CLIMB NORTH TO EXTRACTION RIM!');
      } else {
        showToast(`CORE ${coresCollected}/3 SECURED · ${c.site.name}`);
      }
    }
  }

  // Check Caldera Rim Extraction Victory!
  if (coresCollected === 3) {
    const ex = CALDERA_SITES.extraction;
    const dx = crawler.position.x - ex.x;
    const dz = crawler.position.z - ex.z;
    if (dx * dx + dz * dz < ex.radius * ex.radius) {
      finishMission(true, 'RIM EXTRACTED');
      return;
    }
  }

  // Check Failure Conditions
  if (crawler.hullHeat >= 100) {
    finishMission(false, 'CHASSIS MELTDOWN');
  } else if (timeRemaining <= 0) {
    finishMission(false, 'PYROCLASTIC SURGE');
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function updateCamera(dt) {
  crawler.getForward(rigFwdScratch);
  rigRightScratch.set(rigFwdScratch.z, 0, -rigFwdScratch.x);

  if (gameState === 'attract') {
    if (autoTourActive) {
      autoTourTimer += dt;
      if (autoTourTimer >= 5.5) {
        autoTourTimer = 0;
        directorViewIdx = (directorViewIdx + 1) % CALDERA_VIEWS.length;
        syncDirectorDock();
      }
    }

    const view = CALDERA_VIEWS[directorViewIdx] || CALDERA_VIEWS[0];
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const isPortrait = aspect < 0.85;
    const sway = Math.sin(attractTime * 0.34) * 0.85;

    if (view.id === 'macro') {
      // MACRO WHEEL-OVER-LAVA CLOSE-UP: Tight low-angle lens framing articulating 6x6 rubber treads, shocks & glowing basalt cracks!
      const sideScale = isPortrait ? 1.40 : 1.0;
      desiredCamPos
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, 3.85 * sideScale)
        .addScaledVector(rigRightScratch, (-4.35 + sway * 0.35) * sideScale);
      const camG = terrain.sampleTerrain(desiredCamPos.x, desiredCamPos.z).height;
      desiredCamPos.y = Math.max(crawler.position.y + 1.12, camG + 0.82);
      desiredCamLook
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, 0.42)
        .addScaledVector(rigRightScratch, -0.15);
      desiredCamLook.y = crawler.position.y + 0.88;
    } else if (view.id === 'ridge') {
      // BASALT RIM WIDE PANORAMA: Unobstructed elevated 3/4 crane inside open basin framing crawler, braided lava rivers & obsidian crags!
      const distMult = isPortrait ? 1.32 : 1.0;
      desiredCamPos
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, 10.5 * distMult)
        .addScaledVector(rigRightScratch, (-11.8 + sway * 1.0) * distMult);
      const camG = terrain.sampleTerrain(desiredCamPos.x, desiredCamPos.z).height;
      desiredCamPos.y = Math.max(crawler.position.y + 5.8, camG + 4.4);
      desiredCamLook
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, -0.8);
      desiredCamLook.y = crawler.position.y + 1.5;
    } else if (view.id === 'chase') {
      // CRYO OVERWATCH CHASE: Dramatic low rear-3/4 showcasing aft canisters, glowing taillights & heated tracks!
      const distMult = isPortrait ? 1.38 : 1.0;
      desiredCamPos
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, -8.8 * distMult)
        .addScaledVector(rigRightScratch, (3.2 + sway * 0.6) * distMult);
      const camG = terrain.sampleTerrain(desiredCamPos.x, desiredCamPos.z).height;
      desiredCamPos.y = Math.max(crawler.position.y + 2.95, camG + 1.4);
      desiredCamLook
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, 6.5);
      desiredCamLook.y = crawler.position.y + 1.45;
    } else {
      // HERO 3/4: Low dramatic front-3/4 framing 24.2K-tri 6x6 crawler, molten river & dusk volcanic peaks (centered on mobile/Fold!)
      const distMult = isPortrait ? (aspect < 0.48 ? 1.92 : 1.74) : 1.06;
      desiredCamPos
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, 9.8 * distMult)
        .addScaledVector(rigRightScratch, (-8.8 + sway) * distMult);
      const camG = terrain.sampleTerrain(desiredCamPos.x, desiredCamPos.z).height;
      desiredCamPos.y = Math.max(crawler.position.y + (isPortrait ? 3.55 : 2.85), camG + 1.65);
      desiredCamLook
        .copy(crawler.position)
        .addScaledVector(rigFwdScratch, isPortrait ? 0.55 : -0.35)
        .addScaledVector(rigRightScratch, isPortrait ? 0.15 : -0.85);
      desiredCamLook.y = crawler.position.y + (isPortrait ? 1.35 : 1.75);
    }

    // Obstacle-clearance check: keep attract camera safely inside open basin (r < 62m) & strictly clear of ALL hexagonal basalt massifs!
    const camR = Math.hypot(desiredCamPos.x, desiredCamPos.z);
    if (camR > 62.0) {
      desiredCamPos.x *= 62.0 / camR;
      desiredCamPos.z *= 62.0 / camR;
    }
    if (terrain.cragObstacles && terrain.cragObstacles.length) {
      for (const obs of terrain.cragObstacles) {
        const dx = desiredCamPos.x - obs.x;
        const dz = desiredCamPos.z - obs.z;
        const d = Math.hypot(dx, dz);
        const minClear = obs.r + 7.5;
        if (d < minClear && d > 0.001) {
          desiredCamPos.x = obs.x + (dx / d) * minClear;
          desiredCamPos.z = obs.z + (dz / d) * minClear;
        }
      }
    }
    const camTerrainH = terrain.sampleTerrain(desiredCamPos.x, desiredCamPos.z).height;
    desiredCamPos.y = Math.max(desiredCamPos.y, camTerrainH + 1.35);

    // Zero-lag vehicle-relative camera smoothing + post-lerp obstacle guard (NEVER clips basalt columns in BASALT RIM!)
    if (!updateCamera._relInit) {
      updateCamera._relPos = desiredCamPos.clone().sub(crawler.position);
      updateCamera._relLook = desiredCamLook.clone().sub(crawler.position);
      updateCamera._relInit = true;
    }
    const relAlpha = Math.min(1, dt * 6.5);
    updateCamera._relPos.lerp(desiredCamPos.clone().sub(crawler.position), relAlpha);
    updateCamera._relLook.lerp(desiredCamLook.clone().sub(crawler.position), relAlpha);
    camPos.copy(crawler.position).add(updateCamera._relPos);
    camLook.copy(crawler.position).add(updateCamera._relLook);
    const liveCamR = Math.hypot(camPos.x, camPos.z);
    if (liveCamR > 63.0) {
      camPos.x *= 63.0 / liveCamR;
      camPos.z *= 63.0 / liveCamR;
    }
    if (terrain.cragObstacles && terrain.cragObstacles.length) {
      for (const obs of terrain.cragObstacles) {
        const dx = camPos.x - obs.x;
        const dz = camPos.z - obs.z;
        const d = Math.hypot(dx, dz);
        const minClear = obs.r + 7.0;
        if (d < minClear && d > 0.001) {
          camPos.x = obs.x + (dx / d) * minClear;
          camPos.z = obs.z + (dz / d) * minClear;
        }
      }
    }
    const liveCamGround = terrain.sampleTerrain(camPos.x, camPos.z).height;
    if (camPos.y < liveCamGround + 1.15) camPos.y = liveCamGround + 1.15;
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const targetFov = view.id === 'macro' ? (isPortrait ? 48 : 38) : (isPortrait ? 60 : 50);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5.0);
      camera.updateProjectionMatrix();
    }
    bokehSmooth += ((view.bokeh || 0.0) - bokehSmooth) * Math.min(1, dt * 4.5);
    _focusProj.copy(crawler.position).add(new THREE.Vector3(0, 1.05, 0)).project(camera);
    terrain.postPass.uniforms.uBokehFocusUv.value.set(
      clamp(_focusProj.x * 0.5 + 0.5, 0.15, 0.85),
      clamp(_focusProj.y * 0.5 + 0.5, 0.15, 0.85)
    );
    terrain.postPass.uniforms.uBokehStrength.value = bokehSmooth;
    return;
  }

  bokehSmooth += (0.0 - bokehSmooth) * Math.min(1, dt * 8.0);
  terrain.postPass.uniforms.uBokehStrength.value = bokehSmooth;

  // Dynamic speed-sensitive FOV (52° planted -> 59° high-speed sprint)
  const spdFrac = clamp(Math.abs(crawler.speed) / 21.0, 0, 1);
  const driveFov = cabCam ? (54 + spdFrac * 5.0) : (52 + spdFrac * 7.2);
  if (Math.abs(camera.fov - driveFov) > 0.05) {
    camera.fov += (driveFov - camera.fov) * Math.min(1, dt * 5.5);
    camera.updateProjectionMatrix();
  }

  if (cabCam) {
    crawler.getCabCameraPose(desiredCamPos, desiredCamLook);
    camera.position.copy(desiredCamPos);
    if (crawler.shakeImpulse > 0.01) {
      camera.position.x += (Math.random() - 0.5) * crawler.shakeImpulse * 0.14;
      camera.position.y += (Math.random() - 0.5) * crawler.shakeImpulse * 0.12;
    }
    camera.lookAt(desiredCamLook);
  } else {
    // Weighty Second-Order Spring-Damped Chase Cam with subtle steering horizon roll & speed pull-back!
    const latOffset = 1.45 - crawler.steerAngle * 3.1 + crawler.lateralSlip * 2.2;
    const backDist = 8.2 + clamp(Math.abs(crawler.speed) * 0.11, 0, 2.2);
    desiredCamPos
      .copy(crawler.position)
      .addScaledVector(rigFwdScratch, -backDist)
      .addScaledVector(rigRightScratch, latOffset);

    const camGround = terrain.sampleTerrain(desiredCamPos.x, desiredCamPos.z).height;
    desiredCamPos.y = Math.max(crawler.position.y + 3.4 + spdFrac * 0.35, camGround + 1.85);

    desiredCamLook
      .copy(crawler.position)
      .addScaledVector(rigFwdScratch, 5.2 + spdFrac * 2.4)
      .addScaledVector(rigRightScratch, -crawler.steerAngle * 1.4);
    desiredCamLook.y = crawler.position.y + 1.38;

    // Critically damped spring integration for buttery heavy-vehicle camera weight
    const safeCamDt = Math.min(dt, 0.04);
    const stiffness = 36.0;
    const damping = 11.4;
    camPosVel.x += ((desiredCamPos.x - camPos.x) * stiffness - camPosVel.x * damping) * safeCamDt;
    camPosVel.y += ((desiredCamPos.y - camPos.y) * stiffness - camPosVel.y * damping) * safeCamDt;
    camPosVel.z += ((desiredCamPos.z - camPos.z) * stiffness - camPosVel.z * damping) * safeCamDt;
    camPos.addScaledVector(camPosVel, safeCamDt);

    // Ensure spring overshoot never dips beneath volcanic basalt terrain
    const liveCamG = terrain.sampleTerrain(camPos.x, camPos.z).height;
    if (camPos.y < liveCamG + 1.35) {
      camPos.y = liveCamG + 1.35;
      camPosVel.y = Math.max(0, camPosVel.y);
    }

    camLook.lerp(desiredCamLook, Math.min(1, safeCamDt * 9.5));
    camera.position.copy(camPos);

    if (crawler.shakeImpulse > 0.01) {
      camera.position.x += (Math.random() - 0.5) * crawler.shakeImpulse * 0.24;
      camera.position.y += (Math.random() - 0.5) * crawler.shakeImpulse * 0.20;
    }
    camera.lookAt(camLook);

    // Subtle speed-scaled chase camera roll feedback when carving across lava fields
    const targetCamRoll = -crawler.steerAngle * spdFrac * 0.045;
    camRollSmooth += (targetCamRoll - camRollSmooth) * Math.min(1, safeCamDt * 6.5);
    camera.rotateZ(camRollSmooth);
  }
}

function updateHUD() {
  // Clock & Objective
  clockVal.textContent = `${timeRemaining.toFixed(1)}s`;
  clockVal.classList.toggle('urgent', timeRemaining <= 15.0 && gameState === 'playing');

  const obj = getNearestObjective();
  missionObjective.textContent =
    coresCollected < 3
      ? `CORES ${coresCollected}/3 · ${obj.label} ${Math.round(obj.dist)}m`
      : `CLIMB NORTH RIM · EXTRACTION ${Math.round(obj.dist)}m`;

  // Bearing compass
  const hdgDeg = (((Math.atan2(Math.sin(crawler.heading), -Math.cos(crawler.heading)) * 180) / Math.PI) + 360) % 360;
  compassHdg.textContent = `HDG ${String(Math.round(hdgDeg)).padStart(3, '0')}°`;

  const toTargetAngle = Math.atan2(obj.x - crawler.position.x, obj.z - crawler.position.z);
  let relAngle = toTargetAngle - crawler.heading;
  while (relAngle > Math.PI) relAngle -= Math.PI * 2;
  while (relAngle < -Math.PI) relAngle += Math.PI * 2;
  const pct = clamp(50 - (relAngle / (Math.PI * 0.65)) * 22, 31, 69);
  compassMarker.style.left = `${pct}%`;
  compassMarker.textContent = `${obj.isRim ? 'RIM' : 'CORE'} ${Math.round(obj.dist)}m`;
  compassMarker.classList.toggle('rim', obj.isRim);

  // Speed, Diff-Lock & Cryo-Foam Tank
  const kmh = Math.round(Math.abs(crawler.speed) * 3.6);
  speedVal.textContent = `${String(kmh).padStart(2, '0')}`;
  diffBadge.classList.toggle('active', crawler.diffLock);
  diffBadge.textContent = crawler.diffLock ? 'DIFF-LOCK ON' : '6×6 DRIVE';

  const cryoP = Math.round(crawler.cryoTank * 100);
  cryoBarFill.style.width = `${cryoP}%`;
  cryoPct.textContent = `${cryoP}%`;

  // Under-Tire Crust Temperature & Hull Thermal Integrity
  const tempC = Math.round(crawler.underCrustTempC);
  crustTempVal.textContent = `${tempC}°C`;
  const isDanger = crawler.plateDanger > 0.35 || tempC > 950;
  crustAlert.textContent =
    crawler.plateDanger > 0.55
      ? 'SLAB SINKING!'
      : tempC > 950
        ? 'CRUST SUPERHEATING'
        : crawler.cryoFiring
          ? 'QUENCHING OBSIDIAN'
          : 'BASALT STABLE';
  crustAlert.classList.toggle('danger', isDanger);

  const hullIntegrity = Math.max(0, Math.round(100 - crawler.hullHeat));
  hullBarFill.style.width = `${hullIntegrity}%`;
  hullBarFill.classList.toggle('danger', hullIntegrity < 45);
  hullPct.textContent = `${hullIntegrity}%`;

  drawRadar();
}

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min((now - lastNow) * 0.001, 0.05);
  lastNow = now;

  // Fixed 60Hz vehicle & crust physics integration
  accum += rawDt;
  while (accum >= FIXED_DT) {
    stepPhysics(FIXED_DT);
    accum -= FIXED_DT;
  }

  // Animate Industrial Seismic Core Beacons, Extraction Gate & Pyroclastic Wall
  for (const c of coreObjects) {
    if (c.collected) continue;
    c.crystal.rotation.y += rawDt * 0.9;
    c.ring.rotation.y -= rawDt * 1.4;
    c.beamUniforms.uTime.value = terrain.time;
  }
  if (extractRing) {
    extractRing.rotation.z += rawDt * (coresCollected === 3 ? 1.4 : 0.4);
  }
  if (extractBeamUniforms) {
    extractBeamUniforms.uTime.value = terrain.time;
  }
  if (pyroWallUniforms) {
    pyroWallUniforms.uTime.value = terrain.time;
  }

  // Update screen post-FX thermal danger pulse & subtle Cryo-Foam frost rim glow
  terrain.postPass.uniforms.uThermalDanger.value = clamp(
    (crawler.hullHeat / 100) * 0.75 + (crawler.plateDanger > 0.5 ? 0.35 : 0),
    0,
    1.0
  );
  terrain.postPass.uniforms.uCryoTint.value = crawler.cryoImpactActive * (cabCam ? 0.22 : 0.38);

  updateCamera(rawDt);
  terrain.update(rawDt, crawler.position);
  terrain.render();
  wireframeSweep.update(rawDt, terrain.time);
  wireframeSweep.render();
  if (btnWireSweep) btnWireSweep.classList.toggle('is-active', wireframeSweep.active);

  uiAccum += rawDt;
  if (uiAccum >= 0.05) {
    updateHUD();
    uiAccum = 0;
  }
}

// Lightweight read-only QA inspection handle
window.__CALDERA__ = {
  getState: () => ({
    gameState,
    pos: { x: +crawler.position.x.toFixed(3), y: +crawler.position.y.toFixed(3), z: +crawler.position.z.toFixed(3) },
    speed: +crawler.speed.toFixed(3),
    speedKmh: Math.round(Math.abs(crawler.speed) * 3.6),
    heading: +crawler.heading.toFixed(4),
    steerAngle: +crawler.steerAngle.toFixed(4),
    cryoTank: +crawler.cryoTank.toFixed(4),
    cryoFiring: !!crawler.cryoFiring,
    lavaQuenchedArea: +crawler.lavaQuenchedArea.toFixed(2),
    hullHeat: +crawler.hullHeat.toFixed(2),
    hudHidden,
  }),
};

syncToolbarLabels();
syncDirectorDock();
requestAnimationFrame(animate);
finishLoaderWhenAssetsReady();
