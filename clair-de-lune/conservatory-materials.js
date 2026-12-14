// CLAIR DE LUNE — Cassette No. 01
// Nano Banana Walnut/Plaster PBR + GLSL Sobel Micro-Normals + Live C++ Multi-Bounce
// Directional Lightmap & 3D L1 SH Probe Integration + Nocturnal Moonlit Sky Dome +
// Mullion-Sliced Volumetric Moonlight Shafts & Antique Music-Desk Candle Sconces

import * as THREE from 'three';
import {
  loadGIBake,
  GLSL_SAMPLE_GI_LIGHTMAP,
  GLSL_SAMPLE_SH_PROBES
} from '../tools/gi-baker/gi_loader.js';
import {
  buildConservatoryGeometryData,
  CONSERVATORY_CONFIG
} from './conservatory.js';

const TEX_BASE = './assets/clair-de-lune/tex/';
const GI_BASE  = './assets/clair-de-lune';

// ============================================================================
// 1. SYNCHRONOUS PROCEDURAL FALLBACK TEXTURES (Swapped seamlessly on JPG load)
// ============================================================================
function createFallbackWalnutTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3c291d';
  ctx.fillRect(0, 0, 256, 256);

  const plankW = 32;
  const plankH = 128;
  for (let row = -2; row < 10; row++) {
    for (let col = -2; col < 10; col++) {
      const shade = 44 + ((row * 17 + col * 29) & 31);
      ctx.save();
      ctx.translate(col * 36, row * 36);
      ctx.rotate(((row + col) & 1) ? Math.PI * 0.25 : -Math.PI * 0.25);
      ctx.fillStyle = `rgb(${shade + 22}, ${Math.floor(shade * 0.72 + 8)}, ${Math.floor(shade * 0.48 + 4)})`;
      ctx.fillRect(0, 0, plankW - 2, plankH - 2);
      ctx.strokeStyle = 'rgba(18, 11, 7, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, 0, plankW - 1, plankH - 1);
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackPlasterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4cbb9';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 8 + (i % 26);
    const v = 185 + ((i * 19) % 42);
    ctx.fillStyle = `rgba(${v}, ${v - 6}, ${v - 18}, 0.14)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackGITextures() {
  const irrData = new Uint16Array([0, 0, 0, 0x3c00]);
  const irrTex = new THREE.DataTexture(irrData, 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  irrTex.flipY = false;
  irrTex.needsUpdate = true;

  const dirData = new Uint8Array([128, 255, 128, 255]);
  const dirTex = new THREE.DataTexture(dirData, 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  dirTex.flipY = false;
  dirTex.needsUpdate = true;

  const make1x3D = () => {
    const d = new Uint16Array([0, 0, 0, 0x3c00]);
    const t = new THREE.Data3DTexture(d, 1, 1, 1);
    t.format = THREE.RGBAFormat;
    t.type = THREE.HalfFloatType;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };

  return {
    irrTex,
    dirTex,
    sh0: make1x3D(),
    shX: make1x3D(),
    shY: make1x3D(),
    shZ: make1x3D()
  };
}

// ============================================================================
// 2. SHARED GLSL HELPERS (Sobel Micro-Normals + Procedural Plaster Weathering)
// ============================================================================
const GLSL_SOBEL_AND_WEATHER = /* glsl */ `
float cdlGiHash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float cdlGiNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(cdlGiHash31(i + vec3(0,0,0)), cdlGiHash31(i + vec3(1,0,0)), f.x),
      mix(cdlGiHash31(i + vec3(0,1,0)), cdlGiHash31(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(cdlGiHash31(i + vec3(0,0,1)), cdlGiHash31(i + vec3(1,0,1)), f.x),
      mix(cdlGiHash31(i + vec3(0,1,1)), cdlGiHash31(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float cdlGiFbm3(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    v += a * cdlGiNoise3(p);
    p = p * 2.05 + vec3(13.7, 29.1, 7.3);
    a *= 0.48;
  }
  return v;
}

mat3 cdlGiCotangentFrame(vec3 N, vec3 p, vec2 uv) {
  vec3 dp1 = dFdx(p);
  vec3 dp2 = dFdy(p);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-8);
  return mat3(T * invmax, B * invmax, N);
}

vec3 cdlGiSobelTangentNormal(sampler2D tex, vec2 uv, float strength) {
  float eps = 1.0 / 512.0;
  float lL = dot(texture2D(tex, uv + vec2(-eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lR = dot(texture2D(tex, uv + vec2( eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lD = dot(texture2D(tex, uv + vec2(0.0, -eps)).rgb, vec3(0.299, 0.587, 0.114));
  float lU = dot(texture2D(tex, uv + vec2(0.0,  eps)).rgb, vec3(0.299, 0.587, 0.114));
  vec2 grad = vec2(lL - lR, lD - lU) * strength;
  return normalize(vec3(grad.x, grad.y, 1.0));
}
`;

// ============================================================================
// 3. LIVE C++ DIRECTIONAL LIGHTMAP + SOBEL MICRO-NORMAL MATERIAL ENHANCER
// ============================================================================
function enhanceConservatoryLightmapMaterial(mat, giUniforms, opts = {}) {
  const sobelStrength   = opts.sobelStrength ?? 1.65;
  const crackStrength   = opts.crackStrength ?? 0.0;
  const dampStrength    = opts.dampStrength ?? 0.0;
  const waxSheen        = opts.waxSheen ?? 0.0;
  const giBoost         = opts.giBoost ?? 1.18;
  const aoSpecStrength  = opts.aoSpecStrength ?? 0.72;
  const keyTag          = opts.cacheKey ?? 'cdl-cons-lm';

  mat.customProgramCacheKey = () => `${keyTag}-v1`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGiIrradiance  = giUniforms.uGiIrradiance;
    shader.uniforms.uGiDirection   = giUniforms.uGiDirection;
    shader.uniforms.uGiIntensity   = giUniforms.uGiIntensity;
    shader.uniforms.uHasGI         = giUniforms.uHasGI;
    shader.uniforms.uSobelStrength = { value: sobelStrength };
    shader.uniforms.uCrackStrength = { value: crackStrength };
    shader.uniforms.uDampStrength  = { value: dampStrength };
    shader.uniforms.uWaxSheen      = { value: waxSheen };
    shader.uniforms.uGiBoost       = { value: giBoost };
    shader.uniforms.uAoSpecStr     = { value: aoSpecStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 uv2;
        varying vec2 vGiUv2;
        varying vec3 vGiWorldPos;
        varying vec3 vGiWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vGiUv2 = uv2;
        vGiWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGiWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGiIntensity;
        uniform float uHasGI;
        uniform float uSobelStrength;
        uniform float uCrackStrength;
        uniform float uDampStrength;
        uniform float uWaxSheen;
        uniform float uGiBoost;
        uniform float uAoSpecStr;
        varying vec2 vGiUv2;
        varying vec3 vGiWorldPos;
        varying vec3 vGiWorldNormal;
        ${GLSL_SAMPLE_GI_LIGHTMAP}
        ${GLSL_SOBEL_AND_WEATHER}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float cdlMacroVar = cdlGiFbm3(vGiWorldPos * 0.42);
        float cdlFineVar  = cdlGiFbm3(vGiWorldPos * 2.1 + vec3(3.1, 7.4, 1.8));
        diffuseColor.rgb *= mix(0.84, 1.14, cdlMacroVar);

        // Authentic subtle aged plaster mineral patination & micro-weathering (no synthetic bands!)
        float cdlCrackMask = 0.0;
        if (uCrackStrength > 0.01) {
          // Delicate flaking plaster pockets & recessed mortar micro-pitting modulated by Nano Banana texture
          float patchDecay = smoothstep(0.60, 0.86, cdlFineVar) * smoothstep(0.42, 0.78, cdlMacroVar);
          cdlCrackMask = patchDecay * 0.24 * uCrackStrength;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.78, 0.80), cdlCrackMask);
        }
        if (uDampStrength > 0.01) {
          float dampStreak = cdlGiFbm3(vec3(vGiWorldPos.x * 1.1, vGiWorldPos.y * 0.28, vGiWorldPos.z * 1.1));
          float edgeBand = smoothstep(0.95, -0.35, vGiWorldPos.y) + smoothstep(3.25, 4.75, vGiWorldPos.y);
          float damp = smoothstep(0.46, 0.84, dampStreak) * clamp(edgeBand, 0.0, 1.0) * 0.36 * uDampStrength;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.68, 0.74, 0.82), damp);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        #ifdef USE_MAP
          float cdlTexLum = dot(texture2D(map, vMapUv).rgb, vec3(0.299, 0.587, 0.114));
          if (uWaxSheen > 0.01) {
            // Aged herringbone walnut: polished satin wax sheen on plank faces, matte dark seams!
            float wearZone = smoothstep(7.8, 1.2, length(vGiWorldPos.xz - vec2(0.0, -1.2)));
            float seamMatte = smoothstep(0.18, 0.38, cdlTexLum);
            roughnessFactor = clamp(mix(0.66, 0.27, seamMatte) - wearZone * 0.08 * uWaxSheen + (1.0 - cdlMacroVar) * 0.12, 0.18, 0.82);
          } else {
            // Weathered limestone plaster / pilaster / wainscot subtle micro-roughness breakup
            roughnessFactor = clamp(roughnessFactor + (0.5 - cdlTexLum) * 0.18 + cdlCrackMask * 0.25, 0.24, 0.96);
          }
        #endif`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef USE_MAP
          if (uSobelStrength > 0.01) {
            vec3 cdlTanN = cdlGiSobelTangentNormal(map, vMapUv, uSobelStrength);
            mat3 cdlTbn = cdlGiCotangentFrame(normal, -vViewPosition, vMapUv);
            normal = normalize(cdlTbn * cdlTanN);
          }
        #endif`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 giGeomN = normalize(gl_FrontFacing ? vGiWorldNormal : -vGiWorldNormal);
          // Transform bumped view-space normal cleanly back to world space (viewMatrix upper 3x3 is orthonormal)
          vec3 giBumpWorldN = normalize(vec3(
            dot(viewMatrix[0].xyz, normal),
            dot(viewMatrix[1].xyz, normal),
            dot(viewMatrix[2].xyz, normal)
          ));
          float giBakedAO = 1.0;
          vec3 giIrrad = sampleGILightmap(vGiUv2, giGeomN, giBumpWorldN, giBakedAO);
          float giActive = uGiIntensity * uHasGI;

          // Physical Lambertian 3-bounce indirect diffuse = (albedo / PI) * linear HDR GI irradiance
          vec3 giBounceDiff = (diffuseColor.rgb * (1.0 - metalnessFactor) / 3.14159265) * giIrrad * giActive * uGiBoost;

          // Keep minimal nocturnal floor when GI is OFF (G toggle!) so 3-Bounce C++ Moonlight GI leap is dramatic!
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * mix(0.18, mix(0.26, 0.85, giBakedAO), giActive) + giBounceDiff;

          // Modulate glossy/wax indirect specular by baked contact AO & local GI luminance so recessed moldings stay deep!
          float giLumLift = clamp(dot(giIrrad, vec3(0.2126, 0.7152, 0.0722)) * 1.65, 0.12, 1.35);
          reflectedLight.indirectSpecular *= mix(0.16, mix(1.0 - uAoSpecStr, 1.0, giBakedAO) * mix(0.48, 1.0, giLumLift), giActive);
        }`
      );
  };
  mat.needsUpdate = true;
}

// ============================================================================
// 4. LIVE C++ 3D L1 SH PROBE ENHANCER (Hero Piano Materials & Architectural Trim)
// ============================================================================
export function enhanceMaterialWithSHProbes(mat, giUniforms, opts = {}) {
  const diffuseScale   = opts.diffuseScale ?? 1.25;
  const specScale      = opts.specScale ?? 0.55;
  const clearcoatScale = opts.clearcoatScale ?? 0.0;
  const cacheTag       = opts.cacheKey ?? 'cdl-sh-gi';

  const hasOwnCompile  = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile    = hasOwnCompile ? mat.onBeforeCompile : null;
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey   = hasOwnCacheKey ? mat.customProgramCacheKey : null;

  mat.customProgramCacheKey = function () {
    const base = typeof prevCacheKey === 'function' ? prevCacheKey.call(this) : 'std';
    return `${base}|${cacheTag}-v1`;
  };

  mat.onBeforeCompile = function (shader, renderer) {
    if (typeof prevCompile === 'function') {
      prevCompile.call(this, shader, renderer);
    }

    shader.uniforms.uGiSh0         = giUniforms.uGiSh0;
    shader.uniforms.uGiShX         = giUniforms.uGiShX;
    shader.uniforms.uGiShY         = giUniforms.uGiShY;
    shader.uniforms.uGiShZ         = giUniforms.uGiShZ;
    shader.uniforms.uGiProbeMin    = giUniforms.uGiProbeMin;
    shader.uniforms.uGiProbeMax    = giUniforms.uGiProbeMax;
    shader.uniforms.uGiIntensity   = giUniforms.uGiIntensity;
    shader.uniforms.uHasGI         = giUniforms.uHasGI;
    shader.uniforms.uShDiffScale   = { value: diffuseScale };
    shader.uniforms.uShSpecScale   = { value: specScale };
    shader.uniforms.uShCoatScale   = { value: clearcoatScale };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vShGiWorldPos;
        varying vec3 vShGiWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vShGiWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vShGiWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGiIntensity;
        uniform float uHasGI;
        uniform float uShDiffScale;
        uniform float uShSpecScale;
        uniform float uShCoatScale;
        varying vec3 vShGiWorldPos;
        varying vec3 vShGiWorldNormal;
        ${GLSL_SAMPLE_SH_PROBES}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 shWorldN = normalize(vec3(
            dot(viewMatrix[0].xyz, normal),
            dot(viewMatrix[1].xyz, normal),
            dot(viewMatrix[2].xyz, normal)
          ));
          vec3 shIrrad = sampleGISHProbes(vShGiWorldPos, shWorldN);
          float shActive = uGiIntensity * uHasGI;

          // Physical 3-bounce indirect diffuse from 16x10x16 C++ L1 SH probe volume
          vec3 shDiff = (diffuseColor.rgb * (1.0 - metalnessFactor) / 3.14159265) * shIrrad * shActive * uShDiffScale;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * mix(0.28, 0.72, shActive) + shDiff;

          // Directional SH reflection bounce onto hammered-brass harp, spruce clearcoat & piano lacquer!
          vec3 shV = normalize(cameraPosition - vShGiWorldPos);
          vec3 shR = reflect(-shV, shWorldN);
          vec3 shSpecIrrad = sampleGISHProbes(vShGiWorldPos, shR);
          vec3 shF0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
          float shSmooth = clamp(1.0 - roughnessFactor * 0.72, 0.15, 1.0);
          float shFres = pow(1.0 - clamp(dot(shWorldN, shV), 0.0, 1.0), 4.4);
          vec3 shCoatBounce = (shSpecIrrad / 3.14159265) * (0.04 + 0.96 * shFres) * uShCoatScale;
          reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * mix(0.28, 0.88, shActive)
            + (shF0 * (shSpecIrrad / 3.14159265) * shSmooth * uShSpecScale + shCoatBounce) * shActive;
        }`
      );
  };
  mat.needsUpdate = true;
}

// ============================================================================
// 5. NOCTURNAL MOONLIT SKY DOME & PARISIAN GARDEN SILHOUETTE (Visible Through Arches)
// ============================================================================
function createNocturnalSkyDome(sharedTimeUniform, resonanceUniform) {
  const geo = new THREE.SphereGeometry(92, 44, 28);
  const mDir = CONSERVATORY_CONFIG.moonDir;

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uMoonDir:   { value: new THREE.Vector3(mDir[0], mDir[1], mDir[2]).normalize() },
      uTime:      sharedTimeUniform,
      uResonance: resonanceUniform
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoonDir;
      uniform float uTime;
      uniform float uResonance;
      varying vec3 vDir;

      float skyHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x),
          mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float skyFbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * skyNoise(p);
          p = p * 2.03 + vec2(11.3, 6.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 M = normalize(uMoonDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Poetic Debussy Clair de Lune indigo-silver nocturnal sky gradient
        vec3 zenith  = vec3(0.018, 0.036, 0.115);
        vec3 midSky  = vec3(0.055, 0.102, 0.245);
        vec3 horizon = vec3(0.145, 0.225, 0.425);
        vec3 ground  = vec3(0.012, 0.018, 0.038);

        vec3 sky = mix(horizon, midSky, smoothstep(-0.04, 0.30, h));
        sky = mix(sky, zenith, smoothstep(0.18, 0.82, h));
        if (d.y < -0.04) {
          sky = mix(horizon * 0.55, ground, smoothstep(-0.04, -0.35, d.y));
        }

        // Silver lunar atmospheric halo & luminous full moon disc framed behind the back-left arches
        vec3 visualMoonDir = normalize(vec3(-0.34, 0.20, -0.92));
        float mCos = max(dot(d, M), 0.0);
        float vCos = max(dot(d, visualMoonDir), 0.0);
        float lunarVeil = pow(mCos, 2.8) * 0.48 + pow(vCos, 4.0) * 0.42;
        float lunarHalo = pow(vCos, 28.0) * 1.15;
        float moonDisc  = smoothstep(0.9970, 0.9986, vCos) * 2.25;
        sky += vec3(0.28, 0.44, 0.78) * lunarVeil
             + vec3(0.68, 0.82, 1.08) * lunarHalo
             + vec3(1.25, 1.32, 1.48) * moonDisc;

        // Gossamer silver-rimmed nocturnal clouds drifting past the moonlit conservatory arches
        if (d.y > -0.05) {
          vec2 cuv = d.xz / (max(d.y, -0.02) + 0.24) * 0.68 + vec2(uTime * 0.0038, -uTime * 0.0018);
          float c1 = skyFbm(cuv * 1.45);
          float c2 = skyFbm(cuv * 3.1 + vec2(4.2, -uTime * 0.002));
          float cloudMask = smoothstep(0.42, 0.76, c1 * 0.68 + c2 * 0.32)
                          * smoothstep(-0.04, 0.14, d.y)
                          * smoothstep(0.92, 0.30, d.y);
          vec3 cloudDark = vec3(0.032, 0.055, 0.125);
          vec3 cloudSilver = mix(vec3(0.22, 0.34, 0.58), vec3(0.76, 0.88, 1.12), pow(max(mCos, vCos), 2.2));
          vec3 cloudCol = mix(cloudDark, cloudSilver, smoothstep(0.32, 0.72, c2 + max(mCos, vCos) * 0.45));
          sky = mix(sky, cloudCol, cloudMask * 0.74);
        }

        // Delicate pinprick nocturnal stars in clear upper sky
        if (d.y > 0.06) {
          vec2 starGrid = floor(vec2(atan(d.z, d.x) * 75.0, d.y * 120.0));
          float st = skyHash(starGrid);
          if (st > 0.9942) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + st * 900.0);
            sky += vec3(0.75, 0.86, 1.0) * smoothstep(0.9942, 0.9995, st) * twinkle * 0.90 * smoothstep(0.06, 0.28, d.y);
          }
        }

        // Distant misty silhouetted Parisian conservatory garden cypresses softly rising along the lower panes
        float az = atan(d.z, d.x);
        float cypress = -0.015
          + 0.095 * pow(max(0.0, sin(az * 11.0 + 0.9)), 2.6)
          + 0.065 * pow(max(0.0, sin(az * 19.0 - 1.3)), 3.2)
          + 0.032 * skyNoise(vec2(az * 16.0, 2.1));
        if (d.y < cypress) {
          float edge = smoothstep(cypress, cypress - 0.018, d.y);
          vec3 silCol = mix(vec3(0.014, 0.024, 0.052), vec3(0.065, 0.105, 0.195), pow(max(mCos, vCos), 2.5) * 0.65);
          // Soft nocturnal garden mist pooling around the tree trunks
          float mist = smoothstep(-0.08, 0.05, d.y) * 0.35;
          silCol = mix(silCol, vec3(0.11, 0.16, 0.29), mist);
          sky = mix(sky, silCol, edge * 0.88);
        }

        // Gentle breath synced with piano harmonic resonance
        sky *= (0.96 + uResonance * 0.08);
        gl_FragColor = vec4(sky, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'conservatory_nocturnal_sky';
  mesh.frustumCulled = false;
  return mesh;
}

// ============================================================================
// 6. MULLION-SLICED VOLUMETRIC MOONLIGHT SHAFTS (Aligned With Arched Windows!)
// ============================================================================
export function createConservatoryMoonShafts(sharedTimeUniform, resonanceUniform) {
  const group = new THREE.Group();
  group.name = 'conservatory_moon_shafts';

  const mDir = CONSERVATORY_CONFIG.moonDir;
  // Light propagation direction = from moon into conservatory = -moonDir
  const rayDir = new THREE.Vector3(-mDir[0], -mDir[1], -mDir[2]).normalize();
  const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), rayDir);

  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime:      sharedTimeUniform,
      uResonance: resonanceUniform,
      uColorMoon: { value: new THREE.Color(0x9dc2f6) },
      uColorMist: { value: new THREE.Color(0xdbe8ff) },
      uGiMix:     { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uResonance;
      uniform vec3 uColorMoon;
      uniform vec3 uColorMist;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float wispNoise(vec2 p) {
        return 0.50
          + 0.24 * sin(p.x * 2.3 + p.y * 0.9)
          + 0.16 * sin(p.x * 5.1 - p.y * 1.7)
          + 0.10 * cos(p.x * 9.4 + p.y * 2.8);
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vWorldNormal);

        // Velvety cylindrical edge attenuation (no harsh geometric cone boundaries!)
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float edgeFade = pow(ndv, 2.25);
        // Smooth entry near arched window muntins & soft dissipation before reaching piano/floor
        float axialFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
        float floorFade = smoothstep(-1.45, 0.25, vWorldPos.y);
        float camFade   = smoothstep(1.8, 4.8, length(cameraPosition - vWorldPos));

        // Soft 3D bounding-box feather around the grand piano body so shafts NEVER hard-clip against
        // ebony keys, fallboard, or keybed lacquer from any camera preset!
        vec3 pCenter = vec3(0.0, 0.05, -2.15);
        vec3 pHalf   = vec3(4.75, 0.65, 3.65);
        vec3 pDelta  = max(abs(vWorldPos - pCenter) - pHalf, vec3(0.0));
        float pianoDist = length(pDelta);
        float pianoSoftFade = smoothstep(0.05, 1.25, pianoDist);

        // Distinct French casement mullion & fanlight spoke slicing across the moonlight beam!
        float angleCoord = vUv.x * 6.2831853;
        float mullionSlice = 0.52
          + 0.32 * smoothstep(-0.15, 0.55, cos(angleCoord * 3.0 + 0.35))
          + 0.16 * smoothstep(-0.20, 0.65, cos(angleCoord * 6.0 - 0.75));
        float wisps = 0.72 + 0.28 * wispNoise(vec2(vUv.x * 9.0 + uTime * 0.032, vUv.y * 2.8 - uTime * 0.055));

        vec3 col = mix(uColorMoon, uColorMist, smoothstep(0.20, 0.90, vUv.y) * 0.38);

        // Delicate luminous silver-indigo moonlight beams (strictly zero haze washout & zero piano clip!)
        float alpha = edgeFade * axialFade * floorFade * camFade * pianoSoftFade * mullionSlice * wisps * (0.092 + uResonance * 0.028);
        if (alpha < 0.001) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  // 5 clean non-stacking mullion-sliced shafts streaming directly from the 5 arched conservatory windows
  const shaftSpecs = [
    // Back Window 1 (-4.55) -> slices diagonally above bass soundboard & left parquet
    { origin: new THREE.Vector3(-4.55, 2.45, -7.22), topR: 0.72, botR: 1.42, len: 9.8 },
    // Back Window 2 (-1.05) -> Hero beam descending from central arch above the harp & music desk
    { origin: new THREE.Vector3(-1.05, 2.52, -7.22), topR: 0.76, botR: 1.50, len: 10.0 },
    // Back Window 3 (+2.45) -> illuminates right conservatory space & herringbone parquet
    { origin: new THREE.Vector3( 2.45, 2.45, -7.22), topR: 0.72, botR: 1.42, len: 9.8 },
    // Left Window 1 (-4.15) -> side-raking beam above bass rim
    { origin: new THREE.Vector3(-7.38, 2.42, -4.15), topR: 0.64, botR: 1.32, len: 9.4 },
    // Left Window 2 (-0.35) -> atmospheric side shaft over left parquet floor
    { origin: new THREE.Vector3(-7.38, 2.35, -0.35), topR: 0.60, botR: 1.24, len: 8.8 }
  ];

  shaftSpecs.forEach((s) => {
    const geo = new THREE.CylinderGeometry(s.topR, s.botR, s.len, 28, 1, true);
    const mesh = new THREE.Mesh(geo, shaftMat);
    mesh.position.copy(s.origin).addScaledVector(rayDir, s.len * 0.5);
    mesh.quaternion.copy(shaftQuat);
    mesh.renderOrder = 2;
    group.add(mesh);
  });

  return { group, material: shaftMat };
}

// ============================================================================
// 7. ANTIQUE BRASS MUSIC-DESK CANDLE SCONCES, SHEET MUSIC & CORNER CANDELABRA
// ============================================================================
function createConservatoryCandleProps(brassMat, lacquerMat, sharedTimeUniform) {
  const propGroup = new THREE.Group();
  propGroup.name = 'conservatory_candle_props';

  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xe9dec8,
    roughness: 0.68,
    metalness: 0.02
  });

  // Subtle HDR warm amber candle flame material (triggers delicate AgX bloom above 1.05!)
  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedTimeUniform
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float sway = sin(uTime * 6.5 + pos.y * 12.0 + modelMatrix[3].x * 4.0) * 0.008 * uv.y;
        pos.x += sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        p.x *= 1.35;
        float teardrop = length(vec2(p.x, (p.y + 0.15) * (p.y > -0.15 ? 0.85 : 1.35)));
        float outer = smoothstep(0.92, 0.12, teardrop);
        float core  = smoothstep(0.45, 0.0, length(p - vec2(0.0, -0.18)));
        vec3 col = mix(vec3(1.55, 0.58, 0.10), vec3(2.35, 1.65, 0.72), core);
        float alpha = clamp(outer * 0.92, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const addCandle = (parent, x, y, z, taperH = 0.22) => {
    // Brass drip bobeche cup
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.028, 0.032, 12), brassMat);
    cup.position.set(x, y - taperH - 0.015, z);
    parent.add(cup);

    // Beeswax taper
    const taper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, taperH, 10), waxMat);
    taper.position.set(x, y - taperH * 0.5, z);
    taper.castShadow = true;
    parent.add(taper);

    // Crossed flame planes so it reads naturally from all 3 camera presets
    const fGeo = new THREE.PlaneGeometry(0.075, 0.125);
    for (let r = 0; r < 2; r++) {
      const f = new THREE.Mesh(fGeo, flameMat);
      f.position.set(x, y + 0.055, z);
      f.rotation.y = r * Math.PI * 0.5 + 0.35;
      parent.add(f);
    }
  };

  // A. Carved Grand Piano Music Desk resting above the fallboard + open parchment Debussy score
  const deskLedge = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.045, 0.14), lacquerMat);
  deskLedge.position.set(0, 0.59, -0.78);
  deskLedge.castShadow = true;
  deskLedge.receiveShadow = true;
  propGroup.add(deskLedge);

  const deskBack = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.52, 0.028), lacquerMat);
  deskBack.position.set(0, 0.84, -0.86);
  deskBack.rotation.x = -0.22;
  deskBack.castShadow = true;
  deskBack.receiveShadow = true;
  propGroup.add(deskBack);

  // Subtle parchment open musical score on the music desk (with delicate drawn staves!)
  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 512;
  scoreCanvas.height = 256;
  const sctx = scoreCanvas.getContext('2d');
  sctx.fillStyle = '#ddd2bc';
  sctx.fillRect(0, 0, 512, 256);
  // Center spine shadow
  const grad = sctx.createLinearGradient(236, 0, 276, 0);
  grad.addColorStop(0, 'rgba(30,22,14,0)');
  grad.addColorStop(0.5, 'rgba(30,22,14,0.34)');
  grad.addColorStop(1, 'rgba(30,22,14,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(236, 0, 40, 256);
  // Delicate musical staves & Debussy-inspired notation dots
  sctx.strokeStyle = 'rgba(42, 34, 26, 0.45)';
  sctx.fillStyle = 'rgba(38, 30, 22, 0.65)';
  sctx.lineWidth = 1;
  for (let page = 0; page < 2; page++) {
    const ox = page === 0 ? 28 : 284;
    for (let st = 0; st < 5; st++) {
      const oy = 38 + st * 42;
      for (let ln = 0; ln < 5; ln++) {
        sctx.beginPath();
        sctx.moveTo(ox, oy + ln * 4);
        sctx.lineTo(ox + 196, oy + ln * 4);
        sctx.stroke();
      }
      for (let n = 0; n < 11; n++) {
        const nx = ox + 14 + n * 16 + ((st * 7 + n * 3) % 5);
        const ny = oy + ((st * 13 + n * 11) % 16);
        sctx.beginPath();
        sctx.ellipse(nx, ny, 3.2, 2.2, -0.35, 0, Math.PI * 2);
        sctx.fill();
      }
    }
  }
  const scoreTex = new THREE.CanvasTexture(scoreCanvas);
  scoreTex.colorSpace = THREE.SRGBColorSpace;
  const scoreMat = new THREE.MeshStandardMaterial({
    map: scoreTex,
    roughness: 0.88,
    metalness: 0.0,
    emissive: new THREE.Color(0x3a2410),
    emissiveIntensity: 0.18
  });
  const scoreMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.46), scoreMat);
  scoreMesh.position.set(0, 0.84, -0.838);
  scoreMesh.rotation.x = -0.22;
  propGroup.add(scoreMesh);

  // Twin Antique Brass Music-Desk Candle Sconces flanking the score (exact GI candle coordinates!)
  for (const [cx, cy, cz] of CONSERVATORY_CONFIG.musicDeskCandles) {
    const side = Math.sign(cx);
    // Brass stem resting on fallboard cheek corner
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.036, 0.14, 10), brassMat);
    stem.position.set(cx, 0.62, cz);
    propGroup.add(stem);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.025), brassMat);
    arm.position.set(cx - side * 0.05, 0.67, cz);
    propGroup.add(arm);
    addCandle(propGroup, cx, cy, cz, 0.21);
  }

  // B. Tall Antique Brass Floor Candelabra in Back-Right Conservatory Corner (exact GI coordinates!)
  const [ccx, ccy, ccz] = CONSERVATORY_CONFIG.cornerCandelabra;
  const floorY = CONSERVATORY_CONFIG.floorY;
  const standH = (ccy - 0.16) - floorY;

  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.12, 16), brassMat);
  baseDisc.position.set(ccx, floorY + 0.06, ccz);
  baseDisc.castShadow = true;
  baseDisc.receiveShadow = true;
  propGroup.add(baseDisc);

  const standShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, standH, 12), brassMat);
  standShaft.position.set(ccx, floorY + standH * 0.5 + 0.08, ccz);
  standShaft.castShadow = true;
  propGroup.add(standShaft);

  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), brassMat);
  crossBar.rotation.z = Math.PI * 0.5;
  crossBar.rotation.y = -0.24;
  crossBar.position.set(ccx, ccy - 0.15, ccz);
  propGroup.add(crossBar);

  addCandle(propGroup, ccx, ccy + 0.12, ccz, 0.24);
  addCandle(propGroup, ccx - 0.20, ccy + 0.06, ccz + 0.05, 0.20);
  addCandle(propGroup, ccx + 0.20, ccy + 0.06, ccz - 0.05, 0.20);

  return { group: propGroup, scoreMat, waxMat, flameMat };
}

