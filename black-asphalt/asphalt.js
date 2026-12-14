// BLACK ASPHALT: WRECKAGE — Crisp Wet / Heat-Shimmer Asphalt Micro-Normals & Planar Reflections
// High-res `.webp` PBR maps (`underground_wet_asphalt.webp` + `-n.webp` + `-r.webp` + `underground_puddle_mask.webp`),
// stochastic 3-scale anti-tiled wet tarmac grit, deterministic 1:1 hydroplane puddle physics parity,
// high-contrast Schlick Fresnel planar reflections mirroring golden-dusk sky, viaduct floodlights & crimson
// taillights, atmosphere-synced sun-path specular river, heat-shimmer mirage distortion & rising wet mist!

import * as THREE from 'three';
import { ARENA_HALF, ARENA_CHAMFER } from './viaduct-geo.js';
import { GLSL_SAMPLE_GI_LIGHTMAP } from './gi-runtime.js';

export { ARENA_HALF, ARENA_CHAMFER };
export const MAX_RIPPLES = 16;
export const MAX_CAR_LIGHTS = 10;

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

// --- Shared Deterministic Macro Puddle Field (Exact JS <-> GLSL Physics Parity) ---
function smoothstepJS(edge0, edge1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3.0 - 2.0 * t);
}

/**
 * Deterministic multi-octave domain-warped macro puddle mask in [0, 1].
 * 0.0 = high-grip gritty dry/damp concrete crown rib; 1.0 = deep hydroplane rain puddle (-45% lateral grip).
 */
export function getPuddleFactor(x, z, wetness = 0.55) {
  const px = x * 0.072;
  const pz = z * 0.072;

  const wx = Math.sin(pz * 1.31 + 0.7) * 0.65 + Math.cos((px - pz) * 0.87 - 0.4) * 0.42;
  const wz = Math.cos(px * 1.27 - 1.1) * 0.65 + Math.sin((px + pz) * 0.93 + 0.9) * 0.42;
  const qx = px + wx;
  const qz = pz + wz;

  let n = 0.0;
  n += 0.44 * (0.5 + 0.5 * Math.sin(qx * 1.15 + 0.3) * Math.cos(qz * 1.12 - 0.5));
  n += 0.28 * (0.5 + 0.5 * Math.sin((qx * 1.72 - qz * 1.41) + 1.4) * Math.cos((qx * 1.38 + qz * 1.85) - 0.8));
  n += 0.17 * (0.5 + 0.5 * Math.sin((qx * 3.12 + qz * 2.47) - 0.6) * Math.cos((qz * 3.31 - qx * 2.19) + 2.1));
  n += 0.11 * (0.5 + 0.5 * Math.sin((qx * 6.05 - qz * 5.21) + 0.9) * Math.cos((qx * 4.88 + qz * 6.42) - 1.7));

  const crossRib =
    Math.exp(-Math.pow(x * 0.17, 2.0)) * 0.14 +
    Math.exp(-Math.pow(z * 0.17, 2.0)) * 0.14;
  const rad = Math.hypot(x, z);
  const drainageRing = Math.exp(-Math.pow((rad - 34.0) * 0.055, 2.0)) * 0.16;
  const culvertRim = smoothstepJS(56.0, 72.0, rad) * 0.18;

  const raw = n + drainageRing + culvertRim - crossRib;

  const w = Math.max(0.15, Math.min(1.0, wetness));
  const lo = 0.84 - w * 0.58;
  const hi = lo + 0.18;
  return smoothstepJS(lo, hi, raw);
}

/**
 * Creates the coplanar y = 0 wet weathered arena asphalt deck with crisp micro-normal
 * aggregate speculars, high-contrast planar Fresnel reflections, atmosphere-synced golden-dusk
 * sun-path glints, heat-shimmer distortion, rising puddle vapor wisps & pooled skid/scorch decals.
 */
