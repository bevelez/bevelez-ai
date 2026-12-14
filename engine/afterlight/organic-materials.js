// engine/afterlight/organic-materials.js — Organic Micro-Detail PBR Material Toolkit
// Built for Afterlight WebGL2 Cinema Engine (Three.js r170)
//
// Zero external asset dependencies (100% cached procedural canvas-baked PBR maps + GPU GLSL micro-shaders).
// Preserves full Three.js shadows, PMREM IBL, normal/roughness maps, InstancedMesh, and PBR lighting!
//
// Exports:
//   - generateProceduralPBRMaps(kind, opts)   : Cached seamless Albedo + Scharr Normal + Roughness canvas maps
//   - createMossyStoneMaterial(opts)          : Triplanar veined stone/basalt/travertine + upward moss + wet contrast
//   - createWetSurfaceMaterial(opts)          : Rain-beaded clearcoat / wet tarmac / flagstones + animated droplets & ripples
//   - createSubsurfaceFoliageMaterial(opts)   : Translucent backlit SSS foliage/leaves/ferns + GPU wind sway (InstancedMesh-safe!)
//   - createSubsurfaceEmberMaterial(opts)     : Blackbody 1200C magma crust / warm ember soil / bioluminescent mineral veins
//   - createBrushedMetalMaterial(opts)        : Anisotropic brushed brass, bronze, stainless steel, anodized titanium
//   - enhanceMaterialWithMicroDetail(mat, opts): Upgrade ANY existing MeshStandard/PhysicalMaterial (incl. Blender GLBs!)
//   - updateOrganicMaterials(target, time, state): Per-frame uniform sync for arrays or Scene/Group graphs

import * as THREE from 'three';

// ============================================================================
// 1. Deterministic Value Noise + Seamless Procedural Canvas PBR Map Baker
// ============================================================================

const _pbrCache = new Map();

function hash2DPeriodic(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u, v, freq, seed) {
  const px = u * freq;
  const py = v * freq;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2DPeriodic(x0, y0, freq, seed);
  const n10 = hash2DPeriodic(x0 + 1, y0, freq, seed);
  const n01 = hash2DPeriodic(x0, y0 + 1, freq, seed);
  const n11 = hash2DPeriodic(x0 + 1, y0 + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u, v, baseFreq, octaves, seed) {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    val += amp * periodicNoise(u, v, freq, seed + o * 97);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return val / Math.max(norm, 1e-5);
}

function createCanvas2D(size) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(size, size);
  }
  return null;
}

