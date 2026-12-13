// afterlight-material.js — Patched Three.js r170 MeshStandardMaterial for Next-Gen Afterlight WebGL2
// Preserves full Three.js shadow maps, PMREM IBL, normal/roughness maps, InstancedMesh & SkinnedMesh,
// while injecting:
//   1. triGrid() 3-sample triangular-lattice stochastic anti-tiling with textureGrad derivative preservation
//   2. roundEdge() analytic beveled edges using aMargins + dFdx/dFdy cotangent Jacobian + worn-edge highlight
//   3. World-space multi-scale weathering (dampHeight, mossStrength, streakStrength, peelBlend)
//   4. Dual-layer C++ GI v2 sampling (lightmap_sky + lightmap_bounce + tangent-slope lightmap_dir_v2 + contact AO)
//      OR 6-Face 3D Ambient-Cube volume sampling + per-vertex aContactAO for Blender .glb hero meshes
//   5. Live uGiIntensity (0..2) & live screen-space GI split-wipe uSplitX (0..1)
//   6. Optional organic wetPatches (up to 8 ellipses [cx,cz,rx,rz]) w/ ripples & Fresnel planar reflection

import * as THREE from 'three';

let _dummyTex2D = null;
let _dummyDirTex2D = null;
let _dummyCube3D = null;

function getDummyTex2D() {
  if (!_dummyTex2D) {
    _dummyTex2D = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    _dummyTex2D.needsUpdate = true;
  }
  return _dummyTex2D;
}

function getDummyDirTex2D() {
  if (!_dummyDirTex2D) {
    _dummyDirTex2D = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1, THREE.RGBAFormat);
    _dummyDirTex2D.needsUpdate = true;
  }
  return _dummyDirTex2D;
}

function getDummyCube3D() {
  if (!_dummyCube3D) {
    const data = new Uint8Array(6 * 4);
    for (let i = 0; i < 6; i++) {
      data[i * 4 + 0] = 64;
      data[i * 4 + 1] = 64;
      data[i * 4 + 2] = 64;
      data[i * 4 + 3] = 255;
    }
    _dummyCube3D = new THREE.Data3DTexture(data, 1, 1, 6);
    _dummyCube3D.format = THREE.RGBAFormat;
    _dummyCube3D.minFilter = THREE.LinearFilter;
    _dummyCube3D.magFilter = THREE.LinearFilter;
    _dummyCube3D.needsUpdate = true;
  }
  return _dummyCube3D;
}