export function createFloodedAsphalt(renderer, scene, giRuntime = null, asphaltUv2Rect = null, v2Assets = null) {
  function getHalfResSize() {
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const dpr = Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5);
    const scale = isCoarse ? 0.46 : 0.55;
    return {
      w: Math.max(256, Math.floor(window.innerWidth * dpr * scale)),
      h: Math.max(256, Math.floor(window.innerHeight * dpr * scale))
    };
  }

  const initSize = getHalfResSize();
  const reflectionRT = new THREE.WebGLRenderTarget(initSize.w, initSize.h, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false
  });

  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();

  const _camPos = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _camForward = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();

  const ripples = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    ripples.push(new THREE.Vector4(0, 0, -99.0, 0.0));
  }
  let rippleCursor = 0;

  const lightPositions = [];
  const lightColors = [];
  for (let i = 0; i < MAX_CAR_LIGHTS; i++) {
    lightPositions.push(new THREE.Vector4(0, -100, 0, 1.0));
    lightColors.push(new THREE.Vector3(0, 0, 0));
  }

  const uvRect = asphaltUv2Rect || { u0: 0.004, v0: 0.004, u1: 0.316, v1: 0.316, minXZ: -76.0, maxXZ: 76.0 };
  const aSlots = v2Assets?.textures?.asphalt;

  const uniforms = {
    tReflection: { value: reflectionRT.texture },
    uTarmacMap: aSlots ? aSlots.albedo.uniform : { value: null },
    uTarmacNormalMap: aSlots ? aSlots.normal.uniform : { value: null },
    uTarmacRoughMap: aSlots ? aSlots.rough.uniform : { value: null },
    uPuddleMaskMap: aSlots ? aSlots.puddle.uniform : { value: null },
    uHasPbrMaps: aSlots ? aSlots.normal.loadedFlag : { value: 0.0 },
    uHasPuddleTex: aSlots ? aSlots.puddle.loadedFlag : { value: 0.0 },
    uTextureMatrix: { value: textureMatrix },
    uTime: { value: 0.0 },
    uWetness: { value: 0.48 },
    uLightning: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(0.56, 0.16, -0.81).normalize() },
    uSunColor: { value: new THREE.Color(2.45, 1.05, 0.42) },
    uHorizonColor: { value: new THREE.Color(1.62, 0.48, 0.16) },
    uSkyColor: { value: new THREE.Color(0.28, 0.42, 0.72) },
    uHeatShimmer: { value: 0.35 },
    uRainRippleStrength: { value: 0.16 },
    uRipples: { value: ripples },
    uLightPos: { value: lightPositions },
    uLightCol: { value: lightColors },
    uFogColor: { value: new THREE.Color(0x1b1520) },
    uFogDensity: { value: 0.0052 },
    uAsphaltUv2Rect: { value: new THREE.Vector4(uvRect.u0, uvRect.v0, uvRect.u1, uvRect.v1) },
    uAsphaltMinMax: { value: new THREE.Vector2(uvRect.minXZ, uvRect.maxXZ) },
    uGiIrradiance: giRuntime ? giRuntime.uniforms.uGiIrradiance : { value: null },
    uGiDirection:  giRuntime ? giRuntime.uniforms.uGiDirection  : { value: null },
    uGiIntensity:  giRuntime ? giRuntime.uniforms.uGiIntensity  : { value: 1.28 },
    uGiEnabled:    giRuntime ? giRuntime.uniforms.uGiEnabled    : { value: 1.0 }
  };

  const asphaltMat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 uTextureMatrix;
      varying vec4 vProjUv;
      varying vec3 vWorldPos;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vProjUv = uTextureMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tReflection;
      uniform sampler2D uTarmacMap;
      uniform sampler2D uTarmacNormalMap;
      uniform sampler2D uTarmacRoughMap;
      uniform sampler2D uPuddleMaskMap;
      uniform float uHasPbrMaps;
      uniform float uHasPuddleTex;
      uniform float uTime;
      uniform float uWetness;
      uniform float uLightning;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSkyColor;
      uniform float uHeatShimmer;
      uniform float uRainRippleStrength;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform vec4 uLightPos[${MAX_CAR_LIGHTS}];
      uniform vec3 uLightCol[${MAX_CAR_LIGHTS}];
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec4 uAsphaltUv2Rect;
      uniform vec2 uAsphaltMinMax;
      uniform float uGiIntensity;
      uniform float uGiEnabled;

      varying vec4 vProjUv;
      varying vec3 vWorldPos;

      ${GLSL_SAMPLE_GI_LIGHTMAP}

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 hash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float tLuma(vec3 c) {
        return dot(c, vec3(0.299, 0.587, 0.114));
      }

      vec3 safeColor(vec3 c) {
        vec3 clamped = clamp(max(c, vec3(0.0)), vec3(0.0), vec3(16.0));
        return mix(clamped, vec3(0.0), step(vec3(1e4), abs(c)));
      }

      // Exact macro basin field matching getPuddleFactor(x, z, wetness) in JS
      float evalMacroPuddleRaw(vec2 xz) {
        float px = xz.x * 0.072;
        float pz = xz.y * 0.072;

        float wx = sin(pz * 1.31 + 0.7) * 0.65 + cos((px - pz) * 0.87 - 0.4) * 0.42;
        float wz = cos(px * 1.27 - 1.1) * 0.65 + sin((px + pz) * 0.93 + 0.9) * 0.42;
        float qx = px + wx;
        float qz = pz + wz;

        float n = 0.0;
        n += 0.44 * (0.5 + 0.5 * sin(qx * 1.15 + 0.3) * cos(qz * 1.12 - 0.5));
        n += 0.28 * (0.5 + 0.5 * sin((qx * 1.72 - qz * 1.41) + 1.4) * cos((qx * 1.38 + qz * 1.85) - 0.8));
        n += 0.17 * (0.5 + 0.5 * sin((qx * 3.12 + qz * 2.47) - 0.6) * cos((qz * 3.31 - qx * 2.19) + 2.1));
        n += 0.11 * (0.5 + 0.5 * sin((qx * 6.05 - qz * 5.21) + 0.9) * cos((qx * 4.88 + qz * 6.42) - 1.7));

        float cx = xz.x * 0.17;
        float cz = xz.y * 0.17;
        float crossRib = exp(-(cx * cx)) * 0.14 + exp(-(cz * cz)) * 0.14;
        float rad = length(xz);
        float drd = (rad - 34.0) * 0.055;
        float drainageRing = exp(-(drd * drd)) * 0.16;
        float culvertRim = smoothstep(56.0, 72.0, rad) * 0.18;

        return n + drainageRing + culvertRim - crossRib;
      }

      // Fine natural raindrop micro-ripples (~10-16cm diameter, ~6x finer than giant bullseye rings!)
      vec2 evalRainRipples(vec2 xz, float t) {
        vec2 grad = vec2(0.0);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 6.2 : 10.4;
          vec2 p = xz * scale;
          vec2 id = floor(p);
          vec2 f = fract(p) - 0.5;
          vec2 rnd = hash22(id + float(layer) * 23.7);
          float phase = fract(t * (1.15 + rnd.x * 0.65) + rnd.y);
          vec2 c = (rnd - 0.5) * 0.44;
          vec2 d = f - c;
          float r = length(d);
          float ringR = phase * 0.36;
          float rr = (r - ringR) * 8.5;
          float env = exp(-(rr * rr)) * (1.0 - phase) * (1.0 - phase) * smoothstep(0.0, 0.10, phase);
          float wave = cos((r - ringR) * 14.0);
          grad += normalize(d + vec2(0.0001)) * env * wave * 0.068;
        }
        return grad;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float camDist = length(cameraPosition - vWorldPos);

        // --- Stochastic 3-Scale Anti-Tiled Wet Asphalt Sampling (ZERO repeating tile grid!) ---
        const mat2 rot2 = mat2(0.766, -0.643, 0.643, 0.766);
        const mat2 rot3 = mat2(-0.525, 0.851, -0.851, -0.525);
        float tileBreak = valueNoise(xz * 0.085);
        vec2 uvMain = xz * 0.168 + vec2(tileBreak * 0.12, -tileBreak * 0.09);
        vec2 uvFine = (rot2 * xz) * 0.39 + vec2(0.31, 0.17);
        vec2 uvMicro = (rot3 * xz) * 1.18 + vec2(0.47, 0.83);

        vec3 tarMain = texture2D(uTarmacMap, uvMain).rgb;
        vec3 tarFine = texture2D(uTarmacMap, uvFine).rgb;
        vec3 tarTex = mix(tarMain, tarFine, 0.38);

        float roughMain = texture2D(uTarmacRoughMap, uvMain).r;
        float roughFine = texture2D(uTarmacRoughMap, uvFine).r;
        float texRough = mix(roughMain, roughFine, 0.42);

        float tarLuma = tLuma(tarMain);
        float crackMask = 1.0 - smoothstep(0.015, 0.048, tarLuma);
        float macroBreakup = valueNoise(xz * 0.15);
        float grain = clamp(tLuma(tarTex) * 5.8, 0.0, 1.0);

        // --- Organic Puddle Mask Coupled 1:1 to Hydroplane Physics Field ---
        float rawMacro = evalMacroPuddleRaw(xz);
        vec2 pUv1 = xz * 0.036 + vec2(0.13, 0.27);
        vec2 pUv2 = (rot2 * xz) * 0.023 + vec2(0.58, 0.41);
        float pMaskTex = mix(
          texture2D(uPuddleMaskMap, pUv1).r,
          texture2D(uPuddleMaskMap, pUv2).r,
          0.38
        );
        float organicRim = (pMaskTex - 0.5) * 0.24 * uHasPuddleTex + (grain - 0.5) * 0.085;
        float rawField = rawMacro + organicRim;

        float w = clamp(uWetness, 0.15, 1.0);
        float lo = 0.84 - w * 0.58;
        float hi = lo + 0.19;
        float puddle = smoothstep(lo, hi, rawField);
        float dampHalo = smoothstep(lo - 0.24, lo + 0.05, rawField);

        // 12m x 12m viaduct expansion joints + outer drainage culvert grates
        vec2 slabUv = abs(fract((xz + 6.0) / 12.0) - 0.5);
        float seamX = 1.0 - smoothstep(0.486, 0.498, slabUv.x);
        float seamZ = 1.0 - smoothstep(0.486, 0.498, slabUv.y);
        float seamMask = 1.0 - seamX * seamZ;

        float maxCoord = max(abs(xz.x), abs(xz.y));
        float grateBand = smoothstep(66.8, 67.2, maxCoord) * (1.0 - smoothstep(70.5, 71.0, maxCoord));
        float grateSlats = step(0.45, fract(xz.x * 3.5)) * step(0.45, fract(xz.y * 3.5));

        // Tactical worn painted viaduct lane markings
        float rad = length(xz);
        float ringPaint = smoothstep(0.32, 0.06, abs(rad - 26.0)) * step(0.32, fract(atan(xz.y, xz.x) * 6.366));
        float crossLaneX = smoothstep(0.22, 0.04, abs(abs(xz.x) - 4.4)) * step(0.4, fract(xz.y * 0.14)) * smoothstep(62.0, 52.0, abs(xz.y));
        float crossLaneZ = smoothstep(0.22, 0.04, abs(abs(xz.y) - 4.4)) * step(0.4, fract(xz.x * 0.14)) * smoothstep(62.0, 52.0, abs(xz.x));
        float paintWear = smoothstep(0.18, 0.72, grain) * (1.0 - crackMask * 0.75);
        float amberPaint = clamp(ringPaint, 0.0, 1.0) * paintWear * 0.68;
        float whitePaint = clamp(crossLaneX + crossLaneZ, 0.0, 1.0) * paintWear * 0.56;

        // Crisp dark basaltic tarmac albedo (rich obsidian slate — zero muddy brown washout!)
        vec3 baseColor = tarTex * vec3(0.95, 0.98, 1.06) * mix(0.86, 1.24, macroBreakup);
        float drx = xz.x * 0.19;
        float drz = xz.y * 0.19;
        float dryRibHighlight = exp(-(drx * drx)) + exp(-(drz * drz));
        baseColor += vec3(0.018, 0.020, 0.025) * clamp(dryRibHighlight, 0.0, 1.0) * (1.0 - puddle * 0.85);

        baseColor = mix(baseColor, vec3(0.58, 0.34, 0.08), amberPaint);
        baseColor = mix(baseColor, vec3(0.42, 0.45, 0.50), whitePaint);
        baseColor = mix(baseColor, vec3(0.010, 0.012, 0.016), clamp(seamMask * 0.86 + crackMask * 0.52, 0.0, 0.94));
        baseColor = mix(baseColor, mix(vec3(0.03), vec3(0.15, 0.16, 0.19), grateSlats), grateBand * 0.85);

        float oilPatch = smoothstep(0.54, 0.84, valueNoise(xz * 0.29 + vec2(4.7, -2.3)));
        baseColor *= mix(1.0, 0.76, oilPatch * 0.48);
        baseColor *= mix(1.0, 0.46, dampHalo);
        baseColor *= mix(1.0, 0.48, puddle);

        // --- Crisp 3-Scale Wet Micro-Normal Specular Relief -> Glassy Flat Puddle Water ---
        float detailFade = smoothstep(104.0, 8.0, camDist);
        float microFade = smoothstep(26.0, 3.5, camDist);
        vec2 pbrGrad = vec2(0.0);
        if (uHasPbrMaps > 0.5 && detailFade > 0.01) {
          vec3 n1 = texture2D(uTarmacNormalMap, uvMain).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uTarmacNormalMap, uvFine).xyz * 2.0 - 1.0;
          vec2 n2World = vec2(0.766 * n2.x + 0.643 * n2.y, -0.643 * n2.x + 0.766 * n2.y);
          vec2 nXY = n1.xy * 0.86 + n2World * 0.58;
          if (microFade > 0.01) {
            vec3 n3 = texture2D(uTarmacNormalMap, uvMicro).xyz * 2.0 - 1.0;
            vec2 n3World = vec2(-0.525 * n3.x - 0.851 * n3.y, 0.851 * n3.x - 0.525 * n3.y);
            nXY += n3World * 0.46 * microFade;
          }
          pbrGrad = vec2(nXY.x, -nXY.y) * 1.18 * detailFade;
        }
        vec2 microGrad = pbrGrad * (1.0 - puddle * 0.97) * (1.0 - dampHalo * 0.14);

        // Fine distance-faded drizzle micro-ripples (quiet glassy twilight mirrors in Dusk/Heat, lively in Midnight Storm!)
        float rainDistFade = smoothstep(22.0, 3.8, camDist);
        vec2 rainGrad = evalRainRipples(xz, uTime) * uRainRippleStrength * (0.55 + 0.55 * uWetness) * rainDistFade;

        vec2 wakeGrad = vec2(0.0);
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 2.2 && rp.w > 0.001) {
            vec2 dv = xz - rp.xy;
            float dist = length(dv);
            float radW = 0.6 + age * 6.8;
            float dw = (dist - radW) * 1.15;
            float band = exp(-(dw * dw));
            float decay = (1.0 - age / 2.2) * rp.w;
            float osc = cos((dist - radW) * 4.8);
            wakeGrad += normalize(dv + vec2(0.0001)) * band * osc * decay * 0.14;
          }
        }

        vec2 rippleGrad = (rainGrad + wakeGrad) * puddle;
        vec3 N = normalize(vec3(-(microGrad.x + rippleGrad.x), 1.0, -(microGrad.y + rippleGrad.y)));

        // High-contrast roughness separation: dry aggregate stone 0.54-0.84 -> damp ring 0.24 -> mirror puddle 0.035!
        float roughSample = mix(0.74 - grain * 0.14, texRough, uHasPbrMaps);
        float dryRough = clamp(mix(0.54, 0.84, roughSample) - oilPatch * 0.10 + crackMask * 0.12, 0.44, 0.88);
        float roughness = mix(dryRough, 0.24, dampHalo * 0.82);
        roughness = mix(roughness, 0.035, puddle);
        roughness = clamp(roughness + seamMask * 0.22, 0.032, 0.88);

        // --- Sample C++20 3-Bounce Directional GI Lightmap ---
        vec2 deckNorm = clamp((xz - uAsphaltMinMax.x) / max(uAsphaltMinMax.y - uAsphaltMinMax.x, 1.0), 0.004, 0.996);
        vec2 asphaltUv2 = mix(uAsphaltUv2Rect.xy, uAsphaltUv2Rect.zw, deckNorm);
        float giBakedAO = 1.0;
        vec3 giIrrad = sampleGILightmap(asphaltUv2, vec3(0.0, 1.0, 0.0), N, giBakedAO);

        // --- High-Contrast Planar Fresnel Reflections + Subtle Rising Heat-Shimmer Mirage ---
        vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        float heatWave = sin(xz.x * 1.9 + uTime * 4.2 + sin(xz.y * 0.9 - uTime * 2.1))
                       * cos(xz.y * 1.7 - uTime * 3.6);
        vec2 heatDistort = vec2(heatWave * 0.0038, abs(heatWave) * 0.0022)
                         * uHeatShimmer * smoothstep(10.0, 48.0, camDist);

        vec2 distUv = clamp(projUv + rippleGrad * 0.022 + microGrad * 0.016 + heatDistort, vec2(0.002), vec2(0.998));
        float spreadV = mix(0.011, 0.0020, puddle);
        float spreadH = spreadV * 0.42;
        vec3 reflColor = safeColor(texture2D(tReflection, distUv).rgb) * 0.44
          + safeColor(texture2D(tReflection, clamp(distUv + vec2(0.0, spreadV), vec2(0.002), vec2(0.998))).rgb) * 0.19
          + safeColor(texture2D(tReflection, clamp(distUv - vec2(0.0, spreadV), vec2(0.002), vec2(0.998))).rgb) * 0.19
          + safeColor(texture2D(tReflection, clamp(distUv + vec2(spreadH, spreadV * 0.5), vec2(0.002), vec2(0.998))).rgb) * 0.09
          + safeColor(texture2D(tReflection, clamp(distUv - vec2(spreadH, spreadV * 0.5), vec2(0.002), vec2(0.998))).rgb) * 0.09;
        // Rich photographic HDR reflection ceiling (clean golden dusk + crimson taillight trails!)
        reflColor = min(reflColor, vec3(3.6));

        float ndotv = clamp(dot(N, V), 0.001, 1.0);
        float F0 = mix(0.028, 0.056, puddle);
        float fresnel = F0 + (1.0 - F0) * pow(max(1.0 - ndotv, 0.0001), 4.2);
        float dampReflW = dampHalo * fresnel * 0.42;
        float puddleReflW = puddle * (0.20 + 0.80 * fresnel) * 0.90;
        float reflWeight = clamp(max(dampReflW, puddleReflW), 0.0, 0.90);

        // --- Atmosphere-Synced Golden-Dusk Sun / Storm Moon Lighting + Specular River ---
        vec3 sunD = normalize(uSunDir);
        float sunDiff = max(dot(N, sunD), 0.0);
        vec3 Hsun = normalize(sunD + V);
        float ndhSun = max(dot(N, Hsun), 0.0001);
        float sunSpecTight = pow(ndhSun, mix(36.0, 320.0, 1.0 - roughness)) * mix(0.32, 2.2, 1.0 - roughness);
        float sunSpecBroad = pow(ndhSun, mix(12.0, 48.0, 1.0 - roughness)) * mix(0.14, 0.42, dampHalo);

        vec3 directSun = (baseColor * sunDiff * 0.52 + vec3(sunSpecTight * 0.36 + sunSpecBroad * 0.16))
                       * uSunColor * mix(0.45, 1.0, giBakedAO);
        vec3 skyFill = baseColor * uSkyColor * 0.32 * mix(0.45, 1.0, giBakedAO);
        vec3 lightningFill = baseColor * vec3(0.48, 0.62, 0.90) * uLightning * mix(0.38, 1.0, giBakedAO);

        vec3 indirectGI;
        if (uGiEnabled > 0.5) {
          indirectGI = (baseColor * 0.318309886) * giIrrad * (uGiIntensity * 1.15)
                     + baseColor * uSkyColor * 0.12 * giBakedAO;
        } else {
          indirectGI = baseColor * uSkyColor * 0.14;
        }

        vec3 color = directSun + skyFill + lightningFill + indirectGI;

        // Crisp warm specular glints from overhead sodium-vapor fixtures across wet stone & puddles
        float specPow = mix(24.0, 260.0, 1.0 - roughness);
        vec2 lampCell = clamp(floor((xz + vec2(48.0, 48.0)) / 32.0 + 0.5), vec2(0.0), vec2(3.0));
        vec2 nearestLamp = (lampCell - vec2(1.5)) * 32.0;
        vec3 toLamp = vec3(nearestLamp.x, 15.0, nearestLamp.y) - vWorldPos;
        float lampDist = length(toLamp);
        vec3 L = toLamp / max(lampDist, 0.001);
        float lampAtten = 1.0 / (1.0 + 0.0024 * lampDist * lampDist);
        vec3 H = normalize(L + V);
        float lampSpec = pow(max(dot(N, H), 0.0001), specPow) * mix(0.28, 1.95, puddle);
        vec3 sodiumCol = vec3(1.42, 0.78, 0.28);
        float directDiffW = uGiEnabled > 0.5 ? 0.34 : 0.72;
        color += (baseColor * max(dot(N, L), 0.0) * directDiffW + sodiumCol * lampSpec * 0.30) * sodiumCol * lampAtten;

        // Dynamic vehicle headlights, crimson brake pools, nitro flares & explosions
        for (int i = 0; i < ${MAX_CAR_LIGHTS}; i++) {
          vec4 lp = uLightPos[i];
          vec3 lc = uLightCol[i];
          if (lp.w > 0.01 && (lc.r + lc.g + lc.b) > 0.001) {
            vec3 toL = lp.xyz - vWorldPos;
            float d2 = dot(toL, toL) + 0.45;
            float att = 1.0 / (1.0 + d2 / (lp.w * lp.w));
            vec3 lDir = normalize(toL);
            float ndl = max(dot(N, lDir), 0.0);
            vec3 hVec = normalize(lDir + V);
            float sp = pow(max(dot(N, hVec), 0.0001), mix(26.0, 220.0, puddle)) * mix(0.32, 1.75, puddle);
            color += (baseColor * ndl * 0.96 + vec3(sp * 0.56)) * lc * att;
          }
        }

        // Blend high-contrast Fresnel planar reflections over puddles & wet stone
        float aoRefl = mix(0.80, 1.0, giBakedAO);
        color = mix(color, reflColor * mix(0.88, 1.04, puddle) * aoRefl, reflWeight);

        // Crisp sunlit/moonlit raindrop ring sparkles on rainwater pools
        float rippleGlint = clamp(length(rainGrad) * 3.8, 0.0, 1.0) * puddle * (0.28 + 0.72 * uWetness);
        color += mix(uSkyColor, uSunColor * 0.72, 0.5) * rippleGlint * 0.18;

        // Subtle rising warm wet vapor / heat-shimmer mist wisps curling above puddles!
        float mistA = valueNoise(xz * 0.09 + vec2(uTime * 0.22, -uTime * 0.14));
        float mistB = valueNoise(xz * 0.18 - vec2(uTime * 0.16, uTime * 0.20));
        float mistWisp = smoothstep(0.42, 0.86, mistA * 0.62 + mistB * 0.38)
                       * (0.35 + 0.65 * puddle) * smoothstep(6.0, 38.0, camDist) * (0.045 + 0.055 * uHeatShimmer);
        color += mix(uHorizonColor * 0.52, uSunColor * 0.42, mistA) * mistWisp;

        // Atmosphere-synced exponential horizon rain-haze
        float fogFactor = 1.0 - exp(-pow(max(camDist * uFogDensity, 0.0001), 1.52));
        vec3 hazeCol = mix(uFogColor, uHorizonColor * 0.46, smoothstep(26.0, 120.0, camDist) * 0.52)
                     + vec3(0.28, 0.36, 0.54) * uLightning * 0.45;
        color = mix(color, hazeCol, clamp(fogFactor, 0.0, 0.94));

        gl_FragColor = vec4(safeColor(color), 1.0);
      }
    `
  });

  // Subdivided coplanar y = 0 deck mesh (renders crisp blueprint grid during live WIRE sweep!)
  const asphaltGeo = new THREE.PlaneGeometry(188, 188, 28, 28);
  asphaltGeo.rotateX(-Math.PI / 2);
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.position.y = 0.0;
  asphaltMesh.receiveShadow = false;
  asphaltMesh.renderOrder = 0;
  scene.add(asphaltMesh);

  // --- Low-Lying Volumetric Puddle Vapor & Heat-Shimmer Sheets (Drifting 0.4m Above Puddles!) ---
  const mistGeo = new THREE.PlaneGeometry(142, 142, 1, 1);
  mistGeo.rotateX(-Math.PI / 2);
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: uniforms.uTime,
      uWetness: uniforms.uWetness,
      uHeatShimmer: uniforms.uHeatShimmer,
      uMistCol: { value: new THREE.Color(1.05, 0.56, 0.24) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWetness;
      uniform float uHeatShimmer;
      uniform vec3 uMistCol;
      varying vec3 vWPos;

      float mHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 31.3);
        return fract(p.x * p.y);
      }
      float mNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x),
          mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 xz = vWPos.xz;
        float dist = length(cameraPosition - vWPos);
        float edge = smoothstep(70.0, 52.0, max(abs(xz.x), abs(xz.y)));
        float n1 = mNoise(xz * 0.075 + vec2(uTime * 0.28, -uTime * 0.18));
        float n2 = mNoise(xz * 0.165 - vec2(uTime * 0.19, uTime * 0.24));
        float wisp = smoothstep(0.46, 0.84, n1 * 0.65 + n2 * 0.35);
        float camMask = smoothstep(5.5, 18.0, dist) * smoothstep(105.0, 26.0, dist);
        float a = wisp * edge * camMask * (0.042 + 0.048 * uHeatShimmer + 0.025 * uWetness);
        if (a < 0.002) discard;
        gl_FragColor = vec4(uMistCol * a, a);
      }
    `
  });
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.position.y = 0.42;
  mistMesh.renderOrder = 3;
  mistMesh.userData.skipWireframe = true;
  scene.add(mistMesh);

  // --- Pooled Tire Skid Marks & Wreck Scorch Decals ---
  const MAX_SKIDS = 280;
  const skidGeo = new THREE.PlaneGeometry(0.46, 1.55);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDS);
  skidMesh.frustumCulled = false;
  skidMesh.renderOrder = 1;
  skidMesh.userData.skipWireframe = true;
  const _skidDummy = new THREE.Object3D();
  const _skidCol = new THREE.Color();
  _skidDummy.scale.set(0, 0, 0);
  _skidDummy.updateMatrix();
  for (let i = 0; i < MAX_SKIDS; i++) {
    skidMesh.setMatrixAt(i, _skidDummy.matrix);
    skidMesh.setColorAt(i, _skidCol.setHex(0x060608));
  }
  skidMesh.instanceMatrix.needsUpdate = true;
  if (skidMesh.instanceColor) skidMesh.instanceColor.needsUpdate = true;
  scene.add(skidMesh);
  let skidCursor = 0;

  function addSkidMark(x, z, yaw, width = 0.45, length = 1.4, isScorch = false) {
    const idx = skidCursor;
    skidCursor = (skidCursor + 1) % MAX_SKIDS;
    _skidDummy.position.set(x, isScorch ? 0.024 : 0.018, z);
    _skidDummy.rotation.set(0, yaw, 0);
    _skidDummy.scale.set(width / 0.46, 1.0, length / 1.55);
    _skidDummy.updateMatrix();
    skidMesh.setMatrixAt(idx, _skidDummy.matrix);
    if (isScorch) {
      _skidCol.setRGB(0.18, 0.07, 0.02);
    } else {
      _skidCol.setRGB(0.025, 0.025, 0.03);
    }
    skidMesh.setColorAt(idx, _skidCol);
    skidMesh.instanceMatrix.needsUpdate = true;
    if (skidMesh.instanceColor) skidMesh.instanceColor.needsUpdate = true;
  }

  function clearSkids() {
    _skidDummy.scale.set(0, 0, 0);
    _skidDummy.updateMatrix();
    for (let i = 0; i < MAX_SKIDS; i++) {
      skidMesh.setMatrixAt(i, _skidDummy.matrix);
    }
    skidMesh.instanceMatrix.needsUpdate = true;
  }

  function addRipple(x, z, strength = 1.0) {
    const idx = rippleCursor;
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    ripples[idx].set(x, z, uniforms.uTime.value, Math.min(2.2, strength));
  }

  function setDynamicLight(index, x, y, z, radius, r, g, b) {
    if (index < 0 || index >= MAX_CAR_LIGHTS) return;
    lightPositions[index].set(x, y, z, radius);
    lightColors[index].set(r, g, b);
  }

  function clearDynamicLights() {
    for (let i = 0; i < MAX_CAR_LIGHTS; i++) {
      lightPositions[i].set(0, -100, 0, 0.0);
      lightColors[i].set(0, 0, 0);
    }
  }

  function syncAtmosphere(preset) {
    if (!preset) return;
    uniforms.uSunDir.value.copy(preset.sunDir);
    uniforms.uSunColor.value.copy(preset.sunColor);
    uniforms.uHorizonColor.value.copy(preset.horizonColor);
    uniforms.uSkyColor.value.setHex(preset.hemiSkyHex);
    uniforms.uHeatShimmer.value = preset.heatShimmer ?? 0.35;
    // Calm post-rain twilight mirrors in Dusk/Amber Heat; gentle storm micro-ripples in Midnight Storm!
    uniforms.uRainRippleStrength.value = preset.id === 'midnight-storm' ? 0.62 : (preset.id === 'amber-heat' ? 0.08 : 0.16);
    mistMat.uniforms.uMistCol.value.copy(preset.horizonColor).multiplyScalar(0.65);
  }

  let hasShadowBaked = false;

  function renderReflection(mainCamera, extraHideList = []) {
    mainCamera.updateMatrixWorld();

    if (scene.fog) {
      uniforms.uFogColor.value.copy(scene.fog.color);
      uniforms.uFogDensity.value = scene.fog.density;
    }

    _camPos.setFromMatrixPosition(mainCamera.matrixWorld);
    _camUp.setFromMatrixColumn(mainCamera.matrixWorld, 1).normalize();
    _camForward.setFromMatrixColumn(mainCamera.matrixWorld, 2).multiplyScalar(-1).normalize();

    const camY = Math.max(0.08, _camPos.y);
    virtualCamera.position.set(_camPos.x, -camY, _camPos.z);
    virtualCamera.up.set(_camUp.x, -_camUp.y, _camUp.z);
    _lookTarget.set(
      _camPos.x + _camForward.x * 12.0,
      -camY - _camForward.y * 12.0,
      _camPos.z + _camForward.z * 12.0
    );
    virtualCamera.lookAt(_lookTarget);

    virtualCamera.fov = mainCamera.fov;
    virtualCamera.aspect = mainCamera.aspect;
    virtualCamera.near = mainCamera.near;
    virtualCamera.far = mainCamera.far;
    virtualCamera.updateProjectionMatrix();
    virtualCamera.updateMatrixWorld();

    textureMatrix.copy(BIAS_MATRIX);
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    asphaltMesh.visible = false;
    skidMesh.visible = false;
    mistMesh.visible = false;
    const prevVis = [];
    for (let i = 0; i < extraHideList.length; i++) {
      const obj = extraHideList[i];
      if (!obj) {
        prevVis.push(false);
        continue;
      }
      prevVis.push(obj.visible);
      obj.visible = false;
    }

    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    if (hasShadowBaked) {
      renderer.shadowMap.autoUpdate = false;
    } else {
      hasShadowBaked = true;
    }

    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevRT);

    renderer.shadowMap.autoUpdate = prevShadowAuto;

    asphaltMesh.visible = true;
    skidMesh.visible = true;
    mistMesh.visible = true;
    for (let i = 0; i < extraHideList.length; i++) {
      const obj = extraHideList[i];
      if (obj) obj.visible = prevVis[i];
    }
  }

  function resize() {
    const s = getHalfResSize();
    reflectionRT.setSize(s.w, s.h);
  }

  function update(timeSec, wetness, lightning) {
    uniforms.uTime.value = timeSec;
    uniforms.uWetness.value = wetness;
    uniforms.uLightning.value = lightning;
  }

  function dispose() {
    reflectionRT.dispose();
    asphaltGeo.dispose();
    asphaltMat.dispose();
    mistGeo.dispose();
    mistMat.dispose();
    skidGeo.dispose();
    skidMat.dispose();
  }

  return {
    asphaltMesh,
    mistMesh,
    skidMesh,
    uniforms,
    addRipple,
    addSkidMark,
    clearSkids,
    setDynamicLight,
    clearDynamicLights,
    syncAtmosphere,
    renderReflection,
    resize,
    update,
    dispose
  };
}
