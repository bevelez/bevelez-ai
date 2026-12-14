// cosmodrome/main.js — Next-Gen Afterlight + Blender 4.5 + 5-Bounce C++ GI v2 Rebuild of COSMODROME BAY 4
// Engine Stack:
//   - Shared Afterlight WebGL2 Core (round-edge, afterlight-material, afterlight-post, universal-camera, scree-cloth)
//   - 10-Thread C++20 5-Bounce GI v2 (2048x2048 dual-layer lightmaps + 32x20x44 6-face ambient cube + per-vertex Contact AO)
//   - 10 Cycles-Verified Blender 4.5 .glb Cosmodrome Hero Assets + Temple Botanical Climbing Ivy
//   - High-Res 4x MSAA Oblique-Clipped Planar Mirror Reflections in Flooded Flame Trench + Floor Skylight Puddles
//   - Restrained Volumetric Steppe Sunbeams, 3,650 Micro-Debris Scree, Verlet Draped Tarps & Cavernous Hangar Web Audio

import * as THREE from 'three';
import { loadGIBakeV2 } from '../tools/gi-baker/gi_loader_v2.js';
import { fetchJSONQueued } from '../engine/afterlight/net-queue.js';
import { updateAfterlightMaterials } from '../engine/afterlight/afterlight-material.js';
import { createAfterlightPost } from '../engine/afterlight/afterlight-post.js';
import { createUniversalCameraUI } from '../engine/afterlight/universal-camera.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';

import {
  SUN_DIR,
  COSMODROME_LAYOUT,
  COSMODROME_VIEWPOINTS,
  COSMODROME_TOUR_STOPS,
  COSMODROME_PRESETS,
  WALK_BOUNDS,
  FLOOR_WET_PATCHES,
  HANGAR_ACCENT_LIGHTS,
} from './layout.js';
import { createCosmodromeMaterials } from './materials.js';
import { buildCosmodromeArchitecture } from './architecture.js';
import { loadCosmodromeProps } from './props.js';
import { createCosmodromeWater } from './water.js';
import { createCosmodromeVolumetrics } from './volumetrics.js';
import { createCosmodromeAudio } from './audio.js';

const GI_BASE_URL = './assets/cosmodrome-v2/gi';

// ============================================================================
// Kazakhstan Steppe Golden-Afternoon Sky Dome + Aerospace Metallic PMREM IBL
// ============================================================================
function createSkyAndIBL(renderer, skyTexture) {
  const skyGeo = new THREE.SphereGeometry(125, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: skyTexture },
      uSunDir: { value: new THREE.Vector3(...SUN_DIR) },
      uSkyGain: { value: 1.38 },
      uSkyTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tSky;
      uniform vec3 uSunDir;
      uniform float uSkyGain;
      uniform vec3 uSkyTint;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        // Align golden afternoon steppe glow on right side of panorama with +X/+Z SUN_DIR!
        float az = atan(d.z, d.x);
        float u = fract(az / 6.2831853 + 0.72);
        float v = clamp(d.y * 0.92 + 0.10, 0.02, 0.98);
        vec3 sky = texture2D(tSky, vec2(u, v)).rgb;

        // Crisp HDR afternoon steppe solar corona & cobalt-blue zenith visible through shattered skylight!
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        vec3 sunGlow = (vec3(2.4, 1.72, 0.92) * pow(sunDot, 22.0) + vec3(6.2, 4.6, 2.5) * pow(sunDot, 220.0)) * clamp(uSkyGain / 1.38, 0.12, 1.2);
        vec3 col = sky * uSkyGain * uSkyTint + sunGlow * uSkyTint;

        // Deep arid Baikonur steppe earth below horizon
        col = mix(vec3(0.08, 0.07, 0.055) * uSkyTint, col, smoothstep(-0.08, 0.04, d.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'KazakhstanSteppeSky';
  skyDome.renderOrder = -10;
  skyDome.userData.skipWireframe = true;

  // High-contrast aerospace PMREM environment map for titanium engine bells, cryo steel & wet concrete!
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSphere = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      uniforms: { uSunDir: { value: new THREE.Vector3(...SUN_DIR) } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        precision highp float;
        uniform vec3 uSunDir;
        varying vec3 vD;
        void main() {
          vec3 d = normalize(vD);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
          // Cool blue-slate shadowed hangar vault vs warm sunlit floor bounce (keeps dark forged metals sculpted!)
          vec3 col = mix(vec3(0.11, 0.10, 0.095), vec3(0.24, 0.34, 0.52), smoothstep(0.32, 0.92, h));
          // Blazing golden skylight & steppe sun specular strips for titanium nozzle highlights!
          float sunD = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(2.6, 1.88, 1.05) * pow(sunD, 9.0);
          float skyStrip = smoothstep(0.30, 0.85, d.y) * smoothstep(0.02, 0.65, d.x);
          col += vec3(1.15, 0.96, 0.72) * skyStrip * 0.85;
          // Warm safety-orange crane & concrete floor bounce from below
          float floorB = smoothstep(0.12, -0.65, d.y);
          col += vec3(0.36, 0.24, 0.14) * floorB;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
    })
  );
  envScene.add(envSphere);
  const envRT = pmrem.fromScene(envScene, 0.04);
  envSphere.geometry.dispose();
  envSphere.material.dispose();
  pmrem.dispose();

  return {
    skyDome,
    skyMat,
    envMap: envRT.texture,
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      envRT.dispose();
    },
  };
}