function hexToRgb01(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

/**
 * Generates and caches seamless procedural Albedo + Scharr Normal + Roughness CanvasTextures.
 * @param {'stone'|'asphalt'|'bark'|'brushedMetal'|'snow'|'basalt'} kind
 * @param {object} [opts]
 */
export function generateProceduralPBRMaps(kind = 'stone', opts = {}) {
  const size = Math.max(64, Math.min(1024, opts.size ?? 256));
  const seed = (opts.seed ?? 42) | 0;
  const repeat = opts.repeat ?? 1;
  const baseHex = opts.baseColor ?? (
    kind === 'stone' ? 0x8b867b :
    kind === 'asphalt' ? 0x26282e :
    kind === 'bark' ? 0x4d3b2c :
    kind === 'brushedMetal' ? 0xc8b48a :
    kind === 'snow' ? 0xeef4fa :
    0x232429
  );
  const accentHex = opts.accentColor ?? (
    kind === 'stone' ? 0x5c584f :
    kind === 'asphalt' ? 0x42464f :
    kind === 'bark' ? 0x291e16 :
    kind === 'brushedMetal' ? 0x9c8860 :
    kind === 'snow' ? 0xcfdff0 :
    0x121216
  );

  const cacheKey = `${kind}_${size}_${seed}_${baseHex}_${accentHex}_${repeat}`;
  if (_pbrCache.has(cacheKey)) return _pbrCache.get(cacheKey);

  const cMap = createCanvas2D(size);
  const cNorm = createCanvas2D(size);
  const cRough = createCanvas2D(size);
  if (!cMap || !cNorm || !cRough) {
    return { map: null, normalMap: null, roughnessMap: null };
  }

  const ctxM = cMap.getContext('2d');
  const ctxN = cNorm.getContext('2d');
  const ctxR = cRough.getContext('2d');

  const imgM = ctxM.createImageData(size, size);
  const imgN = ctxN.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const height = new Float32Array(size * size);

  const [br, bg, bb] = hexToRgb01(baseHex);
  const [ar, ag, ab] = hexToRgb01(accentHex);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      let h = 0.5;
      let rough = 0.72;
      let blend = 0.5;

      if (kind === 'stone') {
        const nBroad = periodicFbm(u, v, 4, 4, seed);
        const nFine = periodicFbm(u + nBroad * 0.12, v - nBroad * 0.08, 16, 3, seed + 31);
        const vein = Math.pow(Math.abs(Math.sin((u * 4 + nBroad * 2.4) * Math.PI)), 0.38);
        const pit = periodicNoise(u, v, 32, seed + 77);
        h = nBroad * 0.45 + nFine * 0.35 + vein * 0.14 - (pit > 0.84 ? 0.14 : 0.0);
        blend = Math.max(0, Math.min(1, nBroad * 0.55 + (1 - vein) * 0.35 + nFine * 0.25));
        rough = 0.62 + (1 - h) * 0.30;
      } else if (kind === 'asphalt') {
        const nMacro = periodicFbm(u, v, 4, 3, seed);
        const grain = periodicNoise(u, v, 64, seed + 17);
        const micro = periodicNoise(u, v, 128, seed + 53);
        const aggregate = grain * 0.62 + micro * 0.38;
        h = nMacro * 0.32 + aggregate * 0.68;
        blend = Math.max(0, Math.min(1, aggregate * 0.72 + nMacro * 0.28));
        rough = 0.46 + (1 - nMacro) * 0.22 + aggregate * 0.24;
      } else if (kind === 'bark') {
        const ridge = periodicFbm(u, v * 0.25, 8, 4, seed);
        const fiber = periodicNoise(u, v, 64, seed + 29);
        const groove = Math.sin((u * 12 + ridge * 3.2) * Math.PI * 2) * 0.5 + 0.5;
        h = ridge * 0.5 + groove * 0.38 + fiber * 0.12;
        blend = Math.max(0, Math.min(1, groove * 0.65 + ridge * 0.35));
        rough = 0.72 + (1 - h) * 0.24;
      } else if (kind === 'brushedMetal') {
        // Fine horizontal anisotropic brushing + subtle patina bands
        const streak1 = periodicNoise(u, v, 128, seed + 9);
        const streak2 = periodicNoise(u * 0.125, v, 64, seed + 41);
        const streak3 = periodicNoise(u * 0.0625, v, 128, seed + 83);
        const patina = periodicFbm(u, v, 4, 3, seed + 131);
        const brush = streak2 * 0.55 + streak3 * 0.35 + streak1 * 0.10;
        h = 0.5 + (brush - 0.5) * 0.55 + (patina - 0.5) * 0.16;
        blend = Math.max(0, Math.min(1, brush * 0.58 + patina * 0.42));
        rough = 0.18 + (1 - brush) * 0.18 + patina * 0.14;
      } else if (kind === 'snow') {
        const drift = periodicFbm(u, v, 4, 3, seed);
        const sparkle = periodicNoise(u, v, 96, seed + 61);
        h = drift * 0.78 + sparkle * 0.22;
        blend = drift * 0.65 + sparkle * 0.35;
        rough = sparkle > 0.88 ? 0.10 : (0.58 + (1 - drift) * 0.26);
      } else {
        // basalt: sharp fractured crust + dark pores
        const w = periodicFbm(u, v, 4, 4, seed);
        const cr = Math.abs(periodicFbm(u + w * 0.18, v - w * 0.15, 8, 3, seed + 19) - 0.5) * 2.0;
        const crack = Math.pow(Math.min(1, cr * 2.1), 0.55);
        const grit = periodicNoise(u, v, 48, seed + 101);
        h = crack * 0.72 + grit * 0.28;
        blend = Math.max(0, Math.min(1, crack * 0.8 + grit * 0.2));
        rough = 0.68 + (1 - crack) * 0.26;
      }

      height[idx] = h;
      const o4 = idx * 4;
      const r = Math.min(1, Math.max(0, ar + (br - ar) * blend));
      const g = Math.min(1, Math.max(0, ag + (bg - ag) * blend));
      const b = Math.min(1, Math.max(0, ab + (bb - ab) * blend));
      imgM.data[o4 + 0] = (r * 255) | 0;
      imgM.data[o4 + 1] = (g * 255) | 0;
      imgM.data[o4 + 2] = (b * 255) | 0;
      imgM.data[o4 + 3] = 255;

      const rv = Math.min(255, Math.max(0, (rough * 255) | 0));
      imgR.data[o4 + 0] = rv;
      imgR.data[o4 + 1] = rv;
      imgR.data[o4 + 2] = rv;
      imgR.data[o4 + 3] = 255;
    }
  }

  // Derive crisp seamless Scharr tangent-space normal map
  const bumpStrength = opts.normalStrength ?? (kind === 'brushedMetal' ? 1.8 : kind === 'snow' ? 1.4 : 3.2);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const tl = height[ym * size + xm], tc = height[ym * size + x], tr = height[ym * size + xp];
      const ml = height[y * size + xm],                               mr = height[y * size + xp];
      const bl = height[yp * size + xm], bc = height[yp * size + x], brh = height[yp * size + xp];

      const gx = (3 * (tr + brh) + 10 * mr - 3 * (tl + bl) - 10 * ml) / 32.0;
      const gy = (3 * (bl + brh) + 10 * bc - 3 * (tl + tr) - 10 * tc) / 32.0;

      let nx = -gx * bumpStrength;
      let ny = gy * bumpStrength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      const o4 = (y * size + x) * 4;
      imgN.data[o4 + 0] = ((nx * 0.5 + 0.5) * 255) | 0;
      imgN.data[o4 + 1] = ((ny * 0.5 + 0.5) * 255) | 0;
      imgN.data[o4 + 2] = ((nz * 0.5 + 0.5) * 255) | 0;
      imgN.data[o4 + 3] = 255;
    }
  }

  ctxM.putImageData(imgM, 0, 0);
  ctxN.putImageData(imgN, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  const wrapTex = (canvas, isSrgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 4;
    t.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const bundle = {
    map: wrapTex(cMap, true),
    normalMap: wrapTex(cNorm, false),
    roughnessMap: wrapTex(cRough, false),
  };
  _pbrCache.set(cacheKey, bundle);
  return bundle;
}

// ============================================================================
// Reusable Stochastic Hex/Simplex Anti-Tiling GLSL Library (Zero Repeating Grid!)
// Can be injected directly into custom ShaderMaterials OR applied via applyAntiTiling(mat).
// ============================================================================

export const STOCHASTIC_HEX_GLSL = /* glsl */ `
vec4 alHexHash4(vec2 p) {
  vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  p4 += dot(p4, p4.wzxy + 33.33);
  return fract((p4.xxyz + p4.yzzw) * p4.zywx);
}

void alHexTriangleGrid(vec2 uv, float scale, out vec2 v1, out vec2 v2, out vec2 v3, out vec3 w) {
  vec2 suv = uv * scale;
  const mat2 skew = mat2(1.0, -0.57735027, 0.0, 1.15470054);
  vec2 p = skew * suv;
  vec2 pi = floor(p);
  vec2 pf = fract(p);
  float b3 = 1.0 - pf.x - pf.y;
  if (b3 > 0.0) {
    v1 = pi; v2 = pi + vec2(1.0, 0.0); v3 = pi + vec2(0.0, 1.0);
    w = vec3(b3, pf.x, pf.y);
  } else {
    v1 = pi + vec2(1.0, 1.0); v2 = pi + vec2(1.0, 0.0); v3 = pi + vec2(0.0, 1.0);
    w = vec3(-b3, 1.0 - pf.y, 1.0 - pf.x);
  }
  w = pow(max(w, vec3(1e-4)), vec3(4.0));
  w /= (w.x + w.y + w.z);
}

vec4 alStochasticSample(sampler2D tex, vec2 uv, float scale) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 v1, v2, v3; vec3 w;
  alHexTriangleGrid(uv, scale, v1, v2, v3, w);

  vec4 h1 = alHexHash4(v1 + vec2(13.1, 37.7));
  vec4 h2 = alHexHash4(v2 + vec2(13.1, 37.7));
  vec4 h3 = alHexHash4(v3 + vec2(13.1, 37.7));

  float a1 = h1.x * 6.2831853, a2 = h2.x * 6.2831853, a3 = h3.x * 6.2831853;
  mat2 r1 = mat2(cos(a1), -sin(a1), sin(a1), cos(a1));
  mat2 r2 = mat2(cos(a2), -sin(a2), sin(a2), cos(a2));
  mat2 r3 = mat2(cos(a3), -sin(a3), sin(a3), cos(a3));

  vec4 c1 = textureGrad(tex, r1 * uv + h1.zw, r1 * dx, r1 * dy);
  vec4 c2 = textureGrad(tex, r2 * uv + h2.zw, r2 * dx, r2 * dy);
  vec4 c3 = textureGrad(tex, r3 * uv + h3.zw, r3 * dx, r3 * dy);
  return c1 * w.x + c2 * w.y + c3 * w.z;
}

vec3 alStochasticNormalSample(sampler2D tex, vec2 uv, float scale) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 v1, v2, v3; vec3 w;
  alHexTriangleGrid(uv, scale, v1, v2, v3, w);

  vec4 h1 = alHexHash4(v1 + vec2(13.1, 37.7));
  vec4 h2 = alHexHash4(v2 + vec2(13.1, 37.7));
  vec4 h3 = alHexHash4(v3 + vec2(13.1, 37.7));

  float a1 = h1.x * 6.2831853, a2 = h2.x * 6.2831853, a3 = h3.x * 6.2831853;
  mat2 r1 = mat2(cos(a1), -sin(a1), sin(a1), cos(a1));
  mat2 r2 = mat2(cos(a2), -sin(a2), sin(a2), cos(a2));
  mat2 r3 = mat2(cos(a3), -sin(a3), sin(a3), cos(a3));
  mat2 ir1 = mat2(cos(a1), sin(a1), -sin(a1), cos(a1));
  mat2 ir2 = mat2(cos(a2), sin(a2), -sin(a2), cos(a2));
  mat2 ir3 = mat2(cos(a3), sin(a3), -sin(a3), cos(a3));

  vec3 n1 = textureGrad(tex, r1 * uv + h1.zw, r1 * dx, r1 * dy).xyz * 2.0 - 1.0;
  vec3 n2 = textureGrad(tex, r2 * uv + h2.zw, r2 * dx, r2 * dy).xyz * 2.0 - 1.0;
  vec3 n3 = textureGrad(tex, r3 * uv + h3.zw, r3 * dx, r3 * dy).xyz * 2.0 - 1.0;
  n1.xy = ir1 * n1.xy; n2.xy = ir2 * n2.xy; n3.xy = ir3 * n3.xy;
  return normalize(n1 * w.x + n2 * w.y + n3 * w.z);
}
`;

/**
 * Patches ANY MeshStandardMaterial or MeshPhysicalMaterial with stochastic hex anti-tiling
 * on map, normalMap, and roughnessMap so stone, asphalt, cliffs, and snow NEVER tile into grids!
 */
export function applyAntiTiling(material, opts = {}) {
  if (!material || !(material.isMeshStandardMaterial || material.isMeshPhysicalMaterial)) return material;
  if (material.userData?.antiTiled) return material;

  const scaleUniform = { value: opts.scale ?? 1.0 };
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;

  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) : 'std'}_al_hextile_v1`;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);
    shader.uniforms.uAlHexTileScale = scaleUniform;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uAlHexTileScale;\n${STOCHASTIC_HEX_GLSL}\n`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP\n  diffuseColor *= alStochasticSample( map, vMapUv, uAlHexTileScale );\n#endif`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n  roughnessFactor *= alStochasticSample( roughnessMap, vRoughnessMapUv, uAlHexTileScale ).g;\n#endif`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
      'vec3 mapN = alStochasticNormalSample( normalMap, vNormalMapUv, uAlHexTileScale );'
    );
  };
  material.needsUpdate = true;
  material.userData.antiTiled = { scaleUniform };
  return material;
}

