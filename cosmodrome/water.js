// cosmodrome/water.js — High-Res MSAA Planar Mirror Reflections for the Flooded Flame Trench
// & Hangar Floor Skylight Puddles!
// Features:
//   - Dedicated oblique-clipped 4x MSAA HalfFloat HDR planar reflection at Y = trenchWaterY (-0.34m)
//   - Oily dark mirror surface with restrained thin-film hydraulic oil-sheen iridescence,
//     organic curb-edge damp feathering, concentric skylight drip ripples & Schlick Fresnel reflections
//     of the gleaming white/orange orbital booster, 5 titanium engine bells & golden skylight vault!
//   - ZERO loud caustics — purely authentic dark industrial mirror water!
//   - Lightweight secondary planar reflection pass at Y = 0.0 for floor rainwater puddles under the breach!

import * as THREE from 'three';
import { GLSL_SAMPLE_AMBIENT_CUBE } from '../tools/gi-baker/gi_loader_v2.js';
import { COSMODROME_LAYOUT, SUN_DIR } from './layout.js';

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

const TRENCH_WATER_VERT = /* glsl */ `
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

const TRENCH_WATER_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;

uniform sampler2D tReflection;
uniform float uTime;
uniform vec3  uSunDir;
uniform float uPlanarEnabled;
uniform float uGiIntensity;
uniform float uSplitX;
uniform vec2  uResolution;
uniform float uHasCube;
uniform vec4  uTrenchBounds; // [minX, maxX, minZ, maxZ]

${GLSL_SAMPLE_AMBIENT_CUBE}

in vec4 vProjUv;
in vec3 vWorldPos;
out vec4 fragColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 hash42(vec2 p) {
  vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  p4 += dot(p4, p4.wzxy + 33.33);
  return fract((p4.xxyz + p4.yzzw) * p4.zywx);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm2(vec2 p) {
  float v = 0.62 * noise2(p);
  p = mat2(0.80, 0.60, -0.60, 0.80) * p * 2.05 + vec2(11.3, 19.7);
  return v + 0.38 * noise2(p);
}

// Restrained thin-film hydraulic oil iridescence spectrum (real photographic kerosene/oil slick!)
vec3 oilThinFilm(float phase) {
  vec3 c = 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.00, 0.33, 0.67)));
  // Desaturate into authentic dark slate-violet / teal / amber kerosene sheen
  return mix(vec3(0.18, 0.22, 0.24), c * vec3(0.42, 0.50, 0.54), 0.55);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec2 xz = vWorldPos.xz;
  float t = uTime;

  // 1. Ultra-calm obsidian mirror capillary micro-ripples + periodic skylight roof drips!
  float eps = 0.05;
  vec2 drift = vec2(t * 0.08, -t * 0.06);
  float h0 = fbm2(xz * 1.25 + drift);
  float hx = fbm2((xz + vec2(eps, 0.0)) * 1.25 + drift);
  float hz = fbm2((xz + vec2(0.0, eps)) * 1.25 + drift);
  vec2 grad = vec2(hx - h0, hz - h0) / eps * 0.0062;

  // Periodic expanding concentric skylight water-drip rings under the open roof breach
  vec2 cell = floor(xz * 0.55);
  vec2 local = fract(xz * 0.55) - 0.5;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 c = cell + vec2(float(dx), float(dy));
      vec4 h = hash42(c + vec2(19.4, 7.3));
      if (h.x < 0.62) continue; // Sparse authentic hangar ceiling drips!
      float phase = fract(t * (0.22 + h.z * 0.12) + h.w);
      vec2 center = vec2(float(dx), float(dy)) + (h.xy - 0.5) * 0.58;
      vec2 diff = local - center;
      float dist = length(diff);
      float ringR = phase * 0.52;
      float env = exp(-abs(dist - ringR) * 28.0) * (1.0 - phase) * smoothstep(0.0, 0.06, phase);
      float wave = sin((dist - ringR) * 44.0) * env * 0.032;
      grad += (diff / max(dist, 0.015)) * wave;
    }
  }

  vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
  float NoV = max(dot(N, V), 0.001);

  // 2. C++ GI v2 6-Face Ambient Cube indirect lighting (respects live GI Split Wipe!)
  vec3 giIrr = vec3(0.24, 0.24, 0.26);
  if (uHasCube > 0.5) {
    giIrr = sampleGIAmbientCube(vWorldPos + vec3(0.0, 0.22, 0.0), N);
  }
  float fragX = gl_FragCoord.x / max(uResolution.x, 1.0);
  float giMask = uSplitX > 0.001 ? step(uSplitX, fragX) : 1.0;
  vec3 indirectLit = mix(vec3(0.025, 0.03, 0.04), giIrr * 0.31831 * uGiIntensity, giMask);

  // 3. Organic oil-slick swirl patches floating on the flooded flame trench
  vec2 swirlUv = xz * 0.34 + vec2(fbm2(xz * 0.55 + vec2(1.2, -3.4)), fbm2(xz * 0.55 + vec2(-4.1, 2.6))) * 0.95;
  float oilPatch = smoothstep(0.46, 0.72, fbm2(swirlUv + vec2(t * 0.012, -t * 0.008)));
  float filmThick = fbm2(swirlUv * 2.2) * 1.45 + (1.0 - NoV) * 0.85;
  vec3 oilSheenCol = oilThinFilm(filmThick);

  // 4. Crisp High-Res MSAA Oblique-Clipped Planar Mirror Reflection!
  vec3 reflCol;
  if (uPlanarEnabled > 0.5) {
    vec2 projUv = vProjUv.xy / max(vProjUv.w, 0.0001);
    vec2 baseUv = projUv + grad * 0.095;
    vec2 px = 0.75 / max(uResolution, vec2(1.0));
    // Razor-sharp obsidian mirror reflection preserving nozzle bells, booster, crane & strobes!
    vec3 c0 = max(texture(tReflection, clamp(baseUv, vec2(0.002), vec2(0.998))).rgb, vec3(0.0));
    vec3 c1 = max(texture(tReflection, clamp(baseUv + vec2( px.x,  px.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0));
    vec3 c2 = max(texture(tReflection, clamp(baseUv + vec2(-px.x,  px.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0));
    vec3 c3 = max(texture(tReflection, clamp(baseUv + vec2( px.x, -px.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0));
    vec3 c4 = max(texture(tReflection, clamp(baseUv + vec2(-px.x, -px.y), vec2(0.002), vec2(0.998))).rgb, vec3(0.0));
    reflCol = c0 * 0.56 + (c1 + c2 + c3 + c4) * 0.11;
  } else {
    float h = clamp(reflect(-V, N).y, 0.0, 1.0);
    reflCol = mix(vec3(0.18, 0.17, 0.15), vec3(0.20, 0.34, 0.58), h) * mix(0.25, 0.75, giMask);
  }
  // Natural dark oil-water reflection clarity (booster, crane, hazard stripes & strobes gleam crisply!)
  reflCol = reflCol / (vec3(1.0) + reflCol * 0.09);
  reflCol *= mix(vec3(1.14, 1.16, 1.18), mix(vec3(1.08), oilSheenCol * 1.85, 0.34), oilPatch);

  // 5. Deep Dark Murky Industrial Basin Absorption + Organic Edge Curb Feathering (ZERO loud caustics!)
  float edgeX = min(xz.x - uTrenchBounds.x, uTrenchBounds.y - xz.x);
  float edgeZ = min(xz.y - uTrenchBounds.z, uTrenchBounds.w - xz.y);
  float edgeDist = min(edgeX, edgeZ);
  float edgeNoise = (fbm2(xz * 2.1 + vec2(4.7, -2.3)) - 0.5) * 0.16;
  float wallAO = mix(0.42, 1.0, smoothstep(0.0, 0.90, edgeDist + edgeNoise));
  float edgeFeather = smoothstep(0.0, 0.24, edgeDist + edgeNoise * 0.45);

  // Deep petrol-obsidian submerged concrete tint with tight wall contact AO
  vec3 murkyBase = vec3(0.008, 0.012, 0.016) * (indirectLit * 1.45 + vec3(0.018)) * wallAO;
  // Subtle oil sheen diffuse glow only where grazing angle & GI hit oil patches
  vec3 oilTint = oilSheenCol * oilPatch * (indirectLit * 0.34 + vec3(0.012)) * (0.40 + 0.60 * (1.0 - NoV));

  // 6. Physically-Calibrated Schlick Fresnel with tight dark contact falloff along trench walls!
  float f0 = mix(0.085, 0.14, oilPatch);
  float fresnel = f0 + (1.0 - f0) * pow(clamp(1.0 - NoV, 0.0, 1.0), 3.4);
  float contactFade = mix(0.68, 1.0, smoothstep(0.0, 0.55, edgeDist));
  float reflMix = clamp((fresnel * 0.94 + 0.32) * contactFade, 0.24, 0.98);

  // Crisp solar specular sparkle on micro-ripples where skylight beams strike water
  vec3 H = normalize(V + L);
  float spec = pow(max(dot(N, H), 0.0), 420.0) * 1.35;
  vec3 sunGlint = vec3(1.8, 1.35, 0.82) * spec * smoothstep(-8.0, 12.0, xz.y);

  vec3 finalCol = mix(murkyBase + oilTint, reflCol, reflMix) + sunGlint;

  // Golden split-wipe hairline across flame trench water too
  if (uSplitX > 0.001) {
    float line = 1.0 - smoothstep(0.0, 1.5 / max(uResolution.x, 1.0), abs(fragX - uSplitX));
    finalCol += vec3(0.95, 0.82, 0.52) * line * 0.85;
  }

  float alpha = mix(0.76, 0.985, clamp(max(reflMix, edgeFeather), 0.0, 1.0));
  fragColor = vec4(max(finalCol, vec3(0.0)), alpha);
}
`;