// Shared GLSL library for triGrid anti-tiling, analytic roundEdge, world-space weathering,
// organic wet puddles, dual-layer GI v2 lightmaps, and 6-face ambient cube volume.
const AFTERLIGHT_GLSL_HELPERS = /* glsl */ `
float alHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 alHash42(vec2 p) {
  vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  p4 += dot(p4, p4.wzxy + 33.33);
  return fract((p4.xxyz + p4.yzzw) * p4.zywx);
}

float alNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(alHash12(i), alHash12(i + vec2(1.0, 0.0)), u.x),
    mix(alHash12(i + vec2(0.0, 1.0)), alHash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float alFbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * alNoise2(p);
    p = rot * p * 2.05 + vec2(13.7, 29.3);
    a *= 0.5;
  }
  return v;
}

// ============================================================================
// 1. triGrid() Stochastic Anti-Tiling (3-sample simplex lattice + textureGrad)
// ============================================================================
void alTriGridBasis(vec2 uv, float scale, out vec2 v1, out vec2 v2, out vec2 v3, out vec3 w) {
  vec2 suv = uv * scale;
  // Skew square grid into equilateral triangle lattice
  const mat2 toTri = mat2(1.0, -0.57735027, 0.0, 1.15470054);
  vec2 p = toTri * suv;
  vec2 pi = floor(p);
  vec2 pf = fract(p);

  float bar1 = pf.x;
  float bar2 = pf.y;
  float bar3 = 1.0 - bar1 - bar2;

  if (bar3 > 0.0) {
    v1 = pi;
    v2 = pi + vec2(1.0, 0.0);
    v3 = pi + vec2(0.0, 1.0);
    w = vec3(bar3, bar1, bar2);
  } else {
    v1 = pi + vec2(1.0, 1.0);
    v2 = pi + vec2(1.0, 0.0);
    v3 = pi + vec2(0.0, 1.0);
    w = vec3(-bar3, 1.0 - bar2, 1.0 - bar1);
  }

  // Contrast-preserving weight sharpening to avoid mushy linear ghosting
  w = pow(max(w, vec3(1e-4)), vec3(3.5));
  w /= (w.x + w.y + w.z);
}

void alCellTransform(vec2 cellId, vec2 uv, vec2 duvDx, vec2 duvDy, out vec2 outUv, out vec2 outDx, out vec2 outDy, out mat2 outInvRot, out float outMirror) {
  vec4 h = alHash42(cellId + vec2(17.3, 41.9));
  float ang = h.x * 6.2831853;
  float c = cos(ang), s = sin(ang);
  mat2 rot = mat2(c, -s, s, c);
  outInvRot = mat2(c, s, -s, c);
  outMirror = h.y > 0.5 ? -1.0 : 1.0;

  vec2 mUv = vec2(uv.x * outMirror, uv.y);
  vec2 mDx = vec2(duvDx.x * outMirror, duvDx.y);
  vec2 mDy = vec2(duvDy.x * outMirror, duvDy.y);

  outUv = rot * mUv + h.zw;
  outDx = rot * mDx;
  outDy = rot * mDy;
}

vec4 triGridSample(sampler2D tex, vec2 uv, float latticeScale) {
  vec2 dDx = dFdx(uv);
  vec2 dDy = dFdy(uv);
  vec2 v1, v2, v3;
  vec3 w;
  alTriGridBasis(uv, latticeScale, v1, v2, v3, w);

  vec2 u1, dx1, dy1, u2, dx2, dy2, u3, dx3, dy3;
  mat2 ir1, ir2, ir3;
  float m1, m2, m3;
  alCellTransform(v1, uv, dDx, dDy, u1, dx1, dy1, ir1, m1);
  alCellTransform(v2, uv, dDx, dDy, u2, dx2, dy2, ir2, m2);
  alCellTransform(v3, uv, dDx, dDy, u3, dx3, dy3, ir3, m3);

  vec4 c1 = textureGrad(tex, u1, dx1, dy1);
  vec4 c2 = textureGrad(tex, u2, dx2, dy2);
  vec4 c3 = textureGrad(tex, u3, dx3, dy3);
  return c1 * w.x + c2 * w.y + c3 * w.z;
}

vec3 triGridNormalSample(sampler2D tex, vec2 uv, float latticeScale) {
  vec2 dDx = dFdx(uv);
  vec2 dDy = dFdy(uv);
  vec2 v1, v2, v3;
  vec3 w;
  alTriGridBasis(uv, latticeScale, v1, v2, v3, w);

  vec2 u1, dx1, dy1, u2, dx2, dy2, u3, dx3, dy3;
  mat2 ir1, ir2, ir3;
  float m1, m2, m3;
  alCellTransform(v1, uv, dDx, dDy, u1, dx1, dy1, ir1, m1);
  alCellTransform(v2, uv, dDx, dDy, u2, dx2, dy2, ir2, m2);
  alCellTransform(v3, uv, dDx, dDy, u3, dx3, dy3, ir3, m3);

  vec3 n1 = textureGrad(tex, u1, dx1, dy1).xyz * 2.0 - 1.0;
  vec3 n2 = textureGrad(tex, u2, dx2, dy2).xyz * 2.0 - 1.0;
  vec3 n3 = textureGrad(tex, u3, dx3, dy3).xyz * 2.0 - 1.0;

  // Un-rotate tangent-space normal XY back into mesh tangent space
  n1.xy = ir1 * n1.xy; n1.x *= m1;
  n2.xy = ir2 * n2.xy; n2.x *= m2;
  n3.xy = ir3 * n3.xy; n3.x *= m3;

  return normalize(n1 * w.x + n2 * w.y + n3 * w.z);
}

// ============================================================================
// 2. roundEdge() Analytic Beveled Edges via aMargins + Cotangent Jacobian
// ============================================================================
vec3 evalRoundEdge(vec3 worldN, vec3 geomN, vec3 worldPos, vec4 margins, float radius, out float edgeWear) {
  edgeWear = 0.0;
  if (radius <= 1e-5) return worldN;
  if (margins.x + margins.y + margins.z + margins.w < 1e-5) return worldN;

  vec3 dPdx = dFdx(worldPos);
  vec3 dPdy = dFdy(worldPos);
  vec3 gN = normalize(geomN);
  vec3 r1 = cross(dPdy, gN);
  vec3 r2 = cross(gN, dPdx);
  float det = dot(dPdx, r1);
  if (abs(det) < 1e-10) return worldN;
  float invDet = 1.0 / det;

  vec4 dMdx = dFdx(margins);
  vec4 dMdy = dFdy(margins);

  vec3 bevelPush = vec3(0.0);
  float maxWear = 0.0;

  for (int i = 0; i < 4; i++) {
    float m = margins[i];
    if (m >= radius) continue;

    vec3 gradM = (r1 * dMdx[i] + r2 * dMdy[i]) * invDet;
    float gLen = length(gradM);
    if (gLen < 1e-4) continue;

    // Pixel footprint attenuation avoids grazing-angle bevel shimmering
    float pxFoot = max(abs(dMdx[i]) + abs(dMdy[i]), 1e-5);
    float aa = smoothstep(0.0, 1.0, radius / (pxFoot * 1.40));
    float t = clamp(1.0 - m / radius, 0.0, 1.0);
    // Smooth fillet roll up to 45 deg (sin 45 = 0.7071)
    float roll = t * (0.45 + 0.55 * t) * 0.7071 * aa;

    bevelPush -= (gradM / gLen) * roll;
    maxWear = max(maxWear, t * aa);
  }

  float pushLen = length(bevelPush);
  if (pushLen > 1e-5) {
    if (pushLen > 0.85) bevelPush *= (0.85 / pushLen);
    edgeWear = clamp(maxWear, 0.0, 1.0);
    return normalize(worldN + bevelPush);
  }
  return worldN;
}

// ============================================================================
// 3. Organic Wet Patches (up to 8 ellipses [cx,cz,rx,rz]) + Raindrop Ripples
// ============================================================================
void evalWetPatches(
  vec3 worldPos,
  vec3 geomN,
  int wetCount,
  vec4 wetPatches[8],
  float time,
  out float waterMask,
  out float dampRim,
  out vec3 rippleN
) {
  waterMask = 0.0;
  dampRim = 0.0;
  rippleN = vec3(0.0, 1.0, 0.0);
  if (wetCount <= 0) return;

  float upMask = smoothstep(0.55, 0.90, geomN.y);
  if (upMask <= 0.001) return;

  vec2 xz = worldPos.xz;
  vec2 warp = vec2(
    alFbm2(xz * 0.42 + vec2(3.1, 7.4)) - 0.5,
    alFbm2(xz * 0.42 + vec2(14.2, -5.8)) - 0.5
  ) * 0.85;
  vec2 wp = xz + warp;

  float field = -2.0;
  for (int i = 0; i < 8; i++) {
    if (i >= wetCount) break;
    vec4 p = wetPatches[i];
    vec2 invR = 1.0 / max(p.zw, vec2(0.08));
    float d = 1.0 - length((wp - p.xy) * invR);
    field = max(field, d);
  }

  float microBreak = (alFbm2(xz * 1.45 + vec2(-2.3, 5.1)) - 0.5) * 0.24;
  float f = field + microBreak;

  waterMask = smoothstep(0.04, 0.24, f) * upMask;
  dampRim = smoothstep(-0.22, 0.08, f) * upMask;

  if (waterMask > 0.01) {
    // Subtle concentric expanding raindrop ripples in standing pools
    vec2 cell = floor(xz * 1.35);
    vec2 local = fract(xz * 1.35) - 0.5;
    vec2 rGrad = vec2(0.0);
    for (int dy = -1; dy <= 1; dy++) {
      for (int dx = -1; dx <= 1; dx++) {
        vec2 c = cell + vec2(float(dx), float(dy));
        vec4 h = alHash42(c + vec2(7.1, 19.3));
        float phase = fract(time * (0.42 + h.z * 0.25) + h.w);
        vec2 center = vec2(float(dx), float(dy)) + (h.xy - 0.5) * 0.65;
        vec2 diff = local - center;
        float dist = length(diff);
        float ringR = phase * 0.65;
        float ring = exp(-abs(dist - ringR) * 26.0) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
        float wave = sin((dist - ringR) * 42.0) * ring;
        rGrad += (diff / max(dist, 0.02)) * wave;
      }
    }
    // Plus gentle wind breeze micro-capillaries
    float w1 = sin(xz.x * 7.0 + time * 1.3) * cos(xz.y * 6.5 - time * 1.1) * 0.008;
    float w2 = cos(xz.x * 5.8 - time * 0.9) * sin(xz.y * 7.4 + time * 1.4) * 0.008;
    rippleN = normalize(vec3(rGrad.x * 0.085 + w1, 1.0, rGrad.y * 0.085 + w2));
  }
}

// ============================================================================
// 4. Dual-Layer C++ GI v2 + 6-Face Ambient Cube Samplers
// ============================================================================
void alBuildGiTangentBasis(vec3 n, out vec3 t, out vec3 b) {
  vec3 refUp = abs(n.y) < 0.995 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  t = normalize(cross(refUp, n));
  b = cross(n, t);
}

vec3 alSampleGIV2Lightmap(
  sampler2D tSky,
  sampler2D tBounce,
  sampler2D tDirV2,
  vec2 uv2,
  vec3 geomN,
  vec3 bumpN,
  float skyScale,
  float bounceScale,
  out float contactAO
) {
  vec3 skyIrr    = max(texture(tSky, uv2).rgb, vec3(0.0));
  vec3 bounceIrr = max(texture(tBounce, uv2).rgb, vec3(0.0));
  vec4 dirS      = texture(tDirV2, uv2);

  vec3 gN = normalize(geomN);
  vec3 bN = normalize(bumpN);
  vec3 giT, giB;
  alBuildGiTangentBasis(gN, giT, giB);

  vec2 slope = dirS.rg * 2.0 - 1.0;
  float dirConf = dirS.b;
  contactAO = dirS.a;

  float nz = sqrt(max(0.04, 1.0 - clamp(dot(slope, slope), 0.0, 0.96)));
  vec3 domDir = normalize(giT * slope.x + giB * slope.y + gN * nz);

  float hlBump = dot(bN, domDir) * 0.5 + 0.5;
  float hlGeom = max(dot(gN, domDir) * 0.5 + 0.5, 0.25);
  float dirMod = mix(1.0, clamp(hlBump / hlGeom, 0.40, 1.68), mix(0.35, 1.0, dirConf));
  float skyRelief = mix(0.84, 1.14, clamp(bN.y * 0.5 + 0.5, 0.0, 1.0));

  return skyIrr * (skyScale * skyRelief) + bounceIrr * (bounceScale * dirMod);
}

vec3 alSampleAmbientCube(
  highp sampler3D cubeTex,
  vec3 worldPos,
  vec3 worldN,
  vec3 pMin,
  vec3 pMax,
  float dimZ
) {
  vec3 span = max(pMax - pMin, vec3(1e-4));
  vec3 uvw = clamp((worldPos - pMin) / span, 0.0, 1.0);
  vec3 n = normalize(worldN);
  vec3 n2 = n * n;

  float halfZ = 0.5 / max(dimZ, 1.0);
  float zC = clamp(uvw.z, halfZ, 1.0 - halfZ);

  float fx = n.x >= 0.0 ? 0.0 : 1.0;
  float fy = n.y >= 0.0 ? 2.0 : 3.0;
  float fz = n.z >= 0.0 ? 4.0 : 5.0;

  vec3 cx = max(texture(cubeTex, vec3(uvw.x, uvw.y, (fx + zC) / 6.0)).rgb, vec3(0.0));
  vec3 cy = max(texture(cubeTex, vec3(uvw.x, uvw.y, (fy + zC) / 6.0)).rgb, vec3(0.0));
  vec3 cz = max(texture(cubeTex, vec3(uvw.x, uvw.y, (fz + zC) / 6.0)).rgb, vec3(0.0));
  return n2.x * cx + n2.y * cy + n2.z * cz;
}
`;

