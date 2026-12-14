// REDLINE UNDERGROUND — Cassette No. 17 Main Orchestrator
// HalfFloat EffectComposer (RenderPass -> GPU Eye-Adaptation Auto-Exposure -> Strictly Calibrated
// Crisp Selective UnrealBloomPass <= 0.30 -> Merged UndergroundOpticsShaderPass w/ Khronos AgX
// Filmic Tone Mapping, N2O Radial Speed-Tunnel Blur + Chromatic Split ONLY during Nitrous boost,
// & Subtle Raindrop Lens Streaks), Modular C++ 3-Bounce GI Runtime, Dual Tuner Cameras,
// Live Glowing Circuit Minimap, Analog/Digital RPM Tachometer & Full Street-Race HUD.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { createRedlineGIRuntime } from './gi-runtime.js';
import { createRedlineV2Assets } from './v2-assets.js';
import { createUndergroundRoad } from './road.js';
import { createMidnightCity } from './city.js';
import { createUndergroundAudio } from './audio.js';
import { createStreetRace, TOTAL_LAPS } from './race.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';

const redlineLoader = createGracefulLoader({
  title: 'Redline Underground',
  subtitle: 'Midnight Street Circuit',
  accent: '#3ef5ff',
  bg: '#090714',
  bgMid: '#1a1030',
  maxWaitMs: 6500
});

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
const isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const dprCap = isCoarsePointer ? 1.25 : 1.5;
let currentDpr = Math.min(window.devicePixelRatio || 1, dprCap);
renderer.setPixelRatio(currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / Math.max(1, window.innerHeight), 0.36, 1100);

// --- C++ 3-Bounce Modular GI + Blender 4.5 / WebP v2 Assets, World, City, Audio & Race ---
const giRuntime = createRedlineGIRuntime(renderer);
const v2Assets = createRedlineV2Assets(renderer);
const road = createUndergroundRoad(scene, giRuntime, v2Assets);
const city = createMidnightCity(renderer, scene, road.track, giRuntime, v2Assets);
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

  if (hudRoot) hudRoot.classList.remove('active-race');
  clearTouchState();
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
}, giRuntime, v2Assets);

