// temple-of-time/main.js — Next-Gen Afterlight + Blender AAA Flagship Rebuild of TEMPLE OF TIME
// Engine Stack:
//   - Shared Afterlight WebGL2 Core (round-edge, afterlight-material, afterlight-post, universal-camera, scree-cloth)
//   - 10-Thread C++20 5-Bounce GI v2 (2048x2048 dual-layer lightmaps + 32x20x44 6-face ambient cube + 387K per-vertex Contact AO)
//   - 16 Cycles-Verified Blender 4.5 .glb Hero Assets + 40 High-Res .webp PBR Maps
//   - Live Half-Res HDR Planar Mirror Reflections in Organic Checkerboard Marble Rainwater Puddles
//   - Restrained Volumetric Cathedral God-Rays, 4,000 Scree Pieces, 6 Verlet Hyrule Banners & Cathedral Web Audio

import * as THREE from 'three';
import { loadGIBakeV2 } from '../tools/gi-baker/gi_loader_v2.js';
import { fetchJSONQueued } from '../engine/afterlight/net-queue.js';
import { updateAfterlightMaterials } from '../engine/afterlight/afterlight-material.js';
import { createAfterlightPost } from '../engine/afterlight/afterlight-post.js';
import { createUniversalCameraUI } from '../engine/afterlight/universal-camera.js';

import {
  SUN_DIR,
  TEMPLE_LAYOUT,
  TEMPLE_VIEWPOINTS,
  WALK_BOUNDS,
  CANDLE_LIGHT_POSITIONS,
} from './layout.js';
import { createTempleMaterials } from './materials.js';
import { buildTempleArchitecture } from './architecture.js';
import { loadTempleProps } from './props.js';
import { createPlanarReflector } from './water.js';
import { createTempleVolumetrics } from './volumetrics.js';
import { createTempleAudio } from './audio.js';

const GI_BASE_URL = './assets/temple-v2/gi';

