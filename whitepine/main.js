import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  AlpineTerrainSystem,
  WEATHER_PRESETS,
  getTerrainInfo,
  getTrailCenterX,
  getTrailHalfWidth,
  getTrailSlopeX,
} from './terrain.js';
import { AlpineForestSystem } from './forest.js';
import { MountainSled } from './sled.js';
import { AlpineSnowFXSystem } from './snow-fx.js';
import { AlpineAudioEngine } from './audio.js';
import { createWhitepineV2Assets } from './v2-assets.js';
import { createGracefulLoader } from '../engine/afterlight/loader-ui.js';
import { createWireframeSweep } from '../engine/afterlight/wireframe-sweep.js';
import {
  mountMinimalHUD,
  getRecommendedPixelRatio,
  getSavedQualityTier,
} from '../engine/afterlight/minimal-hud.js';

const whitepineLoader = createGracefulLoader({
  title: 'Whitepine',
  subtitle: 'Powder Run · Alpine Descent',
  accent: '#ff8e47',
  bg: '#0d1522',
  bgMid: '#1c2b42',
  maxWaitMs: 6500
});

// -----------------------------------------------------------------------------
// Half-Res Volumetric Alpenglow Sun-Rays (Live Pine-Canopy Shadow-Map Ray-March +
// Jittered Depth-Aware Radial Crepuscular Shafts — cleanly fades in Blizzard/Whiteout!)
// -----------------------------------------------------------------------------

const FULLSCREEN_QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const AlpineVolumetricRaysShader = {
  vertexShader: FULLSCREEN_QUAD_VERT,
  fragmentShader: /* glsl */ `
    precision highp float;
    #include <packing>

    uniform sampler2D tScene;
    uniform sampler2D tDepth;
    uniform sampler2D tSunShadowMap;
    uniform mat4 uSunShadowMatrix;
    uniform mat4 uInvViewProj;
    uniform vec3 uCamPos;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec2 uSunScreenPos;
    uniform float uSunInFront;
    uniform float uShaftFade;
    uniform float uHasShadowMap;
    uniform float uTime;
    uniform float uNear;
    uniform float uFar;

    varying vec2 vUv;

    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    float noise3(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash31(i + vec3(0, 0, 0)), hash31(i + vec3(1, 0, 0)), f.x),
            mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
            mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
        f.z
      );
    }

    float phaseHG(float cosTheta, float g) {
      float g2 = g * g;
      return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.06), 1.5));
    }

    float linearizeDepth(float d) {
      return (uNear * uFar) / max(uFar - d * (uFar - uNear), 1e-4);
    }

    vec3 worldFromDepth(vec2 uv, float depth) {
      vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec4 wp = uInvViewProj * clip;
      return wp.xyz / wp.w;
    }

    void main() {
      float depth = texture2D(tDepth, vUv).r;
      float linD = linearizeDepth(depth);
      float packedLinD = clamp(linD / 140.0, 0.0, 1.0);

      if (uShaftFade < 0.005) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, packedLinD);
        return;
      }

      vec3 worldEnd = worldFromDepth(vUv, min(depth, 0.9996));
      vec3 rayVec = worldEnd - uCamPos;
      float sceneDist = length(rayVec);
      vec3 rayDir = rayVec / max(sceneDist, 1e-4);

      vec3 sunD = normalize(uSunDir);
      float cosTheta = dot(rayDir, sunD);
      float hg = mix(0.24, phaseHG(cosTheta, 0.64) * 1.55, 0.74);
      float jitter = ign(gl_FragCoord.xy + fract(uTime * 0.73) * 13.0);

      // 1) Real 3D Shadow-Map Volumetric Ray-March slicing diagonally through pine trunks & boughs!
      vec3 shadowShaft = vec3(0.0);
      if (uHasShadowMap > 0.5) {
        float tNear = 2.2;
        float tFar = min(sceneDist, 74.0);
        if (tFar > tNear + 0.5) {
          const int STEPS = 11;
          float stepLen = (tFar - tNear) / float(STEPS);
          float trans = 1.0;
          vec3 drift = vec3(uTime * 1.4, -uTime * 0.35, uTime * 0.8);

          for (int i = 0; i < STEPS; i++) {
            float t = tNear + (float(i) + jitter) * stepLen;
            vec3 p = uCamPos + rayDir * t;

            vec4 sc = uSunShadowMatrix * vec4(p, 1.0);
            vec3 proj = sc.xyz / sc.w;
            float inBounds =
              smoothstep(0.015, 0.11, proj.x) * (1.0 - smoothstep(0.89, 0.985, proj.x)) *
              smoothstep(0.015, 0.11, proj.y) * (1.0 - smoothstep(0.89, 0.985, proj.y)) *
              step(0.0, proj.z) * step(proj.z, 0.998);

            if (inBounds > 0.01) {
              float sd = unpackRGBAToDepth(texture2D(tSunShadowMap, proj.xy));
              float lit = step(proj.z - 0.0024, sd);
              // Subtle cold mountain snow-mist turbulence catching the diagonal alpenglow shafts
              float mist = 0.58 + 0.42 * noise3(p * 0.095 + drift * 0.18);
              float distWeight = smoothstep(2.2, 11.0, t) * (1.0 - smoothstep(50.0, 74.0, t));
              float density = 0.0072 * mist * distWeight * inBounds;
              if (lit > 0.5) {
                shadowShaft += uSunColor * hg * density * stepLen * trans;
              }
              trans *= exp(-density * stepLen * 0.35);
            }
          }
        }
      }

      // 2) Jittered Depth-Aware Radial Crepuscular Alpenglow Rays streaming through distant treetops!
      vec3 radialShaft = vec3(0.0);
      if (uSunInFront > 0.01) {
        vec2 toSun = uSunScreenPos - vUv;
        float distSun = length(toSun);
        // Clamp march span so rays remain sleek & diagonal even when sun sits near/past viewport edge
        vec2 marchVec = toSun * min(1.0, 0.62 / max(distSun, 1e-4));
        const int RSTEPS = 10;
        vec2 stepUv = marchVec / float(RSTEPS);

        float decay = 1.0;
        float accum = 0.0;
        vec2 suv = vUv + stepUv * jitter;
        for (int i = 0; i < RSTEPS; i++) {
          if (suv.x < 0.002 || suv.x > 0.998 || suv.y < 0.002 || suv.y > 0.998) break;
          float sDepth = texture2D(tDepth, suv).r;
          // Only unobstructed alpenglow sky peeking through snow-laden pine silhouettes emits radial shafts!
          float isSkyGap = smoothstep(0.9955, 0.9994, sDepth);
          if (isSkyGap > 0.01) {
            vec3 sCol = texture2D(tScene, suv).rgb;
            float sLum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
            float warmMask = smoothstep(0.22, 0.78, sLum);
            accum += isSkyGap * warmMask * decay;
          }
          decay *= 0.895;
          suv += stepUv;
        }
        float radialCone = pow(max(cosTheta, 0.0), 2.4) * smoothstep(1.35, 0.08, distSun);
        // Favor upper canopy & valley vista so foreground powder stays crisp & high-contrast
        float canopyMask = smoothstep(0.08, 0.75, vUv.y) * 0.65 + 0.35;
        radialShaft = uSunColor * (accum / float(RSTEPS)) * radialCone * canopyMask * uSunInFront * 0.78;
      }

      // Warm golden-rose alpenglow shaft tint, strictly clamped below HDR bloom washout!
      vec3 alpenglowTint = mix(uSunColor, vec3(1.0, 0.74, 0.50), 0.35);
      vec3 totalVol = (shadowShaft * 1.45 + radialShaft) * alpenglowTint * uShaftFade;
      totalVol = min(totalVol, vec3(0.46));

      gl_FragColor = vec4(totalVol, packedLinD);
    }
  `,
};

// -----------------------------------------------------------------------------
// Depth-Aware Bilateral Upsample + HDR Volumetric Composite Pass (feeds UnrealBloomPass)
// -----------------------------------------------------------------------------

const AlpineVolumetricCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tScene: { value: null },
    tDepth: { value: null },
    tVolumetric: { value: null },
    uHalfTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
    uNear: { value: 0.16 },
    uFar: { value: 1900.0 },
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
    uniform sampler2D tScene;
    uniform sampler2D tDepth;
    uniform sampler2D tVolumetric;
    uniform vec2 uHalfTexel;
    uniform float uNear;
    uniform float uFar;
    varying vec2 vUv;

    float linearizeDepth(float d) {
      return (uNear * uFar) / max(uFar - d * (uFar - uNear), 1e-4);
    }

    void main() {
      vec3 hdr = texture2D(tScene, vUv).rgb;
      float dC = clamp(linearizeDepth(texture2D(tDepth, vUv).r) / 140.0, 0.0, 1.0);

      // 5-tap depth-aware bilateral upsample (zero halo bleed around dark pine boughs or sled!)
      vec4 s0 = texture2D(tVolumetric, vUv);
      vec4 s1 = texture2D(tVolumetric, vUv + vec2(uHalfTexel.x, 0.0));
      vec4 s2 = texture2D(tVolumetric, vUv - vec2(uHalfTexel.x, 0.0));
      vec4 s3 = texture2D(tVolumetric, vUv + vec2(0.0, uHalfTexel.y));
      vec4 s4 = texture2D(tVolumetric, vUv - vec2(0.0, uHalfTexel.y));

      float w0 = 1.0;
      float w1 = exp(-abs(s1.a - dC) * 28.0) * 0.72;
      float w2 = exp(-abs(s2.a - dC) * 28.0) * 0.72;
      float w3 = exp(-abs(s3.a - dC) * 28.0) * 0.72;
      float w4 = exp(-abs(s4.a - dC) * 28.0) * 0.72;
      vec3 vol = (s0.rgb * w0 + s1.rgb * w1 + s2.rgb * w2 + s3.rgb * w3 + s4.rgb * w4) / (w0 + w1 + w2 + w3 + w4);

      gl_FragColor = vec4(hdr + vol, 1.0);
    }
  `,
};

// -----------------------------------------------------------------------------
// Real-Time 1x1 GPU Ping-Pong Eye-Adaptation Auto-Exposure Shader (Zero Readback Stall!)
// -----------------------------------------------------------------------------

const AlpineAutoExposureShader = {
  vertexShader: FULLSCREEN_QUAD_VERT,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tScene;
    uniform sampler2D tPrevExp;
    uniform float uDt;
    uniform float uFirstFrame;
    uniform float uKeyValue;
    uniform float uWeatherBias;
    varying vec2 vUv;

    void main() {
      float logSum = 0.0;
      float wSum = 0.0;
      // 8x8 x 4-tap box-filtered center-weighted metering (eliminates sparse-tap snow glint flicker!)
      const vec2 o0 = vec2(-0.022, -0.022);
      const vec2 o1 = vec2( 0.022, -0.022);
      const vec2 o2 = vec2(-0.022,  0.022);
      const vec2 o3 = vec2( 0.022,  0.022);
      for (int y = 0; y < 8; y++) {
        for (int x = 0; x < 8; x++) {
          vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
          float l0 = clamp(dot(texture2D(tScene, clamp(uv + o0, 0.01, 0.99)).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.025, 1.75);
          float l1 = clamp(dot(texture2D(tScene, clamp(uv + o1, 0.01, 0.99)).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.025, 1.75);
          float l2 = clamp(dot(texture2D(tScene, clamp(uv + o2, 0.01, 0.99)).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.025, 1.75);
          float l3 = clamp(dot(texture2D(tScene, clamp(uv + o3, 0.01, 0.99)).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.025, 1.75);
          float lum = 0.25 * (l0 + l1 + l2 + l3);
          vec2 d = uv - vec2(0.5, 0.46);
          float w = exp(-dot(d, d) * 2.2);
          logSum += log(lum) * w;
          wSum += w;
        }
      }
      float avgLum = exp(logSum / max(wSum, 1e-4));
      float targetExp = clamp((uKeyValue / max(avgLum, 0.055)) * uWeatherBias, 0.78, 1.30);
      float prevExp = texture2D(tPrevExp, vec2(0.5)).r;
      // Smooth photographic iris adaptation with zero pumping across pine canopy transitions
      float adaptSpeed = (targetExp < prevExp) ? 1.30 : 0.85;
      float adapted = (uFirstFrame > 0.5 || prevExp <= 0.01)
        ? targetExp
        : mix(prevExp, targetExp, 1.0 - exp(-uDt * adaptSpeed));
      gl_FragColor = vec4(adapted, avgLum, 0.0, 1.0);
    }
  `,
};

