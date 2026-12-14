// KOMOREBI v2 — Coplanar Oblique-Clipped Planar Mirror Water + Beer-Lambert Clarity
// Shared Y = 0.00 water plane for both the Sunken Onsen Thermal Pool and Courtyard Mirror Koi Pond.
// Features HalfFloat planar reflections, Schlick Fresnel, translucent Beer-Lambert depth absorption
// (revealing real 3D swimming Blender koi_fish.glb & submerged basalt steps!), concentric ripples,
// Voronoi caustics, and 6-face C++ GI v2 Ambient Cube indirect lighting.

import * as THREE from 'three';
import { GLSL_SAMPLE_AMBIENT_CUBE } from '../tools/gi-baker/gi_loader_v2.js';
import { LAYOUT, SUN_CONFIG } from './config.js';

const MAX_RIPPLES = 16;

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

const WATER_VERT = /* glsl */ `
uniform mat4 uTextureMatrix;
out vec4 vProjUv;
out vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vProjUv = uTextureMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATER_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;

uniform sampler2D tReflection;
uniform float uTime;
uniform vec3  uSunDir;
uniform vec3  uSunRadiance;
uniform vec3  uSunTint;
uniform vec4  uRipples[${MAX_RIPPLES}];
uniform float uPlanarEnabled;
uniform float uIsPool;
uniform float uGiIntensity;
uniform float uSplitX;
uniform vec2  uResolution;
uniform float uHasCube;

${GLSL_SAMPLE_AMBIENT_CUBE}

in vec4 vProjUv;
in vec3 vWorldPos;
out vec4 fragColor;

float wHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 wHash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float wNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
    mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float wFbm(vec2 p) {
  float v = 0.62 * wNoise(p);
  p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.1 + vec2(9.2, 13.4);
  return v + 0.38 * wNoise(p);
}

float voronoiCaustic(vec2 uv, float t) {
  vec2 n = floor(uv);
  vec2 f = fract(uv);
  float md1 = 8.0, md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = wHash2(n + g);
      o = 0.5 + 0.42 * sin(t * 1.15 + 6.28318 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md1) { md2 = md1; md1 = d; }
      else if (d < md2) { md2 = d; }
    }
  }
  float edge = sqrt(md2) - sqrt(md1);
  return pow(clamp(1.0 - smoothstep(0.0, 0.34, edge), 0.0, 1.0), 1.9);
}

vec3 fallbackSkyRefl(vec3 R, vec3 L) {
  float h = clamp(R.y, 0.0, 1.0);
  vec3 sky = mix(vec3(0.95, 0.72, 0.48), vec3(0.22, 0.42, 0.86), pow(h, 0.55));
  sky += vec3(1.5, 0.95, 0.45) * pow(max(dot(R, L), 0.0), 20.0);
  return sky;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec2 xz = vWorldPos.xz;
  float t = uTime;

  // 1. Calm gentle FBM micro-capillary ripples (2-octave fast analytic-grade surface!)
  float eps = 0.045;
  float wScale = uIsPool > 0.5 ? 2.6 : 1.55;
  vec2 drift = vec2(t * 0.14, -t * 0.10);
  float h0 = wFbm(xz * wScale + drift);
  float hx = wFbm((xz + vec2(eps, 0.0)) * wScale + drift);
  float hz = wFbm((xz + vec2(0.0, eps)) * wScale + drift);
  vec2 grad = vec2(hx - h0, hz - h0) / eps * (uIsPool > 0.5 ? 0.024 : 0.018);

  // 2. Concentric expanding ripples (bamboo kakehi overflow, koi wakes, raindrops, wading!)
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 rp = uRipples[i];
    float age = t - rp.z;
    if (age > 0.0 && age < 4.5 && rp.w > 0.01) {
      vec2 d = xz - rp.xy;
      float dist = length(d);
      float ringR = age * 0.85;
      float diff = dist - ringR;
      float env = exp(-diff * diff * 26.0) * exp(-age * 1.05) * smoothstep(0.0, 0.08, age);
      float wave = sin(diff * 25.0) * env * rp.w * 0.105;
      grad += (d / max(dist, 0.002)) * wave;
    }
  }

  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  float NoV = max(dot(N, V), 0.001);

  // 3. C++ GI v2 6-Face Ambient Cube indirect irradiance (obeys GI wipe uSplitX!)
  vec3 giIrr = vec3(0.32, 0.30, 0.28);
  if (uHasCube > 0.5) {
    giIrr = sampleGIAmbientCube(vWorldPos + vec3(0.0, 0.18, 0.0), N);
  }
  float fragX = gl_FragCoord.x / max(uResolution.x, 1.0);
  float giMask = uSplitX > 0.001 ? step(uSplitX, fragX) : 1.0;
  vec3 indirectLit = mix(vec3(0.04, 0.045, 0.055), giIrr * 0.31831 * uGiIntensity, giMask);

  // 4. Real-Time Oblique-Clipped Planar Mirror Reflection (5-tap soft micro-ripple anti-aliased lookup!)
  vec3 R = reflect(-V, N);
  vec3 reflCol;
  if (uPlanarEnabled > 0.5) {
    vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
    vec2 baseUv = projUv + grad * (uIsPool > 0.5 ? 0.14 : 0.11);
    vec2 blurStep = (uIsPool > 0.5 ? 1.8 : 1.1) / max(uResolution, vec2(1.0));
    vec3 c0 = max(texture(tReflection, clamp(baseUv, vec2(0.003), vec2(0.997))).rgb, vec3(0.0));
    vec3 c1 = max(texture(tReflection, clamp(baseUv + vec2( blurStep.x,  blurStep.y), vec2(0.003), vec2(0.997))).rgb, vec3(0.0));
    vec3 c2 = max(texture(tReflection, clamp(baseUv + vec2(-blurStep.x,  blurStep.y), vec2(0.003), vec2(0.997))).rgb, vec3(0.0));
    vec3 c3 = max(texture(tReflection, clamp(baseUv + vec2( blurStep.x, -blurStep.y), vec2(0.003), vec2(0.997))).rgb, vec3(0.0));
    vec3 c4 = max(texture(tReflection, clamp(baseUv + vec2(-blurStep.x, -blurStep.y), vec2(0.003), vec2(0.997))).rgb, vec3(0.0));
    reflCol = c0 * 0.40 + (c1 + c2 + c3 + c4) * 0.15;
  } else {
    reflCol = fallbackSkyRefl(R, L) * mix(0.28, 0.82, giMask);
  }
  // Restrained HDR reflection highlight rolloff + subtle mineral-slate attenuation on steaming bath
  reflCol = reflCol / (vec3(1.0) + reflCol * (uIsPool > 0.5 ? 0.55 : 0.26));
  if (uIsPool > 0.5) {
    reflCol *= vec3(0.46, 0.62, 0.60);
  }

  // 5. Beer-Lambert Spectral Depth Absorption & Submerged Mineral Caustics
  float depthMeters = uIsPool > 0.5 ? 0.82 : 0.44;
  float opticalPath = depthMeters / max(NoV, 0.28);
  // Pool: deep volcanic dark-jade mineral hot spring; Koi Pond: crystal-clear Kyoto turquoise-jade clarity!
  vec3 sigma = uIsPool > 0.5 ? vec3(2.45, 1.35, 1.55) : vec3(1.55, 0.86, 1.05);
  vec3 transmittance = exp(-sigma * opticalPath * 0.62);

  vec2 refrXz = xz + grad * 0.22;
  float caustic = voronoiCaustic(refrXz * 2.45, t * 0.68);

  vec3 scatterCol;
  if (uIsPool > 0.5) {
    // Rich steaming mineral dark volcanic jade-slate onsen bath water
    float edgeD = min(min(xz.x - (-3.4), 3.6 - xz.x), min(xz.y - (-6.8), -1.0 - xz.y));
    float wallAO = mix(0.42, 1.0, smoothstep(0.0, 0.78, edgeD));
    float shallowShelf = 1.0 - smoothstep(0.0, 0.85, edgeD);
    vec3 deepSlateJade = mix(vec3(0.016, 0.056, 0.052), vec3(0.028, 0.088, 0.078), shallowShelf);
    scatterCol = deepSlateJade * wallAO * (indirectLit * 1.18 + uSunRadiance * 0.028)
               + vec3(0.18, 0.36, 0.30) * caustic * 0.095 * wallAO * uSunTint;
  } else {
    // Clip cleanly to real organic pond banks (excluding NW/NE moss shelves -> ZERO glass-box wall seam!)
    float dOuter = min(min(xz.x - (-8.6), 8.6 - xz.x), min(xz.y - 3.62, 10.58 - xz.y));
    // Signed distance OUTSIDE NW (-8.6..-3.08, 2.0..5.42) & NE (4.58..8.6, 2.0..4.92) corner moss shelves
    float dNwShelf = max(xz.x - (-3.08), xz.y - 5.42);
    float dNeShelf = max(4.58 - xz.x, xz.y - 4.92);
    float dSwShelf = max(xz.x - (-4.38), 8.58 - xz.y);
    float dSeShelf = max(4.78 - xz.x, 7.58 - xz.y);
    float shoreD = min(dOuter, min(min(dNwShelf, dNeShelf), min(dSwShelf, dSeShelf)));
    if (shoreD < -0.06) discard;
    float shoreAO = mix(0.26, 1.0, smoothstep(-0.02, 1.05, shoreD));
    float shallowBank = 1.0 - smoothstep(0.0, 1.35, shoreD);
    vec3 pondTint = mix(vec3(0.012, 0.048, 0.048), vec3(0.026, 0.088, 0.076), shallowBank);
    scatterCol = pondTint * shoreAO * (indirectLit * 1.25 + uSunRadiance * 0.045)
               + vec3(0.48, 0.44, 0.26) * uSunTint * caustic * 0.135 * shoreAO;
  }

  // 6. Physically-Calibrated Schlick Fresnel (IOR 1.333, F0 = 0.02)
  float fresnel = 0.02 + 0.98 * pow(clamp(1.0 - NoV, 0.0, 1.0), 5.0);
  float reflWeight = uIsPool > 0.5
    ? clamp(fresnel * 0.46 + 0.04, 0.04, 0.44)
    : clamp(fresnel * 0.78 + 0.08, 0.08, 0.86);

  // Subtle GGX solar/lunar sparkle on wave crests
  vec3 H = normalize(V + L);
  float spec = pow(max(dot(N, H), 0.0), 340.0) * 1.55;
  vec3 sunGlint = uSunRadiance * uSunTint * spec * 0.18;

  // Pool: rich mineral dark-jade depth; Pond: physical Beer-Lambert water glazing OVER submerged koi & reflections!
  float absAlpha = 1.0 - dot(transmittance, vec3(0.333));
  float alpha = uIsPool > 0.5
    ? clamp(mix(0.89, 0.985, max(reflWeight, absAlpha * 0.85)), 0.87, 0.99)
    : clamp(mix(0.46, 0.92, max(reflWeight * 0.94, absAlpha * 0.62)), 0.44, 0.93);

  vec3 finalCol = mix(scatterCol, reflCol, reflWeight) + sunGlint;

  // Delicate shoreline / Torii-plinth meniscus highlight on koi pond
  if (uIsPool < 0.5) {
    float pL = length((xz - vec2(-1.60, 7.60)) / vec2(0.68, 0.62));
    float pR = length((xz - vec2( 1.60, 7.60)) / vec2(0.68, 0.62));
    float plinthRing = exp(-pow(min(pL, pR) - 1.0, 2.0) * 32.0) * (0.45 + 0.25 * sin(t * 2.2 + xz.x * 8.0));
    finalCol = mix(finalCol, vec3(0.76, 0.86, 0.84) * uSunTint, clamp(plinthRing * 0.22, 0.0, 0.24));
  }

  // Soft white splash ring where the interior tsukubai bamboo spout pours near NW pool corner
  if (uIsPool > 0.5) {
    float sd = length(xz - vec2(-3.28, -5.32));
    float ring = exp(-sd * sd * 24.0) * (0.35 + 0.25 * sin(t * 7.5 - sd * 22.0));
    finalCol = mix(finalCol, vec3(0.80, 0.88, 0.86), clamp(ring, 0.0, 0.44));
    alpha = max(alpha, clamp(ring * 1.2, 0.0, 0.85));
  }

  // Golden split-wipe hairline across water too
  if (uSplitX > 0.001) {
    float line = 1.0 - smoothstep(0.0, 1.5 / max(uResolution.x, 1.0), abs(fragX - uSplitX));
    finalCol += vec3(0.95, 0.82, 0.52) * line * 0.85;
  }

  fragColor = vec4(max(finalCol, vec3(0.0)), alpha);
}
`;