// ============================================================================
// Shared GLSL Noise & Blackbody Helpers for Organic Micro-Detail Shaders
// ============================================================================

const ORGANIC_GLSL_COMMON = /* glsl */ `
float orgHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 orgHash42(vec2 p) {
  vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  p4 += dot(p4, p4.wzxy + 33.33);
  return fract((p4.xxyz + p4.yzzw) * p4.zywx);
}

float orgNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(orgHash21(i), orgHash21(i + vec2(1.0, 0.0)), u.x),
    mix(orgHash21(i + vec2(0.0, 1.0)), orgHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float orgFbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * orgNoise2(p);
    p = m * p * 2.04 + vec2(11.7, 23.1);
    a *= 0.5;
  }
  return v;
}

// Triplanar procedural FBM sample (zero UV seams or cliff stretching!)
float orgTriFbm(vec3 wp, vec3 wn, float scale) {
  vec3 w = pow(abs(normalize(wn)), vec3(4.0));
  w /= max(w.x + w.y + w.z, 1e-4);
  float nx = orgFbm2(wp.yz * scale);
  float ny = orgFbm2(wp.xz * scale);
  float nz = orgFbm2(wp.xy * scale);
  return nx * w.x + ny * w.y + nz * w.z;
}

// Physically inspired blackbody radiation ramp (t in 0..1 -> dark ember -> 1250C orange-white)
vec3 orgBlackbody(float t) {
  float k = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.18, 0.01, 0.002);
  vec3 c1 = vec3(1.45, 0.16, 0.01);
  vec3 c2 = vec3(3.40, 0.92, 0.09);
  vec3 c3 = vec3(7.20, 4.40, 1.65);
  if (k < 0.35) return mix(c0, c1, k / 0.35);
  if (k < 0.72) return mix(c1, c2, (k - 0.35) / 0.37);
  return mix(c2, c3, (k - 0.72) / 0.28);
}
`;

