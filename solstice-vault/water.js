// SOLSTICE VAULT & CAUSTIC SANCTUM — Calm Architectural Mineral-Water Basin (Half-Res Planar Reflection)
// Physically Accurate Schlick Fresnel (F0 = 0.02), Deep Beer-Lambert Mineral Absorption, Shadow-Masked
// Subtle Floor Shimmer, Crisp Waterline Contact AO & 16 Interactive Expanding Ripples.

import * as THREE from 'three';
import { MAX_RIPPLES } from './temple.js';

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

export function createPlanarWater(renderer, scene, temple, options = {}) {
  const shared = temple.sharedUniforms;
  let qualityTier = options.qualityTier === 'ultra' ? 'ultra' : 'balanced';
  let frameIndex = 0;
  let forceNextRender = true;

  function getHalfResSize() {
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const dprCap = qualityTier === 'ultra' ? (isCoarse ? 1.75 : 2.0) : (isCoarse ? 1.15 : 1.25);
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const scale = qualityTier === 'ultra' ? (isCoarse ? 0.50 : 0.62) : 0.36;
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

  // Pre-allocated scratch vectors (zero per-frame GC allocation)
  const _camPos = new THREE.Vector3();
  const _camForward = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();

  const waterMat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      tReflection: { value: reflectionRT.texture },
      uTextureMatrix: { value: textureMatrix },
      uTime: shared.uTime,
      uSunDir: shared.uSunDir,
      uCausticColor: shared.uCausticColor,
      uCausticIntensity: shared.uCausticIntensity,
      uRipples: shared.uRipples,
      uMood: shared.uMood,
      uRainAmount: shared.uRainAmount,
      uWaterTint: shared.uWaterTint,
      uWaterDeepTint: shared.uWaterDeepTint,
      uSunShadowMap: shared.uSunShadowMap,
      uSunShadowMatrix: shared.uSunShadowMatrix,
      uHasShadowMap: shared.uHasShadowMap,
      uFogColor: { value: scene.fog.color },
      uFogDensity: { value: scene.fog.density }
    },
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
      #include <packing>

      uniform sampler2D tReflection;
      uniform sampler2D uSunShadowMap;
      uniform mat4 uSunShadowMatrix;
      uniform float uHasShadowMap;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uCausticColor;
      uniform float uCausticIntensity;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform float uMood;
      uniform float uRainAmount;
      uniform vec3 uWaterTint;
      uniform vec3 uWaterDeepTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec4 vProjUv;
      varying vec3 vWorldPos;

      float sampleWaterSunShadow(vec3 wp) {
        if (uHasShadowMap < 0.5) {
          return 1.0 - smoothstep(10.0, 14.5, abs(wp.x));
        }
        vec4 sc = uSunShadowMatrix * vec4(wp, 1.0);
        vec3 proj = sc.xyz / max(sc.w, 1e-5);
        if (proj.x <= 0.002 || proj.x >= 0.998 || proj.y <= 0.002 || proj.y >= 0.998 || proj.z <= 0.0 || proj.z >= 1.0) {
          return 1.0 - smoothstep(10.0, 14.5, abs(wp.x));
        }
        float mapDepth = unpackRGBAToDepth(texture2D(uSunShadowMap, proj.xy));
        return smoothstep(proj.z - 0.0042, proj.z - 0.0006, mapDepth);
      }

      float wHash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 wHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float wNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash21(i), wHash21(i + vec2(1.0, 0.0)), f.x),
          mix(wHash21(i + vec2(0.0, 1.0)), wHash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      // Fine soft Voronoi shimmer for sunlit submerged basin floor patches
      float wVoronoiCaustic(vec2 uv, float t) {
        vec2 n = floor(uv);
        vec2 f = fract(uv);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = wHash22(n + g);
            o = 0.5 + 0.38 * sin(t * 1.05 + 6.28318 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) {
              md2 = md1;
              md1 = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        float edge = sqrt(md2) - sqrt(md1);
        return pow(clamp(1.0 - smoothstep(0.0, 0.34, edge), 0.0, 1.0), 1.9);
      }

      // Hash-grid analytical raindrop ring normal perturbation for Storm Rain mood
      vec2 evalRainRipples(vec2 xz, float t) {
        vec2 grad = vec2(0.0);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 1.45 : 2.35;
          vec2 p = xz * scale;
          vec2 id = floor(p);
          vec2 f = fract(p) - 0.5;
          vec2 rnd = wHash22(id + float(layer) * 19.3);
          float phase = fract(t * (0.78 + rnd.x * 0.42) + rnd.y);
          vec2 c = (rnd - 0.5) * 0.45;
          vec2 d = f - c;
          float r = length(d);
          float ringR = phase * 0.48;
          float env = exp(-pow((r - ringR) * 14.0, 2.0)) * (1.0 - phase) * smoothstep(0.0, 0.06, phase);
          float w = cos((r - ringR) * 38.0);
          grad += normalize(d + vec2(0.0001)) * env * w * 0.22;
        }
        return grad;
      }

      // Analytical architectural shoreline SDF (signed distance to piers, walkways, monolith, walls & portals)
      float architecturalShoreSDF(vec2 xz) {
        float d = 100.0;
        vec2 axz = abs(xz);

        // 1. Inner fluted colonnade stepped plinths at x = ±12.5, z = ±10, ±24, ±38, ±52
        float zGrid = clamp(floor((axz.y - 3.0) / 14.0 + 0.5), 0.0, 3.0) * 14.0 + 10.0;
        vec2 pierBox = abs(axz - vec2(12.5, zGrid)) - vec2(1.74, 1.74);
        float dPier = length(max(pierBox, 0.0)) + min(max(pierBox.x, pierBox.y), 0.0);
        d = min(d, dPier);

        // 1b. Stepped inner colonnade walkways at x = ±12.15, |z| in [8.3..53.8]
        vec2 walkBox = abs(axz - vec2(12.15, 31.05)) - vec2(1.88, 22.75);
        float dWalk = length(max(walkBox, 0.0)) + min(max(walkBox.x, walkBox.y), 0.0);
        d = min(d, dWalk);

        // 2. Central split-monolith stepped terrace plinths at x = ±5.25, z = 0
        vec2 monoBox = abs(axz - vec2(5.25, 0.0)) - vec2(2.18, 3.20);
        float dMono = length(max(monoBox, 0.0)) + min(max(monoBox.x, monoBox.y), 0.0);
        d = min(d, dMono);

        // 3. Outer stepped side-aisle walkways & slotted perimeter walls at x = ±21.85..±23.6
        if (axz.y < 64.0) {
          vec2 outWalk = abs(axz - vec2(22.4, 0.0)) - vec2(1.70, 61.0);
          float dOutWalk = length(max(outWalk, 0.0)) + min(max(outWalk.x, outWalk.y), 0.0);
          d = min(d, dOutWalk);
        }

        // 4. North/South triumphal portal abutments at z = ±64, x ∈ [6.2..12.2]
        vec2 portalBox = abs(axz - vec2(9.2, 64.0)) - vec2(3.0, 1.5);
        float dPortal = length(max(portalBox, 0.0)) + min(max(portalBox.x, portalBox.y), 0.0);
        d = min(d, dPortal);

        // 5. Apse columns at x = ±14.5, z = ±76.5
        vec2 obBox = abs(axz - vec2(14.5, 76.5)) - vec2(1.38, 1.38);
        float dOb = length(max(obBox, 0.0)) + min(max(obBox.x, obBox.y), 0.0);
        d = min(d, dOb);

        // 6. Circular sanctuary broken Corinthian ruins, freestanding oracle pedestals & foreground ruins
        float dSanctumRuins = length(axz - vec2(9.55, 7.4)) - 0.92;
        d = min(d, dSanctumRuins);
        float dSanctumStatues = length(vec2(axz.x - 8.35, xz.y - 4.4)) - 0.88;
        d = min(d, dSanctumStatues);
        float dFgRight = length(xz - vec2(9.55, 12.6)) - 0.85;
        float dFgLeft = length(xz - vec2(-9.60, 21.8)) - 0.80;
        d = min(d, min(dFgRight, dFgLeft));

        // 7. Hero Celestial Armillary Stepped Meridian Island Dais at (0, -16.0), R = 3.56m
        float dArmillaryDais = length(xz - vec2(0.0, -16.0)) - 3.56;
        d = min(d, dArmillaryDais);

        return d;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float t = uTime;

        // 1. Living multi-octave organic capillary wind-ripples (living shallow sanctuary water, never rigid chrome!)
        float calmAmp = mix(0.0245, 0.042, uRainAmount);
        vec2 grad = vec2(0.0);
        grad.x += cos(xz.x * 0.64 + xz.y * 0.34 + t * 0.78) * 0.44
                + cos(xz.x * 1.58 - xz.y * 1.22 - t * 1.18) * 0.34
                + cos(xz.x * 3.45 + xz.y * 2.45 + t * 1.78) * 0.22;
        grad.y += sin(xz.y * 0.70 - xz.x * 0.42 + t * 0.72) * 0.44
                + sin(xz.y * 1.72 + xz.x * 1.12 - t * 1.10) * 0.34
                + sin(xz.y * 3.60 - xz.x * 2.20 + t * 1.66) * 0.22;
        grad *= calmAmp;

        // Triple-octave scrolling capillary micro-ripple distortion across the flooded stone floor
        float n0 = wNoise2(xz * 1.75 + vec2(t * 0.26, -t * 0.19));
        float nx = wNoise2((xz + vec2(0.06, 0.0)) * 1.75 + vec2(t * 0.26, -t * 0.19));
        float nz = wNoise2((xz + vec2(0.0, 0.06)) * 1.75 + vec2(t * 0.26, -t * 0.19));
        float m0 = wNoise2(xz * 4.85 + vec2(-t * 0.38, t * 0.30));
        float mx = wNoise2((xz + vec2(0.04, 0.0)) * 4.85 + vec2(-t * 0.38, t * 0.30));
        float mz = wNoise2((xz + vec2(0.0, 0.04)) * 4.85 + vec2(-t * 0.38, t * 0.30));
        grad += vec2(n0 - nx, n0 - nz) * mix(0.088, 0.140, uRainAmount);
        grad += vec2(m0 - mx, m0 - mz) * mix(0.048, 0.082, uRainAmount);

        // 2. Interactive expanding concentric ripple impulses (pointer clicks + drone downwash!)
        float rippleFoam = 0.0;
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          if (rp.w > 0.001) {
            float age = t - rp.z;
            if (age > 0.0 && age < 6.2) {
              vec2 diff = xz - rp.xy;
              float dist = length(diff);
              float speed = 6.8;
              float radius = age * speed;
              float bandWidth = 1.05 + age * 0.38;
              float env = exp(-pow((dist - radius) / bandWidth, 2.0)) * exp(-age * 0.58) * smoothstep(0.0, 0.07, age) * rp.w;
              float phase = (dist - radius) * 4.8;
              float dWave = cos(phase) * env;
              grad += normalize(diff + vec2(0.0001)) * dWave * 0.20;
              rippleFoam += max(0.0, sin(phase)) * env * 0.30;
            }
          }
        }

        // 3. Storm raindrop micro-rings
        if (uRainAmount > 0.05) {
          grad += evalRainRipples(xz, t) * uRainAmount;
        }

        // 4. Analytical shoreline distance & delicate capillary meniscus hugging piers & walkways
        float shoreDist = architecturalShoreSDF(xz);
        float shoreWave = sin(shoreDist * 11.2 - t * 1.85) * exp(-max(shoreDist, 0.0) * 2.5) * 0.026;
        grad += vec2(shoreWave, shoreWave * 0.72);

        vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float ndv = max(dot(N, V), 0.0);
        float camDist = length(cameraPosition - vWorldPos);

        // 5. Distance- & slope-softened 5-tap anisotropic planar mirror reflection
        vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        float distortScale = mix(0.056, 0.088, uRainAmount);
        vec2 reflUv = clamp(projUv + N.xz * distortScale, vec2(0.004), vec2(0.996));
        float blurR = clamp(0.0008 + smoothstep(10.0, 56.0, camDist) * 0.0036 + length(grad) * 0.022, 0.0008, 0.0052);
        vec2 bx = vec2(blurR * 0.65, 0.0);
        vec2 by = vec2(0.0, blurR * 1.48);
        vec3 reflCol = texture2D(tReflection, reflUv).rgb * 0.36
                     + texture2D(tReflection, clamp(reflUv + bx, vec2(0.003), vec2(0.997))).rgb * 0.14
                     + texture2D(tReflection, clamp(reflUv - bx, vec2(0.003), vec2(0.997))).rgb * 0.14
                     + texture2D(tReflection, clamp(reflUv + by, vec2(0.003), vec2(0.997))).rgb * 0.18
                     + texture2D(tReflection, clamp(reflUv - by, vec2(0.003), vec2(0.997))).rgb * 0.18;
        reflCol = clamp(max(reflCol, vec3(0.0)), vec3(0.0), vec3(18.0));
        vec3 calmRefl = reflCol / (1.0 + reflCol * 0.22);

        // 6. Deep Beer-Lambert architectural mineral-water refraction + steep-angle-only floor caustics
        vec3 refrDir = refract(-V, N, 0.75);
        float basinDepth = mix(1.42, 0.84, 1.0 - smoothstep(6.0, 12.0, length(xz)));
        vec2 floorXZ = xz + refrDir.xz * (basinDepth / max(-refrDir.y, 0.28));

        vec2 tile = fract(floorXZ / 4.0);
        float grout = smoothstep(0.0, 0.018, tile.x) * smoothstep(1.0, 0.982, tile.x)
                    * smoothstep(0.0, 0.018, tile.y) * smoothstep(1.0, 0.982, tile.y);
        float floorNoise = wNoise2(floorXZ * 0.45);
        vec3 floorBase = mix(uWaterDeepTint, uWaterTint * 1.38, floorNoise * 0.55 + 0.25) * mix(0.66, 1.0, grout);

        // Floor caustics strictly attenuated by steep viewing angle + Beer-Lambert depth + Midnight restraint
        // (ZERO artificial cyan webs painted flat onto grazing Midnight or Golden mirror water!)
        float steepViewMask = smoothstep(0.24, 0.66, ndv);
        float moodCausticMul = mix(1.0, 0.32, clamp(uMood - 1.0, 0.0, 1.0));
        float sunFloorVis = sampleWaterSunShadow(vec3(floorXZ.x, 0.14, floorXZ.y));
        vec3 floorCaustics = vec3(0.0);
        if (sunFloorVis > 0.02 && uCausticIntensity > 0.001 && steepViewMask > 0.01) {
          vec2 fWarp = vec2(
            sin(floorXZ.y * 0.54 + t * 0.68) * 0.30 + cos(floorXZ.x * 0.38 - t * 0.50) * 0.20,
            cos(floorXZ.x * 0.56 - t * 0.64) * 0.30 + sin(floorXZ.y * 0.40 + t * 0.54) * 0.20
          );
          vec2 cA = (floorXZ + fWarp) * 0.84 + vec2(t * 0.10, -t * 0.08);
          vec2 cB = ((floorXZ - fWarp * 0.60) * 1.26) * mat2(0.82, -0.57, 0.57, 0.82) + vec2(-t * 0.09, t * 0.11);
          float cR = wVoronoiCaustic(cA + vec2(0.007, 0.0), t) * 0.56 + wVoronoiCaustic(cB + vec2(0.005, 0.0), t * 1.15) * 0.44;
          float cG = wVoronoiCaustic(cA, t) * 0.56 + wVoronoiCaustic(cB, t * 1.15) * 0.44;
          float cB2 = wVoronoiCaustic(cA - vec2(0.007, 0.0), t) * 0.56 + wVoronoiCaustic(cB - vec2(0.005, 0.0), t * 1.15) * 0.44;
          floorCaustics = pow(max(vec3(cR, cG, cB2), vec3(0.0)), vec3(1.18))
            * uCausticColor * uCausticIntensity * sunFloorVis * steepViewMask * moodCausticMul * 0.82;
        }

        float surfSunVis = sampleWaterSunShadow(vec3(xz.x, 0.12, xz.y));
        float opticalDist = min(basinDepth / max(abs(V.y), 0.28), 3.8);
        vec3 absorption = exp(-opticalDist * vec3(1.06, 0.56, 0.48));
        vec3 mineralScatter = mix(uWaterDeepTint * 1.25, uWaterTint * 1.45, 0.24 + 0.76 * surfSunVis);
        vec3 refrCol = mix(mineralScatter, (floorBase + floorCaustics) * absorption, 0.72);

        // 7. Physically grounded Schlick Fresnel
        float F0 = 0.032;
        float fresnel = F0 + (1.0 - F0) * pow(1.0 - ndv, 4.2);
        float reflWeight = clamp(fresnel * 0.86, 0.09, 0.80);
        calmRefl *= mix(0.84, 0.98, fresnel);
        vec3 waterCol = mix(refrCol, calmRefl, reflWeight);

        // 8. Restrained shadow-masked GGX sun shimmer across capillary ripple facets
        if (surfSunVis > 0.02) {
          vec3 H = normalize(L + V);
          float ndh = max(dot(N, H), 0.0);
          float ndl = max(dot(N, L), 0.0);
          float alpha = mix(0.062, 0.105, uRainAmount);
          float a2 = alpha * alpha;
          float denom = (ndh * ndh * (a2 - 1.0) + 1.0);
          float D = a2 / max(3.14159265 * denom * denom, 0.0001);
          vec3 specCol = uCausticColor * D * ndl * surfSunVis * 0.056 * clamp(0.45 + rippleFoam * 1.1, 0.45, 1.55);
          waterCol += min(specCol, vec3(0.45));
        }

        // 9. Crisp architectural shoreline contact shadow + subtle ripple crest sheen
        float shoreAO = mix(0.50, 1.0, smoothstep(0.0, 0.72, max(shoreDist, 0.0)));
        waterCol *= shoreAO;

        float foamAlpha = clamp(rippleFoam * 0.24, 0.0, 0.32);
        vec3 foamTint = mix(vec3(0.48, 0.52, 0.48), uCausticColor * 0.58 + vec3(0.12), 0.35);
        foamTint *= mix(1.0, 0.48, clamp(uMood - 1.0, 0.0, 1.0));
        waterCol = mix(waterCol, foamTint, foamAlpha * 0.24);

        // 10. Exponential atmospheric horizon fog matching scene.fog seamlessly
        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
        waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(waterCol, 1.0);
      }
    `
  });

  // Expansive coplanar mirror plane at y = 0 stretching cleanly to horizon
  const waterGeo = new THREE.PlaneGeometry(520, 520, 1, 1);
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.0;
  waterMesh.receiveShadow = false;
  waterMesh.userData.skipWireframe = true;
  scene.add(waterMesh);

  // Interactive ripple ring buffer (up to 16 simultaneous active expanding rings)
  let rippleCursor = 0;
  let lastAutoRainTime = 0;
  let hasShadowBaked = false;

  function addRipple(x, z, strength = 1.0) {
    const slot = shared.uRipples.value[rippleCursor];
    slot.set(x, z, shared.uTime.value, THREE.MathUtils.clamp(strength, 0.1, 1.8));
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
  }

  function resize() {
    const sz = getHalfResSize();
    reflectionRT.setSize(sz.w, sz.h);
    forceNextRender = true;
  }

  function setQuality(tier) {
    qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    resize();
  }

  function renderReflection(mainCamera, extraHideList = []) {
    mainCamera.updateMatrixWorld();

    // Sync scene fog values live when mood switches
    waterMat.uniforms.uFogColor.value.copy(scene.fog.color);
    waterMat.uniforms.uFogDensity.value = scene.fog.density;

    // Periodic ambient storm raindrop impulses on the mirror nave during Storm Rain mood
    if (shared.uRainAmount.value > 0.5 && shared.uTime.value - lastAutoRainTime > 0.42) {
      lastAutoRainTime = shared.uTime.value;
      const rx = (Math.random() - 0.5) * 34;
      const rz = (Math.random() - 0.5) * 86;
      addRipple(rx, rz, 0.45 + Math.random() * 0.35);
    }

    // Balanced 60 FPS cadence: render planar reflection every 3rd frame at 0.36x resolution (every frame in Ultra)
    const cadence = qualityTier === 'ultra' ? 1 : 3;
    const shouldRender = forceNextRender || (frameIndex % cadence === 0);
    frameIndex++;
    if (!shouldRender) {
      return;
    }
    forceNextRender = false;

    // Mirror mainCamera cleanly across horizontal plane y = 0 (preserves right-handedness det = +1!)
    _camPos.setFromMatrixPosition(mainCamera.matrixWorld);
    _camUp.setFromMatrixColumn(mainCamera.matrixWorld, 1).normalize();
    _camForward.setFromMatrixColumn(mainCamera.matrixWorld, 2).multiplyScalar(-1).normalize();

    const camY = Math.max(0.06, _camPos.y);
    virtualCamera.position.set(_camPos.x, -camY, _camPos.z);
    virtualCamera.up.set(_camUp.x, -_camUp.y, _camUp.z);
    _lookTarget.set(
      _camPos.x + _camForward.x * 10.0,
      -camY - _camForward.y * 10.0,
      _camPos.z + _camForward.z * 10.0
    );
    virtualCamera.lookAt(_lookTarget);

    virtualCamera.fov = mainCamera.fov;
    virtualCamera.aspect = mainCamera.aspect;
    virtualCamera.near = mainCamera.near;
    virtualCamera.far = mainCamera.far;
    virtualCamera.updateProjectionMatrix();
    virtualCamera.updateMatrixWorld();

    // textureMatrix = BIAS_MATRIX * P_refl * V_refl
    textureMatrix.copy(BIAS_MATRIX);
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Hide water itself, submerged basin floor, dust motes, and any extra objects during reflection pass
    waterMesh.visible = false;
    temple.floorMesh.visible = false;
    temple.dustMotes.visible = false;
    const prevVis = [];
    for (let i = 0; i < extraHideList.length; i++) {
      prevVis.push(extraHideList[i].visible);
      extraHideList[i].visible = false;
    }

    shared.uClipReflection.value = 1.0;

    // Reuse main pass's 2048^2 shadow map without re-rendering shadows a second time
    // (bake once on the very first frame so even frame-0 reflection has crisp shadows!)
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    if (hasShadowBaked) {
      renderer.shadowMap.autoUpdate = false;
    } else {
      hasShadowBaked = true;
    }

    const prevRT = renderer.getRenderTarget();
    const prevGiWidth = temple.giUniforms ? temple.giUniforms.uGiRenderWidth.value : 0;
    if (temple.giUniforms) {
      temple.giUniforms.uGiRenderWidth.value = reflectionRT.width;
    }
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevRT);
    if (temple.giUniforms) {
      temple.giUniforms.uGiRenderWidth.value = prevGiWidth;
    }

    renderer.shadowMap.autoUpdate = prevShadowAuto;
    shared.uClipReflection.value = 0.0;

    waterMesh.visible = true;
    temple.floorMesh.visible = true;
    temple.dustMotes.visible = true;
    for (let i = 0; i < extraHideList.length; i++) {
      extraHideList[i].visible = prevVis[i];
    }
  }

  return {
    waterMesh,
    waterMat,
    reflectionRT,
    addRipple,
    renderReflection,
    setQuality,
    resize,
    dispose() {
      reflectionRT.dispose();
      waterGeo.dispose();
      waterMat.dispose();
    }
  };
}