// -----------------------------------------------------------------------------
// Merged Alpine Optics Final Pass:
// GPU Eye-Adaptation + AgX Punchy Filmic Tone Mapping + Linear->sRGB + Speed Vignette +
// Turbo CA + Helmet/Windshield FPV Frost-Crystal & Snowflake Lens Rim + Anti-Banding Dither
// -----------------------------------------------------------------------------

const AlpineOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    tExposure: { value: null },
    tDepth: { value: null },
    uExposure: { value: 1.04 },
    uSpeedNorm: { value: 0.0 },
    uTurbo: { value: 0.0 },
    uFpv: { value: 0.0 },
    uBlizzard: { value: 0.45 },
    uTime: { value: 0.0 },
    uAspect: { value: 16 / 9 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uBokehStrength: { value: 0.0 },
    uBokehFocusUv: { value: new THREE.Vector2(0.5, 0.48) },
    uFocusDist: { value: 6.5 },
    uSunScreenPos: { value: new THREE.Vector2(0.32, 0.72) },
    uSunFlareVis: { value: 1.0 },
    uSunColor: { value: new THREE.Color(0xffb26b) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tExposure;
    uniform sampler2D tDepth;
    uniform float uExposure;
    uniform float uSpeedNorm;
    uniform float uTurbo;
    uniform float uFpv;
    uniform float uBlizzard;
    uniform float uTime;
    uniform float uAspect;
    uniform vec2 uResolution;
    uniform float uBokehStrength;
    uniform vec2 uBokehFocusUv;
    uniform float uFocusDist;
    uniform vec2 uSunScreenPos;
    uniform float uSunFlareVis;
    uniform vec3 uSunColor;

    varying vec2 vUv;

    vec3 safeHDR(vec3 c) {
      vec3 clean = mix(c, vec3(0.0), step(vec3(1e5), abs(c)));
      return clamp(max(clean, vec3(0.0)), vec3(0.0), vec3(24.0));
    }

    float hash21(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.12);
      return fract(p.x * p.y);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbmFrost(vec2 p) {
      float v = 0.0;
      float a = 0.52;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * noise2(p);
        p = rot * p * 2.15 + vec2(4.7, 9.2);
        a *= 0.5;
      }
      return v;
    }

    // Stephen Hill Fitted ACES Filmic RRT+ODT Tone Mapping + Crisp Alpine Split-Tone
    vec3 toneMapACESFilmic(vec3 x) {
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
      vec3 col = clamp(ACESOutputMat * (a / b), 0.0, 1.0);

      // Subtle photographic alpine split-tone: sapphire-cool snow shadows, warm alpenglow highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 coolShadow = vec3(0.95, 0.98, 1.05);
      vec3 warmHigh   = vec3(1.04, 1.005, 0.96);
      vec3 splitTint  = mix(coolShadow, warmHigh, smoothstep(0.14, 0.82, luma));
      col = mix(col, col * splitTint, 0.34);

      // Clean saturation lift so alpine crimson sled cowl & rose-gold sky sing under ACES
      float luma2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = clamp(mix(vec3(luma2), col, 1.08), 0.0, 1.0);
      return col;
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      vec2 aspectP = vec2(centered.x * uAspect, centered.y);
      float r2 = dot(centered, centered);
      float rEdge = length(vec2(centered.x * 1.12, centered.y * 1.28));

      // Subtle peripheral chromatic aberration during high-speed Turbo Surge
      float caAmt = (0.0008 + uTurbo * 0.0042 + uSpeedNorm * 0.0012) * r2;
      vec2 caOff = centered * caAmt;

      // Subtle crystalline frost-crystal rim clinging ONLY to the outer 12-16% visor edge in Helmet FPV Cam
      float frostMask = 0.0;
      float frostCrystals = 0.0;
      if (uFpv > 0.01) {
        float edgeBand = smoothstep(0.54, 0.86, rEdge);
        float fNoise = fbmFrost(aspectP * 8.5 + vec2(1.7, 3.3));
        float fDetail = fbmFrost(aspectP * 28.0 + vec2(3.1, 1.7));
        frostMask = smoothstep(0.28, 0.82, edgeBand * (0.62 + 0.58 * fNoise + 0.16 * uBlizzard)) * uFpv;
        frostCrystals = smoothstep(0.58, 0.86, fDetail) * frostMask;

        // Delicate refractive shimmer through rim frost crystals
        uv += vec2(fDetail - 0.5, fNoise - 0.5) * 0.0055 * frostMask;
      }

      vec3 col;
      col.r = texture2D(tDiffuse, clamp(uv + caOff, 0.001, 0.999)).r;
      col.g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
      col.b = texture2D(tDiffuse, clamp(uv - caOff, 0.001, 0.999)).b;
      col = safeHDR(col);

      // Halo-Free Depth-Gated 19-Tap Concentric Circular Bokeh DoF (zero dark sled bleed onto snow!)
      if (uBokehStrength > 0.01 && uFpv < 0.25) {
        float dHere = texture2D(tDepth, clamp(uv, 0.001, 0.999)).r;
        float linHere = (0.36 * 1650.0) / max(1650.0 - dHere * 1649.64, 0.01);
        float linFocus = max(uFocusDist, 2.2);
        // Wide focus deadzone around the full sled chassis (nose-to-tail 100% tack-sharp!)
        float focusSpan = max(linFocus * 0.44, 2.8);
        float depthDelta = max(abs(linHere - linFocus) - 1.65, 0.0);
        float depthCoc = clamp(depthDelta / focusSpan, 0.0, 1.0);
        float coc = depthCoc * uBokehStrength * (1.0 - uFpv);
        if (coc > 0.03) {
          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * (1.2 + coc * 6.8);
          vec3 acc = col * 1.4;
          float wSum = 1.4;
          for (int ring = 1; ring <= 2; ring++) {
            float rFrac = float(ring) * 0.5;
            int nTaps = (ring == 1) ? 6 : 12;
            float angStep = 6.2831853 / float(nTaps);
            float baseAng = (ring == 1) ? 0.0 : 0.261799;
            for (int k = 0; k < 12; k++) {
              if (k >= nTaps) break;
              float ang = baseAng + float(k) * angStep;
              vec2 sUv = clamp(uv + vec2(cos(ang), sin(ang)) * rFrac * texel, 0.002, 0.998);
              float dS = texture2D(tDepth, sUv).r;
              float linS = (0.36 * 1650.0) / max(1650.0 - dS * 1649.64, 0.01);
              float sCoc = clamp(max(abs(linS - linFocus) - 1.65, 0.0) / focusSpan, 0.0, 1.0) * uBokehStrength;
              // Strictly reject foreground in-focus sled pixels from bleeding onto background snow!
              if (linS < linHere - 0.55 && sCoc < coc * 0.65) continue;
              vec3 s = safeHDR(texture2D(tDiffuse, sUv).rgb);
              float lumaS = dot(s, vec3(0.2126, 0.7152, 0.0722));
              float w = (1.0 + smoothstep(0.85, 2.8, lumaS) * 1.15) * (ring == 1 ? 1.0 : 0.78);
              acc += s * w;
              wSum += w;
            }
          }
          col = mix(col, acc / wSum, smoothstep(0.03, 0.42, coc));
        }
      }

      // Crisp frost-crystal & randomly jittered backlit micro-snowflakes along the outer FPV visor rim
      if (uFpv > 0.01) {
        vec3 frostCol = vec3(0.74, 0.85, 0.96);
        col = mix(col, mix(col * 0.86 + frostCol * 0.28, frostCol * 0.88, 0.36), frostMask * 0.52);
        col += vec3(0.92, 0.96, 1.0) * frostCrystals * 0.24;

        // Jittered random-offset tiny snowflakes stuck along outer visor perimeter (zero grid regularity!)
        vec2 fg = aspectP * 14.0;
        vec2 flakeCell = floor(fg);
        vec2 flakeFrac = fract(fg);
        float rx = hash21(flakeCell + 41.3);
        float ry = hash21(flakeCell + 97.1);
        if (rx > 0.78) {
          vec2 offset = vec2(0.18 + ry * 0.64, 0.18 + fract(rx * 13.7) * 0.64);
          float dFlake = length(flakeFrac - offset);
          float rad = 0.055 + fract(ry * 7.3) * 0.085;
          float spec = smoothstep(rad, rad * 0.2, dFlake) * smoothstep(0.52, 0.78, rEdge) * uFpv;
          col += vec3(0.84, 0.92, 1.0) * spec * 0.34;
        }

        // Subtle curved alpine ski-goggle outer rim vignette
        float goggleRim = smoothstep(0.68, 0.92, rEdge) * uFpv;
        col *= (1.0 - goggleRim * 0.48);
      }

      // Subtle Depth-Occluded Anisotropic Golden-Hour Ridge Sun-Star Lens Flare & Warm Apricot Corona!
      if (uSunFlareVis > 0.01 && uSunScreenPos.x > -0.25 && uSunScreenPos.x < 1.25 && uSunScreenPos.y > -0.15 && uSunScreenPos.y < 1.25) {
        vec2 sunClamped = clamp(uSunScreenPos, vec2(0.01), vec2(0.99));
        // 5-tap sky visibility check around projected sun so pine crowns & mountain ridges physically eclipse the sun-star!
        float sVis = 0.0;
        sVis += smoothstep(0.994, 0.9992, texture2D(tDepth, sunClamped).r);
        sVis += smoothstep(0.994, 0.9992, texture2D(tDepth, clamp(sunClamped + vec2(0.012, 0.0), 0.01, 0.99)).r);
        sVis += smoothstep(0.994, 0.9992, texture2D(tDepth, clamp(sunClamped - vec2(0.012, 0.0), 0.01, 0.99)).r);
        sVis += smoothstep(0.994, 0.9992, texture2D(tDepth, clamp(sunClamped + vec2(0.0, 0.018), 0.01, 0.99)).r);
        sVis += smoothstep(0.994, 0.9992, texture2D(tDepth, clamp(sunClamped - vec2(0.0, 0.018), 0.01, 0.99)).r);
        float sunOccl = (sVis * 0.2) * uSunFlareVis;
        if (sunOccl > 0.01) {
          vec2 dSun = vec2((uv.x - uSunScreenPos.x) * uAspect, uv.y - uSunScreenPos.y);
          float distS = length(dSun);
          // Warm apricot solar halo + sleek horizontal anamorphic lens streak + delicate 6-point aperture star!
          float halo = exp(-distS * 3.8) * 0.34 + exp(-distS * 14.0) * 0.52;
          float anamorphic = exp(-abs(dSun.y) * 58.0) * exp(-abs(dSun.x) * 2.4) * 0.42;
          float ang = atan(dSun.y, dSun.x);
          float star = pow(max(0.0, abs(cos(ang * 3.0))), 18.0) * exp(-distS * 7.8) * 0.36;
          // Subtle warm internal optical ghost ring opposite lens axis
          vec2 ghostPos = vec2(1.0 - uSunScreenPos.x, 1.0 - uSunScreenPos.y);
          float gDist = length(vec2((uv.x - ghostPos.x) * uAspect, uv.y - ghostPos.y));
          float ghostRing = exp(-pow((gDist - 0.14) * 28.0, 2.0)) * 0.055;
          vec3 flareCol = mix(uSunColor, vec3(1.0, 0.86, 0.62), 0.45);
          col += flareCol * (halo + anamorphic + star) * sunOccl * 0.85;
          col += vec3(1.0, 0.72, 0.46) * ghostRing * sunOccl;
        }
      }

      // Real-time GPU Eye-Adaptation + ACES Filmic HDR Tone Mapping (zero snow highlight clip!)
      float adaptedExp = texture2D(tExposure, vec2(0.5)).r;
      float activeExp = (adaptedExp > 0.05 && adaptedExp < 4.0) ? adaptedExp : uExposure;
      col = safeHDR(col) * activeExp;
      col = toneMapACESFilmic(col);

      // Clean cinematic speed vignette
      float vig = 1.0 - smoothstep(0.36, 0.95, length(centered * vec2(1.22, 1.32))) * (0.22 + uSpeedNorm * 0.14 + uTurbo * 0.12);
      col *= vig;

      // Linear -> sRGB + subtle 35mm organic film grain & anti-banding dither
      col = linearToSRGB(col);
      float grain = (hash21(gl_FragCoord.xy + fract(uTime * 19.3) * 100.0) - 0.5) * 0.011;
      float dither = (hash21(gl_FragCoord.xy + fract(uTime * 17.0)) - 0.5) / 255.0;
      col = clamp(col + grain + dither, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// -----------------------------------------------------------------------------
// Final Output Pass: Afterlight Clamped Unsharp Mask (9-Tap Gaussian, -18%/+24% Clamp)
// Keeps snow-laden spruce needles, sled bodywork & wind-rippled snow razor-sharp w/ zero halos!
// -----------------------------------------------------------------------------

const AlpineClampedUnsharpShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.76 },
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
    varying vec2 vUv;

    void main() {
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, vUv).rgb;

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

      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

// -----------------------------------------------------------------------------
// Helper: Safe Pointer Lock Guard (required contract)
// -----------------------------------------------------------------------------

function safeRequestPointerLock(el) {
  if (!el || typeof el.requestPointerLock !== 'function') return;
  try {
    Promise.resolve(el.requestPointerLock()).catch(() => {});
  } catch {
    // Ignore unsupported or rejected pointer lock
  }
}

// -----------------------------------------------------------------------------
// Main Game Controller
// -----------------------------------------------------------------------------

const RUN_DURATION = 60.0;

class WhitepinePowderRun {
  constructor() {
    this.container = document.getElementById('stage');

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x203554);

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.36,
      1650
    );

    this._isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this._qualityTier = getSavedQualityTier();
    this._dprCap = getRecommendedPixelRatio(this._qualityTier);

    // WebGL2 Renderer: DPR strictly managed via Afterlight Quality Tier (<= 1.5 Balanced 60 FPS / <= 2.0 Ultra)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(this._dprCap);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // HalfFloat HDR Scene Target (with Hardware DepthTexture for Volumetric Alpenglow Shafts!)
    const rtW = Math.max(2, Math.floor(window.innerWidth * this.renderer.getPixelRatio()));
    const rtH = Math.max(2, Math.floor(window.innerHeight * this.renderer.getPixelRatio()));
    const volScale = this._qualityTier === 'ultra' ? 0.45 : 0.30;
    const halfW = Math.max(2, Math.floor(rtW * volScale));
    const halfH = Math.max(2, Math.floor(rtH * volScale));

    this.sceneDepthTex = new THREE.DepthTexture(rtW, rtH);
    this.sceneDepthTex.type = THREE.UnsignedIntType;
    this.sceneDepthTex.minFilter = THREE.NearestFilter;
    this.sceneDepthTex.magFilter = THREE.NearestFilter;

    this.sceneRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: this.sceneDepthTex,
    });

    // Half-Res Volumetric Alpenglow Sun-Ray Target + 1x1 Ping-Pong GPU Eye-Adaptation Targets
    this.volRT = new THREE.WebGLRenderTarget(halfW, halfH, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this._expRTs = [
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
      }),
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
      }),
    ];
    this._expIdx = 0;
    this._firstExpFrame = true;

    this._dummyShadowTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    this._dummyShadowTex.needsUpdate = true;

    this._fsScene = new THREE.Scene();
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this._fsQuad.frustumCulled = false;
    this._fsScene.add(this._fsQuad);

    this.volMat = new THREE.ShaderMaterial({
      vertexShader: AlpineVolumetricRaysShader.vertexShader,
      fragmentShader: AlpineVolumetricRaysShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tDepth: { value: this.sceneDepthTex },
        tSunShadowMap: { value: this._dummyShadowTex },
        uSunShadowMatrix: { value: new THREE.Matrix4() },
        uInvViewProj: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(-0.62, 0.21, -0.75).normalize() },
        uSunColor: { value: new THREE.Color(0xffb580) },
        uSunScreenPos: { value: new THREE.Vector2(0.25, 0.72) },
        uSunInFront: { value: 1.0 },
        uShaftFade: { value: 1.0 },
        uHasShadowMap: { value: 0.0 },
        uTime: { value: 0.0 },
        uNear: { value: this.camera.near },
        uFar: { value: this.camera.far },
      },
    });

    this.expMat = new THREE.ShaderMaterial({
      vertexShader: AlpineAutoExposureShader.vertexShader,
      fragmentShader: AlpineAutoExposureShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tPrevExp: { value: this._expRTs[0].texture },
        uDt: { value: 0.016 },
        uFirstFrame: { value: 1.0 },
        uKeyValue: { value: 0.34 },
        uWeatherBias: { value: 1.0 },
      },
    });

    this._viewProj = new THREE.Matrix4();
    this._invViewProj = new THREE.Matrix4();
    this._sunProjPos = new THREE.Vector3();
    this._camForward = new THREE.Vector3();

    // HalfFloat Post-Processing Pipeline:
    // Depth-Aware Volumetric Composite -> Strictly Calibrated Selective UnrealBloomPass -> AgX Eye-Adapted Optics Pass
    const halfFloatRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.composer = new EffectComposer(this.renderer, halfFloatRT);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this._dprCap));
    this.composer.setSize(window.innerWidth, window.innerHeight);

    this.volCompositePass = new ShaderPass(AlpineVolumetricCompositeShader);
    this.volCompositePass.uniforms.tScene.value = this.sceneRT.texture;
    this.volCompositePass.uniforms.tDepth.value = this.sceneDepthTex;
    this.volCompositePass.uniforms.tVolumetric.value = this.volRT.texture;
    this.volCompositePass.uniforms.uHalfTexel.value.set(1 / halfW, 1 / halfH);
    this.volCompositePass.uniforms.uNear.value = this.camera.near;
    this.volCompositePass.uniforms.uFar.value = this.camera.far;
    this.composer.addPass(this.volCompositePass);

    // Strictly restrained selective alpine bloom (half-res mip pyramid for locked 60 FPS, threshold >= 1.15, strength <= 0.20):
    // Sunlit snow & falling flakes stay crisp; only warm LED headlamps, ruby brake bar & flare gates bloom!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
      0.17,
      0.28,
      1.18
    );
    this.composer.addPass(this.bloomPass);

    this.opticsPass = new ShaderPass(AlpineOpticsShader);
    this.opticsPass.uniforms.tExposure.value = this._expRTs[0].texture;
    this.opticsPass.uniforms.tDepth.value = this.sceneDepthTex;
    this.opticsPass.uniforms.uAspect.value = window.innerWidth / window.innerHeight;
    this.opticsPass.uniforms.uResolution.value.set(rtW, rtH);
    this.composer.addPass(this.opticsPass);

    this.sharpenPass = new ShaderPass(AlpineClampedUnsharpShader);
    this.sharpenPass.uniforms.uResolution.value.set(rtW, rtH);
    this.sharpenPass.uniforms.uSharpness.value = 0.76;
    this.composer.addPass(this.sharpenPass);

    // Live Diagonal Wireframe Sweep (`X` / mobile `WIRE`) — glacial cyan + alpenglow amber laser line!
    this.wireframeSweep = createWireframeSweep(this.renderer, this.scene, this.camera, {
      color: 0x7ad4ff,
      lineColor: 0xff9a52,
      lineWidth: 0.012,
      duration: 2.35,
      autoBindKey: false,
      exclude: (obj) => !!(obj.userData && obj.userData.skipWireframe),
    });

    // Curated Director Auto-Tour Views (Attract Showcase)
    this.directorViews = [
      { id: 'chase', label: 'POWDER CHASE', bokeh: 0.14 },
      { id: 'macro', label: 'MACRO SLED', bokeh: 0.88 },
      { id: 'crest', label: 'ALPENGLOW CREST', bokeh: 0.24 },
      { id: 'fpv', label: 'HELMET FPV', bokeh: 0.0 },
    ];
    this.autoTourActive = true;
    this.directorViewIdx = 0;
    this.autoTourTimer = 0;
    this._bokehSmooth = 0.14;
    this._focusProj = new THREE.Vector3();

    // Blender 4.5 GLB + WebP PBR Asset Suite
    this.v2Assets = createWhitepineV2Assets(this.renderer);
    this.v2Assets.whenReady().finally(() => {
      whitepineLoader.setProgress(0.96, 'Sculpting alpine powder valley…');
      whitepineLoader.done();
    });

    // Core Alpine Systems
    this.terrainSystem = new AlpineTerrainSystem(this.scene, this.renderer, this.v2Assets);
    this.terrainSystem.setQualityTier(this._qualityTier);
    this.forestSystem = new AlpineForestSystem(this.scene, this.v2Assets);
    this.forestSystem.setQualityTier(this._qualityTier);
    this.sled = new MountainSled(this.scene, this.v2Assets);
    this.snowFX = new AlpineSnowFXSystem(this.scene, this.sled);
    this.audio = new AlpineAudioEngine();

    // Game Mode & State
    this.mode = 'attract'; // 'attract' | 'playing' | 'finished'
    this.cameraMode = 'chase'; // 'chase' | 'fpv'
    this.fpvBlend = 0.0;
    this.hudHidden = false;
    this.manualWeatherOverride = false;
    this.weatherIdx = 0;

    // Input State
    this.keys = {
      up: false,
      down: false,
      left: false,
      right: false,
      drift: false,
      turbo: false,
    };
    this.touch = {
      up: false,
      down: false,
      left: false,
      right: false,
      drift: false,
      turbo: false,
    };

    // Sled Kinematic & Gameplay State
    this.sledState = {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: -24,
      heading: 0,
      pitch: 0,
      roll: 0,
      speed: 24,
      steerAngle: 0,
      carveSlip: 0,
      carveSlipVel: 0,
      grounded: true,
      driftFactor: 0,
      turboActive: false,
      braking: false,
      boost: 0.75,
      iceFactor: 0,
      suspensionCompression: 0,
      airtime: 0,
    };

    // Run Telemetry & Scoring
    this.run = {
      timeRemaining: RUN_DURATION,
      score: 0,
      multiplier: 1,
      comboTimer: 0,
      maxMultiplier: 1,
      distanceMeters: 0,
      topSpeedKmh: 0,
      gatesCleared: 0,
      treeSlaloms: 0,
      bestAirSec: 0,
      iceDriftAccum: 0,
    };

    this._shakeAmt = 0;
    this._camPos = new THREE.Vector3();
    this._camVel = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._cameraOverride = null;
    this._paused = false;
    this._calloutTimer = 0;
    this._lastTime = performance.now();
    this._elapsed = 0;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._frameParity = 0;
    this._fps = 60;

    this._cacheUI();
    this._mountAfterlightHUD();
    this._bindEvents();
    this._resetSledPosition(0);
    this._syncCameraInstant();

    // Expose read-only diagnostics handle for QA inspection
    window.__WHITEPINE__ = {
      getState: () => ({
        mode: this.mode,
        cameraMode: this.cameraMode,
        weather: this.terrainSystem.activeState.label,
        speed: +this.sledState.speed.toFixed(2),
        speedKmh: Math.round(this.sledState.speed * 3.6),
        boost: +this.sledState.boost.toFixed(3),
        driftFactor: +this.sledState.driftFactor.toFixed(3),
        turboActive: !!this.sledState.turboActive,
        score: Math.round(this.run.score),
        multiplier: this.run.multiplier,
        timeRemaining: +this.run.timeRemaining.toFixed(1),
        gatesCleared: this.run.gatesCleared,
        treeSlaloms: this.run.treeSlaloms,
        iceFactor: +this.sledState.iceFactor.toFixed(2),
        sledPos: {
          x: +this.sledState.x.toFixed(2),
          y: +this.sledState.y.toFixed(2),
          z: +this.sledState.z.toFixed(2),
          heading: +this.sledState.heading.toFixed(3),
          steerAngle: +this.sledState.steerAngle.toFixed(3),
        },
        assetsReady: this.v2Assets.isReady(),
        sledLoaded: this.sled.isLoaded(),
        spruceLoaded: this.forestSystem.isLoaded(),
        bloom: {
          strength: this.bloomPass.strength,
          radius: this.bloomPass.radius,
          threshold: this.bloomPass.threshold,
        },
        sharpness: this.sharpenPass.uniforms.uSharpness.value,
        fps: this._fps,
        hudHidden: this.hudHidden,
      }),
      whenReady: () => this.v2Assets.whenReady(),
      dropIn: () => this.startRun(),
      setCameraMode: (m) => this.setCameraMode(m),
      setCameraOverride: (pos, look, fov = 52) => {
        this._cameraOverride = {
          pos: new THREE.Vector3(pos[0], pos[1], pos[2]),
          look: new THREE.Vector3(look[0], look[1], look[2]),
          fov,
        };
      },
      clearCameraOverride: () => {
        this._cameraOverride = null;
      },
      setPaused: (v) => {
        this._paused = !!v;
      },
      setSteer: (v) => {
        this.sledState.steerAngle = THREE.MathUtils.clamp(v, -1, 1);
        this.sled.updateVisuals(this.sledState, 0.016, this._elapsed);
      },
      getNearbyTrees: () =>
        this.forestSystem.trees
          .filter((t) => t.active && Math.abs(t.z - this.sledState.z) < 42)
          .map((t) => ({ x: +t.x.toFixed(2), y: +t.y.toFixed(2), z: +t.z.toFixed(2), h: +t.height.toFixed(1) }))
          .slice(0, 20),
      setWeather: (i) => {
        this.manualWeatherOverride = true;
        this.weatherIdx = i % WEATHER_PRESETS.length;
        const p = this.terrainSystem.setWeather(this.weatherIdx, true);
        this._updateWeatherPill(p.label);
      },
      toggleHud: () => this.toggleHud(),
      restart: () => this.restartRun(),
    };

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _cacheUI() {
    this.ui = {
      hudRoot: document.getElementById('hud-root'),
      attractOverlay: document.getElementById('attract-overlay'),
      debriefOverlay: document.getElementById('debrief-overlay'),
      dropInBtn: document.getElementById('drop-in-btn'),
      restartBtn: document.getElementById('restart-btn'),
      debriefRestartBtn: document.getElementById('debrief-restart-btn'),
      camBtn: document.getElementById('cam-btn'),
      weatherBtn: document.getElementById('weather-btn'),
      audioBtn: document.getElementById('audio-btn'),
      hudBtn: document.getElementById('hud-btn'),
      showHudBtn: document.getElementById('btn-show-hud'),
      autoTourBtn: document.getElementById('btn-auto-tour'),
      viewPresetBtn: document.getElementById('btn-view-preset'),
      atmosPresetBtn: document.getElementById('btn-atmos-preset'),
      wireSweepBtn: document.getElementById('btn-wire-sweep'),

      timerVal: document.getElementById('timer-val'),
      scoreVal: document.getElementById('score-val'),
      multVal: document.getElementById('mult-val'),
      multFill: document.getElementById('mult-fill'),
      speedVal: document.getElementById('speed-val'),
      boostFill: document.getElementById('boost-fill'),
      gateDistVal: document.getElementById('gate-dist-val'),
      gateArrow: document.getElementById('gate-arrow'),
      surfaceTag: document.getElementById('surface-tag'),
      calloutBox: document.getElementById('callout-box'),
      calloutTitle: document.getElementById('callout-title'),
      calloutSub: document.getElementById('callout-sub'),

      rankBadge: document.getElementById('rank-badge'),
      debriefScore: document.getElementById('debrief-score'),
      debriefDist: document.getElementById('debrief-dist'),
      debriefSpeed: document.getElementById('debrief-speed'),
      debriefGates: document.getElementById('debrief-gates'),
      debriefSlaloms: document.getElementById('debrief-slaloms'),
      debriefAir: document.getElementById('debrief-air'),
      debriefMult: document.getElementById('debrief-mult'),
    };
  }

  _mountAfterlightHUD() {
    this.minimalHud = mountMinimalHUD({
      renderBack: false,
      renderTitle: false,
      viewpoints: this.directorViews.map((v, idx) => ({
        label: v.label,
        onSelect: () => {
          this.autoTourActive = false;
          this.directorViewIdx = idx;
          if (this.mode === 'playing') {
            this.setCameraMode(v.id === 'fpv' ? 'fpv' : 'chase');
          }
        },
      })),
      onQualityChange: (tier, dpr) => {
        this._qualityTier = tier;
        this._dprCap = dpr;
        this.terrainSystem.setQualityTier(tier);
        this.forestSystem.setQualityTier(tier);
        this._onResize();
      },
      onSoundToggle: () => {
        this.audio.unlock();
        this.toggleAudio();
      },
      onWireframeToggle: () => this.toggleWireframeSweep(),
      extraActions: [
        {
          label: 'Cycle Weather',
          badge: 'B',
          onClick: () => {
            this.audio.unlock();
            this.cycleWeather();
          },
        },
        {
          label: 'Restart Run',
          badge: 'R',
          onClick: () => {
            this.audio.unlock();
            this.restartRun();
          },
        },
      ],
      bindCleanCanvasKey: true,
    });
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());

    const keyMap = {
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'down',
      ArrowDown: 'down',
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
      Space: 'drift',
      ShiftLeft: 'turbo',
      ShiftRight: 'turbo',
    };

    window.addEventListener('keydown', (e) => {
      if (e.repeat && ['KeyC', 'KeyB', 'KeyH', 'KeyM', 'KeyR'].includes(e.code)) return;

      this.audio.unlock();

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyX') {
        e.preventDefault();
        this.toggleWireframeSweep();
        return;
      }
      if (e.code === 'KeyT' && this.mode === 'attract') {
        this.toggleAutoTour();
        return;
      }
      if (e.code === 'KeyC') {
        this.toggleCameraMode();
        return;
      }
      if (e.code === 'KeyB') {
        this.cycleWeather();
        return;
      }
      if (e.code === 'KeyM') {
        this.toggleAudio();
        return;
      }
      if (e.code === 'KeyR') {
        this.restartRun();
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (this.mode === 'playing') this.keys.turbo = true;
        return;
      }
      const action = keyMap[e.code];
      if (action) {
        e.preventDefault();
        this.keys[action] = true;
        if (this.mode === 'attract') {
          this.startRun();
        }
      } else if (
        this.mode === 'attract' &&
        (e.code === 'Enter' || e.key === ' ')
      ) {
        e.preventDefault();
        this.startRun();
      }
    });

    window.addEventListener('keyup', (e) => {
      const action = keyMap[e.code];
      if (action) {
        this.keys[action] = false;
      }
    });

    // Clear stuck keys on blur
    window.addEventListener('blur', () => {
      for (const k in this.keys) this.keys[k] = false;
      this._clearTouch();
    });

    // UI Buttons
    this.ui.dropInBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun();
    });
    this.ui.restartBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.restartRun();
    });
    this.ui.debriefRestartBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.restartRun();
    });
    this.ui.camBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.toggleCameraMode();
    });
    this.ui.weatherBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.cycleWeather();
    });
    this.ui.audioBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.toggleAudio();
    });
    this.ui.hudBtn?.addEventListener('click', () => {
      this.toggleHud();
    });
    this.ui.showHudBtn?.addEventListener('click', () => {
      this.toggleHud();
    });
    this.ui.autoTourBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.toggleAutoTour();
    });
    this.ui.viewPresetBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.cycleDirectorView();
    });
    this.ui.atmosPresetBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.cycleWeather();
    });
    this.ui.wireSweepBtn?.addEventListener('click', () => {
      this.toggleWireframeSweep();
    });
    this._syncDirectorDock();

    // Multi-touch Mobile Controls (Pointer Events + pointer capture)
    const touchBindings = [
      ['touch-left', 'left'],
      ['touch-right', 'right'],
      ['touch-drift', 'drift'],
      ['touch-gas', 'up'],
      ['touch-turbo', 'turbo'],
    ];
    for (const [id, key] of touchBindings) {
      const el = document.getElementById(id);
      if (!el) continue;
      const activeIds = new Set();
      const onDown = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.audio.unlock();
        if (this.mode !== 'playing') return;
        activeIds.add(ev.pointerId);
        this.touch[key] = true;
        el.classList.add('pressed');
        try { el.setPointerCapture(ev.pointerId); } catch {}
      };
      const onUp = (ev) => {
        if (ev && ev.pointerId !== undefined) activeIds.delete(ev.pointerId);
        else activeIds.clear();
        if (activeIds.size === 0) {
          this.touch[key] = false;
          el.classList.remove('pressed');
        }
      };
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
      el.addEventListener('lostpointercapture', onUp);
    }

    this._syncToolbarLabels();

    // Subtle guarded pointer lock hook only if explicitly double-clicked on canvas in FPV (optional)
    this.renderer.domElement.addEventListener('pointerdown', () => {
      this.audio.unlock();
    });
    this._safePointerLockRef = safeRequestPointerLock;
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = getRecommendedPixelRatio(this._qualityTier);
    this._dprCap = dpr;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    const rtW = Math.max(2, Math.floor(w * dpr));
    const rtH = Math.max(2, Math.floor(h * dpr));
    const volScale = this._qualityTier === 'ultra' ? 0.45 : 0.30;
    const halfW = Math.max(2, Math.floor(rtW * volScale));
    const halfH = Math.max(2, Math.floor(rtH * volScale));
    this.sceneRT.setSize(rtW, rtH);
    this.volRT.setSize(halfW, halfH);
    this.volCompositePass.uniforms.uHalfTexel.value.set(1 / halfW, 1 / halfH);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
    this.opticsPass.uniforms.uAspect.value = w / h;
    this.opticsPass.uniforms.uResolution.value.set(rtW, rtH);
    this.sharpenPass.uniforms.uResolution.value.set(rtW, rtH);
    this.snowFX.flakes.uniforms.uPixelRatio.value = dpr;
    this._syncToolbarLabels();
    this._syncDirectorDock();
  }

  _syncDirectorDock() {
    if (this.ui.autoTourBtn) {
      this.ui.autoTourBtn.classList.toggle('active', this.autoTourActive);
      this.ui.autoTourBtn.innerHTML = `<span class="dot"></span>${this.autoTourActive ? 'AUTO TOUR' : 'TOUR OFF'}`;
    }
    if (this.ui.viewPresetBtn) {
      const v = this.directorViews[this.directorViewIdx] || this.directorViews[0];
      this.ui.viewPresetBtn.textContent = v.label;
    }
    if (this.ui.atmosPresetBtn) {
      const lbl = this.terrainSystem?.activeState?.label || 'ALPENGLOW';
      this.ui.atmosPresetBtn.textContent = lbl;
    }
    if (this.ui.wireSweepBtn) {
      this.ui.wireSweepBtn.classList.toggle('active', !!this.wireframeSweep?.active);
    }
  }

  toggleAutoTour() {
    this.autoTourActive = !this.autoTourActive;
    this.autoTourTimer = 0;
    this._syncDirectorDock();
  }

  cycleDirectorView() {
    this.autoTourActive = false;
    this.autoTourTimer = 0;
    this.directorViewIdx = (this.directorViewIdx + 1) % this.directorViews.length;
    this._syncDirectorDock();
  }

  toggleWireframeSweep() {
    if (!this.wireframeSweep) return;
    if (this.wireframeSweep.active) {
      this.wireframeSweep.setProgress(0);
    } else {
      this.wireframeSweep.triggerSweep();
    }
    this._syncDirectorDock();
  }

  _clearTouch() {
    for (const k in this.touch) this.touch[k] = false;
    document.querySelectorAll('#touch-controls .touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
  }

  _isCompactHud() {
    return window.innerWidth <= 780;
  }

  _syncToolbarLabels() {
    const compact = this._isCompactHud();
    if (this.ui.camBtn) {
      this.ui.camBtn.textContent = compact
        ? (this.cameraMode === 'fpv' ? 'FPV' : 'CAM')
        : (this.cameraMode === 'fpv' ? 'CAM: HELMET FPV [C]' : 'CAM: POWDER CHASE [C]');
    }
    if (this.ui.weatherBtn) {
      const label = this.terrainSystem?.activeState?.label || 'ALPENGLOW';
      this.ui.weatherBtn.textContent = compact ? 'WX' : `WX: ${label} [B]`;
    }
    if (this.ui.audioBtn) {
      const muted = this.ui.audioBtn.classList.contains('muted');
      this.ui.audioBtn.textContent = compact
        ? (muted ? 'MUTE' : 'SFX')
        : (muted ? 'AUDIO: OFF [M]' : 'AUDIO: ON [M]');
    }
    if (this.ui.hudBtn) this.ui.hudBtn.textContent = compact ? 'HUD' : 'HUD [H]';
    if (this.ui.restartBtn) this.ui.restartBtn.textContent = compact ? '↺' : 'RESTART [R]';
  }

  _resetSledPosition(startZ = 0) {
    const startX = getTrailCenterX(startZ);
    const info = getTerrainInfo(startX, startZ);
    const slopeX = getTrailSlopeX(startZ);
    const startHeading = Math.atan2(slopeX, 1.0); // aligned down -Z valley slope

    const s = this.sledState;
    s.x = startX;
    s.y = info.y;
    s.z = startZ;
    s.heading = startHeading;
    s.speed = 24.0;
    s.vx = -Math.sin(startHeading) * s.speed;
    s.vz = -Math.cos(startHeading) * s.speed;
    s.vy = 0;
    s.pitch = -0.11;
    s.roll = 0;
    s.steerAngle = 0;
    s.carveSlip = 0;
    s.carveSlipVel = 0;
    s.grounded = true;
    s.driftFactor = 0;
    s.turboActive = false;
    s.braking = false;
    s.boost = 0.78;
    s.iceFactor = 0;
    s.suspensionCompression = 0;
    s.airtime = 0;

    this.terrainSystem.resetTracks(s.x, s.z, s.heading);
    this.forestSystem.populateAround(s.z);
    this.snowFX.reset(s.z);
    this.snowFX.preWarmRooster(s);
  }

  startRun() {
    this.mode = 'playing';
    this.manualWeatherOverride = false;
    this.weatherIdx = 0;
    const preset = this.terrainSystem.setWeather(0, false);
    this._updateWeatherPill(preset.label);

    this.run = {
      timeRemaining: RUN_DURATION,
      score: 0,
      multiplier: 1,
      comboTimer: 0,
      maxMultiplier: 1,
      distanceMeters: 0,
      topSpeedKmh: 0,
      gatesCleared: 0,
      treeSlaloms: 0,
      bestAirSec: 0,
      iceDriftAccum: 0,
    };

    this._resetSledPosition(0);
    this._syncCameraInstant();

    this.ui.attractOverlay?.classList.add('hidden');
    this.ui.debriefOverlay?.classList.add('hidden');
    this.ui.hudRoot?.classList.remove('attract-mode');
    this.ui.hudRoot?.classList.add('playing-mode');
    this._clearTouch();
    this._syncToolbarLabels();

    this._showCallout('DROP IN', 'CARVE FLARE GATES · THREAD PINES FOR 8× SLALOM', 'amber');
  }

  restartRun() {
    this.startRun();
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'fpv' ? 'fpv' : 'chase';
    this.sled.setFirstPersonMode(this.cameraMode === 'fpv');
    if (this.ui.camBtn) {
      this.ui.camBtn.classList.toggle('active', this.cameraMode === 'fpv');
    }
    this._syncToolbarLabels();
  }

  toggleCameraMode() {
    this.setCameraMode(this.cameraMode === 'chase' ? 'fpv' : 'chase');
  }

  cycleWeather() {
    this.manualWeatherOverride = true;
    this.weatherIdx = (this.weatherIdx + 1) % WEATHER_PRESETS.length;
    const preset = this.terrainSystem.setWeather(this.weatherIdx, false);
    this._updateWeatherPill(preset.label);
    this._showCallout(preset.label, 'ALPINE WEATHER SHIFT', 'ice');
  }

  _updateWeatherPill(label) {
    if (this.ui.weatherBtn) {
      this.ui.weatherBtn.textContent = this._isCompactHud() ? 'WX' : `WX: ${label} [B]`;
    }
    this._syncDirectorDock();
  }

  toggleAudio() {
    const muted = this.audio.toggleMute();
    if (this.ui.audioBtn) {
      this.ui.audioBtn.classList.toggle('muted', muted);
    }
    this.minimalHud?.syncSoundUI?.();
    this._syncToolbarLabels();
  }

  toggleHud() {
    this.hudHidden = !this.hudHidden;
    this.minimalHud?.toggleCleanCanvas?.(this.hudHidden);
    this.ui.hudRoot?.classList.toggle('hud-hidden', this.hudHidden);
    this.ui.showHudBtn?.classList.toggle('visible', this.hudHidden);
  }

  _showCallout(title, sub, tone = 'amber') {
    if (!this.ui.calloutBox) return;
    this.ui.calloutTitle.textContent = title;
    this.ui.calloutSub.textContent = sub;
    this.ui.calloutBox.dataset.tone = tone;
    this.ui.calloutBox.classList.add('visible');
    this._calloutTimer = 1.65;
  }

  _finishRun() {
    this.mode = 'finished';
    this.ui.hudRoot?.classList.remove('playing-mode');
    this._clearTouch();
    const r = this.run;
    const score = Math.round(r.score);

    let rank = 'TIMBERLINE SCOUT';
    if (score >= 42000) rank = 'SUMMIT LEGEND';
    else if (score >= 28000) rank = 'BACKCOUNTRY ACE';
    else if (score >= 16000) rank = 'POWDER CARVER';

    if (this.ui.rankBadge) this.ui.rankBadge.textContent = rank;
    if (this.ui.debriefScore) this.ui.debriefScore.textContent = score.toLocaleString();
    if (this.ui.debriefDist)
      this.ui.debriefDist.textContent = `${(r.distanceMeters / 1000).toFixed(2)} km`;
    if (this.ui.debriefSpeed)
      this.ui.debriefSpeed.textContent = `${Math.round(r.topSpeedKmh)} km/h`;
    if (this.ui.debriefGates) this.ui.debriefGates.textContent = String(r.gatesCleared);
    if (this.ui.debriefSlaloms) this.ui.debriefSlaloms.textContent = String(r.treeSlaloms);
    if (this.ui.debriefAir)
      this.ui.debriefAir.textContent = `${r.bestAirSec.toFixed(2)}s`;
    if (this.ui.debriefMult) this.ui.debriefMult.textContent = `${r.maxMultiplier}×`;

    this.ui.debriefOverlay?.classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // Snowmobile Powder / Ice / Mogul Air Physics Step
  // ---------------------------------------------------------------------------

  _stepPhysics(dt, elapsed) {
    const s = this.sledState;
    const prevZ = s.z;
    const prevX = s.x;

    // Determine controls (Player vs smooth Frame-0 Attract Carve Autopilot)
    let throttleInput = 0;
    let steerInput = 0;
    let driftInput = false;
    let turboInput = false;
    let brakeInput = false;

    if (this.mode === 'playing') {
      const gas = this.keys.up || this.touch.up;
      const brake = this.keys.down || this.touch.down;
      throttleInput = gas ? 1.0 : brake ? -0.45 : 0.38; // gentle alpine downhill momentum even off-throttle
      brakeInput = brake;
      steerInput = (this.keys.left || this.touch.left ? 1 : 0) - (this.keys.right || this.touch.right ? 1 : 0);
      driftInput = this.keys.drift || this.touch.drift;
      turboInput = (this.keys.turbo || this.touch.turbo) && s.boost > 0.04;
    } else {
      // Frame-0 Attract Mode & Post-Finish Scenic Glide: buttery autonomous powder carving cleanly inside groomed corduroy!
      const lookZ = s.z - 22.0;
      const nextGate = this.snowFX.flareGates.getNextGateAhead(s.z);
      const safeHalf = Math.max(3.2, getTrailHalfWidth(lookZ) - 5.2);
      const carveSway = THREE.MathUtils.clamp(Math.sin(elapsed * 0.68) * 3.6, -safeHalf, safeHalf);
      let targetX = getTrailCenterX(lookZ) + carveSway;
      if (nextGate && s.z - nextGate.z < 52.0) {
        const clampedGateX = getTrailCenterX(nextGate.z) + THREE.MathUtils.clamp(nextGate.x - getTrailCenterX(nextGate.z), -safeHalf, safeHalf);
        targetX = THREE.MathUtils.lerp(targetX, clampedGateX, 0.72);
      }

      const desiredHeading = Math.atan2(-(targetX - s.x), 22.0);
      let headingDiff = desiredHeading - s.heading;
      while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
      while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;

      const treeAvoid = this.forestSystem.getAutopilotAvoidance(s.x, s.z);
      steerInput = THREE.MathUtils.clamp(headingDiff * 2.2 - treeAvoid * 1.15, -1, 1);
      throttleInput = this.mode === 'finished' ? 0.25 : 0.76;
      driftInput = Math.abs(steerInput) > 0.42;
      turboInput = false;
    }

    s.braking = brakeInput;

    // Weighted Progressive Speed-Sensitive Carving Steering & 2nd-Order Damped Carve Slip Dynamics!
    // Gentle non-linear ramp for micro-corrections, crisp counter-steer snap when reversing lean!
    const reversingSteer = steerInput !== 0 && Math.sign(steerInput) !== Math.sign(s.steerAngle);
    const highSpdDamp = 1.0 - THREE.MathUtils.smoothstep(s.speed, 30.0, 54.0) * 0.28;
    const steerRackRate = (reversingSteer ? 11.5 : (driftInput ? 8.2 : 6.4)) * (0.85 + 0.15 * highSpdDamp);
    s.steerAngle = THREE.MathUtils.lerp(s.steerAngle, steerInput, 1.0 - Math.exp(-dt * steerRackRate));
    // Subtle progressive curve so light inputs carve cleanly without twitchy snaps
    const progSteer = Math.sign(s.steerAngle) * Math.pow(Math.abs(s.steerAngle), 1.18);

    const targetDrift = driftInput && s.grounded && s.speed > 10 ? 1.0 : 0.0;
    s.driftFactor = THREE.MathUtils.lerp(s.driftFactor, targetDrift, 1.0 - Math.exp(-dt * 7.2));

    // Turbo surge & Boost charge management
    s.turboActive = turboInput && this.mode === 'playing';
    if (s.turboActive) {
      s.boost = Math.max(0, s.boost - dt * 0.34);
    } else {
      const carveRecharge =
        (s.driftFactor * 0.16 + Math.abs(s.carveSlip) * 0.22 + (Math.abs(s.steerAngle) > 0.35 ? 0.05 : 0.02)) * dt;
      s.boost = Math.min(1.0, s.boost + carveRecharge);
    }

    // Current terrain surface sample
    const info = getTerrainInfo(s.x, s.z);
    s.iceFactor = info.iceFactor;

    // 2nd-order damped snow-carve slip buildup & smooth counter-steer recovery!
    const carveLoad = progSteer * THREE.MathUtils.clamp(s.speed / 26.0, 0.25, 1.25);
    const slipGain = (0.14 + s.driftFactor * 0.26 + s.iceFactor * 0.22) * (s.grounded ? 1.0 : 0.15);
    const targetSlip = THREE.MathUtils.clamp(carveLoad * slipGain, -0.44, 0.44);
    const omegaS = s.driftFactor > 0.25 ? 4.8 : 5.8;
    const zetaS = 0.84;
    const slipAcc = omegaS * omegaS * (targetSlip - s.carveSlip) - 2.0 * zetaS * omegaS * s.carveSlipVel;
    s.carveSlipVel += slipAcc * dt;
    s.carveSlip = THREE.MathUtils.clamp(s.carveSlip + s.carveSlipVel * dt, -0.46, 0.46);

    // Steering yaw authority (progressive speed-sensitive carving with silky counter-steer recovery)
    const speedAuthority = THREE.MathUtils.clamp(s.speed / 12.5, 0.36, 1.12) * highSpdDamp;
    const turnRate =
      (1.48 + s.driftFactor * 0.52 + Math.abs(s.carveSlip) * 0.35) *
      (s.grounded ? 1.0 : 0.30) *
      (1.0 - s.iceFactor * 0.20);
    s.heading += progSteer * turnRate * speedAuthority * dt;

    // Keep sled naturally oriented generally downhill (-Z) without spinning backwards
    const trailSlopeHeading = Math.atan2(getTrailSlopeX(s.z), 1.0);
    const maxYawDev = 1.14;
    const relYaw = s.heading - trailSlopeHeading;
    if (relYaw > maxYawDev) s.heading = trailSlopeHeading + maxYawDev;
    if (relYaw < -maxYawDev) s.heading = trailSlopeHeading - maxYawDev;

    const fwdX = -Math.sin(s.heading);
    const fwdZ = -Math.cos(s.heading);
    const rightX = Math.cos(s.heading);
    const rightZ = -Math.sin(s.heading);

    // Decompose horizontal velocity into forward & lateral carving components
    let vFwd = s.vx * fwdX + s.vz * fwdZ;
    let vLat = s.vx * rightX + s.vz * rightZ;

    if (s.grounded) {
      // Forward thrust + alpine downhill gravity assist + aerodynamic / deep-powder drag
      const maxSpeed = s.turboActive ? 52.0 : 39.0;
      const engineAccel = s.turboActive ? 34.0 : throttleInput >= 0 ? 19.5 * throttleInput : 24.0 * throttleInput;
      const slopeAssist = Math.max(0, -info.normal.z * fwdZ - info.normal.x * fwdX) * 26.0;
      const drag = 0.011 * vFwd * Math.abs(vFwd) + 0.14 * vFwd;
      const carveDrag = (s.driftFactor * 0.7 + Math.abs(s.carveSlip) * 1.4) * Math.abs(progSteer) * 3.2;

      vFwd += (engineAccel + slopeAssist - drag - carveDrag) * dt;
      vFwd = THREE.MathUtils.clamp(vFwd, 7.5, maxSpeed);

      // Lateral carving grip: smooth progressive slip-angle washout + crisp counter-steer recovery
      let latGrip = 5.6;
      if (s.iceFactor > 0.25) {
        latGrip = THREE.MathUtils.lerp(5.6, 1.15, s.iceFactor);
      } else if (s.driftFactor > 0.1) {
        latGrip = THREE.MathUtils.lerp(5.6, 2.55, s.driftFactor);
      }
      vLat *= Math.exp(-latGrip * dt);
    } else {
      // Airborne momentum conservation
      vFwd *= Math.exp(-0.08 * dt);
      vLat *= Math.exp(-0.35 * dt);
    }

    s.vx = fwdX * vFwd + rightX * vLat;
    s.vz = fwdZ * vFwd + rightZ * vLat;

    // Soft Sculpted Halfpipe Snowbank Berm Deflection (ZERO sticky wall-pinning!)
    // Smoothly banks sled back onto the groomed corduroy run with velocity deflection along the berm slope!
    const bermLimit = info.trailHalfWidth - 1.35;
    const wallExcess = Math.abs(info.offsetFromCenter) - bermLimit;
    if (wallExcess > 0) {
      const pushDir = info.offsetFromCenter > 0 ? -1 : 1; // -1 = push left (-X), +1 = push right (+X)
      // Gently redirect any outward velocity component back along the groomed run without losing momentum or pinning!
      const outwardVx = s.vx * (-pushDir);
      if (outwardVx > 0) {
        s.vx += pushDir * outwardVx * Math.min(1.0, dt * (7.5 + wallExcess * 2.2));
      }
      s.vx += pushDir * (12.5 + wallExcess * 15.0) * dt;
      const targetBankHeading = trailSlopeHeading - pushDir * Math.min(0.46, 0.18 + wallExcess * 0.08);
      s.heading = THREE.MathUtils.lerp(
        s.heading,
        targetBankHeading,
        1.0 - Math.exp(-dt * (3.2 + wallExcess * 0.75))
      );
      s.carveSlip *= Math.exp(-dt * 4.0);
      if (wallExcess > 3.6) {
        s.x = info.trailCenterX + Math.sign(info.offsetFromCenter) * (bermLimit + 3.6);
      }
    }

    // Advance horizontal position
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.speed = Math.hypot(s.vx, s.vz);

    // Sample center terrain for physics + 3 ski/track points for visual ski-clearance (ZERO false launch spikes!)
    const nextInfo = getTerrainInfo(s.x, s.z);
    const lSkiY = getTerrainInfo(s.x + fwdX * 1.18 - rightX * 0.62, s.z + fwdZ * 1.18 - rightZ * 0.62).y;
    const rSkiY = getTerrainInfo(s.x + fwdX * 1.18 + rightX * 0.62, s.z + fwdZ * 1.18 + rightZ * 0.62).y;
    const rearTrkY = getTerrainInfo(s.x - fwdX * 0.95, s.z - fwdZ * 0.95).y;
    const groundY = nextInfo.y;
    s.skiClearY = Math.max(groundY, (lSkiY + rSkiY + rearTrkY) / 3.0, Math.max(lSkiY, rSkiY) - 0.05);
    const prevGroundY = info.y;
    const terrainVelY = (groundY - prevGroundY) / Math.max(dt, 0.001);

    if (s.grounded) {
      // Launch into ballistic airtime off steep powder mogul kickers during active gameplay (keep attract carving cleanly in powder!)
      const upwardLaunch = this.mode === 'playing' && terrainVelY > 3.6 && s.speed > 19.0 && nextInfo.mogulHeight > 0.55;
      const dropLaunch = this.mode === 'playing' && s.vy - terrainVelY > 4.2 && s.speed > 21.0;

      if (upwardLaunch || dropLaunch) {
        s.grounded = false;
        s.vy = Math.max(s.vy, terrainVelY * 1.08 + 2.8);
        s.y += s.vy * dt;
        s.airtime = dt;
      } else {
        s.y = groundY;
        s.vy = terrainVelY;
        s.airtime = 0;
      }
    } else {
      // Ballistic alpine mogul flight
      s.vy -= 17.8 * dt;
      s.y += s.vy * dt;
      s.airtime += dt;

      if (s.y <= groundY) {
        const impact = Math.abs(s.vy - terrainVelY);
        s.y = groundY;
        s.vy = terrainVelY;
        s.grounded = true;
        s.suspensionCompression = Math.min(1.0, impact * 0.09);

        if (s.airtime > 0.35) {
          this.snowFX.triggerLandingBurst(s.x, s.y, s.z, impact, nextInfo.iceFactor);
          this.audio.playLandingThump(impact, nextInfo.iceFactor > 0.45);
          this._shakeAmt = Math.max(this._shakeAmt, Math.min(0.42, impact * 0.032));

          if (this.mode === 'playing') {
            const airBonus = Math.round(480 * s.airtime * this.run.multiplier);
            this.run.score += airBonus;
            this.run.bestAirSec = Math.max(this.run.bestAirSec, s.airtime);
            this.run.comboTimer = 4.6;
            s.boost = Math.min(1.0, s.boost + Math.min(0.32, s.airtime * 0.22));
            this._showCallout(
              `BIG AIR ${s.airtime.toFixed(2)}s`,
              `+${airBonus.toLocaleString()} PTS · TURBO RECHARGED`,
              'ice'
            );
          }
        }
        s.airtime = 0;
      }
    }

    // Decay coil-over suspension compression smoothly
    s.suspensionCompression = THREE.MathUtils.lerp(
      s.suspensionCompression,
      0,
      Math.min(1, dt * 8.5)
    );

    // Align sled pitch & deep-powder banking roll directly to 3-point ski+track snow plane (ZERO ski clipping!)
    const frontSkiMidY = (lSkiY + rSkiY) * 0.5;
    const slopePitch = Math.atan2(frontSkiMidY - rearTrkY, 2.13);
    const targetPitch = s.grounded
      ? THREE.MathUtils.clamp(slopePitch, -0.45, 0.45)
      : THREE.MathUtils.clamp(s.vy * 0.028, -0.35, 0.38);

    const slopeRoll = Math.atan2(rSkiY - lSkiY, 1.24);
    const carveLean = s.steerAngle * (this.mode === 'attract' ? 0.12 : (0.20 + s.driftFactor * 0.16)) + s.carveSlip * 0.34;
    const targetRoll = THREE.MathUtils.clamp(slopeRoll + carveLean, -0.52, 0.52);

    s.pitch = THREE.MathUtils.lerp(s.pitch, targetPitch, 1.0 - Math.exp(-dt * 9.5));
    s.roll = THREE.MathUtils.lerp(s.roll, targetRoll, 1.0 - Math.exp(-dt * 8.5));

    // Spatial Collision & < 3.8m Tree-Slalom Near-Miss Detection
    const { collision, nearMisses } = this.forestSystem.checkSledInteractions(
      s.x,
      s.y,
      s.z,
      s.speed
    );

    if (collision) {
      // Forgiving snow-glancing deflection so high-speed flow feels exhilarating, not frustrating
      s.x += collision.nx * (collision.penetration + 0.22);
      s.z += collision.nz * (collision.penetration + 0.22);
      s.vx = s.vx * 0.62 + collision.nx * 9.5;
      s.vz = Math.min(-9.0, s.vz * 0.62 + collision.nz * 4.0);
      s.speed = Math.hypot(s.vx, s.vz);
      this._shakeAmt = Math.max(this._shakeAmt, 0.65);
      this.snowFX.triggerLandingBurst(collision.x, s.y + 0.6, collision.z, 11, 0);
      this.audio.playTreeHit();

      if (this.mode === 'playing') {
        this.run.multiplier = Math.max(1, Math.floor(this.run.multiplier * 0.5));
        this._showCallout(
          collision.type === 'boulder' ? 'GRANITE GRAZE' : 'PINE CLIP',
          'SPEED SCRUBBED · WATCH THE TIMBERLINE',
          'warn'
        );
      }
    }

    for (const nm of nearMisses) {
      // Shake loose cascading burst of snow off pine boughs!
      this.snowFX.triggerTreeSnowDump(nm.x, nm.y, nm.z, nm.height);

      if (this.mode === 'playing') {
        this.run.treeSlaloms++;
        this.run.multiplier = Math.min(8, this.run.multiplier + 1);
        this.run.maxMultiplier = Math.max(this.run.maxMultiplier, this.run.multiplier);
        this.run.comboTimer = 5.2;
        const pts = 320 * this.run.multiplier;
        this.run.score += pts;
        s.boost = Math.min(1.0, s.boost + 0.16);
        this.audio.playNearMiss(this.run.multiplier);
        this._showCallout(
          `PINE SLALOM ${this.run.multiplier}×`,
          `+${pts.toLocaleString()} PTS · SNOW DUMPED`,
          'amber'
        );
      }
    }

    // Scoring, Distance, Ice Drift Bonus, Combo Decay & Escalating Storm Timer (Playing Mode)
    if (this.mode === 'playing') {
      const stepDist = Math.hypot(s.x - prevX, s.z - prevZ);
      this.run.distanceMeters += stepDist;
      const kmh = s.speed * 3.6;
      this.run.topSpeedKmh = Math.max(this.run.topSpeedKmh, kmh);

      // Continuous speed + carve score
      const carveBonus = 1.0 + s.driftFactor * 0.65 + (s.turboActive ? 0.5 : 0.0);
      this.run.score += stepDist * 4.2 * carveBonus * this.run.multiplier;

      // Frozen Creek Ice-Drift Bonus!
      if (s.grounded && s.iceFactor > 0.35 && Math.abs(vLat) > 2.2) {
        this.run.iceDriftAccum += dt;
        this.run.score += 240 * dt * this.run.multiplier;
        this.run.comboTimer = Math.max(this.run.comboTimer, 3.8);
        if (this.run.iceDriftAccum > 0.65) {
          this.run.iceDriftAccum = 0;
          this._showCallout(
            'FROZEN CREEK DRIFT',
            `+${Math.round(240 * this.run.multiplier)} ICE SLIDE BONUS`,
            'ice'
          );
        }
      } else {
        this.run.iceDriftAccum = 0;
      }

      // Combo multiplier decay timer
      if (this.run.multiplier > 1) {
        this.run.comboTimer -= dt;
        if (this.run.comboTimer <= 0) {
          this.run.multiplier = Math.max(1, this.run.multiplier - 1);
          this.run.comboTimer = this.run.multiplier > 1 ? 3.5 : 0;
        }
      }

      // 60-Second Countdown + Automatic Escalating Storm Arc (unless player manually toggled B)
      this.run.timeRemaining = Math.max(0, this.run.timeRemaining - dt);
      if (!this.manualWeatherOverride) {
        const elapsedRun = RUN_DURATION - this.run.timeRemaining;
        const autoWx = elapsedRun < 22.0 ? 0 : elapsedRun < 43.0 ? 1 : 2;
        if (autoWx !== this.weatherIdx) {
          this.weatherIdx = autoWx;
          const p = this.terrainSystem.setWeather(autoWx, false);
          this._updateWeatherPill(p.label);
          this._showCallout(
            p.label,
            autoWx === 1 ? 'BLIZZARD SQUALL MOVING IN' : 'FINAL SPRINT · FOLLOW THE FLARES!',
            'ice'
          );
        }
      }

      if (this.run.timeRemaining <= 0) {
        this._finishRun();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Cinematic Low Powder Chase Cam <-> Frost-Rim Helmet/Windshield FPV Cam
  // ---------------------------------------------------------------------------

  _syncCameraInstant() {
    const s = this.sledState;
    const fwdX = -Math.sin(s.heading);
    const fwdZ = -Math.cos(s.heading);
    this._camPos.set(s.x - fwdX * 6.4, s.y + 2.55, s.z - fwdZ * 6.4);
    this._camVel.set(0, 0, 0);
    this._camLook.set(s.x + fwdX * 14.0, s.y + 1.0, s.z + fwdZ * 14.0);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }

  _updateCamera(dt, elapsed, anchors) {
    if (this._cameraOverride) {
      this.camera.position.copy(this._cameraOverride.pos);
      this.camera.lookAt(this._cameraOverride.look);
      if (Math.abs(this.camera.fov - this._cameraOverride.fov) > 0.05) {
        this.camera.fov = this._cameraOverride.fov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const s = this.sledState;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const isPortrait = aspect < 0.85;

    const fwdX = -Math.sin(s.heading);
    const fwdZ = -Math.cos(s.heading);
    const rightX = Math.cos(s.heading);
    const rightZ = -Math.sin(s.heading);

    // Curated Attract Showcase Auto-Tour Director Camera (POWDER CHASE -> MACRO SLED -> ALPENGLOW CREST -> HELMET FPV)
    if (this.mode === 'attract') {
      if (this.autoTourActive) {
        this.autoTourTimer += dt;
        if (this.autoTourTimer >= 5.0) {
          this.autoTourTimer = 0;
          this.directorViewIdx = (this.directorViewIdx + 1) % this.directorViews.length;
          this._syncDirectorDock();
        }
      }
      const view = this.directorViews[this.directorViewIdx] || this.directorViews[0];
      const wantFpv = view.id === 'fpv' ? 1.0 : 0.0;
      this.fpvBlend = THREE.MathUtils.lerp(this.fpvBlend, wantFpv, Math.min(1, dt * 6.5));
      this.sled.setFirstPersonMode(this.fpvBlend > 0.55);

      // Compute sled-relative target offsets (lerping RELATIVE offset eliminates velocity lag at 90+ km/h!)
      let relPosX, relPosY, relPosZ, relLookX, relLookY, relLookZ;
      let targetFov = isPortrait ? 64 : 58;

      if (view.id === 'macro') {
        // MACRO SLED CLOSE-UP (f/2.0 Bokeh): Elevated front-3/4 mount clearing snow crests & framing rider helmet, mirrored goggles, skis, Ohlins & roostertail!
        const sideS = isPortrait ? 1.62 : 1.20;
        const sway = Math.sin(elapsed * 0.65) * 0.26;
        relPosX = fwdX * (3.85 * sideS) + rightX * ((3.05 + sway) * sideS);
        relPosZ = fwdZ * (3.85 * sideS) + rightZ * ((3.05 + sway) * sideS);
        relPosY = isPortrait ? 1.82 : 1.66;
        relLookX = fwdX * 0.08;
        relLookZ = fwdZ * 0.08;
        relLookY = 0.88;
        targetFov = isPortrait ? 52 : 44;
      } else if (view.id === 'crest') {
        // ALPENGLOW CREST HELICOPTER CRANE: Elevated panoramic vista of snow-ribbed alpine peaks & carved trenches!
        const distS = isPortrait ? 1.32 : 1.0;
        const swing = Math.sin(elapsed * 0.42) * 3.2;
        relPosX = -fwdX * (9.8 * distS) + rightX * ((4.2 + swing) * distS);
        relPosZ = -fwdZ * (9.8 * distS) + rightZ * ((4.2 + swing) * distS);
        relPosY = 5.4;
        relLookX = fwdX * 16.0;
        relLookZ = fwdZ * 16.0;
        relLookY = 1.65;
        targetFov = isPortrait ? 64 : 56;
      } else {
        // POWDER CHASE (Dynamic rear-3/4 framing showcasing leaning rider, crimson cowl, arching backlit roostertail & carved trenches!)
        const backDist = isPortrait ? 6.45 : 5.95;
        const lateralSwing = isPortrait ? (0.95 + Math.sin(elapsed * 0.48) * 0.35) : (2.15 + Math.sin(elapsed * 0.5) * 0.65);
        relPosX = -fwdX * backDist + rightX * lateralSwing;
        relPosZ = -fwdZ * backDist + rightZ * lateralSwing;
        relPosY = isPortrait ? 2.48 : 2.34;
        relLookX = fwdX * (isPortrait ? 5.2 : 8.2);
        relLookZ = fwdZ * (isPortrait ? 5.2 : 8.2);
        relLookY = isPortrait ? 0.96 : 0.92;
        targetFov = isPortrait ? 64 : 58;
      }

      if (!this._relCamPos) {
        this._relCamPos = new THREE.Vector3(relPosX, relPosY, relPosZ);
        this._relCamLook = new THREE.Vector3(relLookX, relLookY, relLookZ);
      }
      const relSmooth = 1.0 - Math.exp(-dt * 5.2);
      this._relCamPos.x = THREE.MathUtils.lerp(this._relCamPos.x, relPosX, relSmooth);
      this._relCamPos.y = THREE.MathUtils.lerp(this._relCamPos.y, relPosY, relSmooth);
      this._relCamPos.z = THREE.MathUtils.lerp(this._relCamPos.z, relPosZ, relSmooth);
      this._relCamLook.x = THREE.MathUtils.lerp(this._relCamLook.x, relLookX, relSmooth * 1.2);
      this._relCamLook.y = THREE.MathUtils.lerp(this._relCamLook.y, relLookY, relSmooth * 1.2);
      this._relCamLook.z = THREE.MathUtils.lerp(this._relCamLook.z, relLookZ, relSmooth * 1.2);

      let targetX = s.x + this._relCamPos.x;
      let targetZ = s.z + this._relCamPos.z;
      if (view.id !== 'macro') {
        const camTrailCenter = getTrailCenterX(targetZ);
        const camTrailLim = getTerrainInfo(camTrailCenter, targetZ).trailHalfWidth - 1.8;
        targetX = THREE.MathUtils.clamp(targetX, camTrailCenter - camTrailLim, camTrailCenter + camTrailLim);
        const clr = this.forestSystem.nudgeCameraClear(targetX, targetZ);
        targetX = clr.x;
        targetZ = clr.z;
      }
      const gY = getTerrainInfo(targetX, targetZ).y;
      const targetY = Math.max(gY + (view.id === 'macro' ? 1.28 : 1.45), s.y + this._relCamPos.y);

      this._camPos.set(targetX, targetY, targetZ);
      this._camLook.set(s.x + this._relCamLook.x, s.y + this._relCamLook.y, s.z + this._relCamLook.z);

      this.camera.position.lerpVectors(this._camPos, anchors.fpvEyePos, this.fpvBlend);
      const lookT = new THREE.Vector3().lerpVectors(this._camLook, anchors.fpvLookPos, this.fpvBlend);
      this.camera.lookAt(lookT);
      if (this.fpvBlend > 0.02) {
        this.camera.rotateZ(s.roll * 0.35 * this.fpvBlend);
      }

      const finalFov = THREE.MathUtils.lerp(targetFov, 74, this.fpvBlend);
      if (Math.abs(this.camera.fov - finalFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, finalFov, Math.min(1, dt * 6.0));
        this.camera.updateProjectionMatrix();
      }

      this._bokehSmooth += ((view.bokeh || 0.0) - this._bokehSmooth) * Math.min(1, dt * 4.5);
      const sledFocusDist = Math.hypot(
        this.camera.position.x - s.x,
        this.camera.position.y - (s.y + 0.65),
        this.camera.position.z - s.z
      );
      this._focusProj.set(s.x, s.y + 0.65, s.z).project(this.camera);
      this.opticsPass.uniforms.uBokehFocusUv.value.set(
        THREE.MathUtils.clamp(this._focusProj.x * 0.5 + 0.5, 0.14, 0.86),
        THREE.MathUtils.clamp(this._focusProj.y * 0.5 + 0.5, 0.14, 0.86)
      );
      this.opticsPass.uniforms.uFocusDist.value = sledFocusDist;
      this.opticsPass.uniforms.uBokehStrength.value = this._bokehSmooth;
      return;
    }

    this._bokehSmooth += (0.0 - this._bokehSmooth) * Math.min(1, dt * 8.0);
    this.opticsPass.uniforms.uBokehStrength.value = this._bokehSmooth;

    const targetFpv = this.cameraMode === 'fpv' ? 1.0 : 0.0;
    this.fpvBlend = THREE.MathUtils.lerp(this.fpvBlend, targetFpv, Math.min(1, dt * 9.0));

    // Low Powder Chase Cam (silk-smooth 2nd-order critically damped spring chase swinging outside deep carves!)
    const speedRatio = THREE.MathUtils.clamp((s.speed - 16) / 34, 0, 1);
    const attractOrbit = this.mode === 'attract' ? 1.65 + Math.sin(elapsed * 0.5) * 0.85 : 0;
    const backDist = (this.mode === 'attract' ? 5.9 : 5.45) + speedRatio * 0.98 + s.driftFactor * 0.48 + Math.abs(s.carveSlip || 0) * 0.55;
    const camHeight = (this.mode === 'attract' ? 2.55 : 2.38) + (s.grounded ? 0 : 0.42);
    const lateralSwing = -(s.steerAngle * 0.85 + (s.carveSlip || 0) * 2.25) * (1.0 + s.driftFactor * 0.42) + attractOrbit;

    let chaseX = s.x - fwdX * backDist + rightX * lateralSwing;
    let chaseZ = s.z - fwdZ * backDist + rightZ * lateralSwing;
    // Keep chase camera cleanly inside the open skiable corridor & clear of pine bough tips!
    const camTrailCenter = getTrailCenterX(chaseZ);
    const camTrailLim = getTerrainInfo(camTrailCenter, chaseZ).trailHalfWidth - 1.8;
    chaseX = THREE.MathUtils.clamp(chaseX, camTrailCenter - camTrailLim, camTrailCenter + camTrailLim);
    const clearCam = this.forestSystem.nudgeCameraClear(chaseX, chaseZ);
    chaseX = clearCam.x;
    chaseZ = clearCam.z;

    const groundAtCam = getTerrainInfo(chaseX, chaseZ).y;
    const chaseY = Math.max(groundAtCam + 1.55, s.y + camHeight);

    const chaseLookX = s.x + fwdX * (this.mode === 'attract' ? 8.5 : 13.8);
    const chaseLookY = s.y + (this.mode === 'attract' ? 0.72 : 0.94);
    const chaseLookZ = s.z + fwdZ * (this.mode === 'attract' ? 8.5 : 13.8);

    // Critically damped 2nd-order spring chase follow (silky velocity matching with zero rigid twitch!)
    const springOmega = 10.5;
    const springZeta = 0.92;
    const dxC = chaseX - this._camPos.x;
    const dyC = chaseY - this._camPos.y;
    const dzC = chaseZ - this._camPos.z;
    // Guard against huge reset teleports
    if (dxC * dxC + dyC * dyC + dzC * dzC > 900) {
      this._camPos.set(chaseX, chaseY, chaseZ);
      this._camVel.set(0, 0, 0);
    } else {
      this._camVel.x += (springOmega * springOmega * dxC - 2.0 * springZeta * springOmega * this._camVel.x) * dt;
      this._camVel.y += (springOmega * springOmega * dyC - 2.0 * springZeta * springOmega * this._camVel.y) * dt;
      this._camVel.z += (springOmega * springOmega * dzC - 2.0 * springZeta * springOmega * this._camVel.z) * dt;
      this._camPos.addScaledVector(this._camVel, dt);
    }
    const postClear = this.forestSystem.nudgeCameraClear(this._camPos.x, this._camPos.z);
    this._camPos.x = postClear.x;
    this._camPos.z = postClear.z;

    const lookSmooth = 1.0 - Math.exp(-dt * 10.5);
    this._camLook.x = THREE.MathUtils.lerp(this._camLook.x, chaseLookX, lookSmooth);
    this._camLook.y = THREE.MathUtils.lerp(this._camLook.y, chaseLookY, lookSmooth);
    this._camLook.z = THREE.MathUtils.lerp(this._camLook.z, chaseLookZ, lookSmooth);

    // Blend cleanly between Low Powder Chase & Helmet/Windshield FPV Cam
    this.camera.position.lerpVectors(this._camPos, anchors.fpvEyePos, this.fpvBlend);

    const lookTarget = new THREE.Vector3().lerpVectors(
      this._camLook,
      anchors.fpvLookPos,
      this.fpvBlend
    );

    // Subtle impact/mogul camera shake
    if (this._shakeAmt > 0.002) {
      this._shakeAmt = Math.max(0, this._shakeAmt - dt * 1.85);
      this.camera.position.x += (Math.random() - 0.5) * this._shakeAmt * 0.42;
      this.camera.position.y += (Math.random() - 0.5) * this._shakeAmt * 0.35;
    }

    this.camera.lookAt(lookTarget);

    // Subtle FPV helmet horizon bank into powder turns
    if (this.fpvBlend > 0.02) {
      this.camera.rotateZ(s.roll * 0.38 * this.fpvBlend);
    }

    // Dynamic Speed & Turbo FOV kick
    const baseFov = this.cameraMode === 'fpv' ? 74 : 61;
    const targetFov = baseFov + speedRatio * 9.0 + (s.turboActive ? 6.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6.5));
      this.camera.updateProjectionMatrix();
    }
  }

  // ---------------------------------------------------------------------------
  // HUD Telemetry Refresh
  // ---------------------------------------------------------------------------

  _updateHUD(dt) {
    const s = this.sledState;
    const r = this.run;

    if (this._calloutTimer > 0) {
      this._calloutTimer -= dt;
      if (this._calloutTimer <= 0 && this.ui.calloutBox) {
        this.ui.calloutBox.classList.remove('visible');
      }
    }

    if (this.ui.timerVal) {
      this.ui.timerVal.textContent = r.timeRemaining.toFixed(1);
      this.ui.timerVal.classList.toggle('urgent', r.timeRemaining < 10.0 && this.mode === 'playing');
    }
    if (this.ui.scoreVal) {
      this.ui.scoreVal.textContent = Math.round(r.score).toLocaleString();
    }
    if (this.ui.multVal) {
      this.ui.multVal.textContent = `${r.multiplier}×`;
      this.ui.multVal.classList.toggle('hot', r.multiplier >= 4);
    }
    if (this.ui.multFill) {
      const pct = r.multiplier > 1 ? Math.min(100, (r.comboTimer / 5.2) * 100) : 0;
      this.ui.multFill.style.width = `${pct}%`;
    }
    if (this.ui.speedVal) {
      this.ui.speedVal.textContent = String(Math.round(s.speed * 3.6)).padStart(3, '0');
    }
    if (this.ui.boostFill) {
      this.ui.boostFill.style.width = `${Math.round(s.boost * 100)}%`;
    }

    // Surface state tag (POWDER / FROZEN CREEK / AIRBORNE)
    if (this.ui.surfaceTag) {
      const compact = this._isCompactHud();
      if (!s.grounded) {
        this.ui.surfaceTag.textContent = compact ? `AIR ${s.airtime.toFixed(1)}s` : `AIRBORNE ${s.airtime.toFixed(1)}s`;
        this.ui.surfaceTag.dataset.state = 'air';
      } else if (s.iceFactor > 0.35) {
        this.ui.surfaceTag.textContent = compact ? 'ICE CREEK' : 'FROZEN CREEK · LOW GRIP';
        this.ui.surfaceTag.dataset.state = 'ice';
      } else if (s.driftFactor > 0.35) {
        this.ui.surfaceTag.textContent = compact ? 'CARVE' : 'DEEP POWDER CARVE';
        this.ui.surfaceTag.dataset.state = 'drift';
      } else {
        this.ui.surfaceTag.textContent = compact ? 'POWDER' : 'ALPINE POWDER';
        this.ui.surfaceTag.dataset.state = 'snow';
      }
    }

    // Next Backcountry Timberline Flare Gate Distance & Direction Indicator
    const nextGate = this.snowFX.flareGates.getNextGateAhead(s.z);
    if (nextGate && this.ui.gateDistVal && this.ui.gateArrow) {
      const dist = Math.max(0, Math.round(s.z - nextGate.z));
      this.ui.gateDistVal.textContent = `${dist}m`;
      const dx = nextGate.x - s.x;
      const clampedDeg = THREE.MathUtils.clamp((dx / Math.max(12, dist)) * 65, -45, 45);
      this.ui.gateArrow.style.transform = `rotate(${clampedDeg}deg)`;
    }
  }

  // ---------------------------------------------------------------------------
  // Frame Loop
  // ---------------------------------------------------------------------------

  _loop(now) {
    requestAnimationFrame(this._loop);

    const rawDt = (now - this._lastTime) * 0.001;
    this._lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this._elapsed += dt;
    this._frameParity++;

    // FPS tracker
    this._fpsFrames++;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.5) {
      this._fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    // 1) Physics & Sled Articulation
    if (!this._paused) {
      this._stepPhysics(dt, this._elapsed);
    }
    this.sled.updateVisuals(this.sledState, this._paused ? 0.0001 : dt, this._elapsed);
    const anchors = this.sled.getWorldAnchors();

    // 2) Camera Tracking (Low Powder Chase <-> Frost-Rim Helmet FPV)
    this._updateCamera(dt, this._elapsed, anchors);

    // 3) Update Alpine Terrain, Deformable Snow Tracks, Sky, Mountains, Valley Mist & Shadows
    this.terrainSystem.update(
      dt,
      this._elapsed,
      this.sledState,
      anchors.headlightPos,
      anchors.headlightDir,
      anchors.brakeLightPos,
      anchors.brakeLightIntensity || 0
    );
    const weatherState = this.terrainSystem.activeState;

    // 4) Update Swaying Snow-Laden Alpine Pine Forest
    this.forestSystem.update(dt, this._elapsed, this.sledState.z, weatherState.windStrength);

    // 5) Update Falling Snow, Blizzard Streaks, Spindrift, Powder Roostertails, Volumetric Beams & Flare Gates
    const { gateCleared } = this.snowFX.update(
      dt,
      this._elapsed,
      this.camera,
      this.sledState,
      anchors,
      weatherState
    );

    if (gateCleared && this.mode === 'playing') {
      this.run.gatesCleared++;
      this.run.comboTimer = 5.2;
      const pts = Math.round(500 * this.run.multiplier * (1.0 + gateCleared.precision * 0.35));
      this.run.score += pts;
      this.sledState.boost = Math.min(1.0, this.sledState.boost + 0.34);
      this.audio.playGateChime(this.run.multiplier);
      this._showCallout(
        `FLARE GATE #${this.run.gatesCleared}`,
        `+${pts.toLocaleString()} PTS · +TURBO SURGE`,
        'amber'
      );
    }

    // 6) Procedural Alpine Audio Update
    this.audio.update(
      this.sledState,
      weatherState,
      this._elapsed,
      this.mode === 'playing'
    );

    // 7) Render HDR Scene + Half-Res Volumetric Alpenglow Sun-Rays + 1x1 GPU Eye-Adaptation + AgX Composer
    this.camera.updateMatrixWorld();
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(this.scene, this.camera);

    // 7a) Half-Res Volumetric Pine-Canopy Sun-Rays (fades cleanly in Heavy Squall / Whiteout!)
    const vu = this.volMat.uniforms;
    this._viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._invViewProj.copy(this._viewProj).invert();
    vu.uInvViewProj.value.copy(this._invViewProj);
    vu.uCamPos.value.copy(this.camera.position);
    vu.uSunDir.value.copy(weatherState.sunDir);
    vu.uSunColor.value.copy(weatherState.sunColor);
    vu.uTime.value = this._elapsed;

    // Project distant alpenglow sun into screen UV for depth-aware radial canopy shafts
    this.camera.getWorldDirection(this._camForward);
    const sunDot = this._camForward.dot(weatherState.sunDir);
    vu.uSunInFront.value = THREE.MathUtils.smoothstep(sunDot, 0.05, 0.46);
    this._sunProjPos.copy(this.camera.position).addScaledVector(weatherState.sunDir, 600.0);
    this._sunProjPos.project(this.camera);
    vu.uSunScreenPos.value.set(this._sunProjPos.x * 0.5 + 0.5, this._sunProjPos.y * 0.5 + 0.5);

    const cloudFade = 1.0 - THREE.MathUtils.smoothstep(weatherState.cloudCover, 0.28, 0.84);
    const snowFade = 1.0 - THREE.MathUtils.smoothstep(weatherState.snowIntensity, 0.56, 0.94);
    vu.uShaftFade.value = cloudFade * snowFade;

    const shadowMap = this.terrainSystem.sunLight.shadow.map;
    if (shadowMap && shadowMap.texture) {
      vu.tSunShadowMap.value = shadowMap.texture;
      vu.uSunShadowMatrix.value.copy(this.terrainSystem.sunLight.shadow.matrix);
      vu.uHasShadowMap.value = 1.0;
    }

    const runFullRate = this._qualityTier === 'ultra' || this._frameParity <= 4;
    if (runFullRate || (this._frameParity & 1) === 1) {
      this._fsQuad.material = this.volMat;
      this.renderer.setRenderTarget(this.volRT);
      this.renderer.render(this._fsScene, this._fsCam);
    }

    // 7b) Real-Time 1x1 Ping-Pong GPU Eye-Adaptation Auto-Exposure (Zero Readback Stall!)
    if (runFullRate || (this._frameParity & 1) === 0) {
      const prevExpIdx = this._expIdx;
      this._expIdx = 1 - this._expIdx;
      const eu = this.expMat.uniforms;
      eu.tPrevExp.value = this._expRTs[prevExpIdx].texture;
      eu.uDt.value = runFullRate ? dt : dt * 2.0;
      eu.uFirstFrame.value = this._firstExpFrame ? 1.0 : 0.0;
      eu.uWeatherBias.value = weatherState.exposure;
      this._firstExpFrame = false;

      this._fsQuad.material = this.expMat;
      this.renderer.setRenderTarget(this._expRTs[this._expIdx]);
      this.renderer.render(this._fsScene, this._fsCam);
    }

    this.renderer.setRenderTarget(null);

    // 7c) Update Final Alpine Optics Shader Uniforms & Render HalfFloat AgX Composer
    const opt = this.opticsPass.uniforms;
    opt.tExposure.value = this._expRTs[this._expIdx].texture;
    opt.uExposure.value = weatherState.exposure;
    opt.uSpeedNorm.value = THREE.MathUtils.clamp((this.sledState.speed - 14) / 36, 0, 1);
    opt.uTurbo.value = THREE.MathUtils.lerp(
      opt.uTurbo.value,
      this.sledState.turboActive ? 1.0 : 0.0,
      Math.min(1, dt * 8)
    );
    opt.uFpv.value = this.fpvBlend;
    opt.uBlizzard.value = weatherState.snowIntensity;
    opt.uTime.value = this._elapsed;
    opt.uSunScreenPos.value.copy(vu.uSunScreenPos.value);
    opt.uSunFlareVis.value = vu.uSunInFront.value * vu.uShaftFade.value;
    opt.uSunColor.value.copy(weatherState.sunColor);

    this.composer.render();

    // 7d) Live Diagonal Wireframe Sweep Overlay (if active via X or mobile WIRE pill!)
    if (this.wireframeSweep) {
      this.wireframeSweep.update(dt, this._elapsed);
      if (this.wireframeSweep.active) {
        this.wireframeSweep.render();
      }
    }

    // 8) HUD Update
    this._updateHUD(dt);
  }
}

new WhitepinePowderRun();