function injectWorldPosNormalVert(shader, extraDecls = '', extraBody = '') {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <common>',
    `#include <common>
varying vec3 vOrgWorldPos;
varying vec3 vOrgWorldNormal;
${extraDecls}
`
  );
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `${extraBody}
#include <project_vertex>
{
  vec4 orgWp = vec4( transformed, 1.0 );
  vec3 orgWn = objectNormal;
  #ifdef USE_INSTANCING
    orgWp = instanceMatrix * orgWp;
    orgWn = mat3(instanceMatrix) * orgWn;
  #endif
  orgWp = modelMatrix * orgWp;
  vOrgWorldPos = orgWp.xyz;
  vOrgWorldNormal = normalize( mat3(modelMatrix) * orgWn );
}
`
  );
}

// ============================================================================
// 2. Mossy Triplanar Stone / Basalt / Travertine Material
// ============================================================================

/**
 * Procedural triplanar veined stone with upward-facing velvety moss, crevice lichen,
 * waterline dampness, and crisp roughness contrast.
 */
export function createMossyStoneMaterial(opts = {}) {
  const maps = opts.useProceduralMaps === false
    ? { map: opts.map ?? null, normalMap: opts.normalMap ?? null, roughnessMap: opts.roughnessMap ?? null }
    : generateProceduralPBRMaps(opts.stoneKind ?? 'stone', {
        size: opts.textureSize ?? 256,
        seed: opts.seed ?? 17,
        repeat: opts.repeat ?? 2,
        baseColor: opts.color ?? 0x868176,
        accentColor: opts.accentColor ?? 0x524e46,
      });

  const mat = new THREE.MeshStandardMaterial({
    color: opts.map || opts.useProceduralMaps !== false ? 0xffffff : (opts.color ?? 0x868176),
    map: opts.map ?? maps.map,
    normalMap: opts.normalMap ?? maps.normalMap,
    normalScale: opts.normalScale ?? new THREE.Vector2(1.05, 1.05),
    roughnessMap: opts.roughnessMap ?? maps.roughnessMap,
    roughness: opts.roughness ?? 0.86,
    metalness: opts.metalness ?? 0.04,
    envMapIntensity: opts.envMapIntensity ?? 0.9,
  });

  const uniforms = {
    uOrgTime:          { value: 0.0 },
    uOrgTriScale:      { value: opts.triScale ?? 0.55 },
    uOrgMossStrength:  { value: opts.mossStrength ?? 0.72 },
    uOrgMossColor:     { value: new THREE.Color(opts.mossColor ?? 0x2f4b23) },
    uOrgMossTipColor:  { value: new THREE.Color(opts.mossTipColor ?? 0x567a34) },
    uOrgWetness:       { value: opts.wetness ?? 0.25 },
    uOrgDampFloorY:    { value: opts.dampFloorY ?? 0.0 },
    uOrgDampHeight:    { value: opts.dampHeight ?? 0.85 },
    uOrgMicroRelief:   { value: opts.microRelief ?? 0.24 },
  };

  mat.customProgramCacheKey = () => 'afterlight_organic_mossy_stone_v1';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    injectWorldPosNormalVert(shader);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform float uOrgTime;
uniform float uOrgTriScale;
uniform float uOrgMossStrength;
uniform vec3  uOrgMossColor;
uniform vec3  uOrgMossTipColor;
uniform float uOrgWetness;
uniform float uOrgDampFloorY;
uniform float uOrgDampHeight;
uniform float uOrgMicroRelief;
varying vec3  vOrgWorldPos;
varying vec3  vOrgWorldNormal;
${ORGANIC_GLSL_COMMON}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
float orgMossMask = 0.0;
float orgWetMask = 0.0;
float orgMacroStone = 0.5;
{
  vec3 wn = normalize(vOrgWorldNormal);
  orgMacroStone = orgTriFbm(vOrgWorldPos, wn, uOrgTriScale);
  float fineGrain = orgTriFbm(vOrgWorldPos + vec3(4.1, 1.7, -3.2), wn, uOrgTriScale * 4.5);

  // Mineral strata & micro-mineral tonal modulation
  diffuseColor.rgb *= mix(0.76, 1.18, orgMacroStone * 0.65 + fineGrain * 0.35);

  // Upward-facing velvety moss + bright moss tips
  if (uOrgMossStrength > 0.001) {
    float up = smoothstep(0.32, 0.84, wn.y);
    float mNoise = orgFbm2(vOrgWorldPos.xz * (uOrgTriScale * 1.65) + vec2(3.7, -5.2));
    float mFine = orgNoise2(vOrgWorldPos.xz * (uOrgTriScale * 12.0));
    orgMossMask = smoothstep(0.34, 0.72, mNoise * 0.78 + mFine * 0.22) * up * uOrgMossStrength;
    vec3 mossCol = mix(uOrgMossColor, uOrgMossTipColor, smoothstep(0.35, 0.85, mFine * 0.6 + wn.y * 0.4));
    diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, orgMossMask);
  }

  // Rising dampness & wet stone darkening
  float hBand = uOrgDampHeight > 0.001
    ? (1.0 - smoothstep(uOrgDampFloorY - 0.05, uOrgDampFloorY + uOrgDampHeight + (orgMacroStone - 0.5) * 0.45, vOrgWorldPos.y))
    : 0.0;
  orgWetMask = clamp(max(hBand * 0.85, uOrgWetness * smoothstep(0.25, 0.85, orgMacroStone)), 0.0, 1.0) * (1.0 - orgMossMask * 0.75);
  diffuseColor.rgb *= mix(1.0, 0.52, orgWetMask);
}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.96, orgMossMask);
roughnessFactor = mix(roughnessFactor, 0.14, orgWetMask * 0.85);
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
{
  vec3 wn = normalize(vOrgWorldNormal);
  float eps = 0.04;
  float h0 = orgTriFbm(vOrgWorldPos, wn, uOrgTriScale * 5.0);
  float hx = orgTriFbm(vOrgWorldPos + vec3(eps, 0.0, 0.0), wn, uOrgTriScale * 5.0);
  float hz = orgTriFbm(vOrgWorldPos + vec3(0.0, 0.0, eps), wn, uOrgTriScale * 5.0);
  vec3 gradW = vec3(hx - h0, 0.0, hz - h0) * (uOrgMicroRelief * 12.0 * (1.0 - orgWetMask * 0.65));
  vec3 gradV = (viewMatrix * vec4(gradW, 0.0)).xyz;
  normal = normalize(normal - gradV);
}
`
    );
  };

  mat.userData.organic = { kind: 'mossyStone', uniforms };
  return mat;
}

// ============================================================================
// 3. Wet Specular Roughness + Animated Raindrop Beads & Ripples Material
// ============================================================================

/**
 * Rain-slicked asphalt, wet marble/flagstones, or rain-beaded painted/stainless vehicle bodywork.
 * Features animated droplet beads, sliding streaks on vertical panels, and expanding puddle ripples.
 */
export function createWetSurfaceMaterial(opts = {}) {
  const usePhysical = opts.physical !== false;
  const maps = opts.useProceduralMaps === false
    ? { map: opts.map ?? null, normalMap: opts.normalMap ?? null, roughnessMap: opts.roughnessMap ?? null }
    : generateProceduralPBRMaps(opts.surfaceKind ?? 'asphalt', {
        size: opts.textureSize ?? 256,
        seed: opts.seed ?? 73,
        repeat: opts.repeat ?? 3,
        baseColor: opts.color ?? 0x2d3038,
        accentColor: opts.accentColor ?? 0x1a1c22,
      });

  const MatClass = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const params = {
    color: opts.map || opts.useProceduralMaps !== false ? 0xffffff : (opts.color ?? 0x2d3038),
    map: opts.map ?? maps.map,
    normalMap: opts.normalMap ?? maps.normalMap,
    normalScale: opts.normalScale ?? new THREE.Vector2(0.42, 0.42),
    roughnessMap: opts.roughnessMap ?? maps.roughnessMap,
    roughness: opts.roughness ?? 0.46,
    metalness: opts.metalness ?? 0.06,
    envMapIntensity: opts.envMapIntensity ?? 1.25,
  };
  if (usePhysical) {
    params.clearcoat = opts.clearcoat ?? 0.92;
    params.clearcoatRoughness = opts.clearcoatRoughness ?? 0.06;
    params.ior = opts.ior ?? 1.333;
  }

  const mat = new MatClass(params);
  const uniforms = {
    uOrgTime:         { value: 0.0 },
    uOrgWetness:      { value: opts.wetness ?? 0.82 },
    uOrgBeadDensity:  { value: opts.beadDensity ?? 4.8 },
    uOrgRippleSpeed:  { value: opts.rippleSpeed ?? 1.0 },
    uOrgPuddleScale:  { value: opts.puddleScale ?? 0.24 },
  };

  mat.customProgramCacheKey = () => `afterlight_organic_wet_${usePhysical ? 'phys' : 'std'}_v2`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    injectWorldPosNormalVert(shader);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform float uOrgTime;
uniform float uOrgWetness;
uniform float uOrgBeadDensity;
uniform float uOrgRippleSpeed;
uniform float uOrgPuddleScale;
varying vec3  vOrgWorldPos;
varying vec3  vOrgWorldNormal;
${ORGANIC_GLSL_COMMON}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
float orgPuddle = 0.0;
vec2 orgRainGrad = vec2(0.0);
{
  vec3 wn = normalize(vOrgWorldNormal);
  float upMask = smoothstep(0.45, 0.88, wn.y);
  float pField = orgFbm2(vOrgWorldPos.xz * uOrgPuddleScale + vec2(2.3, -4.7));
  orgPuddle = smoothstep(0.62 - uOrgWetness * 0.34, 0.80 - uOrgWetness * 0.22, pField) * upMask * uOrgWetness;

  // Wet surface darkening (higher saturation & deeper value on porous surfaces)
  float damp = clamp(uOrgWetness * 0.42 + orgPuddle * 0.58, 0.0, 1.0);
  diffuseColor.rgb *= mix(1.0, 0.56, damp * (1.0 - metalness));

  // Animated horizontal raindrop ripples strictly inside standing pools + vertical sliding rain beads
  vec2 dropUv = mix(vec2(vOrgWorldPos.x + vOrgWorldPos.z, vOrgWorldPos.y * 0.72), vOrgWorldPos.xz, upMask) * uOrgBeadDensity;
  vec2 cell = floor(dropUv);
  vec2 local = fract(dropUv) - 0.5;
  vec4 h = orgHash42(cell + vec2(11.3, 27.9));

  // Horizontal expanding concentric ripple ring (only in water pools!)
  float phase = fract(uOrgTime * (0.45 + h.z * 0.28) * uOrgRippleSpeed + h.w);
  vec2 cOff = (h.xy - 0.5) * 0.48;
  vec2 dH = local - cOff;
  float rH = length(dH);
  float ringR = phase * 0.44;
  float ring = exp(-abs(rH - ringR) * 32.0) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
  vec2 hGrad = (dH / max(rH, 0.02)) * sin((rH - ringR) * 42.0) * ring * orgPuddle;

  // Vertical / curved car-body beaded droplets with slow gravity drip
  float slideY = fract(h.y - uOrgTime * (0.12 + 0.18 * h.z) * uOrgRippleSpeed) - 0.5;
  vec2 dV = local - vec2((h.x - 0.5) * 0.55, slideY * 0.7);
  float rV = length(dV * vec2(1.15, 0.82));
  float bead = smoothstep(0.18, 0.03, rV) * uOrgWetness;
  vec2 vGrad = dV * bead * 1.85 * (1.0 - upMask * 0.88);

  orgRainGrad = hGrad * 0.11 + vGrad * 0.28;
}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.028, clamp(orgPuddle * 0.96, 0.0, 0.96));
roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.28), uOrgWetness * 0.45 * (1.0 - orgPuddle));
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
{
  // Standing water flattens coarse asphalt bump into a glassy mirror + subtle concentric ripples
  vec3 flatUpV = normalize((viewMatrix * vec4(vOrgWorldNormal, 0.0)).xyz);
  normal = normalize(mix(normal, flatUpV, orgPuddle * 0.92));
  vec3 rippleW = vec3(orgRainGrad.x, 0.0, orgRainGrad.y);
  vec3 rippleV = (viewMatrix * vec4(rippleW, 0.0)).xyz;
  normal = normalize(normal + rippleV);
}
`
    );
  };

  mat.userData.organic = { kind: 'wetSurface', uniforms };
  return mat;
}