export const DEFAULT_WET_PATCHES = [];

/**
 * Creates a Three.js MeshStandardMaterial enhanced with Afterlight WebGL2 shaders:
 * stochastic triGrid anti-tiling, analytic roundEdge bevels, multi-scale world weathering,
 * dual-layer C++ GI v2 / 6-face ambient-cube + per-vertex contact AO, live GI split wipe,
 * and optional wet puddles with planar Fresnel reflections.
 *
 * @param {object} [opts]
 * @returns {THREE.MeshStandardMaterial}
 */
export function createAfterlightMaterial(opts = {}) {
  // Standard MeshStandardMaterial pass-through options
  const stdParams = {};
  const stdKeys = [
    'color', 'map', 'normalMap', 'normalScale', 'roughnessMap', 'roughness',
    'metalnessMap', 'metalness', 'aoMap', 'aoMapIntensity', 'bumpMap', 'bumpScale',
    'emissive', 'emissiveMap', 'emissiveIntensity', 'alphaMap', 'alphaTest',
    'transparent', 'opacity', 'side', 'envMap', 'envMapIntensity', 'vertexColors',
    'depthWrite', 'depthTest', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits',
    'flatShading', 'wireframe',
  ];
  for (let i = 0; i < stdKeys.length; i++) {
    const k = stdKeys[i];
    if (opts[k] !== undefined) stdParams[k] = opts[k];
  }
  if (stdParams.roughness === undefined) stdParams.roughness = 0.78;
  if (stdParams.metalness === undefined) stdParams.metalness = 0.0;

  const mat = new THREE.MeshStandardMaterial(stdParams);

  // Feature configuration
  const giMode = opts.giMode ?? (opts.giBake ? 'lightmap' : 'none'); // 'lightmap' | 'volume' | 'none'
  const antiTile = Boolean(opts.antiTile);
  const giBake = opts.giBake ?? null;

  // Prepare wet patch array (padded to 8 vec4s)
  const wetVecs = [];
  const srcPatches = Array.isArray(opts.wetPatches) ? opts.wetPatches : [];
  const wetCount = Math.min(8, srcPatches.length);
  for (let i = 0; i < 8; i++) {
    const p = srcPatches[i];
    if (p) {
      wetVecs.push(new THREE.Vector4(p[0] ?? 0, p[1] ?? 0, p[2] ?? 1, p[3] ?? 1));
    } else {
      wetVecs.push(new THREE.Vector4(0, 0, 1, 1));
    }
  }

  const probeMin = giBake?.volumeCube?.probeMin
    ? giBake.volumeCube.probeMin.clone()
    : new THREE.Vector3(...(opts.probeMin ?? [-12, 0, -12]));
  const probeMax = giBake?.volumeCube?.probeMax
    ? giBake.volumeCube.probeMax.clone()
    : new THREE.Vector3(...(opts.probeMax ?? [12, 10, 12]));

  const uniforms = {
    uTime:              { value: 0.0 },
    uResolution:        { value: new THREE.Vector2(1280, 720) },

    // Anti-tiling
    uAntiTileScale:     { value: opts.antiTileScale ?? 1.0 },

    // Analytic beveled edges
    uRoundEdgeRadius:   { value: opts.roundEdgeRadius ?? 0.003 },
    uEdgeWearStrength:  { value: opts.edgeWearStrength ?? 0.12 },

    // World-space multi-scale weathering
    uDampHeight:        { value: opts.dampHeight ?? 0.0 },
    uDampFloorY:        { value: opts.dampFloorY ?? 0.0 },
    uMossStrength:      { value: opts.mossStrength ?? 0.0 },
    uMossColor:         { value: new THREE.Color(opts.mossColor ?? 0x2c3d22) },
    uStreakStrength:    { value: opts.streakStrength ?? 0.0 },
    uPeelBlend:         { value: opts.peelBlend ?? 0.0 },
    uPeelColor:         { value: new THREE.Color(opts.peelColor ?? 0x7b7162) },

    // Dual-layer C++ GI v2 & 6-face ambient-cube volume
    uGiSky:             { value: opts.giSky ?? giBake?.skyTexture ?? getDummyTex2D() },
    uGiBounce:          { value: opts.giBounce ?? giBake?.bounceTexture ?? getDummyTex2D() },
    uGiDirV2:           { value: opts.giDirV2 ?? giBake?.dirTexture ?? getDummyDirTex2D() },
    uGiCubeStacked:     { value: opts.giCube ?? giBake?.volumeCube?.stackedTexture ?? getDummyCube3D() },
    uGiProbeMin:        { value: probeMin },
    uGiProbeMax:        { value: probeMax },
    uGiCubeDimZ:        { value: opts.cubeDimZ ?? giBake?.volumeCube?.dims?.[2] ?? 1.0 },
    uGiIntensity:       { value: opts.giIntensity ?? 1.0 },
    uGiSkyScale:        { value: opts.giSkyScale ?? 1.0 },
    uGiBounceScale:     { value: opts.giBounceScale ?? 1.0 },
    uContactAoStrength: { value: opts.useContactAO ? (opts.contactAoStrength ?? 1.0) : (giMode === 'lightmap' ? (opts.contactAoStrength ?? 1.0) : 0.0) },
    uSplitX:            { value: opts.splitX ?? 0.0 },

    // Wet patches & planar reflections
    uWetCount:          { value: wetCount },
    uWetPatches:        { value: wetVecs },
    uWetStrength:       { value: opts.wetStrength ?? 1.0 },
    tPlanarReflect:     { value: opts.planarReflectTexture ?? getDummyTex2D() },
    uHasPlanarReflect:  { value: opts.planarReflectTexture ? 1.0 : 0.0 },
  };

  const cacheKey = `afterlight_v2_${giMode}_${antiTile ? 1 : 0}_${wetCount > 0 ? 1 : 0}`;
  mat.customProgramCacheKey = () => cacheKey;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    // ------------------------------------------------------------------
    // Vertex Shader Injection
    // ------------------------------------------------------------------
    const vertDecls = /* glsl */ `
attribute vec4 aMargins;
attribute vec4 aContactAO;
${giMode === 'lightmap' ? 'attribute vec2 uv2;\nvarying vec2 vAlUv2;' : ''}
varying vec3 vAlWorldPos;
varying vec3 vAlWorldNormal;
varying vec4 vAlMargins;
varying vec4 vAlContactAO;
`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>\n${vertDecls}`
    );

    const vertBody = /* glsl */ `
#include <project_vertex>
{
  vec4 alWp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    alWp = instanceMatrix * alWp;
  #endif
  alWp = modelMatrix * alWp;
  vAlWorldPos = alWp.xyz;
  vAlWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
  vAlMargins = aMargins;
  vAlContactAO = aContactAO;
  ${giMode === 'lightmap' ? 'vAlUv2 = uv2;' : ''}
}
`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      vertBody
    );

    // ------------------------------------------------------------------
    // Fragment Shader Injection
    // ------------------------------------------------------------------
    const fragDecls = /* glsl */ `
uniform float uTime;
uniform vec2  uResolution;
uniform float uAntiTileScale;
uniform float uRoundEdgeRadius;
uniform float uEdgeWearStrength;
uniform float uDampHeight;
uniform float uDampFloorY;
uniform float uMossStrength;
uniform vec3  uMossColor;
uniform float uStreakStrength;
uniform float uPeelBlend;
uniform vec3  uPeelColor;

uniform sampler2D uGiSky;
uniform sampler2D uGiBounce;
uniform sampler2D uGiDirV2;
uniform highp sampler3D uGiCubeStacked;
uniform vec3  uGiProbeMin;
uniform vec3  uGiProbeMax;
uniform float uGiCubeDimZ;
uniform float uGiIntensity;
uniform float uGiSkyScale;
uniform float uGiBounceScale;
uniform float uContactAoStrength;
uniform float uSplitX;

uniform int       uWetCount;
uniform vec4      uWetPatches[8];
uniform float     uWetStrength;
uniform sampler2D tPlanarReflect;
uniform float     uHasPlanarReflect;

${giMode === 'lightmap' ? 'varying vec2 vAlUv2;' : ''}
varying vec3 vAlWorldPos;
varying vec3 vAlWorldNormal;
varying vec4 vAlMargins;
varying vec4 vAlContactAO;

${AFTERLIGHT_GLSL_HELPERS}
`;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>\n${fragDecls}`
    );

    // 1. Albedo anti-tiling + World-space multi-scale weathering + wet-patch dampening
    const mapBlock = antiTile
      ? /* glsl */ `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = triGridSample( map, vMapUv, uAntiTileScale );
  diffuseColor *= sampledDiffuseColor;
#endif
`
      : '#include <map_fragment>';

    const weatheringBlock = /* glsl */ `
${mapBlock}
float alWaterMask = 0.0;
float alDampRim = 0.0;
vec3  alRippleN = vec3(0.0, 1.0, 0.0);
float alWeatherDamp = 0.0;
float alWeatherMoss = 0.0;
{
  vec3 alGWN = normalize(vAlWorldNormal);
  vec2 alXZ = vAlWorldPos.xz;
  float alY = vAlWorldPos.y;

  // Dampness rising from floor/waterline
  if (uDampHeight > 0.001) {
    float nH = (alFbm2(alXZ * 0.75 + vec2(alY * 0.4, 2.7)) - 0.5) * uDampHeight * 0.55;
    alWeatherDamp = 1.0 - smoothstep(uDampFloorY - 0.05, uDampFloorY + uDampHeight + nH, alY);
    diffuseColor.rgb *= mix(1.0, 0.54, alWeatherDamp);
  }

  // Vertical rain & soot streaks on walls/columns
  if (uStreakStrength > 0.001) {
    float wallMask = 1.0 - smoothstep(0.55, 0.85, abs(alGWN.y));
    float sCoord = alXZ.x * 1.9 + alXZ.y * 1.9;
    float sNoise = alFbm2(vec2(sCoord * 1.6, alY * 0.24 + 4.1));
    float streak = smoothstep(0.46, 0.82, sNoise) * wallMask * uStreakStrength;
    diffuseColor.rgb *= mix(1.0, 0.62, streak);
  }

  // Plaster / paint peel patina variation
  if (uPeelBlend > 0.001) {
    float pN = alFbm2(alXZ * 0.85 + vec2(alY * 0.9, -6.2));
    float peelMask = smoothstep(0.52, 0.64, pN) * uPeelBlend;
    diffuseColor.rgb = mix(diffuseColor.rgb, uPeelColor * (0.85 + 0.30 * pN), peelMask);
  }

  // Upward-facing crevice & ledge moss
  if (uMossStrength > 0.001) {
    float upM = smoothstep(0.42, 0.88, alGWN.y);
    float mPatch = alFbm2(alXZ * 0.92 + vec2(5.4, -3.1)) * 0.7 + alFbm2(alXZ * 3.1) * 0.3;
    alWeatherMoss = smoothstep(0.42, 0.74, mPatch) * upM * uMossStrength;
    vec3 mossTone = uMossColor * (0.75 + 0.50 * mPatch);
    diffuseColor.rgb = mix(diffuseColor.rgb, mossTone, alWeatherMoss);
  }

  // Localized organic rainwater puddles
  if (uWetCount > 0) {
    evalWetPatches(vAlWorldPos, alGWN, uWetCount, uWetPatches, uTime, alWaterMask, alDampRim, alRippleN);
    alWaterMask *= uWetStrength;
    alDampRim *= uWetStrength;
    float wetDarken = max(alDampRim * 0.75, alWaterMask);
    diffuseColor.rgb *= mix(1.0, 0.48, wetDarken);
  }
}
`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', weatheringBlock);

    // 2. Roughness anti-tiling + weathering & puddle roughness
    const roughBlock = antiTile
      ? /* glsl */ `
float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
  vec4 texelRoughness = triGridSample( roughnessMap, vRoughnessMapUv, uAntiTileScale );
  roughnessFactor *= texelRoughness.g;
#endif
`
      : '#include <roughnessmap_fragment>';

    const roughWithWeather = /* glsl */ `
${roughBlock}
roughnessFactor = mix(roughnessFactor, max(0.18, roughnessFactor * 0.55), alWeatherDamp * 0.65);
roughnessFactor = mix(roughnessFactor, 0.94, alWeatherMoss);
if (alDampRim > 0.001) {
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.28), alDampRim * 0.75);
}
if (alWaterMask > 0.001) {
  roughnessFactor = mix(roughnessFactor, 0.032, alWaterMask);
}
`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', roughWithWeather);

    // 3. Normal anti-tiling + analytic roundEdge() bevel + edge wear + puddle ripples
    if (antiTile) {
      shader.fragmentShader = shader.fragmentShader.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec3 mapN = triGridNormalSample( normalMap, vNormalMapUv, uAntiTileScale );'
      );
    }

    const normalPostBlock = /* glsl */ `
#include <normal_fragment_maps>
vec3 alWorldBumpN = inverseTransformDirection( normal, viewMatrix );
{
  float alEdgeWear = 0.0;
  alWorldBumpN = evalRoundEdge(alWorldBumpN, vAlWorldNormal, vAlWorldPos, vAlMargins, uRoundEdgeRadius, alEdgeWear);
  if (alEdgeWear > 0.001) {
    diffuseColor.rgb *= (1.0 + alEdgeWear * uEdgeWearStrength);
    roughnessFactor = max(0.06, roughnessFactor - alEdgeWear * 0.11);
  }
  if (alWaterMask > 0.001) {
    alWorldBumpN = normalize(mix(alWorldBumpN, alRippleN, alWaterMask * 0.94));
  }
  normal = normalize( ( viewMatrix * vec4( alWorldBumpN, 0.0 ) ).xyz );
}
`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', normalPostBlock);

    // 4. Dual-layer C++ GI v2 / 6-Face Ambient Cube + Contact AO + Planar Reflect + GI Split Wipe
    let giInject = '';
    if (giMode === 'lightmap') {
      giInject = /* glsl */ `
#include <lights_fragment_end>
{
  float alContactAO = 1.0;
  vec3 alGiIrr = alSampleGIV2Lightmap(
    uGiSky, uGiBounce, uGiDirV2,
    vAlUv2, vAlWorldNormal, alWorldBumpN,
    uGiSkyScale, uGiBounceScale,
    alContactAO
  );
  float alAoFactor = mix(1.0, alContactAO, uContactAoStrength);
  vec3 alFullIndirectDiff = alGiIrr * (diffuseColor.rgb * (1.0 - metalnessFactor) * RECIPROCAL_PI) * alAoFactor * uGiIntensity;
  vec3 alDirectFallbackDiff = reflectedLight.indirectDiffuse * 0.18 * alAoFactor;

  float alSpecOcc = mix(1.0, mix(0.28, 1.0, alContactAO), uContactAoStrength);
  reflectedLight.indirectSpecular *= alSpecOcc;
  reflectedLight.directDiffuse *= mix(1.0, mix(0.76, 1.0, alContactAO), uContactAoStrength);

  if (uSplitX > 0.001) {
    float alFragX = gl_FragCoord.x / max(uResolution.x, 1.0);
    float alRightMask = step(uSplitX, alFragX);
    reflectedLight.indirectDiffuse = mix(alDirectFallbackDiff, alFullIndirectDiff, alRightMask);
    reflectedLight.indirectSpecular *= mix(0.25, 1.0, alRightMask);
    float alLine = 1.0 - smoothstep(0.0, 1.5 / max(uResolution.x, 1.0), abs(alFragX - uSplitX));
    totalEmissiveRadiance += vec3(0.95, 0.82, 0.52) * alLine * 0.85;
  } else {
    reflectedLight.indirectDiffuse = alFullIndirectDiff;
  }
}
`;
    } else if (giMode === 'volume') {
      giInject = /* glsl */ `
#include <lights_fragment_end>
{
  vec3 alCubeIrr = alSampleAmbientCube(
    uGiCubeStacked, vAlWorldPos, alWorldBumpN,
    uGiProbeMin, uGiProbeMax, uGiCubeDimZ
  );
  float alVertAO = mix(1.0, vAlContactAO.r, uContactAoStrength);
  float alVertWarm = vAlContactAO.b * uContactAoStrength;
  vec3 alWarmBounce = vec3(1.12, 0.90, 0.66) * (alVertWarm * 0.28);

  vec3 alFullIndirectDiff = (alCubeIrr + alWarmBounce) * (diffuseColor.rgb * (1.0 - metalnessFactor) * RECIPROCAL_PI) * alVertAO * uGiIntensity;
  vec3 alDirectFallbackDiff = reflectedLight.indirectDiffuse * 0.18 * alVertAO;

  reflectedLight.indirectSpecular *= mix(1.0, mix(0.22, 1.0, vAlContactAO.r), uContactAoStrength);
  reflectedLight.directDiffuse *= mix(1.0, mix(0.72, 1.0, vAlContactAO.r), uContactAoStrength);

  if (uSplitX > 0.001) {
    float alFragX = gl_FragCoord.x / max(uResolution.x, 1.0);
    float alRightMask = step(uSplitX, alFragX);
    reflectedLight.indirectDiffuse = mix(alDirectFallbackDiff, alFullIndirectDiff, alRightMask);
    reflectedLight.indirectSpecular *= mix(0.25, 1.0, alRightMask);
    float alLine = 1.0 - smoothstep(0.0, 1.5 / max(uResolution.x, 1.0), abs(alFragX - uSplitX));
    totalEmissiveRadiance += vec3(0.95, 0.82, 0.52) * alLine * 0.85;
  } else {
    reflectedLight.indirectDiffuse = alFullIndirectDiff;
  }
}
`;
    } else {
      giInject = /* glsl */ `
#include <lights_fragment_end>
{
  float alVertAO = mix(1.0, vAlContactAO.r, uContactAoStrength);
  reflectedLight.indirectDiffuse *= alVertAO * uGiIntensity;
  reflectedLight.indirectSpecular *= mix(1.0, mix(0.30, 1.0, vAlContactAO.r), uContactAoStrength);
  if (uSplitX > 0.001) {
    float alFragX = gl_FragCoord.x / max(uResolution.x, 1.0);
    float alRightMask = step(uSplitX, alFragX);
    reflectedLight.indirectDiffuse *= mix(0.18, 1.0, alRightMask);
    float alLine = 1.0 - smoothstep(0.0, 1.5 / max(uResolution.x, 1.0), abs(alFragX - uSplitX));
    totalEmissiveRadiance += vec3(0.95, 0.82, 0.52) * alLine * 0.85;
  }
}
`;
    }

    // Wet-patch planar reflection blend via Schlick Fresnel
    const planarReflectInject = /* glsl */ `
if (alWaterMask > 0.005 && uHasPlanarReflect > 0.5) {
  vec2 alReflUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  alReflUv += alRippleN.xz * (0.024 * alWaterMask);
  vec3 alReflCol = texture2D(tPlanarReflect, clamp(alReflUv, vec2(0.002), vec2(0.998))).rgb;
  vec3 alViewW = normalize(cameraPosition - vAlWorldPos);
  float alFresnel = 0.02 + 0.98 * pow(clamp(1.0 - max(dot(alWorldBumpN, alViewW), 0.0), 0.0, 1.0), 5.0);
  float alReflMix = clamp((0.18 + 0.82 * alFresnel) * alWaterMask * uWetStrength, 0.0, 0.92);
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, alReflCol, alReflMix);
}
`;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `${giInject}\n${planarReflectInject}`
    );

    mat.userData.afterlight.shader = shader;
  };

  mat.userData.afterlight = {
    uniforms,
    giMode,
    antiTile,
    opts,
    bindGIBake(bake) {
      if (!bake) return;
      if (bake.skyTexture) uniforms.uGiSky.value = bake.skyTexture;
      if (bake.bounceTexture) uniforms.uGiBounce.value = bake.bounceTexture;
      if (bake.dirTexture) uniforms.uGiDirV2.value = bake.dirTexture;
      if (bake.volumeCube) {
        uniforms.uGiCubeStacked.value = bake.volumeCube.stackedTexture;
        uniforms.uGiProbeMin.value.copy(bake.volumeCube.probeMin);
        uniforms.uGiProbeMax.value.copy(bake.volumeCube.probeMax);
        uniforms.uGiCubeDimZ.value = bake.volumeCube.dims[2];
      }
    },
    setPlanarReflect(tex) {
      uniforms.tPlanarReflect.value = tex ?? getDummyTex2D();
      uniforms.uHasPlanarReflect.value = tex ? 1.0 : 0.0;
    },
    setWetPatches(patches) {
      const list = Array.isArray(patches) ? patches : [];
      uniforms.uWetCount.value = Math.min(8, list.length);
      for (let i = 0; i < 8; i++) {
        const p = list[i];
        if (p) uniforms.uWetPatches.value[i].set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 1, p[3] ?? 1);
      }
    },
  };

  return mat;
}

/**
 * Convenience batch updater to sync shared uniforms across all Afterlight materials each frame.
 */
export function updateAfterlightMaterials(materials, state = {}) {
  if (!materials) return;
  const list = Array.isArray(materials) ? materials : [materials];
  for (let i = 0; i < list.length; i++) {
    const u = list[i]?.userData?.afterlight?.uniforms;
    if (!u) continue;
    if (state.time !== undefined) u.uTime.value = state.time;
    if (state.giIntensity !== undefined) u.uGiIntensity.value = state.giIntensity;
    if (state.splitX !== undefined) u.uSplitX.value = state.splitX;
    if (state.wetStrength !== undefined) u.uWetStrength.value = state.wetStrength;
    if (state.roundEdgeRadius !== undefined) u.uRoundEdgeRadius.value = state.roundEdgeRadius;
    if (state.width !== undefined && state.height !== undefined) {
      u.uResolution.value.set(state.width, state.height);
    }
  }
}
