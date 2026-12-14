import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import {
  CanyonTerrainSystem,
  getCanyonCenter,
  getTerrainHeight,
  getTerrainNormal,
  getCloudRiverFactor,
  SECTORS,
} from './terrain.js';
import { AtmosphericSkySystem, VolumetricCloudPass } from './sky.js';
import { SupersonicCraft } from './craft.js';
import { ThermosphereAudio } from './audio.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { getNetProgress, subscribeNetProgress } from '../engine/afterlight/net-queue.js';

const loader = createGracefulLoader({
  title: 'Thermosphere',
  subtitle: 'Orbital-to-Deck · Supersonic Canyon Slalom',
  accent: '#ff9b4a',
  bg: '#050812',
  bgMid: '#161428',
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

/**
 * THERMOSPHERE — Main Runtime, Merged Post-Processing, Flight Physics & 60s Arcade Loop
 */

// --- GPU 1x1 Ping-Pong Real-Time Eye-Adaptation Auto-Exposure Shader ---
const AutoExposureShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tSceneHDR;
    uniform sampler2D tPrevExp;
    uniform float uDt;
    uniform float uInit;
    uniform float uAltitude;
    uniform float uCloudFlash;

    varying vec2 vUv;

    void main() {
      // Center-weighted 7x7 grid geometric-mean log luminance (smooth, zero flicker/pumping!)
      float logSum = 0.0;
      float wSum = 0.0;
      for (int y = 0; y < 7; y++) {
        for (int x = 0; x < 7; x++) {
          vec2 suv = vec2((float(x) + 0.5) / 7.0, (float(y) + 0.5) / 7.0);
          vec3 c = texture2D(tSceneHDR, suv).rgb;
          // Tight outlier clamp prevents solar disk / specular glints from flickering exposure
          float lum = dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722));
          float w = 1.40 - length(suv - vec2(0.5));
          logSum += log(clamp(lum, 0.045, 3.0)) * w;
          wSum += w;
        }
      }
      float avgLum = exp(logSum / max(wSum, 1e-4));
      // Account for cloud-deck penetration flash so iris contracts smoothly as you pierce sunlit clouds
      float effectiveLum = avgLum + uCloudFlash * 0.42;
      // Calibrated middle-grey key: deep obsidian orbital space (0.18) -> rich high-contrast golden canyon (0.24)
      float orbitT = smoothstep(0.30, 0.90, uAltitude);
      float targetKey = mix(0.24, 0.18, orbitT);
      float maxExp = mix(1.12, 1.04, orbitT);
      float desiredExp = clamp(targetKey / max(effectiveLum, 0.088), 0.76, maxExp);

      float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
      if (!(prevExp > 0.1 && prevExp < 5.0)) prevExp = desiredExp;
      // Silky flicker-free adaptation (never pumps during fast canyon turns!)
      float adaptSpeed = (desiredExp < prevExp) ? 1.15 : 0.65;
      float adapted = (uInit > 0.5)
        ? desiredExp
        : mix(prevExp, desiredExp, clamp(1.0 - exp(-uDt * adaptSpeed), 0.0, 1.0));

      gl_FragColor = vec4(adapted, avgLum, desiredExp, 1.0);
    }
  `,
};

// --- Merged Final Screen-FX Shader (Shadow-Occluded God-Rays + Mach Blur/CA + Canopy Glint + Eye-Adapted AgX Filmic) ---

const ScreenFXShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tAutoExp: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.62, 0.72) },
    uSunVisible: { value: 1.0 },
    uAltitude: { value: 1.0 },
    uSpeedBlur: { value: 0.0 },
    uMachPulse: { value: 0.0 },
    uCloudFlash: { value: 0.0 },
    uMoisture: { value: 0.0 },
    uCockpit: { value: 0.0 },
    uPlasmaGlow: { value: 0.0 },
    uSkimGlow: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uTime: { value: 0.0 },
    uAspect: { value: 16 / 9 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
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

    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tAutoExp;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform float uAltitude;
    uniform float uSpeedBlur;
    uniform float uMachPulse;
    uniform float uCloudFlash;
    uniform float uMoisture;
    uniform float uCockpit;
    uniform float uPlasmaGlow;
    uniform float uSkimGlow;
    uniform float uDamageFlash;
    uniform float uTime;
    uniform float uAspect;
    uniform vec2 uResolution;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // Subtle GoPro cockpit wide-angle barrel warp
    vec2 barrelWarp(vec2 uv, float k) {
      vec2 p = uv * 2.0 - 1.0;
      float r2 = dot(p, p);
      p *= 1.0 + k * r2;
      return p * 0.5 + 0.5;
    }

    // Stephen Hill fitted ACES RRT+ODT Filmic Tone Mapping (clean highlight roll-off, rich orbital blacks & fiery plasma)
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
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      // Subtle GoPro barrel distortion active only in Cockpit Cam
      vec2 uv = mix(vUv, barrelWarp(vUv, 0.068), uCockpit);

      // Organic randomized visor moisture micro-refraction (Cockpit Cam visor periphery ONLY — zero chase polka-dot grid!)
      vec2 centerVec = uv - 0.5;
      float rad = length(centerVec * vec2(uAspect, 1.0));
      float dropMask = 0.0;
      if (uMoisture > 0.02 && uCockpit > 0.5) {
        vec2 grid = uv * vec2(18.0 * uAspect, 18.0);
        grid.y += uTime * 1.6;
        vec2 cell = floor(grid);
        vec2 rndOff = vec2(hash12(cell + 1.7), hash12(cell + 29.3)) - 0.5;
        vec2 f = fract(grid) - 0.5 - rndOff * 0.62;
        float h = hash12(cell);
        if (h > 0.80) {
          float dropRad = 0.07 + 0.09 * hash12(cell + 7.1);
          float dropR = length(f);
          float edgeOnly = smoothstep(0.56, 1.04, rad);
          float bead = (1.0 - smoothstep(dropRad * 0.45, dropRad, dropR)) * edgeOnly;
          uv += f * bead * 0.032 * uMoisture;
          dropMask = pow(bead, 2.0) * uMoisture * 0.35;
        }
      }

      // Radial Mach Speed-Blur & Peripheral Chromatic Aberration
      vec2 dirFromCenter = uv - 0.5;
      float caStrength = (0.0012 + uSpeedBlur * 0.0065 + uMachPulse * 0.009) * smoothstep(0.18, 0.85, rad);
      vec2 safeUv = clamp(uv, 0.001, 0.999);

      vec3 col;
      if (uSpeedBlur > 0.03 || uMachPulse > 0.03) {
        float blurAmt = (uSpeedBlur * 0.015 + uMachPulse * 0.022) * smoothstep(0.22, 0.9, rad);
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 5; i++) {
          float f = float(i) / 4.0;
          vec2 sUv = clamp(safeUv - dirFromCenter * (blurAmt * f), 0.001, 0.999);
          acc.r += texture2D(tDiffuse, clamp(sUv + dirFromCenter * caStrength, 0.001, 0.999)).r;
          acc.g += texture2D(tDiffuse, sUv).g;
          acc.b += texture2D(tDiffuse, clamp(sUv - dirFromCenter * caStrength, 0.001, 0.999)).b;
        }
        col = acc * 0.2;
      } else {
        col.r = texture2D(tDiffuse, clamp(safeUv + dirFromCenter * caStrength, 0.001, 0.999)).r;
        col.g = texture2D(tDiffuse, safeUv).g;
        col.b = texture2D(tDiffuse, clamp(safeUv - dirFromCenter * caStrength, 0.001, 0.999)).b;
      }

      // 16-Tap IGN-Jittered Shadow-Occluded Golden Canyon God-Rays
      // Hardware scene depth ensures canyon mesas, spires, arches & craft carve razor-crisp occluding shadows!
      if (uSunVisible > 0.02) {
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime * 19.3) * 32.0, vec2(0.06711056, 0.00583715))));
        vec2 toSun = safeUv - uSunScreenPos;
        float rayLen = length(toSun);
        vec2 deltaUv = toSun * (min(0.56, rayLen) / max(rayLen, 0.0001) / 16.0);
        vec2 rayUv = safeUv - deltaUv * ign;
        float illumDecay = 1.0;
        vec3 rayAccum = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          rayUv -= deltaUv;
          vec2 clampedRay = clamp(rayUv, 0.002, 0.998);
          float dSample = texture2D(tDepth, clampedRay).r;
          // Exact 24-bit perspective sky test (near=0.25..0.7, far=22000; sky has depthWrite=false -> 1.0)
          float skyOpen = smoothstep(0.99975, 0.99998, dSample);
          vec3 s = min(texture2D(tDiffuse, clampedRay).rgb, vec3(2.35));
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          float bright = smoothstep(0.60, 1.95, lum);
          rayAccum += s * skyOpen * bright * illumDecay;
          illumDecay *= 0.875;
        }
        float sunDist = length((safeUv - uSunScreenPos) * vec2(uAspect, 1.0));
        float radialFade = exp(-sunDist * 1.38);
        // Strong golden atmospheric shafts in low canyon air, restrained in thin orbital vacuum
        float canyonAtmo = mix(1.0, 0.14, smoothstep(0.18, 0.82, uAltitude));
        vec3 godRay = rayAccum * (0.024 * uSunVisible * radialFade * canyonAtmo) * vec3(1.25, 0.84, 0.44);
        col += min(godRay, vec3(0.46, 0.28, 0.13));
      }

      // Scratched-Canopy GoPro Glint (Cockpit Cam only — silky optical radial micro-scratches, zero grid tiling)
      if (uCockpit > 0.02) {
        vec2 pSun = (safeUv - uSunScreenPos) * vec2(uAspect, 1.0);
        float sunDist = length(pSun);
        float sunAngle = atan(pSun.y, pSun.x);
        float sunProximity = exp(-sunDist * 3.0) * uSunVisible;
        // Organic concentric polycarbonate wipe-scratches catching low golden-hour sun flare
        float ring1 = pow(max(0.0, sin(sunDist * 92.0 + sin(sunAngle * 3.0) * 1.4)), 22.0);
        float ring2 = pow(max(0.0, sin(sunDist * 165.0 - cos(sunAngle * 5.0) * 1.8)), 28.0);
        float fineArc = smoothstep(0.06, 0.35, sunDist) * (ring1 * 0.06 + ring2 * 0.045);
        float anamorphicStreak = exp(-abs(pSun.y) * 30.0) * exp(-abs(pSun.x) * 3.6) * 0.10;
        float glint = (fineArc + anamorphicStreak) * sunProximity * uCockpit;
        col += vec3(1.20, 0.86, 0.52) * glint;

        // Subtle curved dark visor rim framing corners
        float visorMask = smoothstep(0.90, 1.26, rad);
        col *= mix(1.0, 0.66, visorMask * uCockpit);
      }

      // Cloud-penetration moisture bloom flash & refractive droplet specular sparkles
      col += vec3(1.18, 1.05, 0.88) * uCloudFlash * 0.28;
      col += vec3(1.05, 0.98, 0.92) * dropMask * 0.16;

      // Subtle edge warmth during high-energy plasma re-entry or <18m Ground-Effect skim (clean space borders!)
      float edgeMask = smoothstep(0.68, 1.32, rad);
      col += vec3(1.15, 0.34, 0.07) * edgeMask * uPlasmaGlow * 0.045;
      col += vec3(1.05, 0.62, 0.16) * smoothstep(0.50, 1.18, rad) * uSkimGlow * 0.14;
      col += vec3(1.6, 0.16, 0.12) * smoothstep(0.45, 1.15, rad) * uDamageFlash * 0.45;

      // Real-time eye-adaptation exposure + crisp ACES Filmic tone mapping
      float adaptedExp = clamp(texture2D(tAutoExp, vec2(0.5)).r, 0.68, 1.20);
      vec3 mapped = acesFilmic(col * adaptedExp);

      // Clamped Afterlight Unsharp Clarity ([-18%, +24%] of pixel value, zero ringing!)
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 nL = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2(-px.x, 0.0), 0.001, 0.999)).rgb * adaptedExp);
      vec3 nR = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2( px.x, 0.0), 0.001, 0.999)).rgb * adaptedExp);
      vec3 nD = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2(0.0, -px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 nU = acesFilmic(texture2D(tDiffuse, clamp(safeUv + vec2(0.0,  px.y), 0.001, 0.999)).rgb * adaptedExp);
      vec3 blur = mapped * 0.44 + (nL + nR + nD + nU) * 0.14;
      vec3 sharpDelta = clamp((mapped - blur) * 0.85, -0.18 * mapped, 0.24 * mapped);
      col = clamp(mapped + sharpDelta, 0.0, 1.0);

      // Clean optical vignette
      float vig = 1.0 - smoothstep(0.58, 1.32, rad) * 0.24;
      col *= vig;

      // Safe NaN-proof linear -> sRGB transfer
      col = max(col, vec3(0.0));
      col = linearToSRGB(col);
      float dither = (hash12(gl_FragCoord.xy + fract(uTime * 13.7)) - 0.5) / 255.0;
      col = clamp(col + dither, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Custom EffectComposer Final Pass combining GPU 1x1 Ping-Pong Eye-Adaptation Auto-Exposure
 * with Shadow-Occluded Golden Canyon God-Rays & Authentic AgX Filmic Tone Mapping.
 */
class ThermosphereScreenFXPass extends Pass {
  constructor(getDepthTexture) {
    super();
    this.getDepthTexture = getDepthTexture;
    this.needsSwap = true;
    this.dt = 0.016;
    this._expIdx = 0;
    this._expInit = false;

    this.fallbackDepth = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    this.fallbackDepth.needsUpdate = true;

    const expOpts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.expRTs = [new THREE.WebGLRenderTarget(1, 1, expOpts), new THREE.WebGLRenderTarget(1, 1, expOpts)];

    this.autoExpMat = new THREE.ShaderMaterial({
      uniforms: {
        tSceneHDR: { value: null },
        tPrevExp: { value: this.expRTs[0].texture },
        uDt: { value: 0.016 },
        uInit: { value: 1.0 },
        uAltitude: { value: 1.0 },
        uCloudFlash: { value: 0.0 },
      },
      vertexShader: AutoExposureShader.vertexShader,
      fragmentShader: AutoExposureShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.autoExpQuad = new FullScreenQuad(this.autoExpMat);

    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(ScreenFXShader.uniforms),
      vertexShader: ScreenFXShader.vertexShader,
      fragmentShader: ScreenFXShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.uniforms = this.material.uniforms;
    this.fsQuad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    // 1. Update 1x1 ping-pong real-time eye-adaptation exposure on GPU
    const prevRT = this.expRTs[this._expIdx];
    const currRT = this.expRTs[1 - this._expIdx];
    this._expIdx = 1 - this._expIdx;

    this.autoExpMat.uniforms.tSceneHDR.value = readBuffer.texture;
    this.autoExpMat.uniforms.tPrevExp.value = prevRT.texture;
    this.autoExpMat.uniforms.uDt.value = Math.min(this.dt, 0.1);
    this.autoExpMat.uniforms.uInit.value = this._expInit ? 0.0 : 1.0;
    this.autoExpMat.uniforms.uAltitude.value = this.uniforms.uAltitude.value;
    this.autoExpMat.uniforms.uCloudFlash.value = this.uniforms.uCloudFlash.value;

    renderer.setRenderTarget(currRT);
    this.autoExpQuad.render(renderer);
    this._expInit = true;

    // 2. Final Screen-FX + Shadow-Occluded God-Rays + Eye-Adapted AgX Tone Map
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = (this.getDepthTexture && this.getDepthTexture()) || this.fallbackDepth;
    this.uniforms.tAutoExp.value = currRT.texture;

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
    }
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.expRTs[0].dispose();
    this.expRTs[1].dispose();
    this.fallbackDepth.dispose();
    this.autoExpMat.dispose();
    this.autoExpQuad.dispose();
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

// --- Utility: Telemetry Altitude Display Scaling (World Y -> Realistic Orbital Meters) ---
function getDisplayAltitude(worldY) {
  if (worldY <= 400) return Math.max(0, worldY);
  // Smooth nonlinear map from world 400..2500m -> 400..15,200m orbital telemetry
  const extra = worldY - 400;
  return 400 + extra * 1.45 + Math.pow(extra / 1000, 2.35) * 2050;
}

class ThermosphereGame {
  constructor() {
    this.container = document.getElementById('viewport');
    // Dramatic oblique golden-hour sun raking across canyon walls (sunlit left wall + golden floor edge vs indigo right cliff!)
    this.sunDir = new THREE.Vector3(0.39, 0.38, -0.84).normalize();

    this._initRenderer();
    this._initScene();
    this._initPostProcessing();
    this._initState();
    this._initDOM();
    this._bindEvents();

    // Start live attract orbital-dive loop immediately
    this._resetAttractPose();
    this._lastFrameTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
    finishLoaderWhenAssetsReady();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const isMobile = window.matchMedia?.('(pointer: coarse)')?.matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.targetDpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
    this.renderer.setPixelRatio(this.targetDpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    // Single linear-HDR tone mapping happens exclusively in ScreenFXShader!
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / window.innerHeight,
      1.0,
      22000
    );

    // High-contrast golden-hour raking key light + cool twilight cerulean-to-terracotta hemisphere fill
    this.sunLight = new THREE.DirectionalLight(0xffc482, 3.85);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(2000);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x4678d0, 0x7d3616, 0.62);
    this.scene.add(this.hemiLight);

    // Core procedural subsystems
    this.sky = new AtmosphericSkySystem(this.scene, this.renderer, this.sunDir);
    this.terrain = new CanyonTerrainSystem(this.scene, this.sunDir);
    this.craft = new SupersonicCraft(this.scene, this.sunDir);
    this.audio = new ThermosphereAudio();
  }

  _createComposerRT(w, h) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    rt.depthTexture.format = THREE.DepthFormat;
    rt.depthTexture.minFilter = THREE.NearestFilter;
    rt.depthTexture.magFilter = THREE.NearestFilter;
    return rt;
  }

  _initPostProcessing() {
    const w = Math.max(1, Math.floor(window.innerWidth * this.targetDpr));
    const h = Math.max(1, Math.floor(window.innerHeight * this.targetDpr));

    const rt1 = this._createComposerRT(w, h);
    this.composer = new EffectComposer(this.renderer, rt1);
    // Ensure BOTH ping-pong render targets carry DepthTextures so readBuffer.depthTexture
    // is guaranteed valid on every frame parity!
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget2.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture.magFilter = THREE.NearestFilter;

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.cloudPass = new VolumetricCloudPass(
      this.camera,
      this.sky.cloudNoiseTexture,
      this.sunDir,
      w,
      h,
      0.55
    );
    this.composer.addPass(this.cloudPass);

    // Selective cinematic HDR Bloom: golden sun-rims, plasma bow shock & blue-white Mach plumes glow crisply
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.24,
      0.34,
      1.28
    );
    this.composer.addPass(this.bloomPass);

    this.fxPass = new ThermosphereScreenFXPass(() => this.cloudPass.lastDepthTexture);
    this.fxPass.uniforms.uAspect.value = window.innerWidth / window.innerHeight;
    this.fxPass.uniforms.uResolution.value.set(w, h);
    this.composer.addPass(this.fxPass);
  }

  _initState() {
    this.mode = 'attract'; // 'attract' | 'playing' | 'summary'
    this.isCockpit = false;
    this.hudHidden = false;
    this.invertPitch = false;

    this.time = 0;
    this.attractTime = 0;

    // Flight dynamics state
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.78;
    this.roll = 0;
    this.speed = 540;
    this.mach = 1.6;
    this.afterburner = 0;
    this.airbrake = 0;
    this.burnerFuel = 1.0;
    this.plasmaIntensity = 1.0;
    this.gLoad = 1.0;

    // Gameplay telemetry
    this.runTimeLeft = 60.0;
    this.runElapsed = 0.0;
    this.score = 0;
    this.multiplier = 1;
    this.multiplierCharge = 0;
    this.bestMultiplier = 1;
    this.peakMach = 0;
    this.lowestSkimAGL = 999;
    this.gatesCleared = 0;
    this.hull = 3;
    this.invulnTimer = 0;
    this.currentSectorIndex = 0;
    this.wasSupersonic = false;
    this.hadCloudDeckBurst = false;
    this.hasEnteredCanyon = false;
    this.slipstreamCooldown = 0;

    // Screen FX envelopes
    this.cloudFlash = 0;
    this.moisture = 0;
    this.machPulse = 0;
    this.damageFlash = 0;
    this.cameraShake = 0;
    this.skimGlow = 0;
    this.calloutTimer = 0;

    // Input state
    this.keys = new Set();
    this.mouseActive = false;
    this.mouseNdcX = 0;
    this.mouseNdcY = 0;
    this.mouseLastMoved = -10;
    this.touchInput = {
      active: false,
      x: 0,
      y: 0,
      boost: false,
      brake: false,
      stickPointerId: null,
      burnerPointers: new Set(),
      flarePointers: new Set(),
    };

    // Adaptive FPS performance guard
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._perfDropped = false;

    // Scratch math objects (ZERO per-frame heap allocation)
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._quat = new THREE.Quaternion();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._camTargetPos = new THREE.Vector3();
    this._camLookAt = new THREE.Vector3();
    this._sunWorldPos = new THREE.Vector3();
    this._sunProj = new THREE.Vector3();
    this._normalTmp = new THREE.Vector3();
  }

  _initDOM() {
    this.dom = {
      titleOverlay: document.getElementById('title-overlay'),
      summaryOverlay: document.getElementById('summary-overlay'),
      hudRoot: document.getElementById('hud-root'),
      btnLaunch: document.getElementById('btn-launch'),
      btnRestart: document.getElementById('btn-restart'),
      btnCam: document.getElementById('btn-cam'),
      btnHud: document.getElementById('btn-hud'),
      btnAudio: document.getElementById('btn-audio'),
      btnReset: document.getElementById('btn-reset'),
      valTimer: document.getElementById('val-timer'),
      valScore: document.getElementById('val-score'),
      valMult: document.getElementById('val-mult'),
      multPill: document.getElementById('mult-pill'),
      valSectorCode: document.getElementById('val-sector-code'),
      valSectorName: document.getElementById('val-sector-name'),
      valMach: document.getElementById('val-mach'),
      valSpeed: document.getElementById('val-speed'),
      valAlt: document.getElementById('val-alt'),
      valAgl: document.getElementById('val-agl'),
      aglBox: document.getElementById('agl-box'),
      burnerFill: document.getElementById('burner-fill'),
      hullPips: document.querySelectorAll('.hull-pip'),
      callout: document.getElementById('hud-callout'),
      reticle: document.getElementById('flight-reticle'),
      horizonLine: document.getElementById('horizon-line'),
      tsStick: document.getElementById('ts-stick'),
      tsKnob: document.getElementById('ts-knob'),
      tcBurner: document.getElementById('tc-burner'),
      tcFlare: document.getElementById('tc-flare'),
      // Summary fields
      sumGrade: document.getElementById('sum-grade'),
      sumScore: document.getElementById('sum-score'),
      sumMach: document.getElementById('sum-mach'),
      sumAgl: document.getElementById('sum-agl'),
      sumGates: document.getElementById('sum-gates'),
      sumMult: document.getElementById('sum-mult'),
      sumSector: document.getElementById('sum-sector'),
      sumStatus: document.getElementById('sum-status'),
    };
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);

      if (code === 'KeyC') {
        this.toggleCamera();
        return;
      }
      if (code === 'KeyH') {
        this.toggleHUD();
        return;
      }
      if (code === 'KeyM') {
        this.toggleAudio();
        return;
      }
      if (code === 'KeyR') {
        this.audio.init();
        this.startRun();
        return;
      }
      if (code === 'KeyI') {
        this.invertPitch = !this.invertPitch;
        this.showCallout(this.invertPitch ? 'PITCH: INVERTED' : 'PITCH: STANDARD', '#7ce8ff');
        return;
      }

      // Pressing any flight key in attract or summary immediately launches the orbital drop!
      const isFlightKey =
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'Enter';

      if (isFlightKey && this.mode !== 'playing') {
        e.preventDefault();
        this.audio.init();
        this.startRun();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      this.mouseNdcX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdcY = (e.clientY / window.innerHeight) * 2 - 1;
      this.mouseLastMoved = this.time;
      this.mouseActive = true;
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this._resetTouchInput();
    });

    this._bindTouchControls();

    // Clicking canvas while in attract mode launches immediately
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      this.audio.init();
      if (this.mode === 'attract' && e.target === this.renderer.domElement) {
        this.startRun();
      }
    });

    this.dom.btnLaunch.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.startRun();
    });

    this.dom.btnRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.startRun();
    });

    this.dom.btnCam.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleCamera();
    });
    this.dom.btnHud.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleHUD();
    });
    this.dom.btnAudio.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.toggleAudio();
    });
    this.dom.btnReset.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.init();
      this.startRun();
    });
  }

  _resetTouchInput() {
    const ti = this.touchInput;
    ti.active = false;
    ti.x = 0;
    ti.y = 0;
    ti.boost = false;
    ti.brake = false;
    ti.stickPointerId = null;
    ti.burnerPointers.clear();
    ti.flarePointers.clear();
    if (this.dom.tsStick) this.dom.tsStick.classList.remove('active');
    if (this.dom.tsKnob) this.dom.tsKnob.style.transform = 'translate3d(0px, 0px, 0)';
    if (this.dom.tcBurner) this.dom.tcBurner.classList.remove('pressed');
    if (this.dom.tcFlare) this.dom.tcFlare.classList.remove('pressed');
  }

  _bindTouchControls() {
    const stick = this.dom.tsStick;
    const knob = this.dom.tsKnob;
    const btnBurner = this.dom.tcBurner;
    const btnFlare = this.dom.tcFlare;
    const ti = this.touchInput;

    const updateStickFromEvent = (e) => {
      if (!stick) return;
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(22, rect.width * 0.36);
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > maxR) {
        dx = (dx / len) * maxR;
        dy = (dy / len) * maxR;
      }
      ti.x = THREE.MathUtils.clamp(dx / maxR, -1, 1);
      ti.y = THREE.MathUtils.clamp(-dy / maxR, -1, 1);
      if (knob) {
        knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
    };

    const releaseStick = (pointerId) => {
      if (ti.stickPointerId !== pointerId) return;
      ti.stickPointerId = null;
      ti.active = false;
      ti.x = 0;
      ti.y = 0;
      if (stick) stick.classList.remove('active');
      if (knob) knob.style.transform = 'translate3d(0px, 0px, 0)';
    };

    if (stick) {
      stick.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.init();
        ti.stickPointerId = e.pointerId;
        ti.active = true;
        stick.classList.add('active');
        try { stick.setPointerCapture(e.pointerId); } catch {}
        updateStickFromEvent(e);
      });
      stick.addEventListener('pointermove', (e) => {
        if (ti.stickPointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateStickFromEvent(e);
      });
      stick.addEventListener('pointerup', (e) => releaseStick(e.pointerId));
      stick.addEventListener('pointercancel', (e) => releaseStick(e.pointerId));
      stick.addEventListener('lostpointercapture', (e) => releaseStick(e.pointerId));
      stick.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    const bindHoldBtn = (el, setRef, prop) => {
      if (!el) return;
      const release = (pid) => {
        if (!setRef.has(pid)) return;
        setRef.delete(pid);
        ti[prop] = setRef.size > 0;
        el.classList.toggle('pressed', ti[prop]);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.init();
        try { el.setPointerCapture(e.pointerId); } catch {}
        setRef.add(e.pointerId);
        ti[prop] = true;
        el.classList.add('pressed');
      });
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        release(e.pointerId);
      });
      el.addEventListener('pointercancel', (e) => release(e.pointerId));
      el.addEventListener('lostpointercapture', (e) => release(e.pointerId));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      return release;
    };

    const releaseBurner = bindHoldBtn(btnBurner, ti.burnerPointers, 'boost');
    const releaseFlare = bindHoldBtn(btnFlare, ti.flarePointers, 'brake');

    window.addEventListener('pointermove', (e) => {
      if (ti.stickPointerId === e.pointerId) {
        updateStickFromEvent(e);
      }
    });
    window.addEventListener('pointerup', (e) => {
      releaseStick(e.pointerId);
      if (releaseBurner) releaseBurner(e.pointerId);
      if (releaseFlare) releaseFlare(e.pointerId);
    });
    window.addEventListener('pointercancel', (e) => {
      releaseStick(e.pointerId);
      if (releaseBurner) releaseBurner(e.pointerId);
      if (releaseFlare) releaseFlare(e.pointerId);
    });
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.targetDpr);
    this.renderer.setSize(w, h);

    // EffectComposer multiplies (w, h) internally by its pixelRatio
    this.composer.setPixelRatio(this.targetDpr);
    this.composer.setSize(w, h);

    const rw = Math.max(1, Math.floor(w * this.targetDpr));
    const rh = Math.max(1, Math.floor(h * this.targetDpr));
    if (this.composer.renderTarget1.depthTexture) {
      this.composer.renderTarget1.depthTexture.dispose();
    }
    if (this.composer.renderTarget2.depthTexture) {
      this.composer.renderTarget2.depthTexture.dispose();
    }
    this.composer.renderTarget1.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget1.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget1.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget1.depthTexture.magFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture.format = THREE.DepthFormat;
    this.composer.renderTarget2.depthTexture.minFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture.magFilter = THREE.NearestFilter;
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();

    this.cloudPass.setSize(rw, rh);
    this.fxPass.uniforms.uAspect.value = w / h;
    this.fxPass.uniforms.uResolution.value.set(rw, rh);
  }

  toggleCamera() {
    this.isCockpit = !this.isCockpit;
    this.craft.setCockpitView(this.isCockpit);
    this.dom.btnCam.innerHTML = this.isCockpit
      ? '<span class="kb-key">C · </span>COCKPIT'
      : '<span class="kb-key">C · </span>CHASE';
    this.dom.btnCam.classList.toggle('active', this.isCockpit);
    this.showCallout(this.isCockpit ? 'CAM: GOPRO CANOPY' : 'CAM: SUPERSONIC CHASE', '#d4f4ff');
  }

  toggleHUD() {
    this.hudHidden = !this.hudHidden;
    this.dom.hudRoot.classList.toggle('hud-hidden', this.hudHidden);
    this.dom.btnHud.classList.toggle('active', this.hudHidden);
  }

  toggleAudio() {
    const muted = this.audio.toggleMute();
    this.dom.btnAudio.innerHTML = muted
      ? '<span class="kb-key">M · </span>MUTED'
      : '<span class="kb-key">M · </span>AUDIO';
    this.dom.btnAudio.classList.toggle('muted', muted);
  }

  showCallout(text, color = '#ffae52') {
    this.dom.callout.textContent = text;
    this.dom.callout.style.color = color;
    this.dom.callout.style.textShadow = `0 0 22px ${color}66`;
    this.dom.callout.classList.add('visible');
    this.calloutTimer = 1.95;
  }

  _resetAttractPose() {
    this.attractTime = 0;
    const c = getCanyonCenter(-100);
    this.pos.set(c.x, 2120, 140);
    this.yaw = Math.atan2(c.dxdz, 1.0);
    this.pitch = -0.34;
    this.roll = 0.0;
    this.speed = 480;
    this.mach = 1.48;
    this.afterburner = 0.35;
    this.plasmaIntensity = 1.0;

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);
    this.craft.resetTrails();
    // Snap chase camera cleanly on attract loop reset so there is zero 1-frame warp smear
    this._forward.set(0, 0, -1).applyQuaternion(this.craft.root.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.craft.root.quaternion);
    this.camera.position.copy(this.pos).addScaledVector(this._forward, -14.0).addScaledVector(this._up, 3.0);
    this.sky.bakeEnvironment(1.0, this.time);
  }

  startRun() {
    this.mode = 'playing';
    this.dom.titleOverlay.classList.add('hidden');
    this.dom.summaryOverlay.classList.add('hidden');
    this.dom.hudRoot.classList.add('live', 'is-playing');
    this._resetTouchInput();

    this.terrain.resetCourse();

    const startZ = 180;
    const c = getCanyonCenter(startZ - 950);
    this.pos.set(c.x, 2180, startZ);
    this.yaw = Math.atan2(c.dxdz, 1.0);
    this.pitch = -0.84; // Steep exhilarating 4-second orbital plasma plunge!
    this.roll = 0;
    this.speed = 760;
    this.mach = 2.28;
    this.afterburner = 0;
    this.airbrake = 0;
    this.burnerFuel = 1.0;
    this.plasmaIntensity = 1.0;
    this.gLoad = 1.0;

    this.runTimeLeft = 60.0;
    this.runElapsed = 0.0;
    this.score = 0;
    this.multiplier = 1;
    this.multiplierCharge = 0;
    this.bestMultiplier = 1;
    this.peakMach = 1.0;
    this.lowestSkimAGL = 999;
    this.gatesCleared = 0;
    this.hull = 3;
    this.invulnTimer = 1.0;
    this.currentSectorIndex = 0;
    this.wasSupersonic = true; // Re-arms on canyon entry so Shift triggers Sonic Boom cleanly
    this.hadCloudDeckBurst = false;
    this.hasEnteredCanyon = false;
    this.slipstreamCooldown = 0;

    this.cloudFlash = 0;
    this.moisture = 0;
    this.machPulse = 0;
    this.damageFlash = 0;
    this.cameraShake = 0.25;
    this.skimGlow = 0;

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);
    this.craft.resetTrails();
    this.sky.bakeEnvironment(1.0, this.time);
    this.showCallout('ORBITAL PLASMA RE-ENTRY', '#ff8c38');
  }

  _finishRun(breached = false) {
    this.mode = 'summary';
    this.dom.hudRoot.classList.remove('is-playing');
    this._resetTouchInput();
    this.dom.summaryOverlay.classList.remove('hidden');
    this.afterburner = 0;
    this.airbrake = 0;

    let grade = 'C';
    if (this.score >= 38000) grade = 'S';
    else if (this.score >= 24000) grade = 'A';
    else if (this.score >= 12000) grade = 'B';

    this.dom.sumGrade.textContent = grade;
    this.dom.sumStatus.textContent = breached
      ? 'HULL THERMAL BREACH · TELEMETRY ARCHIVED'
      : '60s TELEMETRY WINDOW COMPLETE';
    this.dom.sumScore.textContent = Math.floor(this.score).toLocaleString();
    this.dom.sumMach.textContent = `M ${this.peakMach.toFixed(2)}`;
    this.dom.sumAgl.textContent =
      this.lowestSkimAGL < 500 ? `${this.lowestSkimAGL.toFixed(1)} m` : '—';
    this.dom.sumGates.textContent = `${this.gatesCleared}`;
    this.dom.sumMult.textContent = `${this.bestMultiplier}×`;
    this.dom.sumSector.textContent = SECTORS[this.currentSectorIndex].name;
  }

  _updateAttract(dt) {
    // 22-second looping cinematic orbital dive -> cloud deck burst -> 18m visceral canyon slalom
    this.attractTime += dt;
    const cycle = 22.0;
    if (this.attractTime >= cycle) {
      this._resetAttractPose();
    }

    const t = this.attractTime;
    let targetZ, targetY, pitchTarget, rollTarget, speedVal, burnerVal;

    if (t < 3.4) {
      // Phase 1 (0..3.4s): Blazing high-altitude orbital plasma dive framing blue curved limb + sunlit clouds
      const u = t / 3.4;
      const ease = u * u;
      targetZ = THREE.MathUtils.lerp(140, -1120, u);
      targetY = THREE.MathUtils.lerp(2220, 660, ease);
      pitchTarget = THREE.MathUtils.lerp(-0.24, -0.34, u);
      rollTarget = Math.sin(t * 0.85) * 0.20;
      speedVal = 490;
      burnerVal = 0.48;
      if (targetY < 880 && targetY > 560) {
        this.cloudFlash = Math.min(0.45, this.cloudFlash + dt * 1.1);
        this.moisture = Math.min(0.75, this.moisture + dt * 1.8);
      }
    } else if (t < 4.9) {
      // Phase 2 (3.4..4.9s): Burst below golden clouds and flare smoothly down inside Red Mesa Gorge
      const u = (t - 3.4) / 1.5;
      const ease = 1 - Math.pow(1 - u, 2.35);
      targetZ = THREE.MathUtils.lerp(-1120, -1680, u);
      const floorH = getTerrainHeight(getCanyonCenter(targetZ).x, targetZ);
      targetY = THREE.MathUtils.lerp(660, floorH + 26, ease);
      pitchTarget = THREE.MathUtils.lerp(-0.26, 0.01, ease);
      rollTarget = Math.sin(u * Math.PI) * -0.44;
      speedVal = 330;
      burnerVal = 0.55;
    } else {
      // Phase 3 (4.9..22s): Visceral supersonic Mach-1 low-deck canyon carving through towering cliffs & arches!
      const u = (t - 4.9) / 17.1;
      targetZ = THREE.MathUtils.lerp(-1680, -7150, u);
      const c = getCanyonCenter(targetZ);
      const slalom = Math.sin((t - 4.9) * 0.72) * (c.halfWidth * 0.24);
      const tx = c.x + slalom;
      const floorH = getTerrainHeight(tx, targetZ);
      targetY = floorH + 25.0 + Math.sin((t - 4.9) * 0.95) * 6.0;
      pitchTarget = Math.cos((t - 4.9) * 0.95) * 0.045;
      rollTarget = -Math.cos((t - 4.9) * 0.72) * 0.44 - c.dxdz * 0.42;
      speedVal = 352 + Math.sin((t - 4.9) * 0.65) * 24;
      burnerVal = ((t - 4.9) % 8.0) < 4.5 ? 0.88 : 0.42;
    }

    const cNow = getCanyonCenter(targetZ);
    const desiredX =
      t < 4.8 ? cNow.x : cNow.x + Math.sin((t - 4.9) * 0.72) * (cNow.halfWidth * 0.24);

    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x = THREE.MathUtils.lerp(this.pos.x, desiredX, Math.min(1, dt * 4.8));
    this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetY, Math.min(1, dt * 5.2));
    this.pos.z = targetZ;

    const dx = this.pos.x - prevX;
    const dz = this.pos.z - prevZ;
    const headingYaw = Math.abs(dz) > 0.01 ? Math.atan2(-dx, -dz) : Math.atan2(cNow.dxdz, 1.0);
    this.yaw = THREE.MathUtils.lerp(this.yaw, headingYaw, Math.min(1, dt * 5.0));
    this.pitch = THREE.MathUtils.lerp(this.pitch, pitchTarget, Math.min(1, dt * 4.2));
    this.roll = THREE.MathUtils.lerp(this.roll, rollTarget, Math.min(1, dt * 4.0));

    this.speed = speedVal;
    this.mach = speedVal / 332.0;
    this.afterburner = burnerVal;
    this.plasmaIntensity = THREE.MathUtils.smoothstep(this.pos.y, 1260, 1680);
    this.gLoad = 1.0 + Math.abs(this.roll) * 2.1;

    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);
  }

  _updatePlaying(dt) {
    this.runElapsed += dt;
    this.runTimeLeft = Math.max(0, this.runTimeLeft - dt);
    if (this.runTimeLeft <= 0) {
      this._finishRun(false);
      return;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.slipstreamCooldown > 0) this.slipstreamCooldown = Math.max(0, this.slipstreamCooldown - dt);

    // --- 1. Gather Keyboard + Virtual Flight Stick + Optional Mouse Inputs ---
    let steerX = 0;
    let steerY = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) steerY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) steerY -= 1;

    const keyboardActive = steerX !== 0 || steerY !== 0;
    if (!keyboardActive && this.touchInput.active) {
      steerX = this.touchInput.x;
      steerY = this.touchInput.y;
    } else if (!keyboardActive && this.mouseActive && this.time - this.mouseLastMoved < 3.5) {
      // Smooth deadzoned cursor steering so mouse pilots can carve canyons effortlessly
      const mx = Math.abs(this.mouseNdcX) < 0.07 ? 0 : (this.mouseNdcX - Math.sign(this.mouseNdcX) * 0.07) / 0.93;
      const my = Math.abs(this.mouseNdcY) < 0.07 ? 0 : (this.mouseNdcY - Math.sign(this.mouseNdcY) * 0.07) / 0.93;
      steerX = THREE.MathUtils.clamp(mx * 1.15, -1, 1);
      steerY = THREE.MathUtils.clamp(-my * 1.15, -1, 1);
    }

    if (this.invertPitch) steerY = -steerY;

    const wantBurner =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchInput.boost;
    const wantBrake =
      this.keys.has('Space') ||
      this.touchInput.brake;

    const groundH = getTerrainHeight(this.pos.x, this.pos.z);
    const agl = this.pos.y - groundH;
    if (!this.hasEnteredCanyon && (agl < 95 || this.pos.y < 120)) {
      this.hasEnteredCanyon = true;
      this.wasSupersonic = false;
      this.showCallout('SECTOR 01 // RED MESA GORGE', '#ffae52');
    }
    const isOrbitalDive = !this.hasEnteredCanyon;

    // --- 2. Afterburner, Airbrake Flare & Mach Speed Dynamics ---
    if (wantBurner && this.burnerFuel > 0.04) {
      this.afterburner = THREE.MathUtils.lerp(this.afterburner, 1.0, Math.min(1, dt * 8.0));
      this.burnerFuel = Math.max(0, this.burnerFuel - dt * (isOrbitalDive ? 0.22 : 0.34));
    } else {
      this.afterburner = THREE.MathUtils.lerp(this.afterburner, 0.0, Math.min(1, dt * 5.0));
      // Gentle passive trickle recovery
      this.burnerFuel = Math.min(1.0, this.burnerFuel + dt * 0.075);
    }
    this.airbrake = THREE.MathUtils.lerp(this.airbrake, wantBrake ? 1.0 : 0.0, Math.min(1, dt * 9.0));

    const baseCruise = 195 + this.currentSectorIndex * 18 + Math.min(35, (this.multiplier - 1) * 5);
    const diveSpeed = THREE.MathUtils.lerp(310, 820, THREE.MathUtils.smoothstep(this.pos.y, 180, 1850))
      + this.afterburner * 95
      - this.airbrake * 125;
    const targetSpeed = isOrbitalDive
      ? Math.max(190, diveSpeed)
      : Math.max(125, baseCruise + this.afterburner * 195 - this.airbrake * 75 - Math.max(0, Math.sin(this.pitch)) * 40);

    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * (isOrbitalDive ? 3.5 : 3.2)));
    this.mach = this.speed / 332.0;
    if (this.mach > this.peakMach && !isOrbitalDive) {
      this.peakMach = this.mach;
    }

    // Re-arm sonic boom below Mach 0.94, fire dramatic boom when punching >= Mach 1.0!
    if (this.mach < 0.94) {
      this.wasSupersonic = false;
    } else if (this.mach >= 1.0 && !this.wasSupersonic && !isOrbitalDive) {
      this.wasSupersonic = true;
      this.machPulse = 1.0;
      this.cameraShake = Math.max(this.cameraShake, 0.55);
      this.audio.triggerSonicBoom();
      this.showCallout('MACH 1.0 // SONIC BOOM', '#d4f4ff');
      this.score += 500 * this.multiplier;
    }

    // --- 3. Responsive Banked Supersonic Attitude & Canyon Assist ---
    const targetRoll = -steerX * 1.08;
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 7.8));

    // Banking carves yaw smoothly (real aerodynamic coordinated turn!)
    const canyonNow = getCanyonCenter(this.pos.z - 120);
    const canyonHeading = Math.atan2(canyonNow.dxdz, 1.0);
    const yawRate = steerX * -1.35 + -this.roll * 0.35;
    this.yaw += yawRate * dt;
    // Keep flight generally aligned down-canyon (prevents accidental 180° backwards turnarounds)
    const maxYawOffset = 0.88;
    const relYaw = THREE.MathUtils.clamp(this.yaw - canyonHeading, -maxYawOffset, maxYawOffset);
    this.yaw = canyonHeading + relYaw;
    // Subtle aerodynamic weathervane alignment along the canyon wind channel when stick is neutral
    if (Math.abs(steerX) < 0.08) {
      this.yaw = THREE.MathUtils.lerp(this.yaw, canyonHeading, Math.min(1, dt * (isOrbitalDive ? 2.4 : 0.55)));
    }
    if (isOrbitalDive) {
      // Gently guide orbital drop toward the center of Red Mesa Gorge entrance
      const cDrop = getCanyonCenter(this.pos.z - 220);
      this.pos.x = THREE.MathUtils.lerp(this.pos.x, cDrop.x, Math.min(1, dt * 1.4));
    }

    // Pitch dynamics: exhilarating 4-second orbital plunge -> automatic silky flare-out at 24m AGL!
    if (isOrbitalDive) {
      const flareT = 1.0 - THREE.MathUtils.smoothstep(agl, 65, 440);
      const divePitch = THREE.MathUtils.lerp(-0.92, -0.05, flareT) + steerY * 0.28 + this.airbrake * 0.24;
      this.pitch = THREE.MathUtils.lerp(this.pitch, divePitch, Math.min(1, dt * 5.6));
    } else {
      const targetPitch = THREE.MathUtils.clamp(steerY * 0.54 + this.airbrake * 0.16, -0.58, 0.58);
      this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 5.8));
    }

    // Gentle ceiling cap so craft stays engaged with canyon action after orbital drop
    if (!isOrbitalDive && this.pos.y > 460 && this.pitch > 0) {
      this.pitch = THREE.MathUtils.lerp(this.pitch, -0.08, Math.min(1, dt * 2.5));
    }

    // Apply aerodynamic velocity along nose vector
    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this._quat.setFromEuler(this._euler);
    this._forward.set(0, 0, -1).applyQuaternion(this._quat);
    this._right.set(1, 0, 0).applyQuaternion(this._quat);

    this.vel.copy(this._forward).multiplyScalar(this.speed);

    // Subtle buoyant Ground-Effect lift cushion when skimming < 14m above canyon floor!
    if (!isOrbitalDive && agl < 14.0 && agl > 2.2 && this.vel.y < 14.0) {
      const cushion = (1.0 - agl / 14.0) * 32.0;
      this.vel.y += cushion * dt * 5.0;
    }

    this.pos.addScaledVector(this.vel, dt);
    this.gLoad = 1.0 + Math.abs(this.roll) * 2.4 + Math.abs(steerY) * 1.4;

    // --- 4. Re-Entry Plasma & Cloud Deck Penetration ---
    this.plasmaIntensity = THREE.MathUtils.smoothstep(this.pos.y, 1280, 1650);

    // Punching through the sunlit Upper Cloud Deck (y = 560..880m)
    const inUpperCloud = this.pos.y > 560 && this.pos.y < 880;
    if (inUpperCloud) {
      this.moisture = Math.min(1.0, this.moisture + dt * 2.4);
      this.cloudFlash = Math.min(0.85, this.cloudFlash + dt * 1.6);
      if (!this.hadCloudDeckBurst) {
        this.hadCloudDeckBurst = true;
        this.showCallout('CLOUD DECK PENETRATION', '#fff0d4');
      }
    }

    // --- 5. Exact Canyon Wall & Floor Proximity Sensing (Ground-Effect 1x -> 8x) ---
    const newGroundH = getTerrainHeight(this.pos.x, this.pos.z);
    const newAgl = this.pos.y - newGroundH;

    // Sample flanking terrain 16m & 30m left/right to reward daring canyon-wall knife-edge passes!
    const leftWallH = getTerrainHeight(this.pos.x - this._right.x * 18, this.pos.z - this._right.z * 18);
    const rightWallH = getTerrainHeight(this.pos.x + this._right.x * 18, this.pos.z + this._right.z * 18);
    const leftWallDist = leftWallH > this.pos.y - 4 ? 12.0 : Math.max(8, this.pos.y - leftWallH);
    const rightWallDist = rightWallH > this.pos.y - 4 ? 12.0 : Math.max(8, this.pos.y - rightWallH);
    const minClearance = Math.min(newAgl, leftWallDist, rightWallDist);

    const wallProximity = THREE.MathUtils.clamp(1.0 - minClearance / 32.0, 0, 1);

    if (!isOrbitalDive && minClearance < 18.0 && newAgl > 1.8) {
      // GROUND-EFFECT SKIMMING ACTIVE!
      if (newAgl < this.lowestSkimAGL) this.lowestSkimAGL = newAgl;
      this.skimGlow = THREE.MathUtils.lerp(this.skimGlow, 1.0, Math.min(1, dt * 7.0));
      this.burnerFuel = Math.min(1.0, this.burnerFuel + dt * 0.36);

      // Charge Ground-Effect Multiplier 1x -> 8x
      this.multiplierCharge += dt * 0.62;
      if (this.multiplierCharge >= 1.0 && this.multiplier < 8) {
        this.multiplierCharge -= 1.0;
        this.multiplier = Math.min(8, this.multiplier + 1);
        if (this.multiplier > this.bestMultiplier) this.bestMultiplier = this.multiplier;
        this.showCallout(`GROUND EFFECT ${this.multiplier}×`, '#ffbc42');
      }
      this.score += (210 + this.mach * 140) * this.multiplier * dt;
    } else {
      this.skimGlow = THREE.MathUtils.lerp(this.skimGlow, 0.0, Math.min(1, dt * 4.0));
      // Gentle combo decay when flying safely high above the gorge
      if (!isOrbitalDive) {
        this.multiplierCharge -= dt * 0.22;
        if (this.multiplierCharge < 0) {
          if (this.multiplier > 1) {
            this.multiplier -= 1;
            this.multiplierCharge = 0.72;
          } else {
            this.multiplierCharge = 0;
          }
        }
        this.score += 45 * this.multiplier * dt;
      }
    }

    // --- 6. Canyon Cloud-River Thermal Slipstream Boost ---
    const riverDensity = getCloudRiverFactor(this.pos.x, this.pos.y, this.pos.z);
    if (riverDensity > 0.34) {
      this.moisture = Math.min(1.0, this.moisture + dt * 1.9);
      this.burnerFuel = Math.min(1.0, this.burnerFuel + dt * 0.25);
      if (this.slipstreamCooldown <= 0 && !isOrbitalDive) {
        this.slipstreamCooldown = 2.6;
        this.speed = Math.min(440, this.speed + 68);
        this.cloudFlash = Math.max(this.cloudFlash, 0.42);
        this.score += 250 * this.multiplier;
        this.audio.triggerSlipstream();
        this.showCallout('THERMAL SLIPSTREAM BOOST', '#7ce8ff');
      }
    }

    // --- 7. Cliff Beacon Monolith Gate Threading & Sector Progression ---
    for (let i = 0; i < this.terrain.beacons.length; i++) {
      const b = this.terrain.beacons[i];
      if (b.cleared) continue;
      if (this.pos.z <= b.z + 18 && this.pos.z >= b.z - 55) {
        const dxGate = Math.abs(this.pos.x - b.x);
        const dyGate = this.pos.y - b.floorY;
        if (dxGate <= b.gateHalf + 10 && dyGate <= 135) {
          this.terrain.markBeaconCleared(b);
          this.gatesCleared += 1;
          this.multiplierCharge = Math.min(0.95, this.multiplierCharge + 0.55);
          this.burnerFuel = Math.min(1.0, this.burnerFuel + 0.32);
          const pts = 1000 * this.multiplier;
          this.score += pts;
          this.audio.triggerGateChime(this.multiplier);
          this.showCallout(`BEACON GATE +${pts.toLocaleString()}`, '#ffd166');
        }
      }
    }

    // Sector milestone transitions
    const nextSectorIdx = getCanyonCenter(this.pos.z).sectorIndex;
    if (nextSectorIdx !== this.currentSectorIndex && !isOrbitalDive) {
      this.currentSectorIndex = nextSectorIdx;
      const sec = SECTORS[nextSectorIdx];
      this.showCallout(`${sec.code} // ${sec.name}`, sec.accent);
      this.audio.triggerGateChime(this.multiplier + 2);
    }

    // --- 8. Exact Terrain Collision & Grazing Deflection ---
    if (newAgl < 2.4) {
      getTerrainNormal(this.pos.x, this.pos.z, this._normalTmp);
      this.pos.y = newGroundH + 7.5;
      // Push laterally slightly toward canyon center if scraping a steep mesa cliff
      const cCenter = getCanyonCenter(this.pos.z).x;
      this.pos.x += Math.sign(cCenter - this.pos.x) * 8.0;
      this.pitch = Math.max(0.14, this.pitch + 0.25);
      this.speed = Math.max(145, this.speed * 0.72);

      if (this.invulnTimer <= 0) {
        this.hull -= 1;
        this.invulnTimer = 1.35;
        this.damageFlash = 1.0;
        this.cameraShake = 0.95;
        this.multiplier = Math.max(1, Math.floor(this.multiplier * 0.5));
        this.multiplierCharge = 0;
        this.audio.triggerScrape(this.hull <= 0);
        if (this.hull <= 0) {
          this._finishRun(true);
          return;
        }
        this.showCallout(`TERRAIN GRAZE · HULL ${this.hull}/3`, '#ff5247');
      }
    }

    // Apply transform to procedural delta-wing craft
    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.craft.root.position.copy(this.pos);
    this.craft.root.quaternion.setFromEuler(this._euler);

    // Update Web Audio engine
    this.audio.update({
      active: true,
      mach: this.mach,
      afterburner: this.afterburner,
      plasmaIntensity: this.plasmaIntensity,
      cloudDensity: inUpperCloud ? 0.95 : riverDensity,
      wallProximity,
      multiplier: this.multiplier,
      isCockpit: this.isCockpit,
    });
  }

  _updateCamera(dt) {
    this.craft.root.updateMatrixWorld(true);
    this._forward.set(0, 0, -1).applyQuaternion(this.craft.root.quaternion);
    this._right.set(1, 0, 0).applyQuaternion(this.craft.root.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.craft.root.quaternion);

    // Subtle supersonic & re-entry G-shake
    const shakeMag =
      this.cameraShake * 0.75 +
      this.plasmaIntensity * 0.14 +
      this.afterburner * 0.08;
    const shakeX = Math.sin(this.time * 47.0) * shakeMag;
    const shakeY = Math.cos(this.time * 53.0) * shakeMag;

    if (this.isCockpit) {
      // Scratched GoPro Canopy Cockpit Cam: clean pilot eye position inside TubeGeometry bow frame!
      if (this.camera.near !== 0.25) {
        this.camera.near = 0.25;
      }
      this._camTargetPos
        .copy(this.pos)
        .addScaledVector(this._up, 1.24 + shakeY * 0.05)
        .addScaledVector(this._forward, 1.92)
        .addScaledVector(this._right, shakeX * 0.05);
      this.camera.position.copy(this._camTargetPos);

      this._camLookAt
        .copy(this.camera.position)
        .addScaledVector(this._forward, 120)
        .addScaledVector(this._up, -2.0);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookAt);
    } else {
      // Dynamic near plane (1.0m in canyon -> 2.4m in orbit) maximizes 24-bit depth precision!
      const altT = THREE.MathUtils.clamp((this.pos.y - 160) / 1600, 0, 1);
      const desiredNear = THREE.MathUtils.lerp(1.0, 2.4, altT);
      if (Math.abs(this.camera.near - desiredNear) > 0.05) {
        this.camera.near = desiredNear;
      }

      // Visceral Cinema Supersonic Chase Cam: low hero framing so towering canyon walls & golden sun fill the frame!
      const isOrbitAttract = this.mode === 'attract' && this.pos.y > 950;
      const inCanyonAttract = this.mode === 'attract' && this.pos.y <= 320;
      const pullBack = isOrbitAttract
        ? 13.8
        : inCanyonAttract
          ? 11.4 + this.afterburner * 1.6
          : 12.6 + this.afterburner * 2.0;
      const liftUp = isOrbitAttract ? 3.0 : inCanyonAttract ? 1.85 : 2.35;

      this._camTargetPos
        .copy(this.pos)
        .addScaledVector(this._forward, -pullBack)
        .addScaledVector(this._up, liftUp)
        .addScaledVector(this._right, shakeX * 0.45);
      this._camTargetPos.y += shakeY * 0.35;

      // Prevent chase camera from ever clipping beneath canyon rock
      const camGround = getTerrainHeight(this._camTargetPos.x, this._camTargetPos.z) + 3.2;
      if (this._camTargetPos.y < camGround) this._camTargetPos.y = camGround;

      this.camera.position.lerp(this._camTargetPos, Math.min(1, dt * 11.5));

      const lookUp = isOrbitAttract ? 3.4 : inCanyonAttract ? 3.6 : 1.6;
      this._camLookAt
        .copy(this.pos)
        .addScaledVector(this._forward, 48)
        .addScaledVector(this._up, lookUp);

      // Gentle damped roll follow so horizon feels monumental while banking stays visceral
      this._up.lerp(this._worldUp, 0.78).normalize();
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookAt);
    }

    // Dynamic FOV surge with Mach speed & Afterburner
    const targetFov = (this.isCockpit ? 78 : 66) + Math.min(20, Math.max(0, this.mach - 0.55) * 16 + this.afterburner * 9);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6.0));
    this.camera.updateProjectionMatrix();
  }

  _updateHUD(dt) {
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.dom.callout.classList.remove('visible');
      }
    }

    if (this.hudHidden) return;

    const agl = Math.max(0, this.pos.y - getTerrainHeight(this.pos.x, this.pos.z));
    const displayAlt = getDisplayAltitude(this.pos.y);
    const sec = SECTORS[this.currentSectorIndex];

    this.dom.valTimer.textContent = this.runTimeLeft.toFixed(1) + 's';
    this.dom.valTimer.classList.toggle('urgent', this.mode === 'playing' && this.runTimeLeft < 10.0);
    this.dom.valScore.textContent = Math.floor(this.score).toLocaleString();
    this.dom.valMult.textContent = `${this.multiplier}×`;
    this.dom.multPill.classList.toggle('skimming', this.skimGlow > 0.25);

    this.dom.valSectorCode.textContent = sec.code;
    this.dom.valSectorName.textContent = sec.name;

    this.dom.valMach.textContent = `M ${this.mach.toFixed(2)}`;
    this.dom.valMach.classList.toggle('supersonic', this.mach >= 1.0);
    this.dom.valSpeed.textContent = `${Math.round(this.speed * 3.6)} KM/H`;

    this.dom.valAlt.textContent =
      displayAlt >= 1000 ? `${(displayAlt / 1000).toFixed(2)} KM` : `${Math.round(displayAlt)} M`;
    this.dom.valAgl.textContent = `AGL ${agl < 999 ? agl.toFixed(0) : '999+'} M`;
    this.dom.aglBox.classList.toggle('low-skim', this.mode === 'playing' && agl < 18 && this.pos.y < 420);

    this.dom.burnerFill.style.width = `${Math.round(this.burnerFuel * 100)}%`;
    this.dom.burnerFill.classList.toggle('burning', this.afterburner > 0.25);

    for (let i = 0; i < this.dom.hullPips.length; i++) {
      this.dom.hullPips[i].classList.toggle('lost', i >= this.hull);
    }

    // Dynamic roll & pitch horizon indicator
    const rollDeg = THREE.MathUtils.radToDeg(-this.roll);
    const pitchPx = THREE.MathUtils.clamp(this.pitch * 68, -42, 42);
    this.dom.horizonLine.style.transform = `translate(-50%, calc(-50% + ${pitchPx.toFixed(1)}px)) rotate(${rollDeg.toFixed(1)}deg)`;
  }

  _updatePostFX(dt) {
    // Decay transient FX envelopes smoothly
    this.cloudFlash = Math.max(0, this.cloudFlash - dt * 1.45);
    this.moisture = Math.max(0, this.moisture - dt * 0.42);
    this.machPulse = Math.max(0, this.machPulse - dt * 1.85);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);

    // Project distant solar disk into screen UV for 10-tap crepuscular god-rays
    this._sunWorldPos.copy(this.camera.position).addScaledVector(this.sunDir, 12000);
    this._sunProj.copy(this._sunWorldPos).project(this.camera);
    const inFront = this._sunProj.z < 1.0;
    this.fxPass.uniforms.uSunScreenPos.value.set(
      this._sunProj.x * 0.5 + 0.5,
      this._sunProj.y * 0.5 + 0.5
    );

    this._forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const sunAlign = Math.max(0, this._forward.dot(this.sunDir));
    this.fxPass.uniforms.uSunVisible.value = inFront ? THREE.MathUtils.smoothstep(sunAlign, 0.15, 0.72) : 0.0;

    const altitudeNorm = THREE.MathUtils.clamp((this.pos.y - 120) / 1950, 0, 1);
    const speedBlur = THREE.MathUtils.clamp((this.mach - 0.72) * 1.15 + this.afterburner * 0.55, 0, 1);
    this.fxPass.dt = dt;
    this.fxPass.uniforms.uAltitude.value = altitudeNorm;
    this.fxPass.uniforms.uSpeedBlur.value = speedBlur;
    this.fxPass.uniforms.uMachPulse.value = this.machPulse;
    this.fxPass.uniforms.uCloudFlash.value = this.cloudFlash;
    this.fxPass.uniforms.uMoisture.value = this.moisture;
    this.fxPass.uniforms.uCockpit.value = this.isCockpit ? 1.0 : 0.0;
    this.fxPass.uniforms.uPlasmaGlow.value = this.plasmaIntensity;
    this.fxPass.uniforms.uSkimGlow.value = this.skimGlow;
    this.fxPass.uniforms.uDamageFlash.value = this.damageFlash;
    this.fxPass.uniforms.uTime.value = this.time;
  }

  _checkAdaptivePerformance(dt) {
    if (this._perfDropped || dt > 0.2) return;
    this._fpsAccum += dt;
    this._fpsFrames += 1;
    if (this._fpsAccum >= 2.5) {
      const avgFps = this._fpsFrames / this._fpsAccum;
      if (avgFps < 44 && this.targetDpr > 1.0) {
        this.targetDpr = 1.0;
        this._perfDropped = true;
        this.cloudPass.scale = 0.32;
        this._onResize();
      }
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastFrameTime) * 0.001));
    this._lastFrameTime = now;
    this.time += dt;

    if (this.mode === 'attract') {
      this._updateAttract(dt);
      this.audio.update({
        active: false,
        mach: this.mach,
        afterburner: this.afterburner,
        plasmaIntensity: this.plasmaIntensity,
        cloudDensity: this.pos.y > 650 && this.pos.y < 1080 ? 0.6 : 0,
        wallProximity: 0.2,
        multiplier: 1,
        isCockpit: this.isCockpit,
      });
    } else if (this.mode === 'playing') {
      this._updatePlaying(dt);
    } else {
      // Summary slow orbital camera pan over craft
      this.pos.z -= 45 * dt;
      this.craft.root.position.copy(this.pos);
    }

    this._updateCamera(dt);

    // Normalized orbital altitude [0..1]: 0 at canyon floor, 1 in thermosphere (>2100m)
    const altitudeNorm = THREE.MathUtils.clamp((this.pos.y - 120) / 1950, 0, 1);
    const sector3Blend = getCanyonCenter(this.pos.z).s3;

    // Shift sunlight & hemisphere color seamlessly from crisp white-blue orbital light -> dramatic golden-hour canyon
    this.sunLight.color.setRGB(
      1.0,
      THREE.MathUtils.lerp(0.72, 0.94, altitudeNorm),
      THREE.MathUtils.lerp(0.46, 0.92, altitudeNorm)
    );
    this.sunLight.intensity = THREE.MathUtils.lerp(3.95, 3.25, altitudeNorm);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.62, 0.38, altitudeNorm);

    // Update sky dome, throttled PMREM reflections, clipmap terrain, volumetric clouds & craft FX
    this.sky.update(this.camera.position, altitudeNorm, this.time, this.sunDir);
    this.terrain.update(this.camera.position, altitudeNorm, this.time, this.sunDir);
    this.cloudPass.setParams(altitudeNorm, this.time, sector3Blend, this.sunDir);

    const kbPitch =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const pitchInput = kbPitch !== 0 ? kbPitch : (this.touchInput.active ? this.touchInput.y : this.airbrake * 0.5);
    const rollInput = THREE.MathUtils.clamp(-this.roll, -1, 1);

    this.craft.update(
      dt,
      this.time,
      {
        mach: this.mach,
        afterburner: this.afterburner,
        plasmaIntensity: this.plasmaIntensity,
        pitchInput,
        rollInput,
        gLoad: this.gLoad,
        humidity: Math.max(this.moisture, sector3Blend * 0.55),
        isCockpit: this.isCockpit,
        speed: this.speed,
      },
      this.sunDir
    );

    this._updatePostFX(dt);
    this._updateHUD(dt);

    this.composer.render();
    this._checkAdaptivePerformance(dt);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__THERMOSPHERE__ = new ThermosphereGame();
});