// ============================================================================
// Golden-Hour Cathedral Sky Dome + PMREM Environment Map
// ============================================================================
function createSkyAndIBL(renderer, skyTexture) {
  const skyGeo = new THREE.SphereGeometry(95, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: skyTexture },
      uSunDir: { value: new THREE.Vector3(...SUN_DIR) },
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
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        // Panoramic sky dome mapping rotated so golden sunset glow aligns with SUN_DIR!
        float az = atan(d.x, -d.z); // 0 along -Z (North apse)
        float u = fract((az - 0.55) / 6.2831853 + 0.5);
        float v = clamp(d.y * 0.92 + 0.14, 0.02, 0.98);
        vec3 sky = texture2D(tSky, vec2(u, v)).rgb;
        // Boost golden HDR sky luminance & sun halo seen through collapsed vault breach & shattered lancets
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        vec3 sunGlow = vec3(2.8, 1.95, 0.95) * pow(sunDot, 22.0) + vec3(6.5, 4.8, 2.6) * pow(sunDot, 220.0);
        vec3 col = sky * 1.55 + sunGlow;
        // Ground below horizon stays deep warm charcoal stone
        col = mix(vec3(0.06, 0.055, 0.048), col, smoothstep(-0.08, 0.05, d.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'GoldenCathedralSky';
  skyDome.renderOrder = -10;

  // Build crisp PMREM environment for Master Sword steel, gold relief, iron & wet marble reflections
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
          vec3 col = mix(vec3(0.06, 0.055, 0.05), vec3(0.18, 0.24, 0.36), smoothstep(0.35, 0.9, h));
          // Warm cathedral apse window & golden breach highlights in specular IBL
          float sunD = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(1.8, 1.35, 0.72) * pow(sunD, 10.0);
          float roseD = max(dot(d, normalize(vec3(0.0, 0.35, -0.94))), 0.0);
          col += vec3(0.95, 0.72, 0.36) * pow(roseD, 14.0);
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

  return { skyDome, envMap: envRT.texture, dispose: () => { skyGeo.dispose(); skyMat.dispose(); envRT.dispose(); } };
}

// ============================================================================
// Lighting Setup (4096² PCFSoftShadowMap Sun aligned 1:1 with C++ GI + Candles)
// ============================================================================
function createCathedralLights(scene, isMobile = false) {
  // Primary Golden-Hour Afternoon Sun (exact match to C++ GI v2 SUN_DIR!)
  const sunLight = new THREE.DirectionalLight(0xffd896, 5.65);
  sunLight.position.set(SUN_DIR[0] * 38, SUN_DIR[1] * 38, SUN_DIR[2] * 38 - 4.0);
  sunLight.target.position.set(0.0, 1.0, -4.0);
  sunLight.castShadow = true;
  const shadowRes = isMobile ? 2048 : 4096;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 6.0;
  sunLight.shadow.camera.far = 78.0;
  sunLight.shadow.camera.left = -22.0;
  sunLight.shadow.camera.right = 22.0;
  sunLight.shadow.camera.top = 24.0;
  sunLight.shadow.camera.bottom = -20.0;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.045;
  sunLight.shadow.radius = 2.0;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Ultra-restrained hemisphere fallback (only visible when GI is split-wiped OFF so Direct-vs-GI contrast shines!)
  const hemiLight = new THREE.HemisphereLight(0x526b92, 0x261f18, 0.22);
  scene.add(hemiLight);

  // Subtle localized candlelight PointLights on chandeliers & chancel candelabras
  const candleLights = [];
  for (let i = 0; i < CANDLE_LIGHT_POSITIONS.length; i++) {
    const cfg = CANDLE_LIGHT_POSITIONS[i];
    const pt = new THREE.PointLight(cfg.color, cfg.intensity, cfg.distance, 1.85);
    pt.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    pt.castShadow = false;
    scene.add(pt);
    candleLights.push({ light: pt, baseIntensity: cfg.intensity, phase: i * 1.91 });
  }

  function update(time) {
    for (let i = 0; i < candleLights.length; i++) {
      const c = candleLights[i];
      const flick = 1.0 + 0.085 * Math.sin(time * 7.8 + c.phase) + 0.05 * Math.cos(time * 13.4 + c.phase * 1.6);
      c.light.intensity = c.baseIntensity * flick;
    }
  }

  return { sunLight, hemiLight, candleLights, update };
}

// ============================================================================
// Floor Height & Simple Architectural Obstacle Constraint for Walking Mode
// ============================================================================
function constrainWalkPosition(pos) {
  const L = TEMPLE_LAYOUT;
  pos.x = Math.max(WALK_BOUNDS.minX, Math.min(WALK_BOUNDS.maxX, pos.x));
  pos.z = Math.max(WALK_BOUNDS.minZ, Math.min(WALK_BOUNDS.maxZ, pos.z));

  // Keep camera smoothly elevated over chancel steps & upper dais when walking on foot
  let floorY = 0.0;
  if (pos.z < -10.8 && Math.abs(pos.x) < 5.6) {
    const tLower = Math.max(0, Math.min(1, (-10.8 - pos.z) / 1.15));
    floorY = tLower * L.lowerChancelY;
  }
  const dDais = Math.hypot(pos.x / 3.85, (pos.z + 16.6) / 3.55);
  if (dDais < 1.0) {
    const tUpper = Math.max(0, Math.min(1, (1.0 - dDais) / 0.22));
    floorY = Math.max(floorY, L.lowerChancelY + tUpper * (L.upperDaisY - L.lowerChancelY));
  }
  const minEyeY = floorY + 1.15;
  if (pos.y < minEyeY) pos.y = minEyeY;
  if (pos.y > WALK_BOUNDS.maxY) pos.y = WALK_BOUNDS.maxY;

  // Soft circular push-out around Master Sword Pedestal so player never clips inside the blade
  const dx = pos.x - 0.0;
  const dz = pos.z - (-16.6);
  const dist = Math.hypot(dx, dz);
  const minR = 1.85;
  if (dist < minR && dist > 1e-4) {
    pos.x = (dx / dist) * minR;
    pos.z = -16.6 + (dz / dist) * minR;
  }
}

// ============================================================================
// Main Bootstrap
// ============================================================================
async function init() {
  const canvas = document.getElementById('temple-canvas');
  const loaderEl = document.getElementById('temple-loader');
  const loaderText = document.getElementById('temple-loader-text');

  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const defaultSharpness = isMobile ? 0.45 : 0.72;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // MSAA happens inside RGBA16F HDR target of createAfterlightPost() on desktop!
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Enables crisp clean PNG captures!
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2.0));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // Static sun + static cathedral: crisp shadow map updated on load!

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0a08);

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.18, 165);
  const vp0 = TEMPLE_VIEWPOINTS[0];
  camera.position.set(vp0.position[0], vp0.position[1], vp0.position[2]);
  camera.lookAt(vp0.lookAt[0], vp0.lookAt[1], vp0.lookAt[2]);

  // Unified live streaming progress tracker (textures + GI v2 + contact manifest + 16 GLBs)
  let giDone = 0, giTotal = 6;
  let glbDone = 0, glbTotal = 16;
  let texDone = 0, texTotal = 0;
  let manifestDone = 0;
  const updateLoaderText = () => {
    if (!loaderText) return;
    const done = giDone + glbDone + texDone + manifestDone;
    const total = giTotal + glbTotal + texTotal + 1;
    loaderText.textContent = `Loading assets ${Math.min(done, total)}/${total}…`;
  };

  // 1. Initialize Afterlight PBR Materials, Sky Dome, IBL, Lighting, Volumetrics & Water Reflector
  const materials = createTempleMaterials(renderer, null, {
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

  const lights = createCathedralLights(scene, isMobile);
  const arch = buildTempleArchitecture(materials);
  scene.add(arch.group);

  const reflector = createPlanarReflector(renderer, { waterY: 0.0, scale: isMobile ? 0.38 : 0.5, isMobile });
  materials.setPlanarReflect(reflector.texture);

  const volumetrics = createTempleVolumetrics(renderer);
  scene.add(volumetrics.group);

  const audio = createTempleAudio();

  // 2. HalfFloat RGBA16F HDR Post-Processing (ACES Filmic, Anti-Flicker Stable Exposure, Clamped Unsharp)
  const post = createAfterlightPost(renderer, scene, camera, {
    isMobile,
    exposureEV: 0.42,
    autoExposure: false,
    bloomStrength: 0.17,
    bloomThreshold: 1.25,
    bloomKnee: 0.45,
    lensDirtStrength: 0.18,
    splitToneStrength: 0.36,
    sharpness: defaultSharpness,
    grainStrength: isMobile ? 0.010 : 0.014,
    vignetteStrength: 0.30,
    msaaSamples: isMobile ? 0 : 4,
  });

  // 3. Zero-Chrome Full-Bleed Universal Camera UI (NO giant modal box on load!)
  let giIntensity = 1.0;
  let splitX = 0.0;
  let wetStrength = 1.0;

  const ui = createUniversalCameraUI({
    canvas,
    renderer,
    scene,
    camera,
    post,
    title: 'Temple of Time',
    subtitle: 'Afterlight · 5-Bounce C++ GI v2',
    archiveHref: './index.html',
    initialMode: 'entry',
    exploreFov: 52,
    moveSpeed: 4.5,
    flyMode: true,
    exposureEV: 0.42,
    sharpness: defaultSharpness,
    giEnabled: true,
    splitX: 0.0,
    lightShafts: true,
    reflections: true,
    audioEnabled: false,
    viewpoints: TEMPLE_VIEWPOINTS,
    bounds: WALK_BOUNDS,
    constrainPosition: constrainWalkPosition,
    onGiToggle: (enabled) => {
      giIntensity = enabled ? 1.0 : 0.0;
    },
    onGiWipeChange: (val) => {
      splitX = val;
    },
    onLightShaftsToggle: (enabled) => {
      volumetrics.setEnabled(enabled);
    },
    onReflectionsToggle: (enabled) => {
      reflector.setEnabled(enabled);
      wetStrength = enabled ? 1.0 : 0.0;
      materials.setPlanarReflect(enabled ? reflector.texture : null);
    },
    onAudioToggle: (enabled) => {
      if (enabled) {
        audio.ensureUnlocked();
        if (audio.muted) audio.toggleMute();
        if (!audio.musicEnabled) audio.toggleMusic();
      } else {
        if (!audio.muted) audio.toggleMute();
      }
    },
    onModeChange: (mode) => {
      if (mode === 'explore') {
        audio.ensureUnlocked();
      }
    },
  });

  // Interactive [E] Song of Time Sacred Resonance near the Master Sword Pedestal!
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE') {
      audio.playSongOfTimeResonance();
    }
  });

  // 4. Queued 503-Proof Load: 2048² 5-Bounce C++ GI v2 Assets + Contact Manifest + All 16 Blender .glb Models!
  const [giBake, contactManifest, props] = await Promise.all([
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
    loadTempleProps(materials, {
      onProgress: (d, t) => {
        glbDone = d;
        glbTotal = t;
        updateLoaderText();
      },
    }),
  ]);
  await materials.texturesReady;

  scene.add(props.group);
  materials.bindGIBake(giBake);

  let contactBindStats = { boundVerts: 0, boundPrims: 0 };
  if (giBake.contactAO && contactManifest) {
    contactBindStats = props.bindContactAO(giBake.contactAO, contactManifest);
  }

  // Render our crisp 4096x4096 PCFSoftShadowMap now that all architecture & 16 Blender GLBs are in place!
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;

  if (loaderEl) {
    loaderEl.classList.add('fade-out');
    setTimeout(() => loaderEl.remove(), 550);
  }

  // Resize handler syncing drawing-buffer resolution into post, reflector & Afterlight materials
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
    if (!manualCameraOverride) ui.update(dt);
    lights.update(elapsed);
    props.update(elapsed, camera.position);
    volumetrics.update(elapsed);
    audio.update(dt);

    renderer.getDrawingBufferSize(drawSize);
    updateAfterlightMaterials(materials.afterlightMats, {
      time: elapsed,
      giIntensity,
      splitX,
      wetStrength,
      width: drawSize.x,
      height: drawSize.y,
    });

    // Update live HDR planar mirror reflections in the organic nave rainwater puddles!
    if (reflector.enabled) {
      reflector.render(scene, camera, arch.floorMeshes);
    }

    // Final RGBA16F HDR MSAA + Bloom + Optional 35mm DoF + ACES Filmic + Clamped Unsharp Mask!
    post.render(dt, scene, camera);
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
    renderOneFrame(dt);
  }
  // Force one immediate crisp first frame & shadow bake before starting loop
  renderOneFrame(0.016);
  animate();

  // Clean verification & inspection handle
  window.__TEMPLE_V2__ = {
    ready: true,
    camera,
    scene,
    renderer,
    post,
    ui,
    giMeta: giBake.meta,
    contactBindStats,
    atlasStats: arch.atlasStats,
    setViewpoint: (idx) => { manualCameraOverride = false; ui.setViewpoint(idx); renderOneFrame(0.016); },
    setCamera: (pos, lookAt, fov = 52) => {
      manualCameraOverride = true;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.set(pos[0], pos[1], pos[2]);
      camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
      camera.updateMatrixWorld(true);
      renderOneFrame(0.016);
    },
    releaseCamera: () => { manualCameraOverride = false; },
    setMode: (m) => { ui.setMode(m, false); renderOneFrame(0.016); },
    setSplitX: (x) => { ui.setSplitX(x); renderOneFrame(0.016); },
    setFocalLength: (mm) => { ui.setFocalLength(mm); renderOneFrame(0.016); },
    setAperture: (f) => { ui.setAperture(f); renderOneFrame(0.016); },
    setFocusDist: (d) => { ui.state.focusDist = d; post.setOptions({ focusDist: d }); renderOneFrame(0.016); },
    setExposureEV: (ev) => { ui.setExposureEV(ev); renderOneFrame(0.016); },
    renderNow: () => renderOneFrame(0.016),
  };
}

init().catch((err) => {
  console.error('[Temple of Time v2] Fatal initialization error:', err);
  const el = document.getElementById('temple-loader-text');
  if (el) el.textContent = `Init Error: ${err?.message ?? err}`;
});