// ============================================================================
// 4. Translucent Subsurface Backlit Foliage Material (InstancedMesh-safe!)
// ============================================================================

/**
 * Translucent backlit leaves, ferns, autumn maples, petals, and grass with view-dependent
 * subsurface glow + gentle GPU wind flutter.
 */
export function createSubsurfaceFoliageMaterial(opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0x3b6e32,
    map: opts.map ?? null,
    normalMap: opts.normalMap ?? null,
    alphaMap: opts.alphaMap ?? null,
    alphaTest: opts.alphaTest ?? (opts.map || opts.alphaMap ? 0.35 : 0.0),
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0.0,
    side: opts.side ?? THREE.DoubleSide,
    vertexColors: Boolean(opts.vertexColors),
    envMapIntensity: opts.envMapIntensity ?? 0.85,
  });

  const lDir = opts.lightDir
    ? (opts.lightDir.isVector3 ? opts.lightDir.clone() : new THREE.Vector3(...opts.lightDir)).normalize()
    : new THREE.Vector3(0.45, 0.72, -0.52).normalize();

  const uniforms = {
    uOrgTime:           { value: 0.0 },
    uOrgLightDir:       { value: lDir },
    uOrgSssColor:       { value: new THREE.Color(opts.sssColor ?? 0x9be048) },
    uOrgSssStrength:    { value: opts.sssStrength ?? 0.88 },
    uOrgSssPower:       { value: opts.sssPower ?? 3.2 },
    uOrgWindStrength:   { value: opts.windStrength ?? 0.08 },
    uOrgWindSpeed:      { value: opts.windSpeed ?? 1.65 },
  };

  mat.customProgramCacheKey = () => 'afterlight_organic_sss_foliage_v1';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    injectWorldPosNormalVert(
      shader,
      `uniform float uOrgTime;
uniform float uOrgWindStrength;
uniform float uOrgWindSpeed;`,
      `if (uOrgWindStrength > 0.0005) {
  vec4 wSeed = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wSeed = instanceMatrix * wSeed;
  #endif
  wSeed = modelMatrix * wSeed;
  float tipMask = clamp((transformed.y + 0.15) * 0.85, 0.0, 1.4);
  float gust = sin(uOrgTime * uOrgWindSpeed + wSeed.x * 0.85 + wSeed.z * 0.72)
             + 0.45 * cos(uOrgTime * (uOrgWindSpeed * 1.9) + wSeed.x * 2.1 - wSeed.z * 1.7);
  transformed.x += gust * uOrgWindStrength * tipMask;
  transformed.z += cos(uOrgTime * (uOrgWindSpeed * 0.85) + wSeed.z * 1.3) * (uOrgWindStrength * 0.55) * tipMask;
}`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform vec3  uOrgLightDir;
uniform vec3  uOrgSssColor;
uniform float uOrgSssStrength;
uniform float uOrgSssPower;
varying vec3  vOrgWorldPos;
varying vec3  vOrgWorldNormal;
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  vec3 wn = normalize(vOrgWorldNormal);
  if (!gl_FrontFacing) wn = -wn;
  vec3 viewW = normalize(cameraPosition - vOrgWorldPos);
  vec3 lDir = normalize(uOrgLightDir);

  // Backlit translucent subsurface scattering (leaves glow when sun/moon sits behind them!)
  vec3 backH = normalize(lDir + wn * 0.45);
  float backDot = pow(clamp(dot(viewW, -backH), 0.0, 1.0), uOrgSssPower);
  float wrapDiff = clamp((dot(wn, lDir) + 0.55) / 1.55, 0.0, 1.0);
  float rimFres = pow(1.0 - clamp(abs(dot(wn, viewW)), 0.0, 1.0), 2.4);

  vec3 sssRad = uOrgSssColor * diffuseColor.rgb * (backDot * 1.45 + wrapDiff * 0.38 + rimFres * 0.35) * uOrgSssStrength;
  reflectedLight.directDiffuse += clamp(max(sssRad, vec3(0.0)), vec3(0.0), vec3(6.0));
}
`
    );
  };

  mat.userData.organic = { kind: 'subsurfaceFoliage', uniforms };
  return mat;
}

// ============================================================================
// 5. Subsurface Ember / Volcanic Magma Crust / Bioluminescent Vein Material
// ============================================================================

/**
 * Cooling dark basalt crust / warm ember soil / abyssal coral rock with animated
 * blackbody incandescent cracks or bioluminescent subsurface veins (strictly HDR-clamped!).
 */
export function createSubsurfaceEmberMaterial(opts = {}) {
  const mode = opts.mode ?? 'magma'; // 'magma' | 'emberSoil' | 'biolum'
  const maps = opts.useProceduralMaps === false
    ? { map: opts.map ?? null, normalMap: opts.normalMap ?? null, roughnessMap: opts.roughnessMap ?? null }
    : generateProceduralPBRMaps('basalt', {
        size: opts.textureSize ?? 256,
        seed: opts.seed ?? 91,
        repeat: opts.repeat ?? 2,
        baseColor: opts.crustColor ?? (mode === 'emberSoil' ? 0x2d231d : 0x1d1e24),
        accentColor: opts.accentColor ?? 0x0e0f13,
      });

  const mat = new THREE.MeshStandardMaterial({
    color: opts.map || opts.useProceduralMaps !== false ? 0xffffff : (opts.crustColor ?? 0x1d1e24),
    map: opts.map ?? maps.map,
    normalMap: opts.normalMap ?? maps.normalMap,
    normalScale: opts.normalScale ?? new THREE.Vector2(1.2, 1.2),
    roughnessMap: opts.roughnessMap ?? maps.roughnessMap,
    roughness: opts.roughness ?? 0.88,
    metalness: opts.metalness ?? 0.08,
  });

  const uniforms = {
    uOrgTime:            { value: 0.0 },
    uOrgCrackScale:      { value: opts.crackScale ?? (mode === 'emberSoil' ? 1.55 : 0.95) },
    uOrgEmberIntensity:  { value: opts.emberIntensity ?? (mode === 'emberSoil' ? 1.55 : 2.8) },
    uOrgCrackWidth:      { value: opts.crackWidth ?? (mode === 'emberSoil' ? 0.15 : 0.17) },
    uOrgPulseSpeed:      { value: opts.pulseSpeed ?? 0.85 },
    uOrgBioMode:         { value: mode === 'biolum' ? 1.0 : 0.0 },
    uOrgBioColorA:       { value: new THREE.Color(opts.bioColorA ?? 0x19d8d0) },
    uOrgBioColorB:       { value: new THREE.Color(opts.bioColorB ?? 0xffc864) },
  };

  mat.customProgramCacheKey = () => `afterlight_organic_ember_${mode}_v2`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    injectWorldPosNormalVert(shader);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform float uOrgTime;
uniform float uOrgCrackScale;
uniform float uOrgEmberIntensity;
uniform float uOrgCrackWidth;
uniform float uOrgPulseSpeed;
uniform float uOrgBioMode;
uniform vec3  uOrgBioColorA;
uniform vec3  uOrgBioColorB;
varying vec3  vOrgWorldPos;
varying vec3  vOrgWorldNormal;
${ORGANIC_GLSL_COMMON}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{
  vec3 wn = normalize(vOrgWorldNormal);
  float warp = orgTriFbm(vOrgWorldPos * 0.65 + vec3(0.0, uOrgTime * 0.04 * uOrgPulseSpeed, 0.0), wn, uOrgCrackScale);
  float ridgeA = abs(orgTriFbm(vOrgWorldPos + vec3(warp * 1.4, 0.0, -warp * 1.2), wn, uOrgCrackScale * 1.55) - 0.5) * 2.0;
  float ridgeB = abs(orgTriFbm(vOrgWorldPos * 1.9 - vec3(warp * 0.8, warp * 0.5, 0.0), wn, uOrgCrackScale * 2.4) - 0.5) * 2.0;
  // Crisp cooling dark basalt crust plates fractured by narrow glowing magma / bioluminescent fissures
  float fissure = 1.0 - smoothstep(0.0, max(0.04, uOrgCrackWidth), min(ridgeA, ridgeB * 1.45));
  fissure = pow(clamp(fissure, 0.0, 1.0), 1.65);
  float pulse = 0.78 + 0.22 * sin(uOrgTime * (1.4 * uOrgPulseSpeed) + warp * 9.5);
  float heat = clamp(fissure * (0.68 + 0.52 * warp) * pulse, 0.0, 1.0);

  vec3 glowCol = uOrgBioMode > 0.5
    ? mix(uOrgBioColorA, uOrgBioColorB, smoothstep(0.45, 0.95, heat)) * (heat * heat * 3.8)
    : orgBlackbody(heat) * smoothstep(0.06, 0.34, heat);

  totalEmissiveRadiance += clamp(max(glowCol * uOrgEmberIntensity, vec3(0.0)), vec3(0.0), vec3(14.0));
}
`
    );
  };

  mat.userData.organic = { kind: 'subsurfaceEmber', uniforms };
  return mat;
}

