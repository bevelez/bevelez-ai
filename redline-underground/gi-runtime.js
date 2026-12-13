// REDLINE UNDERGROUND — Cassette No. 17 Runtime C++ GI & Nano Banana PBR Manager
// Loads pre-baked C++20 3-bounce modular neon-city + tunnel GI (`assets/redline-underground/`)
// and Nano Banana PBR textures (`wet_highway_asphalt.jpg`, `underground_brick.jpg`)
// with instant zero-black-frame procedural fallbacks, shared uniforms, and GLSL3 helpers.

import * as THREE from 'three';
import { loadGIBake } from '../tools/gi-baker/gi_loader.js';
import {
  CANYON_PERIOD,
  CANYON_Y_BASE,
  TUNNEL_PERIOD,
  TUNNEL_Y_BASE,
  TUNNEL_Z_OFFSET,
  PROBE_MIN,
  PROBE_MAX,
  TUNNEL_SAMPLE_Y_MIN,
  TUNNEL_SAMPLE_Y_MAX,
  CANYON_SAMPLE_Y_MIN,
  CANYON_SAMPLE_Y_MAX,
  UV2_TUNNEL_U0,
  UV2_TUNNEL_U1,
  UV2_TUNNEL_V0,
  UV2_TUNNEL_V1,
} from './gi-constants.js';

const TEX_ASPHALT_URL = './assets/redline-underground/tex/wet_highway_asphalt.jpg';
const TEX_BRICK_URL   = './assets/redline-underground/tex/underground_brick.jpg';

// --- Procedural Canvas2D Fallbacks (Instant Frame-0 Render Before JPEG Decode Completes) ---
function createFallbackAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#383a3e';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle aggregate speckle + wheel track streaks
  let seed = 1717;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 3200; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    const v = 38 + Math.floor(rnd() * 44);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(18,20,24,0.35)';
  ctx.fillRect(54, 0, 32, 256);
  ctx.fillRect(170, 0, 32, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackBrickTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d2b2a';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  let seed = 4217;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = 44 + Math.floor(rnd() * 34);
      const warm = Math.floor(rnd() * 10);
      ctx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade - 2})`;
      ctx.fillRect(col * cw + offset + 1.5, r * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// --- Instant Placeholder 3D L1 SH & 2D Lightmap Textures (Neutral Nocturnal Bounce) ---
function createPlaceholderGI() {
  const make3DConst = (r, g, b) => {
    const data = new Float32Array([r, g, b, 1.0]);
    const tex = new THREE.Data3DTexture(data, 1, 1, 1);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.FloatType;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.wrapR = THREE.RepeatWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  };

  const irrData = new Float32Array(2 * 2 * 4);
  for (let i = 0; i < 4; i++) {
    irrData[i * 4 + 0] = 0.65;
    irrData[i * 4 + 1] = 0.88;
    irrData[i * 4 + 2] = 1.15;
    irrData[i * 4 + 3] = 1.0;
  }
  const irrTex = new THREE.DataTexture(irrData, 2, 2, THREE.RGBAFormat, THREE.FloatType);
  irrTex.minFilter = THREE.LinearFilter;
  irrTex.magFilter = THREE.LinearFilter;
  irrTex.flipY = false;
  irrTex.generateMipmaps = false;
  irrTex.needsUpdate = true;

  const dirData = new Uint8Array(2 * 2 * 4);
  for (let i = 0; i < 4; i++) {
    dirData[i * 4 + 0] = 128;
    dirData[i * 4 + 1] = 240;
    dirData[i * 4 + 2] = 128;
    dirData[i * 4 + 3] = 235;
  }
  const dirTex = new THREE.DataTexture(dirData, 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
  dirTex.minFilter = THREE.LinearFilter;
  dirTex.magFilter = THREE.LinearFilter;
  dirTex.flipY = false;
  dirTex.generateMipmaps = false;
  dirTex.needsUpdate = true;

  return {
    irradiance: irrTex,
    direction: dirTex,
    sh0: make3DConst(1.2, 1.5, 2.0),
    shX: make3DConst(0.0, 0.0, 0.0),
    shY: make3DConst(0.3, 0.4, 0.5),
    shZ: make3DConst(0.0, 0.0, 0.0),
  };
}

// --- Shared GLSL Snippet: Modular Neon-City & Sub-Harbor Tunnel 3D L1 SH Probe Sampler ---
// Valid in BOTH Three.js ShaderMaterial({ glslVersion: THREE.GLSL3 }) AND
// MeshPhysicalMaterial/MeshStandardMaterial onBeforeCompile (WebGL2 GLSL 3.00 es).
export const GLSL_REDLINE_SH_MODULAR = /* glsl */ `
uniform highp sampler3D uGiSh0;
uniform highp sampler3D uGiShX;
uniform highp sampler3D uGiShY;
uniform highp sampler3D uGiShZ;
uniform vec3 uGiProbeMin;
uniform vec3 uGiProbeMax;
uniform float uGiIntensity;

