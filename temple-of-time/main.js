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
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import { getSavedQualityTier, getRecommendedPixelRatio } from '../engine/afterlight/minimal-hud.js';

import {
  SUN_DIR,
  TEMPLE_LAYOUT,
  TEMPLE_VIEWPOINTS,
  WALK_BOUNDS,
  WET_PATCHES,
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
          // Warm cathedral apse window, golden breach & front-left silver specular studio bounce for Master Sword steel!
          float sunD = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(1.8, 1.35, 0.72) * pow(sunD, 10.0);
          float roseD = max(dot(d, normalize(vec3(0.0, 0.35, -0.94))), 0.0);
          col += vec3(0.95, 0.72, 0.36) * pow(roseD, 14.0);
          float steelFillD = max(dot(d, normalize(vec3(-0.46, 0.24, 0.85))), 0.0);
          col += vec3(0.88, 0.96, 1.12) * pow(steelFillD, 6.0);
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
// Lighting Setup (Adaptive Balanced 60 FPS / Ultra 4096² PCFSoftShadowMap Sun + Candles)
// ============================================================================
function createCathedralLights(scene, renderer, isMobile = false, quality = 'balanced') {
  let currentQuality = quality === 'ultra' ? 'ultra' : 'balanced';
  const isUltra = currentQuality === 'ultra';
  // Primary Golden-Hour Afternoon Sun (exact match to C++ GI v2 SUN_DIR!)
  const sunLight = new THREE.DirectionalLight(0xffd68e, 7.15);
  sunLight.position.set(SUN_DIR[0] * 38, SUN_DIR[1] * 38, SUN_DIR[2] * 38 - 4.0);
  sunLight.target.position.set(0.0, 1.0, -4.0);
  sunLight.castShadow = true;
  const shadowRes = isMobile ? 1024 : (isUltra ? 4096 : 2048);
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 6.0;
  sunLight.shadow.camera.far = 78.0;
  sunLight.shadow.camera.left = -22.0;
  sunLight.shadow.camera.right = 22.0;
  sunLight.shadow.camera.top = 24.0;
  sunLight.shadow.camera.bottom = -20.0;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.045;
  sunLight.shadow.radius = 2.4;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Dedicated Oblique Golden Sanctuary Key Light streaming from the upper-right Rose Window arch!
  // In Balanced 60 FPS, baked 5-bounce C++ GI + 387K Contact AO + sunLight 2048² shadows already carve crisp pedestal relief;
  // in Ultra, swordSpot adds a dedicated 2048² secondary spotlight shadow map!
  const swordSpot = new THREE.SpotLight(0xffdc8e, 162.0, 19.0, 0.36, 0.42, 1.40);
  swordSpot.position.set(3.45, 8.95, -17.65);
  swordSpot.target.position.set(-0.15, 1.38, -16.40);
  swordSpot.castShadow = !isMobile && isUltra;
  if (!isMobile) {
    swordSpot.shadow.mapSize.set(2048, 2048);
    swordSpot.shadow.camera.near = 2.4;
    swordSpot.shadow.camera.far = 16.5;
    swordSpot.shadow.bias = -0.00016;
    swordSpot.shadow.normalBias = 0.006;
    swordSpot.shadow.radius = 1.45;
    swordSpot.shadow.camera.updateProjectionMatrix();
  }
  scene.add(swordSpot);
  scene.add(swordSpot.target);

  // Consolidated high-impact Master Sword steel rim + burnished-gold Triforce key
  // (Balanced 60 FPS uses 1 balanced warm-silver sanctuary rim + 4 flickering candles = 5 PointLights total;
  //  Ultra restores full separate steel rim, Triforce key, Darunia accent, sage bounces & 3 stained-glass projectors!)
  const ultraOnlyLights = [];
  const bladeRimCool = new THREE.PointLight(0xdbe8ff, 7.2, 4.4, 1.85);
  bladeRimCool.position.set(-0.35, 3.15, -15.65);
  scene.add(bladeRimCool);

  const triforceKey = new THREE.PointLight(0xffd26a, 6.2, 3.2, 1.9);
  triforceKey.position.set(0.78, 2.38, -15.48);
  triforceKey.visible = isUltra;
  scene.add(triforceKey);
  ultraOnlyLights.push(triforceKey);

  // Warm molten-amber accent highlighting Fire Sage Darunia's East lancet window (Ultra-only)
  const daruniaKey = new THREE.PointLight(0xff8e3c, 8.5, 7.5, 1.8);
  daruniaKey.position.set(8.1, 4.4, -8.1);
  daruniaKey.visible = isUltra;
  scene.add(daruniaKey);
  ultraOnlyLights.push(daruniaKey);

  // Ultra-only extra shadow-casting Wind Waker Stained-Glass SpotLight.map Projectors + Apse rims
  const bladeSilverFill = new THREE.SpotLight(0xdcebff, 13.5, 3.8, 0.22, 0.60, 1.80);
  bladeSilverFill.position.set(-1.28, 3.45, -15.30);
  bladeSilverFill.target.position.set(0.0, 3.18, -16.6);
  bladeSilverFill.visible = isUltra;
  scene.add(bladeSilverFill);
  scene.add(bladeSilverFill.target);
  ultraOnlyLights.push(bladeSilverFill);

  const sageLightL = new THREE.PointLight(0x36e682, 3.4, 5.8, 2.0);
  sageLightL.position.set(-3.1, 4.4, -19.2);
  sageLightL.visible = isUltra;
  scene.add(sageLightL);
  const sageLightR = new THREE.PointLight(0x4298ff, 3.4, 5.8, 2.0);
  sageLightR.position.set(3.1, 4.4, -19.2);
  sageLightR.visible = isUltra;
  scene.add(sageLightR);
  ultraOnlyLights.push(sageLightL, sageLightR);

  let resolveProjectors;
  const projectorsReady = new Promise((r) => { resolveProjectors = r; });
  const glassProjImg = new Image();
  glassProjImg.crossOrigin = 'anonymous';
  glassProjImg.onload = () => {
    const specs = [
      { idx: 0, ox: -3.10, oy: 5.5, oz: -19.55, tx: -2.85, ty: 0.72, tz: -13.65, tint: 0x26f57e, int: 315 },
      { idx: 1, ox:  0.00, oy: 5.8, oz: -19.55, tx:  0.00, ty: 0.62, tz: -13.15, tint: 0xffd25e, int: 280 },
      { idx: 2, ox:  3.10, oy: 5.5, oz: -19.55, tx:  2.85, ty: 0.72, tz: -13.65, tint: 0x389cff, int: 325 },
    ];
    const pw = Math.floor(glassProjImg.width / 3);
    const ph = glassProjImg.height;
    specs.forEach((sp) => {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 256, 256);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(58, 242);
      ctx.lineTo(58, 102);
      ctx.quadraticCurveTo(58, 32, 128, 14);
      ctx.quadraticCurveTo(198, 32, 198, 102);
      ctx.lineTo(198, 242);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(glassProjImg, sp.idx * pw, 0, pw, ph, 56, 12, 144, 232);
      ctx.restore();
      const cookieTex = new THREE.CanvasTexture(cv);
      cookieTex.colorSpace = THREE.SRGBColorSpace;
      const proj = new THREE.SpotLight(sp.tint, sp.int, 19.0, 0.56, 0.36, 1.22);
      proj.position.set(sp.ox, sp.oy, sp.oz);
      proj.target.position.set(sp.tx, sp.ty, sp.tz);
      proj.map = cookieTex;
      proj.castShadow = !isMobile;
      if (proj.castShadow) {
        proj.shadow.mapSize.set(512, 512);
        proj.shadow.bias = -0.00035;
        proj.shadow.normalBias = 0.014;
        proj.shadow.camera.near = 1.2;
        proj.shadow.camera.far = 16.5;
        proj.shadow.camera.updateProjectionMatrix();
      }
      proj.visible = (currentQuality === 'ultra');
      scene.add(proj);
      scene.add(proj.target);
      ultraOnlyLights.push(proj);
    });
    if (renderer) renderer.shadowMap.needsUpdate = true;
    resolveProjectors();
  };
  glassProjImg.onerror = () => resolveProjectors();
  glassProjImg.src = './assets/temple-v2/tex/lancet_sage_glass.webp';

  // Deep shadow-trough hemisphere fill -> bold chiaroscuro cathedral contrast!
  const hemiLight = new THREE.HemisphereLight(0x3a4f70, 0x15110c, 0.095);
  scene.add(hemiLight);

  // Jewel-toned stained-glass light projection pools painting luminous mosaic caustics onto the checkered marble floor!
  const stainGroup = new THREE.Group();
  stainGroup.name = 'StainedGlassFloorProjections';
  stainGroup.userData.skipWireframe = true;
  const makeStainTex = (c0, c1, c2) => {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
    g.addColorStop(0.00, c0);
    g.addColorStop(0.45, c1);
    g.addColorStop(0.78, c2);
    g.addColorStop(1.00, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,0.48)';
    ctx.lineWidth = 5;
    for (let r = 34; r <= 96; r += 31) {
      ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2); ctx.stroke();
    }
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(128, 128);
      ctx.lineTo(128 + Math.cos(ang) * 116, 128 + Math.sin(ang) * 116);
      ctx.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const stainSpecs = [
    { pos: [ 0.0,  0.015, -5.8], size: [5.4, 7.6], rot: 0.0,  cols: ['rgba(255,222,118,0.42)', 'rgba(255,186,74,0.22)', 'rgba(82,192,255,0.08)'] },
    { pos: [-2.2,  0.015, -8.8], size: [3.2, 4.4], rot: 0.12, cols: ['rgba(68,242,148,0.36)', 'rgba(42,204,116,0.16)', 'rgba(24,140,86,0.05)'] },
    { pos: [ 2.2,  0.015, -8.8], size: [3.2, 4.4], rot: -0.12,cols: ['rgba(86,168,255,0.38)', 'rgba(58,128,238,0.18)', 'rgba(38,88,200,0.06)'] },
    { pos: [-5.6,  0.015,  2.6], size: [3.8, 4.8], rot: 0.28, cols: ['rgba(148,118,255,0.34)', 'rgba(88,142,255,0.18)', 'rgba(52,82,188,0.05)'] },
  ];
  stainSpecs.forEach((sp) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(sp.size[0], sp.size[1]),
      new THREE.MeshBasicMaterial({
        map: makeStainTex(sp.cols[0], sp.cols[1], sp.cols[2]),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    m.rotation.x = -Math.PI * 0.5;
    m.rotation.z = sp.rot;
    m.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    m.renderOrder = 3;
    stainGroup.add(m);
  });
  scene.add(stainGroup);

  // Warm flickering candlelight PointLights: 3 nave chandeliers + 1 primary chancel glow in Balanced (5 PointLights total!)
  // Ultra enables all 7 individual chandelier + candelabra braziers!
  const candleLights = [];
  for (let i = 0; i < CANDLE_LIGHT_POSITIONS.length; i++) {
    const cfg = CANDLE_LIGHT_POSITIONS[i];
    const isNaveChandelier = i < 3;
    const isPrimaryChancel = i === 3;
    const isUltraBrazier = i >= 4;
    const boostInt = isNaveChandelier ? cfg.intensity * 1.28 : (isPrimaryChancel ? cfg.intensity * 1.38 : cfg.intensity);
    const boostDist = isNaveChandelier ? cfg.distance * 1.18 : (isPrimaryChancel ? 14.5 : cfg.distance);
    const pt = new THREE.PointLight(cfg.color, boostInt, boostDist, 1.72);
    pt.position.set(isPrimaryChancel ? 0.0 : cfg.pos[0], cfg.pos[1] + (isPrimaryChancel ? 0.4 : 0), cfg.pos[2]);
    pt.castShadow = false;
    if (isUltraBrazier) {
      pt.visible = isUltra;
      ultraOnlyLights.push(pt);
    }
    scene.add(pt);
    candleLights.push({ light: pt, baseIntensity: boostInt, phase: i * 1.91 });
  }

  function setQuality(nextTier) {
    currentQuality = nextTier === 'ultra' ? 'ultra' : 'balanced';
    const u = currentQuality === 'ultra';
    swordSpot.castShadow = !isMobile && u;
    for (let i = 0; i < ultraOnlyLights.length; i++) {
      ultraOnlyLights[i].visible = u;
    }
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }

  function update(time) {
    for (let i = 0; i < candleLights.length; i++) {
      const c = candleLights[i];
      if (!c.light.visible) continue;
      const flick = 1.0 + 0.085 * Math.sin(time * 7.8 + c.phase) + 0.05 * Math.cos(time * 13.4 + c.phase * 1.6);
      c.light.intensity = c.baseIntensity * flick;
    }
  }

  return { sunLight, hemiLight, candleLights, projectorsReady, setQuality, update };
}

// ============================================================================
// Ground Elevation, Puddle Detection & Architectural Collisions for Walking Mode
// ============================================================================
function inOctagon(x, z, cx, cz, rx, rz) {
  const ax = Math.abs(x - cx) / rx;
  const az = Math.abs(z - cz) / rz;
  return Math.max(ax, az, (ax + az) * 0.70710678) <= 0.924;
}

function getTempleGroundHeight(x, z) {
  const L = TEMPLE_LAYOUT;
  let y = 0.0;

  // Subtle carved stone runner curbs bordering the side aisles at X = ±5.6
  if (z >= -11.4 && z <= 11.4 && Math.abs(Math.abs(x) - L.naveHalfWidth) <= 0.86) {
    y = 0.06;
  }

  // Lower Chancel 3 broad marble steps (Y = 0 -> 0.14 -> 0.28 -> 0.42) + main terrace
  if (Math.abs(x) <= 6.0 && z <= -10.80) {
    if (z <= -11.94) y = Math.max(y, L.lowerChancelY);
    else if (z <= -11.56 && Math.abs(x) <= 5.65) y = Math.max(y, 0.42);
    else if (z <= -11.18 && Math.abs(x) <= 5.65) y = Math.max(y, 0.28);
    else if (Math.abs(x) <= 5.65) y = Math.max(y, 0.14);
  }

  // Side aisle chancel returns (steps into north apse chapels at X = ±5.6..±9.4)
  if (Math.abs(x) > 5.6 && z <= -12.60) {
    if (z <= -13.58) y = Math.max(y, 0.42);
    else y = Math.max(y, 0.21);
  }

  // Upper Sacred Octagonal Dais holding Master Sword Pedestal (3 risers: 0.42 -> 0.56 -> 0.70 -> 0.84)
  if (z <= -12.8 && z >= -20.4 && Math.abs(x) <= 4.1) {
    if (inOctagon(x, z, 0.0, -16.6, 3.05, 2.82)) {
      y = Math.max(y, L.upperDaisY);
    } else if (inOctagon(x, z, 0.0, -16.6, 3.45, 3.18)) {
      y = Math.max(y, L.lowerChancelY + 0.28);
    } else if (inOctagon(x, z, 0.0, -16.6, 3.85, 3.55)) {
      y = Math.max(y, L.lowerChancelY + 0.14);
    }
  }

  return y;
}

function isInsideWetPatch(x, z) {
  for (let i = 0; i < WET_PATCHES.length; i++) {
    const [cx, cz, rx, rz] = WET_PATCHES[i];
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

const PEW_COLLIDERS = [
  // West cathedral oak pew rows
  [-4.75, -1.75,  8.8], [-4.75, -1.75,  6.4], [-4.75, -1.75,  4.0], [-4.68, -1.68,  1.6],
  [-4.75, -1.75, -0.8], [-4.75, -1.75, -3.2], [-4.75, -1.75, -5.6], [-4.75, -1.75, -8.0],
  // East cathedral oak pew rows
  [ 1.75,  4.75,  8.8], [ 1.75,  4.75,  6.4], [ 1.75,  4.75,  4.0], [ 1.65,  4.65,  1.6],
  [ 1.95,  4.95, -1.1], [ 1.65,  4.65, -3.9], [ 2.02,  5.02, -6.4], [ 1.75,  4.75, -8.4],
];

function constrainWalkPosition(pos) {
  const L = TEMPLE_LAYOUT;
  pos.x = Math.max(WALK_BOUNDS.minX, Math.min(WALK_BOUNDS.maxX, pos.x));
  pos.z = Math.max(WALK_BOUNDS.minZ, Math.min(WALK_BOUNDS.maxZ, pos.z));

  // Narrow inside North Apse sanctuary walls behind chancel arch
  if (pos.z < -13.9) {
    pos.x = Math.max(-5.45, Math.min(5.45, pos.x));
  }

  // Soft circular push-out around Master Sword Pedestal
  pushOutCircle(pos, 0.0, -16.6, 1.72);

  // Monumental Goddess Statue plinths flanking chancel stairs
  pushOutAABB(pos, -4.15 - 1.48, -4.15 + 1.48, -12.65 - 1.18, -12.65 + 1.18);
  pushOutAABB(pos,  4.15 - 1.48,  4.15 + 1.48, -12.65 - 1.18, -12.65 + 1.18);

  // Ten Gothic clustered nave piers
  for (let i = 0; i < L.pierZs.length; i++) {
    const pz = L.pierZs[i];
    pushOutCircle(pos, -L.naveHalfWidth, pz, 0.92);
    pushOutCircle(pos,  L.naveHalfWidth, pz, 0.92);
  }

  // Solid oak cathedral pew benches (leaves central nave mirror aisle & side aisles open!)
  for (let i = 0; i < PEW_COLLIDERS.length; i++) {
    const [x0, x1, pz] = PEW_COLLIDERS[i];
    pushOutAABB(pos, x0, x1, pz - 0.44, pz + 0.44);
  }
}

// ============================================================================
// Main Bootstrap
// ============================================================================
let activeLoader = null;

async function init() {
  const canvas = document.getElementById('temple-canvas');
  activeLoader = createGracefulLoader({
    title: 'Temple of Time',
    subtitle: '5-Bounce C++ GI · Blender 4.5',
    accent: '#f0c869',
    bg: '#0c0b09',
    bgMid: '#1a1611',
  });
  activeLoader.setStatus('Initializing cathedral renderer…');

  const isMobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
  const defaultSharpness = isMobile ? 0.45 : 0.72;
  let activeQuality = getSavedQualityTier();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // MSAA happens inside RGBA16F HDR target of createAfterlightPost()!
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Enables crisp clean PNG captures!
  });
  renderer.setPixelRatio(getRecommendedPixelRatio(activeQuality));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // Hardware WebGL2 PCF (2x faster than 9-tap PCFSoft per pixel!)
  renderer.shadowMap.autoUpdate = false; // Static sun + static cathedral: crisp shadow map updated on load!

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0a08);

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.18, 165);
  const vp0 = TEMPLE_VIEWPOINTS[0];
  camera.position.set(vp0.position[0], vp0.position[1], vp0.position[2]);
  camera.lookAt(vp0.lookAt[0], vp0.lookAt[1], vp0.lookAt[2]);

  // Unified live streaming progress tracker synced with Graceful Loading Curtain
  let giDone = 0, giTotal = 6;
  let glbDone = 0, glbTotal = 16;
  let texDone = 0, texTotal = 0;
  let manifestDone = 0;
  const updateLoaderText = () => {
    const done = giDone + glbDone + texDone + manifestDone;
    const total = Math.max(1, giTotal + glbTotal + texTotal + 1);
    const ratio = 0.12 + (Math.min(done, total) / total) * 0.84;
    activeLoader?.setProgress(ratio, `Streaming cathedral (${Math.min(done, total)}/${total})…`);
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

  const lights = createCathedralLights(scene, renderer, isMobile, activeQuality);
  const arch = buildTempleArchitecture(materials);
  scene.add(arch.group);

  const reflector = createPlanarReflector(renderer, { waterY: 0.0, scale: 0.35, quality: activeQuality, isMobile });
  materials.setPlanarReflect(reflector.texture);

  const volumetrics = createTempleVolumetrics(renderer);
  scene.add(volumetrics.group);

  const audio = createTempleAudio();

  // 2. HalfFloat RGBA16F HDR Post-Processing (AgX Punchy, Airtight NaN Firewall, 2x MSAA Balanced / 4x Ultra)
  const post = createAfterlightPost(renderer, scene, camera, {
    isMobile,
    quality: activeQuality,
    toneMapping: 'agx-punchy',
    exposureEV: 0.36,
    autoExposure: false,
    bloomStrength: 0.21,
    bloomThreshold: 1.12,
    bloomKnee: 0.45,
    lensDirtStrength: 0.22,
    splitToneStrength: 0.38,
    gradeWarmth: 0.06,
    gradeSaturation: 1.05,
    shadowLift: 0.008,
    chromaticAberration: 0.0007,
    sharpness: defaultSharpness,
    grainStrength: isMobile ? 0.010 : 0.014,
    vignetteStrength: 0.32,
    dofEnabled: false,
    dofMaxCoC: isMobile ? 14.0 : 20.0,
    dofBokehHighlight: 0.34,
  });

  function applyQualityTier(nextTier, nextDpr) {
    activeQuality = nextTier === 'ultra' ? 'ultra' : 'balanced';
    const dpr = typeof nextDpr === 'number' ? nextDpr : getRecommendedPixelRatio(activeQuality);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    post.setQuality(activeQuality);
    post.setSize(window.innerWidth, window.innerHeight);
    reflector.setQuality(activeQuality);
    lights.setQuality(activeQuality);
    if (activeQuality !== 'ultra' && ui?.getMode?.() !== 'camera') {
      post.setOptions({ dofEnabled: false });
    }
  }

  // 3. Zero-Chrome Full-Bleed Universal Camera UI (NO giant modal box on load!)
  let giIntensity = 1.0;
  let splitX = 0.0;
  let wetStrength = 1.0;
  let lastFootstepSurface = 'stone';
  let manualCameraOverride = false;
  let autoTourActive = false;
  let cancelAutoTourRef = null;

  let wireframeSweep = null;
  const ui = createUniversalCameraUI({
    canvas,
    renderer,
    scene,
    camera,
    post,
    title: 'Temple of Time',
    subtitle: 'Afterlight · 5-Bounce C++ GI v2',
    archiveHref: './vault.html',
    initialMode: 'entry',
    quality: activeQuality,
    exploreFov: 52,
    moveSpeed: 3.7,
    eyeHeight: 1.62,
    flyMode: false,
    exposureEV: 0.34,
    sharpness: defaultSharpness,
    giEnabled: true,
    splitX: 0.0,
    lightShafts: true,
    reflections: true,
    audioEnabled: false,
    viewpoints: TEMPLE_VIEWPOINTS,
    bounds: WALK_BOUNDS,
    hints: '1–5 Views · P Camera · E Resonance · M Sound · H Clean Canvas',
    credit: {
      label: 'Master Sword by Yogensia (modified · CC BY-NC-SA 4.0)',
      href: 'https://sketchfab.com/3d-models/master-sword-0f2d744404234389897d156d02131919',
    },
    getGroundHeight: getTempleGroundHeight,
    constrainPosition: constrainWalkPosition,
    onQualityChange: applyQualityTier,
    onAutoTourToggle: (on) => setAutoTour(on),
    onWireframeToggle: () => {
      wireframeSweep?.triggerSweep();
    },
    onFootstep: (pos, info) => {
      const gy = getTempleGroundHeight(pos.x, pos.z);
      const surface = (gy < 0.08 && isInsideWetPatch(pos.x, pos.z))
        ? 'wet_marble'
        : (gy >= 0.14 ? 'marble_chancel' : 'stone');
      lastFootstepSurface = surface;
      const intensity = (info.land ? 1.25 : 1.0) * (info.sprint ? 1.18 : info.crouch ? 0.52 : 0.92);
      audio.playFootstep(surface, intensity);
    },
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
      audio.setMuted(!enabled);
    },
    onViewpointChange: (idx) => {
      // Immediately cancel AUTO TOUR on any manual viewpoint selection so user clicks always win!
      if (autoTourActive && cancelAutoTourRef) cancelAutoTourRef();
      manualCameraOverride = false;
      camera.fov = 52;
      camera.updateProjectionMatrix();
      reflector.invalidate();
      // Enable 61-tap Flood-Fill Bokeh DoF on pedestal closeup ONLY in Ultra mode (keeps Balanced locked at 60 FPS!)
      if (idx === 1 && activeQuality === 'ultra') {
        post.setOptions({
          dofEnabled: true,
          focusDist: 5.38,
          aperture: 2.8,
          focalLengthMm: 50,
        });
      } else {
        post.setOptions({ dofEnabled: false });
      }
    },
    onModeChange: (mode) => {
      if (autoTourActive && cancelAutoTourRef) cancelAutoTourRef();
      if (mode === 'explore') {
        audio.ensureUnlocked();
        post.setOptions({ dofEnabled: false });
      }
    },
  });

  // Interactive [E] Song of Time, [T] Macro Bokeh Auto Tour & [X] Live Hyrule-Gold Wireframe Sweep!
  let autoTourTime = 0;
  let autoTourManualStop = -1;
  let autoTourWireTriggered = false;
  const _tourPos = new THREE.Vector3();
  const _tourLook = new THREE.Vector3();
  const _tourCurPos = camera.position.clone();
  const _tourCurLook = new THREE.Vector3(0, 4.45, -16.8);

  const TEMPLE_TOUR_STOPS = [
    {
      label: 'AUTO TOUR · GRAND NAVE SANCTUARY · f/5.6',
      pos: [0.0, 2.28, 10.6],
      look: [0.0, 4.45, -16.8],
      drift: [0.85, 0.12, -1.6],
      fov: 50,
      dof: false,
      focusDist: 16.0,
      aperture: 5.6,
      focalLengthMm: 35,
      duration: 6.5,
    },
    {
      label: 'AUTO TOUR · TRIFORCE ROSE WINDOW & GOD RAYS · f/2.8',
      pos: [-1.8, 5.2, -3.2],
      look: [0.0, 8.85, -20.2],
      drift: [2.4, 0.35, -1.0],
      fov: 44,
      dof: true,
      focusDist: 15.5,
      aperture: 2.8,
      focalLengthMm: 50,
      duration: 6.5,
    },
    {
      label: 'MACRO · MASTER SWORD & VEINED MARBLE PEDESTAL · f/2.0',
      pos: [1.55, 2.52, -12.35],
      look: [0.0, 2.56, -16.6],
      drift: [-0.95, 0.14, 0.35],
      fov: 42,
      dof: true,
      focusDist: 4.52,
      aperture: 2.0,
      focalLengthMm: 58,
      duration: 7.5,
    },
    {
      label: 'AUTO TOUR · FLOODED CHANCEL & HYRULE-GOLD WIREFRAME · f/2.4',
      pos: [-0.95, 1.02, 3.8],
      look: [0.0, 3.65, -17.5],
      drift: [1.35, 0.08, -1.4],
      fov: 48,
      dof: true,
      focusDist: 9.5,
      aperture: 2.4,
      focalLengthMm: 35,
      duration: 7.0,
      wireSweep: true,
    },
  ];

  const templeTourCaption = document.getElementById('temple-tour-caption');
  const templeTourCaptionText = document.getElementById('temple-tour-caption-text');

  function setAutoTour(active, stopIdx = -1) {
    autoTourActive = Boolean(active);
    autoTourManualStop = stopIdx;
    autoTourWireTriggered = false;
    ui.setAutoTourActive(autoTourActive);
    if (autoTourActive) {
      manualCameraOverride = false;
      autoTourTime = 0;
      const st = TEMPLE_TOUR_STOPS[stopIdx >= 0 ? stopIdx : 0];
      _tourCurPos.set(...st.pos);
      _tourCurLook.set(...st.look);
      camera.position.copy(_tourCurPos);
      camera.fov = st.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(_tourCurLook);
      post.setOptions({
        dofEnabled: activeQuality === 'ultra' && Boolean(st.dof),
        focusDist: st.focusDist,
        aperture: st.aperture,
        focalLengthMm: st.focalLengthMm,
      });
      if (templeTourCaptionText) templeTourCaptionText.textContent = st.label;
    } else {
      post.setOptions({ dofEnabled: ui.getMode() === 'camera' });
    }
    document.body.classList.toggle('temple-touring', autoTourActive);
    if (templeTourCaption) {
      templeTourCaption.classList.toggle('is-visible', autoTourActive);
      templeTourCaption.setAttribute('aria-hidden', String(!autoTourActive));
    }
    return autoTourActive;
  }
  cancelAutoTourRef = () => setAutoTour(false);

  canvas.addEventListener('pointerdown', () => {
    if (autoTourActive) setAutoTour(false);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
      e.preventDefault();
      wireframeSweep?.triggerSweep();
      return;
    }
    if (e.code === 'KeyT' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setAutoTour(!autoTourActive);
      return;
    }
    if (e.code === 'KeyE' && !e.metaKey && !e.ctrlKey && !e.altKey) {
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
  await Promise.race([
    Promise.all([
      materials.texturesReady.catch(() => {}),
      lights.projectorsReady.catch(() => {}),
    ]),
    new Promise((r) => setTimeout(r, isMobile ? 1600 : 3500)),
  ]);
  materials.texturesReady.then(() => { renderer.shadowMap.needsUpdate = true; }).catch(() => {});

  scene.add(props.group);
  materials.bindGIBake(giBake);

  // Zero-mutation real-time Lit <-> Glowing Hyrule Gold/Cyan Architectural Wireframe Sweep (X or setWireframeSweep)
  skyBundle.skyDome.userData.skipWireframe = true;
  volumetrics.group.userData.skipWireframe = true;
  wireframeSweep = createWireframeSweep(renderer, scene, camera, {
    accentHex: 0xf0c86e,
    secondaryHex: 0x7ec8ff,
    backdropHex: 0x06080d,
    maxDist: 65.0,
    skipObjects: [skyBundle.skyDome, volumetrics.group],
  });

  let contactBindStats = { boundVerts: 0, boundPrims: 0 };
  if (giBake.contactAO && contactManifest) {
    contactBindStats = props.bindContactAO(giBake.contactAO, contactManifest);
  }

  // Render our crisp 4096x4096 PCFSoftShadowMap now that all architecture & 16 Blender GLBs are in place!
  activeLoader.setProgress(0.98, 'Baking cathedral shadows…');
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;

  // Resize handler syncing drawing-buffer resolution into post, reflector & Afterlight materials
  const drawSize = new THREE.Vector2();
  const handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getRecommendedPixelRatio(activeQuality));
    renderer.setSize(w, h);
    post.setSize(w, h);
    reflector.invalidate();
  };
  window.addEventListener('resize', handleResize);

  const reflectorHideList = [...arch.floorMeshes, props.screeGroup];
  const clock = new THREE.Clock();
  let elapsed = 0;

  function renderOneFrame(dt, forceReflect = false) {
    elapsed += dt;
    if (autoTourActive && !manualCameraOverride) {
      autoTourTime += dt;
      let totalDur = 0;
      for (let i = 0; i < TEMPLE_TOUR_STOPS.length; i++) totalDur += TEMPLE_TOUR_STOPS[i].duration;
      let stopIdx = 0;
      let localT = 0;
      if (autoTourManualStop >= 0) {
        stopIdx = autoTourManualStop;
        localT = 0.5;
      } else {
        let rem = autoTourTime % totalDur;
        for (let i = 0; i < TEMPLE_TOUR_STOPS.length; i++) {
          if (rem <= TEMPLE_TOUR_STOPS[i].duration) {
            stopIdx = i;
            localT = rem / TEMPLE_TOUR_STOPS[i].duration;
            break;
          }
          rem -= TEMPLE_TOUR_STOPS[i].duration;
        }
      }
      const st = TEMPLE_TOUR_STOPS[stopIdx];
      const sOff = localT - 0.5;
      _tourPos.set(st.pos[0] + st.drift[0] * sOff, st.pos[1] + st.drift[1] * sOff, st.pos[2] + st.drift[2] * sOff);
      _tourLook.set(st.look[0], st.look[1], st.look[2]);
      const k = autoTourManualStop >= 0 ? 1.0 : (1 - Math.exp(-dt * 2.2));
      _tourCurPos.lerp(_tourPos, k);
      _tourCurLook.lerp(_tourLook, k);
      camera.position.copy(_tourCurPos);
      camera.fov += (st.fov - camera.fov) * k;
      camera.updateProjectionMatrix();
      camera.lookAt(_tourCurLook);
      post.setOptions({
        dofEnabled: activeQuality === 'ultra' && Boolean(st.dof),
        aperture: st.aperture,
        focalLengthMm: st.focalLengthMm,
      });
      post.setFocusTarget(st.focusDist, dt);
      if (templeTourCaptionText && templeTourCaptionText.textContent !== st.label) {
        templeTourCaptionText.textContent = st.label;
      }
      if (st.wireSweep && localT > 0.25 && !autoTourWireTriggered) {
        autoTourWireTriggered = true;
        wireframeSweep?.triggerSweep();
      } else if (!st.wireSweep) {
        autoTourWireTriggered = false;
      }
    } else if (!manualCameraOverride) {
      ui.update(dt);
    }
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
      reflector.render(scene, camera, reflectorHideList, forceReflect);
    }

    // Final RGBA16F HDR MSAA + Bloom + Optional 35mm DoF + AgX Punchy + Clamped Unsharp Mask!
    post.render(dt, scene, camera);

    // Zero-mutation Real-Time Lit <-> Wireframe inspect sweep (0 cost at 0.0 / 1.0!)
    if (wireframeSweep) {
      wireframeSweep.update(dt, elapsed);
      wireframeSweep.render();
      ui.setWireframeActive(wireframeSweep.active);
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
    renderOneFrame(dt, false);
  }
  // Force one immediate crisp first frame & shadow bake before revealing live scene!
  renderOneFrame(0.016, true);
  activeLoader.done();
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
    getGroundHeight: getTempleGroundHeight,
    getLastFootstepSurface: () => lastFootstepSurface,
    setViewpoint: (idx) => {
      if (autoTourActive) setAutoTour(false);
      manualCameraOverride = false;
      ui.setViewpoint(idx);
      renderOneFrame(0.016);
    },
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
    setMode: (m) => { ui.setMode(m, false); renderOneFrame(0.016); },
    setSplitX: (x) => { ui.setSplitX(x); renderOneFrame(0.016); },
    setFocalLength: (mm) => { ui.setFocalLength(mm); renderOneFrame(0.016); },
    setAperture: (f) => { ui.setAperture(f); renderOneFrame(0.016); },
    setFocusDist: (d) => { ui.state.focusDist = d; post.setOptions({ focusDist: d }); renderOneFrame(0.016); },
    setExposureEV: (ev) => { ui.setExposureEV(ev); renderOneFrame(0.016); },
    setWireframeSweep: (progress) => {
      const v = wireframeSweep ? wireframeSweep.setProgress(progress) : 0;
      renderOneFrame(0.016);
      return v;
    },
    triggerWireframeSweep: () => wireframeSweep?.triggerSweep(),
    toggleAutoTour: (force) => setAutoTour(typeof force === 'boolean' ? force : !autoTourActive),
    setAutoTourStop: (idx) => {
      setAutoTour(true, Math.max(0, Math.min(TEMPLE_TOUR_STOPS.length - 1, idx | 0)));
      renderOneFrame(0.016);
    },
    setQuality: (q) => ui.setQuality(q),
    renderNow: () => renderOneFrame(0.016, true),
  };
  // Expose standard alias window.__TEMPLE_SCENE__ alongside window.__TEMPLE_V2__ for deterministic cinema capture!
  window.__TEMPLE_SCENE__ = window.__TEMPLE_V2__;
}

init().catch((err) => {
  console.error('[Temple of Time v2] Fatal initialization error:', err);
  activeLoader?.setError(`Init Error: ${err?.message ?? err}`);
});