// ============================================================================
// Lighting Setup (4096² PCFSoftShadowMap Sun aligned 1:1 with C++ GI v2)
// ============================================================================
function createHangarLights(scene, isMobile = false) {
  // Primary Golden-Steppe Afternoon Sun (aligned strictly with SUN_DIR = [0.48, 0.80, 0.36]!)
  const sunLight = new THREE.DirectionalLight(0xffdca2, 6.20);
  sunLight.position.set(SUN_DIR[0] * 48, SUN_DIR[1] * 48 + 4.0, SUN_DIR[2] * 48 + 1.0);
  sunLight.target.position.set(0.0, 2.0, 1.0);
  sunLight.castShadow = true;
  const shadowRes = isMobile ? 2048 : 4096;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 8.0;
  sunLight.shadow.camera.far = 96.0;
  sunLight.shadow.camera.left = -28.0;
  sunLight.shadow.camera.right = 28.0;
  sunLight.shadow.camera.top = 28.0;
  sunLight.shadow.camera.bottom = -28.0;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.045;
  sunLight.shadow.radius = 1.9;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Ultra-restrained cool slate hemisphere fallback (keeps Direct-Only stark so 5-Bounce GI contrast pops!)
  const hemiLight = new THREE.HemisphereLight(0x4c6b98, 0x221b16, 0.18);
  scene.add(hemiLight);

  // Restrained localized warm sodium bulkhead accent lights in deep North/West recesses
  const accentLights = [];
  for (let i = 0; i < HANGAR_ACCENT_LIGHTS.length; i++) {
    const cfg = HANGAR_ACCENT_LIGHTS[i];
    const pt = new THREE.PointLight(cfg.color, cfg.intensity, cfg.distance, 1.9);
    pt.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    pt.castShadow = false;
    scene.add(pt);
    accentLights.push({ light: pt, baseIntensity: cfg.intensity, phase: i * 2.13 });
  }

  let accentGain = 1.0;

  function setAccentGain(g = 1.0) {
    accentGain = g;
  }

  function update(time) {
    // Subtle aged fluorescent/sodium ballast hum on one West catwalk lamp
    for (let i = 0; i < accentLights.length; i++) {
      const a = accentLights[i];
      const hum = 1.0 + 0.03 * Math.sin(time * 5.2 + a.phase);
      a.light.intensity = a.baseIntensity * accentGain * hum;
    }
  }

  return { sunLight, hemiLight, accentLights, setAccentGain, update };
}

// ============================================================================
// Ground Elevation, Puddle Detection & Hangar Obstacle Constraints for Walking Mode
// ============================================================================
function getCosmodromeGroundHeight(x, z, curFootY = 0.0) {
  const L = COSMODROME_LAYOUT;
  const tw = L.trenchHalfW;   // 3.15
  const cw = L.curbWidth;     // 0.42
  const ch = L.curbHeight;    // 0.13
  const tMinZ = L.trenchMinZ; // -20.8
  const tMaxZ = L.trenchMaxZ; // +18.8

  // Elevated West & intact East maintenance catwalk decks (Y = 7.10m) when walking upstairs
  if (curFootY >= 5.0) {
    if (x <= -8.7 && x >= -11.6 && z >= -23.5 && z <= 23.5) return 7.10;
    if (x >= 8.7 && x <= 11.6 && z >= -23.5 && z <= 23.5 && (z < -8.0 || z > 0.2)) return 7.10;
  }

  // Raised Safety-Yellow Hazard Curbs framing the Flame Trench perimeter
  const inCurbOuter = Math.abs(x) <= tw + cw && z >= tMinZ - cw && z <= tMaxZ + cw;
  const inTrenchInner = Math.abs(x) < tw && z > tMinZ && z < tMaxZ;
  if (inCurbOuter && !inTrenchInner) {
    return ch;
  }

  // Flooded Flame Trench interior (boot-deep wading; <= 0.45m step up onto 0.13m curb!)
  if (inTrenchInner) {
    return -0.30;
  }

  // Twin riveted-steel booster transporter railway tracks flanking the trench (X = ±3.88m)
  if (z >= -L.halfLength + 0.6 && z <= L.halfLength - 2.0 && Math.abs(Math.abs(x) - 3.88) <= 0.16) {
    return 0.115;
  }

  // Main Bay 04 concrete hangar floor
  return 0.0;
}