const FLIP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FLIP_BLUR_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tRaw;
  uniform vec2 uTexel;
  varying vec2 vUv;

  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    vec3 c  = texture2D(tRaw, uv).rgb * 0.38;
    c += texture2D(tRaw, clamp(uv + vec2(0.0,  uTexel.y * 1.25), vec2(0.002), vec2(0.998))).rgb * 0.19;
    c += texture2D(tRaw, clamp(uv - vec2(0.0,  uTexel.y * 1.25), vec2(0.002), vec2(0.998))).rgb * 0.19;
    c += texture2D(tRaw, clamp(uv + vec2(uTexel.x * 1.1, 0.0),   vec2(0.002), vec2(0.998))).rgb * 0.12;
    c += texture2D(tRaw, clamp(uv - vec2(uTexel.x * 1.1, 0.0),   vec2(0.002), vec2(0.998))).rgb * 0.12;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  }
`;

function configureTrenchMirrorCamera(virtualCamera, mainCamera, waterY, outTextureMatrix) {
  const normal = new THREE.Vector3(0, 1, 0);
  const reflectorWorldPos = new THREE.Vector3(0, waterY, 0);
  const cameraWorldPos = new THREE.Vector3().setFromMatrixPosition(mainCamera.matrixWorld);
  const rotationMatrix = new THREE.Matrix4().extractRotation(mainCamera.matrixWorld);

  const view = new THREE.Vector3().subVectors(reflectorWorldPos, cameraWorldPos);
  view.reflect(normal).negate().add(reflectorWorldPos);

  const lookAtPos = new THREE.Vector3(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPos);
  const target = new THREE.Vector3().subVectors(reflectorWorldPos, lookAtPos);
  target.reflect(normal).negate().add(reflectorWorldPos);

  virtualCamera.position.copy(view);
  virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
  virtualCamera.lookAt(target);
  virtualCamera.far = mainCamera.far;
  virtualCamera.near = mainCamera.near;
  virtualCamera.fov = mainCamera.fov;
  virtualCamera.aspect = mainCamera.aspect;
  virtualCamera.updateMatrixWorld(true);
  virtualCamera.projectionMatrix.copy(mainCamera.projectionMatrix);

  // Compute projective reflection UV matrix BEFORE oblique near-plane clip!
  outTextureMatrix.copy(BIAS_MATRIX);
  outTextureMatrix.multiply(virtualCamera.projectionMatrix);
  outTextureMatrix.multiply(virtualCamera.matrixWorldInverse);

  // Oblique near-plane clipping strictly at y >= waterY (zero sub-surface geometry bleed!)
  const reflectPlane = new THREE.Plane(normal, -waterY);
  reflectPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
  const clipPlane = new THREE.Vector4(
    reflectPlane.normal.x,
    reflectPlane.normal.y,
    reflectPlane.normal.z,
    reflectPlane.constant
  );
  const proj = virtualCamera.projectionMatrix;
  const q = new THREE.Vector4(
    (Math.sign(clipPlane.x) + proj.elements[8]) / proj.elements[0],
    (Math.sign(clipPlane.y) + proj.elements[9]) / proj.elements[5],
    -1.0,
    (1.0 + proj.elements[10]) / proj.elements[14]
  );
  clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
  proj.elements[2]  = clipPlane.x;
  proj.elements[6]  = clipPlane.y;
  proj.elements[10] = clipPlane.z + 1.0 - 0.002;
  proj.elements[14] = clipPlane.w;
}

function configureFloorMirrorCamera(mirrorCam, mainCamera, waterY) {
  const forward = new THREE.Vector3();
  const target = new THREE.Vector3();
  mirrorCam.fov = mainCamera.fov;
  mirrorCam.aspect = mainCamera.aspect;
  mirrorCam.near = mainCamera.near;
  mirrorCam.far = mainCamera.far;

  mirrorCam.position.set(
    mainCamera.position.x,
    2.0 * waterY - mainCamera.position.y,
    mainCamera.position.z
  );
  mainCamera.getWorldDirection(forward);
  target.set(
    mirrorCam.position.x + forward.x * 10.0,
    mirrorCam.position.y - forward.y * 10.0,
    mirrorCam.position.z + forward.z * 10.0
  );
  mirrorCam.up.set(0, 1, 0);
  mirrorCam.lookAt(target);
  mirrorCam.updateMatrixWorld(true);
  mirrorCam.updateProjectionMatrix();

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -waterY + 0.015);
  const camPlane = clipPlane.clone().applyMatrix4(mirrorCam.matrixWorldInverse);
  const cVec = new THREE.Vector4(camPlane.normal.x, camPlane.normal.y, camPlane.normal.z, camPlane.constant);
  const proj = mirrorCam.projectionMatrix;
  const e = proj.elements;
  const qVec = new THREE.Vector4(
    (Math.sign(cVec.x) + e[8]) / e[0],
    (Math.sign(cVec.y) + e[9]) / e[5],
    -1.0,
    (1.0 + e[10]) / e[14]
  );
  const scaleClip = 2.0 / cVec.dot(qVec);
  e[2]  = cVec.x * scaleClip;
  e[6]  = cVec.y * scaleClip;
  e[10] = cVec.z * scaleClip + 1.0;
  e[14] = cVec.w * scaleClip;
}

export function createCosmodromeWater(renderer, opts = {}) {
  const isMobile = opts.isMobile ?? (typeof window !== 'undefined' && (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  ));
  let qualityTier = opts.quality === 'ultra' ? 'ultra' : 'balanced';
  const L = COSMODROME_LAYOUT;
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

  const clampScaled = (w, h, scale, minDim, maxDim) => {
    let rw = Math.max(minDim, Math.floor(w * scale));
    let rh = Math.max(minDim, Math.floor(h * scale));
    const m = Math.max(rw, rh);
    if (m > maxDim) {
      const k = maxDim / m;
      rw = Math.max(minDim, Math.floor(rw * k));
      rh = Math.max(minDim, Math.floor(rh * k));
    }
    return [rw, rh];
  };

  const getSpecsForTier = (tier) => {
    const u = tier === 'ultra';
    return {
      trenchScale: u ? (isMobile ? 0.50 : 0.72) : (isMobile ? 0.30 : 0.35),
      trenchMax:   u ? (isMobile ? 640  : 1280) : (isMobile ? 448  : 720),
      trenchMsaa:  (!isMobile && u) ? Math.min(2, renderer.capabilities?.maxSamples ?? 0) : 0,
      floorScale:  u ? (isMobile ? 0.35 : 0.45) : (isMobile ? 0.25 : 0.30),
      floorMax:    u ? (isMobile ? 448  : 896)  : (isMobile ? 320  : 448),
    };
  };
  let curSpecs = getSpecsForTier(qualityTier);

  // 1. Planar Mirror Target for the Flooded Flame Trench (Y = -0.34m)
  let [trenchW, trenchH] = clampScaled(drawSize.x, drawSize.y, curSpecs.trenchScale, 128, curSpecs.trenchMax);
  const makeTrenchRT = (w, h, samples) => new THREE.WebGLRenderTarget(w, h, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: true,
    stencilBuffer: false,
    samples,
  });
  let trenchRT = makeTrenchRT(trenchW, trenchH, curSpecs.trenchMsaa);

  // 2. Planar Mirror Target + Y-Flip for Hangar Floor Skylight Puddles (Y = 0.0)
  let [floorW, floorH] = clampScaled(drawSize.x, drawSize.y, curSpecs.floorScale, 128, curSpecs.floorMax);
  const makeFloorRT = (w, h, withDepth) => new THREE.WebGLRenderTarget(w, h, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: withDepth,
    stencilBuffer: false,
    samples: 0,
  });
  const floorRawRT = makeFloorRT(floorW, floorH, true);
  const floorOutRT = makeFloorRT(floorW, floorH, false);

  const flipGeo = new THREE.PlaneGeometry(2, 2);
  const flipMat = new THREE.ShaderMaterial({
    uniforms: {
      tRaw: { value: floorRawRT.texture },
      uTexel: { value: new THREE.Vector2(1 / floorW, 1 / floorH) },
    },
    vertexShader: FLIP_VERT,
    fragmentShader: FLIP_BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const flipScene = new THREE.Scene();
  const flipMesh = new THREE.Mesh(flipGeo, flipMat);
  flipMesh.frustumCulled = false;
  flipScene.add(flipMesh);
  const flipCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Dummy 3D cube texture until C++ GI v2 volumeCube binds
  const dummyCube = new THREE.Data3DTexture(new Uint8Array(6 * 4).fill(64), 1, 1, 6);
  dummyCube.format = THREE.RGBAFormat;
  dummyCube.needsUpdate = true;

  const textureMatrix = new THREE.Matrix4();
  const mirrorCam = new THREE.PerspectiveCamera();

  // Flooded Flame Trench Water Mesh (Y = trenchWaterY = -0.34m)
  const trenchSpanX = L.trenchHalfW * 2.0;
  const trenchSpanZ = L.trenchMaxZ - L.trenchMinZ;
  const trenchCenterZ = (L.trenchMinZ + L.trenchMaxZ) * 0.5;
  const waterGeo = new THREE.PlaneGeometry(trenchSpanX, trenchSpanZ, 1, 1);
  waterGeo.rotateX(-Math.PI * 0.5);

  const waterMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      tReflection:    { value: trenchRT.texture },
      uTextureMatrix: { value: textureMatrix },
      uTime:          { value: 0.0 },
      uSunDir:        { value: new THREE.Vector3(...SUN_DIR) },
      uPlanarEnabled: { value: 1.0 },
      uGiIntensity:   { value: 1.0 },
      uSplitX:        { value: 0.0 },
      uResolution:    { value: new THREE.Vector2(drawSize.x, drawSize.y) },
      uHasCube:       { value: 0.0 },
      uGiCubeStacked: { value: dummyCube },
      uGiProbeMin:    { value: new THREE.Vector3(...L.probeBounds.min) },
      uGiProbeMax:    { value: new THREE.Vector3(...L.probeBounds.max) },
      uGiCubeDimZ:    { value: L.probeBounds.dims[2] },
      uTrenchBounds:  { value: new THREE.Vector4(-L.trenchHalfW, L.trenchHalfW, L.trenchMinZ, L.trenchMaxZ) },
    },
    vertexShader: TRENCH_WATER_VERT,
    fragmentShader: TRENCH_WATER_FRAG,
    transparent: true,
    depthWrite: false,
  });

  const trenchWaterMesh = new THREE.Mesh(waterGeo, waterMat);
  trenchWaterMesh.name = 'FloodedFlameTrenchWater';
  trenchWaterMesh.position.set(0.0, L.trenchWaterY, trenchCenterZ);
  trenchWaterMesh.renderOrder = 3;

  let enabled = true;
  let frameCounter = 0;
  let hasTrenchOnce = false;
  let hasFloorOnce = false;
  const lastCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastCamQuat = new THREE.Quaternion();

  function setSize(drawW, drawH) {
    const [ntw, nth] = clampScaled(drawW, drawH, curSpecs.trenchScale, 128, curSpecs.trenchMax);
    if (ntw !== trenchW || nth !== trenchH) {
      trenchW = ntw; trenchH = nth;
      trenchRT.setSize(trenchW, trenchH);
      hasTrenchOnce = false;
    }
    const [nfw, nfh] = clampScaled(drawW, drawH, curSpecs.floorScale, 128, curSpecs.floorMax);
    if (nfw !== floorW || nfh !== floorH) {
      floorW = nfw; floorH = nfh;
      floorRawRT.setSize(floorW, floorH);
      floorOutRT.setSize(floorW, floorH);
      flipMat.uniforms.uTexel.value.set(1 / floorW, 1 / floorH);
      hasFloorOnce = false;
    }
    waterMat.uniforms.uResolution.value.set(drawW, drawH);
  }

  function setQuality(tier = 'balanced') {
    qualityTier = tier === 'ultra' ? 'ultra' : 'balanced';
    const nextSpecs = getSpecsForTier(qualityTier);
    const msaaChanged = nextSpecs.trenchMsaa !== curSpecs.trenchMsaa;
    curSpecs = nextSpecs;
    renderer.getDrawingBufferSize(drawSize);
    if (msaaChanged) {
      const [ntw, nth] = clampScaled(drawSize.x, drawSize.y, curSpecs.trenchScale, 128, curSpecs.trenchMax);
      trenchW = ntw; trenchH = nth;
      const oldRT = trenchRT;
      trenchRT = makeTrenchRT(trenchW, trenchH, curSpecs.trenchMsaa);
      waterMat.uniforms.tReflection.value = trenchRT.texture;
      oldRT.dispose();
    }
    setSize(drawSize.x, drawSize.y);
    hasTrenchOnce = false;
    hasFloorOnce = false;
  }

  function invalidate() {
    hasTrenchOnce = false;
    hasFloorOnce = false;
  }

  function bindGIBake(bake) {
    if (!bake?.volumeCube) return;
    waterMat.uniforms.uGiCubeStacked.value = bake.volumeCube.stackedTexture;
    waterMat.uniforms.uGiProbeMin.value.copy(bake.volumeCube.probeMin);
    waterMat.uniforms.uGiProbeMax.value.copy(bake.volumeCube.probeMax);
    waterMat.uniforms.uGiCubeDimZ.value = bake.volumeCube.dims[2];
    waterMat.uniforms.uHasCube.value = 1.0;
  }

  function renderReflections(scene, mainCamera, floorMeshes = [], state = {}, extraHide = [], force = false) {
    renderer.getDrawingBufferSize(drawSize);
    setSize(drawSize.x, drawSize.y);

    if (state.time !== undefined) waterMat.uniforms.uTime.value = state.time;
    if (state.giIntensity !== undefined) waterMat.uniforms.uGiIntensity.value = state.giIntensity;
    if (state.splitX !== undefined) waterMat.uniforms.uSplitX.value = state.splitX;
    waterMat.uniforms.uPlanarEnabled.value = enabled ? 1.0 : 0.0;

    if (!enabled) return;

    frameCounter++;
    const movedSq = lastCamPos.distanceToSquared(mainCamera.position);
    const rotDelta = 1.0 - Math.abs(lastCamQuat.dot(mainCamera.quaternion));
    const camChanged = movedSq > (0.005 * 0.005) || rotDelta > 0.000015;

    // Balanced 60 FPS cadence: stagger Trench (even frames) & Floor Puddles (mod 4 === 1) so NEVER 2 full-scene renders in 1 frame!
    let doTrench = force || !hasTrenchOnce || qualityTier === 'ultra';
    if (!doTrench) {
      doTrench = camChanged ? ((frameCounter % 2) === 0) : ((frameCounter % 4) === 0);
    }
    let doFloor = force || !hasFloorOnce;
    if (!doFloor) {
      doFloor = qualityTier === 'ultra' ? ((frameCounter % 2) === 1) : ((frameCounter % 4) === 1);
    }
    if (!doTrench && !doFloor) return;

    const prevTarget = renderer.getRenderTarget();
    const prevToneMapping = renderer.toneMapping;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevAutoClear = renderer.autoClear;

    const extraPrevVis = [];
    for (let i = 0; i < extraHide.length; i++) {
      const o = extraHide[i];
      if (!o) continue;
      extraPrevVis.push([o, o.visible]);
      o.visible = false;
    }

    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    // Pass A: Planar Mirror Reflection for Flooded Flame Trench (Y = -0.34m)
    if (doTrench && mainCamera.position.y > L.trenchWaterY + 0.04) {
      mainCamera.updateMatrixWorld();
      configureTrenchMirrorCamera(mirrorCam, mainCamera, L.trenchWaterY, textureMatrix);

      const prevWaterVis = trenchWaterMesh.visible;
      trenchWaterMesh.visible = false;
      renderer.setRenderTarget(trenchRT);
      renderer.render(scene, mirrorCam);
      trenchWaterMesh.visible = prevWaterVis;
      hasTrenchOnce = true;
    }

    // Pass B: Low-Res Planar Mirror Reflection for Hangar Floor Skylight Puddles (Y = 0.0)
    if (doFloor && mainCamera.position.y > 0.04 && floorMeshes.length > 0) {
      configureFloorMirrorCamera(mirrorCam, mainCamera, 0.0);
      const prevVis = floorMeshes.map((m) => m.visible);
      for (let i = 0; i < floorMeshes.length; i++) floorMeshes[i].visible = false;
      const prevWaterVis = trenchWaterMesh.visible;
      trenchWaterMesh.visible = false;

      renderer.setRenderTarget(floorRawRT);
      renderer.render(scene, mirrorCam);

      renderer.setRenderTarget(floorOutRT);
      renderer.render(flipScene, flipCam);

      for (let i = 0; i < floorMeshes.length; i++) floorMeshes[i].visible = prevVis[i];
      trenchWaterMesh.visible = prevWaterVis;
      hasFloorOnce = true;
    }

    for (let i = 0; i < extraPrevVis.length; i++) {
      extraPrevVis[i][0].visible = extraPrevVis[i][1];
    }

    lastCamPos.copy(mainCamera.position);
    lastCamQuat.copy(mainCamera.quaternion);

    renderer.setRenderTarget(prevTarget);
    renderer.toneMapping = prevToneMapping;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.autoClear = prevAutoClear;
  }

  return {
    trenchWaterMesh,
    floorReflectTexture: floorOutRT.texture,
    get enabled() { return enabled; },
    setEnabled(v) { enabled = Boolean(v); hasTrenchOnce = false; hasFloorOnce = false; },
    setQuality,
    invalidate,
    bindGIBake,
    renderReflections,
    dispose() {
      trenchRT.dispose();
      floorRawRT.dispose();
      floorOutRT.dispose();
      flipGeo.dispose();
      flipMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      dummyCube.dispose();
    },
  };
}
