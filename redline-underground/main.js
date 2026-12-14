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
import { createMidnightCity, REDLINE_ATMOSPHERES } from './city.js';
import { createUndergroundAudio } from './audio.js';
import { createStreetRace, TOTAL_LAPS } from './race.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import {
  mountMinimalHUD,
  getRecommendedPixelRatio,
  getSavedQualityTier
} from '../engine/afterlight/minimal-hud.js';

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

const elDriftLive = document.getElementById('drift-live');
const elDriftPts = document.getElementById('drift-pts');
const elPopupStack = document.getElementById('style-popups');
const elCuePill = document.getElementById('race-cue-pill');
const elCueMain = document.getElementById('race-cue-main');
const elCueSub = document.getElementById('race-cue-sub');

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
let qualityTier = getSavedQualityTier();
let currentDpr = qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : Math.min(getRecommendedPixelRatio('balanced'), 1.25);
let frameParity = 0;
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

// HUD Feedback Helpers (Corner Micro-Pill Race Cues — zero center-screen banners!)
let cueTimeout = null;
function showCornerCue(mainText, subText = '', durationMs = 1550, accent = 'cyan') {
  if (!elCuePill) return;
  if (elCueMain) elCueMain.textContent = mainText;
  if (elCueSub) {
    elCueSub.textContent = subText;
    elCueSub.style.display = subText ? 'block' : 'none';
  }
  elCuePill.classList.remove('accent-cyan', 'accent-emerald', 'accent-magenta', 'accent-amber');
  elCuePill.classList.add(`accent-${accent}`, 'visible');
  clearTimeout(cueTimeout);
  cueTimeout = setTimeout(() => {
    elCuePill.classList.remove('visible');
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
  onBanner: (main, sub) => showCornerCue(main, sub, 1900, 'cyan'),
  onCountdown: (step) => {
    if (step === 'go') {
      showCornerCue('REDLINE!', '3 LAPS · MIDNIGHT CIRCUIT', 1200, 'emerald');
    } else {
      showCornerCue(`START IN ${step}`, 'HOLD THROTTLE ON THE GRID', 760, 'amber');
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
function createHalfFloatRT(tier = qualityTier) {
  const w = Math.max(1, Math.floor(window.innerWidth * currentDpr));
  const h = Math.max(1, Math.floor(window.innerHeight * currentDpr));
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: tier === 'ultra' ? 4 : 2,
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

// Universal IEEE-754 Pre-Bloom HDR NaN/Inf Sanitizer Pass: mathematically prevents ANY pixel from detonating UnrealBloomPass!
const HdrSanitizePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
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
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float r = (c.r >= 0.0 && c.r <= 28.0) ? c.r : ((c.r > 28.0 && c.r < 1e20) ? 28.0 : 0.0);
      float g = (c.g >= 0.0 && c.g <= 28.0) ? c.g : ((c.g > 28.0 && c.g < 1e20) ? 28.0 : 0.0);
      float b = (c.b >= 0.0 && c.b <= 28.0) ? c.b : ((c.b > 28.0 && c.b < 1e20) ? 28.0 : 0.0);
      gl_FragColor = vec4(r, g, b, 1.0);
    }
  `
});
composer.addPass(HdrSanitizePass);

// Real-Time GPU Eye-Adaptation Auto-Exposure (meters sanitized linear HDR scene before bloom!)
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
// HDR NaN/Inf Firewall + Circular Macro Bokeh DoF + Real-Time Eye-Adaptation + Stephen Hill ACES Filmic Tone Mapping +
// N2O Radial Speed-Tunnel Blur & Chromatic Split (ONLY on Nitrous!) + Subtle Raindrop Lens Streaks + Exact Linear->sRGB Output
const UndergroundOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    tExposure: { value: null },
    uTime: { value: 0.0 },
    uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
    uNitroBoost: { value: 0.0 },
    uRainLens: { value: 0.07 },
    uSpeedNorm: { value: 0.0 },
    uExposureScale: { value: 1.08 },
    uBokehStrength: { value: 0.0 },
    uBokehFocusUv: { value: new THREE.Vector2(0.5, 0.44) }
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
    uniform float uBokehStrength;
    uniform vec2 uBokehFocusUv;
    varying vec2 vUv;

    // Universal IEEE-754 HDR NaN/Inf firewall (catches NaN, -Inf, +Inf in both GLSL ES 1.00 and 3.00!)
    vec3 safeHDR(vec3 c) {
      float r = (c.r >= 0.0 && c.r <= 24.0) ? c.r : ((c.r > 24.0 && c.r < 1e20) ? 24.0 : 0.0);
      float g = (c.g >= 0.0 && c.g <= 24.0) ? c.g : ((c.g > 24.0 && c.g < 1e20) ? 24.0 : 0.0);
      float b = (c.b >= 0.0 && c.b <= 24.0) ? c.b : ((c.b > 24.0 && c.b < 1e20) ? 24.0 : 0.0);
      return vec3(r, g, b);
    }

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
          float rCh = safeHDR(texture2D(tDiffuse, clamp(sUv + chromaShift, vec2(0.002), vec2(0.998))).rgb).r;
          float gCh = safeHDR(texture2D(tDiffuse, sUv).rgb).g;
          float bCh = safeHDR(texture2D(tDiffuse, clamp(sUv - chromaShift, vec2(0.002), vec2(0.998))).rgb).b;
          acc += vec3(rCh, gCh, bCh);
        }
        col = acc * 0.20;
        col += vec3(0.010, 0.032, 0.078) * tunnelAmt * 0.36;
      } else if (uBokehStrength > 0.01) {
        // Deterministic 19-Tap 2-Ring Concentric Circular Bokeh DoF (ZERO grainy IGN stipple dither!)
        vec2 fDelta = (baseUv - uBokehFocusUv) * vec2(uAspect * 0.65, 1.0);
        float coc = smoothstep(0.18, 0.58, length(fDelta)) * uBokehStrength;
        if (coc > 0.004) {
          vec3 bSum = safeHDR(texture2D(tDiffuse, baseUv).rgb);
          float wSum = 1.0;
          vec2 radiusScale = vec2(coc * 0.0092 / max(uAspect, 0.5), coc * 0.0092);
          for (int k = 0; k < 18; k++) {
            float r = k < 6 ? 0.48 : 0.98;
            float ang = k < 6 ? (float(k) * 1.04719755) : (float(k - 6) * 0.52359877 + 0.2618);
            vec2 off = vec2(cos(ang), sin(ang)) * r * radiusScale;
            vec3 sc = min(safeHDR(texture2D(tDiffuse, clamp(baseUv + off, vec2(0.002), vec2(0.998))).rgb), vec3(3.6));
            float lumW = 1.0 + smoothstep(0.95, 3.0, max(sc.r, max(sc.g, sc.b))) * 0.95;
            bSum += sc * lumW;
            wSum += lumW;
          }
          col = bSum / max(wSum, 1e-4);
        } else {
          col = safeHDR(texture2D(tDiffuse, baseUv).rgb);
        }
      } else {
        col = safeHDR(texture2D(tDiffuse, baseUv).rgb);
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

// --- Real-Time Planar Wet-Asphalt Mirror Reflection Pass (Half-Res HalfFloat, Zero Camera Clip!) ---
function createPlanarReflectRT() {
  const reflScale = qualityTier === 'ultra' ? 0.55 : 0.34;
  const maxW = qualityTier === 'ultra' ? 1280 : 640;
  const rw = Math.min(maxW, Math.max(256, Math.floor(window.innerWidth * currentDpr * reflScale)));
  const rh = Math.max(180, Math.floor(rw * (window.innerHeight / Math.max(1, window.innerWidth))));
  return new THREE.WebGLRenderTarget(rw, rh, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false
  });
}
let reflectRT = createPlanarReflectRT();
const reflectCamera = new THREE.PerspectiveCamera(58, window.innerWidth / Math.max(1, window.innerHeight), 0.36, 950);
const reflectLook = new THREE.Vector3();
const reflectVP = new THREE.Matrix4();
const reflectClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.08);
road.asphaltMat.uniforms.uReflectMap.value = reflectRT.texture;
road.asphaltMat.uniforms.uHasReflectMap.value = 1.0;

function renderPlanarReflection(planeY) {
  reflectCamera.fov = camera.fov;
  reflectCamera.aspect = camera.aspect;
  reflectCamera.near = camera.near;
  reflectCamera.far = 950;
  reflectCamera.updateProjectionMatrix();

  reflectCamera.position.set(camera.position.x, 2.0 * planeY - camera.position.y, camera.position.z);
  reflectLook.set(camLookCur.x, 2.0 * planeY - camLookCur.y, camLookCur.z);
  reflectCamera.up.set(0, 1, 0);
  reflectCamera.lookAt(reflectLook);
  reflectCamera.updateMatrixWorld(true);

  reflectVP.multiplyMatrices(reflectCamera.projectionMatrix, reflectCamera.matrixWorldInverse);
  road.asphaltMat.uniforms.uReflectVP.value.copy(reflectVP);

  const prevRoadVis = road.roadMesh.visible;
  const prevRainVis = city.rainMesh ? city.rainMesh.visible : false;
  road.roadMesh.visible = false;
  if (city.rainMesh) city.rainMesh.visible = false;

  reflectClipPlane.constant = -planeY + 0.12;
  const prevClip = renderer.clippingPlanes;
  renderer.clippingPlanes = [reflectClipPlane];
  const prevRT = renderer.getRenderTarget();
  renderer.setRenderTarget(reflectRT);
  renderer.clear();
  renderer.render(scene, reflectCamera);
  renderer.setRenderTarget(prevRT);
  renderer.clippingPlanes = prevClip;

  road.roadMesh.visible = prevRoadVis;
  if (city.rainMesh) city.rainMesh.visible = prevRainVis;
}

// --- Live Real-Time Lit <-> Wireframe Inspect Sweep (`X` / mobile `WIRE`) ---
const wireframeSweep = createWireframeSweep(renderer, scene, camera, {
  accentHex: 0x38e4ff,
  secondaryHex: 0xff3b7a,
  backdropHex: 0x050914,
  maxDist: 170.0,
  skipObjects: []
});

// --- Controls, Cinema Director Views & Input State ---
const DIRECTOR_VIEWS = [
  { id: 'chase',  label: 'HERO CHASE',  bokeh: 0.14 },
  { id: 'macro',  label: 'MACRO DRIFT', bokeh: 0.78 },
  { id: 'gantry', label: 'GANTRY TELE', bokeh: 0.42 },
  { id: 'skim',   label: 'WET SKIM',    bokeh: 0.34 },
  { id: 'hood',   label: 'HOOD CAM',    bokeh: 0.0  }
];
const keys = new Set();
const touchState = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
let cameraMode = 0; // 0 = Low Tuner Chase, 1 = Rain-Streaked Hood/Bumper (active race)
let directorViewIdx = 0;
let autoTourActive = false;
let autoTourTimer = 0;
let bokehSmooth = 0.0;
let minimalHud = null;

function syncDirectorDock() {
  // Keep Macro Drift & Gantry Tele 100% cinema-unobstructed; always keep title hidden once race starts!
  if (titleOverlay) {
    if (race.getMode() === 'attract') {
      const hideForCinema = directorViewIdx === 1 || directorViewIdx === 2;
      titleOverlay.classList.toggle('hidden', hideForCinema);
    } else {
      titleOverlay.classList.add('hidden');
    }
  }
}

function toggleAutoTour() {
  autoTourActive = !autoTourActive;
  autoTourTimer = 0;
  if (autoTourActive && directorViewIdx === 0) {
    directorViewIdx = 1; // immediately showcase Macro Wheel Drift when user activates Auto tour
  }
  showCornerCue(autoTourActive ? 'CINEMA TOUR ON' : 'CINEMA TOUR OFF', 'AUTO CAMERA CUTS', 1100, 'cyan');
  syncDirectorDock();
}

function setDirectorView(idx) {
  autoTourActive = false;
  directorViewIdx = ((idx % DIRECTOR_VIEWS.length) + DIRECTOR_VIEWS.length) % DIRECTOR_VIEWS.length;
  if (race.getMode() === 'racing') {
    cameraMode = DIRECTOR_VIEWS[directorViewIdx].id === 'hood' ? 1 : 0;
  }
  camInit = false;
  syncDirectorDock();
}

function cycleAtmosphere() {
  const next = city.setAtmosphere(city.getAtmosphereIndex() + 1, road.asphaltMat);
  syncDirectorDock();
  showCornerCue(next.name, 'ATMOSPHERE PRESET', 1100, 'magenta');
}

function triggerWireSweep() {
  if (wireframeSweep.active) {
    wireframeSweep.setProgress(0);
  } else {
    wireframeSweep.triggerSweep();
  }
  syncDirectorDock();
  return wireframeSweep.active;
}

function applyQualityTier(tier) {
  qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
  currentDpr = qualityTier === 'ultra' ? getRecommendedPixelRatio('ultra') : Math.min(getRecommendedPixelRatio('balanced'), 1.25);
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight);

  renderer.setPixelRatio(currentDpr);
  renderer.setSize(w, h, false);

  const oldRT1 = composer.renderTarget1;
  const oldRT2 = composer.renderTarget2;
  composerRT = createHalfFloatRT(qualityTier);
  composer.reset(composerRT);
  if (oldRT1) oldRT1.dispose();
  if (oldRT2 && oldRT2 !== oldRT1) oldRT2.dispose();
  composer.setPixelRatio(currentDpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  opticsPass.uniforms.uAspect.value = w / h;
  clarityPass.uniforms.uResolution.value.set(Math.floor(w * currentDpr), Math.floor(h * currentDpr));

  const reflScale = qualityTier === 'ultra' ? 0.55 : 0.34;
  const maxW = qualityTier === 'ultra' ? 1280 : 640;
  const rw = Math.min(maxW, Math.max(256, Math.floor(w * currentDpr * reflScale)));
  const rh = Math.max(180, Math.floor(rw * (h / Math.max(1, w))));
  reflectRT.setSize(rw, rh);
}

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

function launchNewRace() {
  autoTourActive = false;
  directorViewIdx = 0;
  cameraMode = 0;
  if (titleOverlay) titleOverlay.classList.add('hidden');
  if (finishOverlay) finishOverlay.classList.remove('visible');
  if (hudRoot) hudRoot.classList.add('active-race');
  clearTouchState();
  race.startRace();
  syncDirectorDock();
}

function toggleCamera() {
  cameraMode = (cameraMode + 1) % 2;
  showCornerCue(cameraMode === 0 ? 'TUNER CHASE CAM' : 'HOOD / BUMPER CAM', 'PRESS C TO SWITCH', 950, 'cyan');
}

minimalHud = mountMinimalHUD({
  renderBack: false,
  renderTitle: false,
  viewpoints: DIRECTOR_VIEWS.map((v, idx) => ({
    label: v.label,
    onSelect: () => {
      audio.unlock();
      setDirectorView(idx);
    }
  })),
  onQualityChange: (tier) => {
    applyQualityTier(tier);
    showCornerCue(tier === 'ultra' ? 'ULTRA 4× MSAA' : 'BALANCED 60 FPS', 'QUALITY PRESET', 1100, 'cyan');
  },
  onSoundToggle: () => {
    audio.unlock();
    audio.toggleMute();
    return !audio.isMuted();
  },
  onWireframeToggle: () => {
    audio.unlock();
    return triggerWireSweep();
  },
  extraActions: [
    {
      label: 'Atmosphere',
      onClick: () => {
        audio.unlock();
        cycleAtmosphere();
      }
    },
    {
      label: 'Underglow [U]',
      onClick: () => {
        audio.unlock();
        const preset = race.cycleUnderglow();
        showCornerCue(`UNDERGLOW · ${preset.name}`, 'PRESS U TO CYCLE', 950, 'magenta');
      }
    },
    {
      label: 'Cinema Tour',
      onClick: () => {
        audio.unlock();
        toggleAutoTour();
      }
    },
    {
      label: 'Restart Race [R]',
      onClick: () => {
        audio.unlock();
        launchNewRace();
      }
    }
  ],
  bindCleanCanvasKey: true
});

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();

  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
    e.preventDefault();
    triggerWireSweep();
    return;
  }

  // Launch straight into race from title screen on any primary key!
  if (race.getMode() === 'attract' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
    if (['Enter', 'Space', 'KeyW', 'ArrowUp', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      launchNewRace();
      keys.add(e.code);
      return;
    }
  }

  if (!e.repeat) {
    if (e.code === 'KeyU') {
      const preset = race.cycleUnderglow();
      showCornerCue(`UNDERGLOW · ${preset.name}`, 'PRESS U TO CYCLE', 950, 'magenta');
    } else if (e.code === 'KeyC') {
      toggleCamera();
    } else if (e.code === 'KeyM') {
      audio.toggleMute();
    } else if (e.code === 'KeyB') {
      audio.toggleMusic();
      showCornerCue(audio.isMusicEnabled() ? 'LYRIA SCORE ON' : 'LYRIA SCORE OFF', 'WANGAN MIDNIGHT', 950, 'cyan');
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
if (btnStart) btnStart.addEventListener('click', () => { audio.unlock(); launchNewRace(); });
if (btnRestartFinish) btnRestartFinish.addEventListener('click', () => { audio.unlock(); launchNewRace(); });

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

// --- Dynamic Camera Rig (Spring-Damped Drift Chase Cam, Cinema Views, Rain-Streaked Hood Cam) ---
const camPosCur = new THREE.Vector3();
const camLookCur = new THREE.Vector3();
const camVel = new THREE.Vector3();
const camTargetPos = new THREE.Vector3();
const camTargetLook = new THREE.Vector3();
const _camUp = new THREE.Vector3(0, 1, 0);
const _camDelta = new THREE.Vector3();
let camInit = false;
let currentFov = 56;
let camRollCur = 0;
let lensRainSmooth = 0.07;
let debugCameraOverride = 'none'; // 'none' | 'closeup' | 'rear_closeup'
const _chaseDir = new THREE.Vector3();
const _velDir = new THREE.Vector3(0, 0, -1);
const _chaseDirSmooth = new THREE.Vector3(0, 0, -1);
const _focusProj = new THREE.Vector3();
let chaseDirInit = false;

function updateCamera(dt, time, state) {
  const p = state.player;
  const s = p.sample;
  const spdRatio = THREE.MathUtils.clamp(Math.abs(p.speed) / 88, 0, 1);
  let snapCamera = false;
  let targetCamRoll = 0.0;

  // True ground travel velocity vector (cleanly decoupled from drifted car nose!)
  if (p.worldVel.lengthSq() > 9.0) {
    _velDir.copy(p.worldVel).normalize();
  } else {
    _velDir.copy(s.tangent).normalize();
  }

  // Velocity-anchored chase axis with restrained 28% chassis-yaw bias so deep drifts reveal the full 3/4 wet flank!
  _chaseDir.copy(_velDir).lerp(p.worldForward, 0.28).normalize();
  if (!chaseDirInit || !camInit) {
    _chaseDirSmooth.copy(_chaseDir);
    chaseDirInit = true;
  } else {
    const dirRate = state.mode === 'attract' ? 4.4 : 5.4;
    _chaseDirSmooth.lerp(_chaseDir, 1 - Math.exp(-dt * dirRate)).normalize();
  }

  if (debugCameraOverride === 'closeup') {
    const sideSign = p.lateral > 0 ? -1 : 1;
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, 4.15)
      .addScaledVector(p.worldRight, sideSign * 2.65)
      .addScaledVector(s.up, 1.08);
    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, -0.35)
      .addScaledVector(s.up, 0.56);
    currentFov = 46;
    snapCamera = true;
  } else if (debugCameraOverride === 'rear_closeup') {
    const sideSign = p.lateral > 0 ? -1 : 1;
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, -4.15)
      .addScaledVector(p.worldRight, sideSign * 2.35)
      .addScaledVector(s.up, 1.12);
    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, 0.55)
      .addScaledVector(s.up, 0.58);
    currentFov = 48;
    snapCamera = true;
  } else if (state.mode === 'attract' || state.mode === 'finished') {
    if (autoTourActive) {
      autoTourTimer += dt;
      if (autoTourTimer >= 5.2) {
        autoTourTimer = 0;
        directorViewIdx = (directorViewIdx + 1) % 4;
        syncDirectorDock();
      }
    }

    const view = DIRECTOR_VIEWS[directorViewIdx] || DIRECTOR_VIEWS[0];
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const isPortrait = aspect < 0.85;
    const maxCamLat = road.track.halfWidth - 2.3;
    const driftBlend = THREE.MathUtils.smoothstep(Math.abs(p.slipAngle), 0.05, 0.24);

    if (view.id === 'macro') {
      const sideSign = p.lateral > 0.5 ? -1 : 1;
      const macroOrbit = Math.sin(time * 0.42) * 0.22;
      const sideOff = sideSign * (isPortrait ? 3.85 : 3.25);
      camTargetPos.copy(p.worldPos)
        .addScaledVector(p.worldForward, -4.65 + macroOrbit)
        .addScaledVector(p.worldRight, sideOff)
        .addScaledVector(s.up, 0.96 + Math.sin(time * 0.7) * 0.04);
      camTargetLook.copy(p.worldPos)
        .addScaledVector(p.worldForward, -0.15)
        .addScaledVector(s.up, 0.56);
      const targetFov = isPortrait ? 54 : 44;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 4.5));
      snapCamera = true;
    } else if (view.id === 'gantry') {
      const sideSign = p.lateral > 0 ? -1 : 1;
      const latOff = sideSign * (isPortrait ? 2.15 : 3.25);
      const aheadDist = isPortrait ? 8.2 : 7.6;
      camTargetPos.copy(p.worldPos)
        .addScaledVector(_chaseDirSmooth, aheadDist)
        .addScaledVector(s.right, latOff)
        .addScaledVector(s.up, 1.18 + Math.sin(time * 0.35) * 0.08);
      camTargetLook.copy(p.worldPos)
        .addScaledVector(_chaseDirSmooth, 0.25)
        .addScaledVector(s.up, 0.68);
      const targetFov = isPortrait ? 50 : 40;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 4.2));
      snapCamera = true;
      opticsPass.uniforms.uBokehFocusUv.value.set(0.5, 0.50);
    } else if (view.id === 'skim') {
      const sideSign = p.lateral > 0 ? -1 : 1;
      const backDist = isPortrait ? 6.2 : 4.8;
      const latOff = sideSign * (isPortrait ? 0.65 : 1.35);
      camTargetPos.copy(p.worldPos)
        .addScaledVector(_chaseDirSmooth, -backDist)
        .addScaledVector(s.right, latOff)
        .addScaledVector(s.up, 0.56);
      camTargetLook.copy(p.worldPos)
        .addScaledVector(_chaseDirSmooth, 14.0)
        .addScaledVector(s.up, 0.68);
      const targetFov = isPortrait ? 64 : 56;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 4.5));
      opticsPass.uniforms.uBokehFocusUv.value.set(0.5, 0.44);
    } else if (view.id === 'hood') {
      camTargetPos.copy(p.worldPos)
        .addScaledVector(p.worldForward, 0.78)
        .addScaledVector(p.worldUp, 1.06);
      camTargetLook.copy(p.worldPos)
        .addScaledVector(p.worldForward, 28.0)
        .addScaledVector(p.worldUp, 0.92);
      const targetFov = isPortrait ? 78 : 72;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 6.5));
      snapCamera = true;
    } else {
      // HERO CHASE: Sweeps outside drift apex to show gleaming 3/4 wet clearcoat profile & skyline focal tower!
      const straightSweep = isPortrait ? (Math.sin(time * 0.34) * 0.22) : (1.36 + Math.sin(time * 0.34) * 0.24);
      const driftSweep = -Math.sign(p.slipAngle || 1) * (isPortrait ? 0.60 : (1.58 + Math.abs(p.slipAngle) * 2.55));
      const desiredSweep = THREE.MathUtils.lerp(straightSweep, driftSweep, driftBlend);
      const clampedLat = THREE.MathUtils.clamp(p.lateral + desiredSweep, -maxCamLat, maxCamLat) - p.lateral;
      const heightBob = (isPortrait ? 1.54 : 1.38) + Math.sin(time * 0.40) * 0.04 + driftBlend * 0.12;
      const backDist = (isPortrait ? 5.65 : 4.35) + Math.cos(time * 0.34) * 0.12 + p.nitroActive * 0.38 + driftBlend * 0.42;

      camTargetPos.copy(p.worldPos)
        .addScaledVector(_chaseDirSmooth, -backDist)
        .addScaledVector(s.right, clampedLat)
        .addScaledVector(s.up, heightBob);

      camTargetLook.copy(p.worldPos)
        .addScaledVector(_chaseDirSmooth, isPortrait ? 14.0 : 17.5)
        .addScaledVector(s.right, -clampedLat * 0.22)
        .addScaledVector(s.up, isPortrait ? 0.72 : 0.86);

      const targetFov = (isPortrait ? 65 : 53) + spdRatio * 4.2 + p.nitroActive * 6.5 + driftBlend * 2.4;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 4.5));
      targetCamRoll = THREE.MathUtils.clamp(-p.slipAngle * 0.075, -0.042, 0.042);
      opticsPass.uniforms.uBokehFocusUv.value.set(0.5, 0.44);
    }

    const desiredBokeh = view.bokeh || 0.0;
    bokehSmooth = THREE.MathUtils.lerp(bokehSmooth, desiredBokeh, 1 - Math.exp(-dt * 4.5));
  } else if (cameraMode === 0) {
    // Low Tuner Spring-Damped Chase Cam: swings gracefully outside the drift apex + widens FOV smoothly on N2O boost!
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const isPortrait = aspect < 0.85;
    const absSlip = Math.abs(p.slipAngle);
    const driftApexSwing = THREE.MathUtils.clamp(
      -p.slipAngle * (isPortrait ? 1.45 : 3.05) - p.steerSmoothed * 0.32,
      isPortrait ? -1.05 : -1.68,
      isPortrait ? 1.05 : 1.68
    );
    const maxCamLat = road.track.halfWidth - 2.25;
    const clampedLat = THREE.MathUtils.clamp(p.lateral + driftApexSwing, -maxCamLat, maxCamLat) - p.lateral;

    const backDist = (isPortrait ? 6.45 : 4.78) + spdRatio * 0.48 + p.nitroActive * 0.72 + absSlip * 0.92;
    const camHeight = (isPortrait ? 1.82 : 1.48) + absSlip * 0.14 + p.nitroActive * 0.05;

    camTargetPos.copy(p.worldPos)
      .addScaledVector(_chaseDirSmooth, -backDist)
      .addScaledVector(s.right, clampedLat)
      .addScaledVector(s.up, camHeight);

    camTargetLook.copy(p.worldPos)
      .addScaledVector(_chaseDirSmooth, isPortrait ? 13.0 : 16.5)
      .addScaledVector(s.right, -clampedLat * 0.22 + p.slipAngle * 1.4)
      .addScaledVector(s.up, isPortrait ? 0.56 : 0.88);

    // Smooth speed & N2O FOV expansion (56° -> 64° cruising -> ~73.5° N2O surge!)
    const targetFov = (isPortrait ? 64 : 56) + spdRatio * 8.0 + p.nitroActive * 9.5 + absSlip * 3.8;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 5.2));
    targetCamRoll = THREE.MathUtils.clamp(-p.slipAngle * 0.088 - p.steerSmoothed * 0.022, -0.054, 0.054);
  } else {
    // Rain-Streaked Hood / Bumper Cam (skimming crisply over the vented carbon hood!)
    camTargetPos.copy(p.worldPos)
      .addScaledVector(p.worldForward, 0.78)
      .addScaledVector(p.worldUp, 1.06);

    camTargetLook.copy(p.worldPos)
      .addScaledVector(p.worldForward, 28.0)
      .addScaledVector(p.worldUp, 0.92);

    const targetFov = 72 + spdRatio * 7.0 + p.nitroActive * 10.5;
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 7.5));
    targetCamRoll = THREE.MathUtils.clamp(-p.slipAngle * 0.055, -0.036, 0.036);
    snapCamera = true;
  }

  // Glass-smooth chase camera with ultra-subtle N2O micro-rumble only at peak boost (ZERO bounce/jitter!)
  const shakeAmt = state.mode === 'racing' ? (p.nitroActive * 0.0025) : 0.0;
  if (shakeAmt > 0.0005) {
    camTargetPos.x += Math.sin(time * 43.0) * shakeAmt;
    camTargetPos.y += Math.cos(time * 51.0) * shakeAmt;
  }

  if (!camInit || snapCamera) {
    camPosCur.copy(camTargetPos);
    camLookCur.copy(camTargetLook);
    camVel.set(0, 0, 0);
    camRollCur = targetCamRoll;
    camInit = true;
  } else {
    // Over-damped cinema chase spring (silky drift tracking with ZERO rubber-band bounce!)
    const stiffness = state.mode === 'attract' ? 42.0 : 68.0;
    const damping = 2.0 * Math.sqrt(stiffness) * 1.15;
    const subDt = Math.min(dt, 0.033);
    _camDelta.subVectors(camTargetPos, camPosCur);
    camVel.x += (_camDelta.x * stiffness - camVel.x * damping) * subDt;
    camVel.y += (_camDelta.y * stiffness - camVel.y * damping) * subDt;
    camVel.z += (_camDelta.z * stiffness - camVel.z * damping) * subDt;
    camPosCur.addScaledVector(camVel, subDt);

    // Clamp max spring lag distance so 190 MPH N2O stays locked cleanly behind the car
    _camDelta.subVectors(camPosCur, camTargetPos);
    const maxLag = state.mode === 'attract' ? 1.25 : 0.90;
    if (_camDelta.lengthSq() > maxLag * maxLag) {
      _camDelta.setLength(maxLag);
      camPosCur.copy(camTargetPos).add(_camDelta);
    }

    const smoothLook = 1 - Math.exp(-dt * (state.mode === 'attract' ? 9.5 : 14.5));
    camLookCur.lerp(camTargetLook, smoothLook);
    camRollCur = THREE.MathUtils.lerp(camRollCur, targetCamRoll, 1 - Math.exp(-dt * 7.0));
  }

  // Apply gentle drift horizon roll via camera up vector
  _camUp.set(0, 1, 0).addScaledVector(s.right, Math.sin(camRollCur)).normalize();
  camera.up.copy(_camUp);
  camera.position.copy(camPosCur);
  camera.lookAt(camLookCur);

  if (Math.abs(camera.fov - currentFov) > 0.02) {
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  // Project hero car center into screen UV so optical Bokeh DoF ALWAYS keeps the hero car razor-sharp!
  _focusProj.copy(p.worldPos).addScaledVector(s.up, 0.58).project(camera);
  opticsPass.uniforms.uBokehFocusUv.value.set(
    THREE.MathUtils.clamp(_focusProj.x * 0.5 + 0.5, 0.15, 0.85),
    THREE.MathUtils.clamp(_focusProj.y * 0.5 + 0.5, 0.15, 0.85)
  );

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

// Initialize minimal HUD sync
syncDirectorDock();

// --- Resize Handler ---
function handleResize() {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight);
  currentDpr = getRecommendedPixelRatio(qualityTier);
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  composer.setPixelRatio(currentDpr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  opticsPass.uniforms.uAspect.value = w / h;
  clarityPass.uniforms.uResolution.value.set(Math.floor(w * currentDpr), Math.floor(h * currentDpr));

  const reflScale = qualityTier === 'ultra' ? 0.55 : 0.34;
  const maxW = qualityTier === 'ultra' ? 1280 : 640;
  const rw = Math.min(maxW, Math.max(256, Math.floor(w * currentDpr * reflScale)));
  const rh = Math.max(180, Math.floor(rw * (h / Math.max(1, w))));
  reflectRT.setSize(rw, rh);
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
  frameParity++;

  const input = getPlayerInput();
  const state = race.update(dt, elapsed, input);

  updateCamera(dt, elapsed, state);

  // Enforce Meridian-Drive-style near-camera separation & cull guard BEFORE updating wet-road decals!
  race.enforceNearCameraGuard(camera.position);

  // Update Wet Asphalt Shader (underglow pools, dual headlights, taillight puddle reflections, grounded contact AO, rain ripples)
  road.update(elapsed, state.nitroActive, state.underglows, state.headlight, state.taillights, state.carContacts);

  // Update Midnight Cityscape (storm sky clouds, parallax interior towers, neon kanban, smooth tunnelBlend rain cutoff!)
  const tunnelBlendVal = state.player.tunnelBlend ?? (state.player.inTunnel ? 1.0 : 0.0);
  city.update(elapsed, camera.position, state.player.worldVel, tunnelBlendVal);

  // Real-time planar mirror reflection pass (every 2nd frame in Balanced 60 FPS tier, every frame in Ultra!)
  if (qualityTier === 'ultra' || (frameParity & 1) === 1 || frameParity <= 4) {
    renderPlanarReflection(state.player.worldPos.y + 0.02);
  }

  // Update Eye-Adaptation, Bokeh DoF, ACES Filmic Optics & Clamped Unsharp Clarity Pass
  if (state.mode === 'racing') {
    bokehSmooth = THREE.MathUtils.lerp(bokehSmooth, 0.0, 1 - Math.exp(-dt * 8.0));
  }
  eyeAdaptPass.material.uniforms.uTunnelBlend.value = tunnelBlendVal;
  opticsPass.uniforms.tExposure.value = eyeAdaptPass.texture;
  opticsPass.uniforms.uTime.value = elapsed;
  opticsPass.uniforms.uNitroBoost.value = state.nitroActive;
  opticsPass.uniforms.uRainLens.value = debugCameraOverride === 'none' ? lensRainSmooth : 0.0;
  opticsPass.uniforms.uSpeedNorm.value = THREE.MathUtils.clamp(state.speedMph / 200, 0, 1);
  opticsPass.uniforms.uBokehStrength.value = bokehSmooth;
  clarityPass.uniforms.uTime.value = elapsed;

  updateHud(state);

  composer.render(dt);
  wireframeSweep.update(dt, elapsed);
  wireframeSweep.render();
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
    qualityTier,
    dpr: currentDpr,
    planarEveryNFrames: qualityTier === 'ultra' ? 1 : 2,
  }),
  startRace: () => launchNewRace(),
  setAttractNitro: (on) => {
    race.player._forceAttractNitro = on === null ? null : Boolean(on);
  },
  setQuality: (tier) => applyQualityTier(tier),
  setView: (idx = 0) => setDirectorView(idx),
  toggleAutoTour: () => toggleAutoTour(),
  setAtmosphere: (idx = 0) => {
    city.setAtmosphere(idx, road.asphaltMat);
    syncDirectorDock();
  },
  toggleWireframe: () => triggerWireSweep(),
  setCameraOverride: (mode = 'none') => {
    debugCameraOverride = mode;
    camInit = false;
  },
  jumpToZone: (uFrac) => {
    const d = road.track.wrapDist(uFrac * road.track.totalLength);
    const offsets = [0, 32, 68, 108];
    const lanes = [-2.2, 3.6, -4.0, 3.2];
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
  toggleHud: () => (minimalHud ? minimalHud.toggleCleanCanvas() : false),
};

v2Assets.allReadyPromise.finally(() => {
  redlineLoader.setProgress(0.96, 'Warming wet-asphalt reflections…');
  redlineLoader.done();
});

requestAnimationFrame(animate);