export function createKomorebiWater(renderer, scene, materials, opts = {}) {
  const isMobile = opts.isMobile ?? (typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  ));
  const { pool, pond, waterY } = LAYOUT;
  const drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawSize);

  const gl = renderer.getContext?.();
  const isWebGL2 = renderer.capabilities?.isWebGL2 ?? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);
  const halfFloatOk = gl
    ? (isWebGL2
        ? Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        : Boolean(gl.getExtension('EXT_color_buffer_half_float')))
    : true;
  const rtType = halfFloatOk ? THREE.HalfFloatType : THREE.UnsignedByteType;

  let qualityTier = opts.quality === 'ultra' ? 'ultra' : 'balanced';
  let maxDim = qualityTier === 'ultra' ? (isMobile ? 640 : 1024) : (isMobile ? 448 : 720);
  let reflScale = qualityTier === 'ultra' ? (isMobile ? 0.50 : 0.70) : (isMobile ? 0.34 : 0.40);
  const computeReflSize = (w, h) => {
    let rw = Math.max(128, Math.floor(w * reflScale));
    let rh = Math.max(128, Math.floor(h * reflScale));
    const m = Math.max(rw, rh);
    if (m > maxDim) {
      const k = maxDim / m;
      rw = Math.max(128, Math.floor(rw * k));
      rh = Math.max(128, Math.floor(rh * k));
    }
    return [rw, rh];
  };

  const resolveReflSamples = (tier) => {
    if (isMobile || tier !== 'ultra') return 0; // Balanced 60 FPS skips MSAA inside reflection RT (5-tap water filter softens ripples!)
    return Math.min(2, renderer.capabilities?.maxSamples ?? 0);
  };
  let curSamples = resolveReflSamples(qualityTier);
  const [reflW, reflH] = computeReflSize(drawSize.x, drawSize.y);
  const makeReflRT = (w, h, samples) => new THREE.WebGLRenderTarget(w, h, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples,
  });
  let reflRT = makeReflRT(reflW, reflH, curSamples);

  // Dummy 3D texture before GI v2 finishes loading
  const dummyCubeData = new Uint8Array(6 * 4).fill(64);
  const dummyCube = new THREE.Data3DTexture(dummyCubeData, 1, 1, 6);
  dummyCube.format = THREE.RGBAFormat;
  dummyCube.minFilter = THREE.LinearFilter;
  dummyCube.magFilter = THREE.LinearFilter;
  dummyCube.needsUpdate = true;

  const textureMatrix = new THREE.Matrix4();
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
  let rippleCursor = 0;
  let lastTime = 0;

  const sharedUniforms = {
    tReflection:    { value: reflRT.texture },
    uTextureMatrix: { value: textureMatrix },
    uTime:          { value: 0.0 },
    uSunDir:        { value: new THREE.Vector3(...SUN_CONFIG.sunDir).normalize() },
    uSunRadiance:   { value: new THREE.Vector3(...SUN_CONFIG.sunRadiance) },
    uSunTint:       { value: new THREE.Vector3(1.0, 0.86, 0.64) },
    uRipples:       { value: ripples },
    uPlanarEnabled: { value: 1.0 },
    uGiIntensity:   { value: 1.0 },
    uSplitX:        { value: 0.0 },
    uResolution:    { value: new THREE.Vector2(drawSize.x, drawSize.y) },
    uGiCubeStacked: { value: dummyCube },
    uGiProbeMin:    { value: new THREE.Vector3(...SUN_CONFIG.probeMin) },
    uGiProbeMax:    { value: new THREE.Vector3(...SUN_CONFIG.probeMax) },
    uGiCubeDimZ:    { value: SUN_CONFIG.probeDims[2] },
    uHasCube:       { value: 0.0 },
  };

  function makeWaterMaterial(isPool) {
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: {
        ...sharedUniforms,
        uIsPool: { value: isPool ? 1.0 : 0.0 },
      },
    });
  }

  // 1. Sunken Interior Onsen Bath Surface
  const poolW = pool.maxX - pool.minX;
  const poolD = pool.maxZ - pool.minZ;
  const poolGeo = new THREE.PlaneGeometry(poolW, poolD, 1, 1);
  poolGeo.rotateX(-Math.PI * 0.5);
  const poolMat = makeWaterMaterial(true);
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.name = 'OnsenPoolWater';
  poolMesh.position.set((pool.minX + pool.maxX) * 0.5, waterY, (pool.minZ + pool.maxZ) * 0.5);
  poolMesh.renderOrder = 2;
  scene.add(poolMesh);

  // 2. Exterior Courtyard Mirror Koi Pond Surface
  const pondW = pond.maxX - pond.minX;
  const pondD = pond.maxZ - pond.minZ;
  const pondGeo = new THREE.PlaneGeometry(pondW, pondD, 1, 1);
  pondGeo.rotateX(-Math.PI * 0.5);
  const pondMat = makeWaterMaterial(false);
  const pondMesh = new THREE.Mesh(pondGeo, pondMat);
  pondMesh.name = 'CourtyardKoiPondWater';
  pondMesh.position.set((pond.minX + pond.maxX) * 0.5, waterY, (pond.minZ + pond.maxZ) * 0.5);
  pondMesh.renderOrder = 4;
  scene.add(pondMesh);

  // Bind planar reflection target onto wet basalt deck puddles too!
  materials.setPlanarReflect(reflRT.texture);

  // Oblique-clipped planar mirror reflection camera (Three.js Water / Reflector math)
  const virtualCamera = new THREE.PerspectiveCamera();
  const reflectorWorldPos = new THREE.Vector3(0, waterY, 0);
  const cameraWorldPos = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPos = new THREE.Vector3(0, 0, -1);
  const clipPlane = new THREE.Vector4();
  const view = new THREE.Vector3();
  const target = new THREE.Vector3();
  const q = new THREE.Vector4();
  const normal = new THREE.Vector3(0, 1, 0);

  let enabled = true;
  let nextAutoDrip = 0.6;
  let frameCounter = 0;
  let hasRenderedOnce = false;
  const lastCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastCamQuat = new THREE.Quaternion();

  function setQuality(tier = 'balanced') {
    qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    maxDim = qualityTier === 'ultra' ? (isMobile ? 640 : 1024) : (isMobile ? 448 : 720);
    reflScale = qualityTier === 'ultra' ? (isMobile ? 0.50 : 0.70) : (isMobile ? 0.34 : 0.40);
    const nextSamples = resolveReflSamples(qualityTier);
    renderer.getDrawingBufferSize(drawSize);
    const [rw, rh] = computeReflSize(drawSize.x, drawSize.y);
    if (nextSamples !== curSamples) {
      const oldRT = reflRT;
      curSamples = nextSamples;
      reflRT = makeReflRT(rw, rh, curSamples);
      sharedUniforms.tReflection.value = reflRT.texture;
      if (enabled) materials.setPlanarReflect(reflRT.texture);
      oldRT.dispose();
    } else if (reflRT.width !== rw || reflRT.height !== rh) {
      reflRT.setSize(rw, rh);
    }
    hasRenderedOnce = false;
  }

  function invalidate() {
    hasRenderedOnce = false;
  }

  function addRipple(x, z, strength = 0.7) {
    ripples[rippleCursor].set(x, z, lastTime, strength);
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
  }

  function bindGIBake(giBake) {
    if (!giBake?.volumeCube) return;
    sharedUniforms.uGiCubeStacked.value = giBake.volumeCube.stackedTexture;
    sharedUniforms.uGiProbeMin.value.copy(giBake.volumeCube.probeMin);
    sharedUniforms.uGiProbeMax.value.copy(giBake.volumeCube.probeMax);
    sharedUniforms.uGiCubeDimZ.value = giBake.volumeCube.dims[2];
    sharedUniforms.uHasCube.value = 1.0;
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    sharedUniforms.uPlanarEnabled.value = enabled ? 1.0 : 0.0;
    materials.setPlanarReflect(enabled ? reflRT.texture : null);
    hasRenderedOnce = false;
  }

  function setSize(w, h) {
    const [rw, rh] = computeReflSize(w, h);
    if (reflRT.width !== rw || reflRT.height !== rh) {
      reflRT.setSize(rw, rh);
      hasRenderedOnce = false;
    }
    sharedUniforms.uResolution.value.set(w, h);
  }

  function update(time, state = {}) {
    lastTime = time;
    sharedUniforms.uTime.value = time;
    if (state.giIntensity !== undefined) sharedUniforms.uGiIntensity.value = state.giIntensity;
    if (state.splitX !== undefined) sharedUniforms.uSplitX.value = state.splitX;

    // Periodic gentle ripples near pool spout & random koi pond water drips
    if (time >= nextAutoDrip) {
      nextAutoDrip = time + 0.85 + Math.random() * 0.9;
      addRipple(-3.28 + (Math.random() - 0.5) * 0.14, -5.32 + (Math.random() - 0.5) * 0.14, 0.52);
      if (Math.random() < 0.65) {
        addRipple((Math.random() - 0.5) * 9.0, 4.4 + Math.random() * 5.2, 0.34);
      }
    }
  }

  function renderReflection(camera, hideList = [], force = false) {
    if (!enabled) return;
    camera.updateMatrixWorld();
    cameraWorldPos.setFromMatrixPosition(camera.matrixWorld);
    // Only reflect when viewer is above the water plane
    if (cameraWorldPos.y <= waterY + 0.02) return;

    frameCounter++;
    if (!force && hasRenderedOnce && qualityTier !== 'ultra') {
      const movedSq = lastCamPos.distanceToSquared(cameraWorldPos);
      const rotDelta = 1.0 - Math.abs(lastCamQuat.dot(camera.quaternion));
      const camChanged = movedSq > (0.005 * 0.005) || rotDelta > 0.000015;
      // Balanced 60 FPS cadence: max every 2nd frame while moving, every 4th frame when still
      if (camChanged) {
        if ((frameCounter % 2) !== 0) return;
      } else {
        if ((frameCounter % 4) !== 0) return;
      }
    }
    hasRenderedOnce = true;
    lastCamPos.copy(cameraWorldPos);
    lastCamQuat.copy(camera.quaternion);

    view.subVectors(reflectorWorldPos, cameraWorldPos);
    if (view.dot(normal) > 0) return;

    view.reflect(normal).negate();
    view.add(reflectorWorldPos);

    rotationMatrix.extractRotation(camera.matrixWorld);
    lookAtPos.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPos);

    target.subVectors(reflectorWorldPos, lookAtPos);
    target.reflect(normal).negate();
    target.add(reflectorWorldPos);

    virtualCamera.position.copy(view);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
    virtualCamera.lookAt(target);

    virtualCamera.far = camera.far;
    virtualCamera.near = camera.near;
    virtualCamera.fov = camera.fov;
    virtualCamera.aspect = camera.aspect;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    // Texture projection matrix for main camera -> reflection UV lookup
    textureMatrix.copy(BIAS_MATRIX);
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Oblique near-plane clipping right at Y = waterY so underwater geometry never leaks into mirror!
    const reflectPlane = new THREE.Plane(normal, -waterY);
    reflectPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
    clipPlane.set(reflectPlane.normal.x, reflectPlane.normal.y, reflectPlane.normal.z, reflectPlane.constant);

    const proj = virtualCamera.projectionMatrix;
    q.x = (Math.sign(clipPlane.x) + proj.elements[8]) / proj.elements[0];
    q.y = (Math.sign(clipPlane.y) + proj.elements[9]) / proj.elements[5];
    q.z = -1.0;
    q.w = (1.0 + proj.elements[10]) / proj.elements[14];
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
    proj.elements[2]  = clipPlane.x;
    proj.elements[6]  = clipPlane.y;
    proj.elements[10] = clipPlane.z + 1.0 - 0.002;
    proj.elements[14] = clipPlane.w;

    const prevVis = [];
    poolMesh.visible = false;
    pondMesh.visible = false;
    for (let i = 0; i < hideList.length; i++) {
      const obj = hideList[i];
      if (!obj) continue;
      prevVis.push([obj, obj.visible]);
      obj.visible = false;
    }

    const prevTarget = renderer.getRenderTarget();
    const prevTone = renderer.toneMapping;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;

    // Unbind reflRT from wet basalt deck puddles during reflection capture to avoid WebGL2 feedback loop!
    materials.setPlanarReflect(null);

    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(reflRT);
    renderer.clear();
    renderer.render(scene, virtualCamera);

    renderer.setRenderTarget(prevTarget);
    renderer.toneMapping = prevTone;
    renderer.shadowMap.autoUpdate = prevShadowAuto;

    // Restore planar reflection texture for main pass wet puddles
    materials.setPlanarReflect(reflRT.texture);

    poolMesh.visible = true;
    pondMesh.visible = true;
    for (let i = 0; i < prevVis.length; i++) {
      prevVis[i][0].visible = prevVis[i][1];
    }
  }

  function setSunTint(rgb) {
    if (Array.isArray(rgb) && rgb.length >= 3) {
      sharedUniforms.uSunTint.value.set(rgb[0], rgb[1], rgb[2]);
    }
  }

  return {
    poolMesh,
    pondMesh,
    get reflRT() { return reflRT; },
    addRipple,
    bindGIBake,
    setEnabled,
    setQuality,
    invalidate,
    setSize,
    setSunTint,
    update,
    renderReflection,
  };
}
