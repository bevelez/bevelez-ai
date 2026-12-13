// BLACK ASPHALT: WRECKAGE — WESTLINE-Grade Wet Weathered Arena Asphalt & Hydroplane Puddle Field
// High-res `.webp` PBR maps (`underground_wet_asphalt.webp` + `-n.webp` + `-r.webp` + `underground_puddle_mask.webp`),
// deterministic macro puddle physics parity (`getPuddleFactor` <-> GLSL), organic stone-feathered puddle shorelines,
// physical Schlick Fresnel half-res planar reflections softly catching sodium floodlights & muscle cars,
// live C++20 3-Bounce Directional GI Lightmap, hash-grid raindrop ripples, tire wake rings & skid/scorch decals.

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
 * Creates the coplanar y = 0 WESTLINE-grade dark weathered arena asphalt deck with high-res WebP PBR
 * maps (`underground_wet_asphalt` + `-n` + `-r` + `underground_puddle_mask`), live C++20 3-bounce
 * directional GI lightmap, half-res planar Fresnel reflections, dynamic car lights, wake ripples & decals.
 */
export function createFloodedAsphalt(renderer, scene, giRuntime = null, asphaltUv2Rect = null, v2Assets = null) {
  function getHalfResSize() {
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const dpr = Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5);
    const scale = isCoarse ? 0.42 : 0.5;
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
    uRipples: { value: ripples },
    uLightPos: { value: lightPositions },
    uLightCol: { value: lightColors },
    uFogColor: { value: new THREE.Color(0x070b13) },
    uFogDensity: { value: 0.0080 },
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

        float crossRib =
          exp(-pow(xz.x * 0.17, 2.0)) * 0.14 +
          exp(-pow(xz.y * 0.17, 2.0)) * 0.14;
        float rad = length(xz);
        float drainageRing = exp(-pow((rad - 34.0) * 0.055, 2.0)) * 0.16;
        float culvertRim = smoothstep(56.0, 72.0, rad) * 0.18;

        return n + drainageRing + culvertRim - crossRib;
      }

      // Hash-grid delicate concentric raindrop ring normals inside standing puddles
      vec2 evalRainRipples(vec2 xz, float t) {
        vec2 grad = vec2(0.0);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 1.18 : 1.92;
          vec2 p = xz * scale;
          vec2 id = floor(p);
          vec2 f = fract(p) - 0.5;
          vec2 rnd = hash22(id + float(layer) * 23.7);
          float phase = fract(t * (0.95 + rnd.x * 0.55) + rnd.y);
          vec2 c = (rnd - 0.5) * 0.42;
          vec2 d = f - c;
          float r = length(d);
          float ringR = phase * 0.45;
          float env = exp(-pow((r - ringR) * 16.0, 2.0)) * (1.0 - phase) * smoothstep(0.0, 0.06, phase);
          float wave = cos((r - ringR) * 42.0);
          grad += normalize(d + vec2(0.0001)) * env * wave * 0.18;
        }
        return grad;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float camDist = length(cameraPosition - vWorldPos);

        // --- High-Res WebP PBR Wet Asphalt Sampling (Dual Rotated World Scales, Zero Visible Tiling!) ---
        const mat2 rot2 = mat2(0.766, -0.643, 0.643, 0.766);
        vec2 uvMain = xz * 0.172;
        vec2 uvFine = (rot2 * xz) * 0.385 + vec2(0.31, 0.17);

        vec3 tarMain = texture2D(uTarmacMap, uvMain).rgb;
        vec3 tarFine = texture2D(uTarmacMap, uvFine).rgb;
        vec3 tarTex = mix(tarMain, tarFine, 0.36);

        float roughMain = texture2D(uTarmacRoughMap, uvMain).r;
        float roughFine = texture2D(uTarmacRoughMap, uvFine).r;
        float texRough = mix(roughMain, roughFine, 0.40);

        float tarLuma = tLuma(tarMain);
        float crackMask = 1.0 - smoothstep(0.015, 0.048, tarLuma);
        float macroBreakup = valueNoise(xz * 0.17);
        float grain = clamp(tLuma(tarTex) * 5.8, 0.0, 1.0);

        // --- WESTLINE-Style Organic Puddle Mask Coupled to Hydroplane Physics Field ---
        float rawMacro = evalMacroPuddleRaw(xz);
        vec2 pUv1 = xz * 0.036 + vec2(0.13, 0.27);
        vec2 pUv2 = (rot2 * xz) * 0.023 + vec2(0.58, 0.41);
        float pMaskTex = mix(
          texture2D(uPuddleMaskMap, pUv1).r,
          texture2D(uPuddleMaskMap, pUv2).r,
          0.38
        );
        // Organic texture & stone-aggregate rim feathering around the exact physics puddle basins!
        float organicRim = (pMaskTex - 0.5) * 0.24 * uHasPuddleTex + (grain - 0.5) * 0.085;
        float rawField = rawMacro + organicRim;

        float w = clamp(uWetness, 0.15, 1.0);
        float lo = 0.84 - w * 0.58;
        float hi = lo + 0.19;
        float puddle = smoothstep(lo, hi, rawField);
        float dampHalo = smoothstep(lo - 0.22, lo + 0.05, rawField);

        // 12m x 12m viaduct expansion joints + outer steel drainage culvert grates
        vec2 slabUv = abs(fract((xz + 6.0) / 12.0) - 0.5);
        float seamX = 1.0 - smoothstep(0.486, 0.498, slabUv.x);
        float seamZ = 1.0 - smoothstep(0.486, 0.498, slabUv.y);
        float seamMask = 1.0 - seamX * seamZ;

        float maxCoord = max(abs(xz.x), abs(xz.y));
        float grateBand = smoothstep(66.8, 67.2, maxCoord) * (1.0 - smoothstep(70.5, 71.0, maxCoord));
        float grateSlats = step(0.45, fract(xz.x * 3.5)) * step(0.45, fract(xz.y * 3.5));

        // Tactical worn painted viaduct lane markings (aggregate grit chips through paint realistically!)
        float rad = length(xz);
        float ringPaint = smoothstep(0.32, 0.06, abs(rad - 26.0)) * step(0.32, fract(atan(xz.y, xz.x) * 6.366));
        float crossLaneX = smoothstep(0.22, 0.04, abs(abs(xz.x) - 4.4)) * step(0.4, fract(xz.y * 0.14)) * smoothstep(62.0, 52.0, abs(xz.y));
        float crossLaneZ = smoothstep(0.22, 0.04, abs(abs(xz.y) - 4.4)) * step(0.4, fract(xz.x * 0.14)) * smoothstep(62.0, 52.0, abs(xz.x));
        float paintWear = smoothstep(0.18, 0.72, grain) * (1.0 - crackMask * 0.75);
        float amberPaint = clamp(ringPaint, 0.0, 1.0) * paintWear * 0.62;
        float whitePaint = clamp(crossLaneX + crossLaneZ, 0.0, 1.0) * paintWear * 0.50;

        // Grounded dark weathered tarmac albedo showcasing high-res underground_wet_asphalt.webp grit!
        vec3 baseColor = tarTex * mix(0.88, 1.24, macroBreakup);
        float dryRibHighlight = exp(-pow(xz.x * 0.19, 2.0)) + exp(-pow(xz.y * 0.19, 2.0));
        baseColor += vec3(0.016, 0.018, 0.021) * clamp(dryRibHighlight, 0.0, 1.0) * (1.0 - puddle * 0.85);

        baseColor = mix(baseColor, vec3(0.52, 0.31, 0.08), amberPaint);
        baseColor = mix(baseColor, vec3(0.38, 0.41, 0.45), whitePaint);
        baseColor = mix(baseColor, vec3(0.012, 0.014, 0.017), clamp(seamMask * 0.85 + crackMask * 0.48, 0.0, 0.92));
        baseColor = mix(baseColor, mix(vec3(0.03), vec3(0.13, 0.14, 0.16), grateSlats), grateBand * 0.85);

        // Weathered damp-stone porous darkening around puddles & subtle oil-patina variation
        float oilPatch = smoothstep(0.54, 0.84, valueNoise(xz * 0.29 + vec2(4.7, -2.3)));
        baseColor *= mix(1.0, 0.78, oilPatch * 0.45);
        baseColor *= mix(1.0, 0.52, dampHalo);
        baseColor *= mix(1.0, 0.56, puddle);

        // --- Real WebP Tangent-Space Normal Map (underground_wet_asphalt-n.webp) -> Flat Puddle Water ---
        float detailFade = smoothstep(96.0, 10.0, camDist);
        vec2 pbrGrad = vec2(0.0);
        if (uHasPbrMaps > 0.5 && detailFade > 0.01) {
          vec3 n1 = texture2D(uTarmacNormalMap, uvMain).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uTarmacNormalMap, uvFine).xyz * 2.0 - 1.0;
          // Rotate fine normal back from rot2 frame into world XZ
          vec2 n2World = vec2(0.766 * n2.x + 0.643 * n2.y, -0.643 * n2.x + 0.766 * n2.y);
          vec2 nXY = n1.xy * 0.78 + n2World * 0.48;
          pbrGrad = vec2(nXY.x, -nXY.y) * 0.95 * detailFade;
        }
        // Smoothly flatten coarse tarmac grit inside standing puddles (leaving damp ring gritty!)
        vec2 microGrad = pbrGrad * (1.0 - puddle * 0.95) * (1.0 - dampHalo * 0.16);

        float rainDistFade = smoothstep(92.0, 12.0, camDist);
        vec2 rainGrad = evalRainRipples(xz, uTime) * (0.40 + 0.75 * uWetness) * rainDistFade;

        vec2 wakeGrad = vec2(0.0);
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 2.2 && rp.w > 0.001) {
            vec2 dv = xz - rp.xy;
            float dist = length(dv);
            float radW = 0.6 + age * 6.8;
            float band = exp(-pow((dist - radW) * 1.15, 2.0));
            float decay = (1.0 - age / 2.2) * rp.w;
            float osc = cos((dist - radW) * 7.5);
            wakeGrad += normalize(dv + vec2(0.0001)) * band * osc * decay * 0.32;
          }
        }

        vec2 rippleGrad = (rainGrad + wakeGrad) * puddle;
        vec3 N = normalize(vec3(-(microGrad.x + rippleGrad.x), 1.0, -(microGrad.y + rippleGrad.y)));

        // WESTLINE Spatially-Varying Roughness:
        // Dry gritty stone stays 0.66-0.90; damp porous ring 0.36; standing rainwater pools 0.055!
        float roughSample = mix(0.78 - grain * 0.12, texRough, uHasPbrMaps);
        float dryRough = clamp(mix(0.66, 0.90, roughSample) - oilPatch * 0.08 + crackMask * 0.10, 0.56, 0.92);
        float roughness = mix(dryRough, 0.36, dampHalo * 0.80);
        roughness = mix(roughness, 0.055, puddle);
        roughness = clamp(roughness + seamMask * 0.20, 0.05, 0.92);

        // --- Sample True C++20 3-Bounce Directional GI Lightmap for the Viaduct Deck ---
        vec2 deckNorm = clamp((xz - uAsphaltMinMax.x) / max(uAsphaltMinMax.y - uAsphaltMinMax.x, 1.0), 0.004, 0.996);
        vec2 asphaltUv2 = mix(uAsphaltUv2Rect.xy, uAsphaltUv2Rect.zw, deckNorm);
        float giBakedAO = 1.0;
        vec3 giIrrad = sampleGILightmap(asphaltUv2, vec3(0.0, 1.0, 0.0), N, giBakedAO);

        // --- Softly Filtered Half-Res Planar Fresnel Reflections (Strictly Confined to Puddles & Damp Grazing!) ---
        vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        vec2 distUv = clamp(projUv + rippleGrad * 0.026 + microGrad * 0.020, vec2(0.002), vec2(0.998));
        float spreadV = mix(0.018, 0.0038, puddle);
        float spreadH = spreadV * 0.45;
        vec3 reflColor = texture2D(tReflection, distUv).rgb * 0.40
          + texture2D(tReflection, clamp(distUv + vec2(0.0, spreadV), vec2(0.002), vec2(0.998))).rgb * 0.20
          + texture2D(tReflection, clamp(distUv - vec2(0.0, spreadV), vec2(0.002), vec2(0.998))).rgb * 0.20
          + texture2D(tReflection, clamp(distUv + vec2(spreadH, spreadV * 0.5), vec2(0.002), vec2(0.998))).rgb * 0.10
          + texture2D(tReflection, clamp(distUv - vec2(spreadH, spreadV * 0.5), vec2(0.002), vec2(0.998))).rgb * 0.10;
        // Restrained HDR cap so puddle reflections look deep, dark & photographic (never blowing out bloom!)
        reflColor = min(reflColor, vec3(1.85));

        float ndotv = max(dot(N, V), 0.001);
        float F0 = mix(0.024, 0.048, puddle);
        float fresnel = F0 + (1.0 - F0) * pow(1.0 - ndotv, 4.4);
        // Dry matte stone gets ~0 reflection; damp ring gets subtle grazing sheen; standing puddles reflect via true Fresnel!
        float dampReflW = dampHalo * fresnel * 0.24;
        float puddleReflW = puddle * (0.14 + 0.86 * fresnel) * 0.84;
        float reflWeight = clamp(max(dampReflW, puddleReflW), 0.0, 0.84);

        // --- Hybrid Lighting: Moonlight + C++ 3-Bounce GI Lightmap + Overhead Sodium Specular + Dynamic Car Lights ---
        vec3 moonDir = normalize(vec3(-0.35, 0.82, -0.45));
        float moonDiff = max(dot(N, moonDir), 0.0);
        vec3 directMoon = baseColor * vec3(0.22, 0.30, 0.46) * moonDiff * mix(0.35, 1.0, giBakedAO);
        vec3 lightningFill = baseColor * vec3(0.45, 0.58, 0.82) * uLightning * mix(0.35, 1.0, giBakedAO);

        vec3 indirectGI;
        if (uGiEnabled > 0.5) {
          indirectGI = (baseColor * 0.318309886) * giIrrad * (uGiIntensity * 1.40)
                     + baseColor * vec3(0.048, 0.070, 0.112) * giBakedAO;
        } else {
          indirectGI = baseColor * vec3(0.04, 0.055, 0.082);
        }

        vec3 color = directMoon + lightningFill + indirectGI;

        // Soft warm specular glints from overhead sodium-vapor fixtures across wet stone & puddles
        float specPow = mix(14.0, 190.0, 1.0 - roughness);
        vec2 lampCell = clamp(floor((xz + vec2(48.0, 48.0)) / 32.0 + 0.5), vec2(0.0), vec2(3.0));
        vec2 nearestLamp = (lampCell - vec2(1.5)) * 32.0;
        vec3 toLamp = vec3(nearestLamp.x, 15.0, nearestLamp.y) - vWorldPos;
        float lampDist = length(toLamp);
        vec3 L = toLamp / max(lampDist, 0.001);
        float lampAtten = 1.0 / (1.0 + 0.0026 * lampDist * lampDist);
        vec3 H = normalize(L + V);
        float lampSpec = pow(max(dot(N, H), 0.0), specPow) * mix(0.22, 1.65, puddle);
        vec3 sodiumCol = vec3(1.36, 0.74, 0.26);
        float directDiffW = uGiEnabled > 0.5 ? 0.36 : 0.72;
        color += (baseColor * max(dot(N, L), 0.0) * directDiffW + sodiumCol * lampSpec * 0.26) * sodiumCol * lampAtten;

        // Dynamic vehicle headlights, crimson brake pools, nitro flares & explosion fire
        for (int i = 0; i < ${MAX_CAR_LIGHTS}; i++) {
          vec4 lp = uLightPos[i];
          vec3 lc = uLightCol[i];
          if (lp.w > 0.01 && (lc.r + lc.g + lc.b) > 0.001) {
            vec3 toL = lp.xyz - vWorldPos;
            float d2 = dot(toL, toL) + 0.48;
            float att = 1.0 / (1.0 + d2 / (lp.w * lp.w));
            vec3 lDir = normalize(toL);
            float ndl = max(dot(N, lDir), 0.0);
            vec3 hVec = normalize(lDir + V);
            float sp = pow(max(dot(N, hVec), 0.0), mix(18.0, 180.0, puddle)) * mix(0.22, 1.45, puddle);
            color += (baseColor * ndl * 0.92 + vec3(sp * 0.48)) * lc * att;
          }
        }

        // Blend soft Fresnel planar reflections strictly over standing puddles & damp grazing stone
        float aoRefl = mix(0.76, 1.0, giBakedAO);
        color = mix(color, reflColor * mix(0.84, 0.98, puddle) * aoRefl, reflWeight);

        // Subtle crisp raindrop ring highlights on rainwater pools
        float rippleGlint = clamp(length(rainGrad) * 3.5, 0.0, 1.0) * puddle * (0.25 + 0.75 * uWetness);
        color += vec3(0.42, 0.52, 0.68) * rippleGlint * 0.14;

        // Exponential distance rain-fog with distant urban sodium haze
        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 1.55));
        vec3 hazeCol = uFogColor + vec3(0.055, 0.030, 0.012) * smoothstep(25.0, 130.0, camDist) + vec3(0.26, 0.34, 0.50) * uLightning * 0.5;
        color = mix(color, hazeCol, clamp(fogFactor, 0.0, 0.96));

        gl_FragColor = vec4(color, 1.0);
      }
    `
  });

  // Coplanar y = 0 deck mesh covering entire viaduct plus exterior apron
  const asphaltGeo = new THREE.PlaneGeometry(188, 188, 1, 1);
  asphaltGeo.rotateX(-Math.PI / 2);
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.position.y = 0.0;
  asphaltMesh.receiveShadow = false;
  asphaltMesh.renderOrder = 0;
  scene.add(asphaltMesh);

  // --- Pooled Tire Skid Marks & Wreck Scorch Decals (1 InstancedMesh draw call) ---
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
    skidGeo.dispose();
    skidMat.dispose();
  }

  return {
    asphaltMesh,
    skidMesh,
    uniforms,
    addRipple,
    addSkidMark,
    clearSkids,
    setDynamicLight,
    clearDynamicLights,
    renderReflection,
    resize,
    update,
    dispose
  };
}
