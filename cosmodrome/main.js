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

import {
  SUN_DIR,
  COSMODROME_LAYOUT,
  COSMODROME_VIEWPOINTS,
  WALK_BOUNDS,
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
        // Align golden afternoon steppe glow on right side of panorama with +X/+Z SUN_DIR!
        float az = atan(d.z, d.x);
        float u = fract(az / 6.2831853 + 0.72);
        float v = clamp(d.y * 0.92 + 0.10, 0.02, 0.98);
        vec3 sky = texture2D(tSky, vec2(u, v)).rgb;

        // Crisp HDR afternoon steppe solar corona & cobalt-blue zenith visible through shattered skylight!
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        vec3 sunGlow = vec3(2.4, 1.72, 0.92) * pow(sunDot, 22.0) + vec3(6.2, 4.6, 2.5) * pow(sunDot, 220.0);
        vec3 col = sky * 1.38 + sunGlow;

        // Deep arid Baikonur steppe earth below horizon
        col = mix(vec3(0.08, 0.07, 0.055), col, smoothstep(-0.08, 0.04, d.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'KazakhstanSteppeSky';
  skyDome.renderOrder = -10;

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

  function update(time) {
    // Subtle aged fluorescent/sodium ballast hum on one West catwalk lamp
    for (let i = 0; i < accentLights.length; i++) {
      const a = accentLights[i];
      const hum = 1.0 + 0.03 * Math.sin(time * 5.2 + a.phase);
      a.light.intensity = a.baseIntensity * hum;
    }
  }

  return { sunLight, hemiLight, accentLights, update };
}

// ============================================================================
// Hangar Walk / Fly Position Constraint (keeps player inside hangar & out of booster core)
// ============================================================================
function constrainWalkPosition(pos) {
  const L = COSMODROME_LAYOUT;
  pos.x = Math.max(WALK_BOUNDS.minX, Math.min(WALK_BOUNDS.maxX, pos.x));
  pos.y = Math.max(WALK_BOUNDS.minY, Math.min(WALK_BOUNDS.maxY, pos.y));
  pos.z = Math.max(WALK_BOUNDS.minZ, Math.min(WALK_BOUNDS.maxZ, pos.z));

  // Soft cylindrical push-out around the 24m orbital booster hull so player never clips inside it
  const bz = L.boosterPos[2];
  if (pos.z > bz - 12.6 && pos.z < bz + 12.6) {
    const dy = pos.y - 3.98;
    const dx = pos.x - 0.0;
    const r = Math.hypot(dx, dy);
    const minR = 2.65;
    if (r < minR && r > 1e-4) {
      pos.x = (dx / r) * minR;
      pos.y = Math.max(WALK_BOUNDS.minY, 3.98 + (dy / r) * minR);
    }
  }
}

// ============================================================================
// Main Bootstrap
// ============================================================================
async function init() {
  const canvas = document.getElementById('cosmodrome-canvas');
  const loaderEl = document.getElementById('cosmodrome-loader');
  const loaderText = document.getElementById('cosmodrome-loader-text');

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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2.0));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // Static sun + static hangar: shadow map rendered once after GLB load!

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0b0d);

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.18, 185);
  const vp0 = COSMODROME_VIEWPOINTS[0];
  camera.position.set(vp0.position[0], vp0.position[1], vp0.position[2]);
  camera.lookAt(vp0.lookAt[0], vp0.lookAt[1], vp0.lookAt[2]);

  // Unified live streaming progress tracker
  let giDone = 0, giTotal = 6;
  let glbDone = 0, glbTotal = 11;
  let texDone = 0, texTotal = 0;
  let manifestDone = 0;
  const updateLoaderText = () => {
    if (!loaderText) return;
    const done = giDone + glbDone + texDone + manifestDone;
    const total = giTotal + glbTotal + texTotal + 1;
    loaderText.textContent = `Loading assets ${Math.min(done, total)}/${total}…`;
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

  // 2. HalfFloat RGBA16F HDR Post-Processing (ACES Filmic, Anti-Flicker Exposure, Clamped Unsharp)
  const post = createAfterlightPost(renderer, scene, camera, {
    isMobile,
    exposureEV: 0.56,
    autoExposure: false,
    bloomStrength: 0.16,
    bloomThreshold: 1.32,
    bloomKnee: 0.44,
    lensDirtStrength: 0.18,
    splitToneStrength: 0.38,
    sharpness: defaultSharpness,
    grainStrength: isMobile ? 0.010 : 0.015,
    vignetteStrength: 0.28,
    msaaSamples: isMobile ? 0 : 4,
  });

  // 3. Zero-Chrome Full-Bleed Universal Camera UI (NO opaque modal box, NO pill clutter!)
  let giIntensity = 1.48;
  let splitX = 0.0;
  let wetStrength = 1.0;
  let audioActive = false;

  const ui = createUniversalCameraUI({
    canvas,
    renderer,
    scene,
    camera,
    post,
    title: 'Cosmodrome Bay 4',
    subtitle: 'Afterlight · 5-Bounce C++ GI v2',
    archiveHref: './index.html',
    initialMode: 'entry',
    exploreFov: 52,
    moveSpeed: 5.2,
    flyMode: true,
    exposureEV: 0.56,
    sharpness: defaultSharpness,
    giEnabled: true,
    splitX: 0.0,
    lightShafts: true,
    reflections: true,
    audioEnabled: false,
    viewpoints: COSMODROME_VIEWPOINTS,
    bounds: WALK_BOUNDS,
    constrainPosition: constrainWalkPosition,
    onGiToggle: (enabled) => {
      giIntensity = enabled ? 1.48 : 0.0;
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
      if (mode === 'explore' && audioActive) {
        audio.init();
      }
    },
  });

  // 4. Queued 503-Proof Load: 2048² 5-Bounce C++ GI v2 Assets + Contact Manifest + All 10 Blender .glb Models + Ivy!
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
    loadCosmodromeProps(materials, {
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
  water.bindGIBake(giBake);

  let contactBindStats = { boundVerts: 0, boundPrims: 0 };
  if (giBake.contactAO && contactManifest) {
    contactBindStats = props.bindContactAO(giBake.contactAO, contactManifest);
  }

  // Bake our crisp 4096x4096 PCFSoftShadowMap now that all architecture & Blender GLB props are loaded!
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;

  if (loaderEl) {
    loaderEl.classList.add('fade-out');
    setTimeout(() => loaderEl.remove(), 550);
  }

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
  const lastCamPos = camera.position.clone();
  let stepAccum = 0;

  function renderOneFrame(dt) {
    elapsed += dt;
    if (!manualCameraOverride) ui.update(dt);
    lights.update(elapsed);
    props.update(elapsed, camera.position);
    volumetrics.update(elapsed);
    audio.update();

    // Subtle surface-aware footsteps while exploring on foot (catwalk steel vs wet concrete)
    if (audioActive && ui.getMode() === 'explore') {
      const moved = camera.position.distanceTo(lastCamPos);
      if (moved > 0.002 && moved < 2.5) {
        stepAccum += moved;
        if (stepAccum > 2.25) {
          stepAccum = 0;
          const onCatwalk = camera.position.y > 6.5 && Math.abs(camera.position.x) > 9.0;
          const nearPuddle = camera.position.y < 2.8 && camera.position.x > 3.5 && Math.abs(camera.position.z) < 7.5;
          audio.playFootstep(onCatwalk ? 'steel_catwalk' : nearPuddle ? 'puddle' : 'concrete');
        }
      }
    }
    lastCamPos.copy(camera.position);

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

    // Final RGBA16F HDR 4x MSAA + Bloom + Optional 35mm DoF + ACES Filmic + Clamped Unsharp Mask!
    post.render(dt, scene, camera);
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
    renderOneFrame(dt);
  }

  // Immediate crisp first frame & shadow bake before starting loop
  renderOneFrame(0.016);
  animate();

  // Clean verification & inspection handle
  window.__COSMODROME_V2__ = {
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
  console.error('[Cosmodrome Bay 4 v2] Fatal initialization error:', err);
  const el = document.getElementById('cosmodrome-loader-text');
  if (el) el.textContent = `Init Error: ${err?.message ?? err}`;
});