// ============================================================================
// 6. Anisotropic Brushed Brass / Bronze / Stainless / Anodized Titanium
// ============================================================================

export const METAL_PRESETS = {
  brass:     { color: 0xd4ad5a, accent: 0x8a6a2a, metalness: 0.94, roughness: 0.28, clearcoat: 0.18, patinaColor: 0x3b5c4d, patinaStrength: 0.14 },
  bronze:    { color: 0x9b7248, accent: 0x583e26, metalness: 0.90, roughness: 0.36, clearcoat: 0.12, patinaColor: 0x325e52, patinaStrength: 0.28 },
  stainless: { color: 0xcfd4dc, accent: 0x959ca6, metalness: 0.95, roughness: 0.24, clearcoat: 0.35, patinaColor: 0x626b78, patinaStrength: 0.08 },
  titanium:  { color: 0x525a68, accent: 0x2c323d, metalness: 0.92, roughness: 0.30, clearcoat: 0.24, patinaColor: 0x243142, patinaStrength: 0.12 },
  copper:    { color: 0xd47a52, accent: 0x7d3f26, metalness: 0.94, roughness: 0.26, clearcoat: 0.15, patinaColor: 0x347364, patinaStrength: 0.26 },
};

/**
 * Anisotropic brushed metal material (brass, bronze, stainless, anodized titanium, copper)
 * with cached micro-scratch normal/roughness maps and subtle crevice oxidation patina.
 */