vec3 evalRedlineSHAt(vec3 uvw, vec3 canonN) {
  vec3 c0 = texture(uGiSh0, uvw).rgb;
  vec3 cx = texture(uGiShX, uvw).rgb;
  vec3 cy = texture(uGiShY, uvw).rgb;
  vec3 cz = texture(uGiShZ, uvw).rgb;
  vec3 linearSH = c0 + cx * canonN.x + cy * canonN.y + cz * canonN.z;
  return max(linearSH, c0 * 0.14);
}

// Samples repeating 68m Downtown Neon Canyon & 28m Sub-Harbor Tunnel C++ 3-bounce SH probes!
// lat: lateral road offset in meters [-19..+19], height: meters above road [0..13],
// dist: longitudinal circuit meters, tunnelMix: 0 (open street) .. 1 (inside tunnel),
// canonNormal: surface normal in canonical track space (X=right, Y=up, Z=tangent).
vec3 sampleRedlineSH(float lat, float height, float dist, float tunnelMix, vec3 canonNormal) {
  vec3 span = max(uGiProbeMax - uGiProbeMin, vec3(1e-4));
  vec3 n = normalize(canonNormal);

  // Downtown Canyon coordinate (Z wraps seamlessly via hardware RepeatWrapping on 68m period!)
  float cX = clamp(lat, -19.2, 19.2);
  float cY = clamp(${CANYON_Y_BASE.toFixed(3)} + height, ${CANYON_SAMPLE_Y_MIN.toFixed(3)}, ${CANYON_SAMPLE_Y_MAX.toFixed(3)});
  float cZ = mod(dist, ${CANYON_PERIOD.toFixed(3)});
  vec3 uvwCanyon = vec3(
    clamp((cX - uGiProbeMin.x) / span.x, 0.025, 0.975),
    clamp((cY - uGiProbeMin.y) / span.y, 0.025, 0.975),
    fract(cZ / ${CANYON_PERIOD.toFixed(3)})
  );

  vec3 irr = vec3(0.0);
  if (tunnelMix < 0.999) {
    irr = evalRedlineSHAt(uvwCanyon, n) * (1.0 - tunnelMix);
  }
  if (tunnelMix > 0.001) {
    float tX = clamp(lat, -12.4, 12.4);
    float tY = clamp(${TUNNEL_Y_BASE.toFixed(3)} + height, ${TUNNEL_SAMPLE_Y_MIN.toFixed(3)}, ${TUNNEL_SAMPLE_Y_MAX.toFixed(3)});
    float tZ = ${TUNNEL_Z_OFFSET.toFixed(3)} + mod(dist, ${TUNNEL_PERIOD.toFixed(3)});
    vec3 uvwTunnel = vec3(
      clamp((tX - uGiProbeMin.x) / span.x, 0.025, 0.975),
      clamp((tY - uGiProbeMin.y) / span.y, 0.025, 0.975),
      clamp((tZ - uGiProbeMin.z) / span.z, 0.025, 0.975)
    );
    irr += evalRedlineSHAt(uvwTunnel, n) * tunnelMix;
  }
  return max(irr, vec3(0.0)) * uGiIntensity;
}
`;

// Modular Tunnel 2D UV2 Lightmap Atlas Helper
export const GLSL_TUNNEL_UV2_BOUNDS = /* glsl */ `
vec2 redlineTunnelUv2(float theta01, float distMeters) {
  float u = mix(${UV2_TUNNEL_U0.toFixed(4)}, ${UV2_TUNNEL_U1.toFixed(4)}, clamp(theta01, 0.002, 0.998));
  float vFrac = fract(distMeters / ${TUNNEL_PERIOD.toFixed(3)});
  float v = mix(${UV2_TUNNEL_V0.toFixed(4)}, ${UV2_TUNNEL_V1.toFixed(4)}, vFrac);
  return vec2(u, v);
}
`;

// Reusable 4-Tap Sobel Micro-Normal Gradient Helper (GLSL3)
export const GLSL_SOBEL_HELPER = /* glsl */ `
float rlLuma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 sampleSobelGrad(sampler2D texMap, vec2 uv, float texelStep) {
  float hL = rlLuma(texture(texMap, uv - vec2(texelStep, 0.0)).rgb);
  float hR = rlLuma(texture(texMap, uv + vec2(texelStep, 0.0)).rgb);
  float hD = rlLuma(texture(texMap, uv - vec2(0.0, texelStep)).rgb);
  float hU = rlLuma(texture(texMap, uv + vec2(0.0, texelStep)).rgb);
  return vec2(hR - hL, hU - hD);
}
`;

export function createRedlineGIRuntime(renderer) {
  const placeholder = createPlaceholderGI();
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;

  const fallbackAsphalt = createFallbackAsphaltTexture();
  const fallbackBrick = createFallbackBrickTexture();

  // Shared Uniform Objects mutated in-place once async C++ GI & Nano Banana JPEGs arrive
  const uniforms = {
    uGiIrradiance: { value: placeholder.irradiance },
    uGiDirection:  { value: placeholder.direction },
    uGiSh0:        { value: placeholder.sh0 },
    uGiShX:        { value: placeholder.shX },
    uGiShY:        { value: placeholder.shY },
    uGiShZ:        { value: placeholder.shZ },
    uGiProbeMin:   { value: new THREE.Vector3(...PROBE_MIN) },
    uGiProbeMax:   { value: new THREE.Vector3(...PROBE_MAX) },
    uGiIntensity:  { value: 0.64 },
    uAsphaltMap:   { value: fallbackAsphalt },
    uBrickMap:     { value: fallbackBrick },
  };

  let giBake = null;
  let brickLoaded = false;
  let asphaltLoaded = false;
  const onTexCallbacks = [];

  function onTextureUpdate(cb) {
    onTexCallbacks.push(cb);
  }

  // Load Nano Banana PBR textures cleanly (falls back gracefully on offline/error)
  const loader = new THREE.TextureLoader();

  loader.load(
    TEX_ASPHALT_URL,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      uniforms.uAsphaltMap.value = tex;
      asphaltLoaded = true;
      onTexCallbacks.forEach((cb) => cb('asphalt', tex));
    },
    undefined,
    () => {
      // Procedural Canvas2D fallback remains seamlessly active
    }
  );

  loader.load(
    TEX_BRICK_URL,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      uniforms.uBrickMap.value = tex;
      brickLoaded = true;
      onTexCallbacks.forEach((cb) => cb('brick', tex));
    },
    undefined,
    () => {
      // Procedural Canvas2D fallback remains seamlessly active
    }
  );

  // Load C++20 3-Bounce Multi-Bounce Modular GI Bake asynchronously
  const giReadyPromise = loadGIBake('./assets/redline-underground', { THREE })
    .then((gi) => {
      giBake = gi;
      // Enable seamless hardware Z-period wrapping on our 68m Canyon SH volume!
      gi.probes.sh0.wrapR = THREE.RepeatWrapping;
      gi.probes.shX.wrapR = THREE.RepeatWrapping;
      gi.probes.shY.wrapR = THREE.RepeatWrapping;
      gi.probes.shZ.wrapR = THREE.RepeatWrapping;
      gi.probes.sh0.needsUpdate = true;
      gi.probes.shX.needsUpdate = true;
      gi.probes.shY.needsUpdate = true;
      gi.probes.shZ.needsUpdate = true;

      uniforms.uGiIrradiance.value = gi.irradianceTexture;
      uniforms.uGiDirection.value  = gi.directionTexture;
      uniforms.uGiSh0.value        = gi.probes.sh0;
      uniforms.uGiShX.value        = gi.probes.shX;
      uniforms.uGiShY.value        = gi.probes.shY;
      uniforms.uGiShZ.value        = gi.probes.shZ;
      uniforms.uGiProbeMin.value.copy(gi.probes.probeMin);
      uniforms.uGiProbeMax.value.copy(gi.probes.probeMax);
      return gi;
    })
    .catch((err) => {
      console.warn('[Redline GI] Falling back to placeholder GI:', err);
      return null;
    });

  return {
    uniforms,
    giReadyPromise,
    onTextureUpdate,
    getStatus: () => ({
      giLoaded: !!giBake,
      asphaltLoaded,
      brickLoaded,
      meta: giBake?.meta ?? null,
    }),
    dispose() {
      giBake?.dispose();
      fallbackAsphalt.dispose();
      fallbackBrick.dispose();
    },
  };
}