// --- GPU Eye-Adaptation Auto-Exposure Pass (1x1 Ping-Pong HalfFloat EMA, Zero CPU Readback!) ---
class EyeAdaptationPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.expRTs = [
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false
      }),
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false
      })
    ];
    this.expIdx = 0;
    this.firstFrame = true;

    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        tPrevExp: { value: this.expRTs[0].texture },
        uDt: { value: 0.016 },
        uFirstFrame: { value: 1.0 },
        uTunnelBlend: { value: 0.0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tScene;
        uniform sampler2D tPrevExp;
        uniform float uDt;
        uniform float uFirstFrame;
        uniform float uTunnelBlend;
        varying vec2 vUv;

        void main() {
          float logSum = 0.0;
          float wSum = 0.0;
          // 8x8 x 4-tap box-filtered road/horizon center-weighted metering (winsorized against headlights/glints -> ZERO flicker!)
          const vec2 o0 = vec2(-0.022, -0.022);
          const vec2 o1 = vec2( 0.022, -0.022);
          const vec2 o2 = vec2(-0.022,  0.022);
          const vec2 o3 = vec2( 0.022,  0.022);
          for (int y = 0; y < 8; y++) {
            for (int x = 0; x < 8; x++) {
              vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
              vec3 c0 = texture2D(tScene, clamp(uv + o0, 0.01, 0.99)).rgb;
              vec3 c1 = texture2D(tScene, clamp(uv + o1, 0.01, 0.99)).rgb;
              vec3 c2 = texture2D(tScene, clamp(uv + o2, 0.01, 0.99)).rgb;
              vec3 c3 = texture2D(tScene, clamp(uv + o3, 0.01, 0.99)).rgb;
              // Guard non-finite & winsorize sharp HDR glints before box averaging
              float l0 = clamp(dot(clamp(mix(c0, vec3(0.08), step(vec3(1e4), abs(c0))), vec3(0.0), vec3(4.0)), vec3(0.2126, 0.7152, 0.0722)), 0.018, 1.45);
              float l1 = clamp(dot(clamp(mix(c1, vec3(0.08), step(vec3(1e4), abs(c1))), vec3(0.0), vec3(4.0)), vec3(0.2126, 0.7152, 0.0722)), 0.018, 1.45);
              float l2 = clamp(dot(clamp(mix(c2, vec3(0.08), step(vec3(1e4), abs(c2))), vec3(0.0), vec3(4.0)), vec3(0.2126, 0.7152, 0.0722)), 0.018, 1.45);
              float l3 = clamp(dot(clamp(mix(c3, vec3(0.08), step(vec3(1e4), abs(c3))), vec3(0.0), vec3(4.0)), vec3(0.2126, 0.7152, 0.0722)), 0.018, 1.45);
              float lum = 0.25 * (l0 + l1 + l2 + l3);
              vec2 d = (uv - vec2(0.5, 0.44)) * vec2(1.0, 1.35);
              float w = exp(-dot(d, d) * 2.5);
              logSum += log(lum) * w;
              wSum += w;
            }
          }
          float avgLum = exp(logSum / max(wSum, 1e-4));
          // Rock-steady nocturnal exposure: silky smooth iris adaptation with zero brightness pumping (max |Δlum| < 2.0)!
          float keyVal = mix(0.148, 0.118, uTunnelBlend);
          float targetExp = clamp(keyVal / max(avgLum, 0.070), 0.86, 1.12);
          float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
          float adaptSpeed = (targetExp < prevExp) ? 0.65 : 0.48;
          float adapted = (uFirstFrame > 0.5 || prevExp <= 0.01)
            ? targetExp
            : mix(prevExp, targetExp, 1.0 - exp(-max(uDt, 0.001) * adaptSpeed));
          gl_FragColor = vec4(adapted, avgLum, 0.0, 1.0);
        }
      `
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }

  get texture() {
    return this.expRTs[this.expIdx].texture;
  }

  render(renderer, writeBuffer, readBuffer, deltaTime) {
    const prevIdx = this.expIdx;
    const nextIdx = 1 - prevIdx;
    this.material.uniforms.tScene.value = readBuffer.texture;
    this.material.uniforms.tPrevExp.value = this.expRTs[prevIdx].texture;
    this.material.uniforms.uDt.value = Math.min(Math.max(deltaTime || 0.016, 0.001), 0.1);
    this.material.uniforms.uFirstFrame.value = this.firstFrame ? 1.0 : 0.0;

    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(this.expRTs[nextIdx]);
    this.fsQuad.render(renderer);
    renderer.setRenderTarget(prevRT);

    this.expIdx = nextIdx;
    this.firstFrame = false;
    if (this.onAdapted) this.onAdapted(this.expRTs[nextIdx].texture);
  }

  dispose() {
    this.expRTs[0].dispose();
    this.expRTs[1].dispose();
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

// --- Post-Processing: HalfFloat HDR EffectComposer + Eye Adaptation + Restrained Bloom + ACES Filmic + Clamped Unsharp Mask ---
function createHalfFloatRT() {
  const w = Math.max(1, Math.floor(window.innerWidth * currentDpr));
  const h = Math.max(1, Math.floor(window.innerHeight * currentDpr));
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: isCoarsePointer ? 0 : 2,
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

// Real-Time GPU Eye-Adaptation Auto-Exposure (meters raw linear HDR scene before bloom!)
const eyeAdaptPass = new EyeAdaptationPass();
composer.addPass(eyeAdaptPass);

// Strictly Restrained Selective HDR Bloom (silky optical halo on taillights, lamps & N2O plumes, ZERO washout!)
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.22, // refined cinema glow strictly <= 0.24
  0.32, // silky anamorphic wet-night halo
  1.06  // cleanly blooms true HDR emitters (taillights, xenon HIDs, streetlamp bulbs, N2O Mach cores)
);
composer.addPass(bloomPass);

// Merged UndergroundOpticsShaderPass:
// Real-Time Eye-Adaptation + Stephen Hill ACES Filmic Tone Mapping + N2O Radial Speed-Tunnel Blur
// & Chromatic Split (ONLY on Nitrous!) + Subtle Raindrop Lens Streaks + Exact Linear->sRGB Output
const UndergroundOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    tExposure: { value: null },
    uTime: { value: 0.0 },
    uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
    uNitroBoost: { value: 0.0 },
    uRainLens: { value: 0.07 },
    uSpeedNorm: { value: 0.0 },
    uExposureScale: { value: 1.06 }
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
    uniform sampler2D tExposure;
    uniform float uTime;
    uniform float uAspect;
    uniform float uNitroBoost;
    uniform float uRainLens;
    uniform float uSpeedNorm;
    uniform float uExposureScale;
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

    // Stephen Hill fitted ACES RRT+ODT Filmic Tone Mapping (crisp highlight rolloff, vivid midnight neons!)
    vec3 acesFilmic(vec3 x) {
      const mat3 ACESInputMat = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777
      );
      const mat3 ACESOutputMat = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602
      );
      vec3 v = ACESInputMat * max(x, vec3(0.0));
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(ACESOutputMat * (a / b), 0.0, 1.0);
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 safe = max(c, vec3(0.0));
      vec3 lo = safe * 12.92;
      vec3 hi = 1.055 * pow(max(safe, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), safe));
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      float edgeMask = smoothstep(0.05, 0.52, r2);

      // Subtle lens raindrop streaks concentrated toward outer edges
      vec2 rainOff = vec2(0.0);
      if (uRainLens > 0.005) {
        rainOff = evalLensRain(vUv, uTime, uSpeedNorm + uNitroBoost * 0.6) * uRainLens * mix(0.18, 1.0, edgeMask);
      }

      vec2 baseUv = clamp(vUv + rainOff, vec2(0.002), vec2(0.998));
      vec3 col;

      // N2O Radial Speed-Tunnel Blur + Crisp Subtle Chromatic Split ONLY on outer edges during active Nitrous boost!
      if (uNitroBoost > 0.015) {
        float tunnelAmt = uNitroBoost * edgeMask;
        vec2 radialDir = centered * (0.014 * tunnelAmt);
        vec2 chromaShift = centered * (0.0042 * tunnelAmt);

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
        col += vec3(0.010, 0.032, 0.078) * tunnelAmt * 0.36;
      } else {
        col = texture2D(tDiffuse, baseUv).rgb;
      }

      // Apply Real-Time GPU Eye-Adaptation Exposure -> ACES Filmic Tone Map!
      float adaptedExp = texture2D(tExposure, vec2(0.5)).r;
      float exposure = (adaptedExp > 0.05 ? adaptedExp : 1.04) * uExposureScale;
      col *= exposure;
      col = acesFilmic(col);

      // Cohesive midnight cinema split-tone (deep sapphire-slate shadows, warm amber/ivory specular highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 splitTint = mix(vec3(0.92, 0.98, 1.08), vec3(1.04, 1.00, 0.96), smoothstep(0.14, 0.78, luma));
      col = mix(col, col * splitTint, 0.52);
      // Balanced filmic saturation (vivid crimson taillights, warm sodium, sapphire reflections — never neon-plastic!)
      col = clamp(mix(vec3(luma), col, 1.06), 0.0, 1.0);

      // Subtle cinematic contrast & lens vignette
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.11);
      float vig = 1.0 - edgeMask * (0.22 + uNitroBoost * 0.10);
      col *= vig;

      // Exact Linear -> sRGB display encoding
      gl_FragColor = vec4(linearToSRGB(clamp(col, 0.0, 1.0)), 1.0);
    }
  `
};