export function createBrushedMetalMaterial(opts = {}) {
  const presetKey = opts.preset && METAL_PRESETS[opts.preset] ? opts.preset : 'brass';
  const p = METAL_PRESETS[presetKey];

  const maps = opts.useProceduralMaps === false
    ? { map: opts.map ?? null, normalMap: opts.normalMap ?? null, roughnessMap: opts.roughnessMap ?? null }
    : generateProceduralPBRMaps('brushedMetal', {
        size: opts.textureSize ?? 256,
        seed: opts.seed ?? 55,
        repeat: opts.repeat ?? 2,
        baseColor: opts.color ?? p.color,
        accentColor: opts.accentColor ?? p.accent,
      });

  const mat = new THREE.MeshPhysicalMaterial({
    color: opts.map || opts.useProceduralMaps !== false ? 0xffffff : (opts.color ?? p.color),
    map: opts.map ?? maps.map,
    normalMap: opts.normalMap ?? maps.normalMap,
    normalScale: opts.normalScale ?? new THREE.Vector2(0.55, 0.55),
    roughnessMap: opts.roughnessMap ?? maps.roughnessMap,
    roughness: opts.roughness ?? p.roughness,
    metalness: opts.metalness ?? p.metalness,
    clearcoat: opts.clearcoat ?? p.clearcoat,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.22,
    envMapIntensity: opts.envMapIntensity ?? 1.35,
  });

  const uniforms = {
    uOrgTime:           { value: 0.0 },
    uOrgPatinaColor:    { value: new THREE.Color(opts.patinaColor ?? p.patinaColor) },
    uOrgPatinaStrength: { value: opts.patinaStrength ?? p.patinaStrength },
  };

  mat.customProgramCacheKey = () => `afterlight_organic_metal_${presetKey}_v1`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    injectWorldPosNormalVert(shader);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform vec3  uOrgPatinaColor;
uniform float uOrgPatinaStrength;
varying vec3  vOrgWorldPos;
varying vec3  vOrgWorldNormal;
${ORGANIC_GLSL_COMMON}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
float orgPatina = 0.0;
if (uOrgPatinaStrength > 0.001) {
  vec3 wn = normalize(vOrgWorldNormal);
  float pn = orgTriFbm(vOrgWorldPos, wn, 1.35);
  orgPatina = smoothstep(0.56, 0.84, pn) * uOrgPatinaStrength;
  diffuseColor.rgb = mix(diffuseColor.rgb, uOrgPatinaColor, orgPatina);
}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.72, orgPatina);
`
    );
  };

  mat.userData.organic = { kind: 'brushedMetal', preset: presetKey, uniforms };
  return mat;
}

// ============================================================================
// 7. Zero-Friction Enhancer for Existing GLB / Standard Materials
// ============================================================================

/**
 * Enhances ANY existing MeshStandardMaterial or MeshPhysicalMaterial (such as loaded Blender .glb materials)
 * with triplanar micro-grain roughness/normal variation, optional wet sheen, or top moss dust.
 */
export function enhanceMaterialWithMicroDetail(material, opts = {}) {
  if (!material || !(material.isMeshStandardMaterial || material.isMeshPhysicalMaterial)) {
    return material;
  }
  if (material.userData?.organic) return material; // already enhanced

  const uniforms = {
    uOrgTime:         { value: 0.0 },
    uOrgMicroScale:   { value: opts.microScale ?? 3.8 },
    uOrgMicroRough:   { value: opts.microRoughness ?? 0.16 },
    uOrgWetness:      { value: opts.wetness ?? 0.0 },
    uOrgMossStrength: { value: opts.mossStrength ?? 0.0 },
    uOrgMossColor:    { value: new THREE.Color(opts.mossColor ?? 0x304d24) },
  };

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  material.customProgramCacheKey = () =>
    `${prevCacheKey ? prevCacheKey.call(material) : 'std'}_al_micro_v1`;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) prevOnBeforeCompile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    injectWorldPosNormalVert(shader);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform float uOrgTime;
uniform float uOrgMicroScale;
uniform float uOrgMicroRough;
uniform float uOrgWetness;
uniform float uOrgMossStrength;
uniform vec3  uOrgMossColor;
varying vec3  vOrgWorldPos;
varying vec3  vOrgWorldNormal;
${ORGANIC_GLSL_COMMON}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
float orgEnhGrain = orgTriFbm(vOrgWorldPos, normalize(vOrgWorldNormal), uOrgMicroScale);
float orgEnhMoss = 0.0;
if (uOrgMossStrength > 0.001) {
  float up = smoothstep(0.38, 0.85, normalize(vOrgWorldNormal).y);
  orgEnhMoss = smoothstep(0.42, 0.78, orgEnhGrain) * up * uOrgMossStrength;
  diffuseColor.rgb = mix(diffuseColor.rgb, uOrgMossColor, orgEnhMoss);
}
if (uOrgWetness > 0.001) {
  diffuseColor.rgb *= mix(1.0, 0.70, uOrgWetness * (1.0 - metalness) * (1.0 - orgEnhMoss));
}
`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (orgEnhGrain - 0.5) * uOrgMicroRough, 0.04, 0.98);
if (uOrgWetness > 0.001) roughnessFactor = mix(roughnessFactor, 0.09, uOrgWetness * 0.75);
if (orgEnhMoss > 0.001) roughnessFactor = mix(roughnessFactor, 0.94, orgEnhMoss);
`
    );
  };

  material.needsUpdate = true;
  material.userData.organic = { kind: 'enhanced', uniforms };
  return material;
}

// ============================================================================
// 8. Batch Frame Updater
// ============================================================================

const _sceneCache = new WeakMap();

/**
 * Syncs `uOrgTime` (and optional `lightDir`, `wetness`, `mossStrength`, `windStrength`, `emberIntensity`)
 * across an array of materials OR automatically across a THREE.Scene / THREE.Object3D!
 */
export function updateOrganicMaterials(target, time = 0, state = {}) {
  if (!target) return;
  let mats;
  if (Array.isArray(target)) {
    mats = target;
  } else if (target.isMaterial) {
    mats = [target];
  } else if (target.isObject3D) {
    mats = _sceneCache.get(target);
    if (!mats || state.rescan) {
      const set = new Set();
      target.traverse((obj) => {
        if (!obj.material) return;
        const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < arr.length; i++) {
          if (arr[i]?.userData?.organic?.uniforms) set.add(arr[i]);
        }
      });
      mats = Array.from(set);
      _sceneCache.set(target, mats);
    }
  } else {
    return;
  }

  for (let i = 0; i < mats.length; i++) {
    const u = mats[i]?.userData?.organic?.uniforms;
    if (!u) continue;
    if (u.uOrgTime) u.uOrgTime.value = time;
    if (state.lightDir && u.uOrgLightDir) {
      if (state.lightDir.isVector3) u.uOrgLightDir.value.copy(state.lightDir).normalize();
      else if (Array.isArray(state.lightDir)) u.uOrgLightDir.value.set(state.lightDir[0], state.lightDir[1], state.lightDir[2]).normalize();
    }
    if (state.wetness !== undefined && u.uOrgWetness) u.uOrgWetness.value = state.wetness;
    if (state.mossStrength !== undefined && u.uOrgMossStrength) u.uOrgMossStrength.value = state.mossStrength;
    if (state.windStrength !== undefined && u.uOrgWindStrength) u.uOrgWindStrength.value = state.windStrength;
    if (state.emberIntensity !== undefined && u.uOrgEmberIntensity) u.uOrgEmberIntensity.value = state.emberIntensity;
  }
}