// ============================================================================
// 8. FULL CONSERVATORY ASSEMBLER + ASYNC TEXTURE & C++ GI LOADER
// ============================================================================
export function buildConservatoryEnvironment(renderer, sharedUniforms, pianoMaterials, options = {}) {
  const skipLegacyTextures = Boolean(options.skipLegacyTextures);
  const skipLegacyShafts = Boolean(options.skipLegacyShafts);
  const rootGroup = new THREE.Group();
  rootGroup.name = 'moonlit_conservatory_root';

  const fallbackGI = createFallbackGITextures();
  const cfg = CONSERVATORY_CONFIG;

  // Shared C++ GI Uniforms bound across BOTH Conservatory Lightmapped meshes AND Piano SH Probe meshes!
  const giUniforms = {
    uGiIrradiance: { value: fallbackGI.irrTex },
    uGiDirection:  { value: fallbackGI.dirTex },
    uGiSh0:        { value: fallbackGI.sh0 },
    uGiShX:        { value: fallbackGI.shX },
    uGiShY:        { value: fallbackGI.shY },
    uGiShZ:        { value: fallbackGI.shZ },
    uGiProbeMin:   { value: new THREE.Vector3(...cfg.probeMin) },
    uGiProbeMax:   { value: new THREE.Vector3(...cfg.probeMax) },
    uGiIntensity:  { value: 1.0 },
    uHasGI:        { value: 0.0 }
  };

  // Immediate synchronous fallback textures -> asynchronously upgraded to Nano Banana JPEGs!
  const walnutTex  = createFallbackWalnutTexture();
  const plasterTex = createFallbackPlasterTexture();

  // Architectural PBR Materials (all sharing live C++ GI + Sobel Micro-Normals!)
  const parquetMat = new THREE.MeshStandardMaterial({
    map: walnutTex,
    color: new THREE.Color(0xcab69f),
    roughness: 0.42,
    metalness: 0.04
  });
  enhanceConservatoryLightmapMaterial(parquetMat, giUniforms, {
    cacheKey: 'cdl-cons-parquet',
    sobelStrength: 2.35,
    waxSheen: 1.0,
    giBoost: 1.72,
    aoSpecStrength: 0.78
  });

  const plasterMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: new THREE.Color(0xbdb9b2),
    roughness: 0.88,
    metalness: 0.01
  });
  enhanceConservatoryLightmapMaterial(plasterMat, giUniforms, {
    cacheKey: 'cdl-cons-plaster',
    sobelStrength: 2.15,
    crackStrength: 0.85,
    dampStrength: 0.75,
    giBoost: 1.70,
    aoSpecStrength: 0.72
  });

  const pilasterMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: new THREE.Color(0xb4b1ac),
    roughness: 0.82,
    metalness: 0.02
  });
  enhanceConservatoryLightmapMaterial(pilasterMat, giUniforms, {
    cacheKey: 'cdl-cons-pilaster',
    sobelStrength: 2.05,
    crackStrength: 0.55,
    dampStrength: 0.48,
    giBoost: 1.72,
    aoSpecStrength: 0.75
  });

  const corniceMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: new THREE.Color(0xaaa7a2),
    roughness: 0.88,
    metalness: 0.01
  });
  enhanceConservatoryLightmapMaterial(corniceMat, giUniforms, {
    cacheKey: 'cdl-cons-cornice',
    sobelStrength: 2.25,
    crackStrength: 0.95,
    dampStrength: 0.82,
    giBoost: 1.76,
    aoSpecStrength: 0.78
  });

  const wainscotMat = new THREE.MeshStandardMaterial({
    map: walnutTex,
    color: new THREE.Color(0x5a3d2b),
    roughness: 0.58,
    metalness: 0.03
  });
  enhanceConservatoryLightmapMaterial(wainscotMat, giUniforms, {
    cacheKey: 'cdl-cons-wainscot',
    sobelStrength: 1.75,
    waxSheen: 0.20,
    giBoost: 1.70,
    aoSpecStrength: 0.80
  });

  // SH-Probe-lit fine details (dentil blocks, wrought-iron mullions, silhouetted ivy)
  const corniceDetailMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: new THREE.Color(0xa6a4a0),
    roughness: 0.86,
    metalness: 0.01
  });
  enhanceMaterialWithSHProbes(corniceDetailMat, giUniforms, {
    cacheKey: 'cdl-sh-dentil',
    diffuseScale: 1.48,
    specScale: 0.22
  });

  const mullionMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x141820),
    roughness: 0.44,
    metalness: 0.64
  });
  enhanceMaterialWithSHProbes(mullionMat, giUniforms, {
    cacheKey: 'cdl-sh-mullion',
    diffuseScale: 1.2,
    specScale: 0.55
  });

  const ivyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x112217),
    roughness: 0.76,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  enhanceMaterialWithSHProbes(ivyMat, giUniforms, {
    cacheKey: 'cdl-sh-ivy',
    diffuseScale: 1.25,
    specScale: 0.18
  });

  // Subtle moonlit cracked conservatory frosted-glass fanlight shards
  const frostedGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x98bce8),
    roughness: 0.26,
    metalness: 0.04,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
    emissive: new THREE.Color(0x1c345a),
    emissiveIntensity: 0.14
  });

  const matTable = {
    parquet:        parquetMat,
    plaster:        plasterMat,
    pilaster:       pilasterMat,
    cornice:        corniceMat,
    cornice_detail: corniceDetailMat,
    wainscot:       wainscotMat,
    mullion:        mullionMat,
    frosted_glass:  frostedGlassMat,
    ivy:            ivyMat
  };

  // Build deterministic conservatory geometry (exact bit-for-bit match with bake-scene.mjs!)
  const geomData = buildConservatoryGeometryData();
  for (const [key, grp] of Object.entries(geomData.groups)) {
    if (grp.bakeOnly) continue;
    // Emissive GI candle proxies are replaced by detailed brass candle sconces + flame shaders
    if (key === 'candle_glow' || key === 'candelabra_glow') continue;
    const mat = matTable[key];
    if (!mat) continue;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(grp.positions, 3));
    geo.setAttribute('normal',   new THREE.BufferAttribute(grp.normals, 3));
    geo.setAttribute('uv',       new THREE.BufferAttribute(grp.uvs, 2));
    geo.setAttribute('uv2',      new THREE.BufferAttribute(grp.uv2s, 2));
    geo.setIndex(new THREE.BufferAttribute(grp.indices, 1));
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `conservatory_${key}`;
    mesh.receiveShadow = true;
    mesh.castShadow = (key !== 'parquet' && key !== 'frosted_glass');
    rootGroup.add(mesh);
  }

  // Nocturnal Moonlit Sky Dome outside the French conservatory arches
  const skyDome = createNocturnalSkyDome(sharedUniforms.uTime, sharedUniforms.uResonance);
  rootGroup.add(skyDome);

  // Mullion-sliced Volumetric Moonlight Shafts pouring through the conservatory arches
  const shafts = createConservatoryMoonShafts(sharedUniforms.uTime, sharedUniforms.uResonance);
  if (skipLegacyShafts) shafts.group.visible = false;
  rootGroup.add(shafts.group);

  // Antique Brass Music-Desk Candle Sconces, Sheet Music & Back-Right Corner Candelabra
  const candleProps = createConservatoryCandleProps(
    pianoMaterials.hammeredBrassMat,
    pianoMaterials.lacquerBlackMat,
    sharedUniforms.uTime
  );
  enhanceMaterialWithSHProbes(candleProps.scoreMat, giUniforms, {
    cacheKey: 'cdl-sh-score',
    diffuseScale: 1.25,
    specScale: 0.15
  });
  enhanceMaterialWithSHProbes(candleProps.waxMat, giUniforms, {
    cacheKey: 'cdl-sh-wax',
    diffuseScale: 1.25,
    specScale: 0.18
  });
  rootGroup.add(candleProps.group);

  // Asynchronously load Nano Banana PBR textures (512x512 seamless walnut parquet & weathered plaster)
  const texLoader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  const loadNanoTex = (filename, targets) => {
    texLoader.load(
      `${TEX_BASE}${filename}`,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        for (const m of targets) {
          m.map = tex;
        }
      },
      undefined,
      () => {
        // Keep synchronous procedural fallback texture cleanly on any load error
      }
    );
  };
  if (!skipLegacyTextures) {
    loadNanoTex('conservatory_walnut.jpg',  [parquetMat, wainscotMat]);
    loadNanoTex('conservatory_plaster.jpg', [plasterMat, pilasterMat, corniceMat, corniceDetailMat]);
  }

  // Asynchronously load baked C++20 3-bounce HDR Moonlight + Candle GI Lightmap & 16x10x16 L1 SH Probes!
  let giBakeHandle = null;
  let giReadyCallbacks = [];
  const state = {
    giEnabled: true,
    giLoaded: false,
    meta: null
  };

  loadGIBake(GI_BASE)
    .then((gi) => {
      giBakeHandle = gi;
      state.giLoaded = true;
      state.meta = gi.meta;

      giUniforms.uGiIrradiance.value = gi.irradianceTexture;
      giUniforms.uGiDirection.value  = gi.directionTexture;
      giUniforms.uGiSh0.value        = gi.probes.sh0;
      giUniforms.uGiShX.value        = gi.probes.shX;
      giUniforms.uGiShY.value        = gi.probes.shY;
      giUniforms.uGiShZ.value        = gi.probes.shZ;
      giUniforms.uGiProbeMin.value.copy(gi.probes.probeMin);
      giUniforms.uGiProbeMax.value.copy(gi.probes.probeMax);
      giUniforms.uHasGI.value        = 1.0;
      giUniforms.uGiIntensity.value  = state.giEnabled ? 1.0 : 0.0;

      for (const cb of giReadyCallbacks) cb(gi);
      giReadyCallbacks = [];
    })
    .catch((err) => {
      console.warn('[Clair de Lune] C++ GI assets unavailable; running direct lighting fallback:', err);
    });

  function setGIEnabled(enabled) {
    state.giEnabled = Boolean(enabled);
    giUniforms.uGiIntensity.value = state.giEnabled ? 1.0 : 0.0;
    return state.giEnabled;
  }

  function onGIReady(cb) {
    if (state.giLoaded && giBakeHandle) {
      cb(giBakeHandle);
    } else {
      giReadyCallbacks.push(cb);
    }
  }

  return {
    rootGroup,
    giUniforms,
    state,
    setGIEnabled,
    onGIReady,
    shafts,
    skyDome,
    candleProps
  };
}