function isInsideFloorWetPatch(x, z) {
  for (let i = 0; i < FLOOR_WET_PATCHES.length; i++) {
    const [cx, cz, rx, rz] = FLOOR_WET_PATCHES[i];
    const nx = (x - cx) / rx;
    const nz = (z - cz) / rz;
    if (nx * nx + nz * nz <= 1.0) return true;
  }
  return false;
}

function pushOutAABB(pos, minX, maxX, minZ, maxZ) {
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

function pushOutCircle(pos, cx, cz, minR) {
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const dist = Math.hypot(dx, dz);
  if (dist < minR && dist > 1e-4) {
    pos.x = cx + (dx / dist) * minR;
    pos.z = cz + (dz / dist) * minR;
  }
}

function constrainWalkPosition(pos) {
  const L = COSMODROME_LAYOUT;
  pos.x = Math.max(WALK_BOUNDS.minX, Math.min(WALK_BOUNDS.maxX, pos.x));
  pos.z = Math.max(WALK_BOUNDS.minZ, Math.min(WALK_BOUNDS.maxZ, pos.z));

  // Floor-level equipment & structural collision push-outs (ignored when walking high on catwalk!)
  if (pos.y < 5.6) {
    // Three heavy concrete booster assembly cradle piers straddling the flame trench
    for (let i = 0; i < L.cradleZs.length; i++) {
      const cz = L.cradleZs[i];
      pushOutAABB(pos, -4.68, -3.02, cz - 1.02, cz + 1.02);
      pushOutAABB(pos,  3.02,  4.68, cz - 1.02, cz + 1.02);
    }

    // Two elevated industrial scissor lift platforms & flanking Cryo Gantry Umbilical Towers
    pushOutCircle(pos,  5.65,  3.6, 1.48);
    pushOutCircle(pos, -7.35, 10.6, 1.48);
    pushOutCircle(pos,  6.45, -5.8, 1.45);
    pushOutCircle(pos, -6.65, -0.8, 1.45);

    // Three heavy pressurized cryogenic LOX / LH2 tank manifold skids
    pushOutAABB(pos,  8.95 - 1.38,  8.95 + 1.38, -13.2 - 2.25, -13.2 + 2.25);
    pushOutAABB(pos, -9.15 - 1.38, -9.15 + 1.38,  -3.6 - 2.25,  -3.6 + 2.25);
    pushOutAABB(pos, -9.15 - 1.38, -9.15 + 1.38, -13.5 - 2.25, -13.5 + 2.25);
  }

  // Soft cylindrical push-out around the 24m orbital booster hull so player never clips inside it
  const bz = L.boosterPos[2];
  if (pos.z > bz - 12.6 && pos.z < bz + 12.6) {
    const dy = pos.y - 3.98;
    const dx = pos.x - 0.0;
    const r = Math.hypot(dx, dy);
    const minR = 2.65;
    if (r < minR && r > 1e-4) {
      pos.x = (dx / r) * minR;
    }
  }
}

// ============================================================================
// Main Bootstrap
// ============================================================================
let activeLoader = null;

async function init() {
  const canvas = document.getElementById('cosmodrome-canvas');
  activeLoader = createGracefulLoader({
    title: 'Cosmodrome Bay 4',
    subtitle: 'Buran-Energia Hangar · 5-Bounce GI',
    accent: '#f08a38',
    bg: '#090b0e',
    bgMid: '#171b22',
    minShowMs: 120,
  });
  activeLoader.setStatus('Initializing hangar renderer…');

  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const defaultSharpness = isMobile ? 0.45 : 0.72;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // MSAA runs natively inside createAfterlightPost() RGBA16F HDR target on desktop!
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Crisp HUD-free PNG captures in Universal Camera!
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2.0));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // Static sun + static hangar: shadow map rendered once after GLB load!

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0b0d);

  const isPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.78;
  const baseFov = isPortrait ? 66 : 52;
  const activeViewpoints = isPortrait
    ? COSMODROME_VIEWPOINTS.map((vp, idx) =>
        idx === 0
          ? { ...vp, position: [-2.65, 2.75, 22.8], lookAt: [0.35, 4.30, -0.5] }
          : vp
      )
    : COSMODROME_VIEWPOINTS;

  const camera = new THREE.PerspectiveCamera(baseFov, window.innerWidth / window.innerHeight, 0.18, 185);
  const vp0 = activeViewpoints[0];
  camera.position.set(vp0.position[0], vp0.position[1], vp0.position[2]);
  camera.lookAt(vp0.lookAt[0], vp0.lookAt[1], vp0.lookAt[2]);

  // Unified live streaming progress tracker synced with Graceful Loading Curtain
  let giDone = 0, giTotal = 6;
  let glbDone = 0, glbTotal = 11;
  let texDone = 0, texTotal = 0;
  let manifestDone = 0;
  const updateLoaderText = () => {
    const done = giDone + glbDone + texDone + manifestDone;
    const total = Math.max(1, giTotal + glbTotal + texTotal + 1);
    const ratio = 0.12 + (Math.min(done, total) / total) * 0.84;
    activeLoader?.setProgress(ratio, `Streaming Bay 04 (${Math.min(done, total)}/${total})…`);
  };

  // 1. Initialize Afterlight PBR Materials, Steppe Sky Dome, IBL, Lighting, Water & Volumetrics
  const materials = createCosmodromeMaterials(renderer, null, {
    onTexProgress: (d, t) => {
      texDone = d;
      texTotal = t;
      updateLoaderText();
    },
  });
  texTotal = materials.texCount;
  updateLoaderText();

  const skyBundle = createSkyAndIBL(renderer, materials.skyTexture);
  scene.add(skyBundle.skyDome);
  scene.environment = skyBundle.envMap;

  const lights = createHangarLights(scene, isMobile);
  const arch = buildCosmodromeArchitecture(materials);
  scene.add(arch.group);

  const water = createCosmodromeWater(renderer, { isMobile });
  scene.add(water.trenchWaterMesh);
  materials.setFloorPlanarReflect(water.floorReflectTexture);

  const volumetrics = createCosmodromeVolumetrics(renderer);
  scene.add(volumetrics.group);

  const audio = createCosmodromeAudio();

  // 2. HalfFloat RGBA16F HDR Post-Processing (AgX / ACES Filmic, Macro Bokeh DoF, Anti-Flicker Exposure)
  const post = createAfterlightPost(renderer, scene, camera, {
    isMobile,
    exposureEV: 0.56,
    autoExposure: false,
    bloomStrength: 0.17,
    bloomThreshold: 1.28,
    bloomKnee: 0.44,
    lensDirtStrength: 0.18,
    splitToneStrength: 0.36,
    toneMapping: 'agx-punchy',
    gradeWarmth: 0.04,
    gradeSaturation: 1.06,
    chromaticAberration: 0.0008,
    sharpness: defaultSharpness,
    grainStrength: isMobile ? 0.009 : 0.014,
    vignetteStrength: 0.27,
    focusDist: COSMODROME_VIEWPOINTS[0].focusDist,
    aperture: 2.8,
    focalLengthMm: 35,
    dofEnabled: false,
    dofMaxCoC: isMobile ? 9.5 : 13.5,
    dofBokehHighlight: 0.62,
    msaaSamples: isMobile ? 2 : 4,
  });

  // 2b. Zero-Mutation Aerospace Amber-Orange / Telemetry-Cyan CAD Wireframe Sweep (Shift+W + WIRE!)
  const wireSweep = createWireframeSweep(renderer, scene, camera, {
    accentHex: 0xf08a38,    // Buran-Energia safety-orange aerospace CAD highlight
    secondaryHex: 0x78c8ff, // Cryo telemetry cyan architectural grid rim
    backdropHex: 0x070a10,
    maxDist: 112.0,
    skipObjects: [skyBundle.skyDome, volumetrics.group],
  });

  // 3. Zero-Chrome Full-Bleed Universal Camera UI (NO opaque modal box, NO pill clutter!)
  let giIntensity = 1.48;
  let giEnabledFlag = true;
  let activePresetId = 'steppe';
  let splitX = 0.0;
  let wetStrength = 1.0;
  let audioActive = false;
  let lastFootstepSurface = 'concrete';
  let hudHidden = false;
  let autoTourActive = false;
  let tourStopIdx = 0;
  let tourStopElapsed = 0.0;
  let propsRef = null;
  const tourFromPos = new THREE.Vector3();
  const tourToPos = new THREE.Vector3();
  const tourFromLook = new THREE.Vector3();
  const tourToLook = new THREE.Vector3();
  const tourCurPos = new THREE.Vector3();
  const tourCurLook = new THREE.Vector3();

  let ui = null;
  let dockEl = null;
  let tourCaptionEl = null;
  let restoreHudBtn = null;

  ui = createUniversalCameraUI({
    canvas,
    renderer,
    scene,
    camera,
    post,
    title: 'Cosmodrome Bay 4',
    subtitle: 'Afterlight · 5-Bounce C++ GI v2',
    archiveHref: './index.html',
    initialMode: 'entry',
    exploreFov: baseFov,
    moveSpeed: 3.9,
    eyeHeight: 1.66,
    crouchEyeHeight: 1.08,
    flyMode: false,
    exposureEV: 0.56,
    sharpness: defaultSharpness,
    giEnabled: true,
    splitX: 0.0,
    lightShafts: true,
    reflections: true,
    audioEnabled: false,
    viewpoints: activeViewpoints,
    bounds: WALK_BOUNDS,
    getGroundHeight: getCosmodromeGroundHeight,
    constrainPosition: constrainWalkPosition,
    onFootstep: (pos, info) => {
      const onCatwalk = pos.y > 5.0;
      const inTrenchWater = pos.y < -0.05;
      const onFloorPuddle = !onCatwalk && pos.y <= 0.04 && isInsideFloorWetPatch(pos.x, pos.z);
      const surface = onCatwalk ? 'steel_catwalk' : (inTrenchWater || onFloorPuddle) ? 'puddle' : 'concrete';
      lastFootstepSurface = surface;
      if (audioActive) {
        const intensity = (info.land ? 1.3 : 1.0) * (info.sprint ? 1.2 : info.crouch ? 0.52 : 0.94);
        audio.playFootstep(surface, intensity);
      }
    },
    onGiToggle: (enabled) => {
      giEnabledFlag = Boolean(enabled);
      const p = COSMODROME_PRESETS[activePresetId] || COSMODROME_PRESETS.steppe;
      giIntensity = giEnabledFlag ? p.giScale : 0.0;
    },
    onGiWipeChange: (val) => {
      splitX = val;
    },
    onLightShaftsToggle: (enabled) => {
      volumetrics.setEnabled(enabled);
    },
    onReflectionsToggle: (enabled) => {
      water.setEnabled(enabled);
      wetStrength = enabled ? 1.0 : 0.0;
      materials.setFloorPlanarReflect(enabled ? water.floorReflectTexture : null);
    },
    onAudioToggle: (enabled) => {
      audioActive = enabled;
      if (enabled) {
        audio.init();
        if (audio.isMuted()) audio.toggleMute();
      } else {
        if (!audio.isMuted()) audio.toggleMute();
      }
    },
    onModeChange: (mode) => {
      if (mode !== 'entry' && autoTourActive) {
        setAutoTour(false);
      }
      if (mode === 'explore' && audioActive) {
        audio.init();
      }
      if (ui && dockEl) updateCompanionDockVisibility();
    },
    onViewpointChange: (idx, vp) => {
      if (autoTourActive) setAutoTour(false);
      if (vp?.focusDist) {
        if (ui) ui.state.focusDist = vp.focusDist;
        post.setOptions({ focusDist: vp.focusDist, dofEnabled: ui ? ui.getMode() === 'camera' : false });
      }
    },
  });

  // =========================================================================
  // 3b. Quiet Luxury Editorial Companion Dock (Auto Tour · Mood · WIRE · H)
  // =========================================================================
  dockEl = document.createElement('div');
  dockEl.className = 'cd-dock';
  dockEl.setAttribute('role', 'toolbar');
  dockEl.setAttribute('aria-label', 'Cosmodrome Showcase Controls');
  dockEl.innerHTML = `
    <button type="button" class="cd-btn" data-cd="tour" title="Cinematic Auto Tour with Macro Bokeh DoF">
      <span class="cd-dot" aria-hidden="true"></span><span>Auto tour</span>
    </button>
    <span class="cd-div" aria-hidden="true"></span>
    <div class="cd-seg" role="group" aria-label="Hangar Atmosphere Preset">
      <button type="button" class="cd-btn active" data-preset="steppe">Steppe</button>
      <button type="button" class="cd-btn" data-preset="cryo">Cryo</button>
      <button type="button" class="cd-btn" data-preset="night">Night</button>
    </div>
    <span class="cd-div" aria-hidden="true"></span>
    <button type="button" class="cd-btn cd-wire" data-cd="wire" title="Live CAD Wireframe Sweep (Shift+W)">WIRE</button>
    <button type="button" class="cd-btn" data-cd="hide" title="Hide UI (H)">H</button>
  `;
  document.body.appendChild(dockEl);

  tourCaptionEl = document.createElement('div');
  tourCaptionEl.className = 'cd-tour-caption';
  document.body.appendChild(tourCaptionEl);

  restoreHudBtn = document.createElement('button');
  restoreHudBtn.type = 'button';
  restoreHudBtn.className = 'cd-restore-hud';
  restoreHudBtn.textContent = 'UI [H]';
  document.body.appendChild(restoreHudBtn);

  const tourBtn = dockEl.querySelector('[data-cd="tour"]');
  const wireBtn = dockEl.querySelector('[data-cd="wire"]');
  const hideBtn = dockEl.querySelector('[data-cd="hide"]');
  const presetBtns = Array.from(dockEl.querySelectorAll('[data-preset]'));

  function updateCompanionDockVisibility() {
    const mode = ui.getMode();
    const hideForMode = mode === 'camera' || hudHidden;
    dockEl.classList.toggle('cd-hidden', hideForMode);
    tourCaptionEl.classList.toggle('visible', autoTourActive && !hideForMode);
    restoreHudBtn.classList.toggle('visible', hudHidden);
    ui.root.classList.toggle('al-capture-hide', hudHidden);
  }

  function setHudHidden(hidden) {
    hudHidden = Boolean(hidden);
    updateCompanionDockVisibility();
  }

  function applyAtmosphere(presetId) {
    const p = COSMODROME_PRESETS[presetId] || COSMODROME_PRESETS.steppe;
    activePresetId = p.id;
    scene.background.setHex(p.bgHex ?? 0x0a0b0d);
    lights.sunLight.color.setHex(p.sunColor);
    lights.sunLight.intensity = p.sunIntensity;
    lights.hemiLight.color.setHex(p.hemiSky);
    lights.hemiLight.groundColor.setHex(p.hemiGround);
    lights.hemiLight.intensity = p.hemiIntensity;
    lights.setAccentGain(p.accentGain ?? 1.0);
    skyBundle.skyMat.uniforms.uSkyGain.value = p.skyGain;
    skyBundle.skyMat.uniforms.uSkyTint.value.set(...p.skyTint);
    volumetrics.setAtmosphere({
      shaftGain: p.shaftGain,
      shaftTint: p.shaftTint,
      cryoGain: p.cryoGain,
    });
    if (propsRef?.industrialDetails) {
      propsRef.industrialDetails.setLightGains(p.strobeGain, p.stripGain, p.nightPoolGain ?? 0.0);
    }
    giIntensity = giEnabledFlag ? p.giScale : 0.0;
    post.setOptions({
      exposureEV: p.exposureEV,
      gradeWarmth: p.gradeWarmth,
      gradeSaturation: p.gradeSaturation,
      bloomStrength: p.bloomStrength,
    });
    ui.state.exposureEV = p.exposureEV;
    for (const b of presetBtns) {
      b.classList.toggle('active', b.dataset.preset === activePresetId);
    }
  }

  function setAutoTour(active, stopIndex = null) {
    autoTourActive = Boolean(active);
    if (stopIndex !== null && Number.isFinite(stopIndex)) {
      tourStopIdx = ((stopIndex | 0) % COSMODROME_TOUR_STOPS.length + COSMODROME_TOUR_STOPS.length) % COSMODROME_TOUR_STOPS.length;
      tourStopElapsed = 0.0;
    }
    tourBtn.classList.toggle('active', autoTourActive);
    if (autoTourActive) {
      if (ui.getMode() !== 'entry') ui.setMode('entry', false);
      const stop = COSMODROME_TOUR_STOPS[tourStopIdx];
      tourCaptionEl.textContent = stop.label;
      post.setOptions({
        dofEnabled: Boolean(stop.dofEnabled),
        focusDist: stop.focusDist,
        aperture: stop.aperture,
        focalLengthMm: stop.focalLengthMm,
      });
    } else {
      post.setOptions({
        dofEnabled: ui.getMode() === 'camera',
        aperture: ui.state.aperture ?? 2.8,
        focalLengthMm: ui.state.focalLengthMm ?? 35,
      });
      if (camera.fov !== baseFov && ui.getMode() !== 'camera') {
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
      }
    }
    updateCompanionDockVisibility();
  }

  function updateAutoTour(dt) {
    if (!autoTourActive || manualCameraOverride) return;
    const stop = COSMODROME_TOUR_STOPS[tourStopIdx];
    tourStopElapsed += dt;
    if (tourStopElapsed >= stop.duration) {
      tourStopElapsed -= stop.duration;
      tourStopIdx = (tourStopIdx + 1) % COSMODROME_TOUR_STOPS.length;
      const nextStop = COSMODROME_TOUR_STOPS[tourStopIdx];
      tourCaptionEl.textContent = nextStop.label;
      post.setOptions({
        dofEnabled: Boolean(nextStop.dofEnabled),
        aperture: nextStop.aperture,
        focalLengthMm: nextStop.focalLengthMm,
      });
    }
    const cur = COSMODROME_TOUR_STOPS[tourStopIdx];
    const rawT = Math.max(0, Math.min(1, tourStopElapsed / cur.duration));
    const t = rawT * rawT * (3.0 - 2.0 * rawT);

    tourFromPos.set(cur.fromPos[0], cur.fromPos[1], cur.fromPos[2]);
    tourToPos.set(cur.toPos[0], cur.toPos[1], cur.toPos[2]);
    tourFromLook.set(cur.fromLook[0], cur.fromLook[1], cur.fromLook[2]);
    tourToLook.set(cur.toLook[0], cur.toLook[1], cur.toLook[2]);

    tourCurPos.lerpVectors(tourFromPos, tourToPos, t);
    tourCurLook.lerpVectors(tourFromLook, tourToLook, t);
    tourCurPos.y += Math.sin(elapsed * 0.65) * 0.022;

    if (Math.abs(camera.fov - cur.fov) > 0.05) {
      camera.fov += (cur.fov - camera.fov) * Math.min(1, dt * 4.5);
      camera.updateProjectionMatrix();
    }
    camera.position.copy(tourCurPos);
    camera.lookAt(tourCurLook);
    camera.updateMatrixWorld(true);
    post.setFocusTarget(cur.focusDist, dt, 5.0);
  }

  function triggerWireInspect() {
    if (wireSweep.active) {
      wireSweep.setProgress(0.0);
    } else {
      wireSweep.triggerSweep();
    }
    wireBtn.classList.toggle('active', wireSweep.active);
  }

  tourBtn.addEventListener('click', () => setAutoTour(!autoTourActive));
  wireBtn.addEventListener('click', () => triggerWireInspect());
  hideBtn.addEventListener('click', () => setHudHidden(!hudHidden));
  restoreHudBtn.addEventListener('click', () => setHudHidden(false));
  for (const b of presetBtns) {
    b.addEventListener('click', () => applyAtmosphere(b.dataset.preset));
  }
  canvas.addEventListener('pointerdown', () => {
    if (autoTourActive) setAutoTour(false);
  });
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.shiftKey && (e.key === 'W' || e.key === 'w')) {
      e.preventDefault();
      triggerWireInspect();
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setHudHidden(!hudHidden);
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        const ids = ['steppe', 'cryo', 'night'];
        applyAtmosphere(ids[(ids.indexOf(activePresetId) + 1) % ids.length]);
      } else if (autoTourActive && ['w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'p', 'P'].includes(e.key)) {
        setAutoTour(false);
      }
    }
  });

  // 4. Resilient 503-Proof Load with Fast Cold-Cache Mobile Curtain Release (NEVER lingers at 100%!)
  const dismissAllLoaders = () => {
    const pre = document.getElementById('al-pre-loader');
    if (pre) pre.style.display = 'none';
    activeLoader?.done();
    const curtain = document.querySelector('.al-loader-curtain');
    if (curtain) {
      curtain.classList.add('al-ld-done');
      curtain.style.pointerEvents = 'none';
    }
  };
  const loaderFailsafe = setTimeout(dismissAllLoaders, isMobile ? 4500 : 9000);

  let giBake = null;
  let contactManifest = null;
  let props = null;
  try {
    const [giRes, manifestRes, propsRes] = await Promise.allSettled([
      loadGIBakeV2(GI_BASE_URL, {
        THREE,
        onProgress: (d, t) => {
          giDone = d;
          giTotal = t;
          updateLoaderText();
        },
      }),
      fetchJSONQueued(`${GI_BASE_URL}/contact_manifest.json`)
        .catch(() => null)
        .then((m) => {
          manifestDone = 1;
          updateLoaderText();
          return m;
        }),
      loadCosmodromeProps(materials, {
        progressiveMobile: isMobile,
        onSecondaryLoaded: () => {
          scene.updateMatrixWorld(true);
          renderer.shadowMap.needsUpdate = true;
        },
        onProgress: (d, t) => {
          glbDone = d;
          glbTotal = t;
          updateLoaderText();
        },
      }),
    ]);
    await Promise.race([
      materials.texturesReady.catch(() => {}),
      new Promise((r) => setTimeout(r, isMobile ? 1400 : 3200)),
    ]);

    giBake = giRes.status === 'fulfilled' ? giRes.value : null;
    contactManifest = manifestRes.status === 'fulfilled' ? manifestRes.value : null;
    props = propsRes.status === 'fulfilled' ? propsRes.value : null;
  } finally {
    clearTimeout(loaderFailsafe);
  }

  if (props) {
    propsRef = props;
    scene.add(props.group);
  }
  if (giBake) {
    materials.bindGIBake(giBake);
    water.bindGIBake(giBake);
  }
  applyAtmosphere('steppe');

  let contactBindStats = { boundVerts: 0, boundPrims: 0 };
  if (props && giBake?.contactAO && contactManifest) {
    contactBindStats = props.bindContactAO(giBake.contactAO, contactManifest);
  }

  // Bake our crisp 4096x4096 PCFSoftShadowMap now that all architecture & Blender GLB props are loaded!
  activeLoader.setProgress(0.98, 'Baking hangar shadows…');
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;

  // Resize handler syncing drawing-buffer resolution into post, water & Afterlight materials
  const drawSize = new THREE.Vector2();
  const handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);

  const clock = new THREE.Clock();
  let elapsed = 0;
  let manualCameraOverride = false;

  function renderOneFrame(dt) {
    elapsed += dt;
    if (!manualCameraOverride) {
      if (autoTourActive) {
        updateAutoTour(dt);
      } else {
        ui.update(dt);
      }
    }
    wireSweep.update(dt, elapsed);
    wireBtn.classList.toggle('active', wireSweep.active);

    lights.update(elapsed);
    props?.update(elapsed, camera.position);
    volumetrics.update(elapsed);
    audio.update();

    renderer.getDrawingBufferSize(drawSize);
    updateAfterlightMaterials(materials.afterlightMats, {
      time: elapsed,
      giIntensity,
      splitX,
      wetStrength,
      width: drawSize.x,
      height: drawSize.y,
    });

    // High-Res 4x MSAA Planar Mirror Reflections in Flooded Flame Trench + Floor Puddles!
    water.renderReflections(scene, camera, arch.floorMeshes, {
      time: elapsed,
      giIntensity,
      splitX,
    });

    // Final RGBA16F HDR 4x MSAA + Bloom + Optional Macro Bokeh DoF + AgX + Clamped Unsharp Mask!
    post.render(dt, scene, camera);
    // Zero-Mutation Aerospace CAD Wireframe Sweep (zero GPU cost when idle!)
    wireSweep.render();
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
    renderOneFrame(dt);
  }

  // Immediate crisp first frame & shadow bake before revealing live hangar!
  renderOneFrame(0.016);
  dismissAllLoaders();
  materials.texturesReady.then(() => { renderer.shadowMap.needsUpdate = true; }).catch(() => {});
  animate();

  // Clean verification & inspection handle
  window.__COSMODROME_V2__ = {
    ready: true,
    camera,
    scene,
    renderer,
    post,
    wireSweep,
    ui,
    giMeta: giBake?.meta ?? null,
    contactBindStats,
    atlasStats: arch.atlasStats,
    getGroundHeight: getCosmodromeGroundHeight,
    getLastFootstepSurface: () => lastFootstepSurface,
    setAtmosphere: (id) => { applyAtmosphere(id); renderOneFrame(0.016); },
    setAutoTour: (active, stopIdx = null, progress = 0.0) => {
      manualCameraOverride = false;
      setAutoTour(active, stopIdx);
      if (active && Number.isFinite(progress)) {
        const stop = COSMODROME_TOUR_STOPS[tourStopIdx];
        tourStopElapsed = Math.max(0, Math.min(0.99, progress)) * stop.duration;
      }
      renderOneFrame(0.016);
    },
    setWireProgress: (p) => {
      wireSweep.setProgress(p);
      wireBtn.classList.toggle('active', wireSweep.active);
      renderOneFrame(0.016);
    },
    triggerWireSweep: () => {
      wireSweep.triggerSweep();
      wireBtn.classList.toggle('active', wireSweep.active);
      renderOneFrame(0.016);
    },
    setChromeVisible: (vis) => { setHudHidden(!vis); renderOneFrame(0.016); },
    setViewpoint: (idx) => { manualCameraOverride = false; setAutoTour(false); ui.setViewpoint(idx); renderOneFrame(0.016); },
    setCamera: (pos, lookAt, fov = 52) => {
      manualCameraOverride = true;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.set(pos[0], pos[1], pos[2]);
      camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
      camera.updateMatrixWorld(true);
      renderOneFrame(0.016);
    },
    releaseCamera: () => { manualCameraOverride = false; ui.syncFootFromCamera(false); },
    setMode: (m) => { if (m !== 'entry') setAutoTour(false); ui.setMode(m, false); renderOneFrame(0.016); },
    setSplitX: (x) => { ui.setSplitX(x); renderOneFrame(0.016); },
    setFocalLength: (mm) => { ui.setFocalLength(mm); renderOneFrame(0.016); },
    setAperture: (f) => { ui.setAperture(f); renderOneFrame(0.016); },
    setFocusDist: (d) => { ui.state.focusDist = d; post.setOptions({ focusDist: d }); renderOneFrame(0.016); },
    setExposureEV: (ev) => { ui.setExposureEV(ev); renderOneFrame(0.016); },
    renderNow: () => renderOneFrame(0.016),
  };

  // Standard Afterlight v3 Director QA hook for automated multi-angle / wire / atmosphere audits
  window.__AFTERLIGHT_DIRECTOR__ = {
    goToView: (idx) => {
      if (idx < COSMODROME_VIEWPOINTS.length) {
        window.__COSMODROME_V2__.setViewpoint(idx);
      } else {
        window.__COSMODROME_V2__.setAutoTour(true, idx - COSMODROME_VIEWPOINTS.length, 0.45);
      }
    },
    setAutoTour: (on, stopIdx = null) => window.__COSMODROME_V2__.setAutoTour(on, stopIdx),
    setAtmosphere: (id) => window.__COSMODROME_V2__.setAtmosphere(id),
    setWireProgress: (p) => window.__COSMODROME_V2__.setWireProgress(p),
    setHudVisible: (vis) => window.__COSMODROME_V2__.setChromeVisible(vis),
  };
}

init().catch((err) => {
  console.error('[Cosmodrome Bay 4 v2] Fatal initialization error:', err);
  activeLoader?.setError(`Init Error: ${err?.message ?? err}`);
});