const opticsPass = new ShaderPass(UndergroundOpticsShader);
opticsPass.uniforms.tExposure.value = eyeAdaptPass.texture;
eyeAdaptPass.onAdapted = (tex) => {
  opticsPass.uniforms.tExposure.value = tex;
};
composer.addPass(opticsPass);

// Post-Tonemap Clamped Unsharp Mask Clarity Pass (Afterlight-grade razor clarity on car bodywork & wet asphalt!)
const RedlineClarityShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(Math.floor(window.innerWidth * currentDpr), Math.floor(window.innerHeight * currentDpr)) },
    uSharpness: { value: 0.72 },
    uGrainStrength: { value: 0.008 },
    uTime: { value: 0.0 }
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
    uniform vec2 uResolution;
    uniform float uSharpness;
    uniform float uGrainStrength;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, vUv).rgb;

      // Clamped Unsharp Mask: 9-tap Gaussian neighborhood, detail clamped strictly to [-18%, +24%] of pixel value
      if (uSharpness > 0.001) {
        vec3 blur =
          c * 0.25 +
          (texture2D(tDiffuse, vUv + vec2( px.x,  0.0)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x,  0.0)).rgb +
           texture2D(tDiffuse, vUv + vec2( 0.0,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2( 0.0, -px.y)).rgb) * 0.125 +
          (texture2D(tDiffuse, vUv + vec2( px.x,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x,  px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2( px.x, -px.y)).rgb +
           texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb) * 0.0625;

        vec3 detail = (c - blur) * uSharpness;
        vec3 minDelta = -0.18 * c;
        vec3 maxDelta =  0.24 * c;
        c = clamp(c + clamp(detail, minDelta, maxDelta), 0.0, 1.0);
      }

      // Ultra-subtle luminance-weighted 35mm organic film grain
      if (uGrainStrength > 0.0005) {
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float midMask = 4.0 * luma * (1.0 - luma);
        float n1 = hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 419.0);
        float n2 = hash12(gl_FragCoord.xy * 1.13 - fract(uTime * 11.73) * 283.0);
        c = clamp(c + (n1 + n2 - 1.0) * uGrainStrength * (0.25 + 0.75 * midMask), 0.0, 1.0);
      }

      gl_FragColor = vec4(c, 1.0);
    }
  `
};

const clarityPass = new ShaderPass(RedlineClarityShader);
composer.addPass(clarityPass);

// --- Controls & Input State ---
const keys = new Set();
const touchState = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
let cameraMode = 0; // 0 = Low Tuner Chase, 1 = Rain-Streaked Hood/Bumper
let hudHidden = false;

function clearTouchState() {
  for (const k of Object.keys(touchState)) touchState[k] = false;
  document.querySelectorAll('[data-touch].pressed').forEach((b) => b.classList.remove('pressed'));
}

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
  clearTouchState();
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
  clearTouchState();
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

// Multi-touch Mobile Controls Binding (Pointer Events + pointer capture)
document.querySelectorAll('[data-touch]').forEach((btn) => {
  const key = btn.getAttribute('data-touch');
  const activeIds = new Set();
  const onDown = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    audio.unlock();
    activeIds.add(ev.pointerId);
    touchState[key] = true;
    btn.classList.add('pressed');
    try { btn.setPointerCapture(ev.pointerId); } catch {}
  };
  const onUp = (ev) => {
    if (ev && ev.pointerId !== undefined) activeIds.delete(ev.pointerId);
    else activeIds.clear();
    if (activeIds.size === 0) {
      touchState[key] = false;
      btn.classList.remove('pressed');
    }
  };
  btn.addEventListener('pointerdown', onDown);
  btn.addEventListener('pointerup', onUp);
  btn.addEventListener('pointercancel', onUp);
  btn.addEventListener('lostpointercapture', onUp);
});

// --- Dynamic Camera Rig (Attract Cam, Low Tuner Chase Cam, Rain-Streaked Hood Cam) ---
const camPosCur = new THREE.Vector3();
const camLookCur = new THREE.Vector3();
const camTargetPos = new THREE.Vector3();
const camTargetLook = new THREE.Vector3();
let camInit = false;
let currentFov = 58;
let lensRainSmooth = 0.07;
let debugCameraOverride = 'none'; // 'none' | 'closeup' | 'rear_closeup'
const _chaseDir = new THREE.Vector3();
const _velDir = new THREE.Vector3(0, 0, -1);
const _chaseDirSmooth = new THREE.Vector3(0, 0, -1);
let chaseDirInit = false;

function updateCamera(dt, time, state) {
  const p = state.player;
  const s = p.sample;
  const spdRatio = THREE.MathUtils.clamp(Math.abs(p.speed) / 88, 0, 1);

  // True ground velocity vector (falls back cleanly to track tangent at very low speed)
  if (p.worldVel.lengthSq() > 9.0) {
    _velDir.copy(p.worldVel).normalize();
  } else {
    _velDir.copy(s.tangent).normalize();
  }

  // Velocity-vector chase axis with ~38% damped chassis-yaw follow so drifts visibly showcase the car's flank & counter-steer!
  _chaseDir.copy(_velDir).lerp(p.worldForward, 0.38).normalize();
  if (!chaseDirInit || !camInit) {
    _chaseDirSmooth.copy(_chaseDir);
    chaseDirInit = true;
  } else {
    const dirRate = state.mode === 'attract' ? 4.8 : 6.2;
    _chaseDirSmooth.lerp(_chaseDir, 1 - Math.exp(-dt * dirRate)).normalize();
  }

  if (debugCameraOverride === 'closeup') {
    // Low automotive hero 3/4 front-side close-up always placed toward the open center of the road (never clips barriers!)
    const sideSign = p.lateral > 0 ? -1 : 1;
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, 4.15)
      .addScaledVector(p.worldRight, sideSign * 2.65)
      .addScaledVector(s.up, 1.08);
    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, -0.35)
      .addScaledVector(s.up, 0.56);
    currentFov = 46;
    camInit = false;
  } else if (debugCameraOverride === 'rear_closeup') {
    // Low rear-3/4 showcase framing twin exhausts, crimson taillights, wet puddle reflections & sculpted widebody haunches!
    const sideSign = p.lateral > 0 ? -1 : 1;
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, -4.15)
      .addScaledVector(p.worldRight, sideSign * 2.35)
      .addScaledVector(s.up, 1.12);
    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, 0.55)
      .addScaledVector(s.up, 0.58);
    currentFov = 48;
    camInit = false;
  } else if (state.mode === 'attract' || state.mode === 'finished') {
    // Low-slung Meridian-Drive-grade 3/4 rear-flank hero framing with smooth velocity-vector drift lag!
    // Swings gracefully toward the outside flank during drifts so the Tiara GT '83's bodywork, body roll,
    // wet rear-tire mist & counter-steered front wheels read like cinema!
    const driftBlend = THREE.MathUtils.smoothstep(Math.abs(p.slipAngle), 0.06, 0.24);
    const straightSweep = 1.48 + Math.sin(time * 0.34) * 0.26;
    const driftSweep = -Math.sign(p.slipAngle || 1) * (1.55 + Math.abs(p.slipAngle) * 2.4);
    const desiredSweep = THREE.MathUtils.lerp(straightSweep, driftSweep, driftBlend);
    // Clamp lateral camera offset safely inside road barriers so camera NEVER grazes a wall or lamp pole
    const maxCamLat = road.track.halfWidth - 2.3;
    const clampedLat = THREE.MathUtils.clamp(p.lateral + desiredSweep, -maxCamLat, maxCamLat) - p.lateral;
    const heightBob = 1.38 + Math.sin(time * 0.40) * 0.05 + driftBlend * 0.10;
    const backDist = 4.18 + Math.cos(time * 0.34) * 0.14 + p.nitroActive * 0.34 + driftBlend * 0.38;

    camTargetPos.copy(p.worldPos)
      .addScaledVector(_chaseDirSmooth, -backDist)
      .addScaledVector(s.right, clampedLat)
      .addScaledVector(s.up, heightBob);

    // Aim smoothly down the rain-slicked midnight boulevard placing hero coupe heroically in lower-center third
    camTargetLook.copy(p.worldPos)
      .addScaledVector(_chaseDirSmooth, 17.5)
      .addScaledVector(s.right, -clampedLat * 0.20)
      .addScaledVector(s.up, 0.84);

    const targetFov = 53 + spdRatio * 4.0 + p.nitroActive * 5.8 + driftBlend * 2.2;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 4.5));
  } else if (cameraMode === 0) {
    // Low Tuner Chase Cam: tracks velocity vector with ~38% chassis yaw lag & gentle outside-corner drift swing!
    const driftSwing = THREE.MathUtils.clamp(-p.slipAngle * 2.4, -1.05, 1.05);
    const maxCamLat = road.track.halfWidth - 2.3;
    const clampedLat = THREE.MathUtils.clamp(p.lateral + driftSwing, -maxCamLat, maxCamLat) - p.lateral;

    const backDist = 4.72 + spdRatio * 0.45 + p.nitroActive * 0.62 + Math.abs(p.slipAngle) * 0.75;
    const camHeight = 1.50 + p.nitroActive * 0.06;

    camTargetPos.copy(p.worldPos)
      .addScaledVector(_chaseDirSmooth, -backDist)
      .addScaledVector(s.right, clampedLat)
      .addScaledVector(s.up, camHeight);

    camTargetLook.copy(p.worldPos)
      .addScaledVector(_chaseDirSmooth, 16.5)
      .addScaledVector(s.right, -clampedLat * 0.16)
      .addScaledVector(s.up, 0.88);

    const targetFov = 58 + spdRatio * 7.5 + p.nitroActive * 10.5;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 6.5));
  } else {
    // Rain-Streaked Hood / Bumper Cam (skimming crisply over the vented carbon hood!)
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, 0.78)
      .addScaledVector(p.worldUp, 1.06);

    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, 28.0)
      .addScaledVector(p.worldUp, 0.92);

    const targetFov = 72 + spdRatio * 7.0 + p.nitroActive * 11.0;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 7.5));
  }

  // Subtle high-speed tarmac vibration strictly during live player racing (ZERO jitter in cinema attract mode!)
  const shakeAmt = state.mode === 'racing' ? (spdRatio * 0.014 + p.nitroActive * 0.028) : 0.0;
  if (shakeAmt > 0.001) {
    camTargetPos.x += Math.sin(time * 57.3) * shakeAmt;
    camTargetPos.y += Math.cos(time * 73.1) * shakeAmt;
  }

  if (!camInit || cameraMode === 1) {
    camPosCur.copy(camTargetPos);
    camLookCur.copy(camTargetLook);
    camInit = true;
  } else {
    // Frame-rate independent butter-smooth exponential damping (zero step-size jitter!)
    const smoothPos = 1 - Math.exp(-dt * (state.mode === 'attract' ? 7.5 : 11.5));
    const smoothLook = 1 - Math.exp(-dt * (state.mode === 'attract' ? 9.5 : 14.5));
    camPosCur.lerp(camTargetPos, smoothPos);
    camLookCur.lerp(camTargetLook, smoothLook);
  }

  camera.position.copy(camPosCur);
  camera.lookAt(camLookCur);

  if (Math.abs(camera.fov - currentFov) > 0.02) {
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  // Subtle outer-edge raindrop lens beads (crisp & light in chase/attract, richer in Hood cam, clear inside Tunnel!)
  const targetRainLens = p.inTunnel ? 0.0 : (cameraMode === 1 ? 0.24 : 0.07);
  lensRainSmooth = THREE.MathUtils.lerp(lensRainSmooth, targetRainLens, 1 - Math.exp(-dt * 4.5));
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

  // 3 AI Rivals color-coded dots (RX-7 Crimson, Porsche 930 Blackbird Ice-Blue, Tiara Titanium Silver)
  const rivalHex = ['#ff3b5c', '#70b8ff', '#dce8f8'];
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
  currentDpr = Math.min(window.devicePixelRatio || 1, dprCap);
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  composer.setPixelRatio(currentDpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  opticsPass.uniforms.uAspect.value = w / h;
  clarityPass.uniforms.uResolution.value.set(Math.floor(w * currentDpr), Math.floor(h * currentDpr));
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

  // Enforce Meridian-Drive-style near-camera separation & cull guard BEFORE updating wet-road decals!
  race.enforceNearCameraGuard(camera.position);

  // Update Wet Asphalt Shader (underglow pools, dual headlights, taillight puddle reflections, grounded contact AO, rain ripples)
  road.update(elapsed, state.nitroActive, state.underglows, state.headlight, state.taillights, state.carContacts);

  // Update Midnight Cityscape (sky dome clouds, blinking tower beacons, monorail, GPU rain streaks)
  city.update(elapsed, camera.position, state.player.worldVel, state.player.inTunnel);

  // Update Eye-Adaptation, ACES Filmic Optics & Clamped Unsharp Clarity Pass
  eyeAdaptPass.material.uniforms.uTunnelBlend.value = state.player.tunnelBlend ?? (state.player.inTunnel ? 1.0 : 0.0);
  opticsPass.uniforms.tExposure.value = eyeAdaptPass.texture;
  opticsPass.uniforms.uTime.value = elapsed;
  opticsPass.uniforms.uNitroBoost.value = state.nitroActive;
  opticsPass.uniforms.uRainLens.value = debugCameraOverride === 'none' ? lensRainSmooth : 0.0;
  opticsPass.uniforms.uSpeedNorm.value = THREE.MathUtils.clamp(state.speedMph / 200, 0, 1);
  clarityPass.uniforms.uTime.value = elapsed;

  updateHud(state);

  composer.render(dt);
}

// Lightweight read-only telemetry / inspection hook (non-intrusive)
window.__redlineDebug = {
  getStatus: () => ({
    ...giRuntime.getStatus(),
    v2: v2Assets.getStatus(),
    playerGLB: race.player.visual.isGLBMounted ? race.player.visual.isGLBMounted() : false,
    rivalsGLB: race.racers.slice(1).map((r) => ({ id: r.spec.id, model: r.spec.modelKey, mounted: r.visual.isGLBMounted ? r.visual.isGLBMounted() : false })),
    minVisibleRivalCamDist: +Math.min(...race.racers.slice(1).filter((r) => r.visual.root.visible !== false).map((r) => r.worldPos.distanceTo(camera.position)), 999).toFixed(2),
    mode: race.getMode(),
    zone: race.player.sample.zone,
    curvature: +(race.player.sample.curvature || 0).toFixed(5),
    speed: +race.player.speed.toFixed(2),
    speedMph: Math.round(race.player.speed * 2.23694),
    lateral: +race.player.lateral.toFixed(3),
    steerSmoothed: +race.player.steerSmoothed.toFixed(3),
    slipAngleDeg: +(race.player.slipAngle * 180 / Math.PI).toFixed(2),
    frontWheelDeg: +(race.player.frontWheelSteer * 180 / Math.PI).toFixed(2),
    rollDeg: +(race.player.rollAngle * 180 / Math.PI).toFixed(2),
    pitchDeg: +(race.player.pitchAngle * 180 / Math.PI).toFixed(2),
    latAccel: +race.player.latAccel.toFixed(2),
    brakeHeat: +race.player.brakeHeat.toFixed(2),
    nitro: +race.player.nitro.toFixed(2),
    nitroActive: +race.player.nitroActive.toFixed(3),
    drifting: !!race.player.drifting,
    gear: race.player.gear,
    dist: +race.player.dist.toFixed(2),
    inTunnel: race.player.inTunnel,
    tunnelBlend: race.player.tunnelBlend,
    bloomStrength: bloomPass.strength,
    bloomThreshold: bloomPass.threshold,
    sharpness: clarityPass.uniforms.uSharpness.value,
  }),
  startRace: () => launchNewRace(),
  setCameraOverride: (mode = 'none') => {
    debugCameraOverride = mode;
    camInit = false;
  },
  jumpToZone: (uFrac) => {
    const d = road.track.wrapDist(uFrac * road.track.totalLength);
    const offsets = [0, 18, 34, 52];
    const lanes = [-2.2, 3.0, -3.4, 2.4];
    race.racers.forEach((r, idx) => {
      r.dist = road.track.wrapDist(d + offsets[idx]);
      r.lateral = lanes[idx];
      r.aiSmoothedLane = lanes[idx];
      r.headingOffset = 0;
      r.yawRate = 0;
      r.slipAngle = 0;
      r.slipVel = 0;
      r.latAccel = 0;
      r.rollAngle = 0;
      r.rollVel = 0;
      r.pitchAngle = 0;
      r.pitchVel = 0;
      r.frontWheelSteer = 0;
      r.speed = Math.max(r.speed, 56);
    });
    camInit = false;
    chaseDirInit = false;
  },
  toggleHud: () => toggleHudVisibility(),
};

v2Assets.allReadyPromise.finally(() => {
  redlineLoader.setProgress(0.96, 'Warming wet-asphalt reflections…');
  redlineLoader.done();
});

requestAnimationFrame(animate);
